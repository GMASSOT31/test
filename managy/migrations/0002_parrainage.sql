-- Parrainage, adhésions, expérimentation de 5 matchs et mesure du parcours d'acquisition.
ALTER TABLE users ADD COLUMN ref_token TEXT;                       -- lien personnel d'invitation (créé à la demande)
ALTER TABLE users ADD COLUMN share_name INTEGER NOT NULL DEFAULT 1; -- accord pour afficher son prénom dans ses invitations
CREATE UNIQUE INDEX users_ref ON users(ref_token);
ALTER TABLE matches ADD COLUMN demo INTEGER NOT NULL DEFAULT 0;     -- match d'exemple : hors analyses, hors décompte
CREATE TABLE memberships (
  user_id TEXT PRIMARY KEY,
  type TEXT NOT NULL,        -- member (compte historique ou créé par l'administrateur) | trial | sponsored | paid | guest (co-coach)
  status TEXT NOT NULL,      -- trial | active | stopped
  started_at INTEGER NOT NULL, ends_at INTEGER, requested_at INTEGER, updated_at INTEGER NOT NULL
);
CREATE TABLE sponsorships (
  id TEXT PRIMARY KEY, sponsor_id TEXT NOT NULL, sponsee_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL,      -- pending (expérimentation en cours) | active | ended
  started_at INTEGER, ends_at INTEGER, renewed_at INTEGER, renewal_seen INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL
);
CREATE INDEX sponsorships_sponsor ON sponsorships(sponsor_id);
-- Un match compté le reste, même modifié ou supprimé ensuite.
CREATE TABLE trial_matches (user_id TEXT NOT NULL, match_id TEXT NOT NULL, counted_at INTEGER NOT NULL, PRIMARY KEY (user_id, match_id));
-- Mesure anonyme du parcours : un nom d'événement, la variante (parrainé ou public), un détail court. Aucun identifiant de personne.
CREATE TABLE events (id TEXT PRIMARY KEY, name TEXT NOT NULL, variant TEXT, detail TEXT, created_at INTEGER NOT NULL);
CREATE INDEX events_name ON events(name, created_at);
-- Les comptes existants restent adhérents sans échéance.
INSERT INTO memberships (user_id,type,status,started_at,updated_at) SELECT id,'member','active',created_at,created_at FROM users;
