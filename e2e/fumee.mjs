// Test de fumée du site exporté (out/), dans un vrai navigateur (Chrome de la machine, écran de téléphone) :
// chaque écran s'ouvre sans erreur JavaScript, le Coran s'affiche, et le suivi est bien gardé sur l'appareil.
// Usage : node e2e/fumee.mjs [adresse du site servi]   (playwright-core installé à part, voir ci.yml)
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://127.0.0.1:4173";
const navigateur = await chromium.launch({ channel: "chrome" });
const page = await navigateur.newPage({ viewport: { width: 390, height: 844 }, locale: "fr-FR" });
const erreurs = [];
page.on("pageerror", (e) => erreurs.push(`${page.url()} : ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/Failed to load resource|mp3quran|quranenc/i.test(m.text()))
    erreurs.push(`${page.url()} (console) : ${m.text()}`);
});
// Pas de réseau extérieur : le test ne dépend que du site lui-même.
await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());

let echecs = 0;
async function verifier(nom, f) {
  try {
    await f();
    console.log(`ok — ${nom}`);
  } catch (e) {
    echecs++;
    console.log(`ÉCHEC — ${nom} : ${e instanceof Error ? e.message.split("\n")[0] : e}`);
  }
}
const ouvrir = (chemin) => page.goto(base + chemin, { waitUntil: "networkidle" });
// CAPTURES=1 : chaque écran est imprimé dans le journal (PNG en base64), pour le regarder sans artifact.
async function capturer(nom) {
  if (process.env.CAPTURES !== "1") return;
  await page.waitForTimeout(600);
  const png = await page.screenshot({ fullPage: false });
  console.log(`CAPTURE ${nom} ${png.toString("base64")}`);
}

await verifier("Aujourd'hui", async () => {
  await ouvrir("/");
  await page.getByText("du wird du jour").waitFor({ timeout: 10_000 });
  await capturer("accueil");
});

await verifier("Lire Al-Fatiha (7 versets)", async () => {
  await ouvrir("/lire/?sourate=1");
  await page.locator('[data-cle="1:7"]').first().waitFor({ timeout: 15_000 });
  await capturer("lire");
});

await verifier("Lire une page du mushaf (Hafs, 15 lignes)", async () => {
  await ouvrir("/lire/?vue=page&page=3");
  await page.locator('[data-cle^="2:"]').first().waitFor({ timeout: 15_000 });
  await capturer("page");
});

await verifier("Lire en Warsh", async () => {
  await ouvrir("/lire/?lecture=warsh&sourate=2");
  await page.locator('[data-cle="2:1"]').first().waitFor({ timeout: 15_000 });
});

await verifier("Réciter et Réciter librement", async () => {
  await ouvrir("/reciter/");
  await page.getByText("Réciter librement").first().waitFor();
  await capturer("reciter");
  await ouvrir("/reciter/libre/");
  await page.getByRole("button").first().waitFor();
});

await verifier("Objectifs gardés sur l'appareil", async () => {
  await ouvrir("/suivi/");
  const minutes = page.locator("#objectifs output").first();
  const avant = Number(await minutes.textContent());
  await page.getByRole("button", { name: "Plus (Minutes par jour)" }).click();
  await page.reload({ waitUntil: "networkidle" });
  const apres = Number(await page.locator("#objectifs output").first().textContent());
  if (apres !== avant + 5) throw new Error(`objectif ${avant} → ${apres}, attendu ${avant + 5}`);
  await capturer("suivi");
});

await verifier("Compte (sans compte configuré : copie du suivi)", async () => {
  await ouvrir("/compte/");
  await page.getByRole("button", { name: /Exporter/ }).waitFor();
  await capturer("compte");
});

await verifier("Confidentialité", async () => {
  await ouvrir("/confidentialite/");
  await page.getByText("sans compte").first().waitFor();
});

await navigateur.close();
for (const e of erreurs) console.log(`ERREUR JS — ${e}`);
if (echecs || erreurs.length) {
  console.log(`${echecs} échec(s), ${erreurs.length} erreur(s) JavaScript`);
  process.exit(1);
}
console.log("Tous les écrans s'ouvrent sans erreur.");
