# QUIZy — passation : état actuel, travaux en cours, prochaines étapes

À lire en début de session, après [AGENTS.md](../AGENTS.md). Ce fichier s'appelait `docs/REPRISE.md` jusqu'au 31 décembre 2026.
Il dit **où en est le projet** ; le reste est ailleurs : [ARCHITECTURE.md](ARCHITECTURE.md), [BUSINESS_RULES.md](BUSINESS_RULES.md),
[INFRASTRUCTURE.md](INFRASTRUCTURE.md), [TESTING.md](TESTING.md), [DECISIONS.md](DECISIONS.md).
Les états datés plus bas sont un **journal** : ils décrivent le passé et ne se corrigent pas ; seule la première section fait foi.

## État vérifié le 31 décembre 2026

| Élément | État |
|---|---|
| Dernier `main` applicatif | `5467c37`, fusion de la [PR nº 83](https://github.com/GMASSOT31/test/pull/83) le 28 décembre : envoi d’un quiz par SMS, sans compte (pilote, coupé par défaut) |
| Branche de production | `publication-quizy` = `5467c37` (identique à `main` applicatif) |
| Production | Worker `quizy`, version `8cef0795-f666-48c0-8b40-639e5e15a4c5`, publiée le 28 décembre par le workflow « Publier QUIZy » ([exécution](https://github.com/GMASSOT31/test/actions/runs/52205609940)), toutes étapes vertes |
| Vérification en ligne | Faite par le workflow seulement : `/`, `/parents`, `enquete.js`, `decouvrir.js` identiques à la construction, Fil fermé aux anonymes. **Le site n’a pas pu être ouvert depuis la session** (réseau filtré) : `/q` en ligne non contrôlé |
| Tests sur `5467c37` | 46 suites, 1 401 contrôles ; 45 suites vertes ; `33-partage-familles` garde ses 7 échecs anciens ([TESTING.md](TESTING.md) §5). Suite 49 : 152 contrôles, 0 échec. Recettes « Préparer un contrôle » et Bienvenue : réussies |
| PR ouvertes | Aucune côté application. La [PR nº 85](https://github.com/GMASSOT31/test/pull/85) (documentation de continuité, branche `docs/continuite-2027`) attend la relecture du propriétaire ; elle ne change aucun fichier applicatif. La PR nº 84 concerne un autre projet (MANAGy) et vise sa propre branche, pas `main` : hors périmètre |
| Fonctions coupées par défaut | Fil (`discover_access`) et envoi par SMS (`share_access`) : **état réel en production inconnu** (aucune lecture des données réelles). L’envoi par SMS reste de toute façon limité à la famille du propriétaire par `SHARE_PILOT` |

### Travaux en cours

- **Pilote de l’envoi par SMS** : code en ligne, à activer par le propriétaire (Espace parents → menu 👤 → 📩 Envoi par SMS).
  Restent à faire par le propriétaire : essais T1 à T6 du cahier sur de vrais iPhone et Android, lecteurs d’écran, puis
  décision d’ouvrir ou non à d’autres familles. Ne pas lever `SHARE_PILOT` sans son accord explicite.
- **Essai du Fil** en famille : retour du propriétaire attendu depuis le 18 décembre.
- **Documentation de continuité** : PR nº 85 à relire et à fusionner par le propriétaire.

### Anomalies et points de vigilance connus

1. **Suite 33** : 7 échecs sur `main` depuis la réorganisation de l’onglet Leçons (PR nº 77). À trancher : adapter la suite ou
   corriger l’écran ([TESTING.md](TESTING.md) §5).
2. **Dépôt public** : le dépôt est public et GitHub Pages sert la racine de `main` ([INFRASTRUCTURE.md](INFRASTRUCTURE.md) §1).
3. **Pas d’intégration continue sur les PR** : les tests ne tournent que là où un agent ou une personne les lance.
4. **Suites en parallèle** : conflits de port possibles ; les lancer l’une après l’autre.
5. **Aucune sauvegarde automatique** des données réelles : l’export est manuel, à la main du propriétaire.
6. **Retour à une version antérieure** : jamais par import ; précautions pour les préparations de contrôle et l’envoi par SMS
   dans [INFRASTRUCTURE.md](INFRASTRUCTURE.md) §7.
7. Le fichier `cloudflare/wrangler.toml` et l’en-tête généré de `src/app.gen.js` mentionnent encore `apps-script` dans des
   commentaires : c’est un reste historique, la construction lit bien `cloudflare/source/`.
8. Le dépôt contient environ 90 branches, la plupart déjà fusionnées. Deux portent d’autres projets que QUIZy
   (`claude/managy-specs-id5ba3`, `claude/demo-factory-setup-94k225`) : **hors périmètre**, ne pas les fusionner dans `main`,
   ne pas les supprimer sans accord.

### Prochaines étapes proposées (aucune n’est engagée)

1. Trancher la suite 33, pour retrouver une suite complète entièrement verte.
2. Essais sur téléphones réels de l’envoi par SMS, puis bilan du pilote.
3. Décider si le dépôt doit devenir privé.
4. Définir un rythme de sauvegarde des données réelles.

### Ce qui n’est pas vérifié ou pas connu

- Comportement en ligne de `/q`, de `/bienvenue` et de l’en-tête `X-Quizy-Version` (site injoignable depuis la session).
- iPhone et Android physiques, VoiceOver, TalkBack, WebKit.
- Consommation des quotas Cloudflare ; présence actuelle des secrets du Worker (dernière vérification en novembre 2026).
- État de l’ancienne application Apps Script (dernier état connu : déploiement @40).
- Nombre de familles, d’élèves et de leçons réels : jamais lu, volontairement.
- Qui se trouve derrière les rôles « Tim », « Fify » et « Dennis » ([AGENTS.md](../AGENTS.md) §4).

## Journal — 28 décembre 2026 : envoi d’un quiz par SMS (pilote)

| Élément | État |
|---|---|
| Branche | `claude/jolly-fermat-7vul9r`, depuis main dbdec03 ; fusionnée par la PR nº 83 (`5467c37`) puis publiée le même jour par le compte du propriétaire |
| Demande | Partage par SMS sans compte, selon la maquette et le cahier des charges validés par le propriétaire le 28 décembre. Pilote : sa famille seule |
| État à la livraison | Coupé (`share_access` absent), aucune migration. Verrou `SHARE_PILOT` appliqué à chaque appel ; réglage et liens exclus de la sauvegarde et de l’import (correction demandée par la recette indépendante du 28 décembre) |
| Tests | 49-partage-sms : 152 contrôles, 0 échec, dont le verrou du pilote (réglage injecté, lien falsifié, sauvegarde altérée). Suite complète : 45/46 suites vertes, 1 401 contrôles |
| Vrai moteur Workers en local | Installation, activation, envoi, trois destinataires, réseau coupé, coupure du lien ; base et sauvegarde altérées avec une famille étrangère : conformes, données fictives |
| Non vérifié | iPhone et Android physiques (T1 à T6 du cahier), lecteurs d’écran, consommation du quota Cloudflare |

## Journal — 24 et 25 décembre 2026 : préparer un contrôle, Bienvenue

PR nº 80 (préparer un contrôle, preuves par notion, contrôle blanc), nº 81 (trois variantes de Bienvenue, admission privée)
et nº 82 (variante 4 combinée, seule active). Comptes rendus et limites : [cloudflare/recette/README.md](../cloudflare/recette/README.md)
et [cloudflare/landing/README.md](../cloudflare/landing/README.md). Publiées le 24 décembre (`a541d32`) et le 25 décembre
(`dbdec03`) ; les identifiants de version Cloudflare de ces deux publications ne sont pas consignés dans le dépôt.

## Journal — publications par le workflow « Publier QUIZy »

Relevé le 31 décembre 2026 dans GitHub Actions ; toutes réussies. Avant le 13 décembre, la publication se faisait à la main.

| Date (UTC) | Commit publié | Contenu |
|---|---|---|
| 13 déc. 2026, 20 h 36 | `2b873b8` | Mise en place de la branche de publication (PR nº 74) |
| 13 déc. 2026, 22 h 09 | `ad82a5f` | Onglet Leçons : accès rapides et bibliothèque (PR nº 77), après Enquête (PR nº 73, 76) |
| 18 déc. 2026, 06 h 20 | `04f5675` | Fil (PR nº 78) — version `b98cc98d…` |
| 24 déc. 2026, 07 h 20 | `a541d32` | Préparer un contrôle, Bienvenue et admission (PR nº 80, 81) |
| 25 déc. 2026, 12 h 58 | `dbdec03` | Bienvenue, variante 4 combinée (PR nº 82) |
| 28 déc. 2026, 01 h 55 | `5467c37` | Envoi par SMS, pilote (PR nº 83) — version `8cef0795…` |

## Journal — 18 décembre 2026 : Fil

| Élément | État |
|---|---|
| Dernier main | 04f5675, fusion de la [PR nº 78](https://github.com/GMASSOT31/test/pull/78) : « Fil » élève (module Découvrir), coupé par défaut |
| Production | Worker quizy, version b98cc98d-aafd-44e0-8048-cd3349fd8a8b, publiée le 18 décembre depuis 04f5675 par le workflow « Publier QUIZy » ([exécution](https://github.com/GMASSOT31/test/actions/runs/50239206305)) |
| Version de retour arrière | 32d66df4-1075-4f6e-9eb2-157cb36e5d97 (ad82a5f, PR nº 77) |
| Vérification en ligne (workflow) | `/`, `/parents`, `enquete.js`, `decouvrir.js` identiques au build ; vidéo du fil sans jeton 403 ; `/tir-courbe.mp4` 404 ; catalogue sans identifiants refusé. Aucun compte réel utilisé |
| Tests | 48-fil : 80 contrôles, 0 échec ; suite complète : 44/45 suites vertes. 33-partage-familles échoue déjà à l’identique sur ad82a5f, avant le fil (7 contrôles de l’onglet Leçons) |
| Fil | Désactivé (aucune propriété `discover_access`). Activation par l’administrateur principal : Espace parents → menu 👤 → ✨ Fil → « Activer le fil » + enfants cochés |

Prochaine action notée ce jour-là : corriger la suite 33 (onglet Leçons de la PR nº 77) ou l’adapter ; retour du propriétaire sur l’essai du fil.
Nom visible décidé par l’utilisateur : « Fil » (pas « Découvrir », pas « Scroll »). Pas de YouTube ni de contenu tiers tant que la protection et la présence d’un adulte ne sont pas vérifiées.

## Journal — 26 novembre 2026

| Élément | État |
|---|---|
| Dépôt et application | GMASSOT31/test, sources sous cloudflare/ |
| Dernier main applicatif | 00e051e, fusion de la PR nº 70 (code identique à la production) |
| Dernier main | d0cb05e, fusion de la PR nº 71 (documentation seulement) |
| Production | Worker quizy, version 38a3b32f-2d90-4a67-9072-416a86d6d71b, publiée le 25 novembre depuis 00e051e |
| Vérification | Le 26 novembre : la version 38a3b32f est toujours la seule à 100 %. Les pages publiques élève et parents correspondent octet par octet à leur compilation depuis d0cb05e (même code que 00e051e). Aucun compte réel utilisé |
| Dernière suite complète | 43 suites Cloudflare, 1 163 contrôles, 0 échec sur 00e051e |

[Quizy](https://quizy.gabriel-massot31.workers.dev/) · [Espace parents](https://quizy.gabriel-massot31.workers.dev/parents)

À cette date : aucune tâche ouverte, aucune PR ouverte, aucun test rouge connu, aucun déploiement en attente.

## Journal — changements publiés du 21 au 25 novembre 2026

| PR | Comportement publié |
|---|---|
| [56](https://github.com/GMASSOT31/test/pull/56) | Accueil invité simplifié avec action immédiate et progression sur téléphone |
| [57](https://github.com/GMASSOT31/test/pull/57) | « Poker à tapis · Compte tes outs », 15 duels illustrés, en plus de « Poker ALL IN » |
| [58](https://github.com/GMASSOT31/test/pull/58), [60](https://github.com/GMASSOT31/test/pull/60) | Disciplines dans les quatre rubriques de Leçons. Renommage avec conservation du classement |
| [62](https://github.com/GMASSOT31/test/pull/62) | Vignettes du site et des invitations, lecture à voix haute, quiz visible et dernière réponse dans Enfants |
| [63](https://github.com/GMASSOT31/test/pull/63), [67](https://github.com/GMASSOT31/test/pull/67) | Rappels entre 7 h et 22 h, heure de Paris. Séances volontaires à toute heure. Contrôle demain : rappel à +1 h seulement avant 22 h, rappel facultatif dès 7 h |
| [65](https://github.com/GMASSOT31/test/pull/65), [67](https://github.com/GMASSOT31/test/pull/67) | Immersion dès l’ouverture de la leçon. Après deux erreurs sur une question, l’enfant décrit une scène personnelle et peut la relire ou l’écouter au rappel |
| [66](https://github.com/GMASSOT31/test/pull/66) | Jusqu’à deux relances pour une panne transitoire de connexion. Un refus du PIN efface la saisie et conserve le blocage normal |
| [68](https://github.com/GMASSOT31/test/pull/68) | Images dans les questions : avec l’énoncé et avec la correction, ajoutées dans l’éditeur ou dessinées par l’IA (figure SVG), sinon suggérées. Stockées dans la table `media`, incluses dans l’export |
| [69](https://github.com/GMASSOT31/test/pull/69) | Nettoyage automatique des images dès 90 % des 400 Mo : inutilisées les plus anciennes, puis utilisées les plus anciennes, jusqu’à 80 % |
| [70](https://github.com/GMASSOT31/test/pull/70) | Fiche enfant repliée compacte : la ligne de suivi n’apparaît que pendant un quiz ouvert (suite 21 de nouveau verte) |

**Décisions du propriétaire du 25 novembre** (reprises dans [DECISIONS.md](DECISIONS.md)).
- Images des questions (PR nº 68) : seules les images envoyées dans QUIZy sont acceptées (`/media/<id>`), jamais d’adresse extérieure. L’IA dessine une figure SVG ou décrit l’image à ajouter.
- Nettoyage des images (PR nº 69) : déclenché seulement par un envoi qui atteindrait 90 % des 400 Mo. Il efface d’abord les images inutilisées, puis les plus anciennes encore utilisées, jusqu’à 80 %. Ne pas l’étendre à d’autres données.
- Fiche enfant repliée (PR nº 70) : une seule ligne. La ligne de suivi n’apparaît que pendant un quiz ouvert. Ne pas réafficher « Aucun quiz détecté ».

**Décision à conserver** (reprise dans [DECISIONS.md](DECISIONS.md) §3). La branche fix/reponses-espagnol à 2e2992a contient une proposition rejetée par l’utilisateur. Elle acceptait automatiquement la réponse complète du QCM en rappel écrit, ce qui facilitait le copier-coller. Elle reste hors de main. Ne pas la fusionner ni réintroduire ce comportement.

**Publication à l’époque.** Jusqu’au 13 décembre 2026, le Worker était publié à la main avec Wrangler depuis `main`. Cette procédure est remplacée par la branche `publication-quizy` ([INFRASTRUCTURE.md](INFRASTRUCTURE.md) §6).

## Passer le relais

Avant de quitter une tâche, mettre à jour la section « État vérifié » en tête de ce fichier (ou la PR si elle est encore
ouverte), et déplacer l’ancien état dans le journal.

| À transmettre | Information attendue |
|---|---|
| Tâche | Objectif demandé et décisions du propriétaire |
| Git | Branche, dernier commit, lien et état de la PR, SHA de `main` et de `publication-quizy` |
| Validation | Commandes exécutées, résultats, tests restants, ce qui n’a pas pu être vérifié |
| Production | Version du Worker et vérifications réalisées, ou publication en attente |
| Suite | Prochaine action et éventuelle intervention nécessaire du propriétaire |

## Message de reprise, à copier dans n’importe quel agent

> Je reprends QUIZy, dépôt GMASSOT31/test. Lis AGENTS.md en entier, puis docs/HANDOVER.md, et les documents de docs/ qu’ils indiquent selon la tâche. Vérifie l’état Git (`git status -sb`, `git fetch origin main`). Travaille uniquement dans cloudflare/, réponds en français. Reprends la tâche documentée si elle est encore ouverte ; sinon attends ma demande. Préserve les données réelles et les décisions déjà prises (docs/DECISIONS.md). Respecte le circuit développement → recette → production : branche dédiée, tests, PR ; ni fusion ni publication sans mon accord. Demande mon intervention seulement si un accès ou une validation indispensable la requiert, sous forme de choix. Avant de passer le relais, mets à jour docs/HANDOVER.md.
