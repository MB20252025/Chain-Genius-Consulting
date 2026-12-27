-- 0015 (27 Dec 2026, owner approval): the owner-only Product Test Centre. Additive; existing rows unaffected.
--   orgs.test      1 = the owner's permanent test business: a normal paying business in every check, but never counted in
--                  revenue, customer or assessment statistics;
--   orders.test    1 = a Test Centre purchase (a £1 test charge), kept in the financial and audit records after any refund;
--   sessions.test_of  the owner user a Test Centre customer session belongs to: it works only alongside that owner's own
--                  signed-in, two-step session, and only on customer pages.
ALTER TABLE orgs ADD COLUMN test INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN test INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sessions ADD COLUMN test_of TEXT;
