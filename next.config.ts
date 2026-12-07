import { readFileSync } from "node:fs";
import type { NextConfig } from "next";

// Version de l'appli (package.json) : affichée dans « Compte ».
const { version } = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };

/**
 * Export statique (dossier out/) : le même site sert le web et les applis Android / iOS (Capacitor).
 * Aucun serveur Node : le Coran est lu dans des fichiers JSON, le suivi est gardé sur l'appareil,
 * le compte (facultatif) parle directement à Supabase, protégé par RLS.
 */
const nextConfig: NextConfig = {
  output: "export",
  // Chaque page devient un dossier avec index.html : marche sur tout hébergeur statique et dans Capacitor.
  trailingSlash: true,
  images: { unoptimized: true },
  poweredByHeader: false,
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_VERSION: version,
    NEXT_PUBLIC_COMMIT: (process.env.GITHUB_SHA ?? "").slice(0, 7),
  },
};

export default nextConfig;
