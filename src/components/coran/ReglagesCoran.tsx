"use client";

import { IndicateurGlissant } from "@/components/IndicateurGlissant";
import {
  Check,
  CloudDownload,
  CloudOff,
  Copy,
  Minus,
  Palette,
  Plus,
  ScanEye,
  TextCursor,
  Trash2,
  Undo2,
} from "lucide-react";
import Link from "next/link";
import { Feuille } from "@/components/Feuille";
import { Selecteur } from "@/components/Selecteur";
import { LIBELLE_LECTURE } from "@/domain/lectures";
import { Choix, Interrupteur } from "./Controles";
import { taille, useHorsLigne } from "./horsLigne";
import type { RecitationAffichee } from "./types";

export interface Reglages {
  recitation: Record<string, string>;
  vitesse: number;
  suivre: boolean;
  tajwid: boolean;
  motParMot: boolean;
  taille: number;
  /** Récitateurs mis en favori (étoile) : en tête de liste, choisis d'office. */
  favoris: string[];
  /** Couleurs de la page du Coran ; « auto » suit le téléphone. */
  theme: ThemeCoran;
  /** Familles du tajwid éteintes (touchées dans la légende) : leurs lettres restent noires. */
  tajwidEteintes: string[];
  /** Vue page : texte grossi au-delà de la page du Mushaf (il passe alors à la ligne librement). */
  mushafLibre: boolean;
  /** Numéros des versets : chiffres arabes (rosace du Mushaf) ou occidentaux. */
  chiffres: "arabes" | "occidentaux";
  /** Espacement entre les lignes : 0 serré, 1 normal, 2 aéré (indice dans INTERLIGNES). */
  interligne: number;
  /** Mots à revoir (ratés en récitation) : soulignés sur la page, listés dans Réciter et la progression. */
  soulignerARevoir: boolean;
  /** Versets qui ont des versets proches (mutashabihat) : légèrement teintés sur la page (Hafs). */
  signalerSimilaires: boolean;
}

export type ThemeCoran = "auto" | "clair" | "sepia" | "sombre" | "nuit";
const THEMES: { valeur: ThemeCoran; libelle: string }[] = [
  { valeur: "auto", libelle: "Auto" },
  { valeur: "clair", libelle: "Clair" },
  { valeur: "sepia", libelle: "Sépia" },
  { valeur: "sombre", libelle: "Sombre" },
  { valeur: "nuit", libelle: "Nuit" },
];

/** Arrêt automatique de l'écoute : minutes, 0 = jamais, -1 = à la fin du passage. */
export const MINUTERIES = [0, 15, 30, 60, -1] as const;
export type ChoixMinuterie = (typeof MINUTERIES)[number];

export const TAILLES = [22, 26, 30, 34, 40, 46];
/** Hauteur de ligne du texte du Coran : serré, normal, aéré. */
export const INTERLIGNES = [1.85, 2.25, 2.75];
const LIBELLES_INTERLIGNE = ["Serré", "Normal", "Aéré"];
const VITESSES = [0.75, 1, 1.25, 1.5];

