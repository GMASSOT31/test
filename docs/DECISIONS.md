# QUIZy — décisions, justifications et solutions écartées

Registre des choix qui structurent le projet. But : qu'un nouvel intervenant ne refasse pas un débat déjà tranché et ne
réintroduise pas une solution refusée. Sources : historique des PR nº 1 à 83, documents du dépôt, demandes du propriétaire.

Lecture des mentions : **« décision du propriétaire »** = consigne explicite, datée dans le dépôt ; **« justification
reconstituée »** = raison déduite du code ou de l'historique, sans trace écrite de la discussion. Une décision se modifie
seulement avec l'accord explicite du propriétaire ; l'ajouter alors ici, sans effacer l'ancienne.

## 1. Produit et pédagogie

| Date | Décision | Pourquoi | Écarté |
|---|---|---|---|
| 29–30 oct. 2026 | Premiers parcours : quiz, flashcards, « programme de révision » (une question est sue après 3 réussites d'affilée), puis parcours guidé v1 et v2 avec validation par un adulte | Premières versions, sur Google Apps Script | Remplacés par le parcours v3 |
| 8 nov. 2026 (PR 28) | **Parcours v3 : révision espacée.** Cinq niveaux par question, intervalles 1, 3, 7, 14 jours, plan calé sur la date du contrôle, révision express la veille | S'appuyer sur ce qui est établi : se tester plutôt que relire, espacer, réapprendre dans la séance, retrouver plutôt que reconnaître, corriger tout de suite, mélanger ([BUSINESS_RULES.md](BUSINESS_RULES.md) §4.1) | Le niveau déclaré par l'enfant ; la validation par un adulte ; le compteur de 3 réussites d'affilée. Les anciennes clés `prog_`, `done_`, `parcours_` ont été effacées par une migration unique |
| 8 nov. 2026 | **Seule la première réponse d'une question dans une séance compte ; réviser en avance ne fait pas avancer le plan** | Une réussite juste après la correction ne prouve pas la mémorisation | Compter chaque essai |
| 13–14 nov. 2026 (PR 32 à 35) | L'administration devient l'**« Espace parents »**, à deux onglets (Enfants, Leçons), pensée pour le téléphone | L'utilisateur réel est un parent sur son téléphone, pas un enseignant | L'interface à nombreux onglets et le vocabulaire « enseignant » |
| 13 nov. 2026 (PR 33) | **Familles invitées par code**, cloisonnées ; un administrateur principal | Ouvrir à quelques familles sans gestion de comptes lourde | Inscription libre |
| 15 nov. 2026 (PR 36, 37) | **Créer une leçon avec une IA sans que QUIZy appelle une IA** : QUIZy fabrique la demande, le parent la donne à l'IA de son choix et colle la réponse | Aucun coût, aucune clé, aucun envoi de données par l'application ; le parent relit avant de créer | Une API d'IA intégrée, un abonnement |
| 16 nov. 2026 (PR 39) | **L'application s'appelle QUIZy** (pages, manifeste, Worker) — décision du propriétaire | Nom unique partout | — |
| 16 nov. 2026 (PR 48) | **Questions de synthèse autoévaluées**, sans note automatique ni appel d'IA en séance | Faire rédiger sans prétendre corriger automatiquement un texte libre | Notation automatique |
| 16 nov. 2026 (PR 43) | Profils « Qui es-tu ? » **mémorisés sur l'appareil seulement**, jamais de PIN ni de mot de passe | Connexion rapide des enfants sans secret stocké | Session durable, PIN mémorisé |
| 21 nov. 2026 (PR 53, 54, 56) | **Quiz sur invitation** (« orphelins ») : un lien à durée limitée, une seule leçon, secret dans le fragment d'adresse, regroupés dans l'onglet Enfants | Faire essayer QUIZy à un enfant sans créer de compte | Compte temporaire, profil mémorisé |
| 22 nov. 2026 (PR 63, 67) | **Rappels programmés entre 7 h et 22 h (heure de Paris) ; séance volontaire possible à toute heure** | Ne pas solliciter un enfant la nuit, sans l'empêcher de réviser | Bloquer les séances la nuit |
| 22 nov. 2026 (PR 65, 67) | **Mode immersif** dès l'ouverture d'une leçon ; **indice personnel** demandé à la deuxième erreur sur une question | Concentration ; ancrer par une image mentale choisie par l'enfant. L'indice n'apparaît pas dans le suivi du parent | — |
| 25 nov. 2026 (PR 68) | **Images des questions : seulement des images envoyées dans QUIZy**, jamais d'adresse extérieure ; l'IA dessine une figure SVG ou décrit l'image à ajouter — décision du propriétaire | Pas de contenu tiers, pas de lien qui casse, pas de fuite d'adresse | Images par URL externe |
| 25 nov. 2026 (PR 69) | **Nettoyage automatique des images** : déclenché seulement par un envoi qui atteindrait 90 % des 400 Mo ; inutilisées les plus anciennes, puis utilisées les plus anciennes, jusqu'à 80 % — décision du propriétaire | Ne jamais bloquer un parent qui ajoute une image | Refuser l'envoi quand l'espace est plein. **Ne pas étendre ce nettoyage à d'autres données** |
| 25 nov. 2026 (PR 70) | **Fiche enfant repliée sur une seule ligne** ; la ligne de suivi n'apparaît que pendant un quiz ouvert — décision du propriétaire | Lisibilité sur téléphone | Ne pas réafficher « Aucun quiz détecté » |
| 13 déc. 2026 (PR 73, 76) | **QUIZy Enquête** : jeu secondaire tiré d'un quiz, sans effet sur la progression, caché jusqu'à attribution ; trois témoins récurrents (Alma, Basile, Nour) | Varier la révision sans fausser la révision espacée | Faire compter l'enquête dans la progression ; appeler une IA |
| 13 déc. 2026 (PR 77) | Onglet Leçons : trois accès rapides et une bibliothèque, créations du foyer avant le catalogue | Accès direct aux trois créations | L'ancienne présentation en parties (la suite 33 la décrit encore : [TESTING.md](TESTING.md) §5) |
| 18 déc. 2026 (PR 78) | **« Fil »** : nom visible décidé par le propriétaire. Coupé par défaut, réservé aux enfants cochés de la famille de l'administrateur principal, contenus originaux seulement | Essai en famille, sous contrôle d'un adulte | Les noms « Découvrir » et « Scroll » ; **YouTube et tout contenu tiers**, tant que la protection et la présence d'un adulte ne sont pas vérifiées |
| 24 déc. 2026 (PR 80) | **« Préparer un contrôle »** (contrat `quizy-1`) : notions, preuves par notion, contrôle blanc réservé. Une reconnaissance seule, une correction immédiate ou une réponse ouverte autoévaluée ne démontrent pas la maîtrise ; ancrage et maîtrise exigent 24 h d'écart | Mesurer un acquis et non une familiarité | Convertir les anciennes leçons ; modifier une préparation après envoi. **Les seuils sont des hypothèses produit**, non validées par un essai |
| 24–25 déc. 2026 (PR 81, 82) | Page **`/bienvenue`** et **admission privée** : le parent laisse une adresse, le propriétaire décide et remet lui-même un code individuel. Variante 4 (combinée) seule active | Accueillir de nouvelles familles au compte-gouttes | Courriel automatique, inscription ouverte, promesse d'efficacité ou statistique sans preuve, traceur tiers |
| 28 déc. 2026 (PR 83) | **Envoi d'un quiz par SMS, sans compte, en pilote** réservé à la famille du propriétaire ; coupé par défaut | Faire découvrir un quiz par un simple lien | Voir §3 |

## 2. Technique et exploitation

| Date | Décision | Pourquoi | Écarté |
|---|---|---|---|
| 29 oct. 2026 | Départ sur **Google Apps Script** | Gratuit, sans serveur à gérer | — |
| 29 oct. 2026 (PR 16) | **Identifiants de question stables** ; une question sans identifiant prend l'empreinte FNV-1a de son énoncé | Corriger une question sans perdre la progression | Identifier une question par sa position |
| 16 nov. 2026 (PR 40) | **Passage à Cloudflare Workers** (offre gratuite) | Plus rapide (objectif : moins de 300 ms contre 1 à 3 s), sans cadre Google, installable sur l'écran d'accueil, sans la limite de 500 Ko | Rester sur Apps Script |
| 16 nov. 2026 | **La logique est reprise telle quelle** (`Code.gs` inchangé, services Google réimplémentés par un adaptateur) | Parité prouvée par les suites existantes, aucun risque de réécriture | Réécrire le serveur |
| 16 nov. 2026 | **L'ancien site Apps Script n'est jamais désactivé, redirigé ni mis en lecture seule** — décision du propriétaire | Retour arrière toujours possible, aucune famille bloquée | Bascule forcée |
| 16 nov. 2026 | **Un seul Durable Object avec SQLite** pour toutes les données | Une requête à la fois = le verrou d'Apps Script ; mêmes clés, mêmes valeurs. Volume d'une poignée de familles | D1, KV, Supabase (justification reconstituée) |
| 16 nov. 2026 | **Fichiers intégrés au Worker**, pas de Workers Assets | L'envoi des Assets utilisait un jeton temporaire incompatible avec le proxy des sessions de développement | Workers Assets |
| 16 nov. 2026 | **Hachage des PIN et mots de passe conservé à l'identique** (SHA-256 de `sel:secret`) | Les comptes existants marchent après import | Changer d'algorithme (obligerait à tout réinitialiser) |
| 16 nov. 2026 (PR 44 → 45) | Le partage entre familles a été livré par une seconde PR ; la première a été fermée sans fusion | **Raison non documentée** | — |
| 21 nov. 2026 (PR 51) | Documentation commune pour deux agents de développement (Claude Code et Codex) | Travailler à plusieurs sans se marcher dessus | Une documentation par outil |
| 25 nov. 2026 (PR 68) | **Images dans une table `media` séparée**, référencées par `/media/<32 hex>` | Ne pas consommer la jauge de 500 Ko des propriétés | Images dans les propriétés |
| 13 déc. 2026 (PR 74, 75) | **Publication par la branche `publication-quizy`** et un workflow GitHub Actions, avec un jeton Cloudflare restreint au seul Worker `quizy` | Publier en autonomie sans confier un jeton large à une session ; un seul déploiement à la fois ; contrôle automatique de ce qui est servi | `wrangler deploy` manuel depuis une session ; liaison « Workers Builds » ; jeton global |
| 24 déc. 2026 | **Aucun changement de schéma SQLite, aucune migration** : les nouveautés ajoutent des champs JSON ou des clés | Retour arrière sans conversion de données | Migration de schéma |
| 24 déc. 2026 | **Repli protégé** (`codex/repli-quizy-protege`) plutôt que retour direct au Worker du 18 décembre | L'ancienne version ne masque pas la banque réservée des préparations | Rollback direct |
| 31 déc. 2026 | **Documentation permanente indépendante du modèle** : `AGENTS.md` unique à la racine, six documents dans `docs/`, `CLAUDE.md` réduit à un renvoi | Continuité technologique : reprise possible par n'importe quel agent | Dupliquer les consignes par outil |

## 3. Solutions écartées : ne pas les réintroduire

- **Accepter automatiquement la réponse complète du QCM en rappel écrit** (branche `fix/reponses-espagnol`, commit `2e2992a`) :
  **rejeté par le propriétaire**, car cela facilite le copier-coller au lieu du rappel. La branche reste hors de `main` ;
  ne pas la fusionner ni reproduire ce comportement.
- **Contenu tiers dans le Fil** (YouTube, liens, lecteurs externes) : écarté tant que la protection et la présence d'un
  adulte ne sont pas vérifiées.
- **Envoi par SMS, pilote du 28 décembre 2026** — choix à conserver tant que le propriétaire ne les lève pas :
  - QUIZy **n'envoie aucun SMS** : il ouvre Messages avec un texte prérempli. Écrire « Le lien est prêt », jamais « SMS envoyé ».
    Écartés : service d'envoi de SMS, achat, domaine.
  - **Verrou `SHARE_PILOT` appliqué à chaque appel**, et non au seul réglage : la première version ne le vérifiait qu'à
    l'enregistrement du réglage, et une sauvegarde altérée aurait pu ouvrir d'autres familles (recette indépendante du
    28 décembre). Le réglage et les liens sont pour la même raison exclus de la sauvegarde et de l'import.
  - **Questions avec image exclues** : l'adresse d'une image déjà vue reste valide après la coupure du lien.
  - **Aucun score, aucune réponse, aucune progression côté serveur** ; jeton jamais enregistré ni journalisé ; correction
    calculée par le serveur, une réponse à la fois, jamais envoyée d'avance.
- **Désactiver ou rediriger l'ancienne application Apps Script.**
- **Le dépôt `GMASSOT31/quizy`** : prototype, à ne pas utiliser ; le vrai dépôt est `GMASSOT31/test`.
- **Tester sur la vraie base ou avec un vrai compte**, y compris « juste pour vérifier ».
- **Étendre le nettoyage automatique** à d'autres données que les images.

## 4. Questions ouvertes (non tranchées)

- Suite 33 : adapter les tests au nouvel onglet Leçons, ou corriger l'écran ? ([TESTING.md](TESTING.md) §5)
- Ouverture de l'envoi par SMS au-delà du pilote : conditions et calendrier non fixés.
- Dépôt public ou privé ([INFRASTRUCTURE.md](INFRASTRUCTURE.md) §1).
- Domaine personnalisé : évoqué à la migration (« un nom de domaine plus tard »), jamais décidé.
- Sauvegarde régulière des données réelles : aucune procédure périodique n'est définie.
- Délégation du parrainage, retours après évaluation, essai comparatif de l'efficacité : envisagés
  ([cloudflare/landing/README.md](../cloudflare/landing/README.md), [cloudflare/recette/README.md](../cloudflare/recette/README.md)), non planifiés.
