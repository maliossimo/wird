"use client";

import { useEffect, useState } from "react";
import { dureeLisible, type BilanJour } from "@/domain/quotidien";
import { historique } from "@/services/quotidien";

const DATE = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** Les derniers jours où l'on a lu ou récité. */
export function Historique() {
  const [jours, setJours] = useState<BilanJour[] | null>(null);
  useEffect(() => setJours(historique(30)), []);
  if (!jours) return null;
  return (
    <section className="wird-carte" aria-labelledby="titre-historique">
      <h2 id="titre-historique">Mes derniers jours</h2>
      {jours.length === 0 ? (
        <p className="wird-doux">Rien encore : ouvre le Coran ou récite un passage, ça s’inscrira ici.</p>
      ) : (
        <ul className="wird-liste">
          {jours.map((j) => (
            <li key={j.jour} className={`wird-jour-ligne${j.fait ? " fait" : ""}`}>
              <span>{DATE.format(new Date(`${j.jour}T12:00:00Z`))}</span>
              <small>
                {dureeLisible(j.minutes)}
                {j.recitations
                  ? ` · ${j.recitations} récitation${j.recitations > 1 ? "s" : ""} (${j.versets} versets)`
                  : ""}
              </small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
