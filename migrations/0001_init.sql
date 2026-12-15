-- CUC Connect: core schema
-- Order matters: referenced tables are created before the tables that reference them.

CREATE TABLE counties (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  code TEXT
);

CREATE TABLE cucs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  county_id  INTEGER NOT NULL REFERENCES counties(id),
  level      TEXT NOT NULL CHECK (level IN ('High Court station','Magistrate station','Specialised court','County CUC')),
  station    TEXT,
  chair      TEXT,
  members    INTEGER,
  institutions TEXT NOT NULL DEFAULT '',   -- comma-wrapped institution codes, e.g. ',JUD,ODPP,NPS,'
  status     TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_cucs_county ON cucs(county_id);

CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('national','county','station')),
  county_id     INTEGER REFERENCES counties(id),
  cuc_id        INTEGER REFERENCES cucs(id),
  active        INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE sessions (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);
