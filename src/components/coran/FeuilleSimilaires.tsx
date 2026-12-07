"use client";

import { Feuille } from "@/components/Feuille";
import type { MotCompare } from "@/domain/mutashabihat";
import { useSimilaires } from "./similaires";

/** Une ligne de mots : ceux qui ne se retrouvent pas dans l'autre verset sont mis en valeur. */
function Mots({ mots, suite }: { mots: readonly MotCompare[]; suite: readonly string[] }) {
  return (
    <p className="similaire-mots" lang="ar" dir="rtl">
      {mots.map((m, i) => (
        <span key={i} className={m.commun ? undefined : "similaire-diff"}>
          {m.texte}{" "}
        </span>
      ))}
      {suite.length ? <span className="similaire-suite">{suite.join(" ")} …</span> : null}
    </p>
  );
}

/**
 * Versets qui ressemblent au verset touché (mutashabihat) : chacun est montré sous le verset touché, les mots
 * qui changent sont surlignés pour repérer où l'on risque de se tromper.
 */
export function FeuilleSimilaires({ cle, onFermer }: { cle: string | null; onFermer: () => void }) {
  const etat = useSimilaires(cle);
  const verset = cle ? Number(cle.split(":")[1]) : 0;
  return (
    <Feuille ouverte={cle !== null} onFermer={onFermer} titre={`Versets proches du verset ${verset}`}>
      <div className="similaires">
        {etat.etat === "chargement" ? <p role="status">Chargement…</p> : null}
        {etat.etat === "erreur" ? <p role="alert">Impossible de charger les versets proches.</p> : null}
        {etat.etat === "vide" ? <p>Aucun verset proche enregistré pour celui-ci.</p> : null}
        {etat.etat === "ok" ? (
          <>
            <p className="similaires-aide">
              Les mots <span className="similaire-diff">surlignés</span> sont ceux qui changent d’un verset à
              l’autre : c’est là qu’on se trompe.
            </p>
            {etat.donnees.entrees.map((e, i) => (
              <section key={i} className="similaires-groupe">
                {e.similaires.map((s, j) => (
                  <article key={j} className="similaire-carte">
                    <p className="similaire-libelle">
                      <span>Ici · {e.source.libelle}</span>
                    </p>
                    <Mots mots={s.versetTouche} suite={e.source.suite} />
                    <p className="similaire-libelle similaire-libelle-autre">
                      <span>{s.libelle}</span>
                    </p>
                    <Mots mots={s.mots} suite={s.suite} />
                  </article>
                ))}
              </section>
            ))}
            <p className="similaires-source">
              Données :{" "}
              <a href={etat.donnees.source.lien} target="_blank" rel="noopener noreferrer">
                {etat.donnees.source.nom}
              </a>{" "}
              ({etat.donnees.source.licence}).
            </p>
          </>
        ) : null}
      </div>
    </Feuille>
  );
}
