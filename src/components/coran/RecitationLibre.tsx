"use client";

import { Mic, Square } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  construireCorpus,
  localiser,
  type Corpus,
  type Emplacement,
  type Localisation,
} from "@/domain/localiser";
import { useCaptureReciter } from "./captureReciter";
import { useSuiviLocal } from "./suiviLocal";
import { moteurDisponible } from "@/lib/env";

/** Au rythme de l'écoute : on regarde les dernières secondes toutes les 1,5 s. */
const PAS_MS = 1500;
const FENETRE_S = 8;
const SON_MIN_S = 2.5;
/** Au-delà de cet écart (part de lettres qui diffèrent), ce qui est entendu ne ressemble à rien de sûr. */
const ECART_MAX = 0.45;
/** Plusieurs endroits possibles : on écoute encore autant de fois avant de prendre le meilleur. */
const ESSAIS_AMBIGUS = 6;
/** Versets proposés à réciter une fois l'endroit trouvé. */
const VERSETS_A_SUIVRE = 10;

type Etape = "debut" | "prepare" | "ecoute" | "trouve" | "refus" | "indisponible";

const ecouteLongue = (a: Emplacement, b: Emplacement) =>
  a.sourate === b.sourate && Math.abs(a.verset - b.verset) <= 2;

/**
 * Réciter sans choisir de sourate : le téléphone écoute, retrouve d'où l'on récite dans tout le Coran (Hafs) à partir
 * de la voix seule, puis ouvre le mode « Réciter » à cet endroit. Tout se passe dans le téléphone : le son n'est pas
 * envoyé.
 */
