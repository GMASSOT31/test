# QUIZy — guide du projet pour les développeurs (Claude Code, Codex)

Application de révision scolaire (élèves + espace parents). Ce fichier est **la** référence pratique : dépôt, hébergement,
données, parcours, commandes, déploiement. `AGENTS.md` y renvoie. Détails métier : `docs/LOGIQUE-APP.md` (invariants §10).
Historique et procédures : `docs/REPRISE.md`, `docs/MIGRATION-CLOUDFLARE.md`, `docs/PARCOURS-V3.md`.

Passation vérifiée le 26 novembre 2026 (main `d0cb05e`, production `38a3b32f`). Voir [docs/REPRISE.md](docs/REPRISE.md) pour les dernières PR, les décisions à conserver et le prompt de reprise.

## 1. Consignes de l'utilisateur (toujours valables)
- Répondre en **français**. Être autonome : branche, code, tests, commit, push, déploiement, vérification en ligne, PR, fusion.
- Une question à l'utilisateur = un choix entre au moins 2 options (il travaille depuis son téléphone).
- **Jamais** de jeton, mot de passe ou secret demandé, écrit ou recopié dans le chat, le code, les commits ou la doc.
- **Ne supprimer ni modifier aucune donnée réelle sans accord explicite** (comptes, leçons, progressions en production).
- On ne travaille **que sur QUIZy Cloudflare** (`cloudflare/`). `apps-script/` = ancienne version **figée** : ne pas la
  modifier, ne pas la publier, ne jamais la désactiver ni la rediriger (elle reste en ligne).
- `cartes/` : anciennes pages statiques (servies par GitHub Pages), ne pas toucher.

