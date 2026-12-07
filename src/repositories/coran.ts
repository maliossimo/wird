import { z } from "zod";
import { CODES_TAJWID, type SegmentTajwid } from "@/domain/coran";
import type { Lecture } from "@/domain/lectures";
import type { EntreeMutashabihat } from "@/domain/mutashabihat";
import { RECITATEURS_VERSETS } from "@/donnees/recitateurs";

/**
 * Texte du Coran et récitations, lus dans des fichiers statiques (public/donnees/coran) : rien ne passe par
 * un serveur à nous. Sur le web, le service worker les garde pour le hors-ligne ; dans les applis, ils sont
 * dans l'appli elle-même.
 * - Texte : Complexe du Roi Fahd (KFGQPC), Hafs v18 et Warsh v10, un fichier par sourate.
 * - Tajwid (Hafs) : texte Tanzil.net découpé selon cpfair/quran-tajweed (CC BY 4.0).
 * - Mutashabihat : Waqar144/Quran_Mutashabihat_Data (CC0).
 * - Récitations : EveryAyah et mp3quran.net, lues directement depuis leurs serveurs.
 */
const BASE = "/donnees/coran";
const charges = new Map<string, Promise<unknown>>();

/** Un fichier de données, chargé une fois par visite ; un échec n'est pas gardé (on réessaiera). */
function lire(chemin: string): Promise<unknown> {
  let p = charges.get(chemin);
  if (!p) {
    p = fetch(`${BASE}/${chemin}`).then((r) => {
      if (!r.ok) throw new Error(`Données du Coran indisponibles (${r.status}).`);
      return r.json() as Promise<unknown>;
    });
    p.catch(() => charges.delete(chemin));
    charges.set(chemin, p);
  }
  return p;
}

const schemaVersets = z.array(z.string());

export async function versetsSourate(lecture: Lecture, sourate: number): Promise<string[]> {
  return schemaVersets.parse(await lire(`${lecture}/${sourate}.json`));
}

const schemaSegment = z.union([z.string(), z.tuple([z.enum(CODES_TAJWID), z.string()])]);
const schemaTajwid = z.array(z.array(schemaSegment));

/** Sourate en Hafs découpée pour colorer le tajwid. */
export async function tajwidSourate(sourate: number): Promise<SegmentTajwid[][]> {
  return schemaTajwid.parse(await lire(`tajwid/${sourate}.json`));
}

const schemaPages = z.object({
  pages: z.array(z.array(z.tuple([z.number().int(), z.number().int(), z.number().int()]))).length(604),
  juz: z.array(z.number().int()).length(30),
});

/** Mushaf (604 pages) : pour chaque page, les tranches [sourate, premier verset, dernier verset]. */
export async function pagesMushaf(lecture: Lecture): Promise<z.infer<typeof schemaPages>> {
  return schemaPages.parse(await lire(`pages-${lecture}.json`));
}

const schemaLignes = z.object({
  pages: z.array(z.array(z.array(z.number().int()).min(3).max(5))).length(604),
});

/** Mushaf de Médine (Hafs) : début de chaque ligne de chaque page. */
export async function lignesMushafHafs(): Promise<number[][][]> {
  return schemaLignes.parse(await lire("lignes-hafs.json")).pages;
}

const schemaCorrespondance = z.record(z.string(), z.array(z.array(z.number().int())));

/** Warsh : pour chaque sourate, les versets Warsh contenus dans chaque verset Hafs (fichiers audio). */
export async function correspondanceWarsh(): Promise<Record<string, number[][]>> {
  return schemaCorrespondance.parse(await lire("warsh-hafs.json"));
}

const schemaMutashabihat = z.array(
  z.object({ s: z.array(z.string()), m: z.array(z.array(z.string())), x: z.number().int() }),
);

/** Toutes les entrées de versets proches (Hafs). */
export async function entreesMutashabihat(): Promise<readonly EntreeMutashabihat[]> {
  return schemaMutashabihat.parse(await lire("mutashabihat.json"));
}

