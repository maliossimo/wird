"use client";

import { RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { sourateARevoir, type SourateARevoir } from "@/services/revision";

/** Les sourates où des mots restent à revoir (ratés lors des récitations, pas encore réussis deux fois). */
export function ARevoir() {
  const [liste, setListe] = useState<SourateARevoir[] | null>(null);
  useEffect(() => setListe(sourateARevoir()), []);
  if (!liste?.length) return null;
  return (
    <section className="wird-carte" aria-labelledby="titre-a-revoir">
      <h2 id="titre-a-revoir">À revoir</h2>
      <ul className="wird-liste">
        {liste.map((s) => (
          <li key={`${s.lecture}-${s.sourate}`}>
            <Link
              href={`/lire/?lecture=${s.lecture}&sourate=${s.sourate}&du=${s.du}&au=${s.au}&reciter=1`}
              className="wird-ligne"
            >
              <RotateCcw size={18} aria-hidden="true" />
              <span>
                <b>
                  {s.sourate}. {s.nomLatin}
                </b>
                <small>
                  {s.mots.length} mot{s.mots.length > 1 ? "s" : ""} à revoir · versets {s.du}
                  {s.au > s.du ? `–${s.au}` : ""}
                </small>
              </span>
              <span lang="ar" dir="rtl" className="wird-arabe">
                {s.mots
                  .slice(0, 3)
                  .map((m) => m.mot)
                  .join(" · ")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