## 2. Où est quoi (configuration réelle)
| Élément | Valeur |
|---|---|
| Dépôt GitHub | https://github.com/GMASSOT31/test |
| Dossier de l'application | `cloudflare/` (sources à modifier : `cloudflare/source/`, `cloudflare/static/`, `cloudflare/src/`, `cloudflare/theme/`) |
| Branche principale | `main` (branche par défaut, vérifié) |
| Branche de production | `publication-quizy` déclenche le workflow GitHub Actions (Wrangler ciblé sur `quizy`). Version vérifiée le 25 novembre : 38a3b32f-2d90-4a67-9072-416a86d6d71b à 100 %, PR nº 70 (00e051e). Les deux pages publiques correspondent à la compilation. |
| Site public | https://quizy.gabriel-massot31.workers.dev (élève `/`, parents `/parents`, installation `/installer`) |
| Hébergeur | Cloudflare Workers, offre gratuite |
| Projet | Worker **`quizy`** (`cloudflare/wrangler.toml`), compte Cloudflare `f4ec7fb04d7a99f9e990a5396cf4319d`, sous-domaine `gabriel-massot31.workers.dev` |
| Tableau de bord | https://dash.cloudflare.com/f4ec7fb04d7a99f9e990a5396cf4319d/workers/services/view/quizy/production |
| Base de données | **Cloudflare Durable Objects (stockage SQLite)**, pas de Supabase/D1/KV. Espace de noms `quizy_Store` (id non secret `5a8036f2491e4e16af50e809b465be15`), classe `Store`, **instance unique** `idFromName('quizy-eu')`, `locationHint: 'weur'` |
| Connexion à la base | `cloudflare/src/worker.js` (choix de l'instance) → `cloudflare/src/core.js` (`ctx.storage.sql`, tables `props` et `cache`) |

Autres éléments du même compte, **sans rapport avec QUIZy** (ne pas toucher) : Worker `appely`, projets Pages `suivy`, `tuby`,
`corvee`. Les projets Supabase du compte (Zoo de Lecture, Suivy, CRM C2e, Claudine) ne servent pas à QUIZy (aucune référence
dans le code). Pas de domaine personnalisé. Pas de liaison Git « Workers Builds » : la publication utilise le workflow GitHub Actions dédié.

Ancienne version Google Apps Script : figée, toujours en ligne. Voir [l’historique de migration](docs/MIGRATION-CLOUDFLARE.md). Ses données
(propriétés du script Google) sont **distinctes** de celles de Cloudflare (importées une fois à l'installation, puis séparées).
**(non vérifié aujourd'hui** : aucun accès Google Apps Script depuis la session ; dernier état connu = déploiement @40.)

GitHub Pages est actif sur le dépôt (`main`, racine) : il publie notamment `cartes/` sur https://gmassot31.github.io/test/ .
Il n'héberge **pas** QUIZy. (URL non ouverte depuis la session : réseau bloqué ; le flux « pages build and deployment » réussit.)

## 3. Environnements
| Environnement | Comment | Base utilisée | Écrit en production ? |
|---|---|---|---|
| Tests automatiques | `node tests/run-all.cjs` | SQLite **en mémoire** (`node:sqlite`, serveur HTTP local 127.0.0.1) | Non |
| Local | `cd cloudflare && npx wrangler dev` | Durable Object **local** (`cloudflare/.wrangler/state`, non versionné) — vérifié : base vide, redirige vers `/installer` | Non |
| Prévisualisation | **Aucune** : `preview_urls = false`, pas d'environnement wrangler séparé | — | — |
| Production | `npx wrangler deploy` | Durable Object `quizy_Store` / instance `quizy-eu` | **Oui** |

⚠️ Il n'existe pas d'environnement intermédiaire : **tout `wrangler deploy` met en ligne immédiatement, sur les vraies données.**
Ne pas utiliser `wrangler dev --remote` ni `wrangler versions upload` sans accord : comportement vis-à-vis des données réelles
**non vérifié**. Pour « prévisualiser », utiliser les tests (Playwright) ou `wrangler dev` en local.

## 4. Architecture en bref
```
Navigateur ── page HTML (public/index.html, public/parents.html, construites depuis source/Index.html et source/admin.html)
   │  static/run.js : google.script.run.f(args) → POST /api/f  (JSON)  → { ok, value } | { error }
   ▼
src/worker.js ─ src/router.js : /api/*, /setup/* → Durable Object « Store » ; le reste → src/assets.js (fichiers intégrés)
   ▼
src/core.js : services Google réimplémentés (PropertiesService = table props, CacheService = table cache, SHA-256, Europe/Paris)
   ▼
src/app.gen.js = source/Contenu.gs + source/Code.gs emballés SANS modification par build.cjs (la logique métier est dans Code.gs)
```
- `cloudflare/build.cjs` (lancé par wrangler et par les tests) : génère `src/app.gen.js`, `public/`, `src/files.gen.js`, applique
  `theme/theme.cjs` (identité visuelle : chaque remplacement doit trouver sa cible, sinon la construction échoue).
- Pas de Workers Assets : les fichiers sont intégrés au Worker (`src/files.gen.js`).
- Toute fonction de `Code.gs` sans `_` final (et ≠ `doGet`) est appelable par `/api/` : **les contrôles d'accès sont dans
  chaque fonction**. `router.js` refuse les POST non JSON (protection contre les appels d'une autre origine).
- Un seul Durable Object traite une requête à la fois (remplace `LockService`).

### Données (table `props`, clé → JSON) — détail dans `docs/LOGIQUE-APP.md` §2
`student_<id>` (élève, PIN haché, `fam`), `parent_<id>` (famille invitée), `quiz_<id>` / `deck_<id>` (leçons, cartes ;
morcelées `~0, ~1…`), `override_<id>` (leçon intégrée modifiée ; originaux dans `Contenu.gs`), `builtin_assign`, `shares`
(partage aux familles), `guest_<id>` (id `invite-<32 hex>` ; pseudo, copie du quiz, expiration, empreintes du lien élève et du lien parent à usage unique),
`srs_<élève ou invité>__<quiz>` (révision espacée), `INVITE_CODE`, `ADMIN_PSEUDO`, `ADMIN_PASS_HASH`,
`schema_version`, `partage_<id>` (lien SMS, sans le jeton), `share_access` (absent = coupé). Table `cache` : compteurs anti-force-brute (`echecs|…`, `admin-echecs|…`) et de fréquence (`partage-*|…`).
Table `media` (`id`, `type`, `data` base64, `size`, `created`) : images des questions, **hors des propriétés** (jauge de 500 Ko
inchangée). Une question n'en garde que la référence : `image` / `imageReponse` = `{ src: '/media/<32 hex>', alt? }`,
`imageSuggeree` = `{ moment: 'question'|'reponse', description }` (rappel dans l'éditeur seulement).

### Règles d'accès (dans `cloudflare/source/Code.gs`, pas de RLS)
- Élève : `authStudent_(classe, pseudo, pin)` — 5 erreurs → blocage 5 min. Ne reçoit que les leçons dont il est destinataire.
- Élève invité : lien à durée limitée, vérifié à chaque accès au serveur. Il donne accès à une seule leçon et à sa progression.
  Lien `/#quiz=<id>.<secret>` (id = `invite-<32 hex>`, secret = 32 hex) → `connect({ classe: '@invitation', pseudo: id, pin: secret })` (`Index.html`) →
  `authStudent_` reconnaît `@invitation` via `guestById_` (empreinte + expiration). Lien parent : `/parents#invitation=<code>`.
  Les nouveaux liens ajoutent `?invitation=1` pour sélectionner la vignette « À toi de jouer ! » ; le fragment reste côté navigateur. Sans ce paramètre, la page sert la vignette générale « Révise en jouant ! ».
- Parent / administrateur : `checkAdmin_(cred)` → `{owner, fam, pseudo, famille}` ; 8 erreurs → blocage 5 min.
- Cloisonnement par famille : `familyStudents_`, `ownedBy_`, `visibleQuiz_`, `visibleBuiltin_`, `shares_`.
- Administrateur principal seulement : `ownerOnly_` (leçons intégrées, code d'invitation, familles, export).

## 5. Parcours principaux (écran → serveur → données)
Fonctions client dans `cloudflare/source/Index.html` (élève) et `cloudflare/source/admin.html` (parents) ; serveur dans
`cloudflare/source/Code.gs` ; transport `static/run.js` → `src/router.js` → `src/core.js`.

| Parcours | Écran / fonction client | Fonction serveur | Données | Accès | Tests |
|---|---|---|---|---|---|
| Connexion élève | `Index.html` `#login-form` → `connect()` → `enterApp()` | `getStudentData` | `student_*`, `quiz_*`, `deck_*`, `builtin_assign`, `shares`, `srs_*`, cache `echecs|` | `authStudent_` | 01, 03, 09, 32 |
| Réviser (séance, révision du jour) | `buildTasks`, `showTask`, réponses | `answer`, `answerSynthese`, `endSession`, `setLessonPlan`, `setLessonMode` | `srs_<élève>__<quiz>` | `authStudent_` + leçon visible | 02, 12, 13, 14, 35 |
| Connexion parent / admin | `admin.html` `unlock()` → `reload()` → `renderAll()` | `adminData` | `ADMIN_PSEUDO`, `ADMIN_PASS_HASH`, `parent_*` | `checkAdmin_` | 01, 04, 32 |
| Enfants | onglet Enfants | `saveStudent`, `deleteStudent`, `resetProgress` | `student_*`, `srs_*` | `checkAdmin_` + famille | 04, 08, 25 |
| Leçons et cartes (dont création avec une IA) | onglet Leçons, éditeur | `saveQuiz`, `saveDeck`, `deleteQuiz`, `deleteDeck`, `setAccess`, `setBuiltinAssign`, `setShare`, `getBuiltinForEdit`/`saveBuiltin`/`restoreBuiltin` | `quiz_*`, `deck_*`, `override_*`, `builtin_assign`, `shares` | `checkAdmin_`, `ownerOnly_` pour intégrées/partage | 11, 15, 19, 27, 33, 35 |
| Quiz sur invitation | Enfants → Ajouter un orphelin ; suivi dans Enfants → Les orphelins | `createQuizInvitation`, `getStudentData`, API de révision habituelles, `quizInvitationFeedback`, `removeQuizInvitation` ; inscription via `createFamily` | `guest_*`, `srs_*` | Création et suivi réservés à l’administrateur ; accès élève par lien ; lien parent distinct et à usage unique | 38 |
| Familles invitées | « 👪 Créer ma famille » ; menu 👤 → Familles invitées | `createFamily`, `setInviteCode`, `resetParentPassword`, `deleteFamily` | `INVITE_CODE`, `parent_*` | code d'invitation ; `ownerOnly_` | 25, 26, 33 |
| Installation / import / export | `/installer` (`static/installer.html`) ; menu 👤 → Exporter | `/setup/status`, `/setup/install`, `/setup/import` (`core.js`) ; `backupData` | toute la table `props` | secret `INSTALL_CODE` ; admin principal | 28, 29, 31 |
| Profils « Qui es-tu ? » | `static/profils.js` | — (navigateur seul) | localStorage `profiles` | — | 32 |
| Installer l'appli (PWA) | `static/installation.js`, `static/sw.js`, manifestes | — | localStorage `quizy-installation` | — | 36 |
| Images des questions | Éditeur : bloc « 🖼️ Images » de chaque question (`imageSlot`, `prepareImage` : JPEG ≤ 1600 px) ; IA : champ « illustration » (figure SVG → image, sinon suggestion, `resolveIllustrations`) ; élève : `questionImage()` (énoncé, correction, carte, agrandissement) | `POST /media/upload`, `GET /media/<id>` (`src/core.js`) ; `validateImage_` (`Code.gs`) ; export `backupData` + `medias`, import | table `media`, `quiz_*` | envoi : `checkAdmin_` ; lecture : identifiant aléatoire non devinable, CSP `sandbox` ; SVG sans script, lien ni ressource extérieure ; 1,2 Mo par image, 400 Mo au total ; **nettoyage automatique** dès qu'un envoi atteint 90 % : inutilisées les plus anciennes, puis utilisées les plus anciennes, jusqu'à 80 % (`makeRoom`, images de moins de 24 h non enregistrées en dernier) | 39, 46 |
| Fil (module interne « Découvrir ») | `Index.html` onglet « ✨ Fil » (`renderDecouvrir`, `static/decouvrir.js`) ; parents : menu 👤 → ✨ Fil (`admin.html`, `#fil-panel`) | `getDiscoverFeed`, `discoverStatus`, `setDiscoverAccess`, `getDiscoverSettings` ; vidéo `GET /decouvrir/<fichier>?j=<jeton>` (`src/core.js`) | `discover_access`, cache `decouvrir-jeton|` ; fichiers `cloudflare/decouvrir/` (hors `public/`) | `ownerOnly_` pour le réglage ; élève de la famille de l’administrateur principal, coché, fil activé ; jamais les invitations | 48 |
| Envoi d’un quiz par SMS, sans compte | Leçons → « 📩 Envoyer par SMS » (`shareZone`, `openShareSheet` dans `admin.html`) ; menu 👤 → 📩 Envoi par SMS ; destinataire : `/q#<jeton>` (`static/q.html`, `partage.js`, `partage.css`) | `createQuizShare`, `listQuizShares`, `revokeQuizShare`, `openQuizShare`, `checkQuizShareAnswer`, `getShareSettings`, `setShareAccess` (`source/partage.js`) | `partage_<id>`, `share_access`, cache `partage-*\|` | envoi : `checkAdmin_` + famille autorisée ; réglage : `ownerOnly_` ; destinataire : jeton revérifié à chaque appel | 49 |
| Quiz intégré illustré « Poker ALL IN » | `Index.html` `questionContent()` : questions `a1100001`…`a1100020` du quiz `poker-all-in` → image `static/poker-all-in-01…20.png` | données dans `source/Contenu.gs` (`BUILTIN_QUIZZES`) | `builtin_assign` | comme les autres leçons intégrées | 37 |

⚠️ **Import** (`/setup/import`) **remplace toutes les données** (et les images si le fichier en contient) : jamais en production sans accord explicite.

Dans l’onglet Leçons, l’administrateur crée des disciplines et classe les éléments via « Gérer ». Les quatre rubriques restent distinctes. Un bouton crayon permet de renommer une discipline en conservant son classement. Les fonctions `createLessonDiscipline`, `renameLessonDiscipline` et `classifyLesson` enregistrent ce classement séparément et `adminData` le renvoie uniquement à l’administrateur principal. Le classement est inclus dans la sauvegarde. Voir la suite 39.

L’onglet Enfants de l’administrateur principal affiche les séances visibles de ses enfants. La page élève envoie un signal au début, toutes les 35 secondes et après une réponse. Le cache « quiz-visible » expire après 75 secondes et le tableau se rafraîchit toutes les 25 secondes. Les comptes invités sont exclus et aucun historique de ce signal n’est exporté. La ligne de suivi n’apparaît que pendant qu’un quiz est ouvert : sans quiz, la fiche repliée reste sur une ligne (suite 21). Voir la suite 41.

Les rappels sont programmés entre 7 h et 22 h, heure de Paris. L’élève peut commencer une séance à toute heure. Pour un contrôle le lendemain, le rappel à +1 h est omis s’il tombe à 22 h ou plus tard. Le rappel du matin est facultatif et commence à 7 h. Les anciens créneaux nocturnes sont normalisés à la lecture (suite 43).

Dès l’ouverture d’une leçon, le lecteur masque la navigation et utilise toute la largeur, y compris pendant la configuration et la séance. À la deuxième erreur sur une question, il demande une courte scène personnelle avant de continuer. `saveMemoryCue` enregistre l’indice dans la progression du quiz pour le relire à la demande. Voir la suite 44.

## 6. Versionné dans Git / configuré ailleurs
- **Dans Git** : tout le code (`cloudflare/source`, `static`, `src/{worker,core,router,assets}.js`, `theme`, `build.cjs`,
  `wrangler.toml`, `package*.json`), les tests (`tests/`), la doc.
- **Généré, non versionné** (`cloudflare/.gitignore`) : `public/`, `src/app.gen.js`, `src/files.gen.js`, `src/decouvrir.gen.js`, `node_modules/`,
  `.wrangler/`, `.dev.vars`.
- **Uniquement côté Cloudflare** : secrets du Worker, contenu de la base (Durable Object), historique des déploiements,
  journaux (observability activée), sous-domaine workers.dev.
- **Uniquement côté Google** : ancienne appli Apps Script et ses propriétés (figée). **Côté GitHub** : réglage GitHub Pages.

## 7. Variables d'environnement et secrets (noms seulement, jamais de valeur)
| Nom | Où | Rôle |
|---|---|---|
| `INSTALL_CODE` | secret du Worker (défini en production, vérifié) ; `.dev.vars` en local | code demandé par `/installer` |
| `ADMIN_PASSWORD` | secret du Worker, **absent normalement** (vérifié absent) | secours si le mot de passe admin est oublié : `wrangler secret put`, se connecter, changer le mot de passe, `wrangler secret delete` |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | variables du shell qui déploie | `wrangler deploy`, `secret list`… (droits Workers Scripts : édition) |
| `QUIZY_TARGET` | tests | `cloudflare` (défaut) ou `apps-script` (ancienne version figée) |
| `WRANGLER_SEND_METRICS=false` | facultatif | pas de télémétrie wrangler |
| `MEDIA_QUOTA_BYTES` | variable du Worker, **non définie** en production (défaut 400 Mo) ; tests | espace réservé aux images (le nettoyage part à 90 %) |

L’authentification dépend de la session. Vérifier avec Wrangler avant le déploiement. Dans l’espace Codex déjà autorisé, Wrangler
réutilise sa session OAuth via `XDG_CONFIG_HOME=/workspace/.quizy-cache/wrangler-config`. Si elle a expiré ou si l’espace a été remplacé,
`wrangler login --device --scopes account:read user:read workers_scripts:write` permet au propriétaire du compte de valider
l’accès dans son navigateur. Le dossier de configuration reste en dehors du dépôt.

## 8. Commandes
```bash
cd cloudflare && npm ci                 # dépendances (wrangler 4, mermaid pour la suite 34)
node build.cjs                          # construction seule → public/ + src/*.gen.js
cd .. && node tests/run-all.cjs         # toutes les suites (cible cloudflare) — 46 suites, 1 401 contrôles ; la suite 33 garde 7 échecs déjà présents sur main
QUIZY_TARGET=cloudflare node tests/36-installation.js   # une suite
cd cloudflare && npx wrangler dev       # site local (base locale vide → /installer ; mettre INSTALL_CODE dans .dev.vars)
npx wrangler deploy                     # ⚠️ MISE EN LIGNE immédiate, données réelles (construit avant d'envoyer)
npx wrangler deployments list           # versions en ligne (lecture)
```
- Tests : Playwright + Chromium (préinstallés dans les sessions cloud ; sinon `npx playwright install chromium`).
  `tests/harness.js` : `makeWorldCf()`, `install(ctx, world, {profils, installation, auto})`, `page()`, `login()`.
  Dans Codex, le script de l’environnement définit les chemins du cache de Playwright et de la configuration Wrangler sous /workspace/.quizy-cache/. Les suites de séance utilisent une horloge de journée dans le harnais.
  Les suites commençant par `// cible: cloudflare` ne tournent que pour Cloudflare.
- Mise en ligne, après feu vert : avance en fast-forward **`publication-quizy` vers le dernier `main` testé et validé**. Le workflow `Publier QUIZy` compile, déploie le seul Worker `quizy` et compare les fichiers servis au build. Un push ou une fusion sur `main` seul ne publie pas. La branche de publication n’accepte que des commits déjà fusionnés et vérifiés ; jamais de force push ni de test sur la vraie base.
- Après déploiement : vérifier en ligne que `/`, `/parents` répondent 200 et les fichiers touchés (sans se connecter avec un
  vrai compte sauf accord).

## 9. Accès dont un agent peut avoir besoin (et comment les vérifier en lecture)
| Mission | Accès | Vérification sans risque |
|---|---|---|
| Code, tests, PR | GitHub (lecture/écriture sur GMASSOT31/test) | `git ls-remote origin` ; `git fetch origin main` |
| Déploiement, journaux, secrets | jeton API Cloudflare du compte | `npx wrangler whoami` ; `npx wrangler deployments list` ; `npx wrangler secret list` (noms seuls) |
| Voir le site | réseau vers `quizy.gabriel-massot31.workers.dev` | `curl -sI https://quizy.gabriel-massot31.workers.dev/` (200) |
| Données réelles | aucune lecture directe prévue : passer par l'export admin (menu 👤) avec l'utilisateur | — |
| Ancienne appli Apps Script | aucune (figée) | — |

## 10. Règles de coopération entre développeurs (Claude Code et Codex)
- **Une branche dédiée par tâche**, créée depuis `main` à jour (`git fetch origin && git switch -c <tâche> origin/main`).
  Jamais de travail direct sur `main`, jamais de `push --force` sur la branche d'un autre.
- **Préserver les changements de l'autre développeur** : ne pas écraser, annuler ni reformater son travail en cours ;
  `git status` avant de commencer ; en cas de conflit, intégrer les deux intentions, sinon demander à l'utilisateur.
- **Avant la fusion** : intégrer le dernier `main` (`git fetch origin && git merge origin/main` ou rebase de sa propre branche),
  puis relancer la construction, la suite du parcours concerné et `node tests/run-all.cjs`.
- **Un seul déploiement à la fois**, après fusion depuis le dernier `main` testé. Utiliser uniquement la branche `publication-quizy` pour déclencher la publication approuvée ; attendre le résultat du workflow et ne jamais y pousser une branche de travail.
- Mettre à jour **ce fichier** (et `docs/LOGIQUE-APP.md` si règle métier) quand une modification change une règle métier,
  le back-end, les données ou le déploiement. Pas de copie de ces informations dans `AGENTS.md`.
- Commits et PR en français ; pas de secret ni de donnée personnelle dans les commits, la doc ou les journaux.

À chaque passation, consigner le dernier commit, la PR, les tests, la publication et la prochaine action dans [docs/REPRISE.md](docs/REPRISE.md) ou dans la PR en cours.

## 11. QUIZy Enquête
- Parents → Leçons → « Créer une enquête à partir d’un QUIZy ». Le prompt reprend les énoncés/corrections d’une leçon visible, sans noms d’élèves, identifiants, images ni liens. L’IA externe renvoie le dossier JSON ; pas d’API d’IA, pas d’abonnement ni de clé supplémentaire.
- Le serveur valide le dossier avant création. Aperçu jouable avant enregistrement ; une enquête créée est cachée jusqu’à attribution à un ou plusieurs enfants de la même famille. Une tuile dédiée apparaît dans « Mes leçons », même quand l’élève n’a aucun quiz classique attribué.
- Stockage séparé `enquete_<id>` dans `props`, avec le mécanisme de découpe et la sauvegarde existants ; aucune migration. `getStudentEnquete` et `checkEnqueteVerdict` revérifient famille, attribution et visibilité de la source. Une session sur invitation ne reçoit jamais les enquêtes. Aucun signal, score ou progression de quiz n’est écrit par le jeu.
- Test de bout en bout : `QUIZY_TARGET=cloudflare node tests/47-enquete.js`. Toujours tester la création, l’attribution et la résolution uniquement avec des comptes fictifs locaux.


## 12. Accès de publication limité
L’environnement GitHub `quizy-production` n’autorise que la branche `publication-quizy` et aucun tag. Son secret `QUIZY_WORKER_DEPLOY_TOKEN` est un jeton de compte Cloudflare « Individual Workers Editor » restreint à **quizy** uniquement. Il est injecté seulement lors du déploiement. Ne pas réutiliser les identifiants d’autres Workers, ne pas créer de jeton global et ne jamais demander ni afficher sa valeur. Pour diagnostiquer, lire le résultat dans GitHub Actions puis vérifier les pages publiques ; ne pas se connecter avec de vrais comptes pour tester. Le site classique Apps Script et le stockage Durable Object ne sont pas modifiés par la configuration GitHub.

### Présentation animée
Le même lecteur est utilisé par l’élève et dans l’aperçu Parents. Il illustre les trois témoins avec des acteurs vectoriels récurrents (Alma, Basile, Nour) et conserve les noms des anciens dossiers. Le prompt demande de reprendre ces trois noms dans leur ordre fixe ; l’ordre affiché reste mélangé. La mission, les répliques, les indices et le verdict sont lus via la synthèse vocale de l’appareil si disponible, avec sous-titres, geste de relance et son désactivable. Les animations liées à la parole respectent la préférence de mouvement réduit. Le format importé, les attributions et les progressions sont inchangés.

Dans l’onglet Leçons, « Créer un QUIZy » ouvre le choix de méthode habituel, « Créer une enquête QUIZy » ouvre l’import à partir d’un QUIZy, et « Créer une discipline » reste réservé à l’administrateur principal. La bibliothèque place les créations du foyer avant le catalogue ; créer une enquête ouvre automatiquement « Mes enquêtes » pour faciliter l’attribution.

## 13. Fil (module interne « Découvrir »)
Nom visible « Fil » uniquement. Coupé par défaut ; seul l’administrateur principal l’active (Espace parents → menu 👤 → ✨ Fil →
« Activer le fil » + enfants cochés de sa famille). Contrôle serveur complet : onglet, catalogue, état et chaque fichier vidéo.
Pas de YouTube ni de contenu tiers, pas de collecte. Détail : `docs/LOGIQUE-APP.md` (section Fil). Test : `QUIZY_TARGET=cloudflare node tests/48-fil.js`.
Le workflow de publication vérifie aussi en ligne que la vidéo du fil et son catalogue sont refusés sans identifiants.


## 14. Préparation, accueil et version servie

Les PR #80 et #81 sont intégrées ensemble. Le build ajoute les modules de contrat, comparaison des réponses, progression et admission à Code.gs. Les tests dédiés, sur données fictives, sont documentés dans [la recette maîtrise](cloudflare/recette/README.md) et [la recette Bienvenue](cloudflare/landing/README.md). Les lancer successivement pour éviter deux régénérations de public/ en parallèle.

La route /bienvenue est distincte de l'accueil élève. Pour vérifier sans mesurer une visite, utiliser les paramètres ?v=1, ?v=2 et ?v=3. Les réponses statiques 200 indiquent la version servie par Cloudflare dans X-Quizy-Version via le binding QUIZY_VERSION. La publication passe exclusivement par publication-quizy après validation.

**Repli** — Ne pas réactiver directement le Worker du 18 décembre sur une base contenant de nouveaux quiz. Il pourrait inclure les questions réservées dans getStudentData. La branche codex/repli-quizy-protege, commit fae3eca, reprend cette version en masquant les préparations aux élèves et invités et en bloquant leur réécriture par l'éditeur classique. La compiler dans un deuxième répertoire, puis lancer depuis la version combinée `node cloudflare/recette/repli.cjs /chemin/absolu/du/repli/cloudflare`. En cas de besoin et avec validation, préparer un correctif depuis main reprenant les sources applicatives de ce repli, tester, fusionner et avancer publication-quizy normalement. Conserver les données, sans réimport ni migration inverse. Les nouvelles admissions sont indisponibles pendant ce repli et les codes continuent d'expirer.

## 15. Envoi d’un quiz par SMS, sans compte (pilote)
Coupé par défaut (`share_access` absent). Seul l’administrateur principal l’active : Espace parents → menu 👤 → 📩 Envoi par SMS. Pendant le pilote, `SHARE_PILOT` (`source/partage.js`) réserve l’envoi à sa famille : `shareAllowed_` l’impose à chaque création, liste, ouverture et réponse, même si `share_access` contient d’autres familles ; `setShareAccess` les refuse aussi. Ne pas lever ce verrou sans accord explicite de l’utilisateur.
- QUIZy n’envoie aucun SMS : il ouvre Messages avec un texte prérempli. Écrire « Le lien est prêt », jamais « SMS envoyé ».
- Seules les questions à choix sans image (énoncé ni correction) partent, 5 au minimum. `openQuizShare` construit sa réponse par liste blanche : ne jamais y copier une question entière. La correction vient de `checkQuizShareAnswer`, une réponse à la fois.
- Ni réponse, ni score, ni progression côté serveur ; le jeton n’est enregistré ni journalisé nulle part. Tout est revérifié à chaque appel ; désactiver supprime tous les liens.
- `share_access` et `partage_*` sont exclus de la sauvegarde et de l’import : après une restauration, l’envoi est coupé et sans lien. Les règles entre familles se testent avec `makeWorldCf(…, { horsPilote: true })`, dans le harnais seulement. Règles : `docs/LOGIQUE-APP.md` (section Envoi par SMS). Test : `QUIZY_TARGET=cloudflare node tests/49-partage-sms.js` ; ajouter `QUIZY_CAPTURES=<dossier>` pour enregistrer des captures.
