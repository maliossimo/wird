import { describe, expect, it } from "vitest";
import { fusionnerNotes, noterMots } from "./notesDirect";
import type { Reference } from "./suivi";

// Six mots de quatre lettres : « بتثج »…
const MOTS = ["بتثج", "حخدذ", "رزسش", "صضطظ", "عغفق", "كلمن"];
const ref: Reference = {
  phonemes: MOTS.join(""),
  spans: MOTS.map((_, i) => [i * 4, i * 4 + 4] as const),
};

describe("noterMots", () => {
  it("ne note rien quand tout est entendu", () => {
    const r = noterMots(MOTS.join(""), ref, 0, 6);
    expect(r?.notes.size).toBe(0);
    expect(r?.jugees).toEqual([1, 5]);
    expect(r?.ecart).toBe(0);
  });

  it("note un mot qui manque", () => {
    const entendu = MOTS.filter((_, i) => i !== 2).join("");
    const r = noterMots(entendu, ref, 0, 6);
    expect(r?.notes.get(2)).toBe("manque");
    expect(r?.notes.size).toBe(1);
  });

  it("note un mot entendu autrement", () => {
    const entendu = [MOTS[0], MOTS[1], "رضطش", ...MOTS.slice(3)].join("");
    const r = noterMots(entendu, ref, 0, 6);
    expect(r?.notes.get(2)).toBe("difference");
  });

  it("ne juge ni le premier ni le dernier mot de la fenêtre (coupés par l'écoute)", () => {
    const entendu = MOTS.slice(1, 5).join("") + "ك";
    const r = noterMots(entendu, ref, 0, 6);
    expect(r?.notes.has(0)).toBe(false);
    expect(r?.notes.has(5)).toBe(false);
  });

  it("n'accuse personne quand l'écoute est trop brouillée", () => {
    const r = noterMots("ككككككككككككك", ref, 0, 6);
    expect(r?.notes.size).toBe(0);
    expect(r?.ecart).toBeGreaterThan(0.5);
  });

  it("refuse une fenêtre trop courte", () => {
    expect(noterMots(MOTS.slice(0, 2).join(""), ref, 0, 2)).toBeNull();
  });
});

describe("fusionnerNotes", () => {
  it("retire la note d'un mot que l'élève a repris juste", () => {
    const avant = new Map([[2, "difference" as const]]);
    const { notes, retirees } = fusionnerNotes(avant, { jugees: [1, 5], notes: new Map(), ecart: 0 });
    expect(notes.size).toBe(0);
    expect(retirees).toEqual([2]);
  });

  it("garde les notes des mots que l'écoute ne couvre plus", () => {
    const avant = new Map([[0, "manque" as const]]);
    const { notes, retirees } = fusionnerNotes(avant, { jugees: [3, 6], notes: new Map(), ecart: 0 });
    expect(notes.get(0)).toBe("manque");
    expect(retirees).toEqual([]);
  });

  it("ajoute une nouvelle note", () => {
    const { notes } = fusionnerNotes(new Map(), {
      jugees: [1, 4],
      notes: new Map([[2, "difference" as const]]),
      ecart: 0.2,
    });
    expect(notes.get(2)).toBe("difference");
  });
});
