import { describe, expect, it } from "vitest";
import { phonetiqueMot } from "./phonetique";

const fin = { finDeVerset: true };
const milieu = { apresMot: true };

describe("phonetiqueMot", () => {
  it("lit un mot simple avec ses voyelles et ses longues", () => {
    expect(phonetiqueMot("قَالَ")).toBe("qāla");
    expect(phonetiqueMot("إِنِّي", milieu)).toBe("ʾinnī");
    expect(phonetiqueMot("عَبۡدُ", milieu)).toBe("ʿabdu");
    expect(phonetiqueMot("ءَاتَىٰنِيَ", milieu)).toBe("ʾātāniya");
  });

  it("rend l'article, assimilé ou non, et l'alif de liaison", () => {
    expect(phonetiqueMot("ٱلۡكِتَٰبَ", milieu)).toBe("l-kitāba");
    expect(phonetiqueMot("ٱلۡكِتَٰبَ")).toBe("al-kitāba");
    expect(phonetiqueMot("ٱلصَّلَوٰةِ", milieu)).toBe("ṣ-ṣalāti");
    expect(phonetiqueMot("بِٱلصَّلَوٰةِ", milieu)).toBe("bi-ṣ-ṣalāti");
    expect(phonetiqueMot("وَٱلزَّكَوٰةِ", milieu)).toBe("wa-z-zakāti");
  });

  it("écrit le nom d'Allah avec son alif non écrit", () => {
    expect(phonetiqueMot("ٱللَّهِ", milieu)).toBe("llāhi");
    expect(phonetiqueMot("لِلَّهِ", milieu)).toBe("lillāhi");
    // Après un nun assimilé (« يَكُن لَّهُۥ »), le lam se double.
    expect(phonetiqueMot("لَّهُۥ", milieu)).toBe("llahū");
  });

  it("sépare une particule collée à un mot assez long", () => {
    expect(phonetiqueMot("وَجَعَلَنِي", milieu)).toBe("wa-jaʿalanī");
  });

  it("s'arrête en fin de verset : voyelle brève tombée, tanwin en « ā »", () => {
    // Le tanwin « ouvert » du texte (U+0657) avant un alif est un fathatan.
    expect(phonetiqueMot("نَبِيّ\u0657\u0627", fin)).toBe("nabiyyā");
    expect(phonetiqueMot("ٱلرَّحِيمِ", { ...fin, ...milieu })).toBe("r-raḥīm");
    expect(phonetiqueMot("ٱلۡعَٰلَمِينَ", { ...fin, ...milieu })).toBe("l-ʿālamīn");
  });

  it("rend ta marbuta par « t » et par « h » à l'arrêt", () => {
    expect(phonetiqueMot("رَحۡمَة\u064B", milieu)).toBe("raḥmatan");
    expect(phonetiqueMot("رَحۡمَة\u064C", fin)).toBe("raḥmah");
  });

  it("renvoie une chaîne vide pour un signe seul", () => {
    expect(phonetiqueMot("۞")).toBe("");
  });
});
