"""Télécharge les modèles tajwid (révision et empreintes figées dans api/_tajwid/modeles.json).

Usage : python telecharger_modele.py [dossier] [variante…]
- sans argument : les deux variantes dans api/_tajwid/modeles (embarquées dans la fonction Vercel) ;
- le site copie l'int8 dans public/tajwid pour le suivi sur le téléphone (scripts/modele-tajwid.mjs).
Un fichier dont l'empreinte diffère est refusé (sortie 1). Bibliothèque standard seulement.
"""

import hashlib
import json
import os
import sys
import urllib.request

ICI = os.path.dirname(os.path.abspath(__file__))
CONFIG = json.load(open(os.path.join(ICI, "api", "_tajwid", "modeles.json"), encoding="utf-8"))


def telecharger(dossier: str, variante: str) -> str:
    info = CONFIG["variantes"][variante]
    cible = os.path.join(dossier, f"{variante}.onnx")
    if os.path.exists(cible) and hashlib.sha256(open(cible, "rb").read()).hexdigest() == info["sha256"]:
        return cible
    url = f"https://huggingface.co/{CONFIG['depot']}/resolve/{CONFIG['revision']}/{info['fichier']}"
    with urllib.request.urlopen(url, timeout=180) as r:  # noqa: S310 (adresse fixe)
        donnees = r.read()
    if hashlib.sha256(donnees).hexdigest() != info["sha256"]:
        sys.exit(f"empreinte inattendue pour {variante}")
    os.makedirs(dossier, exist_ok=True)
    with open(cible + ".part", "wb") as f:
        f.write(donnees)
    os.replace(cible + ".part", cible)
    return cible


if __name__ == "__main__":
    dossier = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ICI, "api", "_tajwid", "modeles")
    for v in sys.argv[2:] or list(CONFIG["variantes"]):
        print("modèle", v, "→", telecharger(dossier, v))
