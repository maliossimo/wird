import { describe, expect, it } from "vitest";
import { instantMesure, melodieDe, melodieDepuisHz, reduireDeMoitie } from "./melodie";

/** Une voix synthétique : un son à 200 Hz, puis à 300 Hz, puis du silence. */
function signal(frequence: number): Float32Array {
  const x = new Float32Array(frequence * 3);
  for (let i = 0; i < x.length; i++) {
    const t = i / frequence;
    const f = t < 1 ? 200 : t < 2 ? 300 : 0;
    if (f)
      x[i] =
        0.5 * Math.sin(2 * Math.PI * f * t) +
        0.25 * Math.sin(2 * Math.PI * 2 * f * t) +
        0.1 * Math.sin(2 * Math.PI * 3 * f * t);
  }
  return x;
}

describe("melodieDe", () => {
  const m = melodieDe(reduireDeMoitie(signal(16_000)), 8_000);
  const a = (s: number) => m.tons[Math.round(s / m.pas)];

  it("place la note de base au plus bas de la voix", () => {
    expect(a(0.5)).toBeCloseTo(0, 0);
  });

  it("mesure l'écart en tons (de 200 à 300 Hz : un peu plus de 3 tons et demi)", () => {
    expect(a(1.5)).toBeGreaterThan(3.3);
    expect(a(1.5)).toBeLessThan(3.7);
  });

  it("ne trace rien dans le silence", () => {
    expect(a(2.5)).toBeNull();
  });
});

describe("melodieDepuisHz", () => {
  it("ne fait rien d'un enregistrement presque muet", () => {
    expect(melodieDepuisHz([0, 0, 220, 0, 0]).tons).toEqual([null, null, null, null, null]);
  });

  it("ramène un saut d'octave isolé près de la courbe", () => {
    const hz = [200, 200, 200, 400, 200, 200, 200, 200];
    const { tons } = melodieDepuisHz(hz);
    expect(Math.max(...(tons.filter((t) => t !== null) as number[]))).toBeLessThan(1);
  });

  it("garde un court ornement d'un ton (100 ms) au lieu de l'aplatir", () => {
    const hz = [...Array(8).fill(200), ...Array(4).fill(224), ...Array(8).fill(200)];
    const { tons } = melodieDepuisHz(hz);
    expect(Math.max(...(tons.filter((t) => t !== null) as number[]))).toBeGreaterThan(0.7);
  });
});

describe("instantMesure", () => {
  it("place le début de la voix au bon instant (à 30 ms près)", () => {
    // 1 s de silence puis une voix à 200 Hz : la courbe doit démarrer vers 1,0 s, ni avant ni après.
    const frequence = 16_000;
    const x = new Float32Array(frequence * 3);
    for (let i = frequence; i < x.length; i++) x[i] = 0.5 * Math.sin((2 * Math.PI * 200 * i) / frequence);
    const m = melodieDe(reduireDeMoitie(x), 8_000);
    const premier = m.tons.findIndex((t) => t !== null);
    const dernier = m.tons.length - 1 - [...m.tons].reverse().findIndex((t) => t !== null);
    expect(Math.abs(instantMesure(m, premier) - 1.0)).toBeLessThan(0.03);
    expect(Math.abs(instantMesure(m, dernier) - 3.0)).toBeLessThan(0.06);
  });
});
