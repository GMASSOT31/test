# QUIZy — recette, tests et prévention des régressions

Comment une modification est vérifiée avant d'arriver en ligne. Les commandes de publication sont dans
[INFRASTRUCTURE.md](INFRASTRUCTURE.md) §6 ; les rôles dans [AGENTS.md](../AGENTS.md) §4.

## 1. Le circuit développement → recette → production

| Étape | Qui | Ce qui est vérifié | Preuve attendue |
|---|---|---|---|
| 1. Développement | agent de la session | suite du parcours touché, suite complète, vrai moteur Workers en local si le serveur change, captures 320 et 390 px + ordinateur si l'écran change | résultats dans la PR, comparés à ceux de `main` |
| 2. Recette indépendante | rôle « Fify » | relecture de la PR, essais par l'écran, tentatives de contournement (droits, cloisonnement, données altérées) | retours écrits ; un retour bloquant se corrige sur la même PR |
| 3. Essais sur vrais téléphones | propriétaire | iPhone (Safari, appli installée) et Android ; lecteurs d'écran si l'écran change | accord explicite (« Ship it ») |
| 4. Fusion | propriétaire, ou agent mandaté | `main` à jour intégré, suites relancées | PR fusionnée |
| 5. Production | propriétaire, ou agent mandaté | workflow « Publier QUIZy » vert, pages publiques contrôlées sans compte réel | version notée dans [HANDOVER.md](HANDOVER.md) |

Il n'y a **pas d'environnement de recette en ligne** ni d'intégration continue sur les PR : la recette repose sur les suites
locales, le vrai moteur Workers en local (`wrangler dev`) et la relecture. **Aucun test ne touche la production ni un vrai compte.**
Une fonction nouvelle est livrée **coupée par défaut**, ce qui permet de publier le code puis de l'essayer en petit comité.

## 2. Commandes

```bash
cd cloudflare && npm ci                                   # dépendances (Wrangler 4, Mermaid pour la suite 34)
node build.cjs                                            # construction seule → public/ + src/*.gen.js
cd .. && node tests/run-all.cjs                           # toutes les suites, cible Cloudflare
QUIZY_TARGET=cloudflare node tests/49-partage-sms.js      # une seule suite (QUIZY_CAPTURES=<dossier> : enregistre des captures)
cd cloudflare && npx wrangler dev                         # site local, base locale vide → /installer (INSTALL_CODE dans .dev.vars)
```

- Tests : Node + Playwright + Chromium (préinstallés dans les sessions cloud ; sinon `npx playwright install chromium`).
- **Piège nº 1** : lancée seule, une suite vise l'**ancienne version Apps Script** si `QUIZY_TARGET=cloudflare` n'est pas
  défini (`tests/harness.js`), ce qui produit de faux échecs. `run-all.cjs` définit la variable lui-même.
- **Piège nº 2** : lancer les suites **l'une après l'autre**. En parallèle, deux suites peuvent choisir le même port
  (`EADDRINUSE`) ou régénérer `public/` en même temps ; une suite peut alors s'arrêter sans résultat alors qu'elle passe seule.
- **Piège nº 3** : `node cloudflare/landing/test.cjs` **régénère des captures versionnées** (`cloudflare/landing/*.png`).
  Les restaurer (`git checkout -- cloudflare/landing`) si elles ne font pas partie du travail.
- Une suite affiche `OK` ou `ECHEC` par contrôle, puis « N contrôles, M échec(s) ». `run-all.cjs` sort avec le code 1 s'il
  reste un échec. La suite complète dure plusieurs minutes (durée exacte non relevée).

## 3. Le harnais (`tests/harness.js`)

