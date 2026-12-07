"use client";

import { useEffect, useState } from "react";
import { melodieDe, reduireDeMoitie, type Melodie } from "@/domain/melodie";

/** Fréquence à laquelle l'audio est décodé pour l'analyse (la voix n'a pas besoin de plus). */
const FREQUENCE = 16_000;
/** Au-delà, on n'analyse pas (une longue sourate d'un seul fichier) : la courbe serait trop lourde à calculer. */
const DUREE_MAX_S = 150;

/** Mélodies déjà calculées pendant la visite (adresse du fichier → mélodie). */
const calculees = new Map<string, Promise<Melodie | null>>();

async function calculer(url: string): Promise<Melodie | null> {
  const reponse = await fetch(url);
  if (!reponse.ok) return null;
  const octets = await reponse.arrayBuffer();
  const contexte = new OfflineAudioContext(1, 1, FREQUENCE);
  const audio = await contexte.decodeAudioData(octets);
  if (audio.duration > DUREE_MAX_S) return null;
  // Le contexte rééchantillonne à 16 kHz ; on réduit encore de moitié (8 kHz) pour un calcul léger.
  return melodieDe(reduireDeMoitie(audio.getChannelData(0)), FREQUENCE / 2);
}

/** Calcule (une fois) la mélodie d'un fichier audio du même site. Un échec n'est pas gardé. */
export function chargerMelodie(url: string): Promise<Melodie | null> {
  let p = calculees.get(url);
  if (!p) {
    p = calculer(url).catch(() => null);
    calculees.set(url, p);
    void p.then((m) => {
      if (m === null && calculees.get(url) === p) calculees.delete(url);
    });
  }
  return p;
}

export type EtatMelodie = "aucune" | "attente" | "prete" | "impossible";

/**
 * Mélodie du fichier `url` : `etat` dit pourquoi elle manque (pas d'adresse, calcul en cours, ou impossible :
 * hors ligne, fichier introuvable ou trop long). `reessayer` relance le calcul après un échec.
 */
export function useMelodie(url: string | null): {
  melodie: Melodie | null;
  etat: EtatMelodie;
  reessayer: () => void;
} {
  const [trouvee, setTrouvee] = useState<{ url: string; melodie: Melodie | null } | null>(null);
  const [essai, setEssai] = useState(0);
  useEffect(() => {
    if (!url) return;
    let actif = true;
    void chargerMelodie(url).then((melodie) => {
      if (actif) setTrouvee({ url, melodie });
    });
    return () => {
      actif = false;
    };
  }, [url, essai]);
  const reessayer = () => {
    setTrouvee(null);
    setEssai((n) => n + 1);
  };
  if (!url) return { melodie: null, etat: "aucune", reessayer };
  if (!trouvee || trouvee.url !== url) return { melodie: null, etat: "attente", reessayer };
  return { melodie: trouvee.melodie, etat: trouvee.melodie ? "prete" : "impossible", reessayer };
}
