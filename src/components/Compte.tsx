"use client";

import { Cloud, Download, LogOut, RefreshCw, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Lecture } from "@/domain/lectures";
import { env } from "@/lib/env";
import {
  compteActif,
  demanderCode,
  etatSynchro,
  seConnecter,
  seDeconnecter,
  supprimerMonCompte,
  surChangementDeCompte,
  synchroniser,
  utilisateurActuel,
  type Utilisateur,
} from "@/services/compte";
import { exporterSuivi, importerSuivi } from "@/services/quotidien";
import { choisirLecture, lecturePreferee } from "./preferences";

const QUAND = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });

function Connexion({ onConnecte }: { onConnecte: () => void }) {
  const [email, setEmail] = useState("");
  const [envoye, setEnvoye] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  const agir = async (f: () => Promise<void>) => {
    setErreur(null);
    setOccupe(true);
    try {
      await f();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Une erreur est survenue.");
    } finally {
      setOccupe(false);
    }
  };

  if (!envoye)
    return (
      <form
        className="wird-formulaire"
        onSubmit={(e) => {
          e.preventDefault();
          void agir(async () => setEnvoye(await demanderCode(email)));
        }}
      >
        <label htmlFor="email">Ton adresse e-mail</label>
        <input
          id="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button type="submit" className="bouton" disabled={occupe}>
          Recevoir un code
        </button>
        {erreur ? (
          <p role="alert" className="wird-erreur">
            {erreur}
          </p>
        ) : null}
      </form>
    );
  return (
    <form
      className="wird-formulaire"
      onSubmit={(e) => {
        e.preventDefault();
        void agir(async () => {
          await seConnecter(envoye, code);
          onConnecte();
        });
      }}
    >
      <label htmlFor="code">Code reçu à {envoye}</label>
      <input
        id="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]*"
        required
        value={code}
        onChange={(e) => setCode(e.target.value)}
      />
      <button type="submit" className="bouton" disabled={occupe}>
        Se connecter
      </button>
      <button type="button" className="bouton-secondaire" onClick={() => setEnvoye(null)}>
        Changer d’adresse
      </button>
      {erreur ? (
        <p role="alert" className="wird-erreur">
          {erreur}
        </p>
      ) : null}
    </form>
  );
}

function Sauvegarde() {
  const [u, setU] = useState<Utilisateur | null | undefined>(undefined);
  const [message, setMessage] = useState<string | null>(null);
  const [derniere, setDerniere] = useState<string | null>(null);

  useEffect(() => {
    void utilisateurActuel().then(setU);
    setDerniere(etatSynchro().derniere);
    return surChangementDeCompte(setU);
  }, []);

  const synchro = async () => {
    setMessage("Synchronisation…");
    try {
      await synchroniser();
      setDerniere(etatSynchro().derniere);
      setMessage("Ton suivi est à jour.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Échec : réessaie plus tard.");
    }
  };

  if (u === undefined) return null;
  if (!u)
    return (
      <section className="wird-carte" aria-labelledby="titre-sauvegarde">
        <h2 id="titre-sauvegarde">
          <Cloud size={20} aria-hidden="true" /> Sauvegarder mon suivi
        </h2>
        <p className="wird-doux">
          Facultatif. Sans compte, ton suivi reste sur cet appareil. Avec un compte, il est sauvegardé et
          retrouvé sur tes autres appareils. Pas de mot de passe : un code par e-mail.
        </p>
        <Connexion
          onConnecte={() =>
            void utilisateurActuel()
              .then(setU)
              .then(() => setDerniere(etatSynchro().derniere))
          }
        />
      </section>
    );
  return (
    <section className="wird-carte" aria-labelledby="titre-sauvegarde">
      <h2 id="titre-sauvegarde">
        <Cloud size={20} aria-hidden="true" /> Mon compte
      </h2>
      <p>
        Connecté : <b>{u.email}</b>
      </p>
      <p className="wird-doux">
        {derniere ? `Dernière sauvegarde : ${QUAND.format(new Date(derniere))}` : "Pas encore sauvegardé."}
      </p>
      <div className="wird-boutons">
        <button type="button" className="bouton-secondaire" onClick={() => void synchro()}>
          <RefreshCw size={16} aria-hidden="true" /> Synchroniser
        </button>
        <button
          type="button"
          className="bouton-secondaire"
          onClick={() => void seDeconnecter().then(() => setU(null))}
        >
          <LogOut size={16} aria-hidden="true" /> Se déconnecter
        </button>
      </div>
      {message ? <p role="status">{message}</p> : null}
      <details className="wird-danger">
        <summary>Supprimer mon compte</summary>
        <p className="wird-doux">
          Ton compte et le suivi sauvegardé sont effacés définitivement. Le suivi reste sur cet appareil.
        </p>
        <button
          type="button"
          className="bouton-danger"
          onClick={() =>
            void supprimerMonCompte().then(
              () => {
                setU(null);
                setMessage("Compte supprimé.");
              },
              (e: unknown) => setMessage(e instanceof Error ? e.message : "Échec de la suppression."),
            )
          }
        >
          <Trash2 size={16} aria-hidden="true" /> Supprimer définitivement
        </button>
      </details>
    </section>
  );
}

