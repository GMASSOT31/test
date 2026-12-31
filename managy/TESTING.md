# MANAGy — tests, recette et prévention des régressions

État constaté le 31 décembre 2026, sur le commit `4cdc0d3` : vérification des types sans erreur, **36 tests unitaires** et **186 contrôles de bout en bout** réussis.

## Lancer les tests

```bash
cd managy
npm ci
npx tsc --noEmit    # types
npm test            # tests unitaires, moins d'une seconde
npm run e2e         # bout en bout, environ trois minutes
```

Aucun test n'écrit en production ni n'appelle le réseau extérieur.

### Ce dont la suite de bout en bout a besoin
- Node 22, Playwright et Chromium. Dans les sessions cloud, ils sont préinstallés ; le script cherche `playwright` puis `/opt/node-tools/node_modules/playwright`. Ailleurs : `npm i -D playwright && npx playwright install chromium`.
- Le port 8799 libre.
- Elle construit l'application, crée une base D1 locale neuve, démarre `wrangler dev`, exécute tout, puis s'arrête.
- Les codes et mots de passe de test sont tirés au hasard à chaque lancement.

## Ce que couvrent les tests unitaires

Fichier : `tests/unit/engines.test.ts`. Ils protègent les calculs et les règles pédagogiques.

| Groupe | Ce qui est garanti |
|---|---|
| Modèle xG | Coefficients du cahier des charges ; zones d'après les coordonnées ; position inconnue = pas d'estimation |
| Statistiques | Sommes et indicateurs ; match sans tir sans valeur aberrante ; but contre son camp ; tirs au but exclus ; reproductibilité |
| Territoire | Durées cumulées ; temps non renseigné ignoré ; pas de pourcentage sous une minute |
| Diagnostic | Chaque règle ; pas de diagnostic sans données ; solidité selon le volume ; trois pistes au plus ; règle désactivable ; durée des matchs |
| Progression, ressenti | Comparaison avant / après sans cause affirmée |
| Points attendus | Cas simples, symétrie, exclusions, valeurs du match d'exemple |
| Offre | Cinq questions, 998 €, cinq matchs, réponses filtrées |
| Postes | Un atelier complet par point à travailler ; observations rangées au bon poste ; classement par fréquence |

## Ce que couvre la suite de bout en bout

Fichier : `tests/e2e/run.mjs`. Un seul scénario, 18 sections qui s'enchaînent : **l'ordre compte**, chaque section s'appuie sur l'état laissé par les précédentes.

| Section | Parcours vérifié |
|---|---|
| Installation et connexion | Code d'installation, refus des écritures non JSON ou d'une autre origine |
| Parcours parrainé | Lien du parrain, cinq questions, présentation, bandeau fixe, FAQ, captures, visuels, conditions, inscription |
| Création d'un match | Lien d'observation en trois gestes |
| Premier tir sans aide | Un parent sans compte relève un but ; il ne voit rien de l'équipe |
| Hors connexion | Aucune perte, reprise après rechargement, aucun doublon |
| Mi-temps, annulation | Rien ne change de côté ; annulation ; mode plein soleil ; complément après le match |
| Calcul et correction | Valeurs exactes ; score et buts attendus recalculés |
| Match sans tir | Absence de données signalée |
| Liens révoqués et expirés | Accès refusé |
| Co-coach et cloisonnement | Mêmes données pour deux coachs ; une autre équipe ne voit rien ; l'administrateur non plus |
| Modules | Accueil en trois choix ; module coupé invisible |
| Territoire | 70 % calculés ; lien « camp seulement » |
| Saisie du parent | Camp allumé, tir, vue agrandie, coups de pied arrêtés, arrêt de jeu, fin de match |
| Changement de modèle | Anciens tirs inchangés, version identifiable |
| Séances et cahier | Séance en deux gestes ; note partagée |
| Appréciation par poste | Postes, questions fermées, ateliers dans « Planifier » |
| Essai, adhésion, parrainage | Décompte des cinq matchs, bilan, confirmation, reconduction, échéance, grand public, garde-fous, mesure anonyme |
| Démonstration et administration | Équipe de démonstration, graphiques, simulation des règles, suspension, limitation des connexions |

Les captures d'écran produites vont dans `tests/e2e/shots/` (non versionné). **Les regarder fait partie de la recette** : plusieurs défauts n'ont été vus que là.

