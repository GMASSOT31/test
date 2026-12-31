# MANAGy — passation

Mis à jour le 31 décembre 2026. À tenir à jour à chaque fin de chantier.

## État en une minute

| | |
|---|---|
| Produit | En ligne et fonctionnel : https://managy.gabriel-massot31.workers.dev |
| Dernier commit applicatif | `4cdc0d3` (8 décembre 2026), branche `claude/managy-specs-id5ba3` |
| Version en ligne | `df2488b5-d448-4296-8739-03ba4fd35f19`, à 100 %, publiée depuis `4cdc0d3` |
| Base | D1 `managy`, migrations `0001` à `0003` appliquées, aucune en attente |
| Tests | Types sans erreur, 36 tests unitaires, 186 contrôles de bout en bout (relancés le 31 décembre) |
| Travaux en cours | Aucun. Rien n'est à moitié fait |
| PR ouverte | Celle de cette documentation, vers `claude/managy-specs-id5ba3`. Le code lui-même n'a jamais eu de PR |
| Utilisation réelle | Inconnue aujourd'hui. Le 6 décembre : 3 comptes. Le propriétaire a créé le compte administrateur et l'équipe de démonstration « FC Démo U14 » |

## Ce qui existe

| Domaine | Contenu | Détail |
|---|---|---|
| Saisie par un parent | Lien sans compte, camp du ballon, tir en deux gestes, vue agrandie, coups de pied arrêtés, pictogrammes, hors ligne, plein soleil | [BUSINESS_RULES.md](BUSINESS_RULES.md) §4 |
| Statistiques | Buts attendus versionnés, points attendus, territoire, carte des tirs | §5 |
| Diagnostic automatique | 11 règles, solidité, explications | §6 |
| Appréciation par poste | 6 postes, 43 observations, 28 ateliers ciblés | §7 |
| Planification | Axes, 24 ateliers, séances, boucle de progression, cahier, objectifs | §8 |
| Accueil | Trois choix : Observer, Analyser, Planifier | §9 |
| Acquisition | Questionnaire, page de présentation en deux variantes, FAQ, parrainage, essai de 5 matchs, adhésions | §11 |
| Administration | Comptes, équipes, saisons, modules, modèles, seuils avec simulateur, adhésions, pilotage du parcours, démonstration | [ARCHITECTURE.md](ARCHITECTURE.md) |

## Chronologie

| Date | Étape | Version en ligne |
|---|---|---|
| 6 décembre 2026 | Première version complète, puis tarif et code adhérent ; première mise en ligne | `1d12d30f` |
| 6 décembre | Refonte du parcours d'acquisition, parrainage, essai, points attendus | `7fe2828f` |
| 6 décembre | Huit visuels de la page de présentation | `7975c5af` |
| 7 décembre | Nouvelle saisie du parent (camp du ballon, vue agrandie) | `27610642` |
| 7 décembre | Bouton de fin de match | `b6d42def` |
| 8 décembre | Accueil en trois choix | `32fb2ceb` |
| 8 décembre | Pictogrammes de la fenêtre de tir | `3e6840b9` |
| 8 décembre | « Analyser » en deux tuiles, appréciation par poste | `df2488b5` |
| 31 décembre | Documentation de continuité (aucun changement applicatif) | inchangée |

## Prochaines étapes

### À décider par le propriétaire

