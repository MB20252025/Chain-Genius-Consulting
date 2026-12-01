# Forecast-history specification, version 2

**Status:** written and implemented 30 Nov 2026 under the owner's Round 8 authority ("History V2 — design and implement").

**Relationship to version 1.**
- `FORECAST_HISTORY_SPEC.md` (version 1, frozen 28 Nov 2026) stays unchanged and **remains in force for every V1 field and rule**,
  as amended by H1 (`FORECAST_HISTORY_SPEC-AMENDMENT-H1.md`).
- Version 2 only **adds** to it.
- Shadow / preview only: nothing in version 2 is used by any calculation, and customer statuses drive no policy (owner decision 5,
  Round 5).

## 1. Principles

1. **Additive.** A version-2 file is a version-1 file plus:
   - `version: 2`;
   - a `compat` header;
   - a `migration` record when it was upgraded;
   - a `v2` block in each dataset.

   No V1 field, rule or hash changes meaning.
2. **Separately hashed.** The V2 blocks carry their own hashes, so removing them always leaves a valid V1 file (§6, recovery).
3. **Recorded, never inferred.** Signals are stored as uploaded. Statuses are stored only as the customer stated them. Nothing is
   derived from demand.
4. **`null` = not available, never zero** (as V1, and as amendments A2/H1).
5. **Append-only.** Corrections are new records that supersede; nothing is edited or deleted.
6. **No personal data in the first version.** The status log holds no free text at all: sources are roles from a fixed list, and
   reasons are codes. Files stay with the customer and never enter the repository (V1 §2).

## 2. File header

```json
{ "format": "scie-forecast-history", "version": 2,
  "compat": { "format": 2, "readableBy": "SCIE v0.7 (History V2 build, 30 Nov 2026) or later",
              "olderVersions": "refuse this file; use history.toV1 to make a copy they can read", "v1Fields": "unchanged" },
  "migration": { "from": 1, "to": 2, "at": "<ISO time>", "v1CanonicalHash": "<SHA-256 of the canonical V1 file before upgrade>" },
  "createdBy": { "...": "as V1" }, "datasets": { "<datasetId>": { "...V1 fields...": "...", "v2": { } } } }
```

## 3. Block A: signal snapshots (`v2.signals`, one entry per captured upload)

```json
{ "snapshotId": "<the V1 snapshot of the same upload>", "boundary": "2026-04", "recordedAt": "<ISO>", "version": "hv2-signals-1",
  "products": ["SKU1", "..."],
  "columnsPresent": { "Active_YN": true, "Forecast_Units": true, "Allocated_Qty": true, "ProductionOrders": true },
  "activeYN": ["Y", "N", null], "forecastLast": [44, null], "forecastNext": [null, null],
  "allocatedQty": [30, 0], "openOrderQty": [120, 0], "noDataMonths": [0, 3], "unitCost": [4.2, 11],
  "signalsHash": "<SHA-256 of the canonical entry without signalsHash>" }
```

- **`activeYN`:** the uploaded text, trimmed and upper-cased, at most 12 characters. Blank → `null`. Values other than Y/N are kept
  as written.
- **`forecastLast` / `forecastNext`:** the customer's `Forecast_Units` for the boundary month and the month after; `null` when
  absent.
- **`allocatedQty`:** the engine's parsed `Allocated_Qty`.
- **`openOrderQty`:** production orders not complete, closed or cancelled, due on or after the boundary (the T7 rule).
- **`noDataMonths`:** the Round 5 missing-data count.
- **`unitCost`:** the engine's unit cost.
- **Months** of sheet dates use the engine's own rule (plus 12 hours, then the UTC month), so every time zone agrees.
- **Recording:** an entry is recorded by `history.v2.recordSignals(file)` after `history.capture(file)`. A second call for the same
  upload adds nothing.
- **Upgrade:** recording signals upgrades a V1 file to V2 (§6). Capture alone leaves a V1 file at version 1, so the V1 behaviour
  is unchanged.

## 4. Block B: customer status log (`v2.statusEvents`, append-only columns)

`eventId, product, status, effectiveMonth, lastIntendedSaleMonth, pauseStartMonth, expectedReturnMonth, sourceRole, reasonCode,
statedOn, recordedAt, method, inputFp, supersedes, supersededBy, eventHash, chain` (+ `v2.statusChainHead`, `v2.log`).

**Import:** `history.v2.importStatuses(file, csv)`.

