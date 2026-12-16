-- 16 Dec 2026: the commentary text actually printed in a built PDF, so "is this PDF current?" compares the words, not save
-- times (re-saving unchanged commentary used to make every PDF look stale and blocked approval). Additive only.
ALTER TABLE files ADD COLUMN built_commentary TEXT;
