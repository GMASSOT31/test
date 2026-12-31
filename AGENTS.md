# QUIZy — consignes permanentes pour tout agent de développement

Point d'entrée unique du dépôt, **indépendant du modèle et de l'outil** (Claude Code, Codex ou autre). Un agent qui arrive sans
aucune mémoire des échanges précédents doit pouvoir reprendre le projet avec ce fichier et les documents qu'il indique.
Chaque information n'existe qu'à **un seul endroit** : ce fichier renvoie, il ne recopie pas.

QUIZy est une application de révision scolaire (page élève + espace parents) fondée sur la révision espacée. Elle tourne sur
Cloudflare Workers ; son code est dans `cloudflare/`. Dépôt : `GMASSOT31/test` (le nom du dépôt est historique).

## 1. Carte de la documentation

| Document | Contenu | À lire |
|---|---|---|
| `AGENTS.md` (ce fichier) | Consignes permanentes, conventions, méthode de travail | Toujours, en entier |
| [docs/HANDOVER.md](docs/HANDOVER.md) | État actuel, travaux en cours, anomalies connues, prochaines étapes | Toujours, en début de session |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Architecture technique, construction, dépendances, flux de données, parcours écran → serveur → données | Avant de modifier le code |
| [docs/BUSINESS_RULES.md](docs/BUSINESS_RULES.md) | Logique métier et pédagogique, règles fonctionnelles, exceptions, invariants (§10) | Avant de toucher à un comportement |
| [docs/INFRASTRUCTURE.md](docs/INFRASTRUCTURE.md) | Hébergement, base de données, environnements, secrets (noms seuls), publication, retour arrière | Avant toute publication ou diagnostic en ligne |
| [docs/TESTING.md](docs/TESTING.md) | Circuit développement → recette → production, suites de tests, recettes, pièges | Avant de livrer |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Décisions historiques, justifications, solutions écartées | Avant de proposer un changement de fond |

