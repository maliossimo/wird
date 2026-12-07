/**
 * Mutashabihat : versets qui se ressemblent et que l'on confond en récitant par cœur.
 * Données : Waqar144/Quran_Mutashabihat_Data (CC0), Hafs. Ce module est pur : il choisit les entrées d'un verset
 * et compare deux textes mot à mot pour faire ressortir ce qui change.
 */
import { decouperMots } from "./coran";
import { squeletteMot } from "./essais";

/** Une entrée : un passage (« sourate:verset », un ou plusieurs versets) et les passages qui lui ressemblent. */
export interface EntreeMutashabihat {
  s: readonly string[];
  m: readonly (readonly string[])[];
  /** 2 : montrer aussi le début du verset qui suit. */
  x: number;
}

/** Entrées dont le passage source contient ce verset (« sourate:verset »). */
export function entreesDuVerset(
  entrees: readonly EntreeMutashabihat[],
  cle: string,
): readonly EntreeMutashabihat[] {
  return entrees.filter((e) => e.s.includes(cle));
}

/** Mots (sans le numéro final) d'un ou plusieurs versets mis bout à bout. */
export function motsDeVersets(versets: readonly string[]): string[] {
  return versets.flatMap((v) =>
    decouperMots(v)
      .filter((m) => m.mot !== null)
      .map((m) => m.texte),
  );
}

export interface MotCompare {
  texte: string;
  /** Vrai : le même mot (aux voyelles près) se trouve aussi dans l'autre passage, au même endroit. */
  commun: boolean;
}

/**
 * Compare deux suites de mots (plus longue sous-suite commune, sur les lettres sans voyelles) :
 * les mots communs sont marqués, ceux qui changent ou qui manquent restent à repérer.
 */
export function comparerMots(a: readonly string[], b: readonly string[]): [MotCompare[], MotCompare[]] {
  const sa = a.map(squeletteMot);
  const sb = b.map(squeletteMot);
  const n = sa.length;
  const m = sb.length;
  const table: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i]![j] =
        sa[i] === sb[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
    }
  }
  const communA = new Array<boolean>(n).fill(false);
  const communB = new Array<boolean>(m).fill(false);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (sa[i] === sb[j]) {
      communA[i] = true;
      communB[j] = true;
      i++;
      j++;
    } else if (table[i + 1]![j]! >= table[i]![j + 1]!) i++;
    else j++;
  }
  return [
    a.map((texte, k) => ({ texte, commun: communA[k]! })),
    b.map((texte, k) => ({ texte, commun: communB[k]! })),
  ];
}

/** « 2:47 » → [2, 47] ; null si la clé est mal formée. */
export function lireCle(cle: string): [number, number] | null {
  const m = /^(\d{1,3}):(\d{1,3})$/.exec(cle);
  return m ? [Number(m[1]), Number(m[2])] : null;
}
