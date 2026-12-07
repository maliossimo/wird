"use client";

import { Minus, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { LIMITES_OBJECTIFS, type Objectifs as TObjectifs } from "@/domain/quotidien";
import { changerObjectifs, lireObjectifs } from "@/services/quotidien";

type Cle = "minutes" | "versets" | "recitations";

const REGLAGES: { cle: Cle; libelle: string; aide: string; pas: number }[] = [
  { cle: "minutes", libelle: "Minutes par jour", aide: "Lecture, écoute et récitation", pas: 5 },
  { cle: "versets", libelle: "Versets récités par jour", aide: "En mode Réciter", pas: 5 },
  { cle: "recitations", libelle: "Récitations par jour", aide: "Passages récités", pas: 1 },
];

/** Réglage des objectifs quotidiens (0 : pas d'objectif). */
export function Objectifs() {
  const [o, setO] = useState<TObjectifs | null>(null);
  useEffect(() => setO(lireObjectifs()), []);
  if (!o) return null;
  const changer = (cle: Cle, valeur: number) => setO(changerObjectifs({ [cle]: valeur }));
  return (
    <section id="objectifs" className="wird-carte" aria-labelledby="titre-objectifs">
      <h2 id="titre-objectifs">Mes objectifs</h2>
      <p className="wird-doux">
        Le jour est fait quand tous les objectifs choisis sont atteints. 0 : pas d’objectif.
      </p>
      <ul className="wird-reglages">
        {REGLAGES.map(({ cle, libelle, aide, pas }) => (
          <li key={cle}>
            <span>
              <b>{libelle}</b>
              <small>{aide}</small>
            </span>
            <span className="wird-compteur">
              <button
                type="button"
                aria-label={`Moins (${libelle})`}
                onClick={() => changer(cle, Math.max(0, o[cle] - pas))}
                disabled={o[cle] <= 0}
              >
                <Minus size={18} aria-hidden="true" />
              </button>
              <output aria-live="polite">{o[cle]}</output>
              <button
                type="button"
                aria-label={`Plus (${libelle})`}
                onClick={() => changer(cle, Math.min(LIMITES_OBJECTIFS[cle], o[cle] + pas))}
                disabled={o[cle] >= LIMITES_OBJECTIFS[cle]}
              >
                <Plus size={18} aria-hidden="true" />
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
