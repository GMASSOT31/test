# MANAGy — état du projet

Dernière mise à jour : 6 décembre 2026. **En ligne** : https://managy.gabriel-massot31.workers.dev (version `27610642`, nouvelle saisie du parent ; migrations `0001` et `0002` appliquées).

## Hébergement (vérifié le 6 décembre 2026)
| Élément | Valeur |
|---|---|
| Worker | `managy` (compte Cloudflare `f4ec7fb04d7a99f9e990a5396cf4319d`), séparé de toutes les autres applications |
| Base | D1 `managy`, région WEUR, identifiant non secret `3288c5b6-5929-4474-b16d-16ae2008209a` ; migration `0001_init` appliquée |
| Secrets (noms seulement) | `SETUP_CODE` (création du super-administrateur sur `/installer`, une seule fois), `MEMBER_CODE` (code adhérent initial) |
| Mise en ligne | `npm run deploy` depuis `managy/` (construit, applique les migrations, déploie). Aucun déploiement automatique. |
| Vérifié en ligne | `/`, `/decouvrir`, manifeste, service worker : 200 ; API fermée sans session (401) ; mauvais code d'installation refusé |

Le super-administrateur n'est pas encore créé : à faire par le propriétaire sur `/installer`. Tant que ce n'est pas fait, personne ne peut s'inscrire.

## Commandes
```bash
cd managy && npm ci
npm test            # 33 tests unitaires (moteur xG, points attendus, statistiques, territoire, diagnostic, offre)
npm run e2e         # 175 contrôles de bout en bout (Worker local, base D1 locale neuve, Chromium)
npm run typecheck
node scripts/captures.mjs               # régénère les captures de la page de présentation
npm run migrate:local && npm run dev   # site local sur http://localhost:8788 (mettre SETUP_CODE dans .dev.vars)
```

## Parcours d'acquisition (refonte du 6 décembre 2026)
| Élément | État |
|---|---|
| Questionnaire en 5 questions (introduction, réponse = question suivante, retour, progression) | Fait, testé |
| Landing page complète, variantes parrainée et grand public, bandeau fixe, FAQ (22 questions) | Fait, testé |
| Captures réelles en maquettes de téléphone, carrousel | Fait (6 captures) |
| Points attendus (XP) et simulation « match rejoué 100 fois » dans l'application | Fait, testé |
| Lien personnel de parrainage, partage WhatsApp / SMS / copie / natif, message modifiable | Fait, testé |
| « Mes filleuls », reconduction, messages au parrain et au filleul | Fait, testé |
| Expérimentation de 5 matchs, compteur, bilan, confirmation gratuite, arrêt | Fait, testé |
| Grand public : demande d'adhésion à 998 €, activation par l'administrateur | Fait, testé (aucun paiement en ligne) |
| Mesure anonyme du parcours et tableau de pilotage | Fait, testé |
| Composant podcast | Prêt, masqué (aucun fichier fourni) |
| Page « Confidentialité et conditions » | Faite ; identité de l'éditeur et contact à compléter par le propriétaire |
| Visuels des grandes sections | Faits : 8 images d'illustration générées par IA, dans `public/photos/` (13 à 72 Ko), signalées en pied de page |

## Fait et testé
| Phase | Contenu | Tests |
|---|---|---|
| 1. Socle | Comptes, sessions, équipes plusieurs-à-plusieurs, saisons, droits côté serveur, PWA (manifeste, service worker, icônes), design system, installation | e2e |
| 2. Observation | Création de match, liens d'observation (tirs, territoire, les deux), terrain tactile, résultat, origine, annulation, chronométrage, mi-temps, hors ligne, reprise après fermeture, mode plein soleil, tirs au but, saisie par le coach | e2e |
| 3. Statistiques | Buts attendus versionnés, avec et sans penalty, indicateurs, territoire, carte des tirs, historique, corrections | unitaires + e2e |
| 4. Diagnostic | 11 règles, 3 fenêtres, solidité, priorité et pistes, explications, axe retenu ou ignoré | unitaires + e2e |
| 5. Fidélisation | Séances, boucle de progression, ateliers (24 fiches), cahier partagé, objectifs, ressenti avant analyse, bilan partageable, modules activables | unitaires + e2e |
| 6. Acquisition | Quiz en 7 questions, transition personnalisée, landing page, invitations (co-coach, autre entraîneur), quotas, révocation, suivi | e2e |
| 7. Administration | Tableau de bord, comptes, équipes, saisons, invitations, modules, modèles xG, seuils et simulation, journal, équipe de démonstration | e2e |

Les 14 tests de la section 23 du cahier des charges sont couverts par `tests/e2e/run.mjs`, sauf « lisibilité en plein soleil », vérifiée par le contraste (noir sur blanc) et non sur un terrain.

## Reste à faire
- Créer le compte super-administrateur sur `/installer`, puis l'équipe de démonstration depuis l'administration.
- Aucun environnement de préproduction : `npm run deploy` met en ligne immédiatement sur la vraie base.
- **Test terrain** avec de vrais parents : temps de saisie, tirs oubliés, compréhension. Aucun test automatique ne le remplace.
- Essai sur de vrais iPhone et Android (les tests tournent sur Chromium en format téléphone).
- Paiement en ligne : absent. L'adhésion payante passe par une demande et une activation manuelle.
- Rappels par e-mail (échéance, reconduction) : absents, faute de service d'envoi ; les messages s'affichent dans l'application.
- Mot de passe oublié : aujourd'hui, l'administrateur génère un mot de passe provisoire (pas d'envoi d'e-mail).
- Niveau de l'adversaire : enregistré, pas encore utilisé dans les calculs.
- Ateliers : pas encore de filtre par âge, effectif ou matériel ; pas d'édition par l'administrateur.
- Modules activables par coach : aujourd'hui par équipe et globalement.
- Sauvegardes : celles de D1 (Time Travel) ; pas d'export global automatisé.

## Problèmes connus
- Test instable : « rien n'est parti pendant la coupure » échoue environ une fois sur trois ou quatre. La simulation de coupure réseau du navigateur de test laisse parfois passer les requêtes après le rechargement de la page ; l'application, elle, n'est pas en cause (aucune perte ni doublon constaté).
- Deux observateurs sur le même match utilisent chacun l'horloge de leur téléphone.
- La première ouverture d'un lien d'observation demande du réseau ; ensuite la page fonctionne sans.
- Le changement de saison (administrateur) masque les matchs précédents dans l'application ; ils restent en base et dans l'export.
