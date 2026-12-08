# MANAGy — décisions techniques et hypothèses

Chaque choix ci-dessous est le plus simple et le plus réversible compatible avec le cahier des charges.

## Projet et hébergement
- **Dossier `managy/` dans le dépôt existant**, totalement indépendant de QUIZy (aucun fichier partagé, Worker et base séparés). Déplaçable tel quel dans un dépôt dédié.
- **Architecture du cahier des charges retenue** : React 19 + TypeScript + Vite, Tailwind 4, Cloudflare Workers avec Static Assets, D1, Recharts, SVG, IndexedDB, Vitest + Playwright. Aucun service payant, aucune IA, aucun envoi de SMS.
- Mise en ligne le 6 décembre 2026 sur un Worker `managy` et une base D1 `managy` créés pour l'occasion ; rien n'est partagé avec les autres applications du compte.

## Comptes et sécurité
- Connexion par e-mail et mot de passe (PBKDF2-SHA-256, 100 000 itérations, sel par compte) ; session par cookie `HttpOnly`, `SameSite=Lax`, jeton haché en base.
- Aucune inscription publique : un compte naît d'une invitation (ou de l'administrateur). Le premier compte (super-administrateur) se crée sur `/installer` avec le secret `SETUP_CODE` du Worker.
- **Code adhérent** : depuis la refonte du parcours d'acquisition, il n'est plus exigé par défaut (le lien personnel de parrainage suffit, et l'essai grand public est ouvert). L'administrateur peut le rendre obligatoire pour les inscriptions parrainées (onglet Invitations). Il vient du secret `MEMBER_CODE` ou de l'administration ; seule son empreinte est stockée.
- Jetons d'invitation et d'observation aléatoires (160 bits), stockés hachés. Observateur : 48 h, une rencontre, une mission ; révocable. Invitation : 14 jours, usage unique.
- Toutes les autorisations sont vérifiées par le Worker. Écritures : JSON uniquement et même origine. Limitation de requêtes en base (connexion, installation, liens).
- **Le super-administrateur ne lit pas les données d'une équipe dont il n'est pas coach** (cloisonnement strict). Il gère comptes, équipes, modules, modèles et ne voit que des agrégats anonymes.
- Aucune donnée de joueur : ni nom, ni photo, ni donnée médicale. Export et suppression d'une équipe disponibles dans les réglages.
- Les « 100 premiers » comptes reçoivent le statut symbolique « Membre fondateur ».

## Saisie de l'observateur
- **Un toucher sur le terrain donne l'équipe et la position** : le but visé désigne l'équipe qui tire. Deuxième geste : le résultat. L'origine est proposée ensuite, sans bloquer.
- Sens d'attaque : notre équipe attaque vers le haut aux périodes impaires, inversé automatiquement ensuite ; un bouton permet de corriger si le terrain réel est dans l'autre sens.
- Coordonnées enregistrées du point de vue du tireur : `x` latéral, `y` profondeur depuis le but attaqué (0 à 1). La zone est déduite des lignes dessinées (proportions d'un terrain de 105 × 68 m) : ce que l'on voit est ce qui est classé.
- Fin de période : deux touchers (seule action confirmée, car non ordinaire). Annulation du dernier tir en un toucher.
- Hors ligne : chaque événement est écrit dans IndexedDB avant tout envoi ; identifiant créé sur le téléphone ; le serveur ignore un événement déjà reçu (même identifiant, version non plus récente). Un identifiant ne peut pas être réutilisé dans un autre match.
- Le service worker met en cache la page après la première ouverture : elle se rouvre sans réseau. L'API n'est jamais mise en cache.
- L'observateur ne voit pas les buts attendus : aucun chiffre à interpréter pendant le match.
- Les horodatages sont ceux du téléphone. Avec deux observateurs, de petits écarts d'horloge sont possibles ; acceptable pour une V1.
- Tirs au but : saisis à part après le match, exclus de toutes les statistiques.

## Statistiques
- Coefficients initiaux du cahier des charges. « Très proche » : jusqu'à 8,5 m du but, dans la largeur de la surface de but. « Angle favorable » : couloir axial de 20 m de large dans la surface.
- **Position inconnue = pas de buts attendus** pour ce tir (il compte comme tir et il est signalé). Jamais d'estimation de remplacement.
- Chaque tir garde ses données brutes, sa valeur et la version du modèle. Une nouvelle version ne s'applique qu'aux tirs suivants ; un tir corrigé n'est recalculé que si sa situation (zone) change.
- Efficacité offensive et rendement défensif comparent les buts **sur tir** aux buts attendus (les buts contre son camp comptent au score, pas dans ces indicateurs).
- Territoire : seuls les intervalles fermés comptent ; moins d'une minute renseignée → pas de pourcentage.
- Comparaison entre matchs : volumes ramenés à la durée de référence de la catégorie. Durées par défaut : U11 2×25, U13 2×30, U14/U15 2×40, U17 et seniors 2×45 (modifiables à la création du match).
- Statistiques recalculées à chaque lecture depuis les données brutes (pas de cache à invalider). La table `match_analyses` est prévue mais inutilisée.

## Diagnostic
- Onze règles déterministes (la matrice du cahier des charges), seuils modifiables par l'administrateur, règles désactivables, simulateur intégré.
- Un match est analysé à partir de 4 tirs relevés (paramétrable). En dessous : pas de diagnostic, et on le dit.
- Solidité : ponctuelle (un match), émergente (signal présent sur 2 matchs ou plus), persistante (4 matchs ou plus et au moins 60 tirs). C'est un libellé de volume, jamais présenté comme une probabilité.
- Une priorité, deux pistes secondaires au plus. Les points forts pèsent moitié moins que les axes de travail.
- Les règles sur les résultats (bons ou mauvais au regard des occasions) demandent au moins 3 matchs.
- Oppositions d'entraînement exclues par défaut, consultables à part. Le niveau de l'adversaire est enregistré mais ne pondère pas encore les calculs.
- Boucle de progression : moyenne de l'indicateur lié à l'axe avant la première séance (5 derniers matchs) et depuis. Texte toujours prudent, jamais de cause affirmée.

## Modules
- Toujours actifs : tirs, buts attendus, historique, diagnostic. Activés par défaut : suivi des entraînements (l'onglet Séances en dépend) et idées d'ateliers. Les autres sont à activer par le coach. L'administrateur peut couper un module pour tous.
- La bibliothèque d'ateliers (24 fiches) vit dans le code (`shared/drills.ts`) ; la table `drill_library` est prévue pour une édition future.
- Quatre onglets seulement ; le cahier du coach est un volet de l'onglet Séances ; les réglages sont derrière l'initiale en haut à droite.

## Interface
- Libellés : « buts attendus » dans les textes ; « xG » seulement comme abréviation sur les petites vignettes, toujours accompagnée de la mention « estimation, modèle simplifié ».
- Police du système (aucune ressource extérieure : rapidité, hors ligne, confidentialité). Palette du cahier des charges. Mode « plein soleil » noir sur blanc pour l'observateur.
- Aucune image ni marque de tiers. La landing page utilise des dégradés et des extraits d'interface plutôt que des photographies (aucune photo libre de droits fournie).

## Parcours d'acquisition, parrainage et adhésions (refonte du 6 décembre 2026)
- **Une seule source pour l'offre** : `shared/offer.ts` (998 €, 5 matchs, 365 jours, fenêtre de reconduction de 30 jours, questionnaire, message de partage, podcast, photographies).
- **Deux parcours, mêmes contenus** : `/invitation/<jeton>` (parrainé) et `/decouvrir` (grand public). Seuls l'offre, les appels à l'action et quelques phrases changent. Une invitation non reconnue affiche l'offre grand public, avec un message.
- **Lien personnel réutilisable** par adhérent (40 caractères hexadécimaux aléatoires), créé à la demande. Il ne révèle que le prénom du parrain, et seulement s'il l'a accepté (réglage dans la fenêtre de partage). Les anciennes invitations à usage unique « entraîneur » sont abandonnées ; celles des co-coachs restent.
- **Le parrainage est attribué par le serveur** à l'inscription, à partir du jeton. Peuvent parrainer : les adhérents dont l'adhésion est en cours (pas les comptes en expérimentation, ni les co-coachs, ni les comptes de démonstration).
- **Expérimentation** : un match compte quand il est terminé et analysable (4 tirs relevés au moins), dans une équipe dont le compte est coach principal. Ne comptent pas : le match d'exemple, l'équipe de démonstration, les matchs non terminés ou sans relevé. Un match compté le reste (table `trial_matches`) : le modifier ne le recompte pas, le supprimer ne rend pas un essai.
- **Après le 5e match** : plus de nouveau match tant qu'aucun choix n'est fait ; tout reste lisible et exportable. Une équipe reste ouverte tant qu'un de ses coachs principaux a un accès en cours.
- **Aucun paiement en ligne**. Filleul : confirmation gratuite en un geste (adhésion d'un an). Grand public : « Demander mon adhésion annuelle » transmet la demande à l'administrateur, qui active l'adhésion après règlement hors application. Rien n'est jamais prélevé.
- **Reconduction** : le parrain peut reconduire à partir de 30 jours avant l'échéance (et après). L'année s'ajoute à l'échéance en cours. Parrain et filleul sont prévenus dans l'application (pas d'e-mail : aucun service d'envoi).
- **Garde-fous** : pas d'auto-parrainage, pas de parrainage croisé, un seul parrain par compte, 8 inscriptions par heure et par adresse réseau, limite de filleuls réglable par l'administrateur (aucune par défaut). Ni commission ni rémunération.
- **Comptes existants** : adhérents sans échéance (type `member`). Les comptes créés par l'administrateur aussi.
- **Points attendus (XP)** : calculés par le moteur à partir des tirs situés des deux équipes (chaque tir est un tirage indépendant de probabilité égale à son xG) ; probabilités de victoire, nul et défaite, puis 3 × victoire + 1 × nul. Présentés comme une simulation, jamais comme une preuve. L'exemple de la page (0-1, 2,10 contre 0,65 but attendu, 2,43 points attendus) est calculé par ce moteur et vérifié par un test.
- **Match d'exemple** offert à l'inscription (`matches.demo = 1`) : visible, supprimable, exclu des analyses et du décompte.
- **Mesure du parcours** : table `events` (nom, variante parrainé ou public, détail court). Aucun cookie, aucun identifiant de personne, aucun outil tiers. Lecture dans l'administration.
- **Photographies** : huit visuels d’illustration générés par IA (Cloudflare Workers AI, modèle Lucid Origin) le 6 décembre 2026, avec l’accord du propriétaire, via un Worker temporaire `managy-photos` supprimé ensuite. Sans marque ni texte ; la page le signale en pied. Pour les remplacer par de vraies photos : déposer les fichiers du même nom dans `public/photos/`.
- **Captures produit** : six captures réelles, produites par `node scripts/captures.mjs` à partir de l'équipe de démonstration (30 à 65 Ko chacune). À régénérer quand l'interface change.
- **Podcast** : composant prêt, invisible tant que `PODCAST` vaut `null` dans `shared/offer.ts`.
- **Identité visuelle** : nouvelle palette appliquée à toute l'application ; titres en Barlow Condensed (police libre, embarquée, aucune requête extérieure).
- **Indicateurs individuels** : non proposés (MANAGy n'enregistre aucun joueur) ; ils ne figurent donc pas dans les captures.

## Saisie du parent, version du 7 décembre 2026 (validée sur simulation par le propriétaire)
- **Orientation fixe** : le camp de l'équipe du parent est toujours en bas, son équipe attaque toujours vers le haut. Plus d'inversion à la mi-temps ; le bouton « attaquent dans l'autre sens » disparaît.
- **Camp du ballon dans le terrain** : un toucher sur une moitié l'allume (événement de territoire) ; un toucher dans la moitié allumée signale un tir à cet endroit. L'équipe qui tire est déduite du camp : en haut, la nôtre ; en bas, l'adversaire. Un second toucher à moins de 450 ms du changement de camp est ignoré.
- **Arrêt de jeu** : éteint la surbrillance (état « pause ») ; à la reprise comme au début de chaque période, on redemande le camp du ballon.
- **Tir en deux temps** : le toucher ouvre une fenêtre avec une vue agrandie centrée sur l'endroit touché ; un toucher dans cette vue précise le point, sans être obligatoire. Dessous : coup de pied arrêté facultatif (corner, coup franc, penalty), puis le résultat en mots simples. Un tir ordinaire reste à deux gestes.
- « Coup franc » est enregistré comme coup franc direct ; « Penalty » place le tir au point de penalty. La liste complète des origines reste disponible pour le coach et dans la correction après match ; la barre d'origine qui suivait chaque tir est supprimée.
- **Suivi du camp actif par défaut** (module « Occupation territoriale ») : le lien d'observation relève tirs et camp, sans choix de mission. Le coach peut couper le module : le parent retrouve alors un terrain où chaque toucher est un tir. Un lien « camp du ballon seulement » reste proposé pour un deuxième parent.
- Tir depuis son propre camp, ou sans position : dans le menu « ⋯ ».
- Terrain dessiné aux proportions réelles (68 × 105), coins arrondis ; panneaux et boutons en pilules avec une lueur discrète. Le mode plein soleil garde un contraste maximal.
- Correctif associé : les tailles de texte des boutons étaient écrasées dans toute l'application par une règle CSS hors couche ; elle est désormais dans la couche de base.
- **Fin du match** : une fois tout envoyé, le parent voit un bouton « Fermer » (si le téléphone refuse la fermeture, une phrase lui dit de fermer l'onglet). Quand le coach a lancé lui-même la saisie depuis sa rencontre (« Saisir moi-même », mémorisé sur l'appareil), le bouton devient « Voir l'analyse du match » et le ramène à la rencontre dans son espace.

## Accueil du coach en trois choix (8 décembre 2026, demande du propriétaire)
- L'accueil ne propose plus que **Observer**, **Analyser**, **Planifier**. Plus de chiffres, de diagnostic ni de dernier match à cet endroit : ils se lisent dans « Analyser ». Seule précision conservée : le match en attente, sous « Observer ».
- « Observer » ouvre le match en attente s'il y en a un, sinon la création d'un match (officiel, amical ou opposition).
- À l'accueil, la barre du bas est masquée (les trois cartes en tiennent lieu). Ailleurs, elle reprend les mêmes mots : Accueil, Observer, Analyser, Planifier.
- Restent affichés à l'accueil quand ils s'appliquent : le compteur d'expérimentation, le bilan de fin d'essai et les messages de parrainage.
- Dans « Analyser », vue « Dernier match » : un lien mène au rapport complet de la rencontre.
- **Pictogrammes** (8 décembre 2026, validés par le propriétaire) : chaque choix de la fenêtre de tir porte un petit dessin au trait à gauche de son libellé ; les boutons ne grossissent pas. Consigne de la vue agrandie : « touchez l'endroit exact du DÉPART du tir ».

## « Analyser » en deux tuiles et appréciation du coach par poste (8 décembre 2026, demande du propriétaire)
- **Deux tuiles** à l'entrée de « Analyser » : « Analyse automatique » (l'analyse existante : points attendus, occasions, territoire) et « Affinée par le coach ».
- **Libellé** : la première tuile dit « l'algorithme MANAGy seul », et non « IA ». Le moteur est un ensemble de règles déterministes ; l'appeler intelligence artificielle serait inexact vis-à-vis des entraîneurs. À changer si le propriétaire le souhaite, en connaissance de cause.
- **Appréciation par rencontre** : le coach coche les postes sur lesquels il a une observation (gardien, défense centrale, latéraux, milieux, ailiers, attaquants), puis répond pour chacun à des questions fermées, « ce qui a péché » et « ce qui a été bon ». 43 observations au total. Modifiable ensuite. Enregistrée sur la rencontre (`matches.review`), partagée entre les coachs de l'équipe, incluse dans l'export.
- **On parle du poste, pas d'un enfant** : aucun nom, aucune note individuelle.
- **Ateliers par poste dans « Planifier »** : chaque point à travailler a un atelier ciblé (28 fiches dans `shared/positions.ts`). La liste s'appuie sur les cinq dernières rencontres appréciées ; un point relevé sur plusieurs matchs remonte en tête et affiche son nombre de matchs. Les points d'appui sont rappelés sous chaque poste.
- L'appréciation ne modifie pas l'analyse automatique : les deux lectures restent distinctes. Les croiser (par exemple relier « relance dans l'axe » aux occasions concédées) est une suite possible.
- Le match d'exemple n'est pas proposé à l'appréciation.
