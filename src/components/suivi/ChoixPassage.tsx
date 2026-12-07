"use client";

import { Mic } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Selecteur } from "@/components/Selecteur";
import type { Lecture } from "@/domain/lectures";
import { listerSourates } from "@/services/coran";
import { lecturePreferee } from "../preferences";

const MAX_VERSETS = 40;

/** Choisir une sourate et des versets, puis réciter (mode « Réciter » du lecteur). */
export function ChoixPassage() {
  const [lecture, setLecture] = useState<Lecture>("hafs");
  useEffect(() => setLecture(lecturePreferee()), []);
  const sourates = useMemo(() => listerSourates(lecture), [lecture]);
  const [sourate, setSourate] = useState(1);
  const [du, setDu] = useState(1);
  const [au, setAu] = useState(7);
  const nb = sourates.find((s) => s.numero === sourate)?.nbVersets ?? 7;

  const choisirSourate = (n: number) => {
    const total = sourates.find((s) => s.numero === n)?.nbVersets ?? 1;
    setSourate(n);
    setDu(1);
    setAu(Math.min(total, 5));
  };
  const versets = (depuis: number, jusqua: number) =>
    Array.from({ length: Math.max(0, jusqua - depuis + 1) }, (_, i) => ({
      valeur: String(depuis + i),
      libelle: `Verset ${depuis + i}`,
    }));

  const lien = `/lire/?lecture=${lecture}&sourate=${sourate}&du=${du}&au=${au}&reciter=1`;
  return (
    <section className="wird-carte" aria-labelledby="titre-passage">
      <h2 id="titre-passage">Réciter un passage</h2>
      <p className="wird-doux">
        Choisis les versets : l’appli te suit mot à mot et relève les fautes de tajwid.
      </p>
      <div className="wird-champs">
        <Selecteur
          titre="Sourate"
          valeur={String(sourate)}
          onChange={(v) => choisirSourate(Number(v))}
          recherche
          options={sourates.map((s) => ({
            valeur: String(s.numero),
            libelle: s.nomLatin,
            prefixe: String(s.numero),
            arabe: s.nomAr,
            detail: `${s.nbVersets} versets`,
          }))}
        />
        <div className="wird-champs-ligne">
          <Selecteur
            titre="Du verset"
            valeur={String(du)}
            onChange={(v) => {
              const n = Number(v);
              setDu(n);
              if (au < n || au - n >= MAX_VERSETS) setAu(Math.min(nb, n + 4));
            }}
            options={versets(1, nb)}
          />
          <Selecteur
            titre="Au verset"
            valeur={String(au)}
            onChange={(v) => setAu(Number(v))}
            options={versets(du, Math.min(nb, du + MAX_VERSETS - 1))}
          />
        </div>
      </div>
      <Link href={lien} className="bouton wird-bouton-large">
        <Mic size={18} aria-hidden="true" /> Réciter
      </Link>
    </section>
  );
}
