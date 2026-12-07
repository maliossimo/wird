import { describe, expect, it } from "vitest";
import {
  lireLecture,
  NB_VERSETS_WARSH,
  souratesDeLecture,
  TOTAL_VERSETS_LECTURE,
} from "./lectures";
import { SOURATES } from "@/donnees/sourates";
import { pourcentageDuCoran } from "./versets";


describe("lectures Hafs et Warsh", () => {
  it("compte 6236 versets en Hafs et 6214 en Warsh", () => {
    expect(SOURATES.reduce((t, s) => t + s.nbVersets, 0)).toBe(TOTAL_VERSETS_LECTURE.hafs);
    expect(NB_VERSETS_WARSH).toHaveLength(114);
    expect(NB_VERSETS_WARSH.reduce((t, n) => t + n, 0)).toBe(TOTAL_VERSETS_LECTURE.warsh);
  });

  it("donne la numérotation Warsh des sourates", () => {
    const warsh = souratesDeLecture(SOURATES, "warsh");
    const s = (n: number) => warsh.find((x) => x.numero === n)!;
    expect(s(1).nbVersets).toBe(7);
    expect(s(2).nbVersets).toBe(285);
    expect(s(5).nbVersets).toBe(122);
    expect(s(2).premierVersetGlobal).toBe(8);
    expect(s(114).premierVersetGlobal + s(114).nbVersets - 1).toBe(6214);
    expect(s(2).nomLatin).toBe(SOURATES[1]!.nomLatin); // noms inchangés
  });



  it("calcule le pourcentage du Coran dans la bonne lecture", () => {
    expect(pourcentageDuCoran(6214, "warsh")).toBe(100);
    expect(pourcentageDuCoran(6214)).toBe(99.6);
  });


  it("lit une valeur inconnue comme Hafs", () => {
    expect(lireLecture("warsh")).toBe("warsh");
    expect(lireLecture(null)).toBe("hafs");
    expect(lireLecture("autre")).toBe("hafs");
  });
});
