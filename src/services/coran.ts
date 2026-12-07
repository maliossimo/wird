import { z } from "zod";
import { BASMALA, aBasmala, juzDePage, marquerIzhar, type SegmentTajwid } from "@/domain/coran";
import { lireLecture, souratesDeLecture, type Lecture } from "@/domain/lectures";
import { lireLigne, type LigneMushaf } from "@/domain/mushaf";
import { rechercherCoran, type ResultatRecherche } from "@/domain/rechercheCoran";
import type { Sourate } from "@/domain/versets";
import { SOURATES } from "@/donnees/sourates";
import {
  correspondanceWarsh,
  lignesMushafHafs,
  pagesMushaf,
  recitateurs,
  recitationsVersets,
  tajwidSourate,
  versetsSourate,
  type Recitation,
} from "@/repositories/coran";

export type { Recitation } from "@/repositories/coran";

/** Une sourate (ou la partie d'une sourate) affichée. */
export interface BlocCoran {
  sourate: number;
  nomAr: string;
  nomLatin: string;
  nbVersets: number;
  debut: boolean;
  basmala: string | null;
  versets: { n: number; texte: string; tajwid: SegmentTajwid[] | null }[];
}

export interface PageCoran {
  lecture: Lecture;
  vue: "sourate" | "page";
  sourates: Pick<Sourate, "numero" | "nomLatin" | "nomAr" | "nbVersets">[];
  sourate: number;
  page: number;
  juz: number;
  debutsJuz: number[];
  blocs: BlocCoran[];
  lignes: LigneMushaf[] | null;
  passage: { du: number; au: number } | null;
  correspondance: Record<string, number[][]> | null;
  recitations: Recitation[];
  bibliothequeDisponible: boolean;
}

/** Les 114 sourates dans la numérotation de la lecture. */
export const listerSourates = (lecture: Lecture = "hafs"): Sourate[] => souratesDeLecture(SOURATES, lecture);

const schemaParametres = z.object({
  lecture: z.string().optional(),
  vue: z.enum(["sourate", "page"]).catch("sourate"),
  sourate: z.coerce.number().int().min(1).max(114).catch(1),
  page: z.coerce.number().int().min(1).max(604).catch(1),
  du: z.coerce.number().int().min(1).max(286).optional().catch(undefined),
  au: z.coerce.number().int().min(1).max(286).optional().catch(undefined),
});

async function bloc(lecture: Lecture, s: Sourate, debut: number, fin: number): Promise<BlocCoran> {
  const [versets, tajwid] = await Promise.all([
    versetsSourate(lecture, s.numero),
    lecture === "hafs" ? tajwidSourate(s.numero).catch(() => null) : Promise.resolve(null),
  ]);
  const numeros = Array.from({ length: fin - debut + 1 }, (_, i) => debut + i);
  return {
    sourate: s.numero,
    nomAr: s.nomAr,
    nomLatin: s.nomLatin,
    nbVersets: s.nbVersets,
    debut: debut === 1,
    basmala: debut === 1 && aBasmala(s.numero) ? BASMALA[lecture] : null,
    versets: numeros.map((n) => ({
      n,
      texte: versets[n - 1] ?? "",
      tajwid: tajwid?.[n - 1] ? marquerIzhar(tajwid[n - 1]!) : null,
    })),
  };
}

