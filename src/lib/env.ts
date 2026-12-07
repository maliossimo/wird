/**
 * Configuration publique, fixée à la construction (export statique) : tout est facultatif.
 * Sans Supabase, pas de compte (le suivi reste sur l'appareil) ; sans moteur, « Réciter » suit la voix
 * sur l'appareil sans juger le tajwid.
 */
const nettoyer = (v: string | undefined) => (v ?? "").trim().replace(/\/+$/, "");

export const env = {
  supabaseUrl: nettoyer(process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabaseCle: (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim(),
  moteurUrl: nettoyer(process.env.NEXT_PUBLIC_MOTEUR_URL),
  version: process.env.NEXT_PUBLIC_VERSION ?? "0.0.0",
  commit: process.env.NEXT_PUBLIC_COMMIT ?? "",
} as const;

/** Le compte (sauvegarde du suivi) est proposé seulement si Supabase est configuré. */
export const compteDisponible = (): boolean =>
  env.supabaseUrl.startsWith("https://") || env.supabaseUrl.startsWith("http://");

/** Le moteur tajwid (jugement des récitations) est-il configuré ? */
export const moteurDisponible = (): boolean => env.moteurUrl.length > 0;

/** Adresse du moteur tajwid, avec ses paramètres. */
export function adresseMoteur(q?: URLSearchParams | string): string {
  const s = q ? `?${q.toString()}` : "";
  return `${env.moteurUrl}/api/moteur_tajwid${s}`;
}
