"use client";

import { useCallback, useState } from "react";

/** Ce que le mode récital montre, retenu par compte sur cet appareil. */
export interface ReglagesRecital {
  phonetique: boolean;
  traduction: boolean;
  courbe: boolean;
  /** Frise des mots : durée de chaque mot, madd et signes d'arrêt. */
  frise: boolean;
  /** Sens français de chaque mot, sous sa phonétique. */
  /** Taille de l'arabe : 0 petit, 1 moyen, 2 grand. */
  taille: 0 | 1 | 2;
  /** Couleurs du tajwid sur les mots, et nom de la règle du mot récité. */
  tajwid: boolean;
  /** Explication sous chaque règle (sinon : le nom seul, l'explication s'ouvre d'un toucher). */
  explications: boolean;
  /** Calage de la courbe sur le son, en millisecondes (positif : la courbe attend un peu plus). */
  calage: number;
}

export const REGLAGES_RECITAL: ReglagesRecital = {
  phonetique: true,
  traduction: true,
  courbe: true,
  frise: true,
  taille: 1,
  tajwid: true,
  explications: false,
  calage: 0,
};

export const CALAGE_MAX_MS = 400;

const cle = (compteId: string) => `recital-reglages:${compteId}`;

function lire(compteId: string): ReglagesRecital {
  try {
    const brut: unknown = JSON.parse(localStorage.getItem(cle(compteId)) ?? "null");
    if (!brut || typeof brut !== "object") return REGLAGES_RECITAL;
    const b = brut as Partial<ReglagesRecital>;
    return {
      phonetique: b.phonetique !== false,
      traduction: b.traduction !== false,
      courbe: b.courbe !== false,
      frise: b.frise !== false,
      taille: b.taille === 0 || b.taille === 2 ? b.taille : 1,
      tajwid: b.tajwid !== false,
      explications: b.explications === true,
      calage:
        typeof b.calage === "number" && Number.isFinite(b.calage)
          ? Math.max(-CALAGE_MAX_MS, Math.min(CALAGE_MAX_MS, Math.round(b.calage)))
          : 0,
    };
  } catch {
    return REGLAGES_RECITAL;
  }
}

/** Réglages du mode récital (lus au premier affichage, enregistrés à chaque changement). */
export function useReglagesRecital(compteId: string) {
  // Le récital ne s'affiche qu'après un toucher : jamais rendu sur le serveur, on peut lire tout de suite.
  const [reglages, setReglages] = useState<ReglagesRecital>(() =>
    typeof window === "undefined" ? REGLAGES_RECITAL : lire(compteId),
  );
  const modifier = useCallback(
    (m: Partial<ReglagesRecital>) => {
      setReglages((r) => {
        const n = { ...r, ...m };
        try {
          localStorage.setItem(cle(compteId), JSON.stringify(n));
        } catch {
          // stockage indisponible : le réglage vaut pour cette visite
        }
        return n;
      });
    },
    [compteId],
  );
  return { reglages, modifier };
}
