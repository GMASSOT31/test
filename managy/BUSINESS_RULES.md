# MANAGy — règles métier

Ce document dit **ce que le produit doit faire et ne jamais faire**. Les raisons et les options écartées sont dans [DECISIONS.md](DECISIONS.md).
Chaque règle indique le fichier qui la porte. En cas d'écart entre ce document et le code, le code en production fait foi : corriger le document, ou signaler l'anomalie.

## 1. Principes pédagogiques (à ne jamais perdre)

Ce sont les spécificités du produit. Elles s'appliquent aux calculs, aux textes et à l'interface.

1. **Le coach décide. MANAGy éclaire.** L'application propose des pistes ; le coach peut les retenir, les modifier ou les ignorer. Formule du produit : « MANAGy ne vous apprend pas à entraîner. Il vous aide à savoir quoi entraîner. »
2. **Une hypothèse n'est pas une preuve.** Un diagnostic se formule comme une piste à vérifier. Exemple : beaucoup de territoire et beaucoup d'occasions adverses n'est pas la preuve d'un mauvais repli, c'est une hypothèse.
3. **Ne jamais affirmer une cause.** Si un indicateur s'améliore après des séances, on écrit que c'est encourageant et à confirmer : le niveau des adversaires peut aussi l'expliquer.
4. **Ne jamais surinterpréter un seul match.** La solidité d'un signal dépend du nombre de matchs et de tirs (section 6).
5. **Une donnée absente reste absente.** On ne remplace jamais une information manquante par une estimation ; on le signale.
6. **Des estimations, pas de la science.** Les buts attendus viennent d'un modèle simplifié, non validé pour le football de jeunes. Toujours le dire près des chiffres.
7. **Aucun jugement sur le coach.** Le quiz d'acquisition ne note personne ; la comparaison « ressenti / données » parle d'« invitation à revoir le match », jamais d'erreur.
8. **Aucun jugement sur un enfant.** Pas de nom, pas de note individuelle. L'appréciation porte sur un poste.
9. **Une priorité, pas un tableau de bord.** Le coach reçoit une piste principale et deux secondaires au plus.
10. **Pas d'obligation de résultat.** Un objectif de progression est « un repère pour observer ».

## 2. Profils et droits

| Profil | Peut | Ne peut pas |
|---|---|---|
| Super-administrateur | Gérer comptes, équipes, saisons, modules, modèles, seuils, adhésions, code adhérent ; voir des agrégats anonymes | Lire les données d'une équipe dont il n'est pas coach |
| Coach (rôle `coach`) | Tout sur son équipe ; inviter un co-coach ; supprimer l'équipe | Voir une autre équipe |
| Co-coach (rôle `cocoach`) | Lire et saisir dans l'équipe, cahier compris | Inviter dans l'équipe, supprimer l'équipe, parrainer |
| Parent observateur | Saisir une rencontre avec un lien | Voir quoi que ce soit d'autre |

- Un coach peut avoir plusieurs équipes (8 au plus) ; une équipe peut avoir plusieurs coachs.
- Seul l'auteur d'une note du cahier peut la supprimer.
- Code : `worker/lib.ts` (`membership`), `worker/index.ts`.

## 3. Rencontres