- `makeWorldCf(initial, { timeZone, env, now, horsPilote })` : un monde complet — vrai cœur (`src/core.js` + application
  construite), SQLite en mémoire, serveur HTTP local servant les vraies routes. Outils : `w.run(fn, …args)` (lève en cas
  d'erreur), `w.try(…)`, `w.props()`, `w.sql`, `w.advance(ms)` / `w.now()` (horloge faussée), `w.relireLivre()`,
  `w.servir()`, `w.core`, `w.ctx`.
- `install(ctx, world, { profils, installation, auto })` branche une page Playwright sur ce monde ; `page(nom)`, `login()`,
  `startLesson()`, `answerCurrent()`, `finishSession()` pilotent la page élève. Comptes fictifs fournis : `ADM`, `LEO`…
- `horsPilote: true` recompile le cœur **hors du dépôt** avec `SHARE_PILOT = false`, pour tester les règles entre familles de
  l'envoi par SMS. **Dans le harnais seulement** : le code livré garde le verrou.
- Une suite dont la première ligne est `// cible: cloudflare` ne tourne que pour Cloudflare. Les suites de séance utilisent une
  horloge de journée fournie par le harnais (les rappels dépendent de l'heure de Paris).
- Données : toujours **fictives et en mémoire**. Les réponses d'IA, le presse-papiers et le temps sont simulés.

## 4. Les suites (`tests/NN-*.js`)

Au 31 décembre 2026 : **46 suites, 1 401 contrôles**. Les numéros manquants (10, 18, 20, 42) n'existent pas ; le numéro 39 est
porté par deux suites.

| Suites | Domaine |
|---|---|
| 01, 03, 09, 45 | Comptes, connexion élève, pannes de réseau pendant la connexion et la séance |
| 02, 12, 13, 14, 43, 44 | Révision espacée côté serveur, séances, passage automatique, « Mes progrès », horaires des rappels, mode immersif et indices |
| 04, 07, 08, 11, 26, 27, 34 | Espace parents : onglets, éditeur, suivi, modification des questions, familles, création avec une IA, diagrammes du parcours |
| 05, 16, 21 | Bannière, affichage téléphone, largeurs 320 / 375 / 390 / 768 |
| 06, 17, 22, 23, 24, 37 | Leçons fournies : corrigés acceptés (musique, anglais, histoire, technologie, physique-chimie, poker) |
| 15, 19 | Flashcards générées et libres |
| 25, 33 | Familles et partage des leçons entre familles |
| 28, 29, 30, 31 | Export, import, fuseau Europe/Paris, bout en bout sur le vrai moteur Workers en local (`wrangler dev`) |
| 32, 36 | Profils « Qui es-tu ? », installation en appli |
| 35 | Questions de synthèse |
| 38 | Quiz sur invitation (« orphelins ») |
| 39 (deux suites), 46 | Disciplines ; images des questions et leur nettoyage automatique |
| 40, 41 | Lecture à voix haute ; quiz en cours vu par le parent |
| 47, 48, 49 | QUIZy Enquête ; Fil ; envoi par SMS (recette A1 à A15 du cahier des charges, verrou du pilote) |

La correspondance parcours → suites est dans le tableau de [ARCHITECTURE.md](ARCHITECTURE.md) §7.

### Recettes dédiées, hors de `run-all.cjs`

| Commande | Ce qu'elle vérifie | Détail |
|---|---|---|
| `node cloudflare/recette.cjs normal`, puis `quota`, puis `repair` (et `QUIZY_STANDALONE=1 … quota`) | « Préparer un contrôle » : contrat `quizy-1`, réparations, contrôle blanc, preuves par notion, cloisonnement, persistance | [cloudflare/recette/README.md](../cloudflare/recette/README.md) |
| `node cloudflare/landing/test.cjs` (`AXE=<chemin de axe.min.js>` pour l'accessibilité) | Page `/bienvenue` et admission : variantes, compteurs, file, codes individuels | [cloudflare/landing/README.md](../cloudflare/landing/README.md) |
| `node cloudflare/recette/repli.cjs <chemin absolu du repli>/cloudflare` | Le repli protégé masque les préparations | [INFRASTRUCTURE.md](INFRASTRUCTURE.md) §7 |
| `node cloudflare/recette/lecture-production.cjs` | Lecture publique du site en ligne après publication : pages et fichiers statiques seulement, aucune authentification | à lancer d'une machine qui joint le site |

Les lancer **successivement** : elles reconstruisent `public/`.

## 5. Anomalies connues des tests

- **Suite 33 (`33-partage-familles`) : 7 échecs présents sur `main`** depuis la PR nº 77 (réorganisation de l'onglet Leçons,
  13 décembre 2026). Ils portent sur la présentation de la bibliothèque : « administrateur : 4 parties… », « téléphone :
  toutes les parties repliées », « nombre de leçons de chaque partie : 0, 13, 1, 0 », « boutons de partie : 48 px… »,
  « famille : 3 parties… Leçons fournies : 2 », « Dupont : Mes leçons 1, Leçons fournies 1 », « ordinateur : parties
  ouvertes par défaut ». **La suite n'a pas été adaptée au nouvel écran** ; il n'est pas établi si l'écran ou la suite a
  raison. Tant que ce n'est pas tranché, « vert » signifie : **45 suites vertes sur 46 et exactement ces 7 échecs**. Référence
  d'avant : `cloudflare/recette/avant-33.txt`.
- Les suites 26 et 35 se sont chacune arrêtées une fois sans résultat lors d'un lancement en parallèle (piège nº 2) ; seules,
  elles passent (37 et 34 contrôles).
- Les suites 09, 28 et 31 ont connu des échecs intermittents pendant le lot « Préparer un contrôle » ; elles passaient sur
  la dernière exécution. La suite 31 a besoin d'un dossier de configuration Wrangler inscriptible.

## 6. Avant de livrer : liste de contrôle

1. `git fetch origin main` puis intégrer `main` ; reconstruire.
2. Suite du parcours touché, puis `node tests/run-all.cjs` ; comparer aux résultats de `main` (§5).
3. Recettes dédiées si le lot touche « Préparer un contrôle », Bienvenue ou l'admission.
4. Si le serveur ou les routes changent : parcours complet sur `wrangler dev` avec des données fictives (en-têtes, droits,
   coupure de réseau, relecture après rechargement, expiration).
5. Si une règle de droits change : essayer de la **contourner** (donnée injectée directement dans la base de test, sauvegarde
   altérée importée, lien falsifié) et retirer une à une les protections pour vérifier qu'un test échoue bien.
6. Si l'écran change : captures à 320 et 390 px et sur ordinateur ; aucune action hors écran, aucun bouton utile caché par la barre du bas (suite 21).
7. Vérifier que les données existantes restent lisibles : pas de migration, pas de changement de format
   ([BUSINESS_RULES.md](BUSINESS_RULES.md) §10).
8. Écrire dans la PR ce qui **n'a pas** été vérifié.

## 7. Ce que les tests automatiques ne couvrent pas

- iPhone et Android **physiques** : Safari, appli installée, clavier, menu de partage, presse-papiers, ouverture de Messages
  avec un texte prérempli (essais T1 à T6 du cahier de l'envoi par SMS, **non faits** au 31 décembre 2026).
- VoiceOver et TalkBack (axe-core n'a été lancé que sur la page Bienvenue).
- WebKit : son téléchargement était refusé dans les sessions ; tout est testé sous Chromium.
- La charge, les quotas Cloudflare et le comportement de la base réelle.
- Le contenu produit par une IA réelle : seule la lecture de réponses simulées est testée.
- L'effet pédagogique : aucun essai comparatif n'a été mené (protocole proposé dans `cloudflare/recette/README.md`).

## 8. Après une publication

Workflow « Publier QUIZy » vert (il compare lui-même les pages servies à la construction et contrôle la fermeture du Fil),
puis `/` et `/parents` en 200, fichiers touchés à jour, en-tête `X-Quizy-Version`. Aucune connexion avec un vrai compte.
Pour regarder `/bienvenue` sans compter une visite, forcer la variante : `?v=1` à `?v=4`.
Noter la version et les contrôles dans [HANDOVER.md](HANDOVER.md).
