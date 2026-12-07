"""La fonction Vercel sans compte : origines autorisées (CORS), taille et paramètres lus (sans modèle)."""

import io
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "api"))
os.environ["ORIGINES"] = "https://wird.example,capacitor://localhost,https://wird-*-moi.vercel.app"

import moteur_tajwid  # noqa: E402


def appeler(methode: str, chemin: str, corps: bytes = b"", entetes: dict | None = None):
    h = moteur_tajwid.handler.__new__(moteur_tajwid.handler)
    h.path = chemin
    h.command = methode
    h.request_version = "HTTP/1.1"
    h.headers = {"Content-Length": str(len(corps)), **(entetes or {})}
    h.rfile = io.BytesIO(corps)
    h.wfile = io.BytesIO()
    envoye = {"entetes": {}}
    h.send_response = lambda code, *_: envoye.setdefault("code", code)
    h.send_header = lambda k, v: envoye["entetes"].__setitem__(k, v)
    h.end_headers = lambda: None
    getattr(h, f"do_{methode}")()
    return envoye["code"], json.loads(h.wfile.getvalue() or b"{}"), envoye["entetes"]


def test_get_dit_que_le_moteur_est_pret():
    code, corps, _ = appeler("GET", "/api/moteur_tajwid")
    assert (code, corps) == (200, {"pret": True})


def test_preflight_cors_pour_une_origine_autorisee():
    code, _, entetes = appeler("OPTIONS", "/api/moteur_tajwid", entetes={"Origin": "capacitor://localhost"})
    assert code == 204
    assert entetes["Access-Control-Allow-Origin"] == "capacitor://localhost"
    assert "X-Tempo" in entetes["Access-Control-Allow-Headers"]


def test_origine_inconnue_refusee():
    code, corps, entetes = appeler(
        "POST", "/api/moteur_tajwid?sourate=1&verset=2", b"\0\0" * 16000, {"Origin": "https://ailleurs.example"}
    )
    assert code == 403 and corps["erreur"]
    assert "Access-Control-Allow-Origin" not in entetes


def test_post_trop_gros_est_refuse():
    code, _, _ = appeler(
        "POST", "/api/moteur_tajwid?sourate=1&verset=2", b"\0\0" * 16000 * 32, {"Origin": "https://wird.example"}
    )
    assert code == 413


def test_post_verset_inconnu():
    code, corps, _ = appeler("POST", "/api/moteur_tajwid?sourate=abc", b"\0\0" * 16000)
    assert code == 400 and corps["erreur"]


def test_origine_par_motif_pour_les_apercus():
    assert moteur_tajwid.origine_permise("https://wird-abc123-moi.vercel.app")
    assert not moteur_tajwid.origine_permise("https://wird-abc123-autre.vercel.app")
    assert not moteur_tajwid.origine_permise("https://wird-abc.vercel.app.evil.example")