/** Ce qu'il faut pour afficher une sourate ou une page du mushaf (paramètres de l'adresse). */
export async function chargerPageCoran(parametres: Record<string, string | undefined>): Promise<PageCoran> {
  const p = schemaParametres.parse(parametres);
  const lecture = lireLecture(p.lecture);
  const sourates = listerSourates(lecture);
  const [mushaf, correspondance] = await Promise.all([
    pagesMushaf(lecture),
    lecture === "warsh" ? correspondanceWarsh().catch(() => null) : Promise.resolve(null),
  ]);
  const parNumero = new Map(sourates.map((s) => [s.numero, s]));

  let blocs: BlocCoran[];
  let page: number;
  let passage: PageCoran["passage"] = null;
  if (p.vue === "page") {
    page = p.page;
    blocs = await Promise.all(
      mushaf.pages[page - 1]!.map(([s, debut, fin]) => bloc(lecture, parNumero.get(s)!, debut, fin)),
    );
  } else {
    const s = parNumero.get(p.sourate)!;
    blocs = [await bloc(lecture, s, 1, s.nbVersets)];
    page = mushaf.pages.findIndex((tranches) => tranches.some(([n]) => n === s.numero)) + 1;
    if (p.du !== undefined) {
      const du = Math.min(p.du, s.nbVersets);
      const au = Math.min(Math.max(p.au ?? du, du), s.nbVersets);
      passage = { du, au };
    }
  }

  const affichees = new Set(blocs.map((b) => b.sourate));
  // La bibliothèque mp3quran.net n'est qu'un complément : quelques secondes au plus, sinon sans elle.
  const bibliotheque = p.vue === "sourate" ? await recitateurs(lecture).catch(() => null) : [];
  const sourateEntiere: Recitation[] = (bibliotheque ?? [])
    .filter((r) => r.sourates.includes(p.sourate))
    .map((r) => ({
      id: `mp3-${r.id}`,
      nom: r.nom,
      style: r.style,
      suivi: false,
      source: r.serveur,
      mots: null,
      dossier: null,
      alignement: null,
    }));

  return {
    lecture,
    vue: p.vue,
    sourates: sourates.map(({ numero, nomLatin, nomAr, nbVersets }) => ({
      numero,
      nomLatin,
      nomAr,
      nbVersets,
    })),
    sourate: p.vue === "sourate" ? p.sourate : blocs[0]!.sourate,
    page,
    juz: juzDePage(page, mushaf.juz),
    debutsJuz: mushaf.juz,
    blocs,
    passage,
    correspondance: correspondance
      ? Object.fromEntries(Object.entries(correspondance).filter(([s]) => affichees.has(Number(s))))
      : null,
    recitations: [...recitationsVersets(lecture), ...sourateEntiere],
    bibliothequeDisponible: bibliotheque !== null,
    lignes:
      p.vue === "page" && lecture === "hafs"
        ? await lignesMushafHafs()
            .then((pages) => pages[page - 1]!.map(lireLigne))
            .catch(() => null)
        : null,
  };
}

/** La sourate suivante, pour la lecture en continu. */
export async function chargerSourateSuivante(lecture: unknown, sourate: unknown): Promise<BlocCoran | null> {
  const n = z.coerce.number().int().min(1).max(113).safeParse(sourate);
  const l = z.enum(["hafs", "warsh"]).safeParse(lecture);
  if (!n.success || !l.success) return null;
  const s = listerSourates(l.data).find((x) => x.numero === n.data + 1);
  return s ? bloc(l.data, s, 1, s.nbVersets).catch(() => null) : null;
}

const schemaRecherche = z.object({ q: z.string().trim().min(1).max(80), lecture: z.enum(["hafs", "warsh"]) });

/** Recherche dans le Coran (référence, sourate, mots arabes). Charge tout le texte la première fois. */
export async function rechercherDansLeCoran(
  brut: unknown,
): Promise<{ resultats: ResultatRecherche[]; total: number }> {
  const p = schemaRecherche.safeParse(brut);
  if (!p.success) return { resultats: [], total: 0 };
  const sourates = listerSourates(p.data.lecture);
  const textes = await Promise.all(
    sourates.map((s) => versetsSourate(p.data.lecture, s.numero).catch(() => [])),
  );
  const parNumero = new Map(sourates.map((s, i) => [s.numero, textes[i]!]));
  return rechercherCoran(p.data.q, sourates, (s) => parNumero.get(s) ?? []);
}
