/*
 * Service worker de Wird (site web) : l'appli reste utilisable sans réseau.
 * Dans les applis Android / iOS, tout est déjà dans l'appli : ce fichier n'y est pas enregistré.
 *
 * - Fichiers de l'appli (/_next/static) : nom unique par version → gardés tels quels.
 * - Données du Coran (/donnees), polices, icônes : gardées au premier usage, rafraîchies en arrière-plan.
 * - Pages : réseau d'abord, la dernière version reçue est gardée pour l'ouvrir sans réseau.
 * - Récitations téléchargées : servies depuis l'appareil (/coran-hors-ligne/…), par morceaux si besoin.
 * - Le modèle de suivi de la récitation (/tajwid) est rangé par son propre fil : rien à faire ici.
 */
const VERSION = "v1";
const STATIQUE = `wird-statique-${VERSION}`;
const DONNEES = `wird-donnees-${VERSION}`;
const PAGES = `wird-pages-${VERSION}`;
const AUDIO = "wird-audio-v1";
const MODELE = "wird-modele-v1";
const PAGE_HORS_LIGNE = "/hors-ligne.html";
const MAX_PAGES = 30;
const CACHES_CONNUS = [STATIQUE, DONNEES, PAGES, AUDIO, MODELE];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(PAGES).then((cache) => cache.addAll([PAGE_HORS_LIGNE, "/"]).catch(() => undefined)),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cles) =>
        Promise.all(cles.filter((c) => !CACHES_CONNUS.includes(c)).map((c) => caches.delete(c))),
      )
      .then(() => self.clients.claim()),
  );
});

async function limiter(cache, max) {
  const cles = await cache.keys();
  await Promise.all(cles.slice(0, Math.max(0, cles.length - max)).map((c) => cache.delete(c)));
}

/** Récitation téléchargée : servie depuis l'appareil, par morceaux si le lecteur le demande. */
async function fichierTelecharge(requete) {
  const garde = await caches.match(new URL(requete.url).pathname, { cacheName: AUDIO });
  if (!garde) return new Response("Pas téléchargé", { status: 404 });
  const plage = requete.headers.get("range");
  if (!plage || garde.type === "opaque") return garde;
  const octets = await garde.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(plage);
  const total = octets.byteLength;
  const debut = m && m[1] ? Number(m[1]) : 0;
  const fin = m && m[2] ? Math.min(Number(m[2]), total - 1) : total - 1;
  if (debut >= total || debut > fin) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${total}` } });
  }
  return new Response(octets.slice(debut, fin + 1), {
    status: 206,
    headers: {
      "Content-Type": garde.headers.get("Content-Type") || "audio/mpeg",
      "Content-Range": `bytes ${debut}-${fin}/${total}`,
      "Content-Length": String(fin - debut + 1),
      "Accept-Ranges": "bytes",
    },
  });
}

/** Gardé d'abord ; sinon le réseau (et on garde). Rafraîchi en arrière-plan si `rafraichir`. */
function depuisLeCache(event, nom, rafraichir) {
  const requete = event.request;
  event.respondWith(
    caches.open(nom).then(async (cache) => {
      const garde = await cache.match(requete);
      const reseau = fetch(requete).then((reponse) => {
        if (reponse.ok) cache.put(requete, reponse.clone());
        return reponse;
      });
      if (garde) {
        if (rafraichir) event.waitUntil(reseau.catch(() => undefined));
        return garde;
      }
      return reseau;
    }),
  );
}

self.addEventListener("fetch", (event) => {
  const requete = event.request;
  if (requete.method !== "GET") return;
  const url = new URL(requete.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/coran-hors-ligne/")) {
    event.respondWith(fichierTelecharge(requete));
    return;
  }
  if (url.pathname.startsWith("/tajwid/")) return;
  if (url.pathname.startsWith("/_next/static/")) return depuisLeCache(event, STATIQUE, false);
  if (
    url.pathname.startsWith("/donnees/") ||
    url.pathname.startsWith("/polices/") ||
    url.pathname.startsWith("/icones/")
  )
    return depuisLeCache(event, DONNEES, true);

  if (requete.mode !== "navigate") return;
  // Pages : réseau d'abord ; sans réseau, la dernière version gardée (ou la même page sans paramètres :
  // l'appli lit ses paramètres dans l'adresse, la page vide suffit).
  event.respondWith(
    fetch(requete)
      .then((reponse) => {
        if (reponse.ok) {
          const copie = reponse.clone();
          event.waitUntil(
            caches.open(PAGES).then(async (cache) => {
              await cache.put(new Request(url.origin + url.pathname), copie);
              await limiter(cache, MAX_PAGES);
            }),
          );
        }
        return reponse;
      })
      .catch(async () => {
        const cache = await caches.open(PAGES);
        return (
          (await cache.match(new Request(url.origin + url.pathname))) ||
          (await cache.match(PAGE_HORS_LIGNE)) ||
          Response.error()
        );
      }),
  );
});
