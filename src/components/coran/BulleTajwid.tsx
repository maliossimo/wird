"use client";

import { useEffect, useRef } from "react";
import { FAMILLES_TAJWID } from "@/domain/coran";

export interface BulleOuverte {
  /** « sourate:verset » touché. */
  cle: string;
  /** Famille de la règle (clé de FAMILLES_TAJWID). */
  famille: string;
  /** Centre et haut/bas de la lettre touchée, en pixels de la fenêtre. */
  x: number;
  haut: number;
  bas: number;
}

const DUREE_MS = 7000;

/**
 * Bulle au-dessus de la lettre colorée touchée : le nom de la règle et ce qu'il faut faire
 * (« Madd naturel (2 temps) — Allonger de 2 temps »). Un toucher ailleurs, ou le défilement, la ferme.
 */
export function BulleTajwid({
  bulle,
  onFermer,
  onVerset,
}: {
  bulle: BulleOuverte | null;
  onFermer: () => void;
  /** Ouvre les actions du verset (écouter, mémoriser…). */
  onVerset: (cle: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!bulle) return;
    const minuterie = setTimeout(onFermer, DUREE_MS);
    const dehors = (e: Event) => {
      if (e.target instanceof Node && ref.current?.contains(e.target)) return;
      onFermer();
    };
    const touche = (e: KeyboardEvent) => e.key === "Escape" && onFermer();
    // Le toucher qui a ouvert la bulle est déjà passé : on écoute le suivant.
    const attente = setTimeout(() => document.addEventListener("pointerdown", dehors, true), 0);
    window.addEventListener("scroll", onFermer, { passive: true, once: true });
    window.addEventListener("keydown", touche);
    return () => {
      clearTimeout(minuterie);
      clearTimeout(attente);
      document.removeEventListener("pointerdown", dehors, true);
      window.removeEventListener("scroll", onFermer);
      window.removeEventListener("keydown", touche);
    };
  }, [bulle, onFermer]);

  if (!bulle) return null;
  const f = FAMILLES_TAJWID.find((x) => x.cle === bulle.famille);
  if (!f) return null;
  const marge = 12;
  const largeur = Math.min(320, window.innerWidth - 2 * marge);
  const gauche = Math.min(Math.max(bulle.x - largeur / 2, marge), window.innerWidth - largeur - marge);
  // Au-dessus de la lettre ; en dessous si elle est trop près du haut de l'écran.
  const dessus = bulle.haut > 120;
  return (
    <div
      ref={ref}
      className={`bulle-tajwid ${dessus ? "dessus" : "dessous"}`}
      role="status"
      style={{
        left: gauche,
        width: largeur,
        top: dessus ? bulle.haut - 10 : bulle.bas + 10,
        ["--pointe" as string]: `${Math.min(Math.max(bulle.x - gauche, 18), largeur - 18)}px`,
      }}
    >
      <p className="bulle-tajwid-titre">
        <span className={`tj-pastille tj-${f.cle}`} aria-hidden="true" />
        <b>{f.libelle}</b>
        <span lang="ar" dir="rtl">
          {f.arabe}
        </span>
      </p>
      <p className="bulle-tajwid-aide">{f.aide}</p>
      <button type="button" className="bulle-tajwid-verset" onClick={() => onVerset(bulle.cle)}>
        Actions du verset ›
      </button>
    </div>
  );
}
