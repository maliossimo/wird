import { z } from "zod";
import { fusionnerEssais, fusionnerObjectifs, fusionnerTemps } from "@/domain/quotidien";
import { compteDisponible } from "@/lib/env";
import { ecrireJson, lireJson } from "@/lib/stockage";
import * as compte from "@/repositories/compte";
import * as local from "@/repositories/suiviLocal";

export type { Utilisateur } from "@/repositories/compte";

/**
 * Compte facultatif : sans compte, tout marche et reste sur l'appareil. Avec un compte, le suivi est
 * sauvegardé et partagé entre appareils. La synchronisation est idempotente (on peut la relancer à tout
 * moment, une coupure au milieu ne perd rien : ce qui n'a pas été confirmé sera renvoyé).
 */
export const compteActif = compteDisponible;
export const utilisateurActuel = compte.utilisateurActuel;
export const surChangementDeCompte = compte.surChangementDeCompte;

const schemaCourriel = z.string().trim().toLowerCase().email().max(200);

export async function demanderCode(email: string): Promise<string> {
  const e = schemaCourriel.safeParse(email);
  if (!e.success) throw new Error("Adresse e-mail invalide.");
  await compte.envoyerCode(e.data);
  return e.data;
}

export async function seConnecter(email: string, code: string): Promise<void> {
  const c = code.replace(/\D/g, "");
  if (c.length < 6 || c.length > 10) throw new Error("Le code fait 6 chiffres.");
  await compte.verifierCode(email, c);
  await synchroniser();
}

export async function seDeconnecter(): Promise<void> {
  await synchroniser().catch(() => undefined); // dernier envoi si possible
  await compte.deconnecter();
}

export async function supprimerMonCompte(): Promise<void> {
  await compte.supprimerCompte();
  ecrireJson(CLE_SYNCHRO, { compte: null, curseur: null, derniere: null });
}

const CLE_SYNCHRO = "wird:synchro";
const schemaSynchro = z.object({
  compte: z.string().nullable(),
  curseur: z.string().nullable(),
  derniere: z.string().nullable(),
});
export type EtatSynchro = z.infer<typeof schemaSynchro>;

export function etatSynchro(): EtatSynchro {
  const r = schemaSynchro.safeParse(lireJson(CLE_SYNCHRO));
  return r.success ? r.data : { compte: null, curseur: null, derniere: null };
}

let enCours: Promise<boolean> | null = null;

/** Envoie ce qui manque au compte puis reçoit ce qui a changé ailleurs. Faux : pas de compte connecté. */
export function synchroniser(): Promise<boolean> {
  enCours ??= (async () => {
    try {
      return await synchroniserUneFois();
    } finally {
      enCours = null;
    }
  })();
  return enCours;
}

async function synchroniserUneFois(): Promise<boolean> {
  if (!compteActif()) return false;
  const u = await compte.utilisateurActuel();
  if (!u) return false;
  let meta = etatSynchro();

  // Nouveau compte sur cet appareil : le suivi de l'appareil le rejoint (rien n'est perdu).
  if (meta.compte !== u.id) {
    local.ecrireAEnvoyer({
      essais: local.lireEssais().map((e) => e.id),
      temps: local.lireTemps().map((t) => t.id),
      objectifs: true,
    });
    meta = { compte: u.id, curseur: null, derniere: null };
  }

  // 1. Envoi (seulement ce qui n'a pas encore été confirmé).
  const a = local.lireAEnvoyer();
  const idsEssais = new Set(a.essais);
  const idsTemps = new Set(a.temps);
  await compte.envoyerEssais(local.lireEssais().filter((e) => idsEssais.has(e.id)));
  const tempsEnvoye = local.lireTemps().filter((t) => idsTemps.has(t.id));
  await compte.envoyerTemps(tempsEnvoye);
  const objectifsEnvoyes = a.objectifs ? local.lireObjectifs().majLe : null;
  if (a.objectifs) await compte.envoyerObjectifs(local.lireObjectifs());
  // Ce qui a été ajouté ou a grandi pendant l'envoi reste à envoyer.
  const apres = local.lireAEnvoyer();
  const envoye = new Map(tempsEnvoye.map((t) => [t.id, t.secondes]));
  const maintenant = new Map(local.lireTemps().map((t) => [t.id, t.secondes]));
  local.ecrireAEnvoyer({
    essais: apres.essais.filter((id) => !idsEssais.has(id)),
    temps: apres.temps.filter((id) => envoye.get(id) !== maintenant.get(id)),
    objectifs: apres.objectifs && local.lireObjectifs().majLe !== objectifsEnvoyes,
  });

  // 2. Réception et fusion.
  const recu = await compte.recevoir(meta.curseur);
  local.ecrireEssais(fusionnerEssais(local.lireEssais(), recu.essais));
  local.ecrireTemps(fusionnerTemps(local.lireTemps(), recu.temps));
  if (recu.objectifs) local.ecrireObjectifs(fusionnerObjectifs(local.lireObjectifs(), recu.objectifs));

  ecrireJson(CLE_SYNCHRO, { compte: u.id, curseur: recu.curseur, derniere: new Date().toISOString() });
  return true;
}
