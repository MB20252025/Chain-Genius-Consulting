-- Integrations ready for live accounts (owner brief 13 Dec 2026, "first live customers"): email retries, refunds in part,
-- payment records for every subscription period, and the platform's own address when APP_URL is not set.
ALTER TABLE outbox ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0;   -- sends tried by the provider (retried up to 5 times)
ALTER TABLE outbox ADD COLUMN last_try_at TEXT;
ALTER TABLE orders ADD COLUMN refunded_pence INTEGER;              -- a refund in part leaves the order paid, with this amount back
ALTER TABLE orders ADD COLUMN provider_invoice TEXT;               -- the provider's invoice (receipt and invoice links come from it)
CREATE INDEX orders_invoice ON orders(provider_invoice);
CREATE INDEX orders_payment ON orders(provider_payment);
CREATE INDEX outbox_unsent ON outbox(sent_at, error);
CREATE TABLE settings (                                            -- values the platform learns at run time (never secrets)
  name TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL
);
