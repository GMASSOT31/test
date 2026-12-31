# QUIZy — architecture technique

Comment l'application est construite, où se trouve chaque morceau et comment une action de l'écran devient une donnée.
Les règles métier sont dans [BUSINESS_RULES.md](BUSINESS_RULES.md) ; l'hébergement et la publication dans
[INFRASTRUCTURE.md](INFRASTRUCTURE.md). État décrit : `main` au 31 décembre 2026.

## 1. Vue d'ensemble

```
Navigateur ── page HTML (public/index.html, public/parents.html, construites depuis source/Index.html et source/admin.html)
   │  static/run.js : google.script.run.f(args) → POST /api/f  (JSON)  → { ok, value } | { error }
   ▼
src/worker.js ─ src/router.js : /api/*, /setup/*, /media/*, /decouvrir/* → Durable Object « Store » ; le reste → src/assets.js
   ▼
src/core.js : services Google réimplémentés (PropertiesService = table props, CacheService = table cache, SHA-256, Europe/Paris)
   ▼
src/app.gen.js = source/Contenu.gs + source/Code.gs + modules, emballés SANS modification par build.cjs
```

L'application vient de Google Apps Script. Lors du transfert vers Cloudflare (novembre 2026), la logique a été reprise **telle
quelle** : le serveur reste écrit comme du code Apps Script (`Code.gs`, appels à `PropertiesService`, `CacheService`,
`LockService`, `Utilities`), et un adaptateur (`src/core.js`) fournit ces services au-dessus de SQLite. Côté pages,
`static/run.js` offre la même interface que `google.script.run`. C'est voulu : voir [DECISIONS.md](DECISIONS.md).

## 2. Arborescence

| Chemin | Rôle | Se modifie ? |
|---|---|---|
| `cloudflare/source/Code.gs` | Serveur : toute la logique métier et les contrôles d'accès | Oui |
| `cloudflare/source/Contenu.gs` | Leçons fournies (`BUILTIN_QUIZZES`), données et non code | Oui |
| `cloudflare/source/contract.js`, `recall.js`, `mastery.js`, `admission.js`, `partage.js` | Modules serveur ajoutés à la suite de `Code.gs` : contrat « Préparer un contrôle », comparaison des réponses courtes, preuves par notion et contrôle blanc, admission et page Bienvenue, envoi par SMS | Oui |
| `cloudflare/source/prepare.js` | Module **navigateur** de l'assistant « Préparer un contrôle » (inséré dans la page parents avec `contract.js`) | Oui |
| `cloudflare/source/Index.html`, `admin.html` | Page élève et espace parents : HTML, CSS et JavaScript dans un seul fichier chacun | Oui |
| `cloudflare/static/` | Fichiers servis tels quels : `run.js` (transport), `profils.js`, `installation.js`, `sw.js`, `enquete.*`, `decouvrir.*`, `partage.*`, `q.html`, `bienvenue.*`, `installer.html`, manifestes, icônes, images des quiz de poker, police Nunito | Oui |
| `cloudflare/theme/` | Identité visuelle QUIZy : `theme.cjs` applique des remplacements aux pages ; images SVG | Oui |
| `cloudflare/decouvrir/` | Vidéo et affiche du Fil, **hors de `public/`** (servies seulement avec un jeton) | Oui |
| `cloudflare/src/worker.js`, `router.js`, `core.js`, `assets.js` | Worker, routage, adaptateur des services et stockage, service des fichiers | Oui |
| `cloudflare/build.cjs` | Construction | Oui |
| `cloudflare/src/app.gen.js`, `files.gen.js`, `decouvrir.gen.js`, `cloudflare/public/` | **Générés**, non versionnés | Jamais à la main |
| `cloudflare/recette/`, `cloudflare/recette.cjs`, `cloudflare/landing/` | Recettes dédiées et leurs captures ([TESTING.md](TESTING.md)) | Oui |
| `tests/` | Suites de tests et harnais | Oui |
| `.github/workflows/publication-quizy.yml` | Publication | Avec accord |
| `apps-script/`, `cartes/` | Ancienne version et anciennes pages : **figées** | Non |