export function RecitationLibre({ nomsSourates }: { nomsSourates: Record<number, string> }) {
  const router = useRouter();
  const [etape, setEtape] = useState<Etape>("debut");
  const [trouve, setTrouve] = useState<Emplacement | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [demarre, setDemarre] = useState(false);
  const corpus = useRef<Corpus | null>(null);
  const micro = useCaptureReciter(() => undefined);
  const suivi = useSuiviLocal(demarre);
  const { demarrer, arreter, dernieresSecondesPcm } = micro;
  const entendre = suivi.entendre;

  const commencer = useCallback(async () => {
    setMessage(null);
    setDemarre(true);
    setEtape("prepare");
    try {
      const donnees = (await import("@/donnees/coran/squelette.json")).default as string[][];
      corpus.current = construireCorpus(donnees);
      await demarrer();
      setEtape("ecoute");
    } catch (e) {
      const refus = e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError");
      setEtape(refus ? "refus" : "indisponible");
    }
  }, [demarrer]);

  // Le modèle ne peut pas tourner sur ce téléphone : rien à faire ici (le serveur ne cherche pas dans tout le Coran).
  useEffect(() => {
    if (suivi.etat === "indisponible" && demarre) {
      arreter();
      setEtape("indisponible");
    }
  }, [suivi.etat, demarre, arreter]);

  // Boucle d'écoute : les dernières secondes → lettres entendues → place dans le Coran.
  useEffect(() => {
    if (etape !== "ecoute" || suivi.etat !== "pret") return;
    let occupe = false;
    let fini = false;
    let precedent: Localisation | null = null;
    let ambigus = 0;
    const minuterie = setInterval(() => {
      if (occupe || fini || !corpus.current) return;
      const son = dernieresSecondesPcm(FENETRE_S);
      if (!son || son.length < SON_MIN_S * 16000) return;
      occupe = true;
      void entendre(son, "hafs")
        .then((texte) => {
          if (fini || !texte || !corpus.current) return;
          const loc = localiser(texte, corpus.current);
          if (!loc || loc.ecart > ECART_MAX) {
            precedent = null;
            setMessage("Je ne reconnais pas encore le passage… continue de réciter.");
            return;
          }
          if (loc.ambigu && ++ambigus < ESSAIS_AMBIGUS) {
            setMessage("Plusieurs versets se ressemblent… continue un peu.");
            precedent = loc;
            return;
          }
          // Même endroit deux écoutes de suite : c'est sûr (ou le dernier essai d'un passage répété).
          if (loc.ambigu || (precedent && ecouteLongue(precedent.fin, loc.fin))) {
            fini = true;
            arreter();
            setTrouve(loc.fin);
            setEtape("trouve");
            return;
          }
          precedent = loc;
          setMessage("Je crois te reconnaître… encore un instant.");
        })
        .finally(() => {
          occupe = false;
        });
    }, PAS_MS);
    return () => {
      fini = true;
      clearInterval(minuterie);
    };
  }, [etape, suivi.etat, dernieresSecondesPcm, entendre, arreter]);

  // Trouvé : on ouvre « Réciter » à ce verset.
  useEffect(() => {
    if (etape !== "trouve" || !trouve || !corpus.current) return;
    const nb = corpus.current.versets.filter(([s]) => s === trouve.sourate).length;
    const fin = Math.min(nb, trouve.verset + VERSETS_A_SUIVRE - 1);
    // Sans moteur tajwid (version sans serveur), le passage s'ouvre simplement à la lecture.
    const lien = `/lire/?lecture=hafs&sourate=${trouve.sourate}&du=${trouve.verset}&au=${fin}${moteurDisponible() ? "&reciter=1" : ""}`;
    const minuterie = setTimeout(() => router.push(lien), 1600);
    return () => clearTimeout(minuterie);
  }, [etape, trouve, router]);

  const prepare = etape === "prepare" || (etape === "ecoute" && suivi.etat !== "pret");
  return (
    <section className="recitation-libre" aria-live="polite">
      <div className={`recitation-libre-micro ${etape === "ecoute" ? "actif" : ""}`} aria-hidden="true">
        <span style={{ transform: `scale(${1 + Math.min(1, micro.niveau) * 0.6})` }} />
        <Mic size={34} />
      </div>

      {etape === "debut" ? (
        <>
          <h2>Récite depuis n’importe où</h2>
          <p>
            Pas besoin de choisir la sourate : commence à réciter de mémoire, l’appli retrouve où tu es dans
            le Coran grâce à ta voix, puis te suit mot à mot.
          </p>
          <button type="button" className="bouton" onClick={() => void commencer()}>
            <Mic size={18} aria-hidden="true" /> Commencer
          </button>
          <small>Tout se passe dans ton téléphone : ta voix n’est pas envoyée. Hafs seulement.</small>
        </>
      ) : null}

      {prepare ? (
        <>
          <h2>Préparation…</h2>
          <p>Le modèle se charge dans ton téléphone (une seule fois, environ 23 Mo).</p>
        </>
      ) : null}

      {etape === "ecoute" && suivi.etat === "pret" ? (
        <>
          <h2>Je t’écoute</h2>
          <p>{message ?? "Récite : dès que je reconnais le passage, je l’ouvre."}</p>
          <button
            type="button"
            className="bouton-secondaire"
            onClick={() => {
              arreter();
              setEtape("debut");
              setMessage(null);
            }}
          >
            <Square size={16} aria-hidden="true" /> Arrêter
          </button>
        </>
      ) : null}

      {etape === "trouve" && trouve ? (
        <>
          <h2>
            {nomsSourates[trouve.sourate] ?? `Sourate ${trouve.sourate}`} · verset {trouve.verset}
          </h2>
          <p>Trouvé ! Je t’ouvre « Réciter » à ce verset : reprends-le depuis son début.</p>
        </>
      ) : null}

      {etape === "refus" ? (
        <>
          <h2>Micro refusé</h2>
          <p>Autorise le micro pour cette appli dans les réglages du téléphone, puis réessaie.</p>
          <button type="button" className="bouton" onClick={() => setEtape("debut")}>
            Réessayer
          </button>
        </>
      ) : null}

      {etape === "indisponible" ? (
        <>
          <h2>Pas possible ici</h2>
          <p>
            Cette fonction a besoin du modèle d’écoute sur ton téléphone (indisponible : économiseur de
            données, vieux téléphone ou réseau coupé). Tu peux réciter en choisissant le passage.
          </p>
          <button type="button" className="bouton" onClick={() => router.push("/reciter/")}>
            Retour au Coran
          </button>
        </>
      ) : null}
    </section>
  );
}
