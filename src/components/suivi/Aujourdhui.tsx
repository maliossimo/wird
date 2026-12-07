"use client";

import { AudioWaveform, BookOpen, Flame, Target } from "lucide-react";
import Link from "next/link";
import { dureeLisible, jourDeSemaine } from "@/domain/quotidien";
import { ContinuerLecture } from "@/components/coran/ContinuerLecture";
import { Anneau } from "./Anneau";
import { useQuotidien } from "./useQuotidien";

const LETTRES = ["D", "L", "M", "M", "J", "V", "S"];
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

/** L'écran d'accueil : le wird du jour (objectifs), la série, la semaine, et de quoi s'y mettre. */
export function Aujourdhui() {
  const etat = useQuotidien();
  if (!etat) return <p className="wird-chargement">Un instant…</p>;
  const { aujourdhui: j, objectifs: o, serie } = etat;
  const lignes = [
    o.minutes > 0
      ? {
          libelle: "Temps",
          fait: dureeLisible(j.minutes),
          cible: dureeLisible(o.minutes),
          ok: j.minutes >= o.minutes,
        }
      : null,
    o.versets > 0
      ? {
          libelle: "Versets récités",
          fait: String(j.versets),
          cible: String(o.versets),
          ok: j.versets >= o.versets,
        }
      : null,
    o.recitations > 0
      ? {
          libelle: "Récitations",
          fait: String(j.recitations),
          cible: String(o.recitations),
          ok: j.recitations >= o.recitations,
        }
      : null,
  ].filter((l) => l !== null);

  return (
    <div className="wird-pile">
      <section className="wird-carte wird-jour" aria-labelledby="titre-jour">
        <h2 id="titre-jour" className="sr-only">
          Mon wird aujourd’hui
        </h2>
        <Anneau
          progression={j.progression}
          libelle={`Objectif du jour fait à ${Math.round(j.progression * 100)} %`}
        >
          <b>{Math.round(j.progression * 100)} %</b>
          <small>{j.fait ? "Fait, bravo !" : "du wird du jour"}</small>
        </Anneau>
        {lignes.length ? (
          <ul className="wird-objectifs">
            {lignes.map((l) => (
              <li key={l.libelle} className={l.ok ? "ok" : ""}>
                <span>{l.libelle}</span>
                <b>
                  {l.fait} <small>/ {l.cible}</small>
                </b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="wird-doux">Pas d’objectif : chaque jour où tu lis ou récites compte.</p>
        )}
        <Link href="/suivi/#objectifs" className="wird-lien">
          <Target size={16} aria-hidden="true" /> Mes objectifs
        </Link>
      </section>

      <section className="wird-carte wird-serie" aria-label="Ma régularité">
        <p>
          <Flame size={20} aria-hidden="true" className={serie.aSauver ? "a-sauver" : ""} />
          <b>{pluriel(serie.actuelle, "jour")}</b> d’affilée
          {serie.record > serie.actuelle ? <small> · record {pluriel(serie.record, "jour")}</small> : null}
        </p>
        {serie.aSauver ? <p className="wird-doux">Un petit passage aujourd’hui garde ta série.</p> : null}
        <ol className="wird-semaine">
          {etat.semaine.map((b) => (
            <li key={b.jour} className={b.fait ? "fait" : b.actif ? "actif" : ""} title={b.jour}>
              <i aria-hidden="true" style={{ ["--p" as string]: String(b.progression) }} />
              <small>{LETTRES[jourDeSemaine(b.jour)]}</small>
            </li>
          ))}
        </ol>
      </section>

      <ContinuerLecture />

      <div className="wird-actions">
        <Link href="/lire/" className="wird-action">
          <BookOpen size={26} aria-hidden="true" />
          <b>Lire</b>
          <small>Tajwid en couleurs</small>
        </Link>
        <Link href="/reciter/libre/" className="wird-action">
          <AudioWaveform size={26} aria-hidden="true" />
          <b>Réciter librement</b>
          <small>De mémoire, où tu veux</small>
        </Link>
      </div>
    </div>
  );
}