## 3. Construction (`cloudflare/build.cjs`)

Lancée par `node build.cjs`, par Wrangler (`[build]` de `wrangler.toml`) et par les tests.

1. **Serveur** : concatène `Contenu.gs`, puis `Code.gs`, `contract.js`, `recall.js`, `mastery.js`, `admission.js`, `partage.js`,
   et les emballe dans `createApp(services)` → `src/app.gen.js`. Toutes les fonctions et variables de premier niveau sont
   exposées à l'adaptateur. La construction échoue si une fonction clé manque (`getStudentData`, `answer`, `backupData`,
   `hashPin_`, `qhash_`…).
2. **Pages** : `Index.html` → `public/index.html`, `admin.html` → `public/parents.html`. Le thème est appliqué
   (`theme/theme.cjs`), `recall.js` est inséré dans la page élève, `contract.js` + `prepare.js` dans la page parents,
   les manifestes et les vignettes de partage sont ajoutés. **Chaque remplacement doit trouver sa cible, sinon la construction
   échoue** : un texte modifié dans une page peut donc casser la construction, c'est le garde-fou attendu.
3. **Fichiers** : tout `public/` est intégré dans `src/files.gen.js` (texte, ou base64 pour les images et la police) ;
   `decouvrir/` dans `src/decouvrir.gen.js`. Il n'y a **pas de Workers Assets**.

Dépendances : Node (22 dans le workflow et la session ; le lot « Préparer un contrôle » a été recetté sous Node 24), Wrangler 4
et Mermaid 10.9.1 (diagrammes du menu « Parcours UX ») en dépendances de développement, Playwright + Chromium pour les tests.
Aucune dépendance à l'exécution, aucun service tiers appelé par l'application, aucune API d'IA.

## 4. Chemin d'une requête

1. `src/worker.js` choisit l'instance **unique** du Durable Object (`idFromName('quizy-eu')`, `locationHint: 'weur'`) et appelle
   `route()`. Il ajoute l'en-tête `X-Quizy-Version` aux fichiers servis (liaison `QUIZY_VERSION`).
2. `src/router.js` : `/api/*`, `/setup/*`, `/media/*`, `/decouvrir/*` vont au Durable Object ; un `POST` dont le corps n'est pas
   du JSON est refusé (415), ce qui empêche l'appel forgé depuis une autre origine. Base vide : `/` et `/parents` redirigent
   vers `/installer`. Le reste va à `src/assets.js`.
3. `src/assets.js` sert les fichiers intégrés : `/` → `index.html`, `/parents` → `parents.html`, adresse sans extension → `.html`.
   `?invitation=1` change la vignette de partage de la page élève. `/q` reçoit des en-têtes stricts (CSP `default-src 'none'`,
   `referrer-policy: no-referrer`, `x-robots-tag: noindex, nofollow`).
