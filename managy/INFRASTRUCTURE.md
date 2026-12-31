# MANAGy — infrastructure et mise en ligne

Vérifié en lecture seule le 31 décembre 2026. Aucune valeur de secret ne figure ici, et ne doit jamais y figurer.

## Où est quoi

| Élément | Valeur |
|---|---|
| Dépôt | `GMASSOT31/test` sur GitHub, dossier `managy/`. **Ce dépôt est public** (voir « Points à traiter ») |
| Branche du code | `claude/managy-specs-id5ba3`. **MANAGy n'est pas sur `main`** (voir « Points à traiter ») |
| Site | https://managy.gabriel-massot31.workers.dev |
| Hébergeur | Cloudflare Workers, offre gratuite |
| Worker | `managy`, compte Cloudflare `f4ec7fb04d7a99f9e990a5396cf4319d`, sous-domaine `gabriel-massot31.workers.dev` |
| Base | Cloudflare D1 `managy`, région WEUR, identifiant non secret `3288c5b6-5929-4474-b16d-16ae2008209a` |
| Configuration | `managy/wrangler.toml` |
| Journaux | Observabilité Cloudflare activée (`[observability]`) |
| Domaine personnalisé | Aucun |
| Prévisualisations | Désactivées (`preview_urls = false`) |

### Version en ligne

| | |
|---|---|
| Version du Worker | `df2488b5-d448-4296-8739-03ba4fd35f19`, à 100 % |
| Publiée | 8 décembre 2026, depuis le commit `4cdc0d3` |
| Migrations appliquées | `0001_init`, `0002_parrainage`, `0003_appreciation` (aucune en attente) |
| Réponses constatées | `/` et `/decouvrir` : 200 ; `/api/setup/status` : installé |

### Autres ressources du même compte Cloudflare

Elles ne concernent pas MANAGy et ne doivent pas être touchées : Worker `quizy` (QUIZy, même dépôt), Worker `appely`, projets `suivy`, `tuby`, `corvee`, bases D1 `burny-next`, `burny-next-preview`, `appely-db`, `tuby`.
MANAGy n'utilise aucun projet Supabase.

## Secrets et variables (noms seulement)

| Nom | Où | Rôle |
|---|---|---|
| `SETUP_CODE` | Secret du Worker | Demandé une seule fois sur `/installer` pour créer le super-administrateur. Sans effet depuis que l'installation est faite |
| `MEMBER_CODE` | Secret du Worker | Code adhérent initial. Utilisé seulement si l'administrateur exige le code à l'inscription, et tant qu'il n'en a pas défini un autre dans l'administration |
| `CLOUDFLARE_ACCOUNT_ID` | Variable du terminal qui déploie | Identifiant du compte (non secret, ci-dessus) |
| `WRANGLER_SEND_METRICS=false` | Facultatif | Pas de télémétrie Wrangler |

Il n'y a **aucune variable d'environnement applicative** : toute la configuration modifiable est dans la table `settings`, par l'administration.

En local, `SETUP_CODE` se met dans `managy/.dev.vars` (non versionné) ou se passe avec `--var`.

## Environnements

| Environnement | Comment | Base | Écrit en production ? |
|---|---|---|---|
| Tests unitaires | `npm test` | Aucune | Non |
| Tests de bout en bout | `npm run e2e` | D1 **locale neuve**, recréée à chaque lancement (`tests/e2e/.state`) | Non |
| Local | `npm run migrate:local && npm run dev` | D1 locale (`.wrangler/`) | Non |
| Recette en ligne | **N'existe pas** | — | — |
| Production | `npm run deploy` | D1 `managy` | **Oui, immédiatement** |

⚠️ `npm run deploy` construit, applique les migrations sur la vraie base, puis publie. Il n'y a ni étape intermédiaire ni confirmation.

## Mettre en ligne (procédure actuelle)

À faire seulement après accord explicite du propriétaire.

```bash
cd managy
npm ci
npx tsc --noEmit && npm test && npm run e2e     # tout doit passer
export CLOUDFLARE_ACCOUNT_ID=f4ec7fb04d7a99f9e990a5396cf4319d
npx wrangler whoami                              # vérifier l'accès, en lecture
npx wrangler d1 migrations list managy --remote  # voir ce qui serait appliqué
npm run deploy
```

Puis vérifier, sans compte réel :

```bash
B=https://managy.gabriel-massot31.workers.dev
curl -s -o /dev/null -w "%{http_code}\n" $B/ $B/decouvrir     # 200
curl -s $B/api/setup/status                                   # {"installed":true}
curl -s -o /dev/null -w "%{http_code}\n" $B/api/admin/overview # 401
npx wrangler deployments list --name managy                    # nouvelle version à 100 %
```

