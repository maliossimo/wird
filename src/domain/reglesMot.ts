/**
 * Règles de tajwid qui ne sont pas colorées dans les données mais se lisent dans le texte voyellé :
 * tafkhîm et tarqîq (lettres lourdes, rā', lām d'Allah), izhâr du mîm, lām solaire et lunaire, qalqala petite ou
 * grande. Texte du Complexe du Roi Fahd (Hafs). Ce sont des aides de lecture appliquées mot à mot ; les règles
 * qui dépendent de la manière de s'arrêter ne sont données que pour l'arrêt en fin de verset.
 */

const FATHA = "َ";
const DAMMA = "ُ";
const KASRA = "ِ";
const FATHATAN = "ً";
const DAMMATAN = "ٌ";
const KASRATAN = "ٍ";
/** Fatha, damma et kasra « ouverts » du Complexe (utilisés devant l'alif ou la lettre suivante). */
const FATHA_OUVERTE = "ٗ";
const KASRA_BAS = "ٖ";
const SHADDA = "ّ";
const SUKUNS = ["ْ", "ۡ"];
const ALIF_WASL = "ٱ";

const LETTRES_LOURDES = new Set(["خ", "ص", "ض", "غ", "ط", "ق", "ظ"]);
const LETTRES_QALQALA = new Set(["ق", "ط", "ب", "ج", "د"]);
/** Lettres solaires : le lām de l'article s'y fond. */
const SOLAIRES = new Set(["ت", "ث", "د", "ذ", "ر", "ز", "س", "ش", "ص", "ض", "ط", "ظ", "ل", "ن"]);

export interface Lettre {
  base: string;
  marques: string;
}

/** Une lettre et ses signes (voyelles, shadda, sukûn…). */
export function lettresDuMot(mot: string): Lettre[] {
  return [...mot.matchAll(/\P{Mn}\p{Mn}*/gu)].map((m) => ({ base: m[0][0]!, marques: m[0].slice(1) }));
}

type Voyelle = "fatha" | "damma" | "kasra" | null;

function voyelle(l: Lettre | undefined): Voyelle {
  if (!l) return null;
  for (const c of l.marques) {
    if (c === FATHA || c === FATHATAN || c === FATHA_OUVERTE) return "fatha";
    if (c === DAMMA || c === DAMMATAN) return "damma";
    if (c === KASRA || c === KASRATAN || c === KASRA_BAS) return "kasra";
  }
  return null;
}
const aShadda = (l: Lettre | undefined) => Boolean(l?.marques.includes(SHADDA));
const aSukun = (l: Lettre | undefined) => Boolean(l && SUKUNS.some((s) => l.marques.includes(s)));
const squelette = (mot: string) => mot.replace(/\p{Mn}/gu, "").replace(/ـ/g, "");

/** Voyelle finale d'un mot (celle qui précède le mot suivant quand on enchaîne) ; null si on ne peut pas la lire. */
function voyelleFinale(mot: string | null): Voyelle {
  if (!mot) return null;
  const lettres = lettresDuMot(mot).filter((l) => /[ء-يٱ-ۓ]/.test(l.base));
  for (let i = lettres.length - 1; i >= 0; i--) {
    const v = voyelle(lettres[i]);
    if (v) return v;
    if (aSukun(lettres[i]) || aShadda(lettres[i])) continue;
  }
  return null;
}

export interface ContexteMot {
  /** Mot qui précède dans le verset (null au début). */
  precedent: string | null;
  /** Mot qui suit dans le verset (null à la fin). */
  suivant: string | null;
  finDeVerset: boolean;
}

/** Rā' : lourd (tafkhîm) ou léger (tarqîq) selon sa voyelle et celle de la lettre qui précède. */
function etatRa(lettres: Lettre[], i: number): "tafkhim" | "tarqiq" | null {
  const ra = lettres[i]!;
  const v = voyelle(ra);
  if (v === "fatha" || v === "damma") return "tafkhim";
  if (v === "kasra") return "tarqiq";
  if (!aSukun(ra)) return null;
  // Rā' sans voyelle : on regarde la lettre d'avant (kasra → léger, sauf devant une lettre lourde dans le mot).
  const avant = lettres[i - 1];
  let vAvant = voyelle(avant);
  if (!vAvant && avant?.base === ALIF_WASL) vAvant = "kasra"; // on commence par une kasra (ٱرْجِعُوا)
  if (!vAvant) return null;
  if (vAvant === "kasra") {
    const suivante = lettres[i + 1];
    return suivante && LETTRES_LOURDES.has(suivante.base) ? "tafkhim" : "tarqiq";
  }
  return "tafkhim";
}

/** Lām d'Allah : lourd après fatha ou damma, léger après kasra. Null si le mot n'est pas « Allah » (ou Allahumma). */
function etatLamAllah(mot: string, ctx: ContexteMot): { rang: number; etat: "tafkhim" | "tarqiq" } | null {
  if (!/^[وفبتك]?[ءأ]?[\u0671\u0622]?لله(م)?$/u.test(squelette(mot))) return null;
  const lettres = lettresDuMot(mot);
  const k = lettres.findLastIndex((l, i) => l.base === "ل" && lettres[i + 1]?.base === "ه");
  if (k < 1) return null;
  let v: Voyelle;
  const premier = lettres[k - 1]!;
  if (premier.base === "ل" && voyelle(premier)) {
    v = voyelle(premier); // « لِلَّهِ » : la voyelle du premier lām
  } else {
    let j = k - 1;
    if (lettres[j]?.base === "ل") j--; // le lām nu de l'article
    while (j >= 0 && (lettres[j]!.base === ALIF_WASL || lettres[j]!.base === "\u0622")) j--;
    v = j >= 0 ? voyelle(lettres[j]) : ctx.precedent ? voyelleFinale(ctx.precedent) : null;
  }
  return { rang: k, etat: v === "kasra" ? "tarqiq" : "tafkhim" };
}

