"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { chargerPageCoran, type PageCoran } from "@/services/coran";
import { choisirLecture, lecturePreferee } from "../preferences";
import { PageCoranComplete } from "./PageCoranComplete";

/**
 * Page « Lire » (export statique) : les paramètres de l'adresse sont lus sur l'appareil, puis la sourate
 * (ou la page du mushaf) est chargée depuis les fichiers du Coran.
 */
export function LecteurCoran() {
  const q = useSearchParams();
  const cle = q.toString();
  const [etat, setEtat] = useState<{ cle: string; page: PageCoran } | { cle: string; erreur: string } | null>(
    null,
  );

  useEffect(() => {
    const params = Object.fromEntries(new URLSearchParams(cle));
    // Sans lecture dans l'adresse : la lecture préférée ; avec : elle devient la préférée.
    if (params.lecture === "hafs" || params.lecture === "warsh") choisirLecture(params.lecture);
    else params.lecture = lecturePreferee();
    let actif = true;
    chargerPageCoran(params).then(
      (page) => actif && setEtat({ cle, page }),
      () =>
        actif && setEtat({ cle, erreur: "Impossible d’ouvrir cette page du Coran. Vérifie ta connexion." }),
    );
    return () => {
      actif = false;
    };
  }, [cle]);

  if (!etat || etat.cle !== cle)
    return (
      <main className="espace espace-coran" aria-busy="true">
        <p className="wird-chargement">Ouverture du Coran…</p>
      </main>
    );
  if ("erreur" in etat)
    return (
      <main className="espace espace-coran">
        <p className="carte-coran">{etat.erreur}</p>
      </main>
    );

  const du = Number(q.get("du"));
  const au = Number(q.get("au"));
  const reciterInitial =
    q.get("reciter") === "1" && Number.isInteger(du) && Number.isInteger(au) && du >= 1 && au >= du
      ? { du, au }
      : null;
  return (
    <PageCoranComplete
      p={etat.page}
      base="/lire/"
      choixLecture
      reciterInitial={reciterInitial}
      compteId="local"
    />
  );
}
