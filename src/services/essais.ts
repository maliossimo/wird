import { z } from "zod";
import {
  essaisDuPassage,
  motsARevoir,
  motsDifficiles,
  REGLE_MARQUE,
  type MotARevoir,
  type MotDifficile,
} from "@/domain/essais";
import type { CorrectionApprise } from "@/domain/tajwid";
import * as local from "@/repositories/suiviLocal";
import { enregistrerEssai } from "./quotidien";

/**
 * Essais du mode Réciter, gardés sur l'appareil (et dans le compte s'il y en a un).
 * Même contrat que les anciennes actions serveur de suivi-coran : jamais d'exception, une valeur sûre en cas d'échec.
 */

/** Garde un essai (score et mots fautifs, jamais l'audio). */
export async function garderEssai(essai: unknown): Promise<void> {
  enregistrerEssai(essai);
}

const schemaMarque = z.object({
  lecture: z.enum(["hafs", "warsh"]),
  sourate: z.number().int().min(1).max(114),
  verset: z.number().int().min(1).max(286),
  mot: z.string().min(1).max(60),
});

/** L'utilisateur marque un mot comme difficile : il rejoint les mots à revoir, sans compter comme essai. */
export async function marquerMotDifficile(brut: unknown): Promise<void> {
  const m = schemaMarque.safeParse(brut);
  if (!m.success) return;
  enregistrerEssai({
    lecture: m.data.lecture,
    sourate: m.data.sourate,
    du: m.data.verset,
    au: m.data.verset,
    score: 0,
    fautes: [{ verset: m.data.verset, mot: m.data.mot, regle: REGLE_MARQUE }],
  });
}

const schemaPassage = z
  .object({
    lecture: z.enum(["hafs", "warsh"]),
    sourate: z.number().int().min(1).max(114),
    du: z.number().int().min(1).max(286),
    au: z.number().int().min(1).max(286),
  })
  .refine((p) => p.au >= p.du);

export interface HistoriquePassage {
  scores: { score: number; quand: string }[];
  difficiles: MotDifficile[];
}

const essaisDe = (lecture: string, sourate: number) =>
  local.lireEssais().filter((e) => e.lecture === lecture && e.sourate === sourate);

/** Ce que l'utilisateur a déjà fait sur ce passage, et ses mots difficiles dans la sourate. */
export async function historiquePassage(brut: unknown): Promise<HistoriquePassage> {
  const p = schemaPassage.safeParse(brut);
  if (!p.success) return { scores: [], difficiles: [] };
  const essais = essaisDe(p.data.lecture, p.data.sourate).sort((a, b) => (a.quand < b.quand ? 1 : -1));
  return {
    scores: essaisDuPassage(essais, p.data.sourate, p.data.du, p.data.au)
      .slice(0, 10)
      .reverse()
      .map((e) => ({ score: e.score, quand: e.quand })),
    difficiles: motsDifficiles(essais, p.data.sourate),
  };
}

const schemaSourates = z.object({
  lecture: z.enum(["hafs", "warsh"]),
  sourates: z.array(z.number().int().min(1).max(114)).min(1).max(4),
});

/** Mots à revoir dans les sourates affichées (mots ratés pas encore réussis deux fois). */
export async function motsARevoirAffiches(brut: unknown): Promise<Record<number, MotARevoir[]>> {
  const p = schemaSourates.safeParse(brut);
  if (!p.success) return {};
  const resultat: Record<number, MotARevoir[]> = {};
  for (const s of new Set(p.data.sourates)) {
    const essais = essaisDe(p.data.lecture, s).sort((a, b) => (a.quand < b.quand ? 1 : -1));
    const mots = motsARevoir(essais, s);
    if (mots.length) resultat[s] = mots;
  }
  return resultat;
}

const schemaSignalement = z.object({
  lecture: z.enum(["hafs", "warsh"]),
  sourate: z.number().int().min(1).max(114),
  verset: z.number().int().min(1).max(286),
  mot: z.string().min(1).max(60),
  regles: z.array(z.string().max(60)).max(10),
});

/**
 * « L'appli s'est trompée » sur un mot : la remarque n'est plus faite à cet utilisateur pour ce mot
 * (gardé sur l'appareil ; pas de partage des signalements entre utilisateurs, faute de modération).
 */
export async function signalerTajwid(brut: unknown): Promise<{ ok: boolean }> {
  const s = schemaSignalement.safeParse(brut);
  if (!s.success) return { ok: false };
  const nouvelles = s.data.regles.map((r) => ({
    lecture: s.data.lecture,
    sourate: s.data.sourate,
    verset: s.data.verset,
    mot: s.data.mot,
    regle: r.split(":")[0] ?? r,
  }));
  local.ecrireCorrections([...local.lireCorrections(), ...nouvelles]);
  return { ok: true };
}

/** Corrections apprises des signalements de l'utilisateur, pour le passage qu'il va réciter. */
export async function correctionsDuPassage(brut: unknown): Promise<CorrectionApprise[]> {
  const p = schemaPassage.safeParse(brut);
  if (!p.success) return [];
  return local
    .lireCorrections()
    .filter(
      (c) =>
        c.lecture === p.data.lecture &&
        c.sourate === p.data.sourate &&
        c.verset >= p.data.du &&
        c.verset <= p.data.au,
    )
    .map(({ verset, mot, regle }) => ({ verset, mot, regle }));
}