Annexes historiques, à consulter seulement au besoin : [docs/PARCOURS-V3.md](docs/PARCOURS-V3.md) (genèse de la révision espacée),
[docs/MIGRATION-CLOUDFLARE.md](docs/MIGRATION-CLOUDFLARE.md) (transfert d'Apps Script vers Cloudflare, novembre 2026),
[cloudflare/recette/README.md](cloudflare/recette/README.md) (lot « Préparer un contrôle »),
[cloudflare/landing/README.md](cloudflare/landing/README.md) (page Bienvenue et admission).
`CLAUDE.md` ne contient qu'un renvoi vers ce fichier.

## 2. Consignes du propriétaire (toujours valables)

1. Répondre en **français**. Commits, PR et documentation en français.
2. Être **autonome** : branche, code, tests, commit, push, PR. La fusion, la publication et la vérification en ligne se font
   quand le propriétaire les a demandées ou validées (voir §4).
3. Le propriétaire travaille **depuis son téléphone** : une question = un choix entre au moins deux options, jamais une question ouverte.
   Ne demander son intervention que pour un accès ou une validation indispensable.
4. **Jamais** de jeton, mot de passe ou secret demandé, écrit ou recopié dans le chat, le code, les commits, la documentation ou
   les journaux. Les secrets ne sont cités que par leur nom ([docs/INFRASTRUCTURE.md](docs/INFRASTRUCTURE.md) §5).
5. **Ne supprimer ni modifier aucune donnée réelle sans accord explicite** (comptes, leçons, progressions en production).
   Ne jamais se connecter avec un vrai compte pour tester. Les essais se font sur des données fictives, en local.
6. On ne travaille **que sur QUIZy Cloudflare** (`cloudflare/`). `apps-script/` est l'ancienne version, **figée** : ne pas la
   modifier, ne pas la publier, ne jamais la désactiver ni la rediriger (elle reste en ligne). `cartes/` : anciennes pages
   statiques, ne pas toucher. Le dépôt `GMASSOT31/quizy` est un prototype : ne pas l'utiliser.
7. Les autres éléments du compte Cloudflare et les projets Supabase du compte n'ont **aucun rapport avec QUIZy** : ne pas y toucher.
8. Aucune donnée personnelle (nom, adresse, élève réel) dans les commits, la documentation, les tests ou les requêtes vers
   des services extérieurs. Le dépôt est **public** (voir [docs/INFRASTRUCTURE.md](docs/INFRASTRUCTURE.md) §1).

## 3. FESE : la philosophie du produit

Toute proposition, d'écran comme de code, se juge sur quatre critères :

- **Frictionless** : le moins d'étapes, de saisies et de décisions possible ; rien à installer ni à configurer pour l'enfant.
- **Esthétique** : soigné, cohérent avec l'identité QUIZy (`cloudflare/theme/`), lisible sur un téléphone de 320 px de large.
- **Simple** : une action principale par écran ; pas d'option qui ne sert qu'à quelques-uns ; la solution technique la plus petite qui tient.
- **Évident** : l'utilisateur comprend sans explication ; les mots sont ceux d'un parent et d'un enfant, jamais ceux du code.

Conséquences pratiques déjà appliquées : tout se pilote depuis un téléphone ; une carte de leçon ne propose qu'une action ;
les fonctions nouvelles arrivent **coupées par défaut** et s'activent d'un seul réglage ; aucune dépendance à un service payant.

## 4. Rôles et circuit développement → recette → production

| Rôle | Qui | Ce qu'il décide ou fait |
|---|---|---|
| Propriétaire | Gaby (compte GitHub `GMASSOT31`) | Donne le « Ship it », valide le périmètre, fusionne ou fait fusionner, autorise la publication |
| Maquettes | « Tim » | Fournit la maquette et parfois le cahier des charges joints à la demande |
| Développement | l'agent de la session (appelé « Dennis » dans certaines demandes) | Branche, code, tests, PR, rapport |
| Recette indépendante | « Fify » | Relit et essaie la PR sans dépendre de l'agent qui l'a écrite ; ses retours sont bloquants |

Ces prénoms sont ceux employés dans les demandes ; **qui ou quoi se trouve derrière « Tim », « Fify » et « Dennis » n'est pas
documenté** (personnes ou autres agents). S'en tenir au rôle.

Le circuit, à préserver :

1. **Développement** — branche dédiée depuis `main` à jour, essais locaux sur données fictives, PR vers `main`.
2. **Recette** — recette indépendante de la PR, puis essais sur de vrais téléphones quand l'écran change. L'agent qui a
   développé ne fusionne pas et ne publie pas avant cette recette, sauf consigne explicite contraire.
3. **Production** — après fusion sur `main`, avance en fast-forward de la branche `publication-quizy`. Rien d'autre ne publie.

Il n'existe **pas d'environnement intermédiaire en ligne** : la recette se fait en local et sur la PR. Détail des commandes et
des contrôles : [docs/TESTING.md](docs/TESTING.md) ; procédure de publication : [docs/INFRASTRUCTURE.md](docs/INFRASTRUCTURE.md) §6.

## 5. Garde-fous : ce qui ne se fait jamais sans accord explicite

- `wrangler deploy`, `wrangler dev --remote`, `wrangler versions upload` : tout déploiement agit **immédiatement sur les vraies données**.
- Pousser sur `publication-quizy` autre chose qu'un `main` déjà fusionné, testé et validé ; tout `push --force`.
- Import (`/setup/import`) en production : il **remplace toutes les données**.
- Lever le verrou du pilote d'envoi par SMS (`SHARE_PILOT`) ou ouvrir une fonction coupée par défaut à d'autres familles.
- Fusionner ou réintroduire une solution écartée ([docs/DECISIONS.md](docs/DECISIONS.md), section « Solutions écartées »).
- Désactiver, ignorer ou assouplir un test pour obtenir un résultat vert.
- Créer un jeton, un domaine, un abonnement ou tout service payant.

Si un contrôle important échoue ou si le périmètre change en cours de route : **le rapporter sans contourner**.

## 6. Méthode de travail

- **Avant de commencer** : `git status -sb`, `git fetch origin main`, lire [docs/HANDOVER.md](docs/HANDOVER.md). Une tâche en
  cours se reprend sur sa branche ; une nouvelle demande part d'une branche neuve créée depuis `origin/main`.
- **Une branche dédiée par tâche.** Jamais de travail direct sur `main`.
- **Tester par le point d'entrée de l'utilisateur** (l'écran, pas seulement la fonction) et dire ce qui n'a pas pu être vérifié.
- **Avant la fusion** : intégrer le dernier `main`, reconstruire, relancer la suite du parcours concerné puis la suite complète,
  et comparer les échecs à ceux de `main` ([docs/TESTING.md](docs/TESTING.md)).
- **Une PR ciblée** vers `main`, qui décrit : ce qui change pour l'utilisateur, les fichiers, les tests lancés et leurs résultats,
  les risques, ce qui n'est pas vérifié. Pas de PR sans demande.
- **Rapport de fin de tâche** : SHA, état de la PR et des tests, aperçu ou captures (320 et 390 px, ordinateur), liste des
  fichiers, risques, points non vérifiés (téléphones physiques, lecteurs d'écran, quotas).
- **Compatibilité des données** : pas de migration sans demande. Les nouveautés ajoutent des champs ou des clés ; elles ne
  changent pas le format des enregistrements existants (invariants : [docs/BUSINESS_RULES.md](docs/BUSINESS_RULES.md) §10).

## 7. Coopération entre agents

- Préserver le travail des autres : ne pas écraser, annuler ni reformater une branche ou un fichier en cours ; en cas de
  conflit, intégrer les deux intentions, sinon demander au propriétaire. Jamais de `push --force` sur la branche d'un autre.
- **Un seul déploiement à la fois**, uniquement par `publication-quizy`, en attendant le résultat du workflow.
- À chaque passation, consigner dans [docs/HANDOVER.md](docs/HANDOVER.md) (ou dans la PR ouverte) : branche, dernier commit, PR,
  tests, état en production, prochaine action.

## 8. Tenir cette documentation à jour

Une modification n'est terminée que lorsque le document concerné est à jour, dans la même PR :

| Ce qui change | Document à mettre à jour |
|---|---|
| Règle métier, limite, parcours pédagogique, format d'une donnée | `docs/BUSINESS_RULES.md` |
| Fichier, route, fonction serveur, table, construction | `docs/ARCHITECTURE.md` |
| Hébergement, secret, environnement, publication, retour arrière | `docs/INFRASTRUCTURE.md` |
| Suite de tests, commande, recette, anomalie de test | `docs/TESTING.md` |
| Choix structurant, option refusée par le propriétaire | `docs/DECISIONS.md` |
| État, PR, version en ligne, travail en cours | `docs/HANDOVER.md` |
| Consigne permanente, rôle, méthode | `AGENTS.md` |

Ne pas créer d'autre fichier de consignes ; ne pas recopier un document dans un autre ; signaler explicitement, par
« non vérifié » ou « incertain », ce qui n'a pas été contrôlé.
