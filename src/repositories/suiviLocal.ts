import { z } from "zod";
import {
  bornerObjectifs,
  estJour,
  OBJECTIFS_DEFAUT,
  type EssaiQuotidien,
  type Objectifs,
  type TempsJour,
} from "@/domain/quotidien";
import { ecrireJson, lireJson, nouvelId, signalerChangement } from "@/lib/stockage";

/**
 * Le suivi gardé sur l'appareil (sans compte, c'est la seule copie). Chaque lecture est validée :
 * des données abîmées (autre version, stockage modifié à la main) sont ignorées ligne par ligne,
 * jamais au point de bloquer l'appli.
 */
export const CLES = {
  appareil: "wird:appareil",
  essais: "wird:essais",
  temps: "wird:temps",
  objectifs: "wird:objectifs",
  corrections: "wird:corrections",
  aEnvoyer: "wird:a-envoyer",
} as const;

/** Au-delà, les plus anciens essais sont oubliés sur l'appareil (ils restent dans le compte). */
const ESSAIS_MAX = 5000;
const TEMPS_MAX = 2000;

const jour = z.string().refine(estJour);
const schemaEssai = z.object({
  id: z.string().min(1).max(64),
  jour,
  quand: z.string().min(10).max(40),
  lecture: z.enum(["hafs", "warsh"]),
  sourate: z.number().int().min(1).max(114),
  du: z.number().int().min(1).max(286),
  au: z.number().int().min(1).max(286),
  score: z.number().int().min(0).max(100),
  fautes: z
    .array(
      z.object({
        verset: z.number().int().min(1).max(286),
        mot: z.string().max(60),
        regle: z.string().max(60),
      }),
    )
    .max(40),
});
const schemaTemps = z.object({
  id: z.string().min(1).max(120),
  appareil: z.string().min(1).max(64),
  jour,
  secondes: z
    .number()
    .int()
    .min(0)
    .max(86_400 * 2),
});
const schemaObjectifs = z.object({
  minutes: z.number(),
  versets: z.number(),
  recitations: z.number(),
  majLe: z.string(),
});
const schemaCorrection = z.object({
  lecture: z.enum(["hafs", "warsh"]),
  sourate: z.number().int(),
  verset: z.number().int(),
  mot: z.string().max(60),
  regle: z.string().max(60),
});
export type CorrectionLocale = z.infer<typeof schemaCorrection>;

/** Garde les lignes valides d'une liste, ignore les autres. */
function lignes<T>(schema: z.ZodType<T>, brut: unknown): T[] {
  if (!Array.isArray(brut)) return [];
  const ok: T[] = [];
  for (const l of brut) {
    const r = schema.safeParse(l);
    if (r.success) ok.push(r.data);
  }
  return ok;
}

/** Identifiant de cet appareil (pour compter le temps par appareil sans conflit entre eux). */
export function appareil(): string {
  const id = lireJson(CLES.appareil);
  if (typeof id === "string" && id.length >= 8) return id;
  const nouveau = nouvelId();
  ecrireJson(CLES.appareil, nouveau);
  return nouveau;
}

export const lireEssais = (): EssaiQuotidien[] => lignes(schemaEssai, lireJson(CLES.essais));
export const lireTemps = (): TempsJour[] => lignes(schemaTemps, lireJson(CLES.temps));
export const lireCorrections = (): CorrectionLocale[] => lignes(schemaCorrection, lireJson(CLES.corrections));

export function lireObjectifs(): Objectifs {
  const r = schemaObjectifs.safeParse(lireJson(CLES.objectifs));
  return r.success ? bornerObjectifs(r.data, r.data.majLe) : OBJECTIFS_DEFAUT;
}

export function ecrireEssais(essais: readonly EssaiQuotidien[]): void {
  ecrireJson(CLES.essais, essais.slice(-ESSAIS_MAX));
  signalerChangement(CLES.essais);
}

export function ecrireTemps(temps: readonly TempsJour[]): void {
  ecrireJson(CLES.temps, [...temps].sort((a, b) => (a.jour < b.jour ? -1 : 1)).slice(-TEMPS_MAX));
  signalerChangement(CLES.temps);
}

export function ecrireObjectifs(o: Objectifs): void {
  ecrireJson(CLES.objectifs, o);
  signalerChangement(CLES.objectifs);
}

export function ecrireCorrections(c: readonly CorrectionLocale[]): void {
  ecrireJson(CLES.corrections, c.slice(-500));
}

// ——— Ce qui reste à envoyer au compte ———

const schemaAEnvoyer = z.object({
  essais: z.array(z.string()),
  temps: z.array(z.string()),
  objectifs: z.boolean(),
});
export type AEnvoyer = z.infer<typeof schemaAEnvoyer>;

export function lireAEnvoyer(): AEnvoyer {
  const r = schemaAEnvoyer.safeParse(lireJson(CLES.aEnvoyer));
  return r.success ? r.data : { essais: [], temps: [], objectifs: false };
}

export function ecrireAEnvoyer(a: AEnvoyer): void {
  ecrireJson(CLES.aEnvoyer, {
    essais: [...new Set(a.essais)],
    temps: [...new Set(a.temps)],
    objectifs: a.objectifs,
  });
}

/** Tout ce qui est sur l'appareil, pour l'exporter (sauvegarde sans compte). */
export function exporter(): Record<string, unknown> {
  return {
    format: "wird-suivi",
    version: 1,
    exporteLe: new Date().toISOString(),
    essais: lireEssais(),
    temps: lireTemps(),
    objectifs: lireObjectifs(),
  };
}

const schemaImport = z.object({
  format: z.literal("wird-suivi"),
  version: z.literal(1),
  essais: z.array(z.unknown()),
  temps: z.array(z.unknown()),
  objectifs: z.unknown(),
});

/** Lit un fichier exporté (lignes invalides ignorées) ; null si ce n'est pas un export de Wird. */
export function lireExport(
  brut: unknown,
): { essais: EssaiQuotidien[]; temps: TempsJour[]; objectifs: Objectifs | null } | null {
  const r = schemaImport.safeParse(brut);
  if (!r.success) return null;
  const o = schemaObjectifs.safeParse(r.data.objectifs);
  return {
    essais: lignes(schemaEssai, r.data.essais),
    temps: lignes(schemaTemps, r.data.temps),
    objectifs: o.success ? bornerObjectifs(o.data, o.data.majLe) : null,
  };
}