/** Une récitation proposée à l'écoute. */
export interface Recitation {
  id: string;
  nom: string;
  style: string;
  /** Vrai : un fichier par verset (le texte suit). Faux : un fichier par sourate. */
  suivi: boolean;
  source: string;
  mots: string | null;
  dossier: string | null;
  alignement: string | null;
  ecouteSeule?: boolean;
}

const REPERES_MOTS =
  "https://cdn.jsdelivr.net/gh/Mohamedd-Ashraf/quran-surah-reciter-audio@main/word-alignment/";

/** Récitations verset par verset (EveryAyah) de la lecture. */
export function recitationsVersets(lecture: Lecture): Recitation[] {
  return RECITATEURS_VERSETS.filter((r) => r.lecture === lecture).map((r) => ({
    id: `ea-${r.dossier}`,
    nom: r.nom,
    style: r.style,
    suivi: true,
    source: `https://everyayah.com/data/${r.dossier}/`,
    mots: lecture === "hafs" ? `${REPERES_MOTS}${r.alignement}/` : null,
    dossier: r.dossier,
    alignement: lecture === "hafs" ? r.alignement : null,
    ecouteSeule: r.ecouteSeule ?? false,
  }));
}

export interface Recitateur {
  id: string;
  nom: string;
  style: string;
  serveur: string;
  sourates: number[];
}

const API_MP3QURAN = "https://mp3quran.net/api/v3";
const schemaRiwayat = z.object({ riwayat: z.array(z.object({ id: z.coerce.number(), name: z.string() })) });
const schemaRecitateurs = z.object({
  reciters: z.array(
    z.object({
      id: z.coerce.number(),
      name: z.string(),
      moshaf: z.array(
        z.object({
          id: z.coerce.number(),
          name: z.string(),
          server: z.string().url(),
          surah_list: z.string(),
        }),
      ),
    }),
  ),
});

function correspond(nom: string, lecture: Lecture): boolean {
  if (lecture === "warsh") return /warsh/i.test(nom) && !/asbahani/i.test(nom);
  return /hafs/i.test(nom);
}

async function lireJsonDistant(url: string): Promise<unknown> {
  const r = await fetch(url, { signal: AbortSignal.timeout(4_000) });
  if (!r.ok) throw new Error(`mp3quran : ${r.status}`);
  return r.json();
}

const bibliotheques = new Map<Lecture, Promise<Recitateur[]>>();

/** Récitateurs mp3quran.net (une sourate par fichier) : un complément, jamais bloquant. */
export function recitateurs(lecture: Lecture): Promise<Recitateur[]> {
  let p = bibliotheques.get(lecture);
  if (!p) {
    p = (async () => {
      const { riwayat } = schemaRiwayat.parse(await lireJsonDistant(`${API_MP3QURAN}/riwayat?language=eng`));
      const ids = riwayat.filter((r) => correspond(r.name, lecture)).map((r) => r.id);
      const listes = await Promise.all(
        ids.map(async (id) =>
          schemaRecitateurs.parse(
            await lireJsonDistant(`${API_MP3QURAN}/reciters?language=eng&rewaya=${id}`),
          ),
        ),
      );
      const resultat = new Map<string, Recitateur>();
      for (const { reciters } of listes)
        for (const r of reciters)
          for (const m of r.moshaf) {
            if (!correspond(m.name, lecture) || !m.server.startsWith("https://")) continue;
            resultat.set(`${r.id}-${m.id}`, {
              id: `${r.id}-${m.id}`,
              nom: r.name.trim(),
              style: m.name.split(" - ").slice(1).join(" - ").trim(),
              serveur: m.server.endsWith("/") ? m.server : `${m.server}/`,
              sourates: m.surah_list
                .split(",")
                .map(Number)
                .filter((n) => Number.isInteger(n) && n >= 1 && n <= 114),
            });
          }
      return [...resultat.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
    })();
    p.catch(() => bibliotheques.delete(lecture));
    bibliotheques.set(lecture, p);
  }
  return p;
}
