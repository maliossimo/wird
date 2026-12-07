"use client";

import { Check, Eye, EyeOff, Headphones, Mic, Palette, Play, RotateCcw, Square, X } from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { adresseMoteur, moteurDisponible } from "@/lib/env";
import {
  correctionsDuPassage as actionCorrectionsTajwid,
  garderEssai as actionGarderEssai,
  historiquePassage as actionHistoriquePassage,
  signalerTajwid as actionSignalerTajwid,
} from "@/services/essais";
import { fautesAGarder, type MotARevoir, type MotDifficile } from "@/domain/essais";
import { bloquerDefilement } from "@/components/Feuille";
import { useFermerAuRetour } from "@/components/retour";
import { retourSensoriel } from "@/components/retourSensoriel";
import { Selecteur } from "@/components/Selecteur";
import { fusionnerNotes, noterMots, type NoteDirecte } from "@/domain/notesDirect";
import { familleTajwid, FAMILLES_TAJWID, motsTajwid, type SegmentTajwid } from "@/domain/coran";
import { LIBELLE_AVIS } from "@/domain/decoupage";
import {
  appliquerCorrections,
  assemblerPassage,
  estIncertain,
  guiderResultat,
  bilanPassage,
  LIBELLE_ETAT,
  lireAnalyse,
  type CorrectionApprise,
  type EtatAffiche,
  type MotAnalyse,
} from "@/domain/tajwid";
import { extraitWav, useCaptureReciter } from "./captureReciter";
import { envoyerAvecEssais, type EtatReseau } from "./reseau";
import { chargerReference, useSuiviLocal } from "./suiviLocal";
import { lireApi } from "./lireApi";

type Etape = "pret" | "ecoute" | "fin" | "resultat";

export interface VersetReciter {
  n: number;
  texte: string;
  /** Hafs : le verset découpé pour colorer le tajwid (null si indisponible). */
  tajwid?: SegmentTajwid[] | null;
}

const CLE_MASQUER = "tajwid-masquer-texte";
const CLE_COULEURS = "reciter-sans-couleurs";
const CLE_REVELER = "reciter-reveler";

/** Un mot coloré selon le tajwid (chaque lettre de la couleur de sa règle). */
function MotColore({ segments }: { segments: readonly SegmentTajwid[] }) {
  return (
    <>
      {segments.map((s, j) =>
        typeof s === "string" ? (
          s
        ) : (
          <span key={j} className={`tj tj-${familleTajwid(s[0]) ?? "aucune"}`}>
            {s[1]}
          </span>
        ),
      )}
    </>
  );
}
const MOTS_MAX = 400;

const chrono = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

const LIBELLE_AFFICHE: Record<EtatAffiche, string> = { ...LIBELLE_ETAT, non_recite: "Pas récité" };

/** Pendant la récitation : le jugement s'il est arrivé, sinon « entendu » (suivi en direct) ou rien. */
const classeEnDirect = (etat: EtatAffiche | undefined, entendu: boolean) =>
  etat ?? (entendu ? "entendu" : "");

/** ﴿٣﴾ : le numéro du verset, comme dans le mushaf. */
function NumeroVerset({ n }: { n: number }) {
  return (
    <span className="reciter-numero" aria-label={`fin du verset ${n}`}>
      {" "}
      ﴿{n.toLocaleString("ar-EG")}﴾{" "}
    </span>
  );
}

/**
 * Wird s'utilise sans compte : le moteur tajwid n'exige pas de jeton (il filtre les origines).
 * Sans moteur configuré, la vérification du tajwid est indisponible (le suivi sur l'appareil, lui, marche).
 */
async function demanderJeton(): Promise<string> {
  if (!moteurDisponible())
    throw new Error("La vérification du tajwid n’est pas disponible sur cette version.");
  return "";
}

/**
 * Mode « Réciter » : l'élève choisit des versets et récite d'affilée ; chaque morceau (coupé aux pauses)
 * est analysé pendant qu'il continue, si bien que le résultat arrive presque aussitôt après le dernier mot.
 */
