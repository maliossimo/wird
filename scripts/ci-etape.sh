#!/usr/bin/env bash
# Lance une vérification de la CI ; en cas d'échec, résume l'erreur en annotation GitHub (titre + 40 dernières
# lignes utiles), lisible sans ouvrir les journaux complets :
#   gh api repos/<dépôt>/check-runs/<id>/annotations
# Usage : scripts/ci-etape.sh "<titre>" <commande…>
set -uo pipefail
titre="$1"
shift
journal=$(mktemp)
"$@" 2>&1 | tee "$journal"
code=${PIPESTATUS[0]}
if [ "$code" -ne 0 ]; then
  # Les lignes qui comptent (erreurs, fichiers fautifs), sans les couleurs ni le bruit de npm.
  resume=$(sed -E 's/\x1b\[[0-9;]*m//g' "$journal" | grep -vE '^(npm (warn|notice)|> |$)' | tail -n 40)
  resume=${resume//'%'/'%25'}
  resume=${resume//$'\r'/}
  resume=${resume//$'\n'/'%0A'}
  echo "::error title=${titre}::${resume}"
  {
    echo "### ❌ ${titre}"
    echo '```'
    sed -E 's/\x1b\[[0-9;]*m//g' "$journal" | tail -n 60
    echo '```'
  } >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
fi
rm -f "$journal"
exit "$code"
