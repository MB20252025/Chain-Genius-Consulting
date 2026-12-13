-- Scalable processing, automatic release and payments (owner brief 13 Dec 2026).
-- Jobs: retried with back-off after a transient failure; never two builds of one case at once (see lib/render-jobs.js).
ALTER TABLE render_jobs ADD COLUMN next_attempt_at TEXT;
ALTER TABLE render_jobs ADD COLUMN error_kind TEXT;          -- transient | permanent
-- Reports: the automatic quality decision and how the report reached the customer
ALTER TABLE files ADD COLUMN qc_level TEXT;                  -- green | amber | red
ALTER TABLE files ADD COLUMN qc_json TEXT;
ALTER TABLE files ADD COLUMN release_mode TEXT;              -- automatic | consultant
-- Assessments: who reviews (an automated package, or consultant review bought with it) and what paid for it
ALTER TABLE cases ADD COLUMN review_mode TEXT;               -- auto | consultant
ALTER TABLE cases ADD COLUMN entitlement_id TEXT;
ALTER TABLE cases ADD COLUMN hold_rules TEXT;                -- the quality rules that held the latest report
-- Payments (Stripe): orders are one-off purchases or subscriptions; an entitlement is what an order lets the customer use
CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id),
  user_id TEXT REFERENCES users(id),
  product TEXT NOT NULL,                     -- a package or add-on key (lib/catalog.js)
  mode TEXT NOT NULL CHECK (mode IN ('payment','subscription','manual')),
  status TEXT NOT NULL CHECK (status IN ('pending','paid','cancelled','refunded','failed')),
  amount_pence INTEGER, currency TEXT,       -- as charged by the provider (never set by the portal)
  provider TEXT, provider_session TEXT, provider_payment TEXT, provider_customer TEXT, provider_subscription TEXT,
  receipt_url TEXT, invoice_url TEXT,
  created_at TEXT NOT NULL, paid_at TEXT, updated_at TEXT
);
CREATE INDEX orders_org ON orders(org_id);
CREATE UNIQUE INDEX orders_session ON orders(provider_session);
CREATE TABLE entitlements (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id),
  order_id TEXT REFERENCES orders(id),
  product TEXT NOT NULL,
  uses_total INTEGER NOT NULL, uses_left INTEGER NOT NULL,
  valid_from TEXT NOT NULL, valid_until TEXT,  -- subscriptions: renewed each paid period
  status TEXT NOT NULL CHECK (status IN ('active','used','expired','cancelled')),
  created_at TEXT NOT NULL
);
CREATE INDEX entitlements_org ON entitlements(org_id, status);
CREATE TABLE subscriptions (
  id TEXT PRIMARY KEY,                       -- the provider's subscription id
  org_id TEXT NOT NULL REFERENCES orgs(id),
  product TEXT NOT NULL, status TEXT NOT NULL, current_period_end TEXT, cancel_at_period_end INTEGER DEFAULT 0,
  provider_customer TEXT, updated_at TEXT NOT NULL
);
CREATE TABLE payment_events (                -- every provider event once (idempotency) and what was done with it
  id TEXT PRIMARY KEY, type TEXT NOT NULL, received_at TEXT NOT NULL, handled TEXT
);
ALTER TABLE orgs ADD COLUMN provider_customer TEXT;
