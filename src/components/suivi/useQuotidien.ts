"use client";

import { useEffect, useState } from "react";
import { CLES_SUIVI, etatDuJour, type EtatDuJour } from "@/services/quotidien";

/**
 * L'état du jour (objectifs, série, semaine), recalculé quand le suivi change : dans cette page,
 * dans un autre onglet (événement « storage »), ou au passage à minuit (vérifié chaque minute).
 */
export function useQuotidien(): EtatDuJour | null {
  const [etat, setEtat] = useState<EtatDuJour | null>(null);
  useEffect(() => {
    const maj = () => setEtat(etatDuJour());
    maj();
    const surChangement = (e: Event) => {
      const cle = e instanceof StorageEvent ? e.key : (e as CustomEvent<string>).detail;
      if (cle === null || CLES_SUIVI.includes(cle)) maj();
    };
    window.addEventListener("wird-stockage", surChangement);
    window.addEventListener("storage", surChangement);
    const minute = setInterval(maj, 60_000);
    return () => {
      window.removeEventListener("wird-stockage", surChangement);
      window.removeEventListener("storage", surChangement);
      clearInterval(minute);
    };
  }, []);
  return etat;
}
