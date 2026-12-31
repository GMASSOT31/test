# MANAGy — consignes permanentes pour tout agent ou développeur

Ce fichier est le point d'entrée. Il vaut pour n'importe quel agent (Codex, Claude Code ou autre) et pour un développeur humain.
Rien ici ne dépend de la mémoire d'une conversation : tout ce qu'il faut savoir est dans ce dossier.

MANAGy est une application web (PWA) d'analyse de match et d'aide à la décision pédagogique pour les entraîneurs de football amateur.
Un parent relève les tirs depuis son téléphone ; le coach lit une analyse et en tire ses entraînements.

## Ordre de lecture

| Besoin | Document |
|---|---|
| Où en est le projet, quoi faire ensuite | [HANDOVER.md](HANDOVER.md) |
| Comment le code est organisé | [ARCHITECTURE.md](ARCHITECTURE.md) |
| Ce que le produit doit faire, et ne jamais faire | [BUSINESS_RULES.md](BUSINESS_RULES.md) |
| Hébergement, base, secrets, mise en ligne | [INFRASTRUCTURE.md](INFRASTRUCTURE.md) |
| Pourquoi c'est fait ainsi, et ce qui a été écarté | [DECISIONS.md](DECISIONS.md) |
| Tester et éviter les régressions | [TESTING.md](TESTING.md) |

Le dépôt contient aussi QUIZy (dossier `cloudflare/`, documentation à la racine : `AGENTS.md`, `CLAUDE.md`, `docs/`).
MANAGy et QUIZy ne partagent ni fichier, ni Worker, ni base. Ne pas toucher à l'un en travaillant sur l'autre.

## Le propriétaire et sa façon de travailler

- Le propriétaire est Gabriel (« Gaby »), fondateur de GY Studio. Il décide du produit ; il n'est pas développeur.
- Il travaille **depuis son téléphone**, souvent en dictée vocale : ses messages peuvent contenir des mots déformés. En cas de doute sur un mot, dire ce qu'on a compris plutôt que deviner en silence.
- Répondre **en français**, en phrases simples, sans jargon technique.
- Une question au propriétaire propose **au moins deux options**, avec une recommandation.
- Il attend de l'autonomie : branche, code, tests, commit, push, vérification. Ne le solliciter que pour une décision de produit, une action irréversible, un accès ou un engagement financier.
- Pour un changement d'ergonomie visible, il veut **voir avant de publier** : une capture d'écran réelle ou une simulation. Il valide ensuite d'un mot (« ship en prod »).
- Lui dire franchement ce qui n'a pas été vérifié (par exemple : « testé sur un navigateur au format téléphone, pas sur un vrai iPhone »).

## Règles absolues

1. **Aucun secret** (jeton, mot de passe, code, numéro de téléphone) dans le code, les commits, la documentation ou la conversation. Les secrets vivent uniquement chez Cloudflare. Ne jamais demander au propriétaire d'en coller un dans la conversation.
2. **Aucune modification de données réelles sans accord explicite** : comptes, équipes, matchs, adhésions en production.
3. **Aucune mise en ligne sans validation du propriétaire.** Voir le circuit plus bas.
4. **Aucune donnée de joueur** : ni nom, ni photo, ni donnée médicale, ni note individuelle. MANAGy est utilisé pour des équipes de mineurs.
5. **Ne jamais présenter les chiffres comme scientifiques.** Les buts attendus et les points attendus sont des estimations d'un modèle simplifié. Voir [BUSINESS_RULES.md](BUSINESS_RULES.md).
6. **Ne pas annoncer d'intelligence artificielle là où il n'y en a pas.** Le diagnostic repose sur des règles fixes.
7. **Ne rien copier d'un jeu vidéo ou d'une marque** : l'inspiration visuelle est libre, la reproduction ne l'est pas.
8. Toute autorisation se vérifie **côté serveur**, jamais seulement dans l'interface.

## Philosophie FESE

Tout ce qui est livré doit être **F**rictionless, **E**sthétique, **S**imple, **É**vident. Les retours du propriétaire ont précisé ce que cela veut dire ici :

