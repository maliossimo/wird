#!/usr/bin/env bash
# PR main → prod : « oui » si l'arbre à mettre en production est EXACTEMENT celui déjà vérifié sur la PR
# qui a produit la tête de main (statut « Arbre vérifié » posé par la CI, description = empreinte de l'arbre).
# Même arbre = mêmes fichiers : relancer les mêmes tests n'apprendrait rien. Sinon « non », tout tourne.
# Usage : R=propriétaire/dépôt GH_TOKEN=… scripts/deja-verifie.sh <sha de la tête de main> <arbre à vérifier>
set -uo pipefail
tete="$1"
arbre="$2"
non() {
  echo "Vérifications complètes : $1" >&2
  echo non
  exit 0
}
tete_pr=$(gh api "repos/$R/commits/$tete/pulls" \
  --jq "[.[] | select(.merged_at != null and .base.ref == \"main\" and .merge_commit_sha == \"$tete\")][0].head.sha // empty") ||
  non "lecture des PR impossible"
[ -n "$tete_pr" ] || non "la tête de main ne vient pas directement d'une PR fusionnée"
verifie=$(gh api "repos/$R/commits/$tete_pr/statuses?per_page=100" \
  --jq '[.[] | select(.context == "Arbre vérifié" and .state == "success")][0].description // empty') ||
  non "lecture des statuts impossible"
[ "$verifie" = "$arbre" ] || non "arbre différent de celui vérifié (${verifie:-aucun})"
echo "Arbre $arbre déjà vérifié sur la PR fusionnée en $tete." >&2
echo oui
