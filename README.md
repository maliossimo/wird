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

| Commande              | Rôle                                                         |
| --------------------- | ------------------------------------------------------------ |
| `npm run check`       | Format, lint, types et tests unitaires                       |
| `npm run build`       | Site statique dans `out/` (web et applis)                    |
| `npm run db:test`     | Tests des règles d'accès sur le Supabase local               |
| `npm run mobile:sync` | Construit le site et le copie dans les projets Android / iOS |

## Mise en service (une seule fois)

Il ne faut que **deux jetons**, rangés dans _Settings → Secrets and variables → Actions_ (secrets du dépôt).
Tout le reste est créé et réglé par la CI (`scripts/plateformes.mjs`) : projets, région UE, adresses, clé publique.

1. **GitHub** — règles des branches `main` et `prod` (PR obligatoire, contrôle « Résultat », pas de suppression ni
   de push forcé ; fusion « squash » sur `main`, « merge commit » sur `prod`) ; _Actions → General_ :
   « Read and write permissions ».
2. **`VERCEL_TOKEN`** — https://vercel.com/account/tokens → « Create » (portée : ton compte). Les projets
   `wird` (site) et `wird-moteur` sont créés au premier déploiement.
3. **`SUPABASE_ACCESS_TOKEN`** — https://supabase.com/dashboard/account/tokens → « Generate new token ».
   Le projet `wird` est créé en **UE (Francfort)**, avec la connexion par code e-mail, puis les migrations.
   Pour la production, brancher un SMTP à soi (_Authentication → Emails → SMTP_) : l'envoi intégré de Supabase
   est limité à quelques e-mails par heure.
4. **Lancer la mise en service** : _Actions → Déploiement → Run workflow_. Ensuite, tout suit les fusions.
5. **Applis** — _Actions → Applis mobiles → Run workflow_ (et à chaque version publiée). Pour un AAB signé
   (Play Store), créer une clé d'envoi **sur ton ordinateur** et la ranger en secrets :
   ```bash
   keytool -genkeypair -v -keystore wird-envoi.jks -alias wird -keyalg RSA -keysize 4096 -validity 10000
   base64 -i wird-envoi.jks | pbcopy   # macOS ; Linux : base64 -w0 wird-envoi.jks
   ```
   Secrets : `ANDROID_KEYSTORE_BASE64` (le texte copié), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`wird`),
   `ANDROID_KEY_PASSWORD`. Garder `wird-envoi.jks` et ses mots de passe dans ton gestionnaire de mots de passe ;
   activer « Play App Signing » à la création de l'appli (une clé d'envoi perdue se remplace alors).
   iOS : archive non signée, à signer et envoyer depuis Xcode (compte Apple Developer).

Ne partage jamais ces clés dans un chat, un ticket ou un commit.

## CI/CD

| Quand                | Ce qui tourne                                                                        |
| -------------------- | ------------------------------------------------------------------------------------ |
| Push sur une branche | Entretien : mise en forme et verrou des dépendances corrigés par le robot            |
| PR                   | CI limitée à ce qui change (appli / base / moteur) ; contrôle requis « Résultat »    |
| PR `main` → `prod`   | Rien n'est retesté si l'arbre a déjà été vérifié ; garde-fous version et origine     |
| Fusion dans `main`   | Site de test publié (construit une fois par la CI)                                   |
| Fusion dans `prod`   | Site de production ; migrations et moteur seulement s'ils changent ; version publiée |
| Version publiée      | Applis Android (AAB/APK) et iOS (archive)                                            |

## Sources et licences

Texte : Complexe du Roi Fahd (KFGQPC). Tajwid : Tanzil.net + cpfair/quran-tajweed (CC BY 4.0). Versets proches :
Waqar144/Quran_Mutashabihat_Data (CC0). Moteur et modèle : HisnLabs Tajweed (Apache-2.0), faster-whisper (MIT),
voir `moteur/api/_tajwid/LISEZMOI.md`. Récitations : EveryAyah, mp3quran.net. Traduction : QuranEnc.com.