| Principe | Ce que le propriétaire a demandé, concrètement |
|---|---|
| Frictionless | Un parent doit relever un tir sans explication. Aucun compte, aucun téléchargement, aucun dialogue de confirmation pour un geste ordinaire. Le moins de touchers possible. |
| Esthétique | Univers sombre et sportif, formes arrondies, lueur verte discrète, titres en capitales italiques. Jamais agressif : pas de grand aplat de couleur vive, pas d'écran saturé. |
| Simple | Un écran, une décision. L'accueil du coach ne propose que trois choix. Les chiffres vont dans « Analyser », pas à l'accueil. Une fonction secondaire devient un module ou sort de l'écran. |
| Évident | Des mots de tous les jours (« Arrêté par le gardien », pas « tir cadré »). Un pictogramme par choix. La consigne utile au bon moment, à l'endroit où l'on regarde. « Une mère qui ne connaît rien au foot doit presque pouvoir l'utiliser. » |

Deux règles pratiques en découlent :
- **Le terrain est l'information principale** de la saisie : rien ne doit le réduire.
- Avant d'ajouter un élément à un écran, se demander ce qu'on peut retirer.

## Circuit développement → recette → production

| Étape | Ce qui se passe | État pour MANAGy |
|---|---|---|
| Développement | Une branche par tâche, code et tests en local (`npm test`, `npm run e2e`). Rien n'écrit en production. | En place |
| Recette | Vérification par quelqu'un d'autre que l'auteur, avant publication. | **Partielle** : le propriétaire valide sur capture d'écran ou simulation. Il n'existe ni environnement de recette en ligne, ni relecture indépendante de la PR. |
| Production | `npm run deploy`, à la main, après accord du propriétaire. | En place, mais sans garde-fou automatique |

À respecter tant que la recette en ligne n'existe pas :
- ne publier qu'après accord explicite du propriétaire, obtenu sur un rendu réel ;
- ne publier qu'un code dont les tests passent, depuis une branche poussée ;
- vérifier en ligne après publication, sans utiliser de compte réel ;
- noter la version publiée dans [HANDOVER.md](HANDOVER.md).

Le circuit complet à mettre en place est décrit dans [INFRASTRUCTURE.md](INFRASTRUCTURE.md) (section « Circuit cible »). QUIZy, dans le même dépôt, en a déjà un : s'en inspirer.

## Méthode de travail

- Partir de la branche à jour, créer une branche dédiée, ne jamais forcer un push sur la branche d'un autre.
- Commits et PR en français, sans secret ni donnée personnelle.
- Trois couches à garder séparées : moteur statistique, moteur pédagogique, présentation (voir [ARCHITECTURE.md](ARCHITECTURE.md)).
- Une valeur commerciale ou une règle de l'offre ne s'écrit qu'à un seul endroit : `shared/offer.ts`.
- Une fonction n'est pas finie si elle ne marche que visuellement : elle doit avoir son test.
- Quand une règle métier, la base, l'hébergement ou la mise en ligne change, mettre à jour le document concerné **dans la même PR**.
- À chaque fin de chantier, mettre à jour [HANDOVER.md](HANDOVER.md) : dernier commit, version en ligne, tests, prochaine action.
- Une décision nouvelle s'ajoute à [DECISIONS.md](DECISIONS.md), avec sa raison et ce qui a été écarté.

## Vocabulaire du produit

| Mot | Sens |
|---|---|
| Coach, co-coach | Entraîneur principal d'une équipe ; second entraîneur invité dans l'équipe |
| Parent, observateur | Personne qui relève un match avec un lien, sans compte |
| Buts attendus (xG) | Probabilité estimée qu'un tir devienne un but |
| Points attendus (XP) | Points qu'une équipe pouvait espérer au vu des occasions des deux équipes |
| Territoire | Part du temps de jeu renseigné passée dans le camp adverse |
| Boucle XP | Observer, analyser, orienter, mesurer, puis recommencer |
| Adhérent, filleul, parrain | Compte dont l'adhésion est en cours ; compte invité par un adhérent ; cet adhérent |
| Expérimentation | Les cinq premiers matchs analysés, gratuits |
| Appréciation | Regard du coach sur un match, poste par poste, en questions fermées |
