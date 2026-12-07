/**
 * Règles pures du mode récital : entraînement (mots cachés), coupure en lignes de la carte à partager.
 */

/** Entraînement : ce qui reste visible pendant qu'on récite de mémoire. */
export type Entrainement = "normal" | "tiers" | "deuxTiers" | "tout" | "phonetique";

export const ENTRAINEMENTS: readonly Entrainement[] = ["normal", "tiers", "deuxTiers", "tout", "phonetique"];

export const LIBELLE_ENTRAINEMENT: Record<Entrainement, string> = {
  normal: "Tout voir",
  tiers: "⅓ caché",
  deuxTiers: "⅔ caché",
  tout: "Tout caché",
  phonetique: "Phonétique seule",
};

/** Un mot sur trois, deux sur trois, tous (rang : 0 pour le premier mot du verset). */
function dansLaPartieCachee(e: Entrainement, rang: number): boolean {
  if (e === "tiers") return rang % 3 === 1;
  if (e === "deuxTiers") return rang % 3 !== 0;
  return e === "tout" || e === "phonetique";
}

/** Le mot arabe est-il masqué ? (`vu` : déjà touché, ou récité à l'instant.) */
export function arabeCache(e: Entrainement, rang: number, vu: boolean): boolean {
  return e !== "normal" && dansLaPartieCachee(e, rang) && !vu;
}

/** La phonétique est-elle masquée ? « Phonétique seule » la garde toujours ; « Tout caché » la masque aussi. */
export function phonetiqueCachee(e: Entrainement, rang: number, vu: boolean): boolean {
  return (e === "tiers" || e === "deuxTiers" || e === "tout") && dansLaPartieCachee(e, rang) && !vu;
}

/**
 * Coupe des mots en lignes de largeur au plus `max` (un mot plus large occupe seul sa ligne).
 * `largeurs` : largeur de chaque mot ; `espace` : largeur entre deux mots. Renvoie les rangs des mots, ligne par ligne.
 */
export function couperEnLignes(largeurs: readonly number[], max: number, espace: number): number[][] {
  const lignes: number[][] = [];
  let ligne: number[] = [];
  let taille = 0;
  largeurs.forEach((l, i) => {
    const avec = ligne.length ? taille + espace + l : l;
    if (ligne.length && avec > max) {
      lignes.push(ligne);
      ligne = [i];
      taille = l;
    } else {
      ligne.push(i);
      taille = avec;
    }
  });
  if (ligne.length) lignes.push(ligne);
  return lignes;
}
