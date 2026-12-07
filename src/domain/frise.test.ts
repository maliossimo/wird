import { describe, expect, it } from "vitest";
import { avancementDuMot, construireFrise, instantSurFrise, maddDuMot, positionSurFrise } from "./frise";
import { signeArretDe, signesApresLesMots } from "./signesArret";
import { decouperMots } from "./coran";

describe("construireFrise", () => {
  const reperes = [
    { mot: 1, debut: 1000, fin: 1500 },
    { mot: 2, debut: 1500, fin: 2500 },
  ];
  it("cadre la frise sur la récitation, avec une petite marge", () => {
    const f = construireFrise(reperes)!;
    expect(f.t0).toBe(850);
    expect(f.t1).toBe(2650);
  });
  it("donne à chaque mot une largeur proportionnelle à sa durée", () => {
    const f = construireFrise(reperes)!;
    expect(f.blocs[1]!.l / f.blocs[0]!.l).toBeCloseTo(2, 5);
    expect(f.blocs[0]!.x).toBeCloseTo(150 / 1800, 5);
  });
  it("n'invente rien sans repères", () => {
    expect(construireFrise(null)).toBeNull();
    expect(construireFrise([])).toBeNull();
  });
  it("convertit un instant en position et inversement", () => {
    const f = construireFrise(reperes)!;
    expect(positionSurFrise(f, 850)).toBe(0);
    expect(positionSurFrise(f, 9999)).toBe(1);
    expect(instantSurFrise(f, 0.5)).toBeCloseTo(1750, 5);
  });
  it("mesure l'avancement dans un mot", () => {
    expect(avancementDuMot({ debut: 1000, fin: 2000 }, 1500)).toBe(0.5);
    expect(avancementDuMot({ debut: 1000, fin: 2000 }, 500)).toBe(0);
    expect(avancementDuMot({ debut: 1000, fin: 2000 }, 2500)).toBe(1);
  });
});

describe("maddDuMot", () => {
  it("lit la durée du madd dans les couleurs du mot", () => {
    expect(maddDuMot(["بِسْمِ"])).toBeNull();
    expect(maddDuMot(["ب", ["o", "ا"], "ب"])?.temps).toBe("2 temps");
    expect(maddDuMot([["x", "ا"]])?.temps).toBe("6 temps");
  });
  it("garde le plus long quand il y en a plusieurs", () => {
    expect(
      maddDuMot([
        ["o", "ا"],
        ["t", "ٓ"],
      ])?.cle,
    ).toBe("madd-45");
  });
});

describe("signes d'arrêt", () => {
  it("reconnaît les signes", () => {
    expect(signeArretDe("ٱلرَّحِيمِۖ")?.cle).toBe("continuer");
    expect(signeArretDe("ۚ")?.lettre).toBe("ج");
    expect(signeArretDe("ۗ")?.cle).toBe("arreter");
    expect(signeArretDe("ۚ")?.cle).toBe("permis");
    expect(signeArretDe("ۘ")?.cle).toBe("obligatoire");
    expect(signeArretDe("ۙ")?.cle).toBe("interdit");
    expect(signeArretDe("بِسْمِ")).toBeNull();
  });
  it("rattache un signe isolé au mot qui le précède", () => {
    const signes = signesApresLesMots(decouperMots("قَالَ ۚ رَبِّ ٱلْعَٰلَمِينَۖ"));
    expect(signes.map((s) => s?.cle ?? null)).toEqual(["permis", null, "continuer"]);
  });
});
