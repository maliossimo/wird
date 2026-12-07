# Conventions du projet — Wird

Ce fichier fixe les règles de travail sur le dépôt (pour les développeurs comme pour Claude).
Le propriétaire du projet peut le modifier à tout moment.

## Produit

- Appli Coran tout public : lecture (Hafs, Warsh), tajwid en couleurs, versets proches (mutashabihat),
  « Réciter » (suivi mot à mot + vérification du tajwid) et « Réciter librement » (l'appareil retrouve le passage
  à la voix), suivi quotidien avec objectifs (minutes, versets récités, récitations) et série de jours.
- **Sans compte par défaut** : tout le suivi est gardé sur l'appareil. Compte **facultatif** (code par e-mail,
  sans mot de passe) pour sauvegarder le suivi et le retrouver sur d'autres appareils.
- Pas d'élèves, de Cheikh, de classes ni d'établissements : c'est ce qui distingue Wird de suivi-coran,
  dont il reprend le Coran (le dépôt suivi-coran n'est jamais modifié depuis ici).
- Un seul code pour le site web et les applis Android / iOS (Capacitor). Interface en français, mobile d'abord.

## Architecture (à respecter)

Site **statique** (`output: "export"`) : aucun serveur Node. Ce qui tournait sur le serveur dans suivi-coran
tourne sur l'appareil ; le seul service à nous est le moteur tajwid (Python), facultatif.

```
src/app/           Pages (export statique). Lisent les paramètres d'adresse sur l'appareil.
src/components/    Interface (React). Ne parle jamais aux dépôts ni à Supabase : passe par src/services.
src/services/      Cas d'utilisation (côté appareil) : valident (Zod), orchestrent dépôts et domaine.
src/repositories/  SEULE couche qui lit/écrit : fichiers du Coran (public/donnees), stockage de l'appareil,
                   Supabase (compte), QuranEnc, mp3quran.
src/domain/        Règles pures (aucun import de React, Next, Supabase ; ni fetch ni localStorage), testées (Vitest).
src/donnees/       Données figées embarquées dans le code (sourates, récitateurs, index).
src/lib/           Configuration (env), client Supabase, stockage sûr.
public/donnees/    Texte du Coran, tajwid, pages du mushaf, mutashabihat (JSON statiques).
moteur/            Moteur tajwid (fonction Python Vercel), projet séparé, sans compte (filtrage des origines).
supabase/          Migrations SQL versionnées et tests des règles d'accès (sauvegarde du suivi).
```

ESLint bloque les imports qui violent ces frontières.

### Données du suivi (sans conflit entre appareils)

- Essais (récitations) : ajout seulement, identifiant créé sur l'appareil → union.
- Temps : une ligne par appareil et par jour, qui ne fait que grandir → maximum par ligne, somme des appareils.
- Objectifs : la modification la plus récente gagne.
  Les mêmes règles sont appliquées par la base (déclencheurs) : un renvoi ou un envoi dans le désordre ne fait jamais
  reculer les données. La synchronisation est idempotente et peut être relancée à tout moment.

## Sécurité et vie privée

- Les droits sont appliqués par la base (RLS) : chacun ne voit que ses lignes. Toute nouvelle table :
  `enable row level security` + politiques + tests dans `supabase/tests/rls_test.sql`.
- Seule la clé publique Supabase (anon) est dans l'appli. Jamais de clé « service role » ni de secret dans le code.
- Toute donnée qui entre (saisie, stockage de l'appareil, compte, fichier importé) est validée avec Zod,
  puis par les contraintes SQL. Une ligne invalide est ignorée, jamais au point de bloquer l'appli.
- La voix n'est jamais enregistrée. « Réciter librement » et le suivi mot à mot tournent sur l'appareil ;
  seule la vérification du tajwid envoie les morceaux au moteur, analysés en mémoire puis oubliés.
- Le schéma ne change que par une nouvelle migration ; ne jamais modifier une migration déjà fusionnée.
- Suppression du compte possible depuis l'appli (exigé par les stores) : `supprimer_mon_compte()`.

## Façon de travailler

- Branches : `main` = version de test, `prod` = production. Une branche et une PR par demande, vers `main`
  (fusion « squash ») ; les fonctionnalités demandées ensemble vont dans la même PR, avec le changement de version.
  Pas de push direct sur `main` ni sur `prod`.
- Noms de branche : `feat/…`, `fix/…`, `chore/…`, `docs/…`, `refactor/…`, `perf/…`, `test/…` (« Garde-fou branches »).
- Mise en production : PR `main` → `prod`, fusionnée avec « Create a merge commit » (jamais « squash »).
  « Garde-fou prod » refuse toute autre source et toute mise en production sans nouvelle version.
- Versions (`MAJEUR.MINEUR.CORRECTIF`, voir CHANGELOG.md) : la PR du lot augmente la version
  (`npm run version:correctif | version:mineure | version:majeure`) et ajoute sa section `## [x.y.z] — date`.
  La fusion dans `prod` crée l'étiquette `vX.Y.Z` et la « Release » GitHub, qui lance la construction des applis.
- Messages de commit en français, à l'impératif : « Ajoute les objectifs quotidiens ».
- Auteur des commits : `maliossimo <55502349+maliossimo@users.noreply.github.com>` (jamais l'adresse personnelle).
- Aucune mention d'outil de génération (« Generated with Claude Code », « Co-Authored-By: Claude »…) dans les commits ni les PR.
- Code et noms en français pour le métier (`essai`, `objectif`, `sourate`), anglais toléré pour la technique.
- Le dépôt est public : aucun secret ni donnée réelle dans le code, l'historique ou les artifacts.

## CI/CD économe (temps de déploiement et jetons)

- **Une seule CI par PR, limitée à ce qui change** : appli (`src/`, `public/`…), base (`supabase/`), moteur
  (`moteur/`). Une PR de documentation ne lance rien. Le contrôle requis est **« Résultat »**.
- **Mise en production sans retester** : la PR `main` → `prod` ne relance rien si son arbre est exactement
  celui vérifié sur la PR vers `main` (statut « Arbre vérifié », `scripts/deja-verifie.sh`).
- **Déploiement sans reconstruction chez Vercel** : la CI construit une fois et publie le dossier `out/`
  (main → test, prod → production). Base et moteur ne sont déployés que s'ils changent.
- **Entretien automatique** : sur une branche de travail, le robot remet en forme (Prettier) et met à jour
  `package-lock.json`, puis relance la CI. Inutile de lancer Prettier ou `npm install` à la main pour une PR.
- **Lire un échec sans les journaux complets** : chaque vérification résume son erreur en annotation.
  ```bash
  gh api repos/maliossimo/wird/commits/<sha>/check-runs --jq '.check_runs[] | select(.conclusion=="failure") | {name, id}'
  gh api repos/maliossimo/wird/check-runs/<id>/annotations --jq '.[].message'
  ```
- Avant de proposer une PR, si l'environnement le permet : `npm run check` et, si la base change, `npm run db:test`.
  Sinon, la CI fait foi (elle tourne une fois, rapidement).