| Part | Rule |
|---|---|
| Required columns | `product, status, effective_month, stated_on, source_role` |
| Optional columns | `last_intended_sale_month, pause_start_month, expected_return_month, reason_code, supersedes` |
| Any other column | refused, so no free text and no names can enter |
| `status` | `active`, `paused`, `discontinued` or `unknown` |
| `source_role` | `sales`, `customer-service`, `operations`, `planning`, `supply-chain`, `finance`, `management`, `product-management`, `customer-system` or `other-role` |
| `reason_code` | blank, `end-of-life`, `replaced`, `seasonal`, `supply-issue`, `demand-pause`, `customer-request`, `correction` or `other` |
| Months | YYYY-MM |
| `stated_on` | a date, not in the future |
| Products | must be in the workbook |
| Discontinued | needs `last_intended_sale_month` |
| All or nothing | one invalid row refuses the file, with row numbers |
| Duplicates | an identical live statement is not added again |
| Integrity | `eventHash` covers every field except `supersededBy`; `chain[i] = SHA-256(chain[i−1] + eventHash[i])`; the last link is `statusChainHead`. A changed, removed or reordered statement, or an inconsistent supersession, is detected. |

**Status at month M** (`statusAt`):
- Take the non-superseded statements with `effectiveMonth` ≤ M. The latest effective month applies.
- **Two different statuses with the same effective month are a `conflict`.** They are reported with both statements and **never
  resolved automatically**.
- No statement → `unknown`. A statement effective later → `unknown` ("scheduled").
- A log that does not verify gives an error, not a status.

**Corrections:** a row with `supersedes = <eventId>` (`reason_code` `correction` recommended). The original is kept. An event can
be superseded once.

**Review** (`review`, advisory). It flags:
- conflicting statements;
- a statement against `Active_YN` (discontinued vs Y; active or paused vs N);
- discontinued with a forward signal;
- active with missing data;
- a statement older than 12 months ("not re-confirmed", noting whether `Active_YN` changed since).

**Flags never change a status.**

## 5. Exports for T7 (`exportFor`)

| Export | Content |
|---|---|
| `status-history` | `sku, month, active_yn, forecast_units, allocated_qty, open_po_qty`: one row per product and verified signal snapshot (the `--status-history` format) |
| `truth` | the T7 truth format, from each product's current statement. Source is `customer statement (<role>)`. Conflicts and products without a statement are left out and listed. |

## 6. Versions, migration and recovery

| Case | Behaviour |
|---|---|
| a V1 file read by this version | accepted and verified exactly as before |
| first V2 write (signals or statuses) into a V1 file | upgraded in place: `version` 2, `compat`, `migration` with the canonical hash of the V1 file before the upgrade. V1 content unchanged. |
| recovery: `history.v2.toV1(file)` | a copy without the V2 blocks, at version 1. It verifies as V1 and, if no V1 data was added since the upgrade, its canonical hash equals `migration.v1CanonicalHash`. The V2 file is not changed. The preview offers it as "Download a copy for older SCIE versions". |
| a V2 file read by an **older** SCIE (Tag-8 engine and earlier) | **refused** with "not a forecast history file made by this tool (format/version)". It cannot be loaded, so it cannot be overwritten. Tested against the Tag-8 engine read from git. |
| a file with a **higher** version (3+) read by this version | refused: "made by a newer SCIE version (history format N…). It was not loaded and your current history is unchanged." |
| a damaged V2 file (no `compat`, malformed V2 columns or signals) | refused with the reason |
| V2 records that do not verify | reported on load; unverified signals are left out of exports; statuses are not reported from an unverified log |

## 7. Retention

- V1 rule 14 applies unchanged to V1 snapshots.
- V2 signal entries and status statements are small and are **kept in full**; V2.0 has no V2 archiving.
- An archived V1 snapshot's signal entry keeps its `snapshotId` link.

## 8. Tests

`tests/test-stage3c-history-v2.js` (registered). It covers:
- V1 readability and an unchanged V1 path;
- the additive upgrade with a byte-identical V1 part;
- recovery equal to the original;
- the older (Tag-8) engine refusing V2 and reading the recovery copy;
- newer-version and damaged-file refusals;
- signal reading in five time zones;
- tamper detection;
- the status log: roles only, all-or-nothing, duplicates, effective months, conflicts, corrections, outdated statements, chain
  integrity;
- the exports.

`tests/test-stage3c-history.js` (V1) passes unchanged.
