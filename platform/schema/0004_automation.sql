-- Automation (owner brief 13 Dec 2026): automatic PDF reports and the consultant's work queue.
-- render_jobs: one row per report build. The token that lets the headless browser read ONE case's files is stored only as a
-- SHA-256 hash, is valid for 15 minutes, and stops working when the job ends.
CREATE TABLE render_jobs (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id),
  org_id TEXT NOT NULL REFERENCES orgs(id),
  status TEXT NOT NULL CHECK (status IN ('queued','running','done','failed')),
  reason TEXT,                               -- submitted | consultant | rebuild
  token_hash TEXT, expires_at TEXT,
  requested_by TEXT, created_at TEXT NOT NULL, started_at TEXT, finished_at TEXT,
  attempts INTEGER NOT NULL DEFAULT 0, error TEXT, file_id TEXT
);
CREATE INDEX render_jobs_status ON render_jobs(status);
CREATE INDEX render_jobs_case ON render_jobs(case_id);
-- reports built by the platform: what the consultant reviews (findings summary), when the PDF was built, and when the
-- commentary last changed (approval needs a PDF built after the latest commentary)
ALTER TABLE files ADD COLUMN summary_json TEXT;
ALTER TABLE files ADD COLUMN built_at TEXT;
ALTER TABLE files ADD COLUMN commentary_at TEXT;
-- reminders sent to customers about unfinished steps (one per step)
ALTER TABLE cases ADD COLUMN reminded_at TEXT;
ALTER TABLE cases ADD COLUMN reminder_step TEXT;
