import { describe, expect, it } from "vitest";
import {
  essaisDuPassage,
  fautesAGarder,
  motsARevoir,
  motsDifficiles,
  REGLE_MARQUE,
  squeletteMot,
  type Essai,
} from "./essais";

const essai = (quand: string, du: number, au: number, fautes: [number, string][], score = 80): Essai => ({
  sourate: 1,
  du,
  au,
  score,
  quand,
  fautes: fautes.map(([verset, mot]) => ({ verset, mot, regle: "ghunnah" })),
});

describe("fautesAGarder", () => {
  it("garde les fautes sûres et les oublis, une fois par mot, pas les hésitations", () => {
    expect(
      fautesAGarder([
        { verset: 1, mot: "a", etat: "erreur", remarques: [{ regle: "ghunnah:x", sure: true }] },
        { verset: 1, mot: "a", etat: "erreur", remarques: [{ regle: "ghunnah", sure: true }] },
        { verset: 1, mot: "b", etat: "a_revoir", remarques: [{ regle: "qalqala", sure: false }] },
        { verset: 2, mot: "c", etat: "oublie" },
        { verset: 2, mot: "d", etat: "juste" },
      ]),
    ).toEqual([
      { verset: 1, mot: "a", regle: "ghunnah" },
      { verset: 2, mot: "c", regle: "oubli" },
    ]);
  });
});

describe("essaisDuPassage", () => {
  it("garde les essais qui recouvrent le passage", () => {
    const e = [essai("2026-11-14", 1, 3, []), essai("2026-11-13", 5, 7, [])];
    expect(essaisDuPassage(e, 1, 2, 4)).toHaveLength(1);
  });
});

describe("motsDifficiles", () => {
  it("les mots ratés au moins deux fois, les plus fréquents d'abord", () => {
    const e = [
      essai("2026-11-14T10:00", 1, 7, [
        [2, "x"],
        [3, "y"],
      ]),
      essai("2026-11-13T10:00", 1, 7, [
        [2, "x"],
        [3, "y"],
      ]),
      essai("2026-11-12T10:00", 1, 7, [
        [2, "x"],
        [4, "z"],
      ]),
    ];
    expect(motsDifficiles(e, 1)).toEqual([
      { verset: 2, mot: "x", fois: 3 },
      { verset: 3, mot: "y", fois: 2 },
    ]);
  });

  it("un mot réussi depuis n'est plus difficile", () => {
    const e = [
      essai("2026-11-15T10:00", 1, 7, []),
      essai("2026-11-14T10:00", 1, 7, [[2, "x"]]),
      essai("2026-11-13T10:00", 1, 7, [[2, "x"]]),
    ];
    expect(motsDifficiles(e, 1)).toEqual([]);
  });
});

describe("motsARevoir", () => {
  const essai = (quand: string, du: number, au: number, fautes: Essai["fautes"]): Essai => ({
    sourate: 2,
    du,
    au,
    score: 80,
    fautes,
    quand,
  });
  const faute = { verset: 3, mot: "يُؤْمِنُونَ", regle: "madd" };

  it("un mot raté une seule fois est à revoir", () => {
    expect(motsARevoir([essai("2026-01-01", 1, 5, [faute])], 2)).toEqual([faute]);
  });
  it("il sort de la liste après deux réussites sur son verset", () => {
    const essais = [essai("2026-01-01", 1, 5, [faute]), essai("2026-01-02", 3, 3, [])];
    expect(motsARevoir(essais, 2)).toHaveLength(1);
    expect(motsARevoir([...essais, essai("2026-01-03", 2, 4, [])], 2)).toEqual([]);
  });
  it("un essai qui ne couvre pas le verset ne compte pas", () => {
    const essais = [
      essai("2026-01-01", 1, 5, [faute]),
      essai("2026-01-02", 4, 5, []),
      essai("2026-01-03", 6, 7, []),
    ];
    expect(motsARevoir(essais, 2)).toHaveLength(1);
  });
});

describe("squeletteMot", () => {
  it("retrouve un mot écrit avec d'autres voyelles ou une autre forme d'alif", () => {
    // Graphie du moteur (sukûn U+0652) et du Complexe (sukûn U+06E1) : même mot.
    expect(squeletteMot("ٱلْعَٰلَمِينَ")).toBe(squeletteMot("ٱلۡعَٰلَمِينَ"));
    expect(squeletteMot("إِنَّ")).toBe(squeletteMot("ان"));
  });
});

describe("marquage d'un mot par l'élève", () => {
  const marque = (verset: number, mot: string, quand: string): Essai => ({
    sourate: 2,
    du: verset,
    au: verset,
    score: 0,
    fautes: [{ verset, mot, regle: REGLE_MARQUE }],
    quand,
  });
  it("n'entre pas dans les scores d'un passage", () => {
    expect(essaisDuPassage([marque(5, "x", "2026-12-01")], 2, 1, 10)).toEqual([]);
  });
  it("met le mot à revoir, et un autre marquage ne le fait pas disparaître", () => {
    const essais = [
      marque(5, "كتب", "2026-12-01"),
      marque(5, "هدى", "2026-12-02"),
      marque(5, "هدى", "2026-12-03"),
    ];
    expect(motsARevoir(essais, 2).map((m) => m.mot)).toContain("كتب");
  });
});
