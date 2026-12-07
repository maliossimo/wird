// Avant « next build » : prépare le suivi de la récitation sur l'appareil (Réciter, Réciter librement).
// - le moteur WebAssembly d'onnxruntime-web est copié dans public/tajwid/ort (toujours) ;
// - le modèle compressé (int8, 23 Mo) est téléchargé dans public/tajwid sous un nom qui porte son empreinte,
//   seulement si WIRD_MODELE=1 (CI, publication) : en développement, rien à télécharger, l'appli dit
//   simplement que le suivi sur l'appareil est indisponible.
// Révision et empreinte figées : moteur/api/_tajwid/modeles.json. Un fichier différent est refusé.
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const racine = join(dirname(fileURLToPath(import.meta.url)), "..");
const config = JSON.parse(readFileSync(join(racine, "moteur/api/_tajwid/modeles.json"), "utf8"));
const sortie = join(racine, "public/tajwid");

const ort = join(racine, "node_modules/onnxruntime-web/dist");
if (existsSync(ort)) {
  mkdirSync(join(sortie, "ort"), { recursive: true });
  for (const f of readdirSync(ort).filter((f) => /^ort-wasm.*\.(wasm|mjs)$/.test(f)))
    copyFileSync(join(ort, f), join(sortie, "ort", f));
  console.log("moteur WebAssembly copié");
}

if (process.env.WIRD_MODELE !== "1") {
  console.log("modèle tajwid : non téléchargé (WIRD_MODELE=1 pour l'embarquer)");
  process.exit(0);
}

const { fichier, sha256 } = config.variantes.int8;
const cible = join(sortie, `modele-${sha256.slice(0, 12)}.onnx`);
const empreinte = (d) => createHash("sha256").update(d).digest("hex");
// Cache de la CI (actions/cache) ou build précédent : rien à retélécharger.
if (existsSync(cible) && empreinte(readFileSync(cible)) === sha256) {
  console.log("modèle tajwid déjà présent");
  process.exit(0);
}
const url = `https://huggingface.co/${config.depot}/resolve/${config.revision}/${fichier}`;
let derniere;
for (let essai = 1; essai <= 3; essai++) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(120_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const donnees = Buffer.from(await r.arrayBuffer());
    if (empreinte(donnees) !== sha256) throw new Error("empreinte inattendue");
    mkdirSync(sortie, { recursive: true });
    writeFileSync(`${cible}.part`, donnees);
    renameSync(`${cible}.part`, cible);
    console.log(`modèle tajwid embarqué (${(donnees.length / 1e6).toFixed(0)} Mo)`);
    process.exit(0);
  } catch (e) {
    derniere = e;
    console.warn(`essai ${essai} : ${e instanceof Error ? e.message : e}`);
    await new Promise((r) => setTimeout(r, 3000 * essai));
  }
}
console.error(`modèle tajwid indisponible : ${derniere instanceof Error ? derniere.message : derniere}`);
process.exit(1);