/** Rangs (des lettres du mot) à souligner : lettres lourdes, rā' lourds, lām lourd d'Allah. */
export function lettresLourdes(mot: string, ctx: ContexteMot): Set<number> {
  const lettres = lettresDuMot(mot);
  const sortie = new Set<number>();
  lettres.forEach((l, i) => {
    if (LETTRES_LOURDES.has(l.base)) sortie.add(i);
    else if (l.base === "ر" && etatRa(lettres, i) === "tafkhim") sortie.add(i);
  });
  const allah = etatLamAllah(mot, ctx);
  if (allah?.etat === "tafkhim") sortie.add(allah.rang);
  return sortie;
}

export interface RegleMot {
  /** Clé de la règle (sert à la couleur : `--tj-<cle>`). */
  cle: string;
  libelle: string;
  arabe: string;
  aide: string;
}

/**
 * Règles lisibles dans le texte du mot, en plus de celles colorées. `qalqalaColoree` : les données marquent déjà
 * une qalqala dans ce mot (on précise alors si elle est petite ou grande).
 */
export function reglesDuMot(mot: string, ctx: ContexteMot, qalqalaColoree: boolean): RegleMot[] {
  const lettres = lettresDuMot(mot);
  const sortie: RegleMot[] = [];

  // Tafkhîm / tarqîq
  const ra = lettres.map((l, i) => (l.base === "ر" ? etatRa(lettres, i) : null));
  const allah = etatLamAllah(mot, ctx);
  const lourds = lettres.map((l) => l.base).filter((b) => LETTRES_LOURDES.has(b));
  if (ra.includes("tafkhim")) lourds.push("ر");
  if (allah?.etat === "tafkhim") lourds.push("ل");
  if (lourds.length)
    sortie.push({
      cle: "tafkhim",
      libelle: "Tafkhîm (lettre lourde)",
      arabe: "تفخيم",
      aide: `Prononcer « bouche pleine » (${[...new Set(lourds)].join(" ")}) : le son est épais, la langue se creuse`,
    });
  const legers: string[] = [];
  if (ra.includes("tarqiq")) legers.push("ر");
  if (allah?.etat === "tarqiq") legers.push("le lâm d’Allah");
  if (legers.length)
    sortie.push({
      cle: "tarqiq",
      libelle: "Tarqîq (lettre légère)",
      arabe: "ترقيق",
      aide: `Prononcer ${legers.join(" et ")} « bouche mince » : le son est fin et léger`,
    });

  // Lâm de l'article : lunaire (se prononce) ou solaire (se fond dans la lettre suivante).
  const debut = lettres[0]?.base === ALIF_WASL ? 0 : lettres[1]?.base === ALIF_WASL ? 1 : -1;
  const lam = debut >= 0 ? lettres[debut + 1] : undefined;
  const apres = debut >= 0 ? lettres[debut + 2] : undefined;
  if (lam?.base === "ل" && apres && !aShadda(lam)) {
    if (aSukun(lam))
      sortie.push({
        cle: "lam-lunaire",
        libelle: "Lâm lunaire",
        arabe: "لام قمرية",
        aide: "Le lâm de l’article se prononce clairement",
      });
    else if (SOLAIRES.has(apres.base) && aShadda(apres))
      sortie.push({
        cle: "lam-solaire",
        libelle: "Lâm solaire",
        arabe: "لام شمسية",
        aide: "Le lâm ne se prononce pas : il se fond dans la lettre suivante, redoublée",
      });
  }

  // Izhâr du mîm : mîm sans voyelle en fin de mot, devant toute lettre sauf ب et م.
  const derniere = lettres.at(-1);
  const suite = ctx.suivant ? lettresDuMot(ctx.suivant)[0] : undefined;
  if (derniere?.base === "م" && aSukun(derniere) && suite && suite.base !== "ب" && suite.base !== "م")
    sortie.push({
      cle: "izhar-mim",
      libelle: "Izhâr du mîm",
      arabe: "إظهار شفوي",
      aide:
        "Prononcer le mîm clairement, lèvres closes, sans nasaliser" +
        (suite.base === "و" || suite.base === "ف" ? " (bien marqué devant و et ف)" : ""),
    });

  // Qalqala : petite au milieu du verset, grande quand on s'arrête sur la lettre.
  if (qalqalaColoree) {
    const finale = lettres.at(-1);
    const grande = ctx.finDeVerset && finale !== undefined && LETTRES_QALQALA.has(finale.base);
    sortie.push(
      grande
        ? {
            cle: "qalqala",
            libelle: "Qalqala kubrâ (grande, à l’arrêt)",
            arabe: "قلقلة كبرى",
            aide: "Rebond net et appuyé sur la lettre, car on s’y arrête",
          }
        : {
            cle: "qalqala",
            libelle: "Qalqala sughrâ (petite)",
            arabe: "قلقلة صغرى",
            aide: "Léger rebond de la lettre sans voyelle (ق ط ب ج د)",
          },
    );
  }
  return sortie;
}
