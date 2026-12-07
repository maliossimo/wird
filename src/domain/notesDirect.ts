/**
 * Notes en direct, sur le téléphone : pendant que l'élève récite, les mots qui ne ressemblent pas à ce que le
 * modèle a entendu sont signalés « à vérifier » ; si l'élève se reprend, la note disparaît à l'écoute suivante.
 * Ce n'est qu'un avis provisoire : le jugement (fautes, madd, ghunna…) reste fait à la pause, par le serveur.
 */
import type { Reference } from "./suivi";

/** « manque » : presque rien d'entendu pour ce mot ; « difference » : entendu, mais autrement. */
export type NoteDirecte = "difference" | "manque";

export interface NotesDeLaFenetre {
  /** Mots jugés cette fois : [de, à) — le premier et le dernier mot de la fenêtre sont coupés par l'écoute, on s'abstient. */
  jugees: readonly [number, number];
  /** Les notes de ces mots (les autres mots jugés sont justes). */
  notes: ReadonlyMap<number, NoteDirecte>;
  /** Part de lettres qui diffèrent sur toute la fenêtre (0 : parfait). */
  ecart: number;
}

/** Au-delà de cet écart global, l'écoute est trop brouillée pour accuser un mot. */
const ECART_MAX = 0.5;

/** Alignement des lettres attendues sur les lettres entendues : pour chaque lettre attendue, juste / remplacée / absente. */
function aligner(attendu: string, entendu: string): ("ok" | "sub" | "abs")[] {
  const n = attendu.length;
  const m = entendu.length;
  const w = m + 1;
  const d = new Int32Array((n + 1) * w);
  for (let i = 0; i <= n; i++) d[i * w] = i;
  for (let j = 0; j <= m; j++) d[j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const sub = d[(i - 1) * w + j - 1]! + (attendu[i - 1] === entendu[j - 1] ? 0 : 1);
      d[i * w + j] = Math.min(sub, d[(i - 1) * w + j]! + 1, d[i * w + j - 1]! + 1);
    }
  }
  const etats: ("ok" | "sub" | "abs")[] = new Array<"ok" | "sub" | "abs">(n).fill("abs");
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    const egal = attendu[i - 1] === entendu[j - 1];
    if (d[i * w + j] === d[(i - 1) * w + j - 1]! + (egal ? 0 : 1)) {
      etats[i - 1] = egal ? "ok" : "sub";
      i--;
      j--;
    } else if (d[i * w + j] === d[(i - 1) * w + j]! + 1) {
      etats[i - 1] = "abs";
      i--;
    } else j--;
  }
  return etats;
}

/**
 * Les mots [a, b) que couvrent les dernières secondes (voir `situer`) : lesquels ne ressemblent pas à ce qui a été
 * entendu ? null si la fenêtre est trop courte (moins de trois mots) pour juger les mots du milieu.
 */
export function noterMots(entendu: string, ref: Reference, a: number, b: number): NotesDeLaFenetre | null {
  const n = ref.spans.length;
  if (b > n || a < 0 || b - a < 3 || entendu.length < 4) return null;
  const debut = ref.spans[a]![0];
  const attendu = ref.phonemes.slice(debut, ref.spans[b - 1]![1]);
  const etats = aligner(attendu, entendu);
  const fautes = etats.filter((e) => e !== "ok").length;
  const ecart = Math.max(fautes, Math.abs(attendu.length - entendu.length)) / Math.max(1, attendu.length);
  const notes = new Map<number, NoteDirecte>();
  const jugees: [number, number] = [a + 1, b - 1];
  if (ecart > ECART_MAX) return { jugees, notes, ecart };
  for (let mot = jugees[0]; mot < jugees[1]; mot++) {
    const [de, a2] = [ref.spans[mot]![0] - debut, ref.spans[mot]![1] - debut];
    const lettres = a2 - de;
    if (lettres < 2) continue;
    const parties = etats.slice(de, a2);
    const absentes = parties.filter((e) => e === "abs").length;
    const mauvaises = parties.filter((e) => e !== "ok").length;
    if (absentes >= lettres * 0.8) notes.set(mot, "manque");
    else if (mauvaises >= Math.max(2, Math.ceil(lettres * 0.5))) notes.set(mot, "difference");
  }
  return { jugees, notes, ecart };
}

/**
 * Met à jour les notes affichées avec celles d'une nouvelle écoute : les mots rejugés remplacent leur ancienne note
 * (elle disparaît si le mot est maintenant juste) ; les autres gardent la leur. `retirees` : mots corrigés.
 */
export function fusionnerNotes(
  avant: ReadonlyMap<number, NoteDirecte>,
  fenetre: NotesDeLaFenetre,
): { notes: Map<number, NoteDirecte>; retirees: number[] } {
  const notes = new Map(avant);
  const retirees: number[] = [];
  for (let mot = fenetre.jugees[0]; mot < fenetre.jugees[1]; mot++) {
    const nouvelle = fenetre.notes.get(mot);
    if (nouvelle) notes.set(mot, nouvelle);
    else if (notes.delete(mot)) retirees.push(mot);
  }
  return { notes, retirees };
}
