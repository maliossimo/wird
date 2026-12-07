import { describe, expect, it } from "vitest";
import { arabeCache, couperEnLignes, phonetiqueCachee } from "./recital";

describe("entraînement", () => {
  it("ne cache rien en mode normal", () => {
    expect([0, 1, 2, 3].some((r) => arabeCache("normal", r, false))).toBe(false);
  });
  it("cache un mot sur trois, puis deux sur trois, puis tous", () => {
    const rangs = [0, 1, 2, 3, 4, 5];
    expect(rangs.filter((r) => arabeCache("tiers", r, false))).toEqual([1, 4]);
    expect(rangs.filter((r) => arabeCache("deuxTiers", r, false))).toEqual([1, 2, 4, 5]);
    expect(rangs.filter((r) => arabeCache("tout", r, false))).toEqual(rangs);
  });
  it("montre un mot déjà vu", () => {
    expect(arabeCache("tout", 2, true)).toBe(false);
  });
  it("« phonétique seule » masque l'arabe mais pas la phonétique", () => {
    expect(arabeCache("phonetique", 0, false)).toBe(true);
    expect(phonetiqueCachee("phonetique", 0, false)).toBe(false);
    expect(phonetiqueCachee("tout", 0, false)).toBe(true);
  });
});

describe("couperEnLignes", () => {
  it("regroupe les mots tant que la ligne tient", () => {
    expect(couperEnLignes([30, 30, 30, 30], 70, 5)).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });
  it("garde un mot trop large seul sur sa ligne", () => {
    expect(couperEnLignes([20, 100, 20], 60, 5)).toEqual([[0], [1], [2]]);
  });
  it("renvoie rien sans mot", () => {
    expect(couperEnLignes([], 60, 5)).toEqual([]);
  });
});
