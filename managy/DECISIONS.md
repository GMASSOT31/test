# MANAGy — décisions techniques et hypothèses

Chaque choix ci-dessous est le plus simple et le plus réversible compatible avec le cahier des charges.

## Projet et hébergement
- **Dossier `managy/` dans le dépôt existant**, totalement indépendant de QUIZy (aucun fichier partagé, Worker et base séparés). Déplaçable tel quel dans un dépôt dédié.
- **Architecture du cahier des charges retenue** : React 19 + TypeScript + Vite, Tailwind 4, Cloudflare Workers avec Static Assets, D1, Recharts, SVG, IndexedDB, Vitest + Playwright. Aucun service payant, aucune IA, aucun envoi de SMS.
- **Pas de mise en ligne faite** : elle crée des ressources sur le compte Cloudflare (Worker `managy`, base D1) et demande un accès que la session n'avait pas. Procédure dans `PROJECT_STATUS.md`.

## Comptes et sécurité
- Connexion par e-mail et mot de passe (PBKDF2-SHA-256, 100 000 itérations, sel par compte) ; session par cookie `HttpOnly`, `SameSite=Lax`, jeton haché en base.
- Aucune inscription publique : un compte naît d'une invitation (ou de l'administrateur). Le premier compte (super-administrateur) se crée sur `/installer` avec le secret `SETUP_CODE` du Worker.
- **Code adhérent** : exigé à la création de tout nouveau compte par invitation (entraîneur comme co-coach). Il vient du secret `MEMBER_CODE` du Worker, ou de l'administrateur (onglet Invitations) ; seule son empreinte est stockée, il n'est jamais affiché ni écrit dans le dépôt. Espaces et points ignorés à la saisie ; 10 essais par invitation et par 10 minutes.
- La landing page affiche le tarif des non-adhérents : 998 € par an. Aucun paiement en ligne n'est prévu dans l'application.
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
