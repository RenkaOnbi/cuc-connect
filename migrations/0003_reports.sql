-- Minutes & Reports: a CUC's quarterly report / minutes, submitted as pasted text.
CREATE TABLE reports (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  cuc_id          INTEGER NOT NULL REFERENCES cucs(id),
  period          TEXT NOT NULL,                 -- e.g. "Q4 2026"
  meeting_date    TEXT,
  members_present INTEGER,
  quorum          INTEGER NOT NULL DEFAULT 0,    -- 0/1
  body            TEXT NOT NULL,                 -- the pasted minutes/report (free text)
  escalations     TEXT,                          -- optional: matters to escalate (free text)
  reference       TEXT NOT NULL UNIQUE,
  submitted_by    INTEGER REFERENCES users(id),
  status          TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','acknowledged')),
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_reports_cuc ON reports(cuc_id);
