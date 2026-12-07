"use client";

import { Capacitor } from "@capacitor/core";
import { useEffect } from "react";
import { compteActif, surChangementDeCompte, synchroniser } from "@/services/compte";
import { CLES_SUIVI } from "@/services/quotidien";

/** Au bout de ce délai sans nouveau changement, le suivi part vers le compte (regroupe les envois). */
const REGROUPER_MS = 8_000;

/**
 * Ce qui tourne en fond, une fois par ouverture :
 * - le service worker (site web seulement : dans les applis, tout est déjà sur l'appareil) ;
 * - la sauvegarde du suivi vers le compte, s'il y en a un : à l'ouverture, après chaque changement,
 *   au retour du réseau et quand l'appli passe en arrière-plan. Un échec est silencieux : on réessaiera.
 */
export function Demarrage() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform() && "serviceWorker" in navigator && location.protocol === "https:")
      void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!compteActif()) return;
    let minuteur: ReturnType<typeof setTimeout> | undefined;
    const lancer = () => void synchroniser().catch(() => undefined);
    const plusTard = () => {
      clearTimeout(minuteur);
      minuteur = setTimeout(lancer, REGROUPER_MS);
    };
    const surChangement = (e: Event) => {
      const cle = (e as CustomEvent<string>).detail;
      if (CLES_SUIVI.includes(cle)) plusTard();
    };
    const surVisibilite = () => {
      if (document.visibilityState === "hidden") lancer();
    };
    lancer();
    window.addEventListener("wird-stockage", surChangement);
    window.addEventListener("online", lancer);
    document.addEventListener("visibilitychange", surVisibilite);
    const desabonner = surChangementDeCompte((u) => {
      if (u) lancer();
    });
    return () => {
      clearTimeout(minuteur);
      window.removeEventListener("wird-stockage", surChangement);
      window.removeEventListener("online", lancer);
      document.removeEventListener("visibilitychange", surVisibilite);
      desabonner();
    };
  }, []);

  return null;
}
