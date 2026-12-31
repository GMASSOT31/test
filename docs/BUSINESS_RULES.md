# QUIZy — règles métier et pédagogiques

Document de référence : **tout ce que l'application fait, et pourquoi**, indépendamment de la plateforme.
À lire avant toute modification d'un comportement, toute réécriture ou toute migration : une nouvelle version doit respecter
chaque règle ci-dessous (les suites `tests/` les vérifient). Ce fichier s'appelait `docs/LOGIQUE-APP.md` jusqu'au 31 décembre 2026.

Sources : `cloudflare/source/Code.gs` et ses modules (serveur), `cloudflare/source/Index.html` (page élève),
`cloudflare/source/admin.html` (espace parents), `cloudflare/source/Contenu.gs` (leçons fournies). Le dossier `apps-script/` est
l'ancienne version, figée. Voir aussi [ARCHITECTURE.md](ARCHITECTURE.md) (où chaque règle est codée),
[DECISIONS.md](DECISIONS.md) (pourquoi), [PARCOURS-V3.md](PARCOURS-V3.md) (genèse du parcours).

Les sections 1 à 10 décrivent le socle ; les sections sans numéro qui suivent décrivent les fonctions ajoutées depuis
décembre 2026. Les seuils chiffrés (intervalles, pourcentages, limites) sont des **choix de produit**, pas des résultats
mesurés : aucun essai n'a établi leur effet scolaire.

---

## 1. Les acteurs

