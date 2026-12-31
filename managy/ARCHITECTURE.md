# MANAGy — architecture technique

État décrit : commit `4cdc0d3` (8 décembre 2026), identique à la version en ligne. Environ 5 300 lignes.

## Vue d'ensemble

```
Téléphone du parent ── /o/<jeton> ──► écran de saisie (React)
                                        │ chaque geste est écrit d'abord dans IndexedDB
                                        ▼ puis envoyé par lots quand le réseau le permet
Téléphone du coach ─── / ───────────► application coach (React)
Visiteur ─── /decouvrir, /invitation ► questionnaire, présentation, inscription
Administrateur ─── /admin ──────────► administration
                                        │  fetch JSON, cookie de session
                                        ▼
                     Worker Cloudflare « managy » (worker/index.ts)
                     ├─ /api/*  : routeur, autorisations, règles
                     └─ le reste : fichiers statiques (dist/), application monopage
                                        │
                                        ▼
                               Base D1 « managy » (SQLite)
```

Il n'y a aucun autre service : pas d'envoi d'e-mail, pas de SMS, pas de paiement, pas d'appel à une IA, pas d'outil de mesure tiers.

## Technologies

| Rôle | Choix | Version au 8 décembre 2026 |
|---|---|---|
| Interface | React + TypeScript, construit par Vite | React 19, TypeScript 7, Vite 8 |
| Styles | Tailwind CSS, thème dans `src/index.css` | Tailwind 4 |
| Graphiques | Recharts (chargé seulement dans l'analyse automatique) | 3 |
| Police des titres | Barlow Condensed, embarquée (aucune requête extérieure) | `@fontsource` |
| Serveur | Cloudflare Workers avec fichiers statiques | Wrangler 4 |
| Base | Cloudflare D1 | — |
| Hors ligne | IndexedDB + service worker écrit à la main (`public/sw.js`) | — |
| Tests | Vitest (unitaires), Playwright + Chromium (bout en bout) | Vitest 5 |

Les versions exactes sont figées par `package-lock.json`.

## Organisation du code

```
managy/
├─ shared/        code pur, sans navigateur ni serveur : utilisé des deux côtés et par les tests
│  ├─ types.ts        formes des données (tir, événement de synchronisation…)
│  ├─ catalog.ts      catégories d'âge, libellés, modules, axes de travail, objectifs
│  ├─ xg.ts           zones du terrain et buts attendus d'un tir
│  ├─ stats.ts        statistiques d'un match, territoire, points attendus
│  ├─ diagnostic.ts   règles de diagnostic, solidité, boucle de progression, ressenti
│  ├─ drills.ts       24 fiches d'ateliers par axe de travail
│  ├─ positions.ts    postes, 43 observations, 28 ateliers ciblés, agrégation
│  └─ offer.ts        offre commerciale, questionnaire, message de partage, podcast, visuels
├─ worker/
│  ├─ index.ts        toutes les routes de l'API (62) et leurs autorisations
│  ├─ lib.ts          sessions, mots de passe, limitation de requêtes, accès aux équipes, lecture des événements
│  └─ demo.ts         équipe de démonstration et match d'exemple
├─ src/
│  ├─ main.tsx        aiguillage selon l'adresse, enregistrement du service worker
│  ├─ ui.tsx          composants communs (carte, bouton, fenêtre du bas, chargement, navigation)
│  ├─ api.ts          appels au serveur, partage natif, dates
│  ├─ index.css       palette, mode plein soleil, styles communs
│  ├─ observer/       écran du parent : Observer.tsx (interface), store.ts (file hors ligne)
│  ├─ coach/          App (coquille), Home, Matches, Analysis, Review, Trainings, Membership, Settings, shared
│  ├─ pub/            Join (questionnaire + inscription), Landing, faq, Invite (co-coach), Setup, Privacy, Podcast
│  └─ admin/          Admin.tsx
├─ migrations/    schéma de la base, fichiers numérotés, jamais modifiés après application
├─ public/        manifeste, icônes, service worker, captures/ (6), photos/ (8)
├─ scripts/       captures.mjs : régénère les captures de la page de présentation
└─ tests/         unit/engines.test.ts, e2e/run.mjs
```

### Trois couches à ne pas mélanger

1. **Moteur statistique** (`shared/xg.ts`, `shared/stats.ts`) : des tirs vers des chiffres. Aucune phrase, aucun conseil.
2. **Moteur pédagogique** (`shared/diagnostic.ts`, `shared/positions.ts`, `shared/drills.ts`) : des chiffres et des appréciations vers des pistes de travail, avec leurs formulations prudentes.
3. **Présentation** (`src/`) : affiche, ne calcule pas de règle métier.

Le même code `shared/` tourne dans le Worker (qui fait foi) et dans le navigateur (affichage immédiat, page de présentation).

## Adresses de l'application

| Adresse | Écran | Connexion |
|---|---|---|
| `/` | Accueil du coach : Observer, Analyser, Planifier | Oui |
| `/matchs`, `/matchs/<id>` | Liste et détail des rencontres | Oui |
| `/analyse` | Deux tuiles ; `/analyse/auto` analyse automatique ; `/analyse/coach[/<id>]` appréciation par poste | Oui |
| `/seances` | « Planifier » : axes, ateliers, séances, cahier | Oui |
| `/reglages` | Équipes, modules, parrainage, compte | Oui |
| `/admin` | Administration | Super-administrateur |
| `/o/<jeton>` | Saisie du parent | Jeton du lien |
| `/invitation/<jeton>` | Parcours parrainé | Non |
| `/decouvrir` | Parcours grand public | Non |
| `/i/<jeton>` | Invitation d'un co-coach | Non |
| `/installer` | Création du premier administrateur, une seule fois | Code d'installation |
| `/confidentialite` | Confidentialité et conditions | Non |

La navigation n'utilise pas de bibliothèque : `usePath` dans `src/ui.tsx` s'appuie sur l'historique du navigateur.
Le Worker sert `index.html` pour toute adresse inconnue (`not_found_handling = "single-page-application"`).

## API

Toutes les routes sont déclarées dans `worker/index.ts` par `route(méthode, chemin, niveau, fonction)`.
Trois niveaux : `public`, `user` (session requise), `admin` (super-administrateur).

| Famille | Routes | Niveau |
|---|---|---|
| Installation, session | `/api/setup*`, `/api/login`, `/api/logout`, `/api/password`, `/api/me` | public / user |
| Équipes | `/api/teams`, `/api/teams/:id` (+ `home`, `members`, `export`, `matches`, `analysis`, `trainings`, `objectives`, `notes`) | user |
| Rencontres | `/api/matches/:id` (+ `events`, `observers`), `/api/observers/:id` | user |
| Saisie du parent | `/api/observe/:token`, `/api/observe/:token/events` | public (jeton) |
| Séances, cahier, ateliers | `/api/trainings/:id`, `/api/objectives/:id`, `/api/notes/:id`, `/api/drills` | user |
| Invitations, parrainage | `/api/invitations*`, `/api/invite/:token*`, `/api/ref/:token`, `/api/referrals`, `/api/sponsorships/:id/renew` | selon le cas |
| Inscription, adhésion | `/api/signup`, `/api/membership/*` | public / user |
| Mesure du parcours | `/api/track` | public |
| Administration | `/api/admin/*` | admin |

### Garde-fous communs (fin de `worker/index.ts`)

- Toute écriture doit être du JSON (`content-type: application/json`) et venir de la même origine : cela bloque les appels d'un autre site.
- Corps limité à 400 000 caractères.
- La session est lue dans un cookie `managy_s` (`HttpOnly`, `SameSite=Lax`, `Secure` en HTTPS). Le jeton est stocké haché.
- Une erreur prévue renvoie `{ "error": "phrase lisible" }` avec le bon code. Une erreur imprévue renvoie un message neutre et s'inscrit dans les journaux.

### Autorisations

- `membership(env, user, teamId)` dans `worker/lib.ts` : refuse tout accès à une équipe dont l'utilisateur n'est pas membre. **Le super-administrateur n'y échappe pas.**
- `matchAccess` : vérifie l'accès à l'équipe de la rencontre avant toute lecture ou écriture.
- `requireOpen` : refuse la création d'un match quand aucun coach principal de l'équipe n'a d'accès en cours (essai terminé, adhésion échue).
- `accessOf` : calcule la situation d'un compte (essai, adhérent, échu, arrêté) et ce qu'il peut faire.

## Flux de données

### Saisie d'un match

1. Le coach crée un lien : le serveur enregistre l'empreinte d'un jeton aléatoire, limité à une rencontre, une mission et 48 heures.
2. Le parent ouvre `/o/<jeton>`. `Engine` (`src/observer/store.ts`) charge l'état du serveur et le fusionne avec ce qui est gardé sur le téléphone.
3. Chaque geste devient un événement avec **un identifiant créé sur le téléphone**, écrit dans IndexedDB, puis ajouté à une file d'envoi.
4. La file part par lots de 200 vers `/api/observe/<jeton>/events`. Elle repart au retour du réseau, toutes les 20 secondes et quand la page redevient visible.
5. Le serveur (`ingest`) ignore un événement déjà reçu (même identifiant, version pas plus récente), refuse un identifiant déjà utilisé par un autre match, et calcule la zone et les buts attendus avec le modèle en vigueur.
6. Une suppression est un événement marqué `deleted` : rien n'est effacé, les lectures l'ignorent.

Conséquences à préserver : aucune perte hors connexion, aucun doublon, deux coachs voient les mêmes données.

### Lecture et analyse

Les statistiques ne sont **jamais stockées** : elles sont recalculées à chaque lecture depuis les événements bruts (`loadEvents` puis `matchStats`).
La table `match_analyses` existe mais n'est pas utilisée.

### Parcours d'acquisition

`/api/ref/<jeton>` valide le lien du parrain. Le questionnaire et la présentation tournent dans le navigateur. `/api/signup` crée le compte, l'équipe, le match d'exemple, et attache le parrainage **côté serveur**.
Chaque étape envoie un comptage anonyme à `/api/track`.

## Base de données

Schéma dans `migrations/`. Trois migrations appliquées en production : `0001_init`, `0002_parrainage`, `0003_appreciation`.

| Domaine | Tables |
|---|---|
| Comptes | `users`, `sessions`, `memberships`, `sponsorships`, `trial_matches` |
| Équipes | `teams`, `seasons`, `team_memberships`, `feature_flags` |
| Rencontres | `matches`, `observer_sessions` |
| Événements bruts | `shot_events`, `score_events`, `territory_events`, `clock_events` |
| Pédagogie | `training_sessions`, `training_objectives`, `coach_notes` |
| Modèle et règles | `xg_models`, `diagnostic_rules`, `settings` |
| Acquisition | `invitations`, `events` |
| Sécurité, suivi | `rate_limits`, `audit_logs` |
| Prévues, inutilisées | `match_analyses`, `drill_library` |

Points à connaître :
- `matches.demo = 1` : match d'exemple, exclu des analyses et du décompte de l'essai.
- `matches.review` : appréciation du coach, en JSON `{ poste: [observations] }`.
- `teams.is_demo`, `users.is_demo` : équipe de démonstration, exclue des indicateurs de l'administration.
- `settings` : seuils du diagnostic, empreinte du code adhérent, limite de filleuls, exigence du code.
- Les dates sont des nombres de millisecondes ; les jours de match sont des textes `AAAA-MM-JJ`.
- Il n'y a pas de clé étrangère déclarée : la cohérence est tenue par le code (`wipeTeam`, suppression de match, suppression de compte).

## Hors ligne et PWA

- `public/sw.js` : la page est demandée au réseau d'abord, avec la coquille en cache en secours ; les fichiers statiques sont servis depuis le cache puis rafraîchis. **L'API n'est jamais mise en cache.**
- Après le premier chargement, `main.tsx` confie au service worker la liste des fichiers déjà chargés, pour que la page se rouvre sans réseau.
- Changer le nom du cache (`CACHE` dans `sw.js`) force le renouvellement chez tous les utilisateurs.
- La première ouverture d'un lien d'observation demande du réseau.

## Dépendances à surveiller

- **Cloudflare** : seul hébergeur. L'application utilise des fonctions standard (Workers, fichiers statiques, D1) et du SQL SQLite ordinaire, ce qui limite l'enfermement.
- **Aucun modèle d'IA** n'intervient dans le fonctionnement. Les huit visuels de la page de présentation ont été générés une fois ; ce sont de simples fichiers.
- **Recharts** est la dépendance la plus lourde (environ 130 Ko compressés), isolée dans l'analyse automatique.

## Limites connues de l'architecture

- Pas de clés étrangères ni de transactions longues : une suppression interrompue pourrait laisser des lignes orphelines.
- La limitation de requêtes par adresse réseau utilise `cf-connecting-ip` ; en local, toutes les requêtes partagent la clé `local`.
- Deux parents sur le même match utilisent chacun l'horloge de leur téléphone.
- Recalculer les statistiques à chaque lecture est simple et sûr, mais deviendra coûteux pour une équipe avec des centaines de matchs.
