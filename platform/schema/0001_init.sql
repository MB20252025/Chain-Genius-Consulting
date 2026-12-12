-- Chain Genius customer platform: initial schema (D1 / SQLite).
-- Customer separation: every customer-owned row carries org_id; every query from a customer session is scoped by the
-- session user's memberships (src/lib/access.js). Files and reports live in R2 under org/<org_id>/case/<case_id>/.

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('customer','admin')),
  pw_hash TEXT NOT NULL, pw_salt TEXT NOT NULL, pw_iter INTEGER NOT NULL,
  email_verified_at TEXT,
  totp_secret TEXT, totp_enabled INTEGER NOT NULL DEFAULT 0, totp_last_step INTEGER,
  failed_logins INTEGER NOT NULL DEFAULT 0, locked_until TEXT,
  terms_version TEXT, terms_accepted_at TEXT,
  created_at TEXT NOT NULL, disabled_at TEXT
);

CREATE TABLE orgs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','closed')),
  created_at TEXT NOT NULL,
  last_service_at TEXT
);

CREATE TABLE memberships (
  user_id TEXT NOT NULL REFERENCES users(id),
  org_id TEXT NOT NULL REFERENCES orgs(id),
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','member')),
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, org_id)
);

CREATE TABLE sessions (
  id_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL, expires_at TEXT NOT NULL, last_seen TEXT NOT NULL,
  mfa_ok INTEGER NOT NULL DEFAULT 0,
  ip TEXT, ua TEXT
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE one_time_tokens (
  hash TEXT PRIMARY KEY,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify','reset','invite')),
  user_id TEXT REFERENCES users(id),
  org_id TEXT REFERENCES orgs(id),
  email TEXT,
  expires_at TEXT NOT NULL, used_at TEXT, created_at TEXT NOT NULL, created_by TEXT
);

CREATE TABLE cases (
  id TEXT PRIMARY KEY,                       -- CG-YYYYMMDD-XXXX, as in the laptop case store (Stage 2)
  org_id TEXT NOT NULL REFERENCES orgs(id),
  title TEXT NOT NULL,
  package TEXT NOT NULL,
  status TEXT NOT NULL,
  status_note TEXT,
  created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  submitted_at TEXT, released_at TEXT, closed_at TEXT, closed_reason TEXT,
  delete_data_by TEXT, data_deleted_at TEXT, hold_reason TEXT
);
CREATE INDEX cases_org ON cases(org_id);

CREATE TABLE files (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id),
  org_id TEXT NOT NULL REFERENCES orgs(id),
  kind TEXT NOT NULL CHECK (kind IN ('data','report','link')),
  name TEXT NOT NULL,
  size INTEGER, sha256 TEXT, r2_key TEXT, content_type TEXT,
  source TEXT NOT NULL,                      -- upload | google-drive | onedrive | sharepoint | admin
  source_url TEXT, link_status TEXT, link_note TEXT,
  profile_json TEXT,
  uploaded_by TEXT NOT NULL, uploaded_at TEXT NOT NULL,
  released_at TEXT,                          -- reports: visible to the customer once released
  deleted_at TEXT, deleted_reason TEXT
);
CREATE INDEX files_case ON files(case_id);

CREATE TABLE mappings (
  case_id TEXT PRIMARY KEY REFERENCES cases(id),
  org_id TEXT NOT NULL REFERENCES orgs(id),
  plan_json TEXT NOT NULL, result_json TEXT,
  updated_by TEXT NOT NULL, updated_at TEXT NOT NULL
);

CREATE TABLE requests (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id),
  case_id TEXT REFERENCES cases(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  type TEXT NOT NULL CHECK (type IN ('support','follow-up','deletion','question')),
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','answered','closed')),
  response TEXT, created_at TEXT NOT NULL, answered_at TEXT, answered_by TEXT
);
CREATE INDEX requests_org ON requests(org_id);

CREATE TABLE notes (                         -- consultant-only notes; never returned to customer routes
  id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES cases(id),
  author TEXT NOT NULL, text TEXT NOT NULL, created_at TEXT NOT NULL
);

CREATE TABLE deletions (                     -- deletion records (what, when, why, what may remain)
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, case_id TEXT,
  at TEXT NOT NULL, by TEXT NOT NULL, reason TEXT NOT NULL,
  objects_json TEXT NOT NULL, remaining TEXT NOT NULL
);

CREATE TABLE outbox (                        -- every email the platform would send; sent by the configured provider or by hand
  id TEXT PRIMARY KEY, to_email TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL,
  created_at TEXT NOT NULL, sent_at TEXT, provider TEXT, error TEXT
);

CREATE TABLE audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL, user_id TEXT, org_id TEXT, case_id TEXT,
  action TEXT NOT NULL, detail TEXT, ip TEXT
);
CREATE INDEX audit_org ON audit(org_id);
CREATE INDEX audit_case ON audit(case_id);

CREATE TABLE rate (
  key TEXT PRIMARY KEY, count INTEGER NOT NULL, window_start INTEGER NOT NULL
);
