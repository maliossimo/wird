"use client";

import { useEffect, useState } from "react";
import { chargerExplications, chargerTraduction } from "@/services/explications";
import type { ExplicationsAffichees } from "./types";

/** Texte français d'une sourate : la traduction (Hamidullah) ou l'explication (Al-Mukhtasar), QuranEnc.com. */
type TypeTexte = "traduction" | "explication";

/** Sourates déjà chargées pendant la visite. */
const chargees = new Map<string, Promise<ExplicationsAffichees>>();

function charger(type: TypeTexte, lecture: string, sourate: number): Promise<ExplicationsAffichees> {
  const cle = `${type}-${lecture}-${sourate}`;
  let p = chargees.get(cle);
  if (!p) {
    p = (type === "traduction" ? chargerTraduction : chargerExplications)({ lecture, sourate }).then((e) => {
      if (!e) throw new Error("indisponible");
      return e;
    });
    // Un échec (réseau…) n'est pas gardé : on réessaiera au prochain verset.
    p.catch(() => chargees.delete(cle));
    chargees.set(cle, p);
  }
  return p;
}

export interface TraductionAffichee {
  texte: string;
  source: ExplicationsAffichees["source"];
}

/** Traduction du verset `n` de la sourate ; null tant qu'elle arrive ou si elle est indisponible. */
export function useTraduction(
  lecture: string,
  sourate: number | null,
  n: number | null,
): TraductionAffichee | null {
  return useTexte("traduction", lecture, sourate, n, true);
}

/** Explication (Al-Mukhtasar) du verset `n` ; ne charge que si `actif` (quand la fiche est ouverte). */
export function useExplication(
  lecture: string,
  sourate: number | null,
  n: number | null,
  actif: boolean,
): TraductionAffichee | null {
  return useTexte("explication", lecture, sourate, n, actif);
}

function useTexte(
  type: TypeTexte,
  lecture: string,
  sourate: number | null,
  n: number | null,
  actif: boolean,
): TraductionAffichee | null {
  const [trouvee, setTrouvee] = useState<{ cle: string; valeur: TraductionAffichee | null } | null>(null);
  const cle = sourate && n ? `${type}-${lecture}-${sourate}-${n}` : null;
  useEffect(() => {
    if (!actif || !sourate || !n || !cle) return;
    let vivant = true;
    charger(type, lecture, sourate)
      .then((e) => {
        const versets = e.versets[n] ?? [];
        const texte = versets.map((v) => v.texte).join(" ");
        if (vivant) setTrouvee({ cle, valeur: texte ? { texte, source: e.source } : null });
      })
      .catch(() => {
        if (vivant) setTrouvee({ cle, valeur: null });
      });
    return () => {
      vivant = false;
    };
  }, [type, actif, lecture, sourate, n, cle]);
  return trouvee && trouvee.cle === cle ? trouvee.valeur : null;
}
