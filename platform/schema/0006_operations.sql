-- Operations (owner brief 13 Dec 2026, "next stage"): duplicate payments, monitoring, recovery and validating the release rules.
ALTER TABLE orders ADD COLUMN checkout_url TEXT;           -- reused for 30 minutes, so a double click cannot start two payments
ALTER TABLE files ADD COLUMN decision TEXT;                -- the consultant's decision on a report the rules graded: approved | withdrawn
ALTER TABLE files ADD COLUMN decided_at TEXT;
CREATE TABLE errors (                                      -- unexpected server errors: where and what, never request bodies or customer data
  id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, route TEXT, message TEXT, stack TEXT
);
CREATE TABLE heartbeats (                                  -- the last run of each scheduled task and what it did
  name TEXT PRIMARY KEY, at TEXT NOT NULL, detail TEXT
);
ALTER TABLE orders ADD COLUMN case_id TEXT;                 -- the assessment an add-on is for