1. **Dépôt** : MANAGy vit dans un dépôt **public** qui contient aussi QUIZy. Le déplacer dans un dépôt privé dédié, ou rendre ce dépôt privé (attention : GitHub Pages y sert d'anciennes pages QUIZy).
2. **Branche** : faire entrer MANAGy dans `main` (PR de `claude/managy-specs-id5ba3`, avec résolution du conflit sur `CLAUDE.md`), ou le sortir dans son propre dépôt.
3. **Circuit de publication** : mettre en place la recette en ligne et la publication automatisée ([INFRASTRUCTURE.md](INFRASTRUCTURE.md), « Circuit cible »).
4. **Le mot « IA »** : la tuile s'appelle « Analyse automatique — l'algorithme MANAGy seul ». Le propriétaire avait demandé « algorithme IA » ; le choix actuel lui a été expliqué, sans réponse enregistrée.
5. **Code adhérent** : désactivé par défaut depuis l'ouverture de l'essai grand public, à l'inverse de sa première demande. Réglable dans l'administration.
6. **Paiement** : aucun moyen de paiement en ligne. Décider comment un non-parrainé règle ses 998 €.
7. **Mentions légales** : identité de l'éditeur, contact, conditions générales.

### Suite annoncée par le propriétaire

- Après l'appréciation par poste, il a indiqué vouloir continuer sur « Analyser ». Aucune demande précise n'a suivi.
- Piste évoquée : **croiser** l'appréciation du coach et l'analyse automatique (par exemple relier « relance dans l'axe » aux occasions concédées).

### À faire dès que possible

- **Relecture par un éducateur** des 24 ateliers, des 43 observations et des 28 ateliers par poste.
- **Essai sur le terrain** avec cinq à dix entraîneurs : tirs oubliés, temps de saisie, compréhension des diagnostics, envie de recommencer. Le cahier des charges demande de ne plus ajouter de fonctions avant cette validation.
- Essais sur de vrais iPhone et Android, installation sur l'écran d'accueil.
- Répéter une restauration de la base et un retour arrière.

### Manques fonctionnels connus

- Mot de passe oublié : l'administrateur génère un mot de passe provisoire. Pas d'envoi d'e-mail.
- Rappels d'échéance et de reconduction : dans l'application seulement.
- Niveau de l'adversaire : enregistré, non utilisé.
- Ateliers : pas de filtre par âge, effectif ou matériel ; pas d'édition par l'administrateur.
- Modules : réglables par équipe et globalement, pas par coach.
- Terrain et zones : ceux du football à 11, y compris pour les catégories à effectif réduit.
- Podcast : lecteur prêt et invisible, aucun fichier fourni.
- Visuel `team-victory` : numéros sur les maillots, peut-être de petits écussons.
- Pas d'export global des données.

## Anomalies connues

| Anomalie | Gravité | Détail |
|---|---|---|
| Test « rien n'est parti pendant la coupure » instable | Faible | Défaut de l'outil de test, pas de l'application. [TESTING.md](TESTING.md) |
| Horloges de deux parents sur le même match | Faible | Chacun utilise l'heure de son téléphone |
| Changement de saison | À connaître | Les matchs précédents disparaissent de l'application ; ils restent en base et dans l'export |
| Première ouverture d'un lien d'observation | À connaître | Demande du réseau ; ensuite la page fonctionne sans |
| Bouton « Fermer » | Non vérifiée | Les navigateurs refusent souvent de fermer un onglet ; une phrase de secours s'affiche |

Aucune anomalie bloquante n'est connue. Aucun retour d'utilisateur réel n'a été enregistré dans le projet.

## Ce qui n'est pas dans le dépôt

| Élément | Où il est | Conséquence |
|---|---|---|
| Secrets du Worker | Cloudflare | Voir [INFRASTRUCTURE.md](INFRASTRUCTURE.md) |
| Données réelles | Base D1 | Lecture réservée à des comptages anonymes |
| Simulation interactive de la saisie (7 décembre) | Une page privée du compte Claude du propriétaire | Elle a servi à valider l'ergonomie ; tout ce qu'elle a validé est dans le code. Elle peut disparaître sans perte |
| Captures de test et propositions | Dossiers non versionnés (`tests/e2e/shots/`, `propositions/`) | Régénérables |
| Images sources des huit visuels | Perdues (dossier temporaire) | Seules les versions WebP finales existent, dans `public/photos/` |
| Cahiers des charges d'origine | Messages du propriétaire | Leur contenu utile est repris dans [BUSINESS_RULES.md](BUSINESS_RULES.md) et [DECISIONS.md](DECISIONS.md) ; les textes complets ne sont pas archivés |

## Informations incertaines

- Nombre de comptes et d'équipes réels aujourd'hui : non relevé.
- Retour du propriétaire sur ses essais depuis le 8 décembre : aucun message.
- Tenue de l'offre gratuite Cloudflare en usage réel : non mesurée.
- Validité juridique des textes de la page « Confidentialité et conditions » : non vérifiée par un juriste.

## Pour reprendre

1. Lire [AGENTS.md](AGENTS.md), puis ce fichier.
2. `git fetch origin && git switch claude/managy-specs-id5ba3` (ou `main` si MANAGy y a été fusionné).
3. `cd managy && npm ci && npx tsc --noEmit && npm test && npm run e2e`.
4. Vérifier en lecture la version en ligne ([INFRASTRUCTURE.md](INFRASTRUCTURE.md)).
5. Créer une branche pour la tâche demandée.
