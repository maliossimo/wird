/**
 * Retrouver d'où l'on récite, d'après la voix seule : le téléphone écrit en lettres ce qu'il entend, et on cherche
 * cette suite de consonnes dans tout le Coran (Hafs). La recherche est tolérante : le modèle se trompe de temps en
 * temps et la récitation change certaines lettres (assimilation, mots liés). Pur et testé ; les données viennent de
 * scripts/squelette.py (le Coran réduit à ses consonnes, un verset par chaîne, mots séparés par une espace).
 */

/** Les 28 consonnes gardées (même liste que scripts/squelette.py). */
const CONSONNES = "بتثجحخدذرزسشصضطظعغفقكلمنهوي";
const CODE = new Map([...CONSONNES].map((c, i) => [c, i] as const));
const N = CONSONNES.length;
const Q = 4; // longueur des morceaux comparés
const COMBINAISONS = N ** Q;
/** Un morceau qui revient plus souvent que cela dans le Coran ne départage rien : on le laisse de côté. */
const OCCURRENCES_MAX = 600;
const LARGEUR_CASE = 8;

/** Ce que le modèle a entendu, réduit aux consonnes (il écrit aussi des voyelles et des signes : retirés). */
export function reduireEntendu(entendu: string): string {
  let s = "";
  for (const c of entendu) if (CODE.has(c)) s += c;
  return s;
}

export interface Corpus {
  /** Toutes les consonnes du Coran, mots bout à bout (sans espace). */
  texte: string;
  /** Début de chaque mot dans `texte`. */
  debutsMots: Int32Array;
  /** Verset (rang global, 0 à 6235) de chaque mot. */
  versetDuMot: Uint16Array;
  /** Sourate et verset de chaque verset (rang global). */
  versets: readonly (readonly [sourate: number, verset: number])[];
  /** Index des morceaux : positions de chaque morceau de Q lettres, rangées par morceau. */
  debutsIndex: Int32Array;
  positions: Int32Array;
}

/** Construit le corpus à partir du Coran réduit : `sourates[s - 1][v - 1]` = mots du verset, séparés par une espace. */
export function construireCorpus(sourates: readonly (readonly string[])[]): Corpus {
  let texte = "";
  const debuts: number[] = [];
  const versetDuMot: number[] = [];
  const versets: [number, number][] = [];
  sourates.forEach((vs, s) =>
    vs.forEach((verset, v) => {
      const rang = versets.length;
      versets.push([s + 1, v + 1]);
      for (const mot of verset.split(" ")) {
        if (!mot) continue;
        debuts.push(texte.length);
        versetDuMot.push(rang);
        texte += mot;
      }
    }),
  );

  const code = (i: number) => CODE.get(texte[i]!) ?? 0;
  const cle = (i: number) => ((code(i) * N + code(i + 1)) * N + code(i + 2)) * N + code(i + 3);
  const compte = new Int32Array(COMBINAISONS + 1);
  for (let i = 0; i + Q <= texte.length; i++) compte[cle(i) + 1]!++;
  for (let k = 0; k < COMBINAISONS; k++) compte[k + 1]! += compte[k]!;
  const positions = new Int32Array(Math.max(0, texte.length - Q + 1));
  const rempli = new Int32Array(COMBINAISONS);
  for (let i = 0; i + Q <= texte.length; i++) {
    const k = cle(i);
    positions[compte[k]! + rempli[k]!++] = i;
  }
  return {
    texte,
    debutsMots: Int32Array.from(debuts),
    versetDuMot: Uint16Array.from(versetDuMot),
    versets,
    debutsIndex: compte,
    positions,
  };
}

/** Rang du mot qui contient la position `p` du texte. */
function motA(corpus: Corpus, p: number): number {
  let bas = 0;
  let haut = corpus.debutsMots.length - 1;
  while (bas < haut) {
    const milieu = (bas + haut + 1) >> 1;
    if (corpus.debutsMots[milieu]! <= p) bas = milieu;
    else haut = milieu - 1;
  }
  return bas;
}

export interface Emplacement {
  sourate: number;
  verset: number;
}

export interface Localisation {
  /** Le verset où l'on récite en ce moment (celui du dernier mot entendu), et celui du premier mot entendu. */
  fin: Emplacement;
  debut: Emplacement;
  /** Part de lettres qui ne correspondent pas (0 : parfait). */
  ecart: number;
  /** Une autre place du Coran ressemble presque autant (ex. « فبأي آلاء ربكما تكذبان ») : écouter encore. */
  ambigu: boolean;
}

