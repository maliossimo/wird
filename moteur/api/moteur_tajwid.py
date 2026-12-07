"""Fonction Vercel : POST /api/moteur_tajwid — analyse tajwid d'une récitation (voir _tajwid/moteur.py).

Wird s'utilise sans compte : pas de jeton. L'accès est limité par l'origine (CORS, variable ORIGINES),
la taille des morceaux (30 s) et, côté Vercel, par une règle de pare-feu (limite de requêtes par adresse IP).

Requête : corps = audio PCM 16 kHz mono 16 bits
(un morceau de 30 s au plus). Paramètres : sourate, riwaya, et
  - soit verset (un verset entier),
  - soit du, au, depuis (un morceau d'une récitation de plusieurs versets, situé à partir du mot « depuis »),
plus texte (répété, un par verset) pour Warsh. En-tête facultatif X-Tempo : JSON, le rythme rendu par le morceau
précédent. Réponse : JSON {entendu, mots[], couverts, tempo} ou {erreur}.
Avec suivi=1 : suivi en direct, corps = dernières secondes en μ-law 8 bits ; réponse {couverts} seulement.
Avec reference=1 (sans corps) : l'écriture phonétique attendue du passage, pour le suivi sur le téléphone ;
réponse {phonemes, spans, passage}.
GET : préchauffe le moteur (modèle chargé) et dit s'il est prêt.
"""

import fnmatch
import json
import os
import sys
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlparse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from _tajwid.moteur import (  # noqa: E402
    DUREE_MAX,
    FREQ,
    REGLAGES,
    ErreurSaisie,
    analyser,
    analyser_passage,
    reference,
    session,
    suivre,
)

TAILLE_MAX = int((DUREE_MAX + 0.5) * FREQ * 2)

# Origines autorisées : le site, et les applis Capacitor (Android : https://localhost, iOS : capacitor://localhost).
ORIGINES = {
    o.strip().rstrip("/")
    for o in os.environ.get("ORIGINES", "https://localhost,capacitor://localhost,http://localhost:3000").split(",")
    if o.strip()
}


def origine_permise(origine: str) -> bool:
    """Origine exacte, ou motif (« https://wird-*-compte.vercel.app » : les aperçus du site)."""
    o = origine.rstrip("/")
    return any(o == m or ("*" in m and fnmatch.fnmatchcase(o, m)) for m in ORIGINES)


class handler(BaseHTTPRequestHandler):  # noqa: N801 (nom imposé par Vercel)
    def _cors(self) -> None:
        origine = self.headers.get("Origin", "")
        if origine and origine_permise(origine):
            self.send_header("Access-Control-Allow-Origin", origine)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Tempo")
            self.send_header("Access-Control-Max-Age", "86400")

    def do_OPTIONS(self) -> None:  # noqa: N802
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _repondre(self, statut: int, corps: dict) -> None:
        donnees = json.dumps(corps, ensure_ascii=False).encode()
        self.send_response(statut)
        self._cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(donnees)))
        self.end_headers()
        self.wfile.write(donnees)

    def do_GET(self) -> None:  # noqa: N802
        # Ouverture du mode Réciter : on charge le modèle pendant que l'élève se prépare.
        if "prechauffer" in parse_qs(urlparse(self.path).query):
            try:
                session()
                if REGLAGES.consensus:
                    session("fp32" if REGLAGES.modele == "int8" else "int8")  # double écoute : l'autre version
                from quran_transcript import Aya  # noqa: F401  (charge le texte du Coran)
            except Exception:  # noqa: BLE001
                self._repondre(503, {"pret": False})
                return
        self._repondre(200, {"pret": True})

    def do_POST(self) -> None:  # noqa: N802
        origine = self.headers.get("Origin", "")
        if origine and not origine_permise(origine):
            self._repondre(403, {"erreur": "Origine non autorisée."})
            return
        q = parse_qs(urlparse(self.path).query)
        if "reference" in q:
            try:
                du, au = int(q.get("du", ["0"])[0]), int(q.get("au", ["0"])[0])
                sourate = int(q.get("sourate", ["0"])[0])
                self._repondre(200, reference(sourate, du, au, q.get("riwaya", ["hafs"])[0], q.get("texte") or None))
            except (ValueError, ErreurSaisie) as e:
                self._repondre(400, {"erreur": str(e) if isinstance(e, ErreurSaisie) else "Verset inconnu."})
            except Exception:  # noqa: BLE001
                self._repondre(500, {"erreur": "Passage indisponible."})
            return
        taille = int(self.headers.get("Content-Length") or 0)
        if taille <= 0 or taille > TAILLE_MAX:
            self._repondre(413, {"erreur": "30 secondes au plus : récite un verset à la fois."})
            return
        entier = lambda nom: int(q.get(nom, ["0"])[0])  # noqa: E731
        try:
            sourate, verset, du, au, depuis = (entier(n) for n in ("sourate", "verset", "du", "au", "depuis"))
            tempo = json.loads(self.headers.get("X-Tempo") or "[]")
        except (ValueError, json.JSONDecodeError):
            self._repondre(400, {"erreur": "Verset inconnu."})
            return
        riwaya = q.get("riwaya", ["hafs"])[0]
        textes = q.get("texte") or None
        pcm = self.rfile.read(taille)
        try:
            if "suivi" in q:
                self._repondre(200, suivre(pcm, sourate, du, au, riwaya, textes, depuis, avec_passage="liste" in q))
                return
            if verset:
                resultat = analyser(pcm, sourate, verset, riwaya, textes[0] if textes else None)
            else:
                resultat = analyser_passage(
                    pcm,
                    sourate,
                    du,
                    au,
                    riwaya,
                    textes,
                    depuis,
                    tempo if isinstance(tempo, list) else None,
                    avec_passage="liste" in q,
                )
            self._repondre(200, resultat)
        except ErreurSaisie as e:
            self._repondre(400, {"erreur": str(e)})
        except Exception:  # noqa: BLE001
            self._repondre(500, {"erreur": "L’analyse a échoué. Réessaie dans un instant."})
