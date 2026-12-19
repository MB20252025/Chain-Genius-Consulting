-- Free Health Check -> paid assessment (19 Dec 2026): the Diagnostic started from a completed Health Check, reusing its files
-- and matching. One upgrade per Health Check. Additive only.
ALTER TABLE cases ADD COLUMN upgraded_from TEXT;
