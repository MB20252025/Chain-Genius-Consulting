-- Report workflow (owner brief 12 Dec 2026, section 10): versioned drafts, consultant commentary, approval that freezes the
-- report (its SHA-256 is checked again before release), release, and supersession by a later version.
ALTER TABLE files ADD COLUMN version INTEGER;          -- reports: 1, 2, 3 … per assessment
ALTER TABLE files ADD COLUMN report_status TEXT;       -- draft | approved | released | superseded | withdrawn
ALTER TABLE files ADD COLUMN commentary TEXT;          -- the consultant's commentary shown with the report
ALTER TABLE files ADD COLUMN approved_at TEXT;
ALTER TABLE files ADD COLUMN approved_by TEXT;
