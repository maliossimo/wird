import { familleTajwid, type RepereMot, type SegmentTajwid } from "./coran";

/** Un mot sur la frise : sa place et sa largeur (parts de 0 à 1 de la frise), et ses instants (millisecondes). */
export interface BlocFrise {
  mot: number;
  x: number;
  l: number;
  debut: number;
  fin: number;
}

export interface Frise {
  /** Instants (millisecondes) du bord de la frise. */
  t0: number;
  t1: number;
  blocs: BlocFrise[];
}

/** Marge de silence gardée avant le premier mot et après le dernier (millisecondes). */
const MARGE_MS = 150;

/**
 * La frise d'un verset : chaque mot occupe une largeur proportionnelle à sa durée dans la récitation, les
 * silences restent visibles entre les mots. Null s'il n'y a pas de repères.
 */
export function construireFrise(reperes: readonly RepereMot[] | null): Frise | null {
  if (!reperes || reperes.length === 0) return null;
  const tries = [...reperes].sort((a, b) => a.debut - b.debut);
  const t0 = Math.max(0, tries[0]!.debut - MARGE_MS);
  const t1 = Math.max(...tries.map((r) => r.fin)) + MARGE_MS;
  const total = t1 - t0;
  if (total <= 0) return null;
  return {
    t0,
    t1,
    blocs: tries.map((r) => ({
      mot: r.mot,
      x: (r.debut - t0) / total,
      l: Math.max(0, r.fin - r.debut) / total,
      debut: r.debut,
      fin: r.fin,
    })),
  };
}

/** Avancement (0 à 1) de la récitation dans un mot à l'instant `ms`. */
export function avancementDuMot(bloc: Pick<BlocFrise, "debut" | "fin">, ms: number): number {
  if (bloc.fin <= bloc.debut) return ms >= bloc.fin ? 1 : 0;
  return Math.max(0, Math.min(1, (ms - bloc.debut) / (bloc.fin - bloc.debut)));
}

/** Position (0 à 1) d'un instant sur la frise, bornée aux bords. */
export function positionSurFrise(frise: Pick<Frise, "t0" | "t1">, ms: number): number {
  return Math.max(0, Math.min(1, (ms - frise.t0) / (frise.t1 - frise.t0)));
}

/** Instant (millisecondes) d'une position de 0 à 1 sur la frise. */
export function instantSurFrise(frise: Pick<Frise, "t0" | "t1">, position: number): number {
  return frise.t0 + Math.max(0, Math.min(1, position)) * (frise.t1 - frise.t0);
}

export interface MaddMot {
  cle: "madd-2" | "madd-246" | "madd-45" | "madd-6";
  /** Durée à tenir, en toutes lettres (un temps = le temps de lever ou baisser un doigt). */
  temps: string;
  /** La même, en deux ou trois signes, pour un petit repère. */
  court: string;
  /** Pour dessiner une barre proportionnelle à la durée (en temps). */
  longueur: number;
}

const MADD: Record<MaddMot["cle"], MaddMot> = {
  "madd-6": { cle: "madd-6", temps: "6 temps", court: "6", longueur: 6 },
  "madd-45": { cle: "madd-45", temps: "4 à 5 temps", court: "4-5", longueur: 4.5 },
  "madd-246": { cle: "madd-246", temps: "2, 4 ou 6 temps à l'arrêt", court: "2-6", longueur: 4 },
  "madd-2": { cle: "madd-2", temps: "2 temps", court: "2", longueur: 2 },
};
const ORDRE: MaddMot["cle"][] = ["madd-6", "madd-45", "madd-246", "madd-2"];

/** Le madd (prolongation) d'un mot d'après ses couleurs de tajwid ; le plus long s'il y en a plusieurs. */
export function maddDuMot(segments: readonly SegmentTajwid[] | null): MaddMot | null {
  if (!segments) return null;
  const trouvees = new Set<string>();
  for (const s of segments) {
    if (typeof s === "string") continue;
    const f = familleTajwid(s[0]);
    if (f) trouvees.add(f);
  }
  const cle = ORDRE.find((c) => trouvees.has(c));
  return cle ? MADD[cle] : null;
}
