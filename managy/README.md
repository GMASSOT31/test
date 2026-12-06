# MANAGy

PWA d'analyse de match et d'aide à la décision pédagogique pour les entraîneurs de football amateur.
*Observez. Comprenez. Progressez.*

- `shared/` : moteur statistique (xG), statistiques de match, moteur de diagnostic, ateliers — code pur, testé, commun au serveur et à l'interface.
- `worker/` : API Cloudflare Workers + D1 (`migrations/`). Toutes les autorisations y sont vérifiées.
- `src/` : interface React — `observer/` (parent au bord du terrain, hors ligne), `coach/`, `pub/` (invitation, quiz, landing), `admin/`.
- `tests/` : `unit/` (Vitest), `e2e/` (Playwright).

Voir `PROJECT_STATUS.md` (état, commandes, mise en ligne) et `DECISIONS.md` (choix et hypothèses).
Projet indépendant de QUIZy : aucun fichier ni aucune ressource en commun.
