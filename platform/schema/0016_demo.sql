-- Guest demonstrations and demonstration vouchers (owner brief 30 Dec 2026). Additive only: new columns and two new tables; no
-- existing row changes. Everything here works only where DEMO_MODE=on (staging) and no live Stripe key is set (lib/demo.js).
--   orgs.demo: NULL for every real business. 'ready' = a guest business restored from a ready-made demonstration; 'fresh' = a guest
--     business that starts empty (or any business that redeemed a demonstration voucher); 'template' = the hidden copy a ready-made
--     guest is reset from (no members, nobody can sign in to it). Demonstration businesses are never counted as customers or revenue.
--   orgs.demo_package: the package the guest demonstrates; orgs.demo_template: the template org a 'ready' guest is reset from.
--   users.guest_label: set for guest accounts ("CG Guest – Stock Diagnostic (ready-made 1)"); users.expires_at: no sign-in after it
--     (NULL: no expiry, for the owner's own testing accounts); users.guest_for: 'internal' (the owner) or a note (who it was shared with).
ALTER TABLE orgs ADD COLUMN demo TEXT;
ALTER TABLE orgs ADD COLUMN demo_package TEXT;
ALTER TABLE orgs ADD COLUMN demo_template TEXT;
ALTER TABLE users ADD COLUMN guest_label TEXT;
ALTER TABLE users ADD COLUMN guest_for TEXT;
ALTER TABLE users ADD COLUMN expires_at TEXT;
-- A voucher's code is shown to the owner once; only its SHA-256 is stored. hint = the package prefix and last four characters, so the
-- owner can tell vouchers apart. product = the one package (or Monitor plan, or quoted service) it pays for.
CREATE TABLE IF NOT EXISTS vouchers (
  id TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL UNIQUE,
  hint TEXT NOT NULL,
  label TEXT NOT NULL,
  product TEXT NOT NULL,
  max_uses INTEGER NOT NULL DEFAULT 1,
  uses INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  revoked_at TEXT,
  note TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS voucher_redemptions (
  id TEXT PRIMARY KEY,
  voucher_id TEXT NOT NULL REFERENCES vouchers(id),
  org_id TEXT NOT NULL,
  user_id TEXT,
  order_id TEXT,
  case_id TEXT,
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS voucher_redemptions_v ON voucher_redemptions(voucher_id);
