# History V2: implementation plan (Round 7, 30 Nov 2026). NOT IMPLEMENTED.

**Status:** planning only. Owner decision 2 (Round 7): "History V2 design is approved in principle for implementation planning,
but not yet for production implementation." Nothing in the engine, the V1 format or any test has been changed. This plan builds on
`HISTORY-V2-DESIGN.md` and keeps the first version (**V2.0**) as small as I believe is useful.

## 1. Scope of V2.0

| In V2.0 | Deferred (V2.1 or later) |
|---|---|
| per-upload signal snapshot: `Active_YN`, allocation, open-order quantity, missing-data count, which columns existed | customer forecasts beyond the next month; open-order due months; unit cost history |
| customer status statements with effective dates, source and audit trail | any user-interface editing of statements (V2.0 imports a file only) |
| exports in T7's `--status-history` and `--truth` formats | any use of statuses in a calculation (owner decision 5) |
| upgrade of V1 files on capture | downgrade to V1 |

## 2. Minimum data structure

V2.0 changes `version` to 2 and adds exactly two things to the V1 file. Every V1 field and rule is unchanged.

**A. `signals` inside each new snapshot** (arrays in the snapshot's `products` order; `null` = not available, never zero):

```json
"signals": {
  "columnsPresent": { "Active_YN": true, "Allocated_Qty": true, "Forecast_Units": true, "ProductionOrders": false },
  "activeYN":     ["Y", "N", null],
  "forecastNext": [40, null, null],
  "allocatedQty": [25, 0, null],
  "openOrderQty": [0, 120, null],
  "noDataMonths": [0, 0, 3]
}
```

- **Six fields.**
  - `activeYN` is the uploaded text, trimmed and upper-cased; other values (for example "Yes") are kept as written, not mapped.
  - `openOrderQty` sums production orders whose status is not complete, closed or cancelled and that are due on or after the
    boundary. This is the T7 rule, so both read the data the same way.
- `contentHash` (V1 rule) now covers `signals`.
- No identity change is needed: the sheets these come from are already in `identity.inputFp`.

**B. `statusEvents` per dataset** (append-only columns, like V1 `evaluations`):

| Column | Required | Meaning |
|---|---|---|
| `eventId` | yes | hash of the event content + position |
| `product` | yes | product identifier |
| `status` | yes | `active`, `paused`, `discontinued` or `unknown` |
| `effectiveMonth` | yes | YYYY-MM from which the statement applies |
| `lastIntendedSaleMonth` | for discontinued | YYYY-MM |
| `pauseStartMonth`, `expectedReturnMonth` | optional, for paused | YYYY-MM |
| `source` | yes | who said it: a **role** is recommended (see §6) |
| `statedOn` | yes | date the customer made the statement |
| `recordedAt`, `recordedBy` | yes | when it was entered, and a local label for who entered it (not an account identity) |
| `method` | yes | `truth-file` in V2.0 |
| `inputFp` | yes | SHA-256 of the imported file |
| `reason` | optional | free text, kept short |
| `supersedes`, `supersededBy` | yes (null allowed) | audit chain |

## 3. Status history and effective dates

- **A product's status at month M** is taken from its events that have not been superseded. Among those with
  `effectiveMonth` ≤ M, the latest by `effectiveMonth` wins, then by `statedOn`, then by `recordedAt`.
- **No event** means `unknown` (not active). This matches T7, where unknown stays on Stage 1.
- **Status changes over time** are separate events. For example, paused from 2026-03 and discontinued from 2026-09 is two events;
  both stay.
- **A future `effectiveMonth`** is stored and applies from that month. It is shown as "scheduled", never applied early.

## 4. Conflicting or outdated information

The rule throughout: **detect and report; never resolve automatically.** Each case is derived when the file is read; nothing extra
is stored.

| Situation | Handling |
|---|---|
| statement says discontinued, `Active_YN` = Y in the latest upload (or the reverse) | reported as a **conflict** with both values and dates |
| statement says discontinued, but there is a forward signal (forecast, allocation or open order) | **conflict** (as T7) |
| no statement re-confirmed for 12 months while signals changed since | **"unconfirmed since <date>"** flag. The statement stays in force; it does not expire. |
| two statements for the same product and month from different sources | both kept. The precedence of §3 decides the current status, and the other is reported as a **competing statement**. |
| an `Active_YN` change between uploads | derived as a signal change: "Y → N between the 2027-01 and 2027-02 uploads". Not stored. |
| rows stopped (`noDataMonths` > 0) and status `active` | reported for review. Missing data is never read as discontinued (owner rule). |

## 5. Customer corrections and audit history

- **A correction is a new event**, whose `supersedes` points to the old one; the old one's `supersededBy` is filled. Nothing is
  edited or deleted.
- **A retraction** is a new event with status `unknown` and the reason "retracted", superseding the old one.
- **Re-importing the same truth file** (same `inputFp`, same rows) adds nothing. A changed file adds only the rows that differ, as
  superseding events.
- **The full chain is always readable.** "Show history for product X" lists every event in order with its source.

## 6. Retention and privacy

- **The file stays with the customer** (V1 §2): it is downloaded and reloaded, and never enters the repository.
- **Personal data.** `source` and `recordedBy` may name people. The import screen should recommend roles ("sales director"), not
  names. No other personal data is collected, and no file contents are stored, only their hashes.
- **Redaction.** If a person asks to be removed, a redaction operation replaces the text of `source` / `recordedBy` with
  "[redacted]" in every event and appends a redaction record (date, count). The integrity check then verifies against the
  post-redaction hash, recorded with the redaction. This is the one permitted in-place change, and it needs your approval as a rule.
- **Retention.**
  - `statusEvents` are small and kept in full.
  - `signals` follow V1 rule 14: the latest 12 boundaries in full.
  - Archived snapshots keep `activeYN`, `allocatedQty`, `openOrderQty` and `noDataMonths` (about 4 values per product) and drop
    `forecastNext` and `columnsPresent`.
- **Size** (estimate, not measured): 5,000 products × 6 values × 12 uploads is about 360,000 values a year, of the same order as
  V1's forecast arrays.

## 7. Migration and backward compatibility

| Case | Behaviour |
|---|---|
| a V1 file loaded by the V2 build | accepted. Read as V2 with empty `statusEvents` and no `signals` on old snapshots ("not recorded", never inferred). |
| the first V2 capture into a V1 file | the file becomes `version: 2`. Old snapshots and their `contentHash` are untouched. |
| a V2 file loaded by today's (V1) build | **rejected**: the V1 import accepts only version 1 (`engine-api.js` line 253). Users must not mix builds; the release note must say so. |
| evaluations, reports, archive | unchanged. They ignore the new blocks. |

## 8. Tests required before implementation (acceptance)

1. A V1 file, including one with archived records, loads, verifies and evaluates **identically** under the V2 build. The existing
   `test-stage3c-history.js` passes unchanged (39/39).
2. A V2 round trip (capture, download gzip, reload) verifies every hash. `contentHash` changes if any `signals` value is altered.
3. `signals` are read correctly from hand-built workbooks:
   - blank `Active_YN` → `null`;
   - an absent column → `columnsPresent` false;
   - "Yes" is kept as written;
   - completed, cancelled and past-due orders are excluded;
   - `noDataMonths` equals the Round 5 warning count.
4. Status precedence (§3), including future effective months, and "no event = unknown".
5. Conflicts and stale flags (§4) are each reported, and **never** change a status.
6. Corrections, retraction and re-import (§5): append-only, no duplicates, full chain readable.
7. Sources marked synthetic (`synthetic`, `self-test`, `constructed`) are refused, as in T7.
8. Redaction (§6), if approved: text replaced, record appended, file still verifies.
9. Exports reproduce T7's input formats exactly; T7 v3.2 reads them with no problems reported.
10. Retention: archived snapshots keep the four signal fields; nothing else changes in archiving.
11. A capture at 5,000 × 36 stays within the Phase 2 performance criterion (whole analysis ≤ 2 s; capture measured separately).
12. Nothing approved changes: the T6 equivalence stays 25/25, and the full suite has no new failures.

## 9. Work order (each step reviewable on its own)

1. **Specification.** `FORECAST_HISTORY_SPEC` V2 text, or an amendment H2: your approval.
2. **Engine format.** Read V1 and V2; capture writes `signals`; `contentHash`; tests 1–3, 10.
3. **Status events.** Import from the T7 truth-file format; precedence; conflicts; corrections; tests 4–7.
4. **Exports for T7.** Test 9.
5. **Preview UI.** Import statuses, view the history of one product, download. It stays hidden behind `scie.preview3c`.
6. **Optional redaction**, if approved; test 8.

## 10. Approvals needed before step 2

1. The format change to `version: 2` with the blocks above, and the specification route (V2 document or amendment H2).
2. The redaction rule (§6), or a decision to leave it out of V2.0.
3. Registration of the new tests as protected tests, when they exist.
