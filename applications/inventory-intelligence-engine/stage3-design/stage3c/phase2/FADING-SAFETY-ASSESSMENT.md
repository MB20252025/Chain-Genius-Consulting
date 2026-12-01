# Fading Stage 1 safety assessment (round 4, 29 Nov 2026)

**Status:**
- All scenarios are **synthetic**, run through the implemented engine (shadow only).
- **New registered test:** `tests/test-stage3c-fading-safety.js`, 49 checks, two time zones, PENDING.
- No production code was changed.

## 1. What was tested

**13 hand-built 36-month demand shapes**, each run through the full engine at every monthly cut from 25 to 36 months. Half of them
hold no stock, so the order suggestion is exercised.

**Four invariants checked at every cut, for every product:**
1. a suspected product is protected by Stage 1;
2. a product that is not suspected is untouched;
3. `Active_YN` = N changes nothing;
4. the customer-facing rows are unchanged.

**Result: 49 passed, 0 failed** (UTC and America/New_York).

| # | Shape | Segment at cuts 25–36 (S Fast & steady, O Occasional, F suspected Fading) | Protected while suspected? |
|---|---|---|---|
| 1 | seasonal, Jun–Aug zero | OOOOOOOOOOOO | never suspected (Occasional policy) |
| 2 | intermittent (every 3rd month) | OOOOOOOOOOOO | never suspected |
| 3 | lumpy (irregular large orders) | OOOOOOOOOOOO | never suspected |
| 4 | sparse (2 units every 4 months) | OOOOOOOOOOOO | never suspected |
| 5 | returning after 6 zero months | SSSSFFFOOOOO | yes; after the return it is Occasional, so it keeps a buffer |
| 6 | returning after 9 zero months | SSFFFFFFOOOO | yes; the same |
| 7 | residual sales after a collapse (to 6%) | SSSSFFFFFFFF | yes, for the whole window |
| 8 | fade to zero | SSSSSSFFFFFF | yes |
| 9 | missing months in the middle | SSSSSSSSSSSS | never suspected (blank months are skipped) |
| 10 | missing months at the end (no rows) | SSSSSSSSSSSS | **never suspected**: see weakness W1 |
| 11 | zeros, then missing months | SSSSSSFFFFFF | yes |
| 12 | a single sale after zeros | SSSSFFFFFFOO | yes; a single sale does not end the state (collapse route) |
| 13 | long off-season (Nov–Apr zero) | OOOOOFOOOOOO | yes, for the one suspected month |

**Uncertain products remain protected by Stage 1.**
- At every one of the 36 suspected product-cuts:
  - ROP ≥ approved ROP;
  - SS ≥ approved SS;
  - ROP = lead-time demand + SS;
  - the policy is "reorder point";
  - an order was suggested whenever the position was at or below ROP (18 such cuts).
- No suspected product was run down.
- Every non-suspected product was byte-identical with Stage 1 on and off.

**Changing customer statuses:**
- Setting `Active_YN` = N on every product changes no shadow result (by design: customer status is not used yet).
- So a product the customer has marked discontinued is still protected like any other suspected product. That costs stock (T4 (a))
  but cannot cause a stock-out.
- The T7 v2 framework measures what an `Active_YN` rule *would* do, including stale flags (its self-test shows one paused product
  wrongly called discontinued, and one conflict kept on Stage 1).

## 2. Weaknesses found

| # | Weakness | Evidence | Risk | Proposed improvement (none implemented) |
|---|---|---|---|---|
| W1 | **A product whose rows stop arriving is never suspected.** Blank months are skipped, not counted as zero, so it stays on its full approved and shadow policy. | Scenario 10; the profile marks it `reliability: caution` (`missLast6` > 1), but there is no Fading review flag | not under-protection; possible excess and no review prompt | in the review list, show "no data for *n* months" next to the existing caution marker. A wording-only change, for approval. |
| W2 | **A stock-out "event" count can rise while service improves.** One lumpy group at 60 days: 1.6 against 1.5 events per product-year, yet +0.08 points of demand served. | `round4/t4-rootcause-lt60.json` | misleading comparisons (the likely source of the small negative "stock-outs avoided" values (−3, −4) in the 60-day commercial table; not verified product by product) | use **demand served and units not served** as the primary service measures; events only as secondary. Done in T7 v2. |
| W3 | **The suspected state switches.** Returning, residual and long-off-season products move between Fading and Occasional or Fast & steady. | scenarios 5, 6, 12, 13; v3 §7 (6–20% ROP jumps) | churn in the review list | smoothing, recorded as a later improvement (it would change detection; needs approval) |
| W4 | **Stage 1 orders stock for discontinued products with no demand** (the T4 (a) mechanism) | `T4A-ROOT-CAUSE.md` | excess stock, not stock-outs | only customer status can safely remove it. Measure in T7 v2 before proposing. |
| W5 | **Snapshot-only signals.** `Active_YN`, `Allocated_Qty` and open orders exist only for the latest upload, and the history V1 format does not store them. | T7 v2 design | a classification cannot be audited over time | store the status signals in the History V2 format (already approved as a future task) |
| W6 | **Routine allocations could mark every product as "wanted".** The library copies Northstar's non-zero `Allocated_Qty` onto every product. | T7 v2 self-test | a false "paused" signal on real data | the T7 signal audit reports how often each signal appears on *active* products. Ignore any signal that is common there. |

## 3. Conclusion

- **No safety failure was found.** Every suspected product, including uncertain, returning, residual and seasonal ones, is
  protected at least to the approved level.
- **The weaknesses are about excess stock, data gaps and review-list noise, not under-protection.**
- **W1 and W2 are the cheapest to address.** W2 is already addressed in T7 v2. W1 is a wording proposal for your approval.
