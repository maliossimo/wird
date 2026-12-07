/**
 * Mélodie d'une récitation : hauteur de la voix au fil du temps (méthode YIN), exprimée en « tons » au-dessus
 * d'une note de base. Calcul pur : le téléphone décode l'audio, ce fichier ne fait que les mathématiques.
 */

/** Une mesure toutes les 25 ms. */
export const PAS_MELODIE_S = 0.025;
/**
 * Une mesure est calculée sur 32 ms d'audio qui commencent à son instant nominal : sa vraie place dans le temps
 * est le milieu de cette fenêtre. Sans ce décalage, la courbe aurait 16 ms d'avance sur le son.
 */
export const DECALAGE_MELODIE_S = 0.016;

/** Voix humaine : de 70 à 500 Hz. */
const F_MIN = 70;
const F_MAX = 500;
const SEUIL_YIN = 0.12;
/** Une fenêtre est « voisée » si sa force dépasse cette part de la voix la plus forte du verset. */
const PART_ENERGIE = 0.09;
/** Une suite de mesures plus courte que cela (75 ms) est un parasite, pas une note. */
const MESURES_MIN = 3;

export interface Melodie {
  /** Durée entre deux mesures (secondes). */
  pas: number;
  /** Instant (secondes) de la première mesure ; 0 si absent. */
  decalage?: number;
  /** Hauteur de chaque mesure en tons au-dessus de la note de base ; null quand la voix ne chante pas (silence, souffle). */
  tons: (number | null)[];
}

/** Réduit la fréquence d'échantillonnage de moitié (moyenne de deux échantillons voisins). */
export function reduireDeMoitie(x: Float32Array): Float32Array {
  const n = Math.floor(x.length / 2);
  const sortie = new Float32Array(n);
  for (let i = 0; i < n; i++) sortie[i] = (x[2 * i]! + x[2 * i + 1]!) / 2;
  return sortie;
}

/**
 * Fréquence fondamentale (Hz) d'une fenêtre commençant à `debut`, ou null si la fenêtre n'est pas voisée.
 * `fenetre` : nombre d'échantillons comparés ; il faut `fenetre + tauMax` échantillons disponibles.
 */
export function frequenceFenetre(
  x: Float32Array,
  debut: number,
  frequence: number,
  seuilForce = 0.01,
): number | null {
  const tauMin = Math.max(2, Math.floor(frequence / F_MAX));
  const tauMax = Math.ceil(frequence / F_MIN);
  const fenetre = Math.ceil(frequence * 0.032);
  if (debut + fenetre + tauMax >= x.length) return null;

  // Fenêtre trop calme : on ne cherche pas de hauteur dans le bruit de fond.
  let energie = 0;
  for (let j = 0; j < fenetre; j++) energie += x[debut + j]! * x[debut + j]!;
  if (Math.sqrt(energie / fenetre) < seuilForce) return null;

  // Différence cumulée normalisée (YIN).
  const diff = new Float32Array(tauMax + 1);
  for (let tau = 1; tau <= tauMax; tau++) {
    let somme = 0;
    for (let j = 0; j < fenetre; j++) {
      const d = x[debut + j]! - x[debut + j + tau]!;
      somme += d * d;
    }
    diff[tau] = somme;
  }
  const cmnd = new Float32Array(tauMax + 1);
  cmnd[0] = 1;
  let cumul = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    cumul += diff[tau]!;
    cmnd[tau] = cumul === 0 ? 1 : (diff[tau]! * tau) / cumul;
  }

  // Premier creux sous le seuil, suivi jusqu'à son fond.
  let tau = -1;
  for (let t = tauMin; t < tauMax; t++) {
    if (cmnd[t]! < SEUIL_YIN) {
      while (t + 1 < tauMax && cmnd[t + 1]! < cmnd[t]!) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) return null;

  // Affinage : parabole passant par le creux et ses deux voisins.
  const a = cmnd[tau - 1]!;
  const b = cmnd[tau]!;
  const c = cmnd[tau + 1] ?? b;
  const denominateur = a - 2 * b + c;
  const decalage = denominateur === 0 ? 0 : (a - c) / (2 * denominateur);
  const periode = tau + Math.max(-1, Math.min(1, decalage));
  return frequence / periode;
}

