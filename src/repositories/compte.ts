import { z } from "zod";
import { bornerObjectifs, type EssaiQuotidien, type Objectifs, type TempsJour } from "@/domain/quotidien";
import { supabase } from "@/lib/supabase";

/**
 * Compte facultatif (Supabase, projet propre à Wird) : connexion par code reçu par e-mail, sans mot de passe,
 * et sauvegarde du suivi. Les droits sont appliqués par la base (RLS) : chacun ne lit et n'écrit que ses lignes.
 */
export interface Utilisateur {
  id: string;
  email: string;
}

function client() {
  const c = supabase();
  if (!c) throw new Error("Le compte n’est pas disponible sur cette version.");
  return c;
}

export async function utilisateurActuel(): Promise<Utilisateur | null> {
  const c = supabase();
  if (!c) return null;
  const { data } = await c.auth.getSession();
  const u = data.session?.user;
  return u ? { id: u.id, email: u.email ?? "" } : null;
}

/** Prévient à chaque connexion ou déconnexion (y compris dans un autre onglet). */
export function surChangementDeCompte(rappel: (u: Utilisateur | null) => void): () => void {
  const c = supabase();
  if (!c) return () => undefined;
  const { data } = c.auth.onAuthStateChange((_evenement, session) => {
    const u = session?.user;
    rappel(u ? { id: u.id, email: u.email ?? "" } : null);
  });
  return () => data.subscription.unsubscribe();
}

/** Envoie un code à 6 chiffres par e-mail (crée le compte à la première fois). */
export async function envoyerCode(email: string): Promise<void> {
  const { error } = await client().auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error)
    throw new Error(error.status === 429 ? "Trop de demandes : réessaie dans une minute." : error.message);
}

export async function verifierCode(email: string, code: string): Promise<void> {
  const { error } = await client().auth.verifyOtp({ email, token: code, type: "email" });
  if (error) throw new Error("Code incorrect ou expiré.");
}

export async function deconnecter(): Promise<void> {
  await client().auth.signOut();
}

export async function supprimerCompte(): Promise<void> {
  const { error } = await client().rpc("supprimer_mon_compte");
  if (error) throw new Error("La suppression a échoué : réessaie.");
  await client().auth.signOut({ scope: "local" });
}

// ——— Sauvegarde du suivi ———

const PAQUET = 500;

async function parPaquets<T>(lignes: readonly T[], envoyer: (paquet: T[]) => Promise<void>): Promise<void> {
  for (let i = 0; i < lignes.length; i += PAQUET) await envoyer(lignes.slice(i, i + PAQUET));
}

export async function envoyerEssais(essais: readonly EssaiQuotidien[]): Promise<void> {
  await parPaquets(essais, async (paquet) => {
    const { error } = await client()
      .from("essais")
      .upsert(
        paquet.map((e) => ({
          id: e.id,
          jour: e.jour,
          quand: e.quand,
          lecture: e.lecture,
          sourate: e.sourate,
          du: e.du,
          au: e.au,
          score: e.score,
          fautes: e.fautes,
        })),
        { onConflict: "utilisateur,id", ignoreDuplicates: true },
      );
    if (error) throw new Error(`Envoi des récitations : ${error.message}`);
  });
}

export async function envoyerTemps(temps: readonly TempsJour[]): Promise<void> {
  await parPaquets(temps, async (paquet) => {
    const { error } = await client()
      .from("temps_lecture")
      .upsert(
        paquet.map((t) => ({ id: t.id, appareil: t.appareil, jour: t.jour, secondes: t.secondes })),
        { onConflict: "utilisateur,id" },
      );
    if (error) throw new Error(`Envoi du temps : ${error.message}`);
  });
}

export async function envoyerObjectifs(o: Objectifs): Promise<void> {
  const { error } = await client().from("objectifs").upsert(
    {
      minutes: o.minutes,
      versets: o.versets,
      recitations: o.recitations,
      modifie_le: o.majLe,
    },
    { onConflict: "utilisateur" },
  );
  if (error) throw new Error(`Envoi des objectifs : ${error.message}`);
}

const schemaEssai = z.object({
  id: z.string(),
  jour: z.string(),
  quand: z.string(),
  lecture: z.enum(["hafs", "warsh"]),
  sourate: z.number().int(),
  du: z.number().int(),
  au: z.number().int(),
  score: z.number().int(),
  fautes: z.array(z.object({ verset: z.number().int(), mot: z.string(), regle: z.string() })),
  maj_le: z.string(),
});
const schemaTemps = z.object({
  id: z.string(),
  appareil: z.string(),
  jour: z.string(),
  secondes: z.number().int(),
  maj_le: z.string(),
});
const schemaObjectifs = z.object({
  minutes: z.number(),
  versets: z.number(),
  recitations: z.number(),
  modifie_le: z.string(),
});

export interface Recu {
  essais: EssaiQuotidien[];
  temps: TempsJour[];
  objectifs: Objectifs | null;
  /** Le plus récent maj_le reçu : point de départ de la prochaine réception. */
  curseur: string | null;
}

/** Ce qui a changé dans le compte depuis `curseur` (tout, la première fois). */
export async function recevoir(curseur: string | null): Promise<Recu> {
  const c = client();
  // Marge de 10 minutes : une ligne écrite juste avant le curseur mais validée après n'est pas manquée
  // (recevoir deux fois la même ligne est sans effet : la fusion est idempotente).
  const depuis = curseur ? new Date(Date.parse(curseur) - 10 * 60_000).toISOString() : "1970-01-01T00:00:00Z";
  const tout = async <T extends { maj_le: string }>(table: string, schema: z.ZodType<T>): Promise<T[]> => {
    const lignes: T[] = [];
    for (let page = 0; ; page++) {
      const { data, error } = await c
        .from(table)
        .select("*")
        .gt("maj_le", depuis)
        .order("maj_le")
        .range(page * 1000, page * 1000 + 999);
      if (error) throw new Error(`Réception : ${error.message}`);
      for (const l of data ?? []) {
        const r = schema.safeParse(l);
        if (r.success) lignes.push(r.data);
      }
      if ((data?.length ?? 0) < 1000) return lignes;
    }
  };
  const [essais, temps, objectifs] = await Promise.all([
    tout("essais", schemaEssai),
    tout("temps_lecture", schemaTemps),
    c.from("objectifs").select("minutes, versets, recitations, modifie_le").maybeSingle(),
  ]);
  if (objectifs.error) throw new Error(`Réception : ${objectifs.error.message}`);
  const o = schemaObjectifs.safeParse(objectifs.data);
  const curseurs = [...essais, ...temps].map((l) => l.maj_le).sort();
  return {
    essais: essais.map((e) => ({
      id: e.id,
      jour: e.jour,
      quand: new Date(e.quand).toISOString(),
      lecture: e.lecture,
      sourate: e.sourate,
      du: e.du,
      au: e.au,
      score: e.score,
      fautes: e.fautes,
    })),
    temps: temps.map((t) => ({ id: t.id, appareil: t.appareil, jour: t.jour, secondes: t.secondes })),
    objectifs: o.success ? bornerObjectifs(o.data, o.data.modifie_le) : null,
    curseur: curseurs.at(-1) ?? curseur,
  };
}
