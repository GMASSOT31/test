# QUIZy — infrastructure, environnements et publication

Où tourne QUIZy, où sont ses données, quels accès existent et comment une version arrive en ligne. Aucune valeur de secret
n'est écrite ici : les secrets ne sont cités que par leur nom. État décrit : 31 décembre 2026.

## 1. Où est quoi

| Élément | Valeur |
|---|---|
| Dépôt GitHub | https://github.com/GMASSOT31/test — **public** (vérifié le 31 décembre 2026 par l'API GitHub) |
| Dossier de l'application | `cloudflare/` |
| Branche principale | `main` (branche par défaut) |
| Branche de production | `publication-quizy` : tout push déclenche le workflow « Publier QUIZy » |
| Site public | https://quizy.gabriel-massot31.workers.dev — élève `/`, parents `/parents`, installation `/installer`, accueil `/bienvenue`, quiz reçu par SMS `/q` |
| Hébergeur | Cloudflare Workers, **offre gratuite** |
| Worker | **`quizy`** (`cloudflare/wrangler.toml`), sous-domaine `gabriel-massot31.workers.dev`, pas de domaine personnalisé |
| Compte Cloudflare | Identifiant de compte non recopié ici : il figure dans `.github/workflows/publication-quizy.yml` et s'obtient par `npx wrangler whoami` |
| Base de données | **Cloudflare Durable Objects, stockage SQLite**. Pas de Supabase, de D1 ni de KV. Liaison `STORE`, espace de noms `quizy_Store`, classe `Store`, **instance unique** `idFromName('quizy-eu')`, `locationHint: 'weur'` (Europe de l'Ouest) |
| Connexion à la base | `cloudflare/src/worker.js` (choix de l'instance) → `cloudflare/src/core.js` (`ctx.storage.sql`) |
| Journaux | `[observability] enabled = true` : journaux du Worker dans le tableau de bord Cloudflare |
| Version servie | En-tête `X-Quizy-Version` des fichiers statiques (liaison `QUIZY_VERSION`) |

**Le dépôt est public alors que la continuité est pensée pour un dépôt privé.** Tout ce qui y est écrit, cette documentation
comprise, est lisible par tous. Le rendre privé est une décision du propriétaire ; elle pourrait interrompre GitHub Pages
(voir ci-dessous) selon l'offre GitHub du compte — **non vérifié**.

Éléments du même compte **sans rapport avec QUIZy**, à ne pas toucher : Worker `appely`, projets Pages `suivy`, `tuby`,
`corvee` ; les projets Supabase du compte (aucune référence dans le code de QUIZy). Liste relevée en novembre 2026,
**non revérifiée depuis**.

**Ancienne version Google Apps Script** : figée, toujours en ligne, jamais désactivée ni redirigée (décision du 16 novembre
2026). Ses données sont **distinctes** de celles de Cloudflare (importées une fois à l'installation). Aucun accès Apps Script
depuis les sessions de développement : dernier état connu = déploiement @40, **non vérifié depuis**.

**GitHub Pages** est actif sur le dépôt (`main`, racine) : il publie notamment `cartes/` sur https://gmassot31.github.io/test/ .
Il n'héberge **pas** QUIZy. Conséquence : tout fichier de `main`, documentation comprise, est aussi servi par cette adresse.

## 2. Environnements

| Environnement | Comment | Base utilisée | Écrit en production ? |
|---|---|---|---|
| Tests automatiques | `node tests/run-all.cjs` | SQLite **en mémoire** (`node:sqlite`, serveur HTTP local 127.0.0.1) | Non |
| Local | `cd cloudflare && npx wrangler dev` | Durable Object **local** (`cloudflare/.wrangler/state`, non versionné) ; base vide → `/installer` | Non |
| Prévisualisation | **Aucune** : `preview_urls = false`, pas d'environnement Wrangler séparé | — | — |
| Production | workflow « Publier QUIZy » (ou `npx wrangler deploy`, à ne pas utiliser sans accord) | Durable Object, instance `quizy-eu` | **Oui** |

⚠️ Il n'existe pas d'environnement intermédiaire : **tout déploiement met en ligne immédiatement, sur les vraies données.**
`wrangler dev --remote` et `wrangler versions upload` : comportement vis-à-vis des données réelles **non vérifié**, ne pas les
utiliser sans accord. La « recette » se fait donc en local, sur des données fictives ([TESTING.md](TESTING.md)).

## 3. Ce qui est dans Git et ce qui ne l'est pas

- **Dans Git** : tout le code, les tests, la documentation, le workflow de publication.
- **Généré, non versionné** (`cloudflare/.gitignore`) : `public/`, `src/app.gen.js`, `src/files.gen.js`, `src/decouvrir.gen.js`,
  `node_modules/`, `.wrangler/`, `.dev.vars`.
- **Uniquement chez Cloudflare** : secrets du Worker, contenu de la base, historique des déploiements, journaux, sous-domaine.
- **Uniquement chez GitHub** : environnement `quizy-production` et son secret, réglage GitHub Pages.
- **Uniquement chez Google** : ancienne application Apps Script et ses propriétés.

Les données réelles ne sont donc **dans aucun dépôt**. Leur seule copie hors de Cloudflare est l'export fait par
l'administrateur principal (§7).

## 4. Accès dont un agent peut avoir besoin

| Mission | Accès | Vérification sans risque |
|---|---|---|
| Code, tests, PR | GitHub, lecture et écriture sur `GMASSOT31/test` | `git ls-remote origin` ; `git fetch origin main` |
| Publication | Aucun accès Cloudflare n'est nécessaire : pousser `publication-quizy` suffit | Lire le résultat du workflow dans GitHub Actions |
| Journaux, secrets (noms), versions | Jeton Cloudflare du compte, s'il est fourni à la session | `npx wrangler whoami` ; `npx wrangler deployments list` ; `npx wrangler secret list` |
| Voir le site | Réseau vers `quizy.gabriel-massot31.workers.dev` | `curl -sI https://quizy.gabriel-massot31.workers.dev/` (200) |
| Données réelles | Aucune lecture directe prévue : passer par l'export de l'administrateur, avec le propriétaire | — |
| Ancienne application Apps Script | Aucun (figée) | — |

Les capacités varient d'une session à l'autre (réseau filtré, API GitHub partielle, pas de jeton Cloudflare) : **les vérifier
avant de solliciter le propriétaire**. Dans les sessions du 28 au 31 décembre 2026, le site public n'était pas joignable
(réseau filtré) et aucune variable Cloudflare n'était définie : la publication est passée par le workflow seul.

Propre à l'espace Codex utilisé en novembre et décembre 2026 (**non vérifié depuis une autre session**) : Wrangler y réutilise
une session OAuth par `XDG_CONFIG_HOME=/workspace/.quizy-cache/wrangler-config`, et le script de l'environnement place aussi
le cache de Playwright sous `/workspace/.quizy-cache/`. Si cette session a expiré ou si l'espace a été remplacé,
`wrangler login --device --scopes account:read user:read workers_scripts:write` permet au propriétaire de valider l'accès
dans son navigateur. Ce dossier de configuration reste hors du dépôt.

## 5. Variables et secrets (noms seulement)

| Nom | Où | Rôle |
|---|---|---|
| `INSTALL_CODE` | secret du Worker ; `.dev.vars` en local | code demandé par `/installer` |
| `ADMIN_PASSWORD` | secret du Worker, **absent en temps normal** | secours si le mot de passe de l'administrateur est oublié : le poser, se connecter, changer le mot de passe dans l'appli, le retirer |
| `QUIZY_WORKER_DEPLOY_TOKEN` | secret de l'environnement GitHub `quizy-production` | jeton de compte Cloudflare de type « Individual Workers Editor », restreint au seul Worker `quizy`, injecté uniquement à l'étape de déploiement |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | variables du shell qui utilise Wrangler | `wrangler whoami`, `deployments list`, `secret list` |
| `MEDIA_QUOTA_BYTES` | variable du Worker, **non définie** en production (défaut 400 Mo) ; tests | espace réservé aux images |
| `QUIZY_TARGET` | tests | `cloudflare` ou `apps-script` ([TESTING.md](TESTING.md)) |
| `WRANGLER_SEND_METRICS=false` | facultatif | pas de télémétrie Wrangler |

Présence des secrets en production : vérifiée en novembre 2026 (`INSTALL_CODE` présent, `ADMIN_PASSWORD` absent),
**non revérifiée depuis**. Ne jamais demander, afficher ni recopier une valeur ; ne pas créer de jeton global ; ne pas
réutiliser les identifiants d'un autre Worker.

## 6. Publication

**Seule voie autorisée** : avancer `publication-quizy` en fast-forward vers un `main` fusionné, testé et validé.

```bash
git fetch origin main publication-quizy
git log --oneline origin/publication-quizy..origin/main      # ce qui va être publié
git push origin origin/main:publication-quizy                # fast-forward seulement, jamais --force
```

Le workflow `.github/workflows/publication-quizy.yml` (« Publier QUIZy ») :

1. ne s'exécute que pour ce dépôt et cette branche, dans l'environnement `quizy-production` (qui n'autorise que
   `publication-quizy`, aucun tag), un déploiement à la fois ;
2. installe les dépendances et construit ;
3. déploie avec `wrangler deploy --name quizy` — le jeton ne permet de modifier que ce Worker ;
4. vérifie que `/`, `/parents`, `enquete.js` et `decouvrir.js` servis en ligne sont **identiques octet par octet** à la construction ;
5. vérifie que le Fil reste fermé aux anonymes (vidéo sans jeton 403, vidéo hors route protégée 404, catalogue refusé).

À retenir :

- Un push ou une fusion sur `main` **ne publie pas**. Il n'y a pas de liaison « Workers Builds » ni d'intégration continue sur les PR.
- Après le workflow, vérifier que `/` et `/parents` répondent 200 et que les fichiers touchés sont à jour, **sans se connecter
  avec un vrai compte**. Noter la version dans [HANDOVER.md](HANDOVER.md).
- `publication-quizy` n'accepte que des commits déjà sur `main`. Ne jamais y pousser une branche de travail.
- Le déploiement manuel (`npx wrangler deploy`) était la procédure avant le 13 décembre 2026 ; il reste possible techniquement
  mais n'est plus la voie normale et demande un accord explicite.

## 7. Sauvegarde, restauration, retour arrière

- **Sauvegarde** : Espace parents → menu 👤 → « 💾 Exporter toutes les données » (administrateur principal). Fichier JSON :
  toutes les propriétés sauf les mots de passe de l'administrateur, le réglage et les liens de l'envoi par SMS ; plus les
  images. Le fichier contient des données personnelles : il se garde **hors du dépôt**. Fréquence des sauvegardes réelles :
  **inconnue**, à la main du propriétaire. Aucune sauvegarde automatique n'est en place.
- **Restauration** : `/installer` → « 🔍 Vérifier » (lecture seule : compare un fichier aux données en ligne) ou
  « 📥 Importer ». ⚠️ L'import **remplace toutes les données** (et les images si le fichier en contient) : jamais en
  production sans accord explicite, jamais pour annuler une version. Après un import, l'envoi par SMS est coupé et sans lien.
- **Retour à une version précédente du code** : les données ne reviennent jamais en arrière ; seul le code change.
  - Voie normale : préparer un correctif depuis `main` (pour un repli, en reprenant les sources applicatives de la version
    visée), le tester, le fusionner, avancer `publication-quizy`. Conserver les données : ni réimport ni migration inverse.
  - Le retour direct à une ancienne version du Worker (tableau de bord Cloudflare ou `wrangler rollback`) demande un accord
    explicite ; la documentation ne garde la trace d'aucun retour de ce type, et il est risqué dès que la base contient
    des données d'une fonction plus récente.
  - **Ne pas réactiver le Worker du 18 décembre 2026** (version `b98cc98d…`) sur une base contenant des préparations de
    contrôle : il pourrait renvoyer les questions réservées dans `getStudentData`. La branche `codex/repli-quizy-protege`
    (commit `fae3eca`) reprend cette version en masquant les préparations aux élèves et aux invités et en bloquant leur
    réécriture par l'éditeur classique. Pour la contrôler : la compiler dans un deuxième répertoire, puis lancer depuis la
    version courante `node cloudflare/recette/repli.cjs /chemin/absolu/du/repli/cloudflare`. Pendant un tel repli, les
    nouvelles admissions sont indisponibles et les codes continuent d'expirer.
  - Avant de revenir à une version **antérieure à l'envoi par SMS**, désactiver l'envoi : une version ancienne n'écarte ni
    `share_access` ni `partage_*` de la sauvegarde.
- Versions publiées successives et version en ligne : [HANDOVER.md](HANDOVER.md).

## 8. Limites et quotas

- Offre gratuite de Cloudflare Workers (au moment de la migration : 100 000 requêtes par jour ; au-delà, offre payante à
  5 $ par mois). Consommation réelle et limites du stockage SQLite gratuit : **non mesurées**.
- Jauge des propriétés : 500 Ko (héritage d'Apps Script, [ARCHITECTURE.md](ARCHITECTURE.md) §5). Images : 400 Mo, avec
  nettoyage automatique ([BUSINESS_RULES.md](BUSINESS_RULES.md) §2).
- Aucun envoi de courriel ni de SMS par l'application, aucun service tiers, aucun traceur.
