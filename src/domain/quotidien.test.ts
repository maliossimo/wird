import { describe, expect, it } from "vitest";
import { REGLE_MARQUE } from "./essais";
import {
  ajouterTemps,
  bilanJour,
  bornerObjectifs,
  calculerSerie,
  decalerJour,
  dureeLisible,
  fusionnerEssais,
  fusionnerObjectifs,
  fusionnerTemps,
  jourDeSemaine,
  jourLocal,
  joursActifs,
  OBJECTIFS_DEFAUT,
  semaine,
  type EssaiQuotidien,
  type Objectifs,
  type TempsJour,
} from "./quotidien";

const essai = (id: string, jour: string, du = 1, au = 5, marque = false): EssaiQuotidien => ({
  id,
  jour,
  lecture: "hafs",
  sourate: 1,
  du,
  au,
  score: 90,
  fautes: marque ? [{ verset: du, mot: "ٱلْحَمْدُ", regle: REGLE_MARQUE }] : [],
  quand: `${jour}T10:00:00.000Z`,
});

const obj = (o: Partial<Objectifs>): Objectifs => ({ ...OBJECTIFS_DEFAUT, minutes: 0, ...o });

describe("jours", () => {
  it("donne le jour local et décale sans souci de changement d'heure", () => {
    expect(jourLocal(new Date(2026, 2, 29, 23, 30))).toBe("2026-03-29");
    expect(decalerJour("2026-03-01", -1)).toBe("2026-02-28");
    expect(decalerJour("2024-02-28", 1)).toBe("2024-02-29");
    expect(decalerJour("2026-12-31", 1)).toBe("2027-01-01");
    expect(jourDeSemaine("2026-12-07")).toBe(1);
  });
});

describe("objectifs", () => {
  it("borne les valeurs saisies ou reçues", () => {
    expect(bornerObjectifs({ minutes: 9999, versets: -3, recitations: 2.6 }, "t")).toEqual({
      minutes: 240,
      versets: 0,
      recitations: 3,
      majLe: "t",
    });
    expect(bornerObjectifs({ minutes: Number.NaN }, "t").minutes).toBe(0);
  });
});

describe("bilanJour", () => {
  const temps: TempsJour[] = [
    { id: "a:2026-12-07", appareil: "a", jour: "2026-12-07", secondes: 300 },
    { id: "b:2026-12-07", appareil: "b", jour: "2026-12-07", secondes: 330 },
  ];

  it("additionne le temps des appareils et les versets récités (hors marquages)", () => {
    const b = bilanJour(
      "2026-12-07",
      [essai("1", "2026-12-07", 1, 5), essai("2", "2026-12-07", 6, 7), essai("3", "2026-12-07", 3, 3, true)],
      temps,
      obj({ minutes: 10, versets: 14 }),
    );
    expect(b).toMatchObject({ minutes: 10, versets: 7, recitations: 2, fait: false, actif: true });
    expect(b.progression).toBeCloseTo(0.75);
  });

  it("est fait quand tous les objectifs fixés sont atteints", () => {
    expect(bilanJour("2026-12-07", [], temps, obj({ minutes: 10 })).fait).toBe(true);
  });

  it("sans objectif, une activité suffit", () => {
    expect(bilanJour("2026-12-07", [], temps, obj({})).fait).toBe(true);
    expect(bilanJour("2026-12-08", [], temps, obj({})).fait).toBe(false);
  });
});

describe("calculerSerie", () => {
  it("compte jusqu'à aujourd'hui, ou jusqu'à hier si aujourd'hui reste à faire", () => {
    const jours = ["2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"];
    expect(calculerSerie(jours, "2026-12-07")).toEqual({ actuelle: 4, record: 4, aSauver: true });
    expect(calculerSerie([...jours, "2026-12-07"], "2026-12-07")).toEqual({
      actuelle: 5,
      record: 5,
      aSauver: false,
    });
    expect(calculerSerie(["2026-12-01", "2026-12-02", "2026-12-05"], "2026-12-07")).toEqual({
      actuelle: 0,
      record: 2,
      aSauver: false,
    });
  });
});

describe("semaine et jours actifs", () => {
  it("donne les 7 derniers jours, le plus ancien d'abord", () => {
    const s = semaine("2026-12-07", [essai("1", "2026-12-05")], [], obj({ recitations: 1 }));
    expect(s.map((j) => j.jour)).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
      "2026-12-07",
    ]);
    expect(s[4]!.fait).toBe(true);
  });

  it("ignore les marquages et les passages de moins d'une minute", () => {
    const temps: TempsJour[] = [{ id: "a:2026-12-02", appareil: "a", jour: "2026-12-02", secondes: 20 }];
    expect(joursActifs([essai("1", "2026-12-01", 1, 1, true), essai("2", "2026-12-03")], temps)).toEqual([
      "2026-12-03",
    ]);
  });
});

describe("fusion entre appareils", () => {
  it("unit les essais par identifiant", () => {
    const a = [essai("1", "2026-12-01"), essai("2", "2026-12-02")];
    const b = [essai("2", "2026-12-02"), essai("3", "2026-12-03")];
    expect(fusionnerEssais(a, b).map((e) => e.id)).toEqual(["1", "2", "3"]);
  });

  it("garde le plus grand compteur de chaque appareil et jour", () => {
    const a: TempsJour[] = [{ id: "x:2026-12-01", appareil: "x", jour: "2026-12-01", secondes: 100 }];
    const b: TempsJour[] = [
      { id: "x:2026-12-01", appareil: "x", jour: "2026-12-01", secondes: 80 },
      { id: "y:2026-12-01", appareil: "y", jour: "2026-12-01", secondes: 50 },
    ];
    expect(fusionnerTemps(a, b).map((t) => t.secondes)).toEqual([100, 50]);
  });

  it("garde les objectifs modifiés le plus récemment", () => {
    const ancien = obj({ minutes: 5, majLe: "2026-12-01T00:00:00.000Z" });
    const recent = obj({ minutes: 20, majLe: "2026-12-02T00:00:00.000Z" });
    expect(fusionnerObjectifs(ancien, recent)).toBe(recent);
    expect(fusionnerObjectifs(recent, ancien)).toBe(recent);
  });

  it("ajoute du temps à la ligne de l'appareil", () => {
    let t = ajouterTemps([], "x", "2026-12-01", 30);
    t = ajouterTemps(t, "x", "2026-12-01", 45);
    t = ajouterTemps(t, "x", "2026-12-01", 0);
    expect(t).toEqual([{ id: "x:2026-12-01", appareil: "x", jour: "2026-12-01", secondes: 75 }]);
  });
});

it("écrit les durées lisiblement", () => {
  expect(dureeLisible(12)).toBe("12 min");
  expect(dureeLisible(65)).toBe("1 h 05");
});
