"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { noterTemps } from "@/services/quotidien";

/** Le temps n'est compté que si l'on a touché l'écran (ou qu'un son joue) depuis moins de 2 minutes. */
const INACTIF_APRES_MS = 120_000;
const PAS_MS = 15_000;

/** Un son joue (écoute d'une récitation) ou le micro écoute (Réciter) : l'utilisateur est bien là. */
function sonActif(): boolean {
  if (document.documentElement.dataset.micro === "1") return true;
  return Array.from(document.querySelectorAll("audio")).some((a) => !a.paused);
}

/**
 * Compte le temps passé sur le Coran (lecture, écoute, récitation), pour l'objectif en minutes.
 * Seulement sur les écrans du Coran, écran visible et utilisateur présent ; ajouté toutes les 15 s.
 */
export function ChronoCoran() {
  const chemin = usePathname() ?? "/";
  const surLeCoran = chemin.startsWith("/lire") || chemin.startsWith("/reciter");

  useEffect(() => {
    if (!surLeCoran) return;
    let derniereActivite = Date.now();
    let dernierPas = Date.now();
    const activite = () => {
      derniereActivite = Date.now();
    };
    const evenements = ["pointerdown", "keydown", "scroll", "wheel", "touchmove"] as const;
    for (const e of evenements) window.addEventListener(e, activite, { passive: true });
    const pas = () => {
      const maintenant = Date.now();
      const ecoule = Math.min(PAS_MS * 2, maintenant - dernierPas) / 1000;
      dernierPas = maintenant;
      const present = maintenant - derniereActivite < INACTIF_APRES_MS || sonActif();
      if (document.visibilityState === "visible" && present) noterTemps(Math.round(ecoule));
    };
    const minuteur = setInterval(pas, PAS_MS);
    const surVisibilite = () => {
      if (document.visibilityState === "hidden") pas();
      else dernierPas = Date.now();
    };
    document.addEventListener("visibilitychange", surVisibilite);
    return () => {
      pas();
      clearInterval(minuteur);
      document.removeEventListener("visibilitychange", surVisibilite);
      for (const e of evenements) window.removeEventListener(e, activite);
    };
  }, [surLeCoran]);

  return null;
}
