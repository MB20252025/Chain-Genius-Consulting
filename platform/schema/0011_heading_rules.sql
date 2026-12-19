-- Heading rules (19 Dec 2026): a customer heading the owner has taught SCIE, e.g. "Qty Free" -> Inventory.On_Hand_Qty.
-- They only SUGGEST a match (never more than Likely, the customer still accepts) and never change a saved mapping.
CREATE TABLE heading_rules (
  id TEXT PRIMARY KEY,
  heading TEXT NOT NULL,           -- as the owner typed it; compared by meaning (case, spaces, units and currency words ignored)
  sheet TEXT NOT NULL,             -- SCIE sheet, e.g. Inventory
  field TEXT NOT NULL,             -- SCIE field, e.g. On_Hand_Qty
  note TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL, created_at TEXT NOT NULL, changed_at TEXT
);
