-- MANAGy — schéma initial. Les données brutes (tirs, territoire, chrono) sont la source de vérité.
CREATE TABLE users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  password_hash TEXT NOT NULL, salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'coach',          -- superadmin | coach
  status TEXT NOT NULL DEFAULT 'active',       -- active | suspended
  invite_quota INTEGER NOT NULL DEFAULT 3, founder INTEGER NOT NULL DEFAULT 0,
  is_demo INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE teams (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, club TEXT NOT NULL DEFAULT '', category TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT '', archived INTEGER NOT NULL DEFAULT 0, is_demo INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE seasons (id TEXT PRIMARY KEY, team_id TEXT NOT NULL, label TEXT NOT NULL, current INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
CREATE TABLE team_memberships (team_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'coach', created_at INTEGER NOT NULL, PRIMARY KEY (team_id, user_id));
CREATE TABLE invitations (
  id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, kind TEXT NOT NULL,   -- coach | cocoach
  team_id TEXT, inviter_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', -- pending | used | revoked
  quiz TEXT, opened_at INTEGER, used_by TEXT, used_at INTEGER, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE matches (
  id TEXT PRIMARY KEY, team_id TEXT NOT NULL, season_id TEXT NOT NULL, opponent TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'official',       -- official | friendly | training
  venue TEXT, date TEXT NOT NULL, periods INTEGER NOT NULL, period_minutes INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'planned',      -- planned | live | finished
  opponent_level TEXT, feeling TEXT, training_id TEXT,
  created_by TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX matches_team ON matches(team_id, date);
CREATE TABLE observer_sessions (
  id TEXT PRIMARY KEY, match_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE,
  mission TEXT NOT NULL DEFAULT 'shots',       -- shots | territory | both
  revoked INTEGER NOT NULL DEFAULT 0, expires_at INTEGER NOT NULL, created_by TEXT NOT NULL,
  last_seen INTEGER, created_at INTEGER NOT NULL
);
-- Identifiants générés côté client : une synchronisation rejouée ne crée jamais de doublon.
CREATE TABLE shot_events (
  id TEXT PRIMARY KEY, match_id TEXT NOT NULL, team TEXT NOT NULL,           -- us | them
  x REAL, y REAL, zone TEXT NOT NULL,          -- close | box_good | box_tight | outside | penalty | unknown
  outcome TEXT NOT NULL, origin TEXT, period INTEGER NOT NULL, minute INTEGER, client_ts INTEGER NOT NULL,
  shootout INTEGER NOT NULL DEFAULT 0, xg REAL, xg_model_id TEXT, xg_model_version INTEGER,
  deleted INTEGER NOT NULL DEFAULT 0, source TEXT, updated_at INTEGER NOT NULL
);
CREATE INDEX shots_match ON shot_events(match_id);
CREATE TABLE score_events (
  id TEXT PRIMARY KEY, match_id TEXT NOT NULL, team TEXT NOT NULL,           -- équipe qui bénéficie du but
  kind TEXT NOT NULL DEFAULT 'own_goal', period INTEGER NOT NULL, minute INTEGER, client_ts INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0, source TEXT, updated_at INTEGER NOT NULL
);
CREATE INDEX score_match ON score_events(match_id);
CREATE TABLE territory_events (
  id TEXT PRIMARY KEY, match_id TEXT NOT NULL, state TEXT NOT NULL,          -- own | opp | pause
  period INTEGER NOT NULL, client_ts INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, source TEXT, updated_at INTEGER NOT NULL
);
CREATE INDEX territory_match ON territory_events(match_id);
CREATE TABLE clock_events (
  id TEXT PRIMARY KEY, match_id TEXT NOT NULL, kind TEXT NOT NULL,           -- period_start | period_end | match_end
  period INTEGER NOT NULL, client_ts INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, source TEXT, updated_at INTEGER NOT NULL
);
CREATE INDEX clock_match ON clock_events(match_id);
CREATE TABLE xg_models (
  id TEXT PRIMARY KEY, category TEXT,          -- NULL = modèle général
  version INTEGER NOT NULL, coefficients TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1, created_by TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE diagnostic_rules (id TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 1, params TEXT NOT NULL DEFAULT '{}', updated_at INTEGER NOT NULL);
CREATE TABLE match_analyses (match_id TEXT PRIMARY KEY, payload TEXT NOT NULL, computed_at INTEGER NOT NULL);
CREATE TABLE training_sessions (
  id TEXT PRIMARY KEY, team_id TEXT NOT NULL, date TEXT NOT NULL, duration INTEGER, axes TEXT NOT NULL DEFAULT '[]',
  drills TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE training_objectives (
  id TEXT PRIMARY KEY, team_id TEXT NOT NULL, kind TEXT NOT NULL,            -- axis | objective
  ref TEXT NOT NULL, label TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', -- active | done | ignored
  source TEXT, created_by TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE coach_notes (
  id TEXT PRIMARY KEY, team_id TEXT NOT NULL, author_id TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL,
  axis TEXT, match_id TEXT, training_id TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE drill_library (
  id TEXT PRIMARY KEY, axis TEXT NOT NULL, title TEXT NOT NULL, duration INTEGER NOT NULL, players TEXT NOT NULL,
  ages TEXT NOT NULL, material TEXT NOT NULL, objective TEXT NOT NULL, organisation TEXT NOT NULL,
  instruction TEXT NOT NULL, success TEXT NOT NULL, variant TEXT NOT NULL
);
CREATE TABLE feature_flags (scope TEXT NOT NULL, scope_id TEXT NOT NULL DEFAULT '', module TEXT NOT NULL, enabled INTEGER NOT NULL, PRIMARY KEY (scope, scope_id, module));
CREATE TABLE audit_logs (id TEXT PRIMARY KEY, user_id TEXT, action TEXT NOT NULL, target TEXT, detail TEXT, created_at INTEGER NOT NULL);
CREATE TABLE rate_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, window_start INTEGER NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
