-- 13 Dec 2026 (owner brief "final build"): first-login password change, the showcase customer account, owner-managed prices
-- and service availability. Additive only.
ALTER TABLE users ADD COLUMN must_change_pw INTEGER NOT NULL DEFAULT 0;
-- A showcase business: behaves as a customer with full-price entitlements, never pays, never counted as a customer or revenue
ALTER TABLE orgs ADD COLUMN showcase INTEGER NOT NULL DEFAULT 0;
-- What each product costs as shown on the website, and whether it is offered. Checkout still charges the price set up with
-- the payment provider (STRIPE_PRICE_*); the owner keeps both the same. NULL price = "price on request".
CREATE TABLE prices (
  product TEXT PRIMARY KEY,
  amount_pence INTEGER CHECK (amount_pence IS NULL OR amount_pence >= 0),
  currency TEXT NOT NULL DEFAULT 'gbp',
  available INTEGER NOT NULL DEFAULT 1,
  note TEXT,
  updated_at TEXT NOT NULL, updated_by TEXT
);
-- Stripe, set up from the admin area instead of the Stripe dashboard: the product and price created for each owner price,
-- and (in settings) the payment-notification signing secret created with the webhook endpoint.
ALTER TABLE prices ADD COLUMN stripe_product TEXT;
ALTER TABLE prices ADD COLUMN stripe_price TEXT;
ALTER TABLE prices ADD COLUMN stripe_amount INTEGER;