/** Feuille des réglages : récitation, affichage, hors ligne. */
export function ReglagesCoran({
  ouverte,
  onFermer,
  lecture,
  liensLecture,
  vue,
  reglages,
  modifier,
  recitations,
  recitation,
  bibliothequeDisponible,
  horsLigne,
  minuterie,
  onMinuterie,
}: {
  ouverte: boolean;
  onFermer: () => void;
  lecture: "hafs" | "warsh";
  liensLecture: Record<"hafs" | "warsh", string> | null;
  vue: "sourate" | "page";
  reglages: Reglages;
  modifier: (m: Partial<Reglages>) => void;
  recitations: RecitationAffichee[];
  recitation: RecitationAffichee | null;
  bibliothequeDisponible: boolean;
  horsLigne: ReturnType<typeof useHorsLigne>;
  minuterie: ChoixMinuterie;
  onMinuterie: (choix: ChoixMinuterie) => void;
}) {
  const favoris = new Set(reglages.favoris);

  return (
    <Feuille ouverte={ouverte} onFermer={onFermer} titre="Réglages">
      {liensLecture ? (
        <section className="feuille-section">
          <h3>Lecture</h3>
          <nav className="coran-segments" aria-label="Lecture">
            <IndicateurGlissant id="coran-lecture" actif='[aria-current="page"]' valeur={lecture} />
            {(["hafs", "warsh"] as const).map((l) => (
              <Link
                key={l}
                href={liensLecture[l]}
                aria-current={l === lecture ? "page" : undefined}
                scroll={false}
                replace
              >
                {LIBELLE_LECTURE[l]}
              </Link>
            ))}
          </nav>
        </section>
      ) : null}

      <section className="feuille-section">
        <h3>Récitation</h3>
        <div className="coran-reglage">
          <span>Récitateur</span>
          <Selecteur
            titre="Récitateur"
            valeur={recitation?.id ?? ""}
            onChange={(id) => modifier({ recitation: { ...reglages.recitation, [lecture]: id } })}
            options={[...recitations]
              .sort((a, b) => Number(b.suivi) - Number(a.suivi))
              .map((r) => ({
                valeur: r.id,
                libelle: r.nom,
                detail: r.ecouteSeule ? `${r.style} · écoute seulement` : r.style || undefined,
                groupe: r.suivi ? "Le texte suit la récitation" : "Écoute seule (sourate entière)",
              }))}
            favoris={{
              valeurs: favoris,
              basculer: (id) =>
                modifier({
                  favoris: favoris.has(id)
                    ? reglages.favoris.filter((f) => f !== id)
                    : [...reglages.favoris, id],
                }),
            }}
            placeholderRecherche="Nom du récitateur"
          />
          {recitation && !recitation.suivi ? (
            <small>Écoute seule : le texte ne suit pas cette récitation.</small>
          ) : null}
          {!bibliothequeDisponible ? (
            <small>Les récitations « sourate entière » sont momentanément indisponibles.</small>
          ) : null}
        </div>
        <Choix
          libelle="Vitesse"
          valeurs={VITESSES}
          valeur={reglages.vitesse}
          afficher={(v) => `${String(v).replace(".", ",")}×`}
          onChange={(v) => modifier({ vitesse: v })}
        />
        <Choix
          libelle="Arrêter l’écoute"
          valeurs={MINUTERIES}
          valeur={minuterie}
          afficher={(v) => (v === 0 ? "Non" : v === -1 ? (vue === "page" ? "Fin page" : "Fin") : `${v} min`)}
          onChange={onMinuterie}
        />
      </section>

      <section className="feuille-section">
        <h3>Affichage</h3>
        <div className="coran-reglage">
          <span>Couleurs</span>
          <div className="coran-choix-ligne" role="group" aria-label="Couleurs de la page">
            {THEMES.map((t) => (
              <button
                key={t.valeur}
                type="button"
                aria-pressed={reglages.theme === t.valeur}
                onClick={() => modifier({ theme: t.valeur })}
                className={`theme-pastille theme-${t.valeur}`}
              >
                {t.libelle}
              </button>
            ))}
          </div>
        </div>
        <div className="coran-reglage">
          <span>Numéros des versets</span>
          <div className="coran-choix-ligne" role="group" aria-label="Numéros des versets">
            <button
              type="button"
              aria-pressed={reglages.chiffres !== "occidentaux"}
              onClick={() => modifier({ chiffres: "arabes" })}
              lang="ar"
            >
              ١٢
            </button>
            <button
              type="button"
              aria-pressed={reglages.chiffres === "occidentaux"}
              onClick={() => modifier({ chiffres: "occidentaux" })}
            >
              12
            </button>
          </div>
        </div>
        <div className="coran-reglage">
          <span>Taille du texte</span>
          <div className="coran-choix-ligne" role="group" aria-label="Taille du texte">
            <button
              type="button"
              onClick={() => modifier({ taille: Math.max(0, reglages.taille - 1) })}
              disabled={reglages.taille === 0}
              aria-label="Texte plus petit"
            >
              <Minus size={16} aria-hidden="true" />
            </button>
            <span
              className="coran-taille-apercu"
              lang="ar"
              style={{ fontSize: `${Math.round((TAILLES[reglages.taille] ?? 30) * 0.8)}px` }}
            >
              بِسْمِ
            </span>
            <button
              type="button"
              onClick={() => modifier({ taille: Math.min(TAILLES.length - 1, reglages.taille + 1) })}
              disabled={reglages.taille === TAILLES.length - 1}
              aria-label="Texte plus grand"
            >
              <Plus size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="coran-reglage">
          <span>Espacement des lignes</span>
          <div className="coran-choix-ligne" role="group" aria-label="Espacement des lignes">
            {LIBELLES_INTERLIGNE.map((libelle, i) => (
              <button
                key={libelle}
                type="button"
                aria-pressed={reglages.interligne === i}
                onClick={() => modifier({ interligne: i })}
              >
                {libelle}
              </button>
            ))}
          </div>
          {vue === "page" && !reglages.mushafLibre ? (
            <small>Dans la page du Mushaf, les lignes restent comme dans le livre.</small>
          ) : null}
        </div>
        <div className="coran-interrupteurs">
          {lecture === "hafs" ? (
            <Interrupteur
              icone={<Palette size={18} aria-hidden="true" />}
              libelle="Couleurs du tajwid"
              actif={reglages.tajwid}
              onChange={(v) => modifier({ tajwid: v })}
            />
          ) : null}
          <Interrupteur
            icone={<ScanEye size={18} aria-hidden="true" />}
            libelle="Garder le verset récité à l’écran"
            actif={reglages.suivre}
            desactive={!recitation?.suivi}
            onChange={(v) => modifier({ suivre: v })}
          />
          <Interrupteur
            icone={<TextCursor size={18} aria-hidden="true" />}
            libelle={lecture === "hafs" ? "Surligner mot par mot" : "Mot par mot (Hafs seulement)"}
            actif={reglages.motParMot && Boolean(recitation?.mots)}
            desactive={!recitation?.mots}
            onChange={(v) => modifier({ motParMot: v })}
          />
          <Interrupteur
            icone={<Undo2 size={18} aria-hidden="true" />}
            libelle="Mots à revoir (soulignés, et listés dans Réciter)"
            actif={reglages.soulignerARevoir}
            onChange={(v) => modifier({ soulignerARevoir: v })}
          />
          {lecture === "hafs" ? (
            <Interrupteur
              icone={<Copy size={18} aria-hidden="true" />}
              libelle="Signaler les versets qui se ressemblent (mutashabihat)"
              actif={reglages.signalerSimilaires}
              onChange={(v) => modifier({ signalerSimilaires: v })}
            />
          ) : null}
        </div>
      </section>

      {horsLigne.possible ? (
        <section className="feuille-section coran-hors-ligne">
          <h3>
            <CloudOff size={16} aria-hidden="true" /> Hors ligne
          </h3>
          {vue === "sourate" ? (
            recitation?.suivi && recitation.dossier ? (
              horsLigne.sourateTelechargee ? (
                <div className="coran-hors-ligne-ligne">
                  <span>
                    <Check size={14} className="icone-texte" aria-hidden="true" /> Récitation de cette sourate
                    sur le téléphone ({recitation.nom})
                  </span>
                  <button
                    type="button"
                    className="coran-bouton"
                    onClick={() => void horsLigne.supprimerSourate()}
                    aria-label="Retirer du téléphone"
                  >
                    <Trash2 size={18} aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="bouton-secondaire"
                  disabled={horsLigne.progres !== null}
                  onClick={() => void horsLigne.telechargerSourate()}
                >
                  <CloudDownload size={16} aria-hidden="true" />
                  Télécharger la récitation de cette sourate
                </button>
              )
            ) : (
              <small>Choisis un récitateur « le texte suit » pour télécharger la récitation.</small>
            )
          ) : null}
          {horsLigne.texteGarde ? (
            <small>
              <Check size={14} className="icone-texte" aria-hidden="true" /> Texte des 114 sourates (
              {LIBELLE_LECTURE[lecture]}) gardé sur le téléphone.
            </small>
          ) : null}
          <button
            type="button"
            className="bouton-secondaire"
            disabled={horsLigne.progres !== null}
            onClick={() => void horsLigne.garderTexte()}
          >
            <CloudDownload size={16} aria-hidden="true" />
            {horsLigne.texteGarde ? "Mettre à jour le texte gardé" : "Garder tout le texte sur le téléphone"}
          </button>
          {horsLigne.progres ? (
            <div className="coran-progres" role="status">
              <span>
                {horsLigne.progres.quoi === "texte" ? "Texte" : "Récitation"} : {horsLigne.progres.fait} /{" "}
                {horsLigne.progres.total}
              </span>
              <progress value={horsLigne.progres.fait} max={horsLigne.progres.total} />
            </div>
          ) : null}
          {horsLigne.erreur ? <small className="erreur">{horsLigne.erreur}</small> : null}
          {horsLigne.place !== null ? (
            <small>Place utilisée par l’appli : {taille(horsLigne.place)}</small>
          ) : null}
        </section>
      ) : null}
    </Feuille>
  );
}