function Fichier() {
  const entree = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);

  const exporter = async () => {
    const nom = `wird-suivi-${new Date().toISOString().slice(0, 10)}.json`;
    const fichier = new File([exporterSuivi()], nom, { type: "application/json" });
    // Sur téléphone (et dans les applis), la feuille de partage ; sinon, un téléchargement.
    if (navigator.canShare?.({ files: [fichier] })) {
      await navigator.share({ files: [fichier], title: "Mon suivi Wird" }).catch(() => undefined);
      return;
    }
    const url = URL.createObjectURL(fichier);
    const a = document.createElement("a");
    a.href = url;
    a.download = nom;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const importer = async (f: File | undefined) => {
    if (!f) return;
    const r = importerSuivi(await f.text());
    setMessage(
      r
        ? `Suivi repris (${r.essais} récitation${r.essais > 1 ? "s" : ""} ajoutée${r.essais > 1 ? "s" : ""}).`
        : "Ce fichier n’est pas un suivi Wird.",
    );
    if (entree.current) entree.current.value = "";
  };

  return (
    <section className="wird-carte" aria-labelledby="titre-fichier">
      <h2 id="titre-fichier">Copie de mon suivi</h2>
      <p className="wird-doux">
        Sans compte aussi : garde une copie dans un fichier, et reprends-la sur un autre appareil.
      </p>
      <div className="wird-boutons">
        <button type="button" className="bouton-secondaire" onClick={() => void exporter()}>
          <Download size={16} aria-hidden="true" /> Exporter
        </button>
        <button type="button" className="bouton-secondaire" onClick={() => entree.current?.click()}>
          <Upload size={16} aria-hidden="true" /> Importer
        </button>
        <input
          ref={entree}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => void importer(e.target.files?.[0])}
        />
      </div>
      {message ? <p role="status">{message}</p> : null}
    </section>
  );
}

function Preferences() {
  const [lecture, setLecture] = useState<Lecture | null>(null);
  useEffect(() => setLecture(lecturePreferee()), []);
  if (!lecture) return null;
  return (
    <section className="wird-carte" aria-labelledby="titre-lecture">
      <h2 id="titre-lecture">Ma lecture</h2>
      <div className="wird-segments" role="radiogroup" aria-labelledby="titre-lecture">
        {(["hafs", "warsh"] as const).map((l) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={lecture === l}
            onClick={() => {
              choisirLecture(l);
              setLecture(l);
            }}
          >
            {l === "hafs" ? "Hafs ʿan ʿĀṣim" : "Warsh ʿan Nāfiʿ"}
          </button>
        ))}
      </div>
      <p className="wird-doux">
        Le tajwid en couleurs, les versets proches et « Réciter librement » suivent le texte Hafs.
      </p>
    </section>
  );
}

export function Compte() {
  return (
    <div className="wird-pile">
      {compteActif() ? <Sauvegarde /> : null}
      <Preferences />
      <Fichier />
      <p className="wird-pied">
        Wird {env.version}
        {env.commit ? ` (${env.commit})` : ""} · <Link href="/confidentialite/">Confidentialité</Link>
      </p>
    </div>
  );
}
