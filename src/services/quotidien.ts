import { z } from "zod";
import {
  ajouterTemps,
  bilanJour,
  bornerObjectifs,
  calculerSerie,
  fusionnerEssais,
  fusionnerObjectifs,
  fusionnerTemps,
  jourLocal,
  joursActifs,
  semaine,
  type BilanJour,
  type EssaiQuotidien,
  type Objectifs,
  type Serie,
} from "@/domain/quotidien";
import { nouvelId } from "@/lib/stockage";
import * as local from "@/repositories/suiviLocal";

/** Le suivi quotidien : objectifs, temps passé, récitations, série. Tout est d'abord gardé sur l'appareil. */

export interface EtatDuJour {
  aujourdhui: BilanJour;
  semaine: BilanJour[];
  serie: Serie;
  objectifs: Objectifs;
  /** Nombre total de récitations gardées. */
  recitations: number;
}

export function etatDuJour(maintenant = new Date()): EtatDuJour {
  const essais = local.lireEssais();
  const temps = local.lireTemps();
  const objectifs = local.lireObjectifs();
  const jour = jourLocal(maintenant);
  const faits = joursActifs(essais, temps).filter((j) => bilanJour(j, essais, temps, objectifs).fait);
  return {
    aujourdhui: bilanJour(jour, essais, temps, objectifs),
    semaine: semaine(jour, essais, temps, objectifs),
    serie: calculerSerie(faits, jour),
    objectifs,
    recitations: essais.length,
  };
}

/** Bilans des `n` derniers jours actifs (historique), le plus récent d'abord. */
export function historique(n = 60): BilanJour[] {
  const essais = local.lireEssais();
  const temps = local.lireTemps();
  const objectifs = local.lireObjectifs();
  return joursActifs(essais, temps)
    .reverse()
    .slice(0, n)
    .map((j) => bilanJour(j, essais, temps, objectifs));
}

export const lireObjectifs = (): Objectifs => local.lireObjectifs();

export function changerObjectifs(
  o: Partial<Pick<Objectifs, "minutes" | "versets" | "recitations">>,
): Objectifs {
  const nouveaux = bornerObjectifs({ ...local.lireObjectifs(), ...o }, new Date().toISOString());
  local.ecrireObjectifs(nouveaux);
  const a = local.lireAEnvoyer();
  local.ecrireAEnvoyer({ ...a, objectifs: true });
  return nouveaux;
}

/** Ajoute du temps passé sur le Coran (lecture, écoute, récitation) à la journée en cours. */
export function noterTemps(secondes: number, maintenant = new Date()): void {
  if (!(secondes > 0) || secondes > 3600) return;
  const appareil = local.appareil();
  const jour = jourLocal(maintenant);
  local.ecrireTemps(ajouterTemps(local.lireTemps(), appareil, jour, secondes));
  const a = local.lireAEnvoyer();
  local.ecrireAEnvoyer({ ...a, temps: [...a.temps, `${appareil}:${jour}`] });
}

const schemaNouvelEssai = z
  .object({
    lecture: z.enum(["hafs", "warsh"]),
    sourate: z.number().int().min(1).max(114),
    du: z.number().int().min(1).max(286),
    au: z.number().int().min(1).max(286),
    score: z.number().int().min(0).max(100),
    fautes: z
      .array(
        z.object({
          verset: z.number().int().min(1).max(286),
          mot: z.string().min(1).max(60),
          regle: z.string().max(60),
        }),
      )
      .max(40),
  })
  .refine((e) => e.au >= e.du);

/** Garde un essai (récitation, ou mot marqué difficile) ; ignoré s'il est invalide. */
export function enregistrerEssai(brut: unknown, maintenant = new Date()): EssaiQuotidien | null {
  const e = schemaNouvelEssai.safeParse(brut);
  if (!e.success) return null;
  const essai: EssaiQuotidien = {
    ...e.data,
    id: nouvelId(),
    jour: jourLocal(maintenant),
    quand: maintenant.toISOString(),
  };
  local.ecrireEssais([...local.lireEssais(), essai]);
  const a = local.lireAEnvoyer();
  local.ecrireAEnvoyer({ ...a, essais: [...a.essais, essai.id] });
  return essai;
}

/** Fichier de sauvegarde du suivi (sans compte), à garder où l'on veut. */
export function exporterSuivi(): string {
  return JSON.stringify(local.exporter());
}

/** Reprend un fichier exporté : fusionné avec ce qui est déjà sur l'appareil (rien n'est perdu). */
export function importerSuivi(texte: string): { essais: number } | null {
  let brut: unknown;
  try {
    brut = JSON.parse(texte);
  } catch {
    return null;
  }
  const lu = local.lireExport(brut);
  if (!lu) return null;
  const avant = local.lireEssais();
  const essais = fusionnerEssais(avant, lu.essais);
  local.ecrireEssais(essais);
  local.ecrireTemps(fusionnerTemps(local.lireTemps(), lu.temps));
  if (lu.objectifs) local.ecrireObjectifs(fusionnerObjectifs(local.lireObjectifs(), lu.objectifs));
  const a = local.lireAEnvoyer();
  local.ecrireAEnvoyer({
    essais: [...a.essais, ...lu.essais.map((e) => e.id)],
    temps: [...a.temps, ...lu.temps.map((t) => t.id)],
    objectifs: a.objectifs || lu.objectifs !== null,
  });
  return { essais: essais.length - avant.length };
}

/** Clés du stockage dont dépend le suivi (pour se mettre à jour quand elles changent). */
export const CLES_SUIVI: readonly string[] = [local.CLES.essais, local.CLES.temps, local.CLES.objectifs];
