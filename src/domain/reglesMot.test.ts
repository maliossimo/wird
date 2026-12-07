import { describe, expect, it } from "vitest";
import { lettresDuMot, lettresLourdes, reglesDuMot, type ContexteMot } from "./reglesMot";

const seul: ContexteMot = { precedent: null, suivant: null, finDeVerset: false };
const cles = (mot: string, ctx: ContexteMot = seul, qalqala = false) =>
  reglesDuMot(mot, ctx, qalqala).map((r) => r.cle);

describe("tafkhîm et tarqîq", () => {
  it("les lettres lourdes sont toujours lourdes", () => {
    expect(cles("ٱلصِّرَٰطَ")).toContain("tafkhim");
    expect([...lettresLourdes("ٱلصِّرَٰطَ", seul)]).toEqual([2, 3, 4]);
  });
  it("rā' avec fatha ou damma : lourd ; avec kasra : léger", () => {
    expect(cles("رَبِّ")).toContain("tafkhim");
    expect(cles("غَيۡرِ")).toContain("tarqiq");
  });
  it("rā' sukûn après kasra : léger, sauf devant une lettre lourde", () => {
    expect(cles("فِرۡعَوۡنَ")).toContain("tarqiq");
    expect(cles("فِرۡقٖ")).toContain("tafkhim");
    expect(cles("فِرۡقٖ")).not.toContain("tarqiq");
  });
  it("lām d'Allah : lourd après fatha ou damma, léger après kasra", () => {
    expect(cles("ٱللَّهِ")).toContain("tafkhim");
    expect(cles("وَٱللَّهُ")).toContain("tafkhim");
    expect(cles("لِلَّهِ")).toContain("tarqiq");
    expect(cles("بِٱللَّهِ")).toContain("tarqiq");
    expect(cles("ٱللَّهُمَّ", { ...seul, precedent: "قُلِ" })).toContain("tarqiq");
    expect(cles("ٱللَّهُمَّ", { ...seul, precedent: "قَالَ" })).toContain("tafkhim");
  });
});

describe("lām de l'article", () => {
  it("lunaire : le lām se prononce", () => {
    expect(cles("ٱلۡحَمۡدُ")).toContain("lam-lunaire");
  });
  it("solaire : le lām se fond dans la lettre suivante", () => {
    expect(cles("ٱلرَّحۡمَٰنِ")).toContain("lam-solaire");
  });
  it("ne confond pas avec un mot qui n'a pas d'article", () => {
    expect(cles("قَالَ")).not.toContain("lam-solaire");
    expect(cles("قَالَ")).not.toContain("lam-lunaire");
  });
});

describe("izhâr du mîm", () => {
  it("mîm sukûn devant une lettre autre que ب et م", () => {
    expect(cles("عَلَيۡهِمۡ", { ...seul, suivant: "وَلَا" })).toContain("izhar-mim");
  });
  it("pas devant ب ni م", () => {
    const devantBa = { ...seul, suivant: "بِمَا" };
    const devantMim = { ...seul, suivant: "مَّا" };
    expect(cles("عَلَيۡهِمۡ", devantBa)).not.toContain("izhar-mim");
    expect(cles("عَلَيۡهِمۡ", devantMim)).not.toContain("izhar-mim");
  });
});

describe("qalqala", () => {
  it("petite au milieu du verset", () => {
    const regles = reglesDuMot("يَقۡطَعُونَ", seul, true);
    expect(regles.find((r) => r.cle === "qalqala")?.libelle).toMatch(/sughrâ/);
  });
  it("grande quand on s'arrête sur la lettre en fin de verset", () => {
    const fin = reglesDuMot("مُّحِيطٌۢ", { ...seul, finDeVerset: true }, true);
    expect(fin.some((r) => r.cle === "qalqala")).toBe(true);
  });
  it("rien si les données ne marquent pas de qalqala", () => {
    expect(cles("يَقۡطَعُونَ")).not.toContain("qalqala");
  });
});

describe("lettresDuMot", () => {
  it("garde chaque lettre avec ses signes", () => {
    expect(lettresDuMot("رَبِّ").map((l) => l.base)).toEqual(["ر", "ب"]);
  });
});