## Recette avant publication

1. Types, tests unitaires et suite de bout en bout au vert, sur la branche à publier.
2. Regarder les captures des écrans modifiés (format téléphone, 390 × 780).
3. Pour un changement visible : montrer le rendu réel au propriétaire et attendre son accord.
4. Publier (voir [INFRASTRUCTURE.md](INFRASTRUCTURE.md)), puis vérifier en ligne sans compte réel.
5. Mettre à jour [HANDOVER.md](HANDOVER.md).

### Critères d'acceptation du cahier des charges

| Critère | Vérifié par |
|---|---|
| Un parent saisit un premier tir sans aide | Bout en bout ; **à confirmer sur le terrain** |
| Invitation générée en quelques gestes | Bout en bout |
| Mode avion : aucune perte | Bout en bout |
| Reconnexion : aucun doublon | Bout en bout |
| Mi-temps cohérente | Bout en bout (orientation fixe) |
| Correction d'un tir : score et xG recalculés | Bout en bout |
| Match sans tir : aucun calcul incohérent | Unitaire et bout en bout |
| Match incomplet : diagnostic adapté ou absent | Unitaire et bout en bout |
| Invitation expirée : accès refusé | Bout en bout |
| Coach de plusieurs équipes : cloisonnement | Bout en bout |
| Module désactivé : aucun encombrement | Bout en bout |
| Calcul xG conforme | Unitaire |
| Lisibilité en plein soleil | Contraste noir sur blanc vérifié ; **jamais essayé dehors** |
| Changement de modèle : historique préservé | Bout en bout |

## Ce que les tests ne couvrent pas

| Manque | Conséquence |
|---|---|
| Vrais téléphones (iPhone Safari, Android Chrome) | Tout est testé sur Chromium au format téléphone. Le propriétaire essaie sur son iPhone, sans procédure écrite |
| Bouton « Fermer » sur un vrai téléphone | Comportement non vérifié |
| Parents réels au bord d'un terrain | C'est pourtant le critère de réussite du produit |
| Installation sur l'écran d'accueil | Manifeste et service worker présents, installation jamais essayée |
| Lecteurs d'écran, navigation au clavier | Libellés prévus, jamais vérifiés |
| Charge, quotas Cloudflare | Non mesurés |
| Retour arrière et restauration de la base | Jamais répétés |
| Relecture indépendante | Aucune : l'auteur du code a écrit les tests |

## Pièges connus

- **Test instable** : « rien n'est parti pendant la coupure » échoue parfois (environ une fois sur quatre). La coupure réseau simulée laisse quelquefois passer des requêtes après le rechargement. Relancer. Si l'échec devient systématique, ou touche « aucun doublon », c'est une vraie régression.
- **Toucher du terrain** : utiliser un `click`, pas un `pointerdown`. Avec `pointerdown`, la fenêtre s'ouvrait puis se refermait aussitôt sur un vrai toucher.
- **Fenêtre du bas** : attendre la fin de son ouverture avant de mesurer une position.
- **Éléments révélés au défilement** : faire défiler la page avant une capture pleine page, sinon des sections restent invisibles.
- **Coupure réseau** : bloquer aussi les requêtes `/api/` par une route, le mode hors ligne du navigateur ne suffit pas.
- **Limites de requêtes** : le scénario reste sous 8 inscriptions par heure et 30 connexions par 5 minutes. Ajouter une inscription peut faire échouer la suite.
- **Tailles de texte des boutons** : la règle `button { font: inherit }` doit rester dans la couche de base du CSS, sinon elle écrase les tailles partout.
- **Modèle xG** : la section « démonstration » dépend du modèle initial ; l'équipe de démonstration est créée avant le changement de modèle.

## Écrire un nouveau test

- Une règle de calcul ou de formulation : test unitaire dans `tests/unit/engines.test.ts`.
- Un parcours ou une autorisation : contrôles dans `tests/e2e/run.mjs`, dans la section qui convient, avec un libellé en français qui dit ce qui est garanti.
- Toute nouvelle route qui touche une équipe : ajouter un contrôle « une autre équipe est refusée ».
- Un libellé visible modifié : chercher ce texte dans les tests et dans `scripts/captures.mjs`.
- Après un changement d'interface : `node scripts/captures.mjs` régénère les captures de la page de présentation.
