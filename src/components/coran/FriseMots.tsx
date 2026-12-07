"use client";

import { useEffect, useMemo, useRef, type CSSProperties, type RefObject } from "react";
import type { RepereMot } from "@/domain/coran";
import { avancementDuMot, construireFrise, positionSurFrise } from "@/domain/frise";
import type { SigneArret } from "@/domain/signesArret";

export interface MotDeFrise {
  n: number;
  phonetique: string;
  /** Toutes les règles de tajwid du mot (madd, idghâm, ikhfâ’, ghunna…), une pastille chacune. */
  regles: readonly { cle: string; libelle: string }[];
  arret: SigneArret | null;
}

/** Repère de deux ou trois signes pour chaque règle : la pastille reste petite, le nom entier est dans le bandeau. */
const ABREGE: Record<string, string> = {
  "madd-2": "2",
  "madd-246": "2-6",
  "madd-45": "4-5",
  "madd-6": "6",
  ghunna: "Gh",
  ikhfa: "Ikh",
  idgham: "Idg",
  "idgham-sans": "Idg",
  iqlab: "Iql",
  izhar: "Izh",
  "izhar-mim": "Izh",
  qalqala: "Qal",
  muette: "∅",
  tafkhim: "Tfk",
  tarqiq: "Trq",
  "lam-lunaire": "Lâ",
  "lam-solaire": "Lâ",
};

/**
 * La frise du verset : un bloc par mot, aussi large que le mot dure dans la récitation ; les silences restent visibles.
 * Le mot récité se remplit en même temps qu'il est dit. Au-dessus : les signes d'arrêt ; en dessous : une pastille par règle de tajwid du mot.
 * Elle suit les repères des mots (les mêmes que le surlignage), donc elle tombe juste.
 */
export function FriseMots({
  reperes,
  mots,
  audio,
  joue,
  mot,
  passage,
  onMot,
}: {
  reperes: readonly RepereMot[] | null;
  mots: readonly MotDeFrise[];
  audio: RefObject<HTMLAudioElement | null>;
  joue: boolean;
  /** Mot récité en ce moment. */
  mot: number | null;
  /** Passage répété (rangs de mots), s'il y en a un. */
  passage: { debut: number; fin: number } | null;
  onMot: (n: number) => void;
}) {
  const frise = useMemo(() => construireFrise(reperes), [reperes]);
  const racine = useRef<HTMLDivElement>(null);
  const blocs = useRef(new Map<number, HTMLElement>());

  // Le curseur et le remplissage du mot suivent l'audio image par image, sans repasser par React.
  useEffect(() => {
    if (!frise) return;
    let image = 0;
    const dessiner = () => {
      const ms = (audio.current?.currentTime ?? 0) * 1000;
      racine.current?.style.setProperty("--t", String(positionSurFrise(frise, ms)));
      for (const b of frise.blocs) {
        blocs.current.get(b.mot)?.style.setProperty("--p", String(avancementDuMot(b, ms)));
      }
    };
    const boucle = () => {
      dessiner();
      if (joue) image = requestAnimationFrame(boucle);
    };
    boucle();
    const lecteur = audio.current;
    lecteur?.addEventListener("seeked", dessiner);
    return () => {
      cancelAnimationFrame(image);
      lecteur?.removeEventListener("seeked", dessiner);
    };
  }, [frise, audio, joue]);

  if (!frise) return null;
  const parN = new Map(mots.map((m) => [m.n, m]));
  return (
    <div
      className="recital-frise"
      ref={racine}
      dir="rtl"
      role="group"
      aria-label="Frise du verset : chaque mot a la largeur de sa durée dans la récitation"
    >
      <div className="recital-frise-piste">
        {frise.blocs.map((b) => {
          const m = parN.get(b.mot);
          const etat = mot === null ? "repos" : b.mot < mot ? "dit" : b.mot === mot ? "actif" : "a-venir";
          const dansPassage = passage && b.mot >= passage.debut && b.mot <= passage.fin;
          return (
            <div
              key={b.mot}
              className="recital-bloc"
              style={{ "--x": b.x, "--l": b.l } as CSSProperties}
              data-etat={etat}
              data-boucle={dansPassage ? "oui" : undefined}
            >
              {m?.arret ? (
                <span
                  className="recital-bloc-arret"
                  data-arret={m.arret.cle}
                  lang="ar"
                  role="img"
                  aria-label={m.arret.libelle}
                >
                  {m.arret.lettre}
                </span>
              ) : null}
              <button
                type="button"
                className="recital-bloc-mot"
                ref={(el) => {
                  if (el) blocs.current.set(b.mot, el);
                  else blocs.current.delete(b.mot);
                }}
                onClick={() => onMot(b.mot)}
                aria-label={`Mot ${b.mot}${m?.phonetique ? ` : ${m.phonetique}` : ""}`}
              >
                <span className="recital-bloc-nom" lang="fr" dir="ltr">
                  {m?.phonetique}
                </span>
              </button>
              {m && m.regles.length > 0 ? (
                <span className="recital-bloc-regles">
                  {m.regles.map((r) => (
                    <span
                      key={r.cle}
                      className="recital-bloc-regle"
                      style={{ "--c": `var(--tj-${r.cle}, var(--tj-lam-lunaire))` } as CSSProperties}
                      role="img"
                      aria-label={r.libelle}
                    >
                      {ABREGE[r.cle] ?? r.libelle.slice(0, 3)}
                    </span>
                  ))}
                </span>
              ) : null}
            </div>
          );
        })}
        <span className="recital-frise-tete" aria-hidden="true" />
      </div>
    </div>
  );
}