export function ModeReciter({
  sourate,
  nomSourate,
  nomArabe,
  finInitiale,
  recitateur = null,
  recitateurs = [],
  onRecitateur,
  versets,
  depart,
  lecture,
  adresseVerset,
  onAvantEcoute,
  onFermer,
  taille = 30,
  peutAgrandir = true,
  peutReduire = true,
  onTaille,
  reveler: revelerImpose = false,
  motsARevoir = true,
}: {
  sourate: number;
  nomSourate: string;
  /** Nom de la sourate en arabe, écrit en calligraphie dans le titre. */
  nomArabe?: string;
  /** Dernier verset proposé (sinon, cinq versets à partir de `depart`). */
  finInitiale?: number;
  /** Récitateur de référence (« Récitateur » dans le détail d'un mot), choisi ici ou dans la lecture. */
  recitateur?: string | null;
  recitateurs?: { valeur: string; libelle: string }[];
  onRecitateur?: (id: string) => void;
  /** Versets de la sourate affichée. */
  versets: readonly VersetReciter[];
  depart: number;
  lecture: "hafs" | "warsh";
  /** Fichier du récitateur pour un verset (s'il y en a un). */
  adresseVerset: (verset: number) => string | null;
  onAvantEcoute: () => void;
  onFermer: () => void;
  /** Taille du texte arabe (px), la même que dans la lecture du Coran, réglable ici aussi. */
  taille?: number;
  peutAgrandir?: boolean;
  peutReduire?: boolean;
  onTaille?: (pas: 1 | -1) => void;
  /** Ouvert depuis la page cachée : les mots n'apparaissent qu'une fois récités. */
  reveler?: boolean;
  /** Réglage du lecteur : afficher les mots à revoir de la sourate. */
  motsARevoir?: boolean;
}) {
  useFermerAuRetour(true, onFermer);
  const dernierVerset = versets.at(-1)?.n ?? depart;
  const [du, setDu] = useState(depart);
  const [au, setAu] = useState(Math.min(finInitiale ?? depart + 4, dernierVerset));
  const [etape, setEtape] = useState<Etape>("pret");
  const [masquer, setMasquer] = useState(false);
  /** Couleurs du tajwid sur le texte (Hafs) ; l'élève peut les masquer, choix retenu sur l'appareil. */
  const [couleurs, setCouleurs] = useState(true);
  /** « Révéler en récitant » : chaque mot n'apparaît qu'une fois récité (tester sa mémoire). */
  const [reveler, setReveler] = useState(revelerImpose);
  const revelerDepart = useRef(revelerImpose);
  /** Essais précédents sur ce passage et mots difficiles de la sourate. */
  const [historique, setHistorique] = useState<{ scores: { score: number }[]; difficiles: MotDifficile[] }>({
    scores: [],
    difficiles: [],
  });
  const [erreur, setErreur] = useState<string | null>(null);
  const [passage, setPassage] = useState<[number, number, string][] | null>(null);
  const [resultats, setResultats] = useState<MotAnalyse[][]>([]);
  const [enCours, setEnCours] = useState(0);
  const [choisi, setChoisi] = useState<number | null>(null);
  const [signale, setSignale] = useState<Set<number>>(new Set());
  /** Remarques que l'appli a appris à ne plus faire sur ces versets (signalements). */
  const [corrections, setCorrections] = useState<CorrectionApprise[]>([]);
  /** Ce que fait l'appli, toujours visible : moteur prêt, réseau lent ou coupé, réécoute en cours. */
  const [moteurPret, setMoteurPret] = useState(false);
  const [reseau, setReseau] = useState<EtatReseau>("ok");
  const [reecoute, setReecoute] = useState(false);
  const suite = useRef<string[]>([]);
  /** Suivi en direct : jusqu'où l'élève est arrivé (mots), avant même l'analyse de la pause. */
  const [suiviFin, setSuiviFin] = useState(0);
  /** Le mot que l'appli vient d'entendre : gardé à l'écran pendant que l'élève avance. */
  const motCourant = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    motCourant.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [suiviFin]);
  const suivi = useRef({ fin: 0, passage: false });
  /** Notes provisoires en direct (mot manquant / dit autrement) ; elles s'effacent quand l'élève se reprend. */
  const notesRef = useRef<ReadonlyMap<number, NoteDirecte>>(new Map());
  const [notes, setNotes] = useState<ReadonlyMap<number, NoteDirecte>>(new Map());
  /** Mots dont la note vient de disparaître (l'élève s'est corrigé) : petite animation. */
  const [corriges, setCorriges] = useState<ReadonlySet<number>>(new Set());
  /** Écoutes de suite où rien ne ressemble au passage choisi (l'élève est sorti de la plage). */
  const [horsPlage, setHorsPlage] = useState(0);
  const dialogue = useRef<HTMLDialogElement>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const urlAudio = useRef<string | null>(null);
  // File d'envoi : un morceau à la fois, dans l'ordre (chacun part d'où le précédent s'est arrêté).
  const file = useRef({
    jeton: null as Promise<string> | null,
    chaine: Promise.resolve(),
    depuis: 0,
    tempo: [] as number[],
    pcm: [] as Int16Array[],
    seance: 0,
  });

  const versetsChoisis = useMemo(() => versets.filter((v) => v.n >= du && v.n <= au), [versets, du, au]);
  const tropLong = versetsChoisis.reduce((n, v) => n + v.texte.split(/\s+/).length, 0) > MOTS_MAX;

  // Plein écran, et le moteur se prépare pendant que l'élève choisit ses versets.
  useEffect(() => {
    const d = dialogue.current;
    if (d && !d.open) d.showModal();
    const debloquer = bloquerDefilement();
    if (moteurDisponible())
      void fetch(adresseMoteur("prechauffer=1"))
        .catch(() => undefined)
        .finally(() => setMoteurPret(true));
    else setMoteurPret(true);
    try {
      setMasquer(localStorage.getItem(CLE_MASQUER) === "1");
      setCouleurs(localStorage.getItem(CLE_COULEURS) !== "1");
      setReveler(revelerDepart.current || localStorage.getItem(CLE_REVELER) === "1");
    } catch {
      // stockage indisponible : texte affiché
    }
    return () => {
      debloquer();
      audio.current?.pause();
      if (urlAudio.current) URL.revokeObjectURL(urlAudio.current);
      for (const u of suite.current) URL.revokeObjectURL(u);
    };
  }, []);

  const envoyer = useCallback(
    (pcm: Int16Array) => {
      const f = file.current;
      const seance = f.seance;
      const index = f.pcm.push(pcm) - 1;
      setEnCours((n) => n + 1);
      f.chaine = f.chaine.then(async () => {
        if (seance !== file.current.seance) return;
        try {
          const jeton = await (f.jeton ?? (f.jeton = demanderJeton()));
          const q = new URLSearchParams({
            sourate: String(sourate),
            du: String(du),
            au: String(au),
            depuis: String(f.depuis),
            riwaya: lecture,
          });
          if (index === 0) q.set("liste", "1");
          if (lecture === "warsh") for (const v of versetsChoisis) q.append("texte", v.texte);
          void jeton;
          const r = await envoyerAvecEssais(
            adresseMoteur(q),
            {
              method: "POST",
              headers: {
                "Content-Type": "application/octet-stream",
                "X-Tempo": JSON.stringify(f.tempo),
              },
              body: pcm.buffer as ArrayBuffer,
            },
            (etat) => seance === file.current.seance && setReseau(etat),
          );
          const corps: unknown = await r.json().catch(() => null);
          if (!r.ok) {
            const m = (corps as { erreur?: unknown } | null)?.erreur;
            throw new Error(typeof m === "string" ? m : "L’analyse a échoué.");
          }
          const a = lireAnalyse(corps);
          if (!a || seance !== file.current.seance) return;
          if (a.passage?.length) {
            setPassage(a.passage);
            suivi.current.passage = true;
          }
          if (a.couverts) f.depuis = a.couverts[1];
          if (a.tempo) f.tempo = a.tempo;
          setResultats((l) => {
            const copie = [...l];
            copie[index] = a.mots;
            return copie;
          });
        } catch (e) {
          if (seance === file.current.seance)
            setErreur(e instanceof Error ? e.message : "L’analyse a échoué.");
        } finally {
          if (seance === file.current.seance) setEnCours((n) => n - 1);
        }
      });
    },
    [sourate, du, au, lecture, versetsChoisis],
  );

  const micro = useCaptureReciter(envoyer);
  const { dernieresSecondes, dernieresSecondesPcm } = micro;

  // Suivi en direct : les dernières secondes sont situées dans le passage et les mots déjà récités
  // s'allument (le jugement, lui, arrive à la pause). Sur le téléphone quand il le peut (toutes les 0,5 s,
  // sans réseau) ; sinon par le serveur, toutes les 2 s.
  const suiviLocal = useSuiviLocal(true);
  const surTelephone = suiviLocal.etat === "pret";
  const suivreLocalement = suiviLocal.suivre;
  const referenceLocale = useRef<{ cle: string; ref: Awaited<ReturnType<typeof chargerReference>> } | null>(
    null,
  );
  useEffect(() => {
    if (etape !== "ecoute") return;
    const seance = file.current.seance;
    const cle = `${lecture}|${sourate}|${du}|${au}`;
    let occupe = false;
    let dernierServeur = 0;
    const avancer = (c: readonly [number, number] | undefined | null) => {
      if (c && c[1] > suivi.current.fin) {
        suivi.current.fin = c[1];
        setSuiviFin(c[1]);
      }
    };
    const tour = () => {
      if (occupe) return;
      occupe = true;
      void (async () => {
        try {
          const f = file.current;
          const jeton = await (f.jeton ?? (f.jeton = demanderJeton()));
          const base = new URLSearchParams({
            sourate: String(sourate),
            du: String(du),
            au: String(au),
            riwaya: lecture,
          });
          if (lecture === "warsh") for (const v of versetsChoisis) base.append("texte", v.texte);
          const depuis = Math.max(suivi.current.fin, f.depuis);
          if (surTelephone) {
            if (referenceLocale.current?.cle !== cle)
              referenceLocale.current = {
                cle,
                ref: await chargerReference(jeton, new URLSearchParams(base)),
              };
            const ref = referenceLocale.current?.ref ?? null;
            if (ref) {
              if (seance !== file.current.seance) return;
              if (!suivi.current.passage) {
                suivi.current.passage = true;
                setPassage(ref.passage);
              }
              const son = dernieresSecondesPcm(6);
              if (!son) return;
              const c = await suivreLocalement(son, ref, depuis, lecture);
              if (seance !== file.current.seance) return;
              if (c) {
                avancer([c[0], c[1]]);
                const f2 = noterMots(c[2], ref, c[0], c[1]);
                if (f2) {
                  setHorsPlage(f2.ecart > 0.6 ? (n) => n + 1 : 0);
                  const { notes: suite2, retirees } = fusionnerNotes(notesRef.current, f2);
                  notesRef.current = suite2;
                  setNotes(suite2);
                  if (retirees.length) {
                    setCorriges((o) => new Set([...o, ...retirees]));
                    retourSensoriel("leger");
                  }
                }
              }
              return;
            }
          }
          // Par le serveur : toutes les 2 s au plus.
          if (Date.now() - dernierServeur < 1900) return;
          const son = dernieresSecondes();
          if (!son) return;
          dernierServeur = Date.now();
          const q = new URLSearchParams(base);
          q.set("suivi", "1");
          q.set("depuis", String(depuis));
          if (!suivi.current.passage) q.set("liste", "1");
          void jeton;
          const r = await fetch(adresseMoteur(q), {
            method: "POST",
            headers: { "Content-Type": "application/octet-stream" },
            body: son.buffer as ArrayBuffer,
          });
          if (!r.ok || seance !== file.current.seance) return;
          const a = lireAnalyse({ entendu: "", mots: [], ...((await r.json()) as object) });
          if (!a) return;
          if (a.passage?.length && !suivi.current.passage) {
            suivi.current.passage = true;
            setPassage(a.passage);
          }
          avancer(a.couverts);
        } catch {
          // le suivi est un plus : l'analyse à la pause suffit
        } finally {
          occupe = false;
        }
      })();
    };
    const minuteur = setInterval(tour, surTelephone ? 500 : 2000);
    return () => clearInterval(minuteur);
  }, [
    etape,
    dernieresSecondes,
    dernieresSecondesPcm,
    surTelephone,
    suivreLocalement,
    sourate,
    du,
    au,
    lecture,
    versetsChoisis,
  ]);

  const recommencer = () => {
    notesRef.current = new Map();
    setNotes(new Map());
    setCorriges(new Set());
    setHorsPlage(0);
    file.current = {
      jeton: file.current.jeton,
      chaine: Promise.resolve(),
      depuis: 0,
      tempo: [],
      pcm: [],
      seance: file.current.seance + 1,
    };
    setPassage(null);
    setResultats([]);
    setSuiviFin(0);
    suivi.current = { fin: 0, passage: false };
    setEnCours(0);
    setChoisi(null);
    setSignale(new Set());
    setErreur(null);
    setReseau("ok");
    arreterReecoute();
  };

  const commencer = async () => {
    onAvantEcoute();
    audio.current?.pause();
    recommencer();
    file.current.jeton = demanderJeton();
    file.current.jeton.catch(() => undefined);
    void actionCorrectionsTajwid({ lecture, sourate, du, au })
      .then(setCorrections)
      .catch(() => setCorrections([]));
    try {
      await micro.demarrer();
      setEtape("ecoute");
    } catch {
      setErreur("Le micro est refusé : autorise-le dans les réglages du navigateur.");
    }
  };

  const terminer = () => {
    micro.arreter();
    setEtape("fin");
  };

  // Tous les morceaux analysés : le résultat.
  useEffect(() => {
    if (etape !== "fin" || enCours > 0) return;
    setEtape(passage ? "resultat" : "pret");
    if (!passage && !erreur) setErreur("Je n’ai rien entendu. Rapproche-toi du téléphone et réessaie.");
  }, [etape, enCours, passage, erreur]);

  const mots = useMemo(
    () =>
      passage
        ? assemblerPassage(
            passage,
            resultats.map((ms) => appliquerCorrections(ms ?? [], corrections)),
          )
        : [],
    [passage, resultats, corrections],
  );
  const bilan = useMemo(() => bilanPassage(mots), [mots]);
  const guide = useMemo(() => guiderResultat(mots), [mots]);

  // Mots à revoir de la sourate (ratés lors des récitations, pas encore réussis deux fois).
  const [aRevoir, setARevoir] = useState<MotARevoir[]>([]);
  useEffect(() => {
    if (etape !== "pret" || !motsARevoir) {
      setARevoir([]);
      return;
    }
    let actif = true;
    void lireApi<Record<number, MotARevoir[]>>(
      "/api/coran/a-revoir",
      { lecture, sourates: String(sourate) },
      {},
    ).then((r) => actif && setARevoir(r[sourate] ?? []));
    return () => {
      actif = false;
    };
  }, [etape, lecture, sourate, motsARevoir]);

  // Avant de réciter : les essais précédents sur ce passage et les mots difficiles.
  useEffect(() => {
    if (etape !== "pret") return;
    let actif = true;
    const t = setTimeout(() => {
      void actionHistoriquePassage({ lecture, sourate, du, au })
        .then((h) => actif && setHistorique(h))
        .catch(() => undefined);
    }, 300);
    return () => {
      actif = false;
      clearTimeout(t);
    };
  }, [etape, lecture, sourate, du, au]);
  const derniersVersets = useMemo(() => {
    const couverts = new Set<number>();
    for (const m of mots) if (m.etat !== "non_recite") couverts.add(m.verset);
    return couverts;
  }, [mots]);

  useEffect(() => {
    if (etape !== "resultat") return;
    retourSensoriel(bilan.score === 100 ? "succes" : "leger");
    setChoisi(guide.aReprendre[0] ?? guide.aVerifier[0] ?? null);
    // L'essai est gardé (score et mots fautifs, jamais l'audio) : historique et mots difficiles.
    const recites = mots.filter((m) => m.etat !== "non_recite");
    if (recites.length) {
      void actionGarderEssai({
        lecture,
        sourate,
        du: Math.min(...recites.map((m) => m.verset)),
        au: Math.max(...recites.map((m) => m.verset)),
        score: bilan.score,
        fautes: fautesAGarder(
          recites.map((m) => ({
            verset: m.verset,
            mot: m.mot,
            etat: m.etat,
            remarques: m.analyse?.remarques,
          })),
        ),
      }).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule fois, à l'arrivée du résultat
  }, [etape]);

  const jouer = (url: string, debut = 0, fin?: number) => {
    onAvantEcoute();
    const a = audio.current ?? new Audio();
    audio.current = a;
    a.pause();
    a.onended = null;
    setReecoute(false);
    a.src = url;
    a.currentTime = debut;
    a.ontimeupdate = fin === undefined ? null : () => a.currentTime >= fin && a.pause();
    void a.play().catch(() => undefined);
  };

  const ecouterMoi = (indice: number) => {
    const m = mots[indice];
    const pcm = m?.morceau !== undefined ? file.current.pcm[m.morceau] : undefined;
    if (!m?.analyse || !pcm) return;
    if (urlAudio.current) URL.revokeObjectURL(urlAudio.current);
    urlAudio.current = URL.createObjectURL(extraitWav(pcm, m.analyse.debut ?? 0, m.analyse.fin ?? Infinity));
    jouer(urlAudio.current);
  };

  /** Réécoute, à la suite, des mots à reprendre (la voix de l'élève), chacun montré pendant qu'il passe. */
  function arreterReecoute() {
    const a = audio.current;
    if (a) {
      a.onended = null;
      a.pause();
    }
    for (const u of suite.current) URL.revokeObjectURL(u);
    suite.current = [];
    setReecoute(false);
  }

  const reecouter = (indices: number[]) => {
    arreterReecoute();
    const liste = indices.flatMap((i) => {
      const m = mots[i];
      const pcm = m?.morceau !== undefined ? file.current.pcm[m.morceau] : undefined;
      if (!m?.analyse || !pcm) return [];
      return [
        { i, url: URL.createObjectURL(extraitWav(pcm, m.analyse.debut ?? 0, m.analyse.fin ?? Infinity)) },
      ];
    });
    if (!liste.length) return;
    suite.current = liste.map((x) => x.url);
    onAvantEcoute();
    const a = audio.current ?? new Audio();
    audio.current = a;
    a.ontimeupdate = null;
    let k = 0;
    const suivant = () => {
      const x = liste[k++];
      if (!x) {
        arreterReecoute();
        return;
      }
      setChoisi(x.i);
      a.src = x.url;
      a.onended = () => setTimeout(suivant, 500);
      void a.play().catch(() => arreterReecoute());
    };
    setReecoute(true);
    suivant();
  };

  const reprendreVerset = (v: number) => {
    setDu(v);
    setAu(v);
    recommencer();
    setEtape("pret");
  };

  const signaler = async (indice: number) => {
    const m = mots[indice];
    if (!m) return;
    setSignale((s) => new Set(s).add(indice));
    // La remarque disparaît tout de suite pour celui qui la signale ; pour tous, une fois confirmée.
    const regles = (m.analyse?.remarques ?? []).map((r) => r.regle.split(":")[0] ?? r.regle);
    if (m.verset !== undefined) {
      const verset = m.verset;
      setCorrections((c) => [...c, ...regles.map((regle) => ({ verset, mot: m.mot, regle }))]);
    }
    await actionSignalerTajwid({
      lecture,
      sourate,
      verset: m.verset,
      mot: m.mot.slice(0, 60),
      regles: (m.analyse?.remarques ?? []).map((r) => r.regle).slice(0, 10),
      remarque:
        (m.analyse?.remarques ?? [])
          .map((r) => r.texte)
          .join(" · ")
          .slice(0, 300) || null,
    }).catch(() => undefined);
  };

  const basculerReveler = () =>
    setReveler((r) => {
      try {
        localStorage.setItem(CLE_REVELER, r ? "0" : "1");
      } catch {
        // sans stockage : vaut pour cette fois
      }
      return !r;
    });

  const basculerCouleurs = () =>
    setCouleurs((c) => {
      try {
        localStorage.setItem(CLE_COULEURS, c ? "1" : "0");
      } catch {
        // sans stockage : vaut pour cette fois
      }
      return !c;
    });

  const basculerMasquer = () =>
    setMasquer((m) => {
      try {
        localStorage.setItem(CLE_MASQUER, m ? "0" : "1");
      } catch {
        // sans stockage : vaut pour cette fois
      }
      return !m;
    });

  const versetsSuivants = () => {
    const nouveauDu = Math.min(au + 1, dernierVerset);
    setDu(nouveauDu);
    setAu(Math.min(nouveauDu + (au - du), dernierVerset));
    recommencer();
    setEtape("pret");
  };

  const motChoisi = choisi !== null ? mots[choisi] : undefined;
  const choisiIncertain = estIncertain(motChoisi?.analyse);
  const statut =
    reseau === "coupe" && (etape === "ecoute" || etape === "fin")
      ? "Connexion perdue : ta récitation est gardée, je réessaie dès que le réseau revient."
      : reseau === "lent" && (etape === "ecoute" || etape === "fin")
        ? "Réseau lent : l’analyse prend du retard, tu peux continuer."
        : etape === "pret"
          ? moteurPret
            ? "Prêt : touche le micro et récite."
            : "Préparation de la vérification…"
          : etape === "ecoute"
            ? enCours > 0
              ? "Je t’écoute · j’analyse ta dernière pause…"
              : "Je t’écoute."
            : etape === "fin"
              ? enCours > 1
                ? `J’analyse les ${enCours} derniers passages…`
                : "J’analyse la fin de ta récitation…"
              : reecoute
                ? "Réécoute de tes mots à reprendre…"
                : null;
  /** Mots colorés par verset ; seulement là où ils correspondent un à un aux mots du moteur. */
  const tajwidDispo = lecture === "hafs" && versets.some((v) => v.tajwid);
  const colorer = tajwidDispo && couleurs;
  const motsColores = useMemo(() => {
    const parVerset = new Map<number, SegmentTajwid[][]>();
    if (!colorer) return parVerset;
    for (const v of versets) if (v.tajwid) parVerset.set(v.n, motsTajwid(v.tajwid));
    if (passage) {
      const compte = new Map<number, number>();
      for (const [v] of passage) compte.set(v, (compte.get(v) ?? 0) + 1);
      for (const [v, ms] of parVerset) if (compte.has(v) && compte.get(v) !== ms.length) parVerset.delete(v);
    }
    return parVerset;
  }, [colorer, versets, passage]);
  const motAffiche = (m: { verset: number; place: number; mot: string }) => {
    const segments = motsColores.get(m.verset)?.[m.place];
    return segments ? <MotColore segments={segments} /> : m.mot;
  };
  const famillesPresentes = useMemo(() => {
    const cles = new Set<string>();
    for (const v of versetsChoisis)
      for (const s of v.tajwid ?? []) if (typeof s !== "string") cles.add(familleTajwid(s[0]) ?? "");
    return FAMILLES_TAJWID.filter((f) => cles.has(f.cle));
  }, [versetsChoisis]);
  const classeTexte = `reciter-texte${colorer ? " avec-couleurs" : ""}`;
  /** Pendant l'écoute : le mot que l'appli vient d'entendre et le suivant sont montrés. */
  const enDirect = etape === "ecoute";

  const optionsVersets = versets.map((v) => ({ valeur: String(v.n), libelle: `Verset ${v.n}` }));

  const texte = (
    <p className={classeTexte} lang="ar" dir="rtl">
      {passage
        ? mots.map((m, i) => (
            <Fragment key={m.indice}>
              <span
                className={`reciter-mot ${classeEnDirect(m.analyse?.etat, m.indice < suiviFin)}${
                  reveler && !m.analyse && m.indice >= suiviFin ? " cache" : ""
                }${enDirect && notes.has(m.indice) ? ` note-${notes.get(m.indice)}` : ""}${
                  enDirect && corriges.has(m.indice) && !notes.has(m.indice) ? " corrige" : ""
                }${enDirect && !m.analyse && m.indice === suiviFin - 1 ? " courant" : ""}${
                  enDirect && m.indice === suiviFin && !reveler ? " prochain" : ""
                }`}
                ref={enDirect && m.indice === suiviFin - 1 ? motCourant : undefined}
                aria-current={enDirect && m.indice === suiviFin - 1 ? "true" : undefined}
              >
                {motAffiche(m)}{" "}
              </span>
              {mots[i + 1]?.verset !== m.verset ? <NumeroVerset n={m.verset} /> : null}
            </Fragment>
          ))
        : reveler
          ? versetsChoisis.map((v, iv) => (
              <span key={v.n}>
                {v.texte
                  .split(/\s+/)
                  .filter(Boolean)
                  .map((w, j) => (
                    <Fragment key={j}>
                      <span className={`reciter-mot${iv === 0 && j === 0 ? "" : " cache"}`}>{w}</span>{" "}
                    </Fragment>
                  ))}
                <NumeroVerset n={v.n} />
              </span>
            ))
          : versetsChoisis.map((v) => (
              <span key={v.n}>
                {colorer && motsColores.get(v.n)
                  ? motsColores.get(v.n)!.map((segments, j) => (
                      <Fragment key={j}>
                        <MotColore segments={segments} />{" "}
                      </Fragment>
                    ))
                  : `${v.texte} `}
                <NumeroVerset n={v.n} />
              </span>
            ))}
    </p>
  );

  return (
    <dialog
      ref={dialogue}
      className="reciter"
      aria-label="Réciter"
      data-suivi={suiviLocal.etat}
      data-suivi-essai={suiviLocal.essaiReussi ? "ok" : undefined}
      onCancel={onFermer}
      style={{ "--taille-reciter": `${taille}px` } as CSSProperties}
    >
      <header className="reciter-entete">
        <button type="button" className="reciter-fermer" aria-label="Fermer" onClick={onFermer}>
          <X size={22} aria-hidden="true" />
        </button>
        <h2>{etape === "resultat" ? "Résultat" : "Réciter"}</h2>
        {etape === "pret" ? (
          <button
            type="button"
            className="tajwid-masquer"
            aria-pressed={masquer}
            aria-label={masquer ? "Montrer le texte" : "Masquer le texte"}
            onClick={basculerMasquer}
          >
            {masquer ? <Eye size={16} aria-hidden="true" /> : <EyeOff size={16} aria-hidden="true" />}
            {masquer ? "Montrer" : "Masquer"}
          </button>
        ) : (
          <span className="reciter-plage">
            {nomSourate} · {du === au ? du : `${du} à ${au}`}
          </span>
        )}
      </header>
      {statut ? (
        <p className={`reciter-statut ${reseau}`} role="status" aria-live="polite">
          {statut}
        </p>
      ) : null}

      {etape === "pret" ? (
        <div className="reciter-choix">
          <span className="reciter-sourate">
            {nomArabe ? (
              <span className="reciter-nom-ar" lang="ar" dir="rtl">
                {nomArabe}
              </span>
            ) : null}
            {nomSourate}
          </span>
          <Selecteur
            titre="Du verset"
            compact
            valeur={String(du)}
            onChange={(v) => {
              const n = Number(v);
              setDu(n);
              if (au < n) setAu(n);
            }}
            options={optionsVersets}
          />
          <span>au</span>
          <Selecteur
            titre="Au verset"
            compact
            valeur={String(au)}
            onChange={(v) => setAu(Math.max(du, Number(v)))}
            options={optionsVersets.filter((o) => Number(o.valeur) >= du)}
          />
          {onRecitateur && recitateurs.length > 1 ? (
            <Selecteur
              titre="Récitateur de référence"
              compact
              valeur={recitateur ?? ""}
              onChange={onRecitateur}
              options={recitateurs}
            />
          ) : null}
        </div>
      ) : null}
      {etape === "pret" && aRevoir.length ? (
        // Mots ratés lors des récitations : un toucher prépare le verset, texte caché (il se dévoile en récitant).
        <details className="reciter-historique reciter-a-revoir" open>
          <summary>
            <RotateCcw size={15} aria-hidden="true" /> {aRevoir.length} mot{aRevoir.length > 1 ? "s" : ""} à
            revoir dans cette sourate
          </summary>
          <div className="reciter-difficiles">
            {aRevoir.map((m) => (
              <button
                key={`${m.verset}|${m.mot}`}
                type="button"
                className={
                  du === m.verset && au === m.verset ? "reciter-difficile choisi" : "reciter-difficile"
                }
                aria-label={`${m.mot}, verset ${m.verset} : réciter ce verset`}
                onClick={() => {
                  setDu(m.verset);
                  setAu(m.verset);
                  setReveler(true);
                }}
              >
                <span lang="ar" dir="rtl">
                  {m.mot}
                </span>
                <small>v. {m.verset}</small>
              </button>
            ))}
          </div>
        </details>
      ) : null}
      {etape === "pret" && (historique.scores.length > 0 || historique.difficiles.length > 0) ? (
        // Replié par défaut : une ligne, pour laisser la place aux versets.
        <details className="reciter-historique">
          <summary>
            {historique.scores.length ? (
              <>
                Dernier essai : <b>{historique.scores.at(-1)!.score} %</b>
              </>
            ) : (
              "Tes essais"
            )}
            {historique.difficiles.length
              ? ` · ${historique.difficiles.length} mot${historique.difficiles.length > 1 ? "s" : ""} difficile${historique.difficiles.length > 1 ? "s" : ""}`
              : ""}
          </summary>
          {historique.scores.length ? (
            <p>
              Tes essais ici : <b>{historique.scores.map((e) => `${e.score} %`).join(" → ")}</b>
            </p>
          ) : null}
          {historique.difficiles.length ? (
            <div className="reciter-difficiles">
              <span>Mots difficiles :</span>
              {historique.difficiles.map((m) => (
                <button
                  key={`${m.verset}|${m.mot}`}
                  type="button"
                  className="reciter-difficile"
                  aria-label={`${m.mot}, verset ${m.verset}, raté ${m.fois} fois : reprendre ce verset`}
                  onClick={() => {
                    setDu(m.verset);
                    setAu(m.verset);
                  }}
                >
                  <span lang="ar" dir="rtl">
                    {m.mot}
                  </span>
                  <small>v. {m.verset}</small>
                </button>
              ))}
            </div>
          ) : null}
        </details>
      ) : null}

      {etape === "ecoute" || etape === "fin" ? (
        <ul className="reciter-avancee" aria-label="Avancée">
          {versetsChoisis.map((v) => (
            <li key={v.n} className={derniersVersets.has(v.n) ? "fait" : undefined}>
              {derniersVersets.has(v.n) ? <Check size={14} aria-hidden="true" /> : null}
              Verset {v.n}
            </li>
          ))}
        </ul>
      ) : null}

      {etape === "resultat" ? (
        <section className="reciter-bilan" aria-label="Bilan">
          <strong>
            {guide.aReprendre.length === 0
              ? guide.aVerifier.length
                ? "Presque tout est juste"
                : "Tout est juste"
              : `${guide.aReprendre.length} mot${guide.aReprendre.length > 1 ? "s" : ""} à reprendre`}
          </strong>
          <span className="reciter-score">{bilan.score} % de mots justes</span>
          {guide.aVerifier.length ? (
            <span className="pastille incertain">{guide.aVerifier.length} à vérifier (l’appli hésite)</span>
          ) : null}
        </section>
      ) : null}

      <main className="reciter-corps">
        {(onTaille || tajwidDispo) &&
        (etape === "pret" || etape === "resultat") &&
        !(masquer && etape === "pret") ? (
          <div className="reciter-taille" role="group" aria-label="Affichage du texte">
            {etape === "pret" ? (
              <button
                type="button"
                className="reciter-couleurs"
                aria-pressed={reveler}
                onClick={basculerReveler}
                aria-label={reveler ? "Montrer tout le texte" : "Révéler les mots en récitant"}
              >
                <Eye size={16} aria-hidden="true" /> {reveler ? "Révéler : oui" : "Révéler"}
              </button>
            ) : null}
            {tajwidDispo ? (
              <button
                type="button"
                className="reciter-couleurs"
                aria-pressed={couleurs}
                onClick={basculerCouleurs}
                aria-label={couleurs ? "Masquer les couleurs du tajwid" : "Montrer les couleurs du tajwid"}
              >
                <Palette size={16} aria-hidden="true" /> {couleurs ? "Couleurs" : "Sans couleurs"}
              </button>
            ) : null}
            {onTaille ? (
              <>
                <button
                  type="button"
                  onClick={() => onTaille(-1)}
                  disabled={!peutReduire}
                  aria-label="Texte plus petit"
                >
                  A−
                </button>
                <button
                  type="button"
                  onClick={() => onTaille(1)}
                  disabled={!peutAgrandir}
                  aria-label="Texte plus grand"
                >
                  A+
                </button>
              </>
            ) : null}
          </div>
        ) : null}
        {etape === "resultat" ? (
          <p className={classeTexte} lang="ar" dir="rtl">
            {mots.map((m, i) => (
              <Fragment key={m.indice}>
                <button
                  type="button"
                  className={`reciter-mot ${m.etat}${estIncertain(m.analyse) ? " incertain" : ""}${m.indice === choisi ? " choisi" : ""}`}
                  aria-label={`${m.mot} : ${estIncertain(m.analyse) ? "à vérifier" : LIBELLE_AFFICHE[m.etat]}`}
                  aria-pressed={m.indice === choisi}
                  onClick={() => setChoisi(m.indice)}
                >
                  {motAffiche(m)}
                </button>
                {mots[i + 1]?.verset !== m.verset ? <NumeroVerset n={m.verset} /> : null}
              </Fragment>
            ))}
          </p>
        ) : masquer && etape !== "pret" ? (
          <p className="reciter-masque">Récite de mémoire… le texte apparaîtra avec le résultat.</p>
        ) : masquer ? (
          <p className="reciter-masque">Texte masqué : récite de mémoire.</p>
        ) : (
          texte
        )}
        {colorer && famillesPresentes.length > 0 && (etape === "pret" ? !masquer : etape === "resultat") ? (
          <details className="coran-legende reciter-legende">
            <summary>Couleurs du tajwid</summary>
            <ul>
              {famillesPresentes.map((f) => (
                <li key={f.cle}>
                  <span className={`tj-pastille tj-${f.cle}`} aria-hidden="true" />
                  <span>{f.libelle}</span>
                  <span lang="ar" dir="rtl">
                    {f.arabe}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        {erreur ? (
          <p className="message-erreur" role="alert">
            {erreur}
          </p>
        ) : null}
        {tropLong && etape === "pret" ? (
          <p className="message-erreur">Choisis moins de versets (une page au plus).</p>
        ) : null}
      </main>

      {etape === "resultat" && motChoisi ? (
        <section
          className={`reciter-detail ${motChoisi.etat}${choisiIncertain ? " incertain" : ""}`}
          aria-live="polite"
        >
          <div className="reciter-detail-tete">
            <span lang="ar" dir="rtl">
              {motChoisi.mot}
            </span>
            <b>{choisiIncertain ? "À vérifier" : LIBELLE_AFFICHE[motChoisi.etat]}</b>
          </div>
          {choisiIncertain ? (
            <p className="reciter-doute">
              L’appli n’est pas sûre : écoute-toi, puis le récitateur, et compare.
            </p>
          ) : null}
          {motChoisi.analyse?.remarques.length ? (
            <ul>
              {motChoisi.analyse.remarques.map((r, i) => (
                <li key={i} className={r.sure ? undefined : "incertaine"}>
                  {r.sure || choisiIncertain ? "" : "Peut-être : "}
                  {r.sure || choisiIncertain ? r.texte.charAt(0).toUpperCase() + r.texte.slice(1) : r.texte}.
                </li>
              ))}
            </ul>
          ) : (
            <p>
              {motChoisi.etat === "oublie"
                ? "Ce mot n’a pas été entendu."
                : motChoisi.etat === "non_recite"
                  ? "Tu t’es arrêté avant ce mot."
                  : "Rien à reprendre sur ce mot."}
            </p>
          )}
          <div className="reciter-detail-boutons">
            {motChoisi.analyse && motChoisi.morceau !== undefined ? (
              <button
                type="button"
                className="bouton-secondaire"
                onClick={() => ecouterMoi(motChoisi.indice)}
              >
                <Play size={16} aria-hidden="true" /> Toi
              </button>
            ) : null}
            {adresseVerset(motChoisi.verset) ? (
              <button
                type="button"
                className="bouton"
                onClick={() => jouer(adresseVerset(motChoisi.verset)!)}
              >
                <Play size={16} aria-hidden="true" /> Récitateur · verset {motChoisi.verset}
              </button>
            ) : null}
          </div>
          {motChoisi.analyse?.remarques.length || signale.has(motChoisi.indice) ? (
            signale.has(motChoisi.indice) ? (
              <p className="reciter-merci">Merci, c’est noté : ça nous aide à améliorer la vérification.</p>
            ) : (
              <button
                type="button"
                className="reciter-signaler"
                onClick={() => void signaler(motChoisi.indice)}
              >
                L’appli s’est trompée
              </button>
            )
          ) : null}
        </section>
      ) : null}

      <footer className="reciter-pied">
        {etape === "pret" ? (
          <>
            <div className="reciter-lancer">
              <button
                type="button"
                className="tajwid-micro"
                disabled={tropLong || !versetsChoisis.length}
                onClick={() => void commencer()}
              >
                <Mic size={26} aria-hidden="true" />
                <span className="visuellement-cache">Commencer la récitation</span>
              </button>
              <span className="tajwid-consigne">Touche le micro et récite à ton rythme</span>
            </div>
          </>
        ) : null}
        {etape === "ecoute" ? (
          <>
            {/* Une seule rangée : l'avis sur le son, le bouton pour finir, le temps. */}
            <div className="reciter-ecoute">
              <span className={`reciter-avis ${micro.avis}`}>{LIBELLE_AVIS[micro.avis]}</span>
              <button
                type="button"
                className="tajwid-micro actif"
                style={{ boxShadow: `0 0 0 ${4 + Math.round(micro.niveau * 10)}px var(--vert-clair)` }}
                onClick={terminer}
              >
                <Square size={22} aria-hidden="true" />
                <span className="visuellement-cache">J’ai fini</span>
              </button>
              <span className="tajwid-chrono">{chrono(micro.secondes)}</span>
            </div>
            <span className="tajwid-consigne" role="status">
              {horsPlage >= 3
                ? `Je ne reconnais plus ce passage : reste dans les versets ${du} à ${au}.`
                : passage && suiviFin >= passage.length
                  ? `Fin de la plage (versets ${du} à ${au}) : tu peux t’arrêter.`
                  : notes.size
                    ? "Un mot est marqué : reprends-le, la note disparaît si tu le dis bien."
                    : `Versets ${du} à ${au} · chaque verset est analysé dès que tu fais une pause.`}
            </span>
          </>
        ) : null}
        {etape === "fin" ? (
          <div className="tajwid-action" role="status">
            <span className="tajwid-attente" aria-hidden="true" />
            <span className="tajwid-consigne">Presque fini…</span>
          </div>
        ) : null}
        {etape === "resultat" ? (
          <>
            {guide.aReprendre.length ? (
              <div className="reciter-guide">
                <button
                  type="button"
                  className="bouton"
                  aria-pressed={reecoute}
                  onClick={() => (reecoute ? arreterReecoute() : reecouter(guide.aReprendre))}
                >
                  {reecoute ? (
                    <Square size={16} aria-hidden="true" />
                  ) : (
                    <Headphones size={16} aria-hidden="true" />
                  )}
                  {reecoute
                    ? "Arrêter"
                    : guide.aReprendre.length > 1
                      ? `Réécouter mes ${guide.aReprendre.length} mots`
                      : "Réécouter ce mot"}
                </button>
                {guide.verset !== null && (du !== au || guide.verset !== du) ? (
                  <button
                    type="button"
                    className="bouton-secondaire"
                    onClick={() => reprendreVerset(guide.verset!)}
                  >
                    <RotateCcw size={16} aria-hidden="true" /> Reprendre le verset {guide.verset}
                  </button>
                ) : null}
              </div>
            ) : null}
            <div className="reciter-actions">
              <button
                type="button"
                className="bouton-secondaire"
                onClick={() => {
                  recommencer();
                  setEtape("pret");
                }}
              >
                {guide.aReprendre.length && du === au ? "Reprendre ce verset" : "Réessayer"}
              </button>
              {au < dernierVerset ? (
                <button
                  type="button"
                  className={guide.aReprendre.length ? "bouton-secondaire" : "bouton"}
                  onClick={versetsSuivants}
                >
                  Versets suivants
                </button>
              ) : null}
            </div>
          </>
        ) : null}
        <p className="tajwid-note" hidden={etape === "ecoute" || etape === "fin"}>
          Le suivi se fait sur ton appareil ; le tajwid est vérifié sur notre serveur, sans rien enregistrer
          (modèle ouvert HisnLabs Tajweed v2). C’est une aide : un enseignant reste juge.
        </p>
      </footer>
    </dialog>
  );
}
