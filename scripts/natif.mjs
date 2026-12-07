// Après `npx cap add android|ios` (et sans risque à chaque build) : déclare l'usage du micro dans les
// projets natifs, sans quoi « Réciter » ne peut pas écouter. Idempotent : ne change rien si c'est déjà fait.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const MOTIF_MICRO =
  "Wird écoute ta récitation pour te suivre mot à mot et vérifier le tajwid. Rien n’est enregistré.";

const manifeste = "android/app/src/main/AndroidManifest.xml";
if (existsSync(manifeste)) {
  let xml = readFileSync(manifeste, "utf8");
  for (const p of ["android.permission.RECORD_AUDIO", "android.permission.MODIFY_AUDIO_SETTINGS"]) {
    if (!xml.includes(p))
      xml = xml.replace("</manifest>", `    <uses-permission android:name="${p}" />\n</manifest>`);
  }
  writeFileSync(manifeste, xml);
  console.log("Android : micro déclaré");
}

// Version de l'appli : celle de package.json, passée par la CI (-PversionName, -PversionCode).
const gradle = "android/app/build.gradle";
if (existsSync(gradle)) {
  const g = readFileSync(gradle, "utf8")
    .replace(/versionCode \d+/, 'versionCode((project.findProperty("versionCode") ?: "1") as Integer)')
    .replace(
      /versionName "[^"]*"/,
      'versionName((project.findProperty("versionName") ?: "0.0.0") as String)',
    );
  writeFileSync(gradle, g);
  console.log("Android : version lue de package.json");
}

const plist = "ios/App/App/Info.plist";
if (existsSync(plist)) {
  let xml = readFileSync(plist, "utf8");
  if (!xml.includes("NSMicrophoneUsageDescription")) {
    xml = xml.replace(
      /<dict>/,
      `<dict>\n\t<key>NSMicrophoneUsageDescription</key>\n\t<string>${MOTIF_MICRO}</string>`,
    );
  }
  writeFileSync(plist, xml);
  console.log("iOS : micro déclaré");
}
