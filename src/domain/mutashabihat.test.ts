import { describe, expect, it } from "vitest";
import { comparerMots, entreesDuVerset, lireCle, motsDeVersets } from "./mutashabihat";

describe("entreesDuVerset", () => {
  const entrees = [
    { s: ["2:47", "2:48"], m: [["2:122", "2:123"]], x: 2 },
    { s: ["2:3"], m: [["8:3"]], x: 0 },
  ];
  it("retrouve une entrée par n'importe lequel de ses versets", () => {
    expect(entreesDuVerset(entrees, "2:48")).toHaveLength(1);
    expect(entreesDuVerset(entrees, "2:3")[0]?.m[0]).toEqual(["8:3"]);
  });
  it("ne retourne rien pour un verset sans mutashabihat", () => {
    expect(entreesDuVerset(entrees, "1:1")).toEqual([]);
  });
});

describe("motsDeVersets", () => {
  it("ne garde que les mots, sans le numéro du verset", () => {
    expect(motsDeVersets(["بِسْمِ ٱللَّهِ  ١", "ٱلرَّحْمَٰنِ ٢"])).toEqual(["بِسْمِ", "ٱللَّهِ", "ٱلرَّحْمَٰنِ"]);
  });
});

describe("comparerMots", () => {
  it("marque les mots communs sans tenir compte des voyelles", () => {
    const [a, b] = comparerMots(["قَالَ", "رَبِّ", "ٱشْرَحْ"], ["قَالَ", "رَبِّي", "ٱشْرَحْ"]);
    expect(a.map((x) => x.commun)).toEqual([true, false, true]);
    expect(b.map((x) => x.commun)).toEqual([true, false, true]);
  });
  it("gère un mot en plus d'un côté", () => {
    const [a, b] = comparerMots(["و", "ب", "ج"], ["و", "ج"]);
    expect(a.map((x) => x.commun)).toEqual([true, false, true]);
    expect(b.map((x) => x.commun)).toEqual([true, true]);
  });
  it("accepte des listes vides", () => {
    expect(comparerMots([], [])).toEqual([[], []]);
  });
});

describe("lireCle", () => {
  it("lit sourate:verset", () => {
    expect(lireCle("2:255")).toEqual([2, 255]);
    expect(lireCle("2")).toBeNull();
    expect(lireCle("a:b")).toBeNull();
  });
});
