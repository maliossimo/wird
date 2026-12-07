import { z } from "zod";
import {
  comparerMots,
  entreesDuVerset,
  lireCle,
  motsDeVersets,
  type MotCompare,
} from "@/domain/mutashabihat";
import { entreesMutashabihat, versetsSourate } from "@/repositories/coran";
import { listerSourates } from "./coran";

export interface PassageAffiche {
  /** « Al-Baqara 2:47-48 ». */
  libelle: string;
  sourate: number;
  verset: number;
  /** Début du verset qui suit, pour ne pas se tromper de suite (mots non comparés). */
  suite: string[];
}

export interface PassageSimilaire extends PassageAffiche {
  /** Ses mots, ceux qui diffèrent du verset touché étant marqués. */
  mots: MotCompare[];
  /** Les mots du verset touché, comparés à ce passage-ci. */
  versetTouche: MotCompare[];
}

export interface EntreeAffichee {
  source: PassageAffiche;
  similaires: PassageSimilaire[];
}

export interface Mutashabihat {
  entrees: EntreeAffichee[];
  source: { nom: string; lien: string; licence: string };
}

const schemaDemande = z.object({
  lecture: z.enum(["hafs", "warsh"]).catch("hafs"),
  sourate: z.coerce.number().int().min(1).max(114),
  verset: z.coerce.number().int().min(1).max(286),
});

const MOTS_DE_SUITE = 6;

/** Versets similaires à un verset (Hafs seulement : la source suit ce texte) ; null si indisponible. */
export async function chargerMutashabihat(brut: {
  lecture: unknown;
  sourate: unknown;
  verset: unknown;
}): Promise<Mutashabihat | null> {
  const d = schemaDemande.safeParse(brut);
  if (!d.success || d.data.lecture !== "hafs") return null;
  const choisies = entreesDuVerset(await entreesMutashabihat(), `${d.data.sourate}:${d.data.verset}`);
  if (choisies.length === 0) return null;

  const sourates = listerSourates("hafs");
  const nom = new Map(sourates.map((s) => [s.numero, s.nomLatin]));
  const cache = new Map<number, string[]>();
  const texte = async (s: number): Promise<string[]> => {
    let t = cache.get(s);
    if (!t) cache.set(s, (t = await versetsSourate("hafs", s)));
    return t;
  };

  /** Versets d'un passage (liste de « s:v ») : leur texte, leur libellé et le début du verset suivant. */
  const passage = async (cles: readonly string[], avecSuite: boolean) => {
    const refs = cles.map(lireCle).filter((r): r is [number, number] => r !== null);
    if (refs.length === 0) return null;
    const versets = await Promise.all(refs.map(async ([s, v]) => (await texte(s))[v - 1] ?? ""));
    const [s0, v0] = refs[0]!;
    const [sN, vN] = refs.at(-1)!;
    const suivants = avecSuite ? ((await texte(sN))[vN] ?? null) : null;
    const entete: PassageAffiche = {
      libelle: `${nom.get(s0) ?? s0} ${s0}:${v0}${refs.length > 1 && sN === s0 ? `-${vN}` : ""}`,
      sourate: s0,
      verset: v0,
      suite: suivants ? motsDeVersets([suivants]).slice(0, MOTS_DE_SUITE) : [],
    };
    return { entete, mots: motsDeVersets(versets) };
  };

  const entrees: EntreeAffichee[] = [];
  for (const e of choisies) {
    const src = await passage(e.s, e.x === 2);
    if (!src) continue;
    const similaires: PassageSimilaire[] = [];
    for (const c of await Promise.all(e.m.map((m) => passage(m, e.x === 2)))) {
      if (!c) continue;
      const [versetTouche, mots] = comparerMots(src.mots, c.mots);
      similaires.push({ ...c.entete, mots, versetTouche });
    }
    entrees.push({ source: src.entete, similaires });
  }
  if (entrees.length === 0) return null;
  return {
    entrees,
    source: {
      nom: "Quran_Mutashabihat_Data (Waqar144)",
      lien: "https://github.com/Waqar144/Quran_Mutashabihat_Data",
      licence: "CC0",
    },
  };
}
