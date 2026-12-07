# Historique des versions

Format : `MAJEUR.MINEUR.CORRECTIF`. Chaque mise en production ajoute sa section ici.

## [0.1.0] — 2026-12-07

Première version de Wird, à partir du Coran de suivi-coran (dépôt d'origine inchangé).

### Ajouté

- Lecture du Coran en Hafs et en Warsh, par sourate ou par page du mushaf, avec le tajwid en couleurs (Hafs),
  l'écoute des récitations (EveryAyah, mp3quran.net), la traduction et l'explication (QuranEnc.com).
- Versets proches (mutashabihat) : les versets qui se ressemblent, avec ce qui change mot à mot.
- « Réciter » : récitation de mémoire suivie mot à mot sur l'appareil et vérification du tajwid par le moteur.
- « Réciter librement » : l'appareil retrouve le passage récité dans tout le Coran, sans rien envoyer.
- Suivi quotidien sans compte : temps passé, versets récités, récitations, objectifs, série de jours, semaine,
  mots à revoir, historique ; copie du suivi dans un fichier (export / import).
- Compte facultatif (code par e-mail) : sauvegarde et synchronisation du suivi entre appareils, suppression du compte.
- Site statique unique pour le web et les applis Android / iOS (Capacitor), utilisable hors ligne.
- CI limitée à ce qui change, sans retest à la mise en production, entretien automatique des branches,
  déploiements construits une seule fois.
