-- SCIE Monitor (owner decisions 20 Dec 2026): monthly or annual subscription, one refreshed stock analysis per monthly
-- entitlement period. Additive only: new columns on subscriptions, and one index that makes a monthly refresh impossible to
-- issue twice. No existing row changes.
--   paid_from / paid_until: the period the latest SUCCESSFUL payment covers (Stripe moves its own period on even when a renewal
--                           fails, so refreshes are issued from these, never from Stripe's current period)
--   anchor:                 the subscription's start, whose day of the month sets every monthly entitlement period
--   past_due_since:         when a renewal payment first failed (the 14-day grace period runs from here); cleared when paid
--   pending_plan / pending_from / schedule_id: a switch between monthly and annual, taking effect at the next renewal
--   price_id:               the Stripe price the subscription is on now
ALTER TABLE subscriptions ADD COLUMN paid_from TEXT;
ALTER TABLE subscriptions ADD COLUMN paid_until TEXT;
ALTER TABLE subscriptions ADD COLUMN anchor TEXT;
ALTER TABLE subscriptions ADD COLUMN past_due_since TEXT;
ALTER TABLE subscriptions ADD COLUMN pending_plan TEXT;
ALTER TABLE subscriptions ADD COLUMN pending_from TEXT;
ALTER TABLE subscriptions ADD COLUMN schedule_id TEXT;
ALTER TABLE subscriptions ADD COLUMN price_id TEXT;
-- one refresh per business per monthly entitlement period, whichever process (payment notification, daily job, portal visit,
-- sending an assessment) gets there first
CREATE UNIQUE INDEX entitlements_monitor_period ON entitlements(org_id, product, valid_from) WHERE product = 'monitor';
