/**
 * Signes d'arrêt (waqf) du mushaf de Médine (Hafs) : où l'on peut ou non s'arrêter pour reprendre son souffle.
 * Les signes sont des caractères du texte, collés au mot ou isolés juste après lui.
 */

export type CleArret =
  "obligatoire" | "interdit" | "permis" | "continuer" | "arreter" | "alternatif" | "saktah";

export interface SigneArret {
  cle: CleArret;
  /** Le signe tel qu'il est écrit dans le mushaf (caractère combinant : il se pose sur la lettre qui précède). */
  signe: string;
  /** L'abréviation que les lecteurs connaissent (م, لا, ج, صلى, قلى…), lisible seule à l'écran. */
  lettre: string;
  libelle: string;
  aide: string;
}

const SIGNES: Record<string, SigneArret> = {
  "ۘ": {
    cle: "obligatoire",
    signe: "ۘ",
    lettre: "م",
    libelle: "Arrêt obligatoire",
    aide: "On s'arrête ici : continuer changerait le sens.",
  },
  "ۙ": {
    cle: "interdit",
    signe: "ۙ",
    lettre: "لا",
    libelle: "Ne pas s'arrêter",
    aide: "On enchaîne avec la suite, sans reprendre son souffle.",
  },
  "ۚ": {
    cle: "permis",
    signe: "ۚ",
    lettre: "ج",
    libelle: "Arrêt permis",
    aide: "On peut s'arrêter ou continuer : les deux se valent.",
  },
  "ۖ": {
    cle: "continuer",
    signe: "ۖ",
    lettre: "صلى",
    libelle: "Mieux vaut continuer",
    aide: "On peut s'arrêter, mais il vaut mieux enchaîner.",
  },
  "ۗ": {
    cle: "arreter",
    signe: "ۗ",
    lettre: "قلى",
    libelle: "Mieux vaut s'arrêter",
    aide: "On peut continuer, mais il vaut mieux s'arrêter.",
  },
  "ۛ": {
    cle: "alternatif",
    signe: "ۛ",
    lettre: "∴",
    libelle: "Arrêt à l'un des deux",
    aide: "Deux signes se répondent : on s'arrête à l'un des deux, pas aux deux.",
  },
  "ۜ": {
    cle: "saktah",
    signe: "ۜ",
    lettre: "س",
    libelle: "Courte pause (saktah)",
    aide: "Une petite coupure sans reprendre son souffle.",
  },
};

/** Le premier signe d'arrêt d'un morceau de texte ; null s'il n'y en a pas. */
export function signeArretDe(texte: string): SigneArret | null {
  for (const c of texte) {
    const s = SIGNES[c];
    if (s) return s;
  }
  return null;
}

/**
 * Signe d'arrêt qui suit chacun des mots d'un verset (dans l'ordre des mots) : collé au mot, ou isolé entre ce mot
 * et le suivant. `morceaux` vient de decouperMots (les espaces et les signes isolés ont `mot: null`).
 */
export function signesApresLesMots(
  morceaux: readonly { texte: string; mot: number | null }[],
): (SigneArret | null)[] {
  const resultat: (SigneArret | null)[] = [];
  for (const m of morceaux) {
    if (m.mot !== null) resultat.push(signeArretDe(m.texte));
    else if (resultat.length && resultat[resultat.length - 1] === null) {
      resultat[resultat.length - 1] = signeArretDe(m.texte);
    }
  }
  return resultat;
}