- Types : officiel, amical, opposition d'entraînement. Lieu facultatif.
- Durées préremplies par catégorie, modifiables : U11 2×25, U13 2×30, U14/U15 2×40, U17/U18 et seniors 2×45 (`shared/catalog.ts`).
- États : à venir, en cours (premier coup d'envoi relevé), terminé (fin de la dernière période, ou clôture par le coach). Le coach peut rouvrir la saisie.
- **Match d'exemple** : offert à l'inscription, données fictives, visible et supprimable. Il ne compte ni dans les analyses, ni dans l'essai, ni dans l'appréciation.
- Les oppositions d'entraînement sont **exclues par défaut** des analyses ; on peut les consulter à part.
- Le niveau de l'adversaire s'enregistre mais **n'entre pas** dans les calculs.

## 4. Saisie par le parent

Code : `src/observer/Observer.tsx`, `src/observer/store.ts`, `worker/index.ts` (`ingest`).

### Le lien
- Sans compte, sans installation. Limité à **une rencontre, une mission, 48 heures**. Révocable par le coach.
- Missions : `both` (tirs et camp du ballon, par défaut), `shots` (tirs seuls, quand le coach a coupé le module territoire), `territory` (camp du ballon seul, pour un deuxième parent).
- Le lien ne révèle que les noms des équipes, la durée et les événements de la rencontre.

### L'écran
- **Orientation fixe** : le camp de l'équipe du parent est en bas, son équipe attaque vers le haut, y compris après la mi-temps.
- **Camp du ballon** : toucher une moitié l'allume. Elle reste allumée tant que le ballon y est.
- **Tir** : toucher dans la moitié allumée. En haut, c'est notre équipe qui tire ; en bas, l'adversaire.
- Un second toucher moins de 450 ms après un changement de camp est ignoré (double toucher involontaire).
- **Arrêt de jeu** : éteint la surbrillance. À la reprise et au début de chaque période, on redemande le camp.
- **Fenêtre de tir** : vue agrandie pour préciser le point de **départ** du tir (facultatif), coup de pied arrêté facultatif (corner, coup franc, penalty), puis le résultat.
- Résultats proposés, en mots simples : But, Arrêté par le gardien, À côté ou au-dessus, Contré par un joueur, Poteau ou barre, Je n'ai pas bien vu.
- « Coup franc » s'enregistre comme coup franc direct. « Penalty » place le tir au point de penalty.
- Un tir ordinaire se fait en **deux gestes**. Aucun dialogue de confirmation, sauf la fin d'une période (deux touchers).
- Annulation du dernier tir en un toucher. Correction possible après le match.
- Dans le menu « ⋯ » : tir sans position ou tiré de son propre camp, but contre son camp, tirs au but.
- **Le parent ne voit aucun chiffre d'analyse** : seulement le score.
- Mode plein soleil : noir sur blanc.
- En fin de match : bouton « Fermer » pour un parent ; « Voir l'analyse du match » si le coach a saisi lui-même.

### Ce qu'on ne demande jamais au parent
Le nom du tireur, la pression défensive, la difficulté du geste, la qualité du gardien : trop subjectif.

### Fiabilité
- Chaque geste est enregistré sur le téléphone avant tout envoi. Une coupure réseau ou une fermeture de page ne perd rien.
- Un même événement n'est jamais compté deux fois.
- Les horodatages sont ceux du téléphone.

## 5. Statistiques

Code : `shared/xg.ts`, `shared/stats.ts`.

### Buts attendus (xG)

| Situation | Coefficient initial |
|---|---|
| Penalty | 0,80 |
| Très près, dans l'axe (jusqu'à 8,5 m, largeur de la surface de but) | 0,40 |
| Surface, angle favorable (couloir axial de 20 m) | 0,25 |
| Surface, angle fermé | 0,10 |
| Hors surface | 0,05 |
| Position inconnue | aucun (le tir compte, sans buts attendus, et c'est signalé) |

- La zone se déduit des coordonnées, sur un terrain aux proportions 68 × 105 m.
- Coordonnées enregistrées du point de vue du tireur : `x` latéral, `y` profondeur depuis le but attaqué, de 0 à 1.
- **Chaque tir garde sa valeur et la version du modèle utilisée.** Une nouvelle version ne s'applique qu'aux tirs suivants. Un tir corrigé n'est recalculé que si sa zone change.
- L'administrateur peut publier une version générale ou propre à une catégorie.

### Indicateurs

| Indicateur | Calcul |
|---|---|
| Buts attendus d'une équipe | Somme des tirs situés |
| Hors penalty | Même somme, sans les penalties |
| Qualité par tir | Buts attendus / tirs situés |
| Efficacité offensive | Buts sur tir − buts attendus |
| Rendement défensif | Buts attendus concédés − buts encaissés sur tir |
| Concrétisation | Buts sur tir / tirs |
| Tirs cadrés | (buts + arrêtés) / tirs au résultat connu |
| Territoire | Temps dans le camp adverse / temps renseigné dans l'un des deux camps |

- **But contre son camp** : compte au score, ne crée pas de tir, n'entre pas dans l'efficacité.
- **Tirs au but** : exclus de toutes les statistiques.
- **Territoire** : seuls les intervalles fermés comptent ; un arrêt de jeu n'est attribué à aucun camp ; sous une minute renseignée, pas de pourcentage.
- Pour comparer des matchs, les volumes sont ramenés à la durée de référence de la catégorie.

### Points attendus (XP)
- Chaque tir situé est un tirage indépendant dont la probabilité est son xG. On en déduit les probabilités de victoire, de nul et de défaite, puis `3 × victoire + 1 × nul`.
- Sans aucun tir situé : pas de points attendus.
- Présentation : « Si ce match était rejoué 100 fois avec les mêmes occasions ». Toujours comme une simulation, jamais comme une preuve.
- Les points attendus sont un indicateur connu : **ne pas dire que MANAGy l'a inventé**. La marque est « la boucle XP ».

## 6. Diagnostic automatique

Code : `shared/diagnostic.ts`. Déterministe : aucune IA, aucun coût.

- Un match est analysable à partir de **4 tirs relevés** (les deux équipes). En dessous : pas de diagnostic, et on le dit.
- Trois fenêtres : dernier match, cinq derniers, saison.
- Une priorité et deux pistes secondaires au plus. Un point fort pèse moitié moins qu'un axe de travail.

| Règle | Situation observée | Axe proposé | Nature |
|---|---|---|---|
| `sterile_domination` | Territoire ≥ 60 %, buts attendus < 1,0 | Déséquilibrer un bloc défensif | À travailler |
| `shot_selection` | ≥ 10 tirs, qualité < 0,10 par tir | Pénétration dans la surface | À travailler |
| `finishing` | Buts attendus ≥ 1,5, écart ≤ −0,8 | Finition devant le but | À travailler |
| `rare_chances` | < 6 tirs, qualité ≥ 0,18 | Production offensive | À travailler |
| `direct_play` | Territoire ≤ 40 %, buts attendus ≥ 1,5 | Transitions offensives | Point fort, en hypothèse |
| `transition_risk` | Territoire ≥ 60 %, concédés ≥ 1,5 | Repli et équilibre défensif | À travailler, en hypothèse |
| `box_protection` | ≥ 4 tirs adverses proches du but | Organisation défensive | À travailler |
| `corners_against` | ≥ 3 tirs adverses sur corner | Défense sur corners | À travailler |
| `high_press` | ≥ 3 tirs après récupération haute | Pressing collectif | Point fort |
| `fragile_results` | ≥ 2 points par match, écart de buts attendus ≤ −0,3 | Rééquilibrage collectif | Vigilance, 3 matchs minimum |
| `unlucky_results` | ≤ 1 point par match, écart ≥ +0,3 | Consolider le jeu actuel | Vigilance, 3 matchs minimum |

Tous les seuils sont modifiables par l'administrateur, et chaque règle peut être coupée.

### Solidité d'un signal

| Libellé | Condition |
|---|---|
| Observation ponctuelle | Un seul match, ou fenêtre « dernier match » |
| Tendance émergente | Le signal apparaît sur 2 matchs ou plus de la fenêtre |
| Tendance persistante | Sur 4 matchs ou plus, avec au moins 60 tirs relevés |

**Ce libellé décrit un volume d'observations. Il n'est jamais présenté comme une probabilité.**

### Autres règles
- Chaque diagnostic a son « Pourquoi cette recommandation ? », en une phrase chiffrée.
- **Boucle de progression** : pour un axe travaillé, on compare l'indicateur lié avant la première séance (5 derniers matchs) et depuis. Texte toujours prudent.
- **Ressenti avant analyse** (module) : trois questions avant de voir les chiffres, puis confrontation sans jugement.

## 7. Appréciation du coach par poste

Code : `shared/positions.ts`, `src/coach/Review.tsx`.

- « Analyser » s'ouvre sur deux tuiles : **Analyse automatique** et **Affinée par le coach**.
- Pour une rencontre terminée, le coach coche les postes où il a une observation : gardien, défense centrale, latéraux, milieux, ailiers, attaquants.
- Pour chaque poste coché : des **questions fermées**, « Ce qui a péché » et « Ce qui a été bon ». 43 observations au total. Aucun texte libre.
- L'appréciation est modifiable et partagée entre les coachs de l'équipe.
- Dans « Planifier » : **un atelier ciblé par point à travailler** (28 fiches). La liste s'appuie sur les cinq dernières rencontres appréciées ; un point relevé sur plusieurs matchs remonte en tête. Les points d'appui sont rappelés.
- L'appréciation **ne modifie pas** l'analyse automatique. Les deux lectures restent séparées.

## 8. Ateliers et séances

- Une fiche d'atelier comporte toujours : objectif, durée, effectif, matériel, organisation, consigne principale, critère de réussite, variante.
- MANAGy propose des **situations**, jamais une séance complète toute faite.
- Enregistrer une séance ne demande que la date et les axes travaillés. Le reste est facultatif.
- Cahier du coach (module) : notes libres, visibles des seuls coachs de l'équipe, sans note individuelle sur les joueurs.
- Objectifs de progression (module) : cinq repères possibles, suivis match après match.

## 9. Accueil et navigation du coach

- L'accueil ne propose que **Observer, Analyser, Planifier**. Aucun chiffre.
- « Observer » ouvre le match en attente, sinon la création d'un match.
- La barre du bas reprend les mêmes mots et disparaît à l'accueil.
- Restent visibles à l'accueil quand ils s'appliquent : compteur d'essai, bilan de fin d'essai, messages de parrainage.

## 10. Modules

Toujours actifs : relevé des tirs, buts attendus, historique, diagnostic.

| Module | Par défaut |
|---|---|
| Occupation territoriale | Actif |
| Suivi des entraînements | Actif |
| Idées d'ateliers | Actif |
| Cahier du coach, carte avancée des tirs, objectifs, bilan partageable, ressenti avant analyse | Inactifs |

Le coach règle les modules de son équipe. L'administrateur peut couper un module pour tout le monde. Un module coupé ne laisse aucune trace à l'écran.

## 11. Offre, essai et parrainage

Source unique : `shared/offer.ts`. Code : `worker/index.ts` (section adhésion).

| Règle | Valeur |
|---|---|
| Tarif annuel grand public | 998 € |
| Essai | 5 matchs |
| Durée d'une adhésion | 365 jours |
| Reconduction possible | À partir de 30 jours avant l'échéance |

- **Deux entrées** : `/invitation/<jeton>` (parrainé) et `/decouvrir` (grand public). Une invitation non reconnue affiche l'offre grand public.
- **Essai** : un match compte quand il est terminé et analysable, dans une équipe dont le compte est coach principal. Un match compté le reste, même modifié ou supprimé.
- **Après le 5e match** : plus de nouveau match tant qu'aucun choix n'est fait. Tout reste lisible et exportable.
- **Filleul** : confirme gratuitement, pour un an. **Grand public** : demande son adhésion ; l'administrateur l'active après règlement hors application.
- **Aucun paiement en ligne. Aucun prélèvement automatique. Aucune carte bancaire.**
- **Reconduction** : par le parrain ; l'année s'ajoute à l'échéance. Sans reconduction : nouvelle invitation, adhésion payante ou arrêt.
- Peuvent parrainer : les adhérents dont l'adhésion est en cours. Pas les comptes en essai, les co-coachs, les comptes de démonstration.
- Le parrain ne voit de ses filleuls que **le prénom, les dates et le statut**.
- Garde-fous : pas d'auto-parrainage, pas de parrainage croisé, un seul parrain par compte, 8 inscriptions par heure et par adresse réseau, limite de filleuls réglable (aucune par défaut).
- **Ni commission, ni rémunération, ni classement des parrains.**
- Le code adhérent n'est exigé à l'inscription que si l'administrateur l'active.

### Ce que le marketing ne doit pas faire
- Promettre une équivalence scientifique avec les outils professionnels, ou des victoires.
- Inventer un chiffre de progrès, un compte à rebours, un stock limité.
- Dire « satisfait ou remboursé » (rien n'est payé au départ) : la formule est « Garantie 5 matchs — zéro risque financier ».
- Afficher un faux parrainage.

## 12. Confidentialité

- Données d'un compte : nom ou prénom, e-mail, mot de passe (empreinte).
- Aucune donnée de joueur.
- Mesure du parcours d'acquisition : comptages anonymes, sans cookie publicitaire ni outil tiers.
- Export et suppression de l'équipe dans les réglages.
- Les tirs, rendus anonymes et regroupés, peuvent servir à améliorer le modèle ; l'inscription le dit.

## 13. Points métier incertains ou manquants

| Point | État |
|---|---|
| Coefficients des buts attendus | Estimations de départ, jamais confrontées à des données réelles |
| Seuils du diagnostic | Choisis par raisonnement, non calibrés sur le terrain |
| 24 ateliers par axe, 43 observations, 28 ateliers par poste | Rédigés par un agent IA ; **non relus par un éducateur diplômé**. Le propriétaire a été invité à les relire ; aucun retour enregistré |
| Tarif de 998 € et modalités de règlement | Affichés ; le moyen de paiement réel et la facturation ne sont pas définis dans le projet |
| Identité de l'éditeur, contact, conditions générales | Absents de la page « Confidentialité et conditions » |
| Formats de jeu réduits (U11 à 8, par exemple) | Le terrain dessiné et les zones sont ceux du football à 11 |
| Croisement entre appréciation du coach et analyse automatique | Évoqué, non réalisé |
| Test avec de vrais parents au bord d'un terrain | Jamais fait de façon suivie ; c'est le critère de réussite du produit |
