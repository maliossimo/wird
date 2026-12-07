import { beforeEach, describe, expect, it } from "vitest";
import { lireAEnvoyer, lireEssais } from "@/repositories/suiviLocal";
import {
  changerObjectifs,
  enregistrerEssai,
  etatDuJour,
  exporterSuivi,
  importerSuivi,
  noterTemps,
} from "./quotidien";

/** Stockage de l'appareil, en mémoire (les tests tournent sous Node). */
class StockageMemoire {
  private donnees = new Map<string, string>();
  getItem(k: string) {
    return this.donnees.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.donnees.set(k, String(v));
  }
  removeItem(k: string) {
    this.donnees.delete(k);
  }
  clear() {
    this.donnees.clear();
  }
}

const MIDI = new Date(2026, 11, 7, 12, 0);
const essai = { lecture: "hafs", sourate: 1, du: 1, au: 7, score: 95, fautes: [] };

beforeEach(() => {
  (globalThis as { localStorage?: unknown }).localStorage = new StockageMemoire();
});

describe("suivi quotidien sur l'appareil", () => {
  it("garde un essai valide, le marque à envoyer, et refuse un essai invalide", () => {
    const e = enregistrerEssai(essai, MIDI);
    expect(e).toMatchObject({ jour: "2026-12-07", sourate: 1 });
    expect(lireEssais()).toHaveLength(1);
    expect(lireAEnvoyer().essais).toEqual([e!.id]);
    expect(enregistrerEssai({ ...essai, au: 0 }, MIDI)).toBeNull();
    expect(enregistrerEssai({ ...essai, sourate: 115 }, MIDI)).toBeNull();
    expect(lireEssais()).toHaveLength(1);
  });

  it("compte le temps et atteint l'objectif du jour", () => {
    changerObjectifs({ minutes: 2, versets: 0, recitations: 0 });
    noterTemps(90, MIDI);
    expect(etatDuJour(MIDI).aujourdhui.fait).toBe(false);
    noterTemps(45, MIDI);
    const etat = etatDuJour(MIDI);
    expect(etat.aujourdhui).toMatchObject({ minutes: 2, fait: true });
    expect(etat.serie.actuelle).toBe(1);
    expect(lireAEnvoyer().temps).toHaveLength(1);
  });

  it("ignore un temps aberrant", () => {
    noterTemps(-5, MIDI);
    noterTemps(10_000, MIDI);
    expect(etatDuJour(MIDI).aujourdhui.minutes).toBe(0);
  });

  it("ignore un stockage abîmé sans planter", () => {
    localStorage.setItem("wird:essais", "{pas du json");
    expect(lireEssais()).toEqual([]);
    localStorage.setItem("wird:essais", JSON.stringify([{ id: "x" }, 42]));
    expect(lireEssais()).toEqual([]);
    expect(etatDuJour(MIDI).recitations).toBe(0);
  });

  it("exporte puis réimporte sans doublon", () => {
    enregistrerEssai(essai, MIDI);
    noterTemps(120, MIDI);
    const fichier = exporterSuivi();
    (globalThis as { localStorage?: unknown }).localStorage = new StockageMemoire();
    expect(importerSuivi(fichier)).toEqual({ essais: 1 });
    expect(importerSuivi(fichier)).toEqual({ essais: 0 });
    expect(etatDuJour(MIDI).aujourdhui).toMatchObject({ minutes: 2, recitations: 1 });
    expect(importerSuivi('{"format":"autre"}')).toBeNull();
    expect(importerSuivi("pas du json")).toBeNull();
  });
});
