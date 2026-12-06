# MANAGy — état du projet

Dernière mise à jour : 6 décembre 2026. Application fonctionnelle en local, **non mise en ligne**.

## Commandes
```bash
cd managy && npm ci
npm test            # 27 tests unitaires (moteur xG, statistiques, territoire, diagnostic, progression)
npm run e2e         # 95 contrôles de bout en bout (Worker local, base D1 locale neuve, Chromium)
npm run typecheck
npm run migrate:local && npm run dev   # site local sur http://localhost:8788 (mettre SETUP_CODE dans .dev.vars)
```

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
- **Mise en ligne** (demande un accès Cloudflare) : `npx wrangler d1 create managy`, recopier l'identifiant dans `wrangler.toml`, `npx wrangler secret put SETUP_CODE`, `npm run deploy`, puis ouvrir `/installer`.
- **Test terrain** avec de vrais parents : temps de saisie, tirs oubliés, compréhension. Aucun test automatique ne le remplace.
- Essai sur de vrais iPhone et Android (les tests tournent sur Chromium en format téléphone).
- Mot de passe oublié : aujourd'hui, l'administrateur génère un mot de passe provisoire (pas d'envoi d'e-mail).
- Niveau de l'adversaire : enregistré, pas encore utilisé dans les calculs.
- Ateliers : pas encore de filtre par âge, effectif ou matériel ; pas d'édition par l'administrateur.
- Modules activables par coach : aujourd'hui par équipe et globalement.
- Sauvegardes : celles de D1 (Time Travel) ; pas d'export global automatisé.

## Problèmes connus
- Deux observateurs sur le même match utilisent chacun l'horloge de leur téléphone.
- La première ouverture d'un lien d'observation demande du réseau ; ensuite la page fonctionne sans.
- Le changement de saison (administrateur) masque les matchs précédents dans l'application ; ils restent en base et dans l'export.
