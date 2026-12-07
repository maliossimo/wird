import { describe, expect, it } from "vitest";
import squelette from "../donnees/coran/squelette.json";
import { construireCorpus, localiser, reduireEntendu } from "./localiser";

const corpus = construireCorpus(squelette);

/** Mélange déterministe : oublis, remplacements et ajouts de lettres, comme une écoute imparfaite. */
function bruiter(texte: string, taux: number, graine: number): string {
  let g = graine;
  const alea = () => (g = (g * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const lettres = "بتثجحخدذرزسشصضطظعغفقكلمنهوي";
  let sortie = "";
  for (const c of texte) {
    const r = alea();
    if (r < taux / 3) continue;
    if (r < (2 * taux) / 3) sortie += lettres[Math.floor(alea() * lettres.length)];
    else if (r < taux) sortie += c + lettres[Math.floor(alea() * lettres.length)];
    else sortie += c;
  }
  return sortie;
}

describe("reduireEntendu", () => {
  it("ne garde que les consonnes", () => {
    expect(reduireEntendu("بَسْمِ ءا ٱللَّهِ ں")).toBe("بسمللهِ".replace("ِ", ""));
  });
});

describe("construireCorpus", () => {
  it("contient les 6236 versets de Hafs", () => {
    expect(corpus.versets).toHaveLength(6236);
    expect(corpus.versets[0]).toEqual([1, 1]);
    expect(corpus.versets.at(-1)).toEqual([114, 6]);
  });
});

describe("localiser", () => {
  const verset = (s: number, v: number) => squelette[s - 1]![v - 1]!.replaceAll(" ", "");

  it("retrouve un verset entendu sans faute", () => {
    const r = localiser(verset(2, 255), corpus);
    expect(r?.debut).toEqual({ sourate: 2, verset: 255 });
    expect(r?.ecart).toBe(0);
  });

  it("retrouve un passage au milieu d'une longue sourate malgré 20 % d'erreurs", () => {
    const texte = verset(18, 10) + verset(18, 11) + verset(18, 12);
    for (const graine of [1, 2, 3, 4, 5]) {
      const r = localiser(bruiter(texte.slice(0, 70), 0.2, graine), corpus);
      expect(r?.debut.sourate).toBe(18);
      expect(r?.debut.verset).toBe(10);
    }
  });

  it("donne le verset où l'on est arrivé (le dernier mot entendu)", () => {
    const texte = verset(36, 1) + verset(36, 2) + verset(36, 3) + verset(36, 4);
    const r = localiser(texte, corpus);
    expect(r?.fin.sourate).toBe(36);
    expect(r?.fin.verset).toBeGreaterThanOrEqual(3);
  });

  it("signale un passage répété dans le Coran (ambigu)", () => {
    // « فبأي آلاء ربكما تكذبان » revient 31 fois dans Ar-Rahman.
    const refrain = verset(55, 13);
    const r = localiser(refrain + refrain, corpus);
    expect(r?.ambigu).toBe(true);
  });

  it("n'invente rien avec trop peu de lettres", () => {
    expect(localiser("بسم", corpus)).toBeNull();
  });
});
