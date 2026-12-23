-- Quoted work paid through Stripe (owner decision 23 Dec 2026: "for services requiring a quotation, retain the enquiry route and
-- allow the customer to agree the price before paying through Stripe. Do not reintroduce invoices, bank transfers or manual
-- payment arrangements"). Additive only: a new table, and one new nullable column on orders. No existing row changes.
CREATE TABLE IF NOT EXISTS quotes (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id),
  product TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  amount_pence INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'gbp',
  status TEXT NOT NULL DEFAULT 'offered',     -- offered | paid | withdrawn (expiry is read from valid_until)
  valid_until TEXT NOT NULL,
  case_id TEXT,
  order_id TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  agreed_at TEXT,
  paid_at TEXT,
  withdrawn_at TEXT
);
CREATE INDEX IF NOT EXISTS quotes_org ON quotes(org_id, status);
ALTER TABLE orders ADD COLUMN quote_id TEXT;