4. `src/core.js` (dans le Durable Object) :
   - `POST /api/<fonction>` — corps = tableau d'arguments ; réponse `{ ok: true, value }` ou `{ error }`. **Toute fonction du
     serveur sans `_` final (et autre que `doGet`) est appelable** : les contrôles d'accès sont donc **dans chaque fonction**.
   - `/setup/status`, `/setup/install`, `/setup/import` — installation et import (secret `INSTALL_CODE` ; import réservé à
     l'administrateur principal).
   - `POST /media/upload`, `GET /media/<id>` — images des questions.
   - `GET /decouvrir/<fichier>?j=<jeton>` — vidéo du Fil, jeton et réglage revérifiés à chaque requête.
5. Le Durable Object traite **une requête à la fois** : c'est ce qui remplace `LockService` et garantit l'ordre des écritures.

Le navigateur n'a ni cookie ni session serveur : chaque appel renvoie les identifiants (élève : classe, pseudo, PIN ; parent :
`{ pseudo, password }` ; destinataire d'un lien : jeton), gardés le temps de l'onglet. Le serveur revérifie tout à chaque appel.

## 5. Stockage

Un seul Durable Object, stockage SQLite, trois tables (créées par `src/core.js`, pas de migration de schéma depuis l'origine) :

| Table | Colonnes | Contenu |
|---|---|---|
| `props` | `key`, `value` | Toutes les données durables, clé → JSON. Équivalent de `PropertiesService` |
| `cache` | `key`, `value`, `exp` | Données éphémères avec expiration : compteurs anti-force-brute (`echecs\|…`, `admin-echecs\|…`), fréquence (`partage-*\|…`), quiz visible (`quiz-visible\|…`), jeton du Fil (`decouvrir-jeton\|…`), file d'admission et codes individuels |
| `media` | `id`, `type`, `data` (base64), `size`, `created` | Images des questions, hors de `props` |

- La liste des clés de `props` et le format de chaque valeur sont dans [BUSINESS_RULES.md](BUSINESS_RULES.md) §2.
- Héritage d'Apps Script conservé : une valeur de plus de 8,5 Ko est **découpée** en morceaux `<clé>~0`, `<clé>~1`… avec une
  tête `{ _chunks, id, ajoute }`, et la jauge de stockage des propriétés reste comptée sur **500 Ko** (au-delà de 85 %, plus de
  nouvelle famille). Les images n'entrent pas dans cette jauge : elles ont leur propre espace de 400 Mo.
- **Sauvegarde** (`backupData`, menu 👤 → Exporter) : toute la table `props` sauf les mots de passe de l'administrateur,
  `share_access` et `partage_*` ; plus les images (`medias`). La table `cache` n'est jamais exportée. L'import
  (`/setup/import`) **remplace tout** et écarte ces mêmes clés.
- Stockage côté navigateur (jamais de PIN, de mot de passe ni de jeton durable) : `localStorage` pour les profils
  (`profiles`), les préférences d'affichage (`quizy-lecons-ouvertes`, `revision-admin-enfants-ouverts`, `revision-ia-reglages`),
  le dernier pseudo, l'invitation à installer (`quizy-installation`), la variante de Bienvenue et le brouillon de préparation ;
  `sessionStorage` pour la session de l'onglet et la partie d'un quiz reçu par SMS.

## 6. Contrôles d'accès (dans `cloudflare/source/Code.gs`, pas de RLS)

- Élève : `authStudent_(classe, pseudo, pin)` — 5 erreurs → blocage 5 min. Ne reçoit que les leçons dont il est destinataire.
- Élève invité : lien `/#quiz=<id>.<secret>` (id = `invite-<32 hex>`, secret = 32 hex). La page appelle
  `connect({ classe: '@invitation', pseudo: id, pin: secret })` ; `authStudent_` reconnaît `@invitation` via `guestById_`
  (empreinte + expiration), à chaque appel. Une seule leçon et sa progression. Lien parent distinct, à usage unique :
  `/parents#invitation=<code>`. Les liens récents ajoutent `?invitation=1` (vignette « À toi de jouer ! ») ; le fragment reste
  dans le navigateur.
- Parent ou administrateur : `checkAdmin_(cred)` → `{ owner, fam, pseudo, famille }` ; 8 erreurs → blocage 5 min.
- Cloisonnement par famille : `familyStudents_`, `ownedBy_`, `visibleQuiz_`, `visibleBuiltin_`, `shares_`.
- Administrateur principal seulement : `ownerOnly_` (leçons fournies, code d'invitation, familles, export, réglages du Fil et
  de l'envoi par SMS, admissions).
- Sans compte, avec jeton : `openQuizShare`, `checkQuizShareAnswer` (`shareAllowed_` revérifié à chaque appel).
- Public : `createFamily` (code d'invitation ou code individuel), `landingVisit`, `requestAdmission`.

## 7. Parcours : de l'écran à la donnée

Fonctions client dans `source/Index.html` (élève) et `source/admin.html` (parents) ; serveur dans `source/Code.gs` et ses
modules. La colonne « Tests » renvoie aux suites de [TESTING.md](TESTING.md).

| Parcours | Écran / fonction client | Fonction serveur | Données | Accès | Tests |
|---|---|---|---|---|---|
| Connexion élève | `#login-form` → `connect()` → `enterApp()` | `getStudentData` | `student_*`, `quiz_*`, `deck_*`, `builtin_assign`, `shares`, `srs_*`, cache `echecs\|` | `authStudent_` | 01, 03, 09, 32, 45 |
| Réviser (séance, révision du jour) | `buildTasks`, `showTask`, réponses | `answer`, `answerSynthese`, `endSession`, `setLessonPlan`, `setLessonMode`, `saveMemoryCue` | `srs_<élève>__<quiz>` | `authStudent_` + leçon visible | 02, 12, 13, 14, 35, 43, 44 |
| Connexion parent / administrateur | `unlock()` → `reload()` → `renderAll()` | `adminData` | `ADMIN_PSEUDO`, `ADMIN_PASS_HASH`, `parent_*` | `checkAdmin_` | 01, 04, 32 |
| Enfants | onglet Enfants | `saveStudent`, `deleteStudent`, `resetProgress`, `setLessonPlanAdmin`, `setLessonModeAdmin` | `student_*`, `srs_*` | `checkAdmin_` + famille | 04, 08, 21, 25 |
| Quiz en cours (suivi en direct) | page élève : signal au début, toutes les 35 s et après une réponse ; onglet Enfants rafraîchi toutes les 25 s | `reportQuizActivity`, `getQuizActivity` | cache `quiz-visible\|` (75 s) | administrateur principal, ses enfants, jamais les invités | 41 |
| Leçons et cartes (dont création avec une IA) | onglet Leçons, éditeur | `saveQuiz`, `saveDeck`, `deleteQuiz`, `deleteDeck`, `setAccess`, `setBuiltinAssign`, `setShare`, `getBuiltinForEdit`, `saveBuiltin`, `restoreBuiltin` | `quiz_*`, `deck_*`, `override_*`, `builtin_assign`, `shares` | `checkAdmin_` ; `ownerOnly_` pour les leçons fournies et le partage | 11, 15, 19, 27, 33, 35 |
| Disciplines | Leçons → « Gérer », crayon pour renommer | `createLessonDiscipline`, `renameLessonDiscipline`, `classifyLesson` | `lesson_discipline_*`, `lesson_classification_*` | `ownerOnly_` | 39 (disciplines) |
| Images des questions | éditeur : bloc « 🖼️ Images » (`imageSlot`, `prepareImage` : JPEG ≤ 1600 px) ; IA : champ « illustration » (`resolveIllustrations`) ; élève : `questionImage()` | `POST /media/upload`, `GET /media/<id>` (`src/core.js`) ; `validateImage_` ; nettoyage `makeRoom` | table `media`, `quiz_*` | envoi : `checkAdmin_` ; lecture : identifiant aléatoire non devinable, CSP `sandbox` ; 1,2 Mo par image | 39 (images), 46 |
| Lecture à voix haute | bouton d'écoute de la page élève (synthèse vocale de l'appareil) | — | — | — | 40 |
| Quiz sur invitation (« orphelins ») | Enfants → Ajouter un orphelin ; suivi dans Enfants → Les orphelins | `createQuizInvitation`, `removeQuizInvitation`, `quizInvitationFeedback`, API de révision habituelles ; inscription par `createFamily` | `guest_*`, `srs_*` | création et suivi : administrateur ; élève : lien ; parent : lien à usage unique | 38 |
| Familles invitées | « 👪 Créer ma famille » ; menu 👤 → Familles invitées | `createFamily`, `setInviteCode`, `resetParentPassword`, `deleteFamily`, `changePassword` | `INVITE_CODE`, `parent_*` | code d'invitation ; `ownerOnly_` | 25, 26, 33 |
| Installation, import, export | `/installer` (`static/installer.html`) ; menu 👤 → Exporter | `/setup/status`, `/setup/install`, `/setup/import` (`core.js`) ; `backupData` | toute la table `props`, table `media` | secret `INSTALL_CODE` ; administrateur principal | 28, 29, 31 |
| Profils « Qui es-tu ? » | `static/profils.js` | — (navigateur seul) | localStorage `profiles` | — | 32 |
| Installer l'appli (PWA) | `static/installation.js`, `static/sw.js`, manifestes | — | localStorage `quizy-installation` | — | 36 |
| QUIZy Enquête | Parents → Leçons → « Créer une enquête QUIZy » ; élève : tuile dans « Mes leçons » (`static/enquete.js`) | `getEnquetePromptData`, `validateEnquete`, `saveEnquete`, `setEnqueteAccess`, `deleteEnquete`, `getStudentEnquete`, `checkEnqueteVerdict` | `enquete_<id>` | parent de la famille ; élève coché ; jamais une invitation | 47 |
| Fil (module interne « Découvrir ») | élève : onglet « ✨ Fil » (`renderDecouvrir`, `static/decouvrir.js`) ; parents : menu 👤 → ✨ Fil (`#fil-panel`) | `getDiscoverFeed`, `discoverStatus`, `setDiscoverAccess`, `getDiscoverSettings` ; vidéo `GET /decouvrir/<fichier>?j=<jeton>` | `discover_access`, cache `decouvrir-jeton\|` | `ownerOnly_` pour le réglage ; élève coché de la famille de l'administrateur principal | 48 |
| Préparer un contrôle (contrat `quizy-1`) | Parents → Leçons → « Préparer un contrôle » (`prepare.js`) ; élève : diagnostic, contrôle blanc | `sendPreparation`, `startMock`, `submitMock`, `extendMock` | `quiz_*` (banque réservée masquée à l'élève), `srs_*` (`proofs`, `mock`, `used`, `report`) | parent auteur ; élève destinataire | `cloudflare/recette.cjs` |
| Bienvenue et admission | `/bienvenue` (`static/bienvenue.*`) ; menu 👤 → Familles invitées → Bienvenue | `landingVisit`, `requestAdmission`, `decideAdmission` | `landing_abc` (compteurs), cache (demandes, codes) | public ; décision : administrateur principal | `cloudflare/landing/test.cjs` |
| Envoi d'un quiz par SMS, sans compte | Leçons → « 📩 Envoyer par SMS » (`shareZone`, `openShareSheet`) ; menu 👤 → 📩 Envoi par SMS ; destinataire : `/q#<jeton>` (`static/q.html`, `partage.js`, `partage.css`) | `createQuizShare`, `listQuizShares`, `revokeQuizShare`, `openQuizShare`, `checkQuizShareAnswer`, `getShareSettings`, `setShareAccess` (`source/partage.js`) | `partage_<id>`, `share_access`, cache `partage-*\|` | envoi : `checkAdmin_` + famille autorisée ; réglage : `ownerOnly_` ; destinataire : jeton revérifié à chaque appel | 49 |
| Quiz illustrés de poker | `questionContent()` : questions `a1100001`…`a1100020` de `poker-all-in` → `static/poker-all-in-01…20.png` ; `poker-outs` → `static/poker-outs-01…15.png` | données dans `source/Contenu.gs` | `builtin_assign` | comme les autres leçons fournies | 37 |
| Parcours UX | menu 👤 → « 🧭 Parcours UX » (diagrammes Mermaid) | — | — | administrateur principal | 34 |

## 8. Points d'attention pour qui modifie le code

- `qhash_` (serveur) et `qhash` (page élève) doivent rester **identiques** (empreinte FNV-1a des énoncés sans identifiant).
- Une fonction serveur nouvelle est **publique dès qu'elle existe** si son nom ne finit pas par `_` : commencer par son contrôle d'accès.
- Une réponse destinée à quelqu'un qui n'a pas le droit de voir la correction se construit par **liste blanche** (voir
  `openQuizShare`, `startMock`, `getStudentData` pour la banque réservée) : ne jamais renvoyer un objet question entier.
- Les pages sont de gros fichiers uniques ; `theme.cjs` et `build.cjs` y font des remplacements exacts. Après toute retouche
  de texte ou de structure, reconstruire.
- Le fuseau de référence est **Europe/Paris** (`Utilities.formatDate` réimplémenté avec `Intl`) : les tests couvrent les
  changements d'heure (suite 30).
- `apps-script/` contient des fichiers du même nom que `cloudflare/source/` : vérifier le chemin avant d'éditer.