| Acteur | Accès | Ce qu'il fait |
|---|---|---|
| **Élève (enfant)** | page élève (`/`) avec **classe + pseudo + PIN** | révise ses leçons, voit ses progrès, fait des flashcards |
| **Parent invité** | espace parents (`/parents`) avec **pseudo + mot de passe** | gère SA famille : ses enfants, leurs leçons, leur suivi |
| **Administrateur principal** (l'utilisateur) | même espace, son pseudo (`ADMIN_PSEUDO`) | comme un parent + modifie les leçons fournies, invite des familles (code), voit les familles, sauvegarde |

| **Élève invité** (« orphelin ») | lien à durée limitée, sans compte | révise une seule leçon ; peut transmettre à un parent un lien pour créer sa famille |
| **Destinataire d'un quiz par SMS** | lien `/q#<jeton>`, sans compte | répond à un quiz ; rien n'est enregistré |

Un élève ne voit **que** les leçons et paquets qui lui sont attribués. Un parent ne voit **que** sa famille.

---

## 2. Les données

Stockage clé → valeur (table `props`, héritée de `PropertiesService` : jauge de ~500 Ko au total, 9 Ko par valeur, les gros
éléments sont découpés en morceaux `<clé>~0, <clé>~1…` avec une tête `{ _chunks, id, ajoute }`). Mécanique du stockage,
tables `cache` et `media`, contenu de la sauvegarde : [ARCHITECTURE.md](ARCHITECTURE.md) §5.

| Clé | Contenu |
|---|---|
| `student_<id>` | `{ id, classe, pseudo, salt, hash, ajoute, fam? }` — hash = SHA-256 hex de `salt + ':' + PIN` |
| `parent_<id>` | famille invitée : `{ id, pseudo, famille, salt, hash, ajoute, vu }` (même hachage, mot de passe) |
| `quiz_<id>` | leçon créée : `{ id, titre, matiere, emoji, description, lien?, pour:[idÉlève], questions:[…], ajoute, fam? }` |
| `deck_<id>` | paquet de flashcards en plus : `{ id, titre, matiere, emoji, description, pour, cartes:[{recto, verso}], ajoute, fam? }` |
| `override_<id>` | version modifiée d'une leçon fournie (l'original reste dans `Contenu.gs`, « Rétablir » supprime l'override) |
| `builtin_assign` | `{ idLeçonFournie: [idÉlève…] }` — à qui est donnée chaque leçon fournie (toutes familles) |
| `lesson_discipline_<id>` | `{ id, name }` — discipline de classement créée par l’administrateur principal |
| `lesson_classification_<type>:<idLeçon>` | identifiant de la discipline dans la vue Leçons de l’administrateur. Sans effet sur les matières, les attributions et la progression |
| `srs_<idÉlève>__<idLeçon>` | révision espacée d'un élève sur une leçon (voir §4) |
| `schema_version` | `'3'` (migration unique déjà faite : anciennes clés `prog_`, `done_`, `parcours_` effacées) |
| `ADMIN_PSEUDO` | pseudo de l'administrateur principal (choisi à sa 1re connexion) |
| `ADMIN_PASSWORD` | mot de passe de secours de l'administrateur, prioritaire. Sur Cloudflare ce n'est pas une propriété mais un secret du Worker, **absent en temps normal** ([INFRASTRUCTURE.md](INFRASTRUCTURE.md) §5) |
| `ADMIN_PASS_HASH` | `sel:hash` quand l'admin a changé son mot de passe depuis l'appli (`ADMIN_PASSWORD` est alors retiré) |
| `share_access` | `{ on, familles }` : envoi par SMS ; absent = coupé. `familles` est ignoré pendant le pilote. Exclu de la sauvegarde et de l’import |
| `partage_<id>` | lien SMS : `{ kind, quizId, quizAjoute, fam, famAjoute, created, expires }`. `id` = empreinte du jeton, jamais le jeton. Exclu de la sauvegarde et de l’import |
| `INVITE_CODE` | code d'invitation `XXXX-XXXX` (absent = inscriptions fermées) |
| `shares` | partage des leçons entre familles (voir §5 ter) |
| `guest_<id>` | quiz sur invitation : `{ id, pseudo, ajoute, expires, exam, hash, parentHash, quiz }`. `id` = `invite-<32 hex>` ; `hash` et `parentHash` = empreintes du lien élève et du lien parent à usage unique ; `quiz` = copie de la leçon |
| `enquete_<id>` | dossier d'une enquête : scènes, `sourceId`, `sourceTitre`, `pour:[idÉlève]`, `fam?` (voir « QUIZy Enquête ») |
| `discover_access` | réglage du Fil : `{ on, eleves:[ids], maj }` ; absent = coupé |
| `landing_abc` | compteurs agrégés de la page Bienvenue : par variante `[visites, demandes]`, sans donnée personnelle |

Le cache temporaire `quiz-visible|<idÉlève>` porte le quiz visible, le dernier signal et la dernière réponse signalée. Il expire après 75 secondes, reste limité à l’administrateur principal pour ses propres enfants et ne figure pas dans les exports.

L'enregistrement `srs_…` porte aussi, selon les fonctions utilisées : `memoryCues` (indices personnels), `syn` (dernières synthèses), `ses` (séances), et pour les préparations de contrôle `proofs`, `mock`, `used`, `report`.

**Famille** : champ `fam` = id du parent invité ; absent = famille de l'administrateur principal.
Les identifiants (`id`) sont des « slugs » du pseudo / titre, rendus uniques (`leo`, `leo-2`…).

### Une question
- QCM : `{ id, question, options:[2..6], correct:index, rappel?:[réponses courtes], explication? }`
- Réponse écrite : `{ id, question, reponses:[1..10 acceptées], explication? }`
- Plusieurs champs : `{ id, question, champs:[{ label, reponses, groupe? }], libre?, explication? }`
- `id` = 8 caractères hexadécimaux, **stable** : la progression y est attachée. Une question sans `id` (leçons fournies d'origine)
  prend l'empreinte **FNV-1a 32 bits** de son énoncé (`qhash_` serveur = `qhash` page : **les deux doivent rester identiques**).
- Corriger l'énoncé ou la réponse garde l'`id`, donc la progression.
- Comparaison des réponses écrites : insensible à la casse, aux accents, à la ponctuation et aux espaces ; un nombre décimal
  « 0,25 » = « 0.25 » (mais ≠ « 25 »).
- Limites : 60 questions par leçon, énoncé 300 car., réponse 150, explication 400, 150 cartes par paquet.
- **Images** (tout type de question, facultatives) : `image` (montrée avec l'énoncé, agrandie au toucher) et `imageReponse`
  (montrée après la réponse, avec l'explication ; aussi sur la carte « À retenir » et les flashcards tirées des questions).
  Format `{ src: '/media/<32 hex>', alt? }` : seule une image envoyée dans QUIZy est acceptée (photo réduite à 1600 px en JPEG
  dans le navigateur, ou figure SVG sans script ni lien extérieur). `imageSuggeree { moment, description }` = image proposée par
  l'IA mais pas encore ajoutée : visible seulement dans l'éditeur des parents. L'IA peut dessiner une figure en SVG
  (géométrie, graphique, schéma, frise) ou décrire l'image à ajouter (carte, photo, document) ; une figure refusée par le
  serveur devient une suggestion, la leçon est créée quand même. Les images sont dans l'export complet et reprises à l'import.
- **Espace des images** : 400 Mo. Nettoyage automatique (décision de l'utilisateur, 25/11/2026) : quand un envoi ferait
  atteindre 90 %, QUIZy efface d'abord les images qui ne servent plus dans aucune leçon (les plus anciennes d'abord), puis,
  si ça ne suffit pas, les plus anciennes encore utilisées, jusqu'à redescendre à 80 % (nouvelle image comprise). Une image
  envoyée depuis moins de 24 h et pas encore enregistrée passe en dernier. Une question dont l'image a été effacée garde son
  texte : l'image disparaît chez l'enfant (pas de cadre vide) et l'éditeur prévient le parent. Le parent qui envoie une image
  est informé du nombre d'images effacées.

---

## 3. Les leçons
- **Leçons fournies** (Contenu.gs, 13 leçons au 23 novembre 2026, dont les deux quiz de poker illustrés). Chaque parent les attribue aux enfants autorisés. L’administrateur principal peut les modifier, les rétablir et les ranger dans des disciplines.
- **Leçons créées** par un parent : à la main (formulaire) ou **avec une IA** (assistant en 3 étapes, §8). Rangées dans sa famille.
- **Flashcards** : chaque leçon donne automatiquement un paquet (recto = question, verso = bonne réponse) ; des paquets « en plus » peuvent être créés.

---

## 4. Le cœur : la révision espacée (parcours v3)

### 4.1 Principes pédagogiques
1. **Se tester plutôt que relire** : le niveau ne dépend que des réponses, jamais de l'avis de l'enfant.
2. **Espacer** : une question réussie revient de plus en plus tard ; une erreur la fait revenir vite.
3. **Réapprendre dans la séance** : une question ratée revient 4 écrans plus loin, jusqu'à être réussie.
4. **Retrouver plutôt que reconnaître** : QCM pour découvrir, puis questions **sans choix** pour ancrer.
5. **Correction immédiate** : la bonne réponse et l'explication s'affichent tout de suite.
6. **Mélanger** : la révision du jour mélange les leçons.

### 4.2 Les 5 niveaux d'une question
Enregistrement `it[idQuestion] = [niveau, échéance(ms), erreurs, réussites, erreursSûres]`.

| Niveau | Nom | Atteint quand | Revient (sans contrôle) |
|---|---|---|---|
| 0 | 🌱 Nouvelle | jamais réussie | — |
| 1 | 🌿 Découverte | réussie en QCM, ou après une erreur (retour au niveau 1) | demain (J+1) |
| 2 | 🌳 Rappelée | réussie **sans choix**, du premier coup, alors qu'elle était **à revoir** | J+3 |
| 3 | ⭐ Ancrée | idem | J+7 |
| 4 | 🏆 Maîtrisée | idem | J+14 (J+30 en mode entretien) |

Intervalles : `INTERVAL_DAYS = [0, 1, 3, 7, 14]`, `MAINTENANCE_DAYS = 30`. Les échéances régulières commencent à **7 h, heure de Paris**, le jour prévu. Les rappels sont programmés entre 7 h et 22 h. L’élève peut démarrer une séance à toute heure.

### 4.3 Règles de réponse (`answer`)
Paramètres : leçon, question, `stage` (`qcm` ou `rappel`), `ok` (juste du premier essai), `conf` (`sur` | `doute` | ''), `sid`
(identifiant de séance), `opId` (identifiant d'opération).
- **Idempotence** : une opération déjà vue (`opId` parmi les 40 derniers) ne compte pas deux fois (réseau qui rejoue).
- **Seule la première réponse d'une question dans une séance compte.** Un nouvel essai dans la même séance (après correction) ne fait
  que passer une question **nouvelle** au niveau 1 si elle est enfin réussie.
- Une question est **« à revoir »** si niveau > 0 et échéance ≤ maintenant + 5 min.
- **Réussite** : réussites +1 ; niveau 0 → 1 ; si à revoir : en `rappel` sans doute → niveau +1 (max 4), en QCM ou « je crois savoir » →
  niveau inchangé ; **si pas à revoir (révision en avance / séance bonus) : rien ne change** (le plan ne bouge pas).
  Puis échéance = `dueFor_(niveau)`.
- **Erreur** (ou « Je ne sais pas ») : erreurs +1 ; si l'enfant était **sûr**, erreursSûres +1 ; niveau → 1 (0 reste 0) ;
  échéance = `dueFor_(1)` (au plus vite).
- Si la date du contrôle est passée, le plan est vidé (retour au rythme normal).

### 4.4 Date du contrôle et plan de séances (`makePlan_`)
Fixée par l'enfant à la 1re ouverture de la leçon (Demain, Après-demain, Dans une semaine, Pas de contrôle, ou une date), ou par le
parent (suivi, ou étape 3 de la création IA). Bornes : d'aujourd'hui à 1 an.
- **Contrôle demain = mode express** : premier créneau planifié prochainement entre 7 h et 22 h, rappel à **+1 h** uniquement s’il tombe avant 22 h, puis dernier rappel **facultatif à partir de 7 h** le matin du contrôle.
- 2 jours : aujourd'hui, demain à partir de 7 h, puis le rappel facultatif le matin du contrôle. 3 jours : aujourd'hui, demain, la veille.
- Plus loin : aujourd'hui, demain, J+3, J+7, J+15… (`next = next × 2 + 1`) et **toujours la veille**.
- Contrôle aujourd'hui : un créneau planifié aujourd’hui s’il reste du temps avant 22 h.
- Les plans enregistrés avant cette règle (créneaux de nuit) ne sont pas réécrits : ils sont **ramenés dans la plage 7 h – 22 h à la lecture**.
- Avec un contrôle actif, `dueFor_` place la question à la **prochaine séance du plan** (en express : au moins 59 min plus tard,
  sinon un autre jour) ; une question **ancrée ou maîtrisée** saute à la **dernière** séance. S'il n'y a plus de séance : rythme normal.
- Changer la date recalcule le plan et ramène les questions déjà travaillées à la prochaine séance.
- Après le contrôle, la leçon demande : **🧠 garder en mémoire** (mode `entretien` : rappels espacés, maîtrisées à 30 jours) ou
  **📦 archiver** (mode `archive` : hors révision du jour, réactivable). Mode normal : `actif`.

### 4.5 Composition d'une séance (page élève, `buildTasks`)
- Une séance vise ~15 questions (~10 min) : d'abord les questions **à revoir** (au plus 20, posées **sans choix**), puis des
  **nouvelles** par **blocs de 5** : les 5 cartes « 📖 Je découvre » (question + réponse + explication), puis ces 5 en QCM « ✅ Je teste ».
- **Avec un contrôle à venir** : toutes les nouvelles questions dès la 1re séance (jusqu'à 40), sinon elles n'auraient pas le temps de revenir.
- **« Déjà travaillée en classe »** (`tf`) : pas de cartes, on commence directement par le QCM.
- **Erreur** : bonne réponse affichée, puis « 🔁 Je corrige » : la question revient 4 écrans plus loin (même étape), jusqu'à réussite.
- **Séance bonus** (rien à revoir ni à découvrir) : 10 questions, les moins avancées puis les plus ratées ; ses erreurs comptent,
  ses réussites n'avancent pas le plan.
- **Révision du jour** (accueil) : les questions à revoir de **toutes** les leçons actives, les plus anciennes d'abord, 30 au plus, **mélangées**.
- Passage automatique à la question suivante après une bonne réponse du premier coup (1 s, 1,8 s s'il y a une explication).

Après deux erreurs sur une même question, une consigne invite l’élève à associer les mots à retenir à des éléments d’une scène familière. L’indice est enregistré sous `memoryCues[idQuestion]` dans la progression du quiz. Il s’affiche à la demande lors des rappels suivants et ne figure pas dans le suivi parent.

### 4.5 bis Questions de synthèse (QUIZy Cloudflare, depuis le 16/11/2026)
- Type de question `{ id, question, synthese: true, modele, attendus:[2..5], explication? }` (10 au plus par leçon, en plus des
  60 questions). Générées par l'IA à la création (15 % du nombre de questions, arrondi au-dessus), modifiables dans l'éditeur.
- Proposées en fin de séance d'une leçon quand ≥ 50 % des questions « classiques » sont au moins Rappelées 🌳 (≥ 30 % à 7 jours
  ou moins du contrôle) : 1 nouvelle par séance (2 près du contrôle, + 1 déjà vue en avance). Jamais en cartes « Je découvre ».
  Une synthèse due revient comme les autres (révision du jour comprise). Aucun appel IA en séance.
- Écran : la question, une zone de texte, « Valider » → réponse modèle + éléments attendus à cocher (la liste ne fait que
  suggérer) → autoévaluation : ✅ J'ai réussi / 🟡 Partiellement / ❌ Je n'ai pas réussi. Pas de note automatique, pas de nouvel
  essai dans la séance, pas de passage automatique. Flashcard : la réponse modèle au verso.
- Serveur `answerSynthese(…, évaluation, texte, sid, opId)` → même moteur que `answer` : réussi = rappel réussi (niveau +1 si à
  revoir, intervalle plus long) ; partiel = « juste mais je doutais » (niveau inchangé, revient plus vite) ; non = erreur
  (niveau 1, J+1). Les 3 dernières réponses rédigées et autoévaluations sont gardées (`srs.syn`) et montrées au parent.

### 4.6 Les formes d'une question selon l'étape
- **QCM d'origine** : choix mélangés ; la bonne réponse s'affiche toujours après le choix.
- **Réponse écrite en étape QCM** : choix fabriqués avec la bonne réponse + jusqu'à 3 autres réponses de la leçon.
- **Rappel d'un QCM** : s'il a des réponses courtes (`rappel`), l'enfant **écrit** ; sinon **« QCM masqué »** : il cherche dans sa tête,
  dit « 😎 Je sais, je suis sûr(e) » / « 🤔 Je crois savoir » / « Je ne sais pas », puis choisit parmi 4-5 propositions (choix
  d'origine + bonnes réponses d'autres questions ; Vrai/Faux : rien d'ajouté). « Je crois savoir » juste = pas de montée.
- **Réponse écrite / champs** : une seule validation ; la bonne réponse s'affiche en cas d'erreur.

### 4.7 Fin de séance (`endSession`)
Historique `ses = [[début, durée(s), questions, réussiesPremierCoup, bonus]]` (30 dernières). Bilan affiché : « X / Y réussies du
premier coup », questions qui ont progressé d'un niveau, prochaine séance, ou « Continuer » / « Découvrir 5 nouvelles questions ».

### 4.8 Enregistrement fiable côté élève
Les envois partent **un par un, dans l'ordre**, chacun avec un `opId` ; **3 essais** en cas de panne réseau (pas pour les erreurs
définitives : PIN incorrect, leçon inaccessible…). Indicateur « ⏳ Sauvegarde en attente » / « ✅ Progression enregistrée » /
« ⚠️ ». Le serveur fait foi : la page recopie ce qu'il renvoie.

### 4.9 Indicateurs
- **Avancement** (parent, par leçon et par enfant) = (Découverte×1 + Rappelée×2 + (Ancrée+Maîtrisée)×3) / (3 × nb questions).
  Les leçons archivées ne comptent pas.
- **« Prête pour le contrôle ? »** = part des questions au moins Rappelées : ≥ 90 % ✅ prête, ≥ 60 % 🟡 presque, sinon 🔴.
- **Questions difficiles** : celles qui ont des erreurs (dont « en étant sûr·e »), les 5 pires.

---

## 5. La page élève
- Connexion **Classe / Pseudo / PIN** (insensible à la casse et aux accents). 5 erreurs sur un couple classe/pseudo → blocage 5 min.
  Classe et pseudo préremplis. Le PIN n’est jamais mémorisé dans le profil. La connexion dure le temps de l’onglet. Une panne transitoire déclenche jusqu’à deux relances automatiques. Un refus du serveur arrête les relances et efface la saisie. Lien discret « 👨‍👩‍👧 Espace parents ».
- **Mes leçons** (accueil) : carte « 🎯 Ta révision du jour » (nb de questions, minutes estimées) ; leçons triées : contrôle le plus
  proche, puis « contrôle passé », à réviser, nouvelle, à découvrir, en attente, ancrée ; archivées repliées.
  Chaque carte : badge du contrôle (🔥 aujourd'hui / demain, 📅 date), barre des 5 niveaux, statut et **une seule action**
  (Commencer, Réviser maintenant, Continuer, Séance bonus, Choisir, Réactiver).
- **Mode immersif** dès l’ouverture d’une leçon, y compris pendant sa configuration. La navigation revient en quittant la leçon ou au bilan.
- **Lecture audio** à la demande des questions, des choix visibles, des cartes, des corrections et des indices. La voix vient de l’appareil.
- **Écran d'une leçon** : contrôle (modifiable), plan en pastilles (✓ séances faites), niveaux, bouton principal, « 🃏 Voir les cartes ».
- **1re ouverture** : « Quand est ton contrôle ? » + « As-tu déjà travaillé cette leçon en classe ? » (la date du parent est proposée).
- **Mes progrès** : questions ancrées / total, niveaux, séances et minutes de la semaine, leçons.
- **Flashcards** : un paquet par leçon + paquets en plus ; question → « Voir la réponse » → Oublié / Hésité / Trouvé ; Oublié et
  Hésité reviennent jusqu'à Trouvé. **N'influence jamais la révision espacée.**
- Téléphone : bandeau fin, barre d'onglets en bas (Mes leçons, Mes progrès, Flashcards, Se déconnecter).

### 5 ter. Partage des leçons entre familles (QUIZy Cloudflare, depuis le 16/11/2026)
- Clé `shares` = `{ 'b:<idLeçonFournie>' | 'q:<idLeçonCréée>' : [idFamille…] }`. Une famille invitée ne voit dans « Leçons fournies »
  que ce que l'administrateur lui partage (leçons fournies, leçons de l'administrateur, leçons d'autres familles). Tant que la clé
  n'existe pas, chaque famille garde les leçons fournies déjà données à ses enfants (calculé, écrit au premier partage modifié).
- L'administrateur voit une 3e partie « 👪 Leçons créées par les familles » (famille auteure, partages) : il les donne à ses
  enfants, les partage avec d'autres familles (jamais avec l'auteure), ou les supprime (pour tout le monde).
- Une famille donne une leçon partagée à ses enfants (`setAccess`, sans toucher aux enfants des autres familles), ne la modifie pas
  et ne voit ni l'auteure ni les autres destinataires. L'auteure corrige sa leçon pour tous ; une fois partagée (ou donnée à
  d'autres enfants), elle ne peut plus la supprimer : « demande à l'administrateur ».
- Retirer un partage : les enfants de la famille n'ont plus la leçon ; leur progression est gardée (elle revient si on repartage).
- Onglet « Leçons » : parties repliables avec leur nombre (repliées sur téléphone, ouvertes sur ordinateur, état retenu sur
  l'appareil, localStorage `quizy-lecons-ouvertes`). Fonction serveur `setShare(cred, kind, id, familles)` (administrateur).

### Quiz sur invitation (QUIZy Cloudflare)

- Les commandes réservées à l’administrateur sont repérées en violet. Dans « Enfants → Ajouter un orphelin », l’administrateur choisit un pseudo et une leçon fournie ou créée par lui pour générer le lien.
- La date du contrôle est facultative et proposée pour le lendemain. Elle initialise le parcours habituel, dont la révision express si le contrôle est le lendemain. Le lien expire sept jours après la date choisie, ou sept jours après sa création sans date. Les changements ultérieurs du plan de révision ne prolongent pas le lien.
- L’invitation donne accès à une copie de la leçon et à sa propre progression. Le lien contient un secret transmis dans le fragment d’URL. Après validation il est conservé pour la durée de l’onglet, sans créer de profil mémorisé. Le serveur conserve l’empreinte du secret dans `guest_<id>` et la progression dans `srs_<id>__<quiz>`.
- En fin de séance, l’enfant peut répondre à la question « Cette séance t’a aidé à réviser ? » et envoyer un lien séparé à un parent. Ce lien permet de créer une famille une seule fois et expire avec l’invitation. Les liens déjà émis fonctionnent indépendamment du code général de création de famille. La nouvelle famille peut créer des leçons et bénéficie des règles de partage habituelles.
- L’administrateur retrouve le suivi dans « Enfants → Les orphelins », avec les niveaux, les séances et la réponse au sondage. L’expiration bloque l’accès et le suivi reste consultable. Supprimer l’invitation retire ses deux accès et efface la progression associée. La limite est de 100 invitations conservées.

### 5 bis. Écran « Qui es-tu ? » (QUIZy Cloudflare, depuis le 16/11/2026)
- Après chaque connexion réussie (élève ou parent), le profil est mémorisé **sur l'appareil** (localStorage `profiles`, 8 au plus,
  le plus récent en premier, sans doublon) : nom, rôle, identifiant de connexion (classe + pseudo, ou pseudo), couleur d'avatar.
  Jamais de PIN, de mot de passe, de jeton ni de donnée sensible ; rien dans l'URL.
- Au lancement, sans session ouverte et avec au moins un profil : grille de pastilles (initiale colorée + prénom + rôle) sur les
  deux pages. Toucher un profil ne demande plus que le PIN (élève) ou le mot de passe (parent) ; un profil de l'autre rôle ouvre
  l'autre page. « ➕ Autre profil / Nouvelle connexion » = formulaire complet ; « Retirer » enlève un profil de l'appareil.
- Refus : « PIN (ou mot de passe) incorrect, ou ce profil n'existe plus » (on ne dit pas lequel, sécurité) + « Retirer ce profil ».
- Renommage d'un enfant depuis l'espace parents sur le même appareil : son profil suit. Déconnexion : formulaire normal.
- Stockage bloqué (navigation privée) : pas d'écran « Qui es-tu ? », le reste marche normalement.

### 5 quater. Installer QUIZy comme une appli (QUIZy Cloudflare, depuis le 16/11/2026)
- QUIZy est une appli web installable (PWA) : manifeste (`/manifest.webmanifest`, `/manifest-parents.webmanifest` pour
  l'espace parents), icônes 180/192/512/maskable, affichage `standalone` → une fois installée, elle s'ouvre dans sa propre
  fenêtre, sans barre d'adresse. Petit service worker (`/sw.js`) : rend l'appli installable et montre une page « Pas de
  connexion internet » (`/hors-ligne`) si le réseau manque. Il ne met **jamais** en cache les données (/api, /setup).
- Invitation **après une connexion réussie seulement** (jamais sur l'écran de connexion), en bas de l'écran (au-dessus de la
  barre d'onglets sur téléphone), avec l'icône et le nom « Installer QUIZy » ; l'appli reste utilisable derrière.
  - Chrome, Edge, Android… : bouton « Installer » = fenêtre d'installation du navigateur en un clic (`beforeinstallprompt`).
  - iPhone / iPad : bouton « Comment faire ? » = tutoriel en 3 étapes (Partager — en bas sur iPhone, en haut à droite sur
    iPad — → « Sur l'écran d'accueil » → « Ajouter »).
  - Firefox ordinateur, Safari Mac, navigateurs intégrés (Instagram…) : rien n'est proposé.
- Jamais proposé si l'appli est déjà installée (ouverte en fenêtre indépendante, ou installée depuis cette page).
- « Plus tard » (ou refus dans la fenêtre du navigateur, ou « J'ai compris » du tutoriel) : pas de nouvelle proposition avant
  **7 jours** ; « Non merci » : pas avant **90 jours**. Mémorisé sur l'appareil (localStorage `quizy-installation`, aucune donnée
  personnelle). Stockage bloqué : au plus une proposition par visite. Espace parents : menu 👤 → « 📲 Installer l'appli »
  (visible seulement quand l'installation est possible), même après « Plus tard ».

---

## 6. L'espace parents
- Connexion **pseudo + mot de passe** ; lien « 👪 Créer ma famille » (code d'invitation) ; 8 erreurs sur un pseudo → blocage 5 min.
- Barre : **👨‍👧 Enfants** (accueil) · **📚 Leçons** · ↻ · menu **👤 pseudo ▾** (👪 Familles invitées pour l'administrateur,
  🔑 Changer le mot de passe, 🔒 Se déconnecter). À la déconnexion, la page est vidée.
- **Enfants** : une fiche par enfant en **accordéon** (initiale, nom, « N leçons · 🔥/📅 contrôle … », % d'avancement) ; repliée sur
  téléphone, ouverte sur ordinateur, état retenu par appareil. Dépliée : une ligne par leçon (emoji, **titre court** = partie après
  « : », badge du contrôle, %) ; toucher une leçon → titre complet, **date du contrôle**, état, niveaux, questions difficiles,
  historique, archiver/réactiver, remise à zéro. Pied : **📚 Choisir ses leçons** (cases, enregistrées tout de suite) et
  **⚙️ Compte** (activité, rappel de connexion, modifier classe/pseudo/PIN, tout remettre à zéro, supprimer). Guide « 🚀 Pour commencer ».
- **Leçons** : ✏️ Mes leçons, 🏛️ Leçons fournies, 🃏 Cartes en plus ; « ⚙️ Gérer » : cases des enfants (immédiat), Modifier,
  Supprimer / Rétablir. « ➕ Créer une leçon » → choix IA / à la main.
- **Familles invitées** (administrateur) : code d'invitation (nouveau / fermer), adresse à donner, jauge de stockage, familles
  (enfants, inscription, dernière connexion, nouveau mot de passe, supprimer).
- **Leçons, depuis le 13 décembre 2026** : trois accès rapides en tête — « Créer un QUIZy » (choix de méthode habituel),
  « Créer une enquête QUIZy » (import à partir d'un QUIZy), « Créer une discipline » (administrateur principal seulement) —
  puis une bibliothèque qui place les créations du foyer avant le catalogue. Créer une enquête ouvre « Mes enquêtes » pour
  faciliter l'attribution.
- **Disciplines** (administrateur principal) : il crée des disciplines et y classe les éléments par « Gérer » ; un crayon
  renomme une discipline en gardant son classement. Les quatre rubriques restent distinctes. Ce classement n'a **aucun effet**
  sur les matières, les attributions ni la progression ; `adminData` ne le renvoie qu'à l'administrateur principal ; il est
  inclus dans la sauvegarde.
- **Quiz en cours** (administrateur principal, ses enfants seulement) : la page élève signale le quiz ouvert au début, toutes
  les 35 secondes et après une réponse ; le signal expire après 75 secondes ; l'onglet Enfants se rafraîchit toutes les
  25 secondes. La ligne de suivi n'apparaît **que pendant qu'un quiz est ouvert** : sans quiz, la fiche repliée tient sur une
  ligne. Les comptes invités sont exclus ; aucun historique de ce signal n'est gardé ni exporté.
- Menu 👤 de l'administrateur principal, en plus : 💾 Exporter toutes les données, 🧭 Parcours UX, ✨ Fil, 📩 Envoi par SMS,
  📲 Installer l'appli ; dans Familles invitées : Bienvenue (demandes d'admission et compteurs).

---

## 7. Familles et sécurité
- Inscription d'une famille : code d'invitation exact (insensible à la casse/tirets), pseudo unique (y compris celui de l'admin),
  mot de passe ≥ 8 caractères ; 20 mauvais codes → blocage 5 min ; 15 familles max ; inscriptions refusées au-delà de 85 % du stockage.
- Un parent ne peut lire ni modifier que sa famille (élèves, leçons, paquets, progression, attributions des leçons fournies : il ne
  remplace que la part de ses enfants). Le couple **classe + pseudo** d'un élève est **unique entre toutes les familles** (connexion).
- Supprimer une leçon ne touche jamais la progression d'une leçon fournie ni d'une autre famille.
- Limites : 40 élèves pour l'admin, 12 par famille invitée, 150 au total.
- Fonctions réservées à l'administrateur principal : modifier/rétablir une leçon fournie, code d'invitation, nouveau mot de passe ou
  suppression d'une famille, sauvegarde complète (`backupData`, sans les mots de passe admin).

---

## 8. Créer une leçon avec une IA
1. **La demande** : nombre de questions (10 à 60, 20 par défaut) + classe (CE2 → Terminale), retenus par appareil ; texte généré par
   `buildPrompt(n, classe)` : contenu de la leçon uniquement, couverture complète, une idée par question, 4 réponses dont une seule
   juste avec des pièges plausibles, difficultés mêlées, `rappel` pour les réponses courtes, explication, format **JSON**
   `{ titre, matiere, emoji, description, questions:[{ question, options, bonne_reponse (texte), rappel, explication }] }`.
   Depuis le 16/11/2026 : + `syntheses:[{ question, reponse_modele, elements_attendus:[3..5] }]` (15 % arrondi au-dessus,
   plusieurs notions par question, moins voire aucune si la leçon est trop courte).
   Téléphone : **📤 Envoyer à mon IA** (menu de partage) ; partout : **📋 Copier la demande**.
2. **La réponse** : collée puis lue avec tolérance (texte autour, ```json, virgules en trop, guillemets typographiques, réponse en
   lettre ou sans accents, liste seule) ; questions sans bonne réponse reconnaissable ignorées ; 4 réponses max ; 60 questions max.
3. **Vérifier** : titre, pour qui (enfant unique coché d'office), date du contrôle facultative (plan calculé), aperçu → créer ;
   ou « ✏️ Retoucher à la main » (formulaire prérempli).

---

## 9. Fonctions serveur (contrat à garder)
Élève (classe, pseudo, PIN) : `getStudentData`, `answer`, `answerSynthese`, `endSession`, `setLessonPlan`, `setLessonMode`, `saveMemoryCue`, `reportQuizActivity`.
Parent (`{pseudo, password}`) : `adminData`, `saveStudent`, `deleteStudent`, `saveQuiz`, `saveDeck`, `deleteQuiz`, `deleteDeck`,
`setBuiltinAssign`, `setAccess`, `setLessonPlanAdmin`, `setLessonModeAdmin`, `resetProgress`, `changePassword`.
Administrateur principal : `getBuiltinForEdit`, `saveBuiltin`, `restoreBuiltin`, `setInviteCode`, `resetParentPassword`,
`deleteFamily`, `backupData`, `getQuizActivity`, `createLessonDiscipline`, `renameLessonDiscipline`, `classifyLesson`. Public (avec code) : `createFamily`.
Partage entre familles et invitations : `setShare`, `createQuizInvitation`, `removeQuizInvitation` (administrateur principal) ; `quizInvitationFeedback` (élève invité).
Enquête : `getEnquetePromptData`, `validateEnquete`, `saveEnquete`, `setEnqueteAccess`, `deleteEnquete` (parent) ; `getStudentEnquete`, `checkEnqueteVerdict` (élève).
Fil : `getDiscoverSettings`, `setDiscoverAccess` (administrateur principal) ; `getDiscoverFeed`, `discoverStatus` (élève autorisé).
Préparer un contrôle : `sendPreparation`, `extendMock` (parent auteur) ; `startMock`, `submitMock` (élève).
Bienvenue et admission : `landingVisit`, `requestAdmission` (public) ; `decideAdmission` (administrateur principal).
Envoi par SMS : `createQuizShare`, `listQuizShares`, `revokeQuizShare` (parent autorisé) ; `getShareSettings`, `setShareAccess` (administrateur principal) ; `openQuizShare`, `checkQuizShareAnswer` (sans compte, avec jeton).
Toute fonction sans `_` final est appelable par le réseau : chacune commence par son contrôle d'accès ([ARCHITECTURE.md](ARCHITECTURE.md) §4 et §6).
Les fonctions finissant par `_` sont internes. Écritures sous **verrou** (une à la fois).

---

## 10. Invariants à ne jamais casser
1. `qhash` (FNV-1a) identique serveur / page ; `id` des questions stables.
2. Format des enregistrements `srs_…` et des clés (sinon la progression est perdue).
3. Hachage `SHA-256(sel + ':' + secret)` en hexadécimal (PIN des élèves, mots de passe des parents) : une migration doit les reprendre tels quels.
4. Idempotence par `opId`, première réponse de la séance seule comptée, révision en avance sans effet sur le plan.
5. Jours calés sur Europe/Paris.
6. Séparation stricte élèves / familles.
7. Compiler et lancer les suites Cloudflare avant toute mise en ligne ([TESTING.md](TESTING.md)). Le dernier bilan vérifié figure dans [HANDOVER.md](HANDOVER.md).
8. Le niveau d'une question ne dépend que des réponses de l'enfant : jamais d'une déclaration, d'une correction immédiate ni d'un jeu annexe (flashcards, enquête, Fil, quiz reçu par SMS n'écrivent **rien** dans la révision espacée).
9. Une correction n'est jamais envoyée au navigateur de quelqu'un qui n'a pas encore répondu quand la règle l'interdit (banque réservée d'un contrôle blanc, quiz reçu par SMS).
10. Pas de migration ni de changement de schéma : les nouveautés ajoutent des champs ou des clés, les anciennes données restent lisibles telles quelles.

## QUIZy Enquête
Une enquête est un contenu secondaire, attaché à un quiz source mais indépendant de son attribution et de sa progression. Le parent part d’un quiz visible, copie le prompt prérempli (énoncés, corrections et explications), puis importe un dossier JSON qu’il peut relire et jouer en aperçu. Aucun envoi automatique à un service d’IA. Le format version 1 accepte jusqu’à quatre scènes ; chacune doit citer des numéros de questions existants et contenir trois témoins, trois indices, un témoignage à réfuter et une preuve unique. Le parent vérifie le fond avant d’attribuer.

Le dossier n’apparaît que pour les enfants cochés de la famille créatrice, tant que la source est accessible à celle-ci. Une mauvaise combinaison témoin/preuve donne un indice de jeu et permet de réessayer ; la bonne combinaison affiche l’explication, puis le jeu continue. Pas de chronomètre ni d’impact sur la révision espacée. Retirer un destinataire ou supprimer le dossier ne change ni les réponses ni la progression du quiz. La suppression d’un élève retire son attribution ; supprimer la famille supprime également ses enquêtes.

Stockage séparé `enquete_<id>`, avec la découpe et la sauvegarde habituelles, sans migration. Une enquête créée reste
**cachée jusqu'à son attribution** à un ou plusieurs enfants de la même famille ; elle apparaît alors par une tuile dédiée
dans « Mes leçons », même si l'enfant n'a aucun quiz classique. `getStudentEnquete` et `checkEnqueteVerdict` revérifient
famille, attribution et visibilité de la source. Une session sur invitation ne reçoit jamais d'enquête. Le prompt ne contient
ni nom d'élève, ni identifiant, ni image, ni lien.

**Présentation animée.** Le même lecteur sert à l'élève et à l'aperçu des parents. Les trois témoins sont joués par des
acteurs vectoriels récurrents, **Alma, Basile et Nour** ; le prompt demande de reprendre ces trois noms dans cet ordre fixe,
l'ordre affiché reste mélangé, et les dossiers anciens gardent leurs noms. La mission, les répliques, les indices et le
verdict sont lus par la synthèse vocale de l'appareil si elle existe, avec sous-titres, geste de relance et son désactivable.
Les animations liées à la parole respectent la préférence de mouvement réduit.

## Fil (module interne « Découvrir »)
Nom visible : **« Fil »** (onglet élève « ✨ Fil », réglage « Activer le fil »). Les identifiants internes gardent `decouvrir` / `discover`.
Fil vertical plein écran, une carte à la fois : fiches originales QUIZy (moteur, hors-jeu, rap), une animation vidéo originale
locale (coup franc), deux mini-jeux « Anticipe la courbe » et une carte « Tes leçons » qui ouvre les vraies leçons de l’enfant.
Aucun lecteur, lien ni appel tiers ; ni réponse, ni score, ni historique enregistrés (le mini-quiz se corrige dans la page).

- **Réglage** : propriété `discover_access` = `{ on, eleves: [ids], maj }`. Absente = coupé (état au déploiement).
  `setDiscoverAccess(cred, on, eleves)` / `getDiscoverSettings(cred)` : `ownerOnly_`, et seulement des enfants de la famille
  de l’administrateur principal (`fam` vide). Un parent invité ne voit ni ne règle rien. Inclus dans la sauvegarde.
- **Règle d’accès** (`discoverAllowed_`) : élève authentifié, pas une invitation, famille de l’administrateur principal,
  `on` vrai **et** enfant coché. Supprimer un enfant le retire de la liste.
- **Contrôles serveur** : `getStudentData` ne renvoie `decouvrir: true` que dans ce cas ; `getDiscoverFeed` renvoie le
  catalogue (dans `Code.gs`) et un jeton aléatoire (cache, 2 h) ; `discoverStatus` dit si l’accès tient toujours.
  Vidéo et affiche : `GET /decouvrir/<fichier>?j=<jeton>` (`src/core.js`), jeton **et** réglage revérifiés à chaque requête,
  réponses partielles (Range) pour Safari, `no-store`. Les fichiers sont dans `cloudflare/decouvrir/`, jamais dans `public/`.
- **Coupure** : la page revérifie toutes les 20 s, au retour sur l’appli et à toute erreur vidéo ; si le fil est coupé, la vidéo
  s’arrête, le fil est démonté, l’onglet disparaît et l’enfant revient à « Mes leçons ». Un lien `#decouvrir` non autorisé
  mène aussi à « Mes leçons ». Aucune autorisation n’est lue dans le stockage du navigateur.
- Tests : suite 48 (`tests/48-fil.js`).

## Envoi par SMS (quiz sans compte)
Un parent envoie une leçon par un lien `/q#<jeton>` ; le destinataire répond sans compte. Serveur : `source/partage.js`.

- **Qui** : fonction coupée par défaut, activée par l’administrateur principal. Pilote : sa famille seulement (`SHARE_PILOT`), vérifié à chaque création, liste, ouverture et réponse, quel que soit le contenu de `share_access`.
- **Restauration** : un import coupe l’envoi et supprime tous les liens ; il faut le réactiver à la main. Réactiver une fonction coupée supprime aussi tout lien resté en base.
- **Quoi** : les leçons du foyer et les leçons fournies que la famille voit ; jamais celle d’une autre famille, même partagée. Questions à choix sans aucune image, 5 au minimum. Les préparations de contrôle, `poker-all-in` et `poker-outs` sont exclus. Une image reste lisible par son adresse après la coupure du lien : aucune n’est donc envoyée.
- **Lien** : 7 jours, 10 actifs par famille, 100 au total. Créé à l’ouverture de la feuille, coupé par « Annuler ». Il ne peut pas être réaffiché. Le message ne contient pas le titre.
- **Partie** : 10 questions au plus, tirées au sort. Le serveur envoie les énoncés et les choix triés, puis corrige une réponse à la fois. La première réponse compte. Position et score restent dans l’onglet (`sessionStorage`).
- **Refus** : fonction coupée, famille retirée ou recréée, leçon supprimée, recréée ou retirée, lien expiré ou coupé : revérifié à chaque ouverture et à chaque réponse, avec le même message partout. Leçon modifiée en cours de partie : le quiz recommence.
- **Fréquence** : par minute, 5 créations par famille, 60 ouvertures et 120 réponses par lien (compteurs éphémères du cache). Un mauvais jeton ne compte pour aucun lien.
- **Limite connue** : les questions affichées et les corrections déjà reçues restent sur le téléphone du destinataire après la coupure.
- **Mots** : QUIZy n'envoie aucun SMS, il ouvre Messages avec un texte prérempli. L'écran dit « Le lien est prêt », jamais « SMS envoyé ».
- **Règles de code** : `openQuizShare` construit sa réponse par liste blanche (ne jamais y copier une question entière) ; la correction vient de `checkQuizShareAnswer`, une réponse à la fois ; le jeton n'est ni enregistré ni journalisé ; aucune réponse, aucun score, aucune progression côté serveur. Ne pas lever `SHARE_PILOT` sans accord explicite du propriétaire.
- Tests : suite 49 (`tests/49-partage-sms.js`).

## Préparations quizy-1 et admissions

Parents → Leçons → Préparer un contrôle crée une leçon distincte après validation du parent. Les anciennes leçons restent en v3. Les leçons quizy-1 ajoutent les notions et un blanc réservé. La banque ne passe pas dans getStudentData. startMock rend les seules questions sélectionnées et submitMock le bilan. Les preuves par notion dans srs sont distinctes des niveaux par question. Une reconnaissance seule, une correction ou une réponse ouverte autoévaluée ne peuvent démontrer la maîtrise. Voir [contrat, délais et tests](../cloudflare/recette/README.md).

La route /bienvenue conserve la variante tirée sur le navigateur. Les campagnes forcées sont exclues du comptage. Les six compteurs agrégés sont exportés dans landing_abc. Les demandes parentales et leurs codes individuels restent dans le cache, hors export. Le propriétaire décide et transmet manuellement le code. createFamily conserve les codes généraux et les liens d'invités. Voir [règles et limites](../cloudflare/landing/README.md).
