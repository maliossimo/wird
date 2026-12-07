// Mise en service et réglages des plateformes, depuis la CI, avec deux secrets seulement :
//   VERCEL_TOKEN (site et moteur) et SUPABASE_ACCESS_TOKEN (compte facultatif).
// Tout le reste (projets, région UE, réglages de connexion, adresses, clé publique) est créé ou retrouvé ici :
// rien à recopier à la main, et chaque commande peut être relancée sans risque (elle retrouve l'existant).
//
// Commandes :
//   node scripts/plateformes.mjs supabase   projet « wird » (UE), connexion par code e-mail ; écrit SUPABASE_REF
//   node scripts/plateformes.mjs vercel     projets « wird » et « wird-moteur » ; écrit leurs identifiants
//   node scripts/plateformes.mjs env-site   variables publiques du site (Supabase, moteur) pour le build
//   node scripts/plateformes.mjs origines   origines autorisées par le moteur (site, aperçus, applis)
// Les valeurs sont écrites dans $GITHUB_ENV (étapes suivantes) ; les secrets sont masqués dans les journaux.
import { randomBytes } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";

const NOM_SUPABASE = "wird";
const REGION_SUPABASE = "eu-central-1"; // Francfort
const PROJET_SITE = "wird";
const PROJET_MOTEUR = "wird-moteur";

const exporter = (cle, valeur) => {
  if (process.env.GITHUB_ENV) appendFileSync(process.env.GITHUB_ENV, `${cle}=${valeur}\n`);
  console.log(`${cle}=${/KEY|TOKEN|PASS/.test(cle) ? "(masqué)" : valeur}`);
};
const masquer = (v) => console.log(`::add-mask::${v}`);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function appel(base, jeton, chemin, options = {}) {
  for (let essai = 1; ; essai++) {
    const r = await fetch(`${base}${chemin}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${jeton}`,
        "Content-Type": "application/json",
        ...(options.headers ?? {}),
      },
    });
    if (r.status === 404 && !options.method) return null;
    if ((r.status === 429 || r.status >= 500) && essai < 5) {
      await pause(2000 * essai);
      continue;
    }
    const texte = await r.text();
    if (!r.ok) throw new Error(`${options.method ?? "GET"} ${chemin} : ${r.status} ${texte.slice(0, 300)}`);
    return texte ? JSON.parse(texte) : {};
  }
}

// ——— Supabase ———
const supa = (chemin, options) =>
  appel("https://api.supabase.com", process.env.SUPABASE_ACCESS_TOKEN, chemin, options);

async function projetSupabase(creer) {
  const projets = (await supa("/v1/projects")) ?? [];
  let p = projets.find((x) => x.name === NOM_SUPABASE);
  if (!p && creer) {
    const [org] = (await supa("/v1/organizations")) ?? [];
    if (!org) throw new Error("Aucune organisation Supabase sur ce compte.");
    // Mot de passe de la base : jamais affiché ni gardé (la CI n'en a pas besoin ; il se réinitialise
    // depuis le tableau de bord Supabase si un jour il faut se connecter à la base à la main).
    const db_pass = randomBytes(24).toString("base64url");
    masquer(db_pass);
    p = await supa("/v1/projects", {
      method: "POST",
      body: JSON.stringify({ name: NOM_SUPABASE, organization_id: org.id, region: REGION_SUPABASE, db_pass }),
    });
    console.log(`Projet Supabase créé (${REGION_SUPABASE}).`);
  }
  return p ?? null;
}

async function supabase() {
  const p = await projetSupabase(true);
  for (let i = 0; i < 60; i++) {
    const etat = (await supa(`/v1/projects/${p.id}`))?.status;
    if (etat === "ACTIVE_HEALTHY") break;
    if (i === 59) throw new Error(`Projet Supabase pas prêt (${etat}).`);
    await pause(10_000);
  }
  const site = process.env.SITE_URL || "https://localhost";
  const code = readFileSync("supabase/templates/code.html", "utf8");
  await supa(`/v1/projects/${p.id}/config/auth`, {
    method: "PATCH",
    body: JSON.stringify({
      site_url: site,
      uri_allow_list: [site, "https://localhost", "capacitor://localhost", "http://localhost:3000"].join(","),
      disable_signup: false,
      external_email_enabled: true,
      mailer_otp_length: 6,
      mailer_otp_exp: 900,
      // Le même message (un code à 6 chiffres) à la première connexion et aux suivantes.
      mailer_subjects_magic_link: "Ton code Wird",
      mailer_templates_magic_link_content: code,
      mailer_subjects_confirmation: "Ton code Wird",
      mailer_templates_confirmation_content: code,
    }),
  });
  console.log("Connexion par code e-mail réglée.");
  exporter("SUPABASE_REF", p.id);
}

