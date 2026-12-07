"use client";

import { X } from "lucide-react";
import { useState } from "react";
import type { MaddMot } from "@/domain/frise";
import type { RegleMot } from "@/domain/reglesMot";
import type { SigneArret } from "@/domain/signesArret";
import { useExplication, useTraduction } from "./traduction";

export interface MotDeFiche {
  texte: string;
  phonetique: string;
  regles: RegleMot[];
  madd: MaddMot | null;
  arret: SigneArret | null;
}

const sansNotes = (t: string) => t.replace(/\s*\[\d+\]/g, "").trim();

/**
 * « Comprendre » : une feuille avec deux onglets. « Ce mot » : sa prononciation, les règles qui s'y appliquent,
 * la durée de son madd et le signe d'arrêt. « Contexte » : le verset d'avant, celui d'après et l'explication du verset.
 */
export function FicheRecital({
  lecture,
  sourate,
  n,
  nomLatin,
  mot,
  onFermer,
}: {
  lecture: "hafs" | "warsh";
  sourate: number;
  n: number;
  nomLatin: string;
  mot: MotDeFiche | null;
  onFermer: () => void;
}) {
  const [onglet, setOnglet] = useState<"mot" | "contexte">("mot");
  return (
    <div className="recital-voile" onClick={onFermer}>
      <section
        className="recital-panneau recital-fiche"
        role="dialog"
        aria-modal="true"
        aria-label="Comprendre ce verset"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <h2>
            Sourate {nomLatin} · verset {n}
          </h2>
          <button type="button" onClick={onFermer} aria-label="Fermer">
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div className="recital-fiche-onglets" role="tablist">
          <button type="button" role="tab" aria-selected={onglet === "mot"} onClick={() => setOnglet("mot")}>
            Ce mot
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={onglet === "contexte"}
            onClick={() => setOnglet("contexte")}
          >
            Contexte
          </button>
        </div>
        {onglet === "mot" ? <CeMot mot={mot} /> : <Contexte lecture={lecture} sourate={sourate} n={n} />}
      </section>
    </div>
  );
}

function CeMot({ mot }: { mot: MotDeFiche | null }) {
  if (!mot) {
    return <p className="recital-fiche-vide">Touche un mot du verset, puis rouvre cette fiche.</p>;
  }
  return (
    <div className="recital-fiche-corps">
      <p className="recital-fiche-arabe" lang="ar" dir="rtl">
        {mot.texte}
      </p>
      {mot.phonetique ? <p className="recital-fiche-phonetique">{mot.phonetique}</p> : null}
      {mot.madd ? (
        <p className="recital-fiche-ligne">
          <span>Durée</span>Madd : {mot.madd.temps}
        </p>
      ) : null}
      {mot.arret ? (
        <p className="recital-fiche-ligne">
          <span lang="ar" className="recital-fiche-signe" data-arret={mot.arret.cle}>
            {mot.arret.lettre}
          </span>
          {mot.arret.libelle} : {mot.arret.aide}
        </p>
      ) : null}
      {mot.regles.length ? (
        <ul className="recital-fiche-regles">
          {mot.regles.map((r) => (
            <li key={r.cle} className={`recital-regle tj-fond-${r.cle}`}>
              <span className="recital-regle-nom">
                {r.libelle} <span lang="ar">{r.arabe}</span>
              </span>
              <span className="recital-regle-aide">{r.aide}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Contexte({ lecture, sourate, n }: { lecture: "hafs" | "warsh"; sourate: number; n: number }) {
  const avant = useTraduction(lecture, sourate, n > 1 ? n - 1 : null);
  const apres = useTraduction(lecture, sourate, n + 1);
  const explication = useExplication(lecture, sourate, n, true);
  return (
    <div className="recital-fiche-corps">
      {avant ? (
        <p className="recital-fiche-contexte">
          <span>Verset {n - 1}</span>
          {sansNotes(avant.texte)}
        </p>
      ) : null}
      {explication ? (
        <p className="recital-fiche-contexte recital-fiche-explication">
          <span>Explication du verset {n}</span>
          {sansNotes(explication.texte)}
          <small>
            {explication.source.titre} · {explication.source.editeur}
            {explication.source.version ? ` (version ${explication.source.version})` : ""}
          </small>
        </p>
      ) : (
        <p className="recital-fiche-vide">Explication indisponible pour l’instant.</p>
      )}
      {apres ? (
        <p className="recital-fiche-contexte">
          <span>Verset {n + 1}</span>
          {sansNotes(apres.texte)}
        </p>
      ) : null}
    </div>
  );
}
