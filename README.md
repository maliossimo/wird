# Wird

Appli Coran tout public, sur le web, Android et iOS : **lire** (Hafs, Warsh) avec le **tajwid en couleurs**,
retrouver les **versets proches**, **réciter** de mémoire en étant suivi mot à mot, **réciter librement**
(l'appli retrouve le passage à la voix), et tenir son **wird quotidien** avec des objectifs.

- Sans compte : tout marche, le suivi reste sur l'appareil. Compte facultatif (code par e-mail) pour le sauvegarder.
- **Stack** : Next.js (export statique) · Capacitor (Android, iOS) · Supabase (compte, facultatif) · moteur tajwid Python (Vercel)
- **Conventions et architecture** : voir [`CLAUDE.md`](./CLAUDE.md). Le Coran vient du dépôt `suivi-coran` (non modifié).

## Démarrer en local

Prérequis : Node 22. Docker seulement pour tester le compte (Supabase local).

```bash
npm install
npm run dev               # http://localhost:3000 — tout marche sans configuration
```

Facultatif (`cp .env.example .env.local`) : `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`
(compte ; `npm run db:start` les affiche en local) et `NEXT_PUBLIC_MOTEUR_URL` (vérification du tajwid).
Le suivi de la récitation sur l'appareil a besoin du modèle : `WIRD_MODELE=1 npm run build` le télécharge (23 Mo).

| Commande           | Rôle                                                         |
| ------------------ | ------------------------------------------------------------ |
| `npm run check`    | Format, lint, types et tests unitaires                       |
| `npm run build`    | Site statique dans `out/` (web et applis)                    |
| `npm run db:test`  | Tests des règles d'accès sur le Supabase local               |
| `npm run mobile:sync` | Construit le site et le copie dans les projets Android / iOS |

## Mise en service (une seule fois)

Tout est facultatif et s'ajoute pas à pas : sans secret, la CI construit et vérifie, mais ne publie rien.

1. **GitHub** — _Settings → Rules_ : sur `main` et `prod`, exiger une PR et le contrôle **« Résultat »**.
   _Settings → Actions → General_ : « Read and write permissions » (robot d'entretien et étiquettes de version).
   Créer deux environnements : `test` et `production`.
2. **Site (Vercel)** — créer un projet vide « wird » (aucun dépôt relié : c'est la CI qui publie), et un jeton.
   Secrets du dépôt : `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID_SITE`. Variable de `test` (facultative) :
   `DOMAINE_TEST` (ex. `test.wird.app`).
3. **Compte (Supabase)** — créer un projet **séparé de suivi-coran**, région UE (Frankfurt).
   - _Authentication → Providers → Email_ : inscription activée, « Confirm email » désactivé ; modèle « Magic Link »
     = `supabase/templates/code.html` (le code `{{ .Token }}` à 6 chiffres).
   - Variables des environnements GitHub : `SUPABASE_URL`, `SUPABASE_ANON_KEY` (clé publique).
   - Secrets de `production` : `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF`
     (les migrations s'appliquent à chaque mise en production qui en apporte).
4. **Moteur tajwid (Vercel)** — second projet « wird-moteur » ; secret `VERCEL_PROJECT_ID_MOTEUR`. Dans Vercel,
   variable `ORIGINES` = `https://<domaine du site>,https://localhost,capacitor://localhost` et une règle de
   pare-feu (limite de requêtes par IP). Variable GitHub `MOTEUR_URL` = l'adresse du projet.
   Premier déploiement : _Actions → Déploiement → Run workflow_ sur `prod`.
5. **Applis** — _Actions → Applis mobiles → Run workflow_ (et automatiquement à chaque version publiée).
   Android signé : secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
   `ANDROID_KEY_PASSWORD`. iOS : archive non signée, à signer et envoyer depuis Xcode (compte Apple Developer).

Ne partage jamais ces clés dans un chat, un ticket ou un commit.

## CI/CD

| Quand                  | Ce qui tourne                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------- |
| Push sur une branche   | Entretien : mise en forme et verrou des dépendances corrigés par le robot             |
| PR                     | CI limitée à ce qui change (appli / base / moteur) ; contrôle requis « Résultat »     |
| PR `main` → `prod`     | Rien n'est retesté si l'arbre a déjà été vérifié ; garde-fous version et origine      |
| Fusion dans `main`     | Site de test publié (construit une fois par la CI)                                    |
| Fusion dans `prod`     | Site de production ; migrations et moteur seulement s'ils changent ; version publiée  |
| Version publiée        | Applis Android (AAB/APK) et iOS (archive)                                             |

## Sources et licences

Texte : Complexe du Roi Fahd (KFGQPC). Tajwid : Tanzil.net + cpfair/quran-tajweed (CC BY 4.0). Versets proches :
Waqar144/Quran_Mutashabihat_Data (CC0). Moteur et modèle : HisnLabs Tajweed (Apache-2.0), faster-whisper (MIT),
voir `moteur/api/_tajwid/LISEZMOI.md`. Récitations : EveryAyah, mp3quran.net. Traduction : QuranEnc.com.
