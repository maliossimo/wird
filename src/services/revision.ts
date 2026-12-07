import { motsARevoir, type MotARevoir } from "@/domain/essais";
import type { Lecture } from "@/domain/lectures";
import * as local from "@/repositories/suiviLocal";
import { listerSourates } from "./coran";

export interface SourateARevoir {
  lecture: Lecture;
  sourate: number;
  nomLatin: string;
  mots: MotARevoir[];
  /** Versets qui contiennent les mots à revoir (pour réciter ce passage). */
  du: number;
  au: number;
}

/** Les sourates où il reste des mots à revoir, celles qui en ont le plus d'abord. */
export function sourateARevoir(): SourateARevoir[] {
  const essais = local.lireEssais().sort((a, b) => (a.quand < b.quand ? 1 : -1));
  const groupes = new Map<string, typeof essais>();
  for (const e of essais) {
    const cle = `${e.lecture}:${e.sourate}`;
    groupes.set(cle, [...(groupes.get(cle) ?? []), e]);
  }
  const resultat: SourateARevoir[] = [];
  for (const liste of groupes.values()) {
    const { lecture, sourate } = liste[0]!;
    const mots = motsARevoir(liste, sourate);
    if (!mots.length) continue;
    const versets = mots.map((m) => m.verset);
    const du = Math.min(...versets);
    const au = Math.min(Math.max(...versets), du + 39);
    const s = listerSourates(lecture).find((x) => x.numero === sourate);
    resultat.push({ lecture, sourate, nomLatin: s?.nomLatin ?? `Sourate ${sourate}`, mots, du, au });
  }
  return resultat.sort((a, b) => b.mots.length - a.mots.length).slice(0, 10);
}
