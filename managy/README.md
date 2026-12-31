# MANAGy

PWA d'analyse de match et d'aide à la décision pédagogique pour les entraîneurs de football amateur.
*Observez. Comprenez. Progressez.*

- `shared/` : moteur statistique (xG), statistiques de match, moteur de diagnostic, ateliers — code pur, testé, commun au serveur et à l'interface.
- `worker/` : API Cloudflare Workers + D1 (`migrations/`). Toutes les autorisations y sont vérifiées.
- `src/` : interface React — `observer/` (parent au bord du terrain, hors ligne), `coach/`, `pub/` (invitation, quiz, landing), `admin/`.
- `tests/` : `unit/` (Vitest), `e2e/` (Playwright).

Commencer par [AGENTS.md](AGENTS.md). Puis : [HANDOVER.md](HANDOVER.md) (état et suite), [ARCHITECTURE.md](ARCHITECTURE.md), [BUSINESS_RULES.md](BUSINESS_RULES.md), [INFRASTRUCTURE.md](INFRASTRUCTURE.md), [DECISIONS.md](DECISIONS.md), [TESTING.md](TESTING.md).
Projet indépendant de QUIZy : aucun fichier ni aucune ressource en commun.
