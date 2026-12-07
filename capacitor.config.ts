import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Applis Android et iOS : le même site (export statique dans out/), embarqué dans l'appli.
 * Tout marche hors ligne (texte du Coran, tajwid, suivi) ; le réseau ne sert qu'à l'écoute des récitations,
 * à la vérification du tajwid et à la sauvegarde du compte.
 * Projets natifs : `npx cap add android|ios` puis `node scripts/natif.mjs` (micro), voir README.
 */
const config: CapacitorConfig = {
  appId: "app.wird.coran",
  appName: "Wird",
  webDir: "out",
  backgroundColor: "#0E1613",
  android: {
    // Le site est servi depuis https://localhost (origine sûre : micro et WebAssembly autorisés).
    allowMixedContent: false,
  },
  ios: {
    contentInset: "never",
    limitsNavigationsToAppBoundDomains: false,
  },
};

export default config;
