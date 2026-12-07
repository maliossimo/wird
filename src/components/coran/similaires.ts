"use client";

import { useEffect, useState } from "react";
import { chargerMutashabihat, type Mutashabihat } from "@/services/mutashabihat";

/** Versets déjà chargés pendant la visite (« sourate:verset » → réponse). */
const chargees = new Map<string, Promise<Mutashabihat | null>>();

function charger(cle: string): Promise<Mutashabihat | null> {
  let p = chargees.get(cle);
  if (!p) {
    const [sourate, verset] = cle.split(":");
    p = chargerMutashabihat({ lecture: "hafs", sourate, verset });
    // Un échec (réseau…) n'est pas gardé : on réessaiera à la prochaine ouverture.
    p.catch(() => chargees.delete(cle));
    chargees.set(cle, p);
  }
  return p;
}

export type EtatSimilaires =
  { etat: "chargement" } | { etat: "ok"; donnees: Mutashabihat } | { etat: "vide" } | { etat: "erreur" };

/** Versets qui ressemblent au verset `cle` (null : rien à charger). */
export function useSimilaires(cle: string | null): EtatSimilaires {
  const [reponse, setReponse] = useState<{ cle: string; etat: EtatSimilaires } | null>(null);
  useEffect(() => {
    if (!cle) return;
    let annule = false;
    charger(cle)
      .then((d) => !annule && setReponse({ cle, etat: d ? { etat: "ok", donnees: d } : { etat: "vide" } }))
      .catch(() => !annule && setReponse({ cle, etat: { etat: "erreur" } }));
    return () => {
      annule = true;
    };
  }, [cle]);
  return reponse && reponse.cle === cle ? reponse.etat : { etat: "chargement" };
}
