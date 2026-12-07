/**
 * Suivi quotidien (wird) : règles pures.
 *
 * Trois sortes de données, pensées pour se fusionner sans conflit entre plusieurs appareils :
 * - les essais du mode Réciter (ajout seulement, chacun avec son identifiant) → union ;
 * - le temps passé sur le Coran, compté par appareil et par jour (chaque appareil n'écrit que sa ligne,
 *   qui ne fait que grandir) → maximum par ligne, puis somme des appareils ;
 * - les objectifs (un seul jeu) → le plus récemment modifié gagne.
 */
import { estMarquage, type Essai } from "./essais";
import type { Lecture } from "./lectures";

/** « 2026-12-07 » : un jour du calendrier de l'utilisateur. */
export type Jour = string;

export interface EssaiQuotidien extends Essai {
  id: string;
  lecture: Lecture;
  /** Jour local de l'essai (le jour où l'utilisateur l'a fait, chez lui). */
  jour: Jour;
}

export interface TempsJour {
  /** `${appareil}:${jour}` */
  id: string;
  appareil: string;
  jour: Jour;
  secondes: number;
}

export interface Objectifs {
  /** Minutes de lecture ou de récitation par jour (0 : pas d'objectif). */
  minutes: number;
  /** Versets récités par jour (0 : pas d'objectif). */
  versets: number;
  /** Récitations (essais du mode Réciter) par jour (0 : pas d'objectif). */
  recitations: number;
  /** Date de la dernière modification (ISO), pour la fusion entre appareils. */
  majLe: string;
}

export const OBJECTIFS_DEFAUT: Objectifs = {
  minutes: 10,
  versets: 0,
  recitations: 0,
  majLe: "1970-01-01T00:00:00.000Z",
};

export const LIMITES_OBJECTIFS = { minutes: 240, versets: 600, recitations: 50 } as const;

const deux = (n: number) => String(n).padStart(2, "0");

/** Le jour local d'une date (fuseau de l'appareil). */
export function jourLocal(d: Date): Jour {
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
}

/** Le jour qui précède ou suit (décalage en jours), sans souci de fuseau ni de changement d'heure. */
export function decalerJour(jour: Jour, decalage: number): Jour {
  const [a, m, j] = jour.split("-").map(Number) as [number, number, number];
  const d = new Date(Date.UTC(a, m - 1, j + decalage));
  return `${d.getUTCFullYear()}-${deux(d.getUTCMonth() + 1)}-${deux(d.getUTCDate())}`;
}

/** Jour de la semaine (0 = dimanche) d'un jour du calendrier. */
export function jourDeSemaine(jour: Jour): number {
  const [a, m, j] = jour.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(a, m - 1, j)).getUTCDay();
}

export const estJour = (s: string): s is Jour => /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Bornes raisonnables d'un objectif (saisie libre, données venues d'un autre appareil). */
export function bornerObjectifs(o: Partial<Objectifs>, majLe: string): Objectifs {
  const borne = (v: unknown, max: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v))) : 0;
  return {
    minutes: borne(o.minutes, LIMITES_OBJECTIFS.minutes),
    versets: borne(o.versets, LIMITES_OBJECTIFS.versets),
    recitations: borne(o.recitations, LIMITES_OBJECTIFS.recitations),
    majLe,
  };
}

export const aDesObjectifs = (o: Objectifs) => o.minutes > 0 || o.versets > 0 || o.recitations > 0;

export interface BilanJour {
  jour: Jour;
  minutes: number;
  versets: number;
  recitations: number;
  /** Part de l'objectif faite (0 à 1), en moyenne des objectifs fixés. */
  progression: number;
  /** Tous les objectifs fixés sont atteints (sans objectif : au moins une activité). */
  fait: boolean;
  /** Quelque chose a été fait ce jour-là. */
  actif: boolean;
}

/** Secondes passées un jour donné, tous appareils confondus. */
export function secondesDuJour(temps: readonly TempsJour[], jour: Jour): number {
  return temps.reduce((s, t) => (t.jour === jour ? s + Math.max(0, t.secondes) : s), 0);
}

