/**
 * Phonétique d'un mot du Coran (texte du Complexe du Roi Fahd, lecture Hafs), écrite en lettres latines :
 * « قَالَ » → « qāla », « ٱلۡكِتَٰبَ » → « l-kitāba ». Règles simples appliquées au texte voyellé ; c'est une
 * aide à la lecture, pas une transcription savante (le tajwid fin — idgham, ikhfa, madd — n'y est pas rendu).
 */

const CONSONNES: Record<string, string> = {
  ء: "ʾ", // ء
  أ: "ʾ", // أ
  ؤ: "ʾ", // ؤ
  إ: "ʾ", // إ
  ئ: "ʾ", // ئ
  ب: "b",
  ت: "t",
  ث: "th",
  ج: "j",
  ح: "ḥ",
  خ: "kh",
  د: "d",
  ذ: "dh",
  ر: "r",
  ز: "z",
  س: "s",
  ش: "sh",
  ص: "ṣ",
  ض: "ḍ",
  ط: "ṭ",
  ظ: "ẓ",
  ع: "ʿ",
  غ: "gh",
  ف: "f",
  ق: "q",
  ك: "k",
  ل: "l",
  م: "m",
  ن: "n",
  ه: "h",
  و: "w",
  ي: "y",
};
const TEH_MARBUTA = "ة";
const ALIF = "ا";
const ALIF_WASLA = "ٱ";
const ALEF_MAKSURA = "ى";
const TATWEEL = "ـ";
const WAW = "و";
const YEH = "ي";
/** Lettres « du soleil » : le lam de l'article s'y assimile. */
const SOLEIL = new Set("تثدذرزسشصضطظلن");

const LONGUES: Record<string, string> = { a: "ā", i: "ī", u: "ū" };

interface Groupe {
  lettre: string;
  voyelle: "a" | "i" | "u" | null;
  tanwin: "a" | "i" | "u" | null;
  shadda: boolean;
  sukun: boolean;
  maddah: boolean;
  alifVolant: boolean; // alif suscrit (ٰ) : voyelle longue « ā »
  petitWaw: boolean;
  petitYa: boolean;
}

function decouper(mot: string): Groupe[] {
  const groupes: Groupe[] = [];
  for (const c of mot) {
    const code = c.codePointAt(0)!;
    const estLettre = (code >= 0x621 && code <= 0x64a && c !== "ـ") || code === 0x671 || c === TATWEEL;
    if (estLettre) {
      groupes.push({
        lettre: c,
        voyelle: null,
        tanwin: null,
        shadda: false,
        sukun: false,
        maddah: false,
        alifVolant: false,
        petitWaw: false,
        petitYa: false,
      });
      continue;
    }
    const g = groupes[groupes.length - 1];
    if (!g) continue;
    switch (c) {
      case "َ":
        g.voyelle = "a";
        break;
      case "ُ":
        g.voyelle = "u";
        break;
      case "ِ":
        g.voyelle = "i";
        break;
      case "ً":
      case "ٞ":
        g.tanwin = "a";
        break;
      case "ٌ":
      case "ٗ":
        g.tanwin = "u";
        break;
      case "ٍ":
      case "ٖ":
        g.tanwin = "i";
        break;
      case "ّ":
        g.shadda = true;
        break;
      case "ْ":
      case "ۡ":
        g.sukun = true;
        break;
      case "ٓ":
        g.maddah = true;
        break;
      case "ٰ":
        g.alifVolant = true;
        break;
      case "ۥ":
        g.petitWaw = true;
        break;
      case "ۦ":
      case "ۧ":
        g.petitYa = true;
        break;
      default:
        break; // hamza suscrite, signes de pause… : sans effet sur le son
    }
  }
  return groupes;
}

const sansSigne = (g: Groupe) =>
  g.voyelle === null && g.tanwin === null && !g.shadda && !g.sukun && !g.petitWaw && !g.petitYa;

