# QUIZy · Préparer un contrôle

[PR nº 80](https://github.com/GMASSOT31/test/pull/80) · branche `codex/maitrise-quizy` · base `main` 7f12547, PR nº 79. Code applicatif testé à 30ba501. Recette locale uniquement. Aucun accès aux données de production, aucune publication.

## Parcours à essayer

1. Dans Parents → Leçons, choisir **Préparer un contrôle**. Sélectionner l'enfant et éventuellement la date. La classe provient du profil. Laisser le format vide si la consigne est inconnue.
2. Copier la demande. Ouvrir son IA habituelle et joindre les pages anonymisées. En cas de photo non lisible, fournir le texte. QUIZy ne reçoit pas les photos et ne contacte aucune IA. Les quotas, le compte éventuel et la lecture des photos dépendent du fournisseur.
3. Revenir avec la réponse entière. Vérifier les notions, leurs sources, les corrections et les alertes. Seul **Envoyer à mon enfant** crée une nouvelle leçon. Pour abandonner, utiliser Recommencer. Pour reprendre sur le même navigateur et le même compte, rouvrir l'assistant.
4. Dans Mes leçons, ouvrir la leçon et commencer la révision. Après un premier rappel par notion ou à l'approche du contrôle, essayer le blanc. Les réponses et corrections apparaissent ensemble à la fin. Dans Enfants, déplier la leçon puis les notions.
5. Pour changer les questions réservées, utiliser **Nouveau contrôle blanc** dans la bibliothèque du parent auteur. La demande reprend les contenus nécessaires, sans nom, PIN, réponses de l'enfant ni résultats. Joindre seulement les pages nécessaires. Vérifier et ajouter les questions. Une tentative déjà commencée garde son jeu initial.

### Captures Chromium, 375 × 812, comptes fictifs

| Parent | Aperçu | Diagnostic |
|---|---|---|
| ![Choix de la date](parent.png) | ![Contrôle avant envoi](apercu.png) | ![Rappel sans choix](diagnostic.png) |
| **Contrôle blanc** | **Bilan** | **Suivi** |
| ![Exercice réservé](blanc.png) | ![Erreur et correction](bilan.png) | ![Suivi dans Enfants](suivi.png) |

## Décisions et contrat

- Le serveur et le navigateur compilent le même validateur `source/contract.js`. Exemple complet dans `source/prepare.js`, testé par extraction de la demande copiée. Version `quizy-1` avec titre, matière, notions, exercices, blanc et alertes. Chaque notion porte son attendu, sa source et son explication. Le niveau scolaire est repris par le serveur. Chaque question a une notion principale. Les exercices ont un identifiant externe de variante et un identifiant interne v3.
- Limites choisies pour cette première version : 20 notions, 60 exercices et 60 questions réservées, 120 000 caractères par paquet. Chaque notion comporte au moins un QCM, un rappel sans choix, une application ou un contexte différent, et une question réservée. Les réponses ouvertes au blanc ont un modèle et des critères. Les anciennes synthèses conservent leurs limites et leur moteur.
- En secours, A extrait les notions, B complète jusqu'à quatre notions par demande, C ajoute le blanc. Le validateur déclare les éléments manquants et interdit les doublons d'énoncé normalisé. Il conserve les lignes complètes récupérables en cas de coupure et ne permet pas d'envoyer le fragment. Les réparations ajoutent des éléments sans écraser un ID accepté. Un parent doit vérifier la couverture réelle, la justesse et la différence pédagogique des exercices.
- `source/mastery.js` utilise les contrôles de famille et les clés de quiz et de progression existantes. `sendPreparation` associe un UUID de brouillon à une création. `getStudentData` masque la banque réservée. `startMock` renvoie les seuls énoncés, une clé de tentative et un avertissement si nécessaire. `submitMock` corrige les valeurs courtes et conserve le dernier bilan. Un renvoi avec le même jeton retourne le même bilan. `extendMock` exige le parent auteur et une question nouvelle par notion.
- Les tâches de `buildTasks` gardent les séances v3. Les nouvelles leçons sélectionnent un diagnostic de rappel, font varier les formes et remontent les erreurs. Une erreur entraîne une autre variante jusqu'à quatre positions plus loin quand le bloc le permet. La révision mixte quotidienne reste disponible. Les rappels utilisent `applyPlan_`, `makePlan_` et `dueFor_`. Les réponses courtes sont comparées localement puis revérifiées dans le Worker avec `source/recall.js`, en préservant les signes et en acceptant la virgule décimale.
- Les champs de progression ajoutés sont `proofs` (par notion), `mock`, `used` et `report`. Le moteur conserve `it`, la file d'envoi et `opId`. Historique limité aux 16 derniers événements et 16 dernières séances par notion, dernière saisie écrite et dernier blanc consultables. Brouillon parent et saisies du blanc non soumis restent sur l'appareil en stockage local. Les données locales ne sont pas chiffrées. Utiliser un appareil de confiance.

| État | Condition |
|---|---|
| À découvrir | Aucune réussite démontrée |
| Découverte | Reconnaissance seule ou acquis fragilisé |
| Rappelée | Réponse objective sans choix, au premier essai indépendant |
| Ancrée | Nouvelle forme à échéance, au moins 24 h après la preuve précédente |
| Maîtrisée | Même exigence avec un identifiant encore inédit pour l'élève |

Une erreur abaisse le niveau à 1 au plus, sans effacer l'historique. Une correction immédiate ne le remonte pas. Le délai minimum de reprise indépendante après erreur est d'une heure. Le délai pour l'ancrage et la maîtrise demeure de 24 h même en express. Une question ouverte ne donne aucun point automatique. Une réussite sur un blanc déjà vu ne crédite pas de nouvelle preuve pour l'item répété. Les seuils restent des hypothèses produit.

## Reproduction locale

Depuis la racine, avec Node 24, dépendances Cloudflare et Chromium Playwright disponibles. Le dossier de configuration Wrangler doit être inscriptible. Les chemins de cache propres à la machine ne sont pas versionnés.

```sh
node cloudflare/build.cjs
node cloudflare/recette.cjs normal
node cloudflare/recette.cjs quota
node cloudflare/recette.cjs repair
QUIZY_STANDALONE=1 node cloudflare/recette.cjs quota
node tests/run-all.cjs
```

Le script de recette est indépendant de la suite historique. Lancer les commandes successivement car le harnais régénère les fichiers publics. Captures PNG dans /tmp. Le harnais sert les pages compilées et les routes HTTP réelles sur SQLite en mémoire. Les réponses IA, l'accès au presse-papiers et le temps sont simulés. Le mode autonome simule le profil iPhone 13 sous Chromium et la propriété navigateur standalone.

## Limites et prochaine recette

- Essai sur iPhone Safari et PWA réellement installée encore nécessaire. Le téléchargement de WebKit a retourné HTTP 403. Tester le changement d'application, le retour après fermeture, les permissions du presse-papiers, le partage et le clavier. Tester plusieurs IA gratuites sur des pages anonymisées, y compris des photos floues et une réponse coupée. Aucun fournisseur externe n'a reçu de contenu pendant cette recette.
- Une question ne crédite qu'une notion. Pas de graphe de prérequis, de notation de schémas ou de champs multiples dans ce nouveau contrat. Le blanc privilégie la réponse courte ou ouverte, sans QCM. Le format demandé reste une indication dans la demande. Les variantes sont comparées par forme, ID et texte normalisé, sans vérification sémantique. Si la réserve est insuffisante, ajouter un blanc inédit ou préparer un autre chapitre.
- Les preuves sont conservées au fil des réponses. L'ordre exact d'une séance d'entraînement interrompue est recalculé. Un brouillon parent par compte et navigateur, sans synchronisation entre appareils. L'assistant ne convertit pas les anciens quiz. L'édition classique reste disponible pour ceux-ci. Les nouvelles leçons sont figées après envoi, sauf attribution et ajout de contrôles, afin de préserver le sens des preuves.
- La navigation pendant le blanc reste libre. Le mode sans aide concerne son interface et ne garantit pas les conditions d'un examen surveillé. Les réponses ouvertes sont à comparer soi-même et à relire avec le parent. Les explications données par l'IA peuvent être fausses.
- Les exemples d'histoire, de vocabulaire et d'anglais testent le contrat, le calendrier et les réponses ouvertes avec des données synthétiques. Seul le cas de mathématiques est parcouru intégralement à l'écran. Les essais ne démontrent aucun bénéfice scolaire.

## Sauvegarde, retour arrière et publication

Aucun changement de schéma SQLite. Les champs sont ajoutés dans les valeurs JSON des propriétés existantes et inclus dans l'export habituel. Avant tout essai réel autorisé, faire produire par l'administrateur une sauvegarde via l'export existant, la protéger hors dépôt et vérifier une restauration isolée. Ne jamais utiliser l'import de remplacement sur la base réelle pendant la recette.

Avant fusion, actualiser main, relancer la suite et faire valider le périmètre et les limites à Gabriel. Toute fusion et tout déploiement nécessitent son accord explicite. Après validation seulement, utiliser le workflow dédié via publication-quizy et vérifier le Worker quizy. Aucun autre projet à modifier.

En cas d'incident, suspendre les nouvelles créations et revenir, avec autorisation, à la version précédente du Worker identifiée juste avant publication. Aucun effacement de propriétés. L'ancien code ignore les preuves et ne masque pas nécessairement les champs ajoutés du blanc. Si des préparations existent déjà, privilégier un correctif qui garde le filtrage serveur et verrouille l'édition de ces leçons avant de rouvrir les accès. Ne pas restaurer une base ancienne sur des progressions plus récentes.

## Essai comparatif volontaire ultérieur

Avec accord des familles, choisir plusieurs paires de leçons de difficulté et de longueur comparables. Mesurer le niveau initial par un test court. Alterner aléatoirement l'ordre des conditions par paire, avec la même durée de révision et les mêmes documents. Comparer un quiz IA classique au parcours QUIZy. Réserver un contrôle jamais vu, puis un deuxième jeu comparable à J+7. Corriger selon une grille commune sans connaître la condition si possible.

Conserver seulement un code anonyme, la matière, le prétest, les durées parent et enfant, les notions couvertes, réussites sans aide, aides demandées, autonomie et résultats immédiats et différés. Comparer les écarts par paire en tenant compte du niveau initial. Signaler les abandons et les données manquantes. Ne pas conclure à un effet causal à partir d'un petit essai.

## Résultats de la recette dédiée

| Parcours | Résultat observé |
|---|---|
| Un seul paquet | Demande copiée par le bouton, sans pseudo ni PIN de la fixture. Refus du presse-papiers simulé, collage manuel, guillemets typographiques, envoi unique et attribution vérifiés. |
| Quota | A, B puis C avec changement de page et réouverture du brouillon. Même parcours réussi en mode autonome simulé. |
| Réparation | Refus, texte, troncature, bloc Markdown, mauvais index, référence inconnue, doublon d’ID ou d’énoncé. Réparation du QCM seul, puis ajout du contrôle. |
| Élève | Entrée par Mes leçons, diagnostic sans choix, réouverture après actualisation, blanc réservé absent des cartes, saisie retrouvée après fermeture de la page, correction finale, bouton de reprise puis consultation dans Enfants. |
| Preuves | Essai rejoué, QCM, correction, doute, bonus anticipé, variantes répétées et inédites avec avance de l'horloge. Vérification des états 1 à 4 et du refus d’un booléen à la place du texte attendu. |
| Cloisonnement | Attribution hors famille et ajout de contrôle par un autre parent refusés. Autre enfant sans accès au contrôle. |
| Blanc | Nouvelle banque, reprise de tentative, rejet du doublon, seconde soumission idempotente et question ouverte sans crédit automatique. |
| Persistance | Export des fixtures, installation dans une seconde base en mémoire, réouverture et comparaison de la leçon, des preuves, du bilan et du contrôle en cours. |

## Non-régression finale

Le 24 décembre 2026, sur une copie isolée du code applicatif 30ba501, la commande complète se termine avec le code 1. [44 suites vertes sur 45, 1 249 contrôles](suites.txt). Seule la suite 33-partage-familles échoue. Ses sept échecs de présentation de la bibliothèque sont [strictement identiques à ceux reproduits sur 7f12547](avant-33.txt). Aucun test historique n'a été modifié. Les suites 09, 28 et 31, qui ont connu des échecs intermédiaires, passent sur la dernière exécution, comme les profils, les invitations, les images, les cartes, Enquête et Fil. La suite 31 a exercé Wrangler local et SQLite avec un répertoire de configuration inscriptible.

Le dernier contrôle de main confirme 7f12547. Les commits après 30ba501 concernent exclusivement les tests et la passation. Conformément au périmètre demandé, les changements et la documentation de cette branche restent dans cloudflare/. Répercuter la référence à ce document dans les guides racine lors d'une mise à jour documentaire autorisée.