/** Bilan d'un jour au regard des objectifs. */
export function bilanJour(
  jour: Jour,
  essais: readonly EssaiQuotidien[],
  temps: readonly TempsJour[],
  objectifs: Objectifs,
): BilanJour {
  const duJour = essais.filter((e) => e.jour === jour && !estMarquage(e));
  const minutes = Math.floor(secondesDuJour(temps, jour) / 60);
  const versets = duJour.reduce((n, e) => n + Math.max(0, e.au - e.du + 1), 0);
  const recitations = duJour.length;
  const parts: number[] = [];
  if (objectifs.minutes > 0) parts.push(Math.min(1, minutes / objectifs.minutes));
  if (objectifs.versets > 0) parts.push(Math.min(1, versets / objectifs.versets));
  if (objectifs.recitations > 0) parts.push(Math.min(1, recitations / objectifs.recitations));
  const actif = minutes > 0 || recitations > 0;
  const progression = parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : actif ? 1 : 0;
  return { jour, minutes, versets, recitations, progression, fait: progression >= 1, actif };
}

export interface Serie {
  /** Jours faits d'affilée, jusqu'à aujourd'hui (ou hier, si aujourd'hui n'est pas encore fait). */
  actuelle: number;
  /** La plus longue série. */
  record: number;
  /** Aujourd'hui n'est pas encore fait mais hier l'était : la série est à sauver aujourd'hui. */
  aSauver: boolean;
}

/** Série de jours faits, à partir des jours faits (dans n'importe quel ordre). */
export function calculerSerie(joursFaits: Iterable<Jour>, aujourdhui: Jour): Serie {
  const faits = new Set(joursFaits);
  const fini = faits.has(aujourdhui);
  let actuelle = 0;
  for (let j = fini ? aujourdhui : decalerJour(aujourdhui, -1); faits.has(j); j = decalerJour(j, -1))
    actuelle++;
  let record = 0;
  for (const j of faits) {
    if (faits.has(decalerJour(j, -1))) continue; // pas le début d'une série
    let n = 0;
    for (let k = j; faits.has(k); k = decalerJour(k, 1)) n++;
    record = Math.max(record, n);
  }
  return { actuelle, record, aSauver: !fini && actuelle > 0 };
}

/** Les jours où il s'est passé quelque chose (essais ou temps), sans doublon. */
export function joursActifs(essais: readonly EssaiQuotidien[], temps: readonly TempsJour[]): Jour[] {
  const jours = new Set<Jour>();
  for (const e of essais) if (!estMarquage(e)) jours.add(e.jour);
  for (const t of temps) if (t.secondes >= 60) jours.add(t.jour);
  return [...jours].sort();
}

/** Les 7 derniers jours (le plus ancien d'abord), avec leur bilan. */
export function semaine(
  aujourdhui: Jour,
  essais: readonly EssaiQuotidien[],
  temps: readonly TempsJour[],
  objectifs: Objectifs,
): BilanJour[] {
  return Array.from({ length: 7 }, (_, i) =>
    bilanJour(decalerJour(aujourdhui, i - 6), essais, temps, objectifs),
  );
}

// ——— Fusion entre appareils (sauvegarde du compte) ———

/** Union des essais (un essai n'est jamais modifié : le même identifiant, c'est le même essai). */
export function fusionnerEssais(
  a: readonly EssaiQuotidien[],
  b: readonly EssaiQuotidien[],
): EssaiQuotidien[] {
  const parId = new Map<string, EssaiQuotidien>();
  for (const e of a) parId.set(e.id, e);
  for (const e of b) if (!parId.has(e.id)) parId.set(e.id, e);
  return [...parId.values()].sort((x, y) => (x.quand < y.quand ? -1 : x.quand > y.quand ? 1 : 0));
}

/** Temps : chaque ligne (appareil, jour) ne fait que grandir → on garde le plus grand. */
export function fusionnerTemps(a: readonly TempsJour[], b: readonly TempsJour[]): TempsJour[] {
  const parId = new Map<string, TempsJour>();
  for (const t of [...a, ...b]) {
    const d = parId.get(t.id);
    if (!d || t.secondes > d.secondes) parId.set(t.id, t);
  }
  return [...parId.values()].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
}

/** Objectifs : la modification la plus récente gagne. */
export function fusionnerObjectifs(a: Objectifs, b: Objectifs): Objectifs {
  return b.majLe > a.majLe ? b : a;
}

/** Ajoute des secondes au compteur de cet appareil pour ce jour. */
export function ajouterTemps(
  temps: readonly TempsJour[],
  appareil: string,
  jour: Jour,
  secondes: number,
): TempsJour[] {
  if (!(secondes > 0)) return [...temps];
  const id = `${appareil}:${jour}`;
  const existant = temps.find((t) => t.id === id);
  const ligne: TempsJour = { id, appareil, jour, secondes: Math.round((existant?.secondes ?? 0) + secondes) };
  return [...temps.filter((t) => t.id !== id), ligne];
}

/** Durée lisible : « 12 min », « 1 h 05 ». */
export function dureeLisible(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${deux(minutes % 60)}`;
}