/** Plus petite distance d'édition entre `requete` et une partie quelconque de `fenetre` ; et où cette partie finit/commence. */
function meilleurePartie(requete: string, fenetre: string): { distance: number; debut: number; fin: number } {
  const n = requete.length;
  const m = fenetre.length;
  // Distance ; les départs et fins libres dans la fenêtre. Le début de la partie est suivi à côté.
  let prec = new Int32Array(m + 1);
  let precDebut = Int32Array.from({ length: m + 1 }, (_, j) => j);
  let cour = new Int32Array(m + 1);
  let courDebut = new Int32Array(m + 1);
  for (let i = 1; i <= n; i++) {
    cour[0] = i;
    courDebut[0] = 0;
    const ci = requete.charCodeAt(i - 1);
    for (let j = 1; j <= m; j++) {
      const sub = prec[j - 1]! + (ci === fenetre.charCodeAt(j - 1) ? 0 : 1);
      const sup = prec[j]! + 1;
      const ins = cour[j - 1]! + 1;
      if (sub <= sup && sub <= ins) {
        cour[j] = sub;
        courDebut[j] = precDebut[j - 1]!;
      } else if (sup <= ins) {
        cour[j] = sup;
        courDebut[j] = precDebut[j]!;
      } else {
        cour[j] = ins;
        courDebut[j] = courDebut[j - 1]!;
      }
    }
    [prec, cour] = [cour, prec];
    [precDebut, courDebut] = [courDebut, precDebut];
  }
  let meilleur = { distance: Infinity, debut: 0, fin: 0 };
  for (let j = 0; j <= m; j++) {
    if (prec[j]! < meilleur.distance) meilleur = { distance: prec[j]!, debut: precDebut[j]!, fin: j };
  }
  return meilleur;
}

/** Les lettres entendues les plus récentes seulement : c'est là qu'on récite. */
const REQUETE_MAX = 90;
const REQUETE_MIN = 14;

/**
 * Où dans le Coran se trouve ce que le modèle vient d'entendre ? null si c'est trop court ou si rien ne ressemble.
 * `ecart` est la part de lettres qui ne correspondent pas ; au-delà de ~0,45, mieux vaut écouter encore.
 */
export function localiser(entendu: string, corpus: Corpus): Localisation | null {
  const requete = reduireEntendu(entendu).slice(-REQUETE_MAX);
  if (requete.length < REQUETE_MIN) return null;

  // Chaque morceau de la requête vote pour la « diagonale » (place dans le Coran − place dans la requête).
  const cases = new Map<number, number>();
  for (let i = 0; i + Q <= requete.length; i++) {
    let k = 0;
    for (let d = 0; d < Q; d++) k = k * N + (CODE.get(requete[i + d]!) ?? 0);
    const de = corpus.debutsIndex[k]!;
    const a = corpus.debutsIndex[k + 1]!;
    if (a - de > OCCURRENCES_MAX) continue;
    for (let t = de; t < a; t++) {
      const c = Math.floor((corpus.positions[t]! - i + requete.length) / LARGEUR_CASE);
      cases.set(c, (cases.get(c) ?? 0) + 1);
    }
  }
  if (cases.size === 0) return null;
  // Une case et sa voisine comptent ensemble (un mot de plus ou de moins déplace la diagonale).
  const notes = [...cases.entries()]
    .map(([c, v]) => [c, v + (cases.get(c + 1) ?? 0) + (cases.get(c - 1) ?? 0)] as const)
    .sort((x, y) => y[1] - x[1]);
  const choisies: number[] = [];
  for (const [c] of notes) {
    if (choisies.every((x) => Math.abs(x - c) > 2)) choisies.push(c);
    if (choisies.length === 4) break;
  }

  const candidats = choisies
    .map((c) => {
      const debutFenetre = Math.max(0, c * LARGEUR_CASE - requete.length - 16);
      const finFenetre = Math.min(corpus.texte.length, c * LARGEUR_CASE + 2 * LARGEUR_CASE + 16);
      const p = meilleurePartie(requete, corpus.texte.slice(debutFenetre, finFenetre));
      return {
        ecart: p.distance / requete.length,
        debut: debutFenetre + p.debut,
        fin: debutFenetre + p.fin,
      };
    })
    .filter((x) => x.fin > x.debut)
    .sort((x, y) => x.ecart - y.ecart);
  const meilleur = candidats[0];
  if (!meilleur) return null;
  const autre = candidats.find((x) => x.fin <= meilleur.debut || x.debut >= meilleur.fin);
  const emplacement = (p: number): Emplacement => {
    const [sourate, verset] = corpus.versets[corpus.versetDuMot[motA(corpus, p)]!]!;
    return { sourate, verset };
  };
  return {
    debut: emplacement(meilleur.debut),
    fin: emplacement(Math.max(meilleur.debut, meilleur.fin - 1)),
    ecart: meilleur.ecart,
    ambigu: Boolean(autre && autre.ecart - meilleur.ecart < 0.08),
  };
}
