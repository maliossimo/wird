import { chargerSourateSuivante, rechercherDansLeCoran } from "@/services/coran";
import { motsARevoirAffiches } from "@/services/essais";

/**
 * Lectures du Coran (mots à revoir, sourate suivante, recherche). Dans suivi-coran, c'étaient des appels au
 * serveur ; dans Wird tout se fait sur l'appareil : même forme, pour garder les composants inchangés.
 * En cas d'échec, la valeur de repli.
 */
const LECTURES: Record<string, (p: Record<string, string>) => Promise<unknown>> = {
  "/api/coran/a-revoir": (p) =>
    motsARevoirAffiches({
      lecture: p.lecture,
      sourates: (p.sourates ?? "").split(",").filter(Boolean).map(Number).slice(0, 4),
    }),
  "/api/coran/suite": (p) => chargerSourateSuivante(p.lecture, p.sourate),
  "/api/coran/recherche": (p) => rechercherDansLeCoran({ q: p.q ?? "", lecture: p.lecture ?? "hafs" }),
};

export async function lireApi<T>(
  chemin: string,
  params: Record<string, string>,
  repli: T,
  signal?: AbortSignal,
): Promise<T> {
  try {
    const lire = LECTURES[chemin];
    if (!lire || signal?.aborted) return repli;
    const r = (await lire(params)) as T | null;
    return signal?.aborted ? repli : (r ?? repli);
  } catch {
    return repli;
  }
}