const PREFIXES = new Set(["\u0648", "\u0641", "\u0628", "\u0644", "\u0643"]); // و ف ب ل ك

interface Morceau {
  t: string;
  type: "c" | "v" | "tanwin" | "autre";
}

/**
 * Phonétique d'un mot arabe voyellé.
 * @param apresMot  le mot en suit un autre dans le verset : l'alif de liaison (ٱ) ne se prononce pas
 * @param finDeVerset  dernier mot du verset : on s'arrête dessus (la voyelle finale tombe)
 */
export function phonetiqueMot(
  mot: string,
  { apresMot = false, finDeVerset = false }: { apresMot?: boolean; finDeVerset?: boolean } = {},
): string {
  const g = decouper(mot);
  if (g.length === 0) return "";
  // Un tanwin écrit « ouvert » juste avant un alif est un fathatan (« صَبِيّٗا »).
  g.forEach((x, k) => {
    const suivant = g[k + 1];
    if (
      x.tanwin &&
      suivant &&
      (suivant.lettre === ALIF || suivant.lettre === ALEF_MAKSURA) &&
      sansSigne(suivant)
    )
      x.tanwin = "a";
  });

  const sortie: Morceau[] = [];
  let derniere: number | null = null; // indice de la dernière voyelle brève posée (pour la prolonger)
  const poser = (t: string, type: Morceau["type"]) => sortie.push({ t, type });
  const voyelle = (v: "a" | "i" | "u") => {
    poser(v, "v");
    derniere = sortie.length - 1;
  };
  const allonger = (v: "a" | "i" | "u") => {
    if (derniere !== null && derniere === sortie.length - 1) {
      sortie[derniere]!.t = LONGUES[v]!;
      derniere = null;
    } else {
      poser(LONGUES[v]!, "autre");
    }
  };

  // Article « al » : alif de liaison en tête, ou après une particule d'une lettre (wa-, bi-, li-, fa-, ka-).
  const posWasla =
    g[0]!.lettre === ALIF_WASLA ? 0 : g[1]?.lettre === ALIF_WASLA && PREFIXES.has(g[0]!.lettre) ? 1 : -1;
  const lamArticle = posWasla >= 0 ? g[posWasla + 1] : undefined;
  const article = Boolean(
    lamArticle && lamArticle.lettre === "\u0644" && !lamArticle.shadda && lamArticle.voyelle === null,
  );
  const apresArticle = article ? g[posWasla + 2] : undefined;
  const soleil = Boolean(article && apresArticle?.shadda);

  // Particule collée (wa-, fa-) sur un mot assez long : trait d'union.
  const lettresDuMot = g.filter((x) => x.lettre !== TATWEEL).length;
  const particule =
    posWasla !== 0 &&
    (article ||
      ((g[0]!.lettre === WAW || g[0]!.lettre === "\u0641") &&
        g[0]!.voyelle === "a" &&
        !g[0]!.alifVolant &&
        !g[0]!.shadda &&
        lettresDuMot >= 4 &&
        g[1] !== undefined &&
        g[1].lettre !== ALIF));

  for (let i = 0; i < g.length; i++) {
    const x = g[i]!;
    const suivant = g[i + 1];
    const precedent = g[i - 1];
    const L = x.lettre;

    if (L === TATWEEL) {
      if (x.alifVolant) allonger("a");
      continue;
    }
    if (L === ALIF_WASLA) {
      if (i === 0 && !apresMot) {
        if (article) poser("a", "autre");
        else poser(g[2]?.voyelle === "u" ? "u" : "i", "autre");
      }
      continue;
    }
    // Le lam de l'article : assimilé devant une lettre du soleil, sinon « l- » (« al- » en tête).
    if (article && i === posWasla + 1) {
      if (!soleil) poser("l", "c");
      if (posWasla === 0 && apresMot && !soleil) sortie[sortie.length - 1]!.t = "l";
      if (!soleil) poser("-", "autre");
      continue;
    }
    // Particule : le trait d'union vient après sa voyelle.
    // (posé plus bas, après la voyelle de la première lettre)

    // Lettres de prolongation et alif muet.
    const madd = (L === ALIF || L === ALEF_MAKSURA || L === WAW || L === YEH) && sansSigne(x);
    if (madd && i > 0) {
      const v = precedent?.voyelle ?? (precedent?.alifVolant ? "a" : null);
      const apresTanwin = precedent?.tanwin === "a";
      if (L === ALIF || L === ALEF_MAKSURA) {
        if (apresTanwin) continue;
        if (x.maddah) {
          allonger("a");
          continue;
        }
        if (v === "a") {
          allonger("a");
          continue;
        }
        continue; // alif muet (« كَفَرُواْ »)
      }
      if (L === WAW && v === "u") {
        allonger("u");
        continue;
      }
      if (L === YEH && v === "i") {
        allonger("i");
        continue;
      }
    }
    if (L === ALIF && x.sukun) continue; // alif muet marqué d'un sukun
    if (L === ALIF && x.maddah) {
      poser("ʾ", "c");
      voyelle("a");
      allonger("a");
      continue;
    }
    // Waw ou ya écrit par convention (« ٱلصَّلَوٰةِ », « ٱلۡحَيَوٰةُ ») : seul l'alif suscrit se lit.
    if ((L === WAW || L === YEH) && x.alifVolant && x.voyelle === null && !x.shadda) {
      allonger("a");
      continue;
    }

    const son = L === TEH_MARBUTA ? "t" : (CONSONNES[L] ?? (L === ALIF ? "ʾ" : ""));
    if (!son) continue;

    // Consonne sans voyelle ni signe devant une lettre doublée : assimilée (idgham).
    if (sansSigne(x) && suivant?.shadda && !x.alifVolant && !x.maddah) continue;

    // Lettre doublée : « ṣ-ṣ » après l'article, « ll » pour le lam, sinon la lettre répétée.
    let consonne = son;
    if (x.shadda) {
      if (soleil && i === posWasla + 2) consonne = son === "l" ? "ll" : `${son}-${son}`;
      else consonne = `${son}${son}`;
    }
    poser(consonne, "c");

    if (x.voyelle) voyelle(x.voyelle);
    else if (x.tanwin) poser(x.tanwin === "a" ? "an" : x.tanwin === "i" ? "in" : "un", "tanwin");
    else if (x.alifVolant) {
      voyelle("a");
      allonger("a");
    }
    if (x.voyelle && x.alifVolant) allonger("a");
    // « لِلَّهِ », « ٱللَّهِ » : l'alif de Allah n'est pas écrit.
    const motAllah =
      (soleil && i === posWasla + 2) || (precedent?.lettre === "\u0644" && precedent.voyelle === "i");
    if (
      L === "\u0644" &&
      x.shadda &&
      x.voyelle === "a" &&
      suivant?.lettre === "\u0647" &&
      !x.alifVolant &&
      motAllah
    )
      allonger("a");
    if (x.petitWaw) allonger("u");
    if (x.petitYa) allonger("i");
    if (x.maddah) allonger(x.voyelle ?? "a");

    if (particule && i === 0) poser("-", "autre");
  }

  // Pause en fin de verset : la voyelle finale tombe, le tanwin « an » devient « ā », ta marbuta → « h ».
  if (finDeVerset && sortie.length > 0) {
    const dernier = sortie[sortie.length - 1]!;
    const lettreFinale = g[g.length - 1]!;
    if (dernier.type === "tanwin") {
      if (dernier.t === "an") dernier.t = "ā";
      else sortie.pop();
    } else if (dernier.type === "v") {
      sortie.pop();
    }
    const fin = sortie[sortie.length - 1];
    if (lettreFinale.lettre === TEH_MARBUTA && fin && fin.type === "c" && fin.t === "t") fin.t = "h";
  }

  return sortie
    .map((s) => s.t)
    .join("")
    .replace(/-{2,}/g, "-")
    .replace(/-$/, "");
}
