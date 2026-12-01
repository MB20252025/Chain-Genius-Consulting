# History V2: design proposal (Round 6, 30 Nov 2026). NOT IMPLEMENTED.

**Status:** a proposal for your approval. Nothing in the engine, the History V1 format (`FORECAST_HISTORY_SPEC.md`, frozen
28 Nov 2026) or any test has been changed for it.

**Purpose:** keep the minimum needed to:
1. record **customer status changes** (active / paused / discontinued / unknown), who stated them and when;
2. keep the **signal history** (`Active_YN`, forecasts, allocations, open orders) upload by upload, so T7 can measure
   classification delay, switching and stale flags on real data (W5);
3. keep **provenance**: where every value came from, and that it has not been altered.

## 1. Principles

- **Additive to V1.** Every V1 field and rule stays. A V2 file is a V1 file plus two blocks. Reading a V1 file in V2 gives empty
  blocks; nothing is invented for the past.
- **Recorded, never inferred.** Signals are stored as uploaded. Statuses are stored only as the customer stated them. Nothing is
  derived from demand (owner decision 5: `Active_YN` drives no policy).
- **`null` = not available, never zero.** This is the same rule as V1, and the same as the Round 6 missing-data rule.
- **Append-only.** A correction is a new record that supersedes the old one, as V1 evaluations do. Nothing is edited or deleted
  except by the V1 archive rule.
- **The file stays with the customer** (V1 §2). It never enters the repository.

## 2. Block A: signals per snapshot (inside each V1 snapshot, compact arrays in `products` order)

```json
"signals": {
  "columnsPresent": { "Active_YN": true, "Forecast_Units": true, "Allocated_Qty": true, "ProductionOrders": true },
  "activeYN":        ["Y", "N", null],          // the uploaded text, trimmed and upper-cased; null = blank or no row
  "forecastUnits":   [[40, 40, null, null], ...],// the customer's Forecast_Units for boundary+1..+4 where supplied
  "allocatedQty":    [25, 0, null],
  "openOrderQty":    [0, 120, null],            // open production orders due on or after the boundary
  "openOrderDue":    [null, "2027-02", null],   // the earliest due month of those orders
  "noDataMonths":    [0, 0, 3],                 // the Round 5/6 missing-data count
  "unitCost":        [4.2, 11.0, null],
  "productionOrderStatusValues": ["Open", "Firm", "Complete"]
}
```

- **`columnsPresent`** distinguishes "the column was absent" from "the value was blank".
- **No new identity element.** V1 already fingerprints the Products, Inventory, Demand History and Production Orders sheets in
  `identity.inputFp`. A changed signal therefore already gives a different snapshot.
- **Signal changes are not stored.** They are derived when read, by comparing consecutive snapshots of the same dataset (for
  example "`Active_YN` Y → N between the 2027-01 and 2027-02 uploads"). Storing them would duplicate data and could drift.

## 3. Block B: customer status statements (per dataset, append-only columns as V1 `evaluations`)

```json
"statusEvents": {
  "eventId": [...], "product": [...],
  "status": ["active|paused|discontinued|unknown", ...],
  "effectiveMonth": [...], "lastIntendedSaleMonth": [...], "pauseStartMonth": [...], "expectedReturnMonth": [...],
  "reason": [...], "source": [...], "statedOn": [...],
  "recordedAt": [...], "recordedBy": [...],          // the SCIE user who entered or imported it
  "method": ["truth-file|manual", ...], "inputFp": [...],   // fingerprint of the truth file it came from, if any
  "supersedes": [...], "supersededBy": [...]
}
```

- **The same fields as the T7 truth file.** The template (`t7-evaluate.js --template`) and loader can read and write this block,
  so a customer's statements are entered once and kept.
- **`source` is required and free text** (a role or a named person). As in T7, a source containing "synthetic", "self-test" or
  "constructed" is refused.
- **A statement's history is preserved.** A product that was paused and later discontinued has two events. Its current status is
  the latest event that has not been superseded.

## 4. Provenance

| What | Where |
|---|---|
| which workbook supplied each signal | V1 `identity.inputFp` per sheet (unchanged) |
| when it was uploaded; the engine and app version | V1 `createdAt`, `identity.engine`, `createdBy` (unchanged) |
| that a snapshot was not altered | V1 `contentHash`, now covering the `signals` block |
| who stated a status, when, from which file | `statusEvents`: `source`, `statedOn`, `recordedBy`, `recordedAt`, `inputFp` |
| corrections | `supersedes` / `supersededBy`; the original is kept |

## 5. What T7 gets from it

- **`--status-history`:** one row per product and snapshot month, from Block A (`sku, month, active_yn, forecast_units,
  allocated_qty, open_po_qty`). This is the format T7 v3 already reads.
- **`--truth`:** from Block B (the latest unsuperseded event per product, with its dates).
- **Measurable once 12 or more monthly snapshots exist:**
  - how long after a customer statement `Active_YN` changes (flag delay);
  - stale flags;
  - classification switching;
  - forward signals on quiet products, month by month.

## 6. Size (an estimate, not measured)

Block A adds about 9 values per product per snapshot. At 5,000 products and 12 snapshots a year, that is about 540,000 values, a
few MB of JSON a year before gzip. This is of the same order as V1's 12-month forecast arrays, so the V1 retention and archive rule (§4 rule 14)
would cover it. Block B grows only with customer statements.

## 7. Not included (deliberately)

- Any use of statuses or signals in calculations, including the T7 status rule (owner decision 5).
- Smoothing of the suspected state (`SUSPECTED-STATE-SWITCHING.md`; still unimplemented).
- Storing whole workbooks or any file contents. Only values, fingerprints and the statements themselves are kept.

## 8. Approval needed before implementation

1. The format change: `version: 2`, Blocks A and B.
2. An amendment to the frozen `FORECAST_HISTORY_SPEC.md`, or a separate V2 specification.
3. Tests:
   - a V1 file reads unchanged;
   - V2 round-trips;
   - append-only supersession for status events;
   - signal changes are derived correctly;
   - sources marked synthetic are refused;
   - `contentHash` covers Block A.
