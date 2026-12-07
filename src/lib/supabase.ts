import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { compteDisponible, env } from "./env";

let client: SupabaseClient | null = null;

/**
 * Client Supabase du navigateur (clé publique, protégée par RLS) ; null si le compte n'est pas configuré.
 * La session est gardée sur l'appareil et renouvelée toute seule.
 */
export function supabase(): SupabaseClient | null {
  if (!compteDisponible() || !env.supabaseCle) return null;
  client ??= createClient(env.supabaseUrl, env.supabaseCle, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: "wird-session",
    },
  });
  return client;
}
