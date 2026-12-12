-- Mapping system (owner brief 12 Dec 2026, section 4): replaced files, remembered mappings per customer, file check status.
ALTER TABLE files ADD COLUMN replaces TEXT;          -- the file this one replaced (same assessment)
ALTER TABLE files ADD COLUMN check_status TEXT;      -- checked | problem | unreadable (set from the browser's profile)
ALTER TABLE files ADD COLUMN check_note TEXT;
ALTER TABLE mappings ADD COLUMN status TEXT;         -- complete | needs-confirmation | incomplete
ALTER TABLE mappings ADD COLUMN signatures_json TEXT;
CREATE TABLE mapping_profiles (                      -- a customer's last complete matching, offered again for the next assessment
  org_id TEXT PRIMARY KEY REFERENCES orgs(id),
  case_id TEXT NOT NULL, plan_json TEXT NOT NULL, opts_json TEXT, signatures_json TEXT NOT NULL,
  updated_by TEXT NOT NULL, updated_at TEXT NOT NULL
);
ALTER TABLE cases ADD COLUMN example TEXT;            -- a fictional example business the customer chose to explore (not sent to the consultant)