Pour s'assurer que le bon code est servi, chercher un texte nouveau dans le fichier JavaScript publié (la page d'accueil nomme `/assets/index-….js`, qui nomme les autres).
Enfin, noter la version et le commit dans [HANDOVER.md](HANDOVER.md).

### Revenir en arrière

- Code : `npx wrangler rollback --name managy` propose les versions précédentes. Versions connues : `3e6840b9` (pictogrammes, avant l'appréciation par poste).
- Base : les migrations ne se défont pas automatiquement. Les trois migrations actuelles sont **additives** (tables et colonnes en plus) : une version plus ancienne du code fonctionne avec la base actuelle.
- Règle pour la suite : n'écrire que des migrations additives. Une migration qui retire ou transforme des données demande l'accord du propriétaire et une sauvegarde.
- Le retour arrière n'a **jamais été essayé** sur MANAGy.

## Accès nécessaire pour déployer

- Les mises en ligne faites jusqu'ici ont utilisé une **connexion Wrangler validée par le propriétaire** dans son navigateur (`npx wrangler login --device`), depuis une session de travail temporaire. Cette connexion n'est pas transmissible : un nouvel agent doit refaire la sienne, ou utiliser un jeton.
- Cette connexion a reçu des droits **plus larges** que ceux demandés (tout le compte). Le propriétaire peut la révoquer dans Cloudflare.
- Un premier essai avec un jeton API collé dans un formulaire sécurisé avait échoué (valeur mal formée).
- Droits réellement nécessaires : Workers Scripts (modification) et D1 (modification), sur ce seul compte.

## Circuit cible (à mettre en place)

MANAGy n'a pas encore le circuit développement → recette → production complet. QUIZy, dans le même dépôt, en a un qui fonctionne (`.github/workflows/publication-quizy.yml` sur `main`). Proposition, à faire valider par le propriétaire :

| Étape | Proposition |
|---|---|
| Développement | Inchangé : branche par tâche, tests locaux |
| Recette | Un second Worker `managy-recette` avec sa propre base D1, publié depuis la branche à valider ; le propriétaire essaie sur son téléphone avec des données fictives |
| Production | Une branche `publication-managy` ; un workflow GitHub Actions qui construit, applique les migrations, publie le seul Worker `managy` et vérifie la version servie |
| Jeton | Un jeton Cloudflare restreint au Worker `managy` et à la base `managy`, stocké comme secret d'un environnement GitHub protégé |

Tant que ce n'est pas fait, la règle est : accord explicite du propriétaire avant chaque `npm run deploy`.

## Sauvegardes et données

- Sauvegarde : la restauration dans le temps de D1 (Time Travel). **Jamais essayée** sur cette base.
- Export : chaque coach peut exporter son équipe en JSON (réglages). Il n'existe pas d'export global.
- Suppression : un coach supprime son équipe ; l'administrateur supprime un compte ou une équipe.
- Lecture de la base par un agent : possible avec `wrangler d1 execute managy --remote`, mais à réserver à des comptages anonymes, et seulement en lecture. Toute écriture directe en base demande l'accord du propriétaire.

## Coûts

- Tout tient dans l'offre gratuite de Cloudflare. Les limites (requêtes par jour, lectures et écritures D1) **n'ont pas été mesurées** face à un usage réel.
- Aucun abonnement, aucun service payant.
- Les huit visuels de la page de présentation ont été générés une fois avec Workers AI, par un Worker temporaire `managy-photos` supprimé depuis. Rien ne tourne de ce côté.

## Points à traiter

| Point | Pourquoi c'est important |
|---|---|
| **Le dépôt est public** | Le plan de continuité parle d'un dépôt privé. Le code, la documentation et les identifiants non secrets de l'infrastructure sont lisibles par tous. Aucun secret n'y figure (vérifié le 31 décembre 2026) |
| **MANAGy n'est pas sur `main`** | Le code en production vit sur la branche `claude/managy-specs-id5ba3`, sans PR. Un agent qui part de `main` ne voit pas MANAGy. `main` a avancé de 22 commits depuis ; `CLAUDE.md` sera en conflit à la fusion |
| Pas de recette en ligne ni de publication automatisée | Voir « Circuit cible » |
| Accès de déploiement large et temporaire | Voir « Accès nécessaire pour déployer » |
| Sauvegarde et retour arrière jamais essayés | À répéter une fois, hors urgence |