async function cleAnon(ref) {
  const cles = (await supa(`/v1/projects/${ref}/api-keys`)) ?? [];
  return (cles.find((c) => c.name === "anon") ?? cles.find((c) => c.type === "publishable"))?.api_key ?? "";
}

// ——— Vercel ———
const verc = (chemin, options) => appel("https://api.vercel.com", process.env.VERCEL_TOKEN, chemin, options);

async function projetVercel(nom, creer) {
  let p = await verc(`/v9/projects/${nom}`);
  if (!p && creer) {
    p = await verc("/v11/projects", { method: "POST", body: JSON.stringify({ name: nom, framework: null }) });
    console.log(`Projet Vercel « ${nom} » créé.`);
  }
  return p;
}

/** Adresse publique de production d'un projet Vercel (domaine propre d'abord, sinon *.vercel.app). */
async function adresse(p) {
  const { domains = [] } = (await verc(`/v9/projects/${p.id}/domains`)) ?? {};
  const noms = domains.filter((d) => !d.redirect).map((d) => d.name);
  const choisi = noms.find((n) => !n.endsWith(".vercel.app")) ?? noms[0] ?? `${p.name}.vercel.app`;
  return `https://${choisi}`;
}

async function vercel() {
  const site = await projetVercel(PROJET_SITE, true);
  const moteur = await projetVercel(PROJET_MOTEUR, true);
  exporter("VERCEL_ORG_ID", site.accountId);
  exporter("VERCEL_PROJECT_ID_SITE", site.id);
  exporter("VERCEL_PROJECT_ID_MOTEUR", moteur.id);
  exporter("SITE_URL", await adresse(site));
  exporter("MOTEUR_URL", await adresse(moteur));
}

async function envSite() {
  if (process.env.SUPABASE_ACCESS_TOKEN) {
    const p = await projetSupabase(false);
    if (p) {
      const cle = await cleAnon(p.id);
      exporter("NEXT_PUBLIC_SUPABASE_URL", `https://${p.id}.supabase.co`);
      exporter("NEXT_PUBLIC_SUPABASE_ANON_KEY", cle); // clé publique (protégée par RLS)
    } else console.log("::warning::Projet Supabase « wird » introuvable : site sans compte.");
  }
  if (process.env.VERCEL_TOKEN) {
    const moteur = await projetVercel(PROJET_MOTEUR, false);
    if (moteur) exporter("NEXT_PUBLIC_MOTEUR_URL", await adresse(moteur));
  }
}

/** Le site de production, ses aperçus (wird-…-<compte>.vercel.app) et les applis Capacitor. */
async function origines() {
  const site = await projetVercel(PROJET_SITE, false);
  const liste = ["https://localhost", "capacitor://localhost", "http://localhost:3000"];
  if (site) {
    const { domains = [] } = (await verc(`/v9/projects/${site.id}/domains`)) ?? {};
    for (const d of domains) liste.push(`https://${d.name}`);
    const moi = await verc("/v2/user");
    const equipe =
      site.accountId === moi?.user?.id
        ? moi.user.username
        : (await verc(`/v2/teams/${site.accountId}`))?.slug;
    if (equipe) liste.push(`https://${PROJET_SITE}-*-${equipe}.vercel.app`);
  }
  exporter("ORIGINES", liste.join(","));
}

const commandes = { supabase, vercel, "env-site": envSite, origines };
const commande = commandes[process.argv[2]];
if (!commande) {
  console.error(`Commande inconnue. Possibles : ${Object.keys(commandes).join(", ")}`);
  process.exit(2);
}
await commande().catch((e) => {
  console.log(`::error title=Plateformes::${e instanceof Error ? e.message : e}`);
  process.exit(1);
});