/** Hauteurs (Hz, 0 = pas de voix) toutes les 25 ms. */
export function hauteursHz(x: Float32Array, frequence: number): number[] {
  const hop = Math.round(frequence * PAS_MELODIE_S);
  // La voix la plus forte du verset donne l'échelle : en dessous d'une petite part, c'est du bruit de fond.
  let crete = 0;
  for (let i = 0; i < x.length; i++) crete = Math.max(crete, Math.abs(x[i]!));
  const seuil = Math.max(0.01, crete * PART_ENERGIE);
  const resultat: number[] = [];
  for (let debut = 0; debut + hop < x.length; debut += hop)
    resultat.push(frequenceFenetre(x, debut, frequence, seuil) ?? 0);
  return resultat;
}

/** Instant (secondes) de la mesure `i` : le milieu de la fenêtre d'audio qui l'a produite. */
export const instantMesure = (m: Melodie, i: number) => (m.decalage ?? 0) + i * m.pas;

const mediane = (valeurs: number[]) => {
  const tri = [...valeurs].sort((p, q) => p - q);
  return tri[Math.floor(tri.length / 2)]!;
};

/**
 * Hauteurs en tons au-dessus de la note de base (le bas de la voix du verset). Les sauts d'octave isolés sont
 * ramenés, les mesures isolées supprimées et la courbe lissée.
 */
export function melodieDepuisHz(hz: readonly number[]): Melodie {
  const voisees = hz.filter((f) => f > 0);
  if (voisees.length < 4)
    return { pas: PAS_MELODIE_S, decalage: DECALAGE_MELODIE_S, tons: hz.map(() => null) };
  const triees = [...voisees].sort((p, q) => p - q);
  const base = triees[Math.floor(triees.length * 0.1)]!;

  // Demi-tons au-dessus de la base, octaves aberrantes ramenées près du voisin précédent.
  const demiTons: (number | null)[] = hz.map((f) => (f > 0 ? 12 * Math.log2(f / base) : null));
  let dernier: number | null = null;
  for (let i = 0; i < demiTons.length; i++) {
    let v = demiTons[i];
    if (v === null || v === undefined) continue;
    if (dernier !== null) {
      while (v - dernier > 9) v -= 12;
      while (dernier - v > 9) v += 12;
    }
    demiTons[i] = v;
    dernier = v;
  }

  // Les suites trop courtes sont des parasites : on les retire.
  const net: (number | null)[] = [...demiTons];
  for (let debut = 0; debut < net.length;) {
    if (net[debut] == null) {
      debut++;
      continue;
    }
    let fin = debut;
    while (fin < net.length && net[fin] != null) fin++;
    if (fin - debut < MESURES_MIN) for (let k = debut; k < fin; k++) net[k] = null;
    debut = fin;
  }
  // Médiane de 5 (125 ms : retire les à-coups sans effacer les ornements), puis moyenne de 3 ; le tracé est
  // ensuite adouci à l'affichage par une spline.
  const lissee = net.map((v, i) => {
    if (v === null || v === undefined) return null;
    const voisins: number[] = [];
    for (let k = i - 2; k <= i + 2; k++) {
      const w = net[k];
      if (w !== null && w !== undefined) voisins.push(w);
    }
    return mediane(voisins);
  });
  const tons = lissee.map((v, i) => {
    if (v === null) return null;
    const autour = [lissee[i - 1], v, lissee[i + 1]];
    const voisins = autour.filter((w): w is number => w != null);
    const moyenne = voisins.reduce((a, b) => a + b, 0) / voisins.length;
    return Math.round((moyenne / 2) * 100) / 100; // 1 ton = 2 demi-tons
  });
  return { pas: PAS_MELODIE_S, decalage: DECALAGE_MELODIE_S, tons };
}

/** Mélodie complète d'un enregistrement (échantillons mono à `frequence` Hz). */
export function melodieDe(x: Float32Array, frequence: number): Melodie {
  return melodieDepuisHz(hauteursHz(x, frequence));
}
