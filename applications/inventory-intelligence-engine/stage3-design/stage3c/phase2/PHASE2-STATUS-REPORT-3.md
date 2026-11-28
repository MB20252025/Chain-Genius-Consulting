# Stage 3C: status after "SCIE – Implementation Instructions" (28 Nov 2026)

All figures come from synthetic data and are relative evidence only. **Physical Android testing** and **real-data validation**
are still waiting on the owner. Nothing in this report claims either.

Status words follow `../STAGE3C-CHECKLIST.md`: implemented, tested, verified (independently re-checked by a separate means),
awaiting physical testing, awaiting real data.

## 1. Tag-8 preparation: done (commit pushed; the tag is the owner's step)

**State checked.** `development/v0.7` was at `4bcca38`, equal to the remote. The working tree matched my last report: 9 modified
files plus the new Stage 3C files. No other changes.

**Verification before the commit:**

| Check | Result |
|---|---|
| Full tier, in a throwaway copy identical to the working tree | **66 tests passed (+ pre-flight) of 73**. One FAIL: check-control, the expected signal for the approved P-009 protected-line change. 4 BLOCKED and 2 REDUCED are unchanged historical limitations. 0 ERROR. |
| Tag-7 engine against the working tree | **24/24 workbooks identical**. |
| Protected checksum lines | The only changed line is `tests/test-h2-level-shift-spec.js` (approved). No line was removed. |
| Frozen documents | Checksums OK before and after the commit. |

**Commit `edf4ed7`** was pushed to `development/v0.7`. `main` is unchanged (`8117c72`). There was no merge, no tag and no
deployment.

**CI run 46173657767** stopped at the guard. The only FAIL is the same approved protected-line change, and the guard lists every
new or raised count as PENDING. So, as with Tag-7, CI will stay red until you create Tag-8 on `edf4ed7`.

## 2. Phase 2 work since the commit (uncommitted)

**Demand-served reorder points and safety stock (M2.1): implemented, tested, verified.**

- **Regular products.** Safety stock = the larger of:
  - the cycle-service buffer (z × measured error);
  - the buffer from the normal loss function, which keeps expected shortages within 5% of each order.

  The demand-served formula alone under-protected: on the replay, demand served fell from 95.6% to 90.9% for Fast & steady
  products. The cycle buffer is therefore kept as a floor.
- **Sparse demand.** Willemain bootstrap, which can produce lead-time totals above anything recorded so far.
- **Variable demand.** Empirical lead-time windows (Porras–Dekker), used as a floor.
- **Verification.** 20 of 20 items reproduced by hand, using this repository's own independent arithmetic (Simpson-rule loss
  function, own bootstrap): `MANUAL-20-REPRODUCTIONS.md`.

**Other Phase 2 items now implemented and tested:**

- blended lead-time spread for raw materials, preceded by a characterisation test of today's spread (14 checks);
- raw-material shadow policies with minimum order quantity;
- optional Products columns: `Minimum_Order_Qty`, `Pack_Size`, `Launch_Month`, `Launch_Expected_Monthly_Demand`,
  `Launch_Ramp_Profile`. They change no approved figure and raise no data-quality message;
- review period;
- ranking by money;
- a hidden **Stage 3C preview** on Reorder policy (switched on only by `scie.preview3c = '1'`): evidence cards, cash and
  working-capital view, service what-if (90/95/98/99%), and forecast history (add, download as gzip, upload, verify);
- forecast-history size and performance tests;
- inventory-consequence measures: stock-out days, average stock £, hindsight excess £, orders and purchases. These come with
  lead-time-uncertainty and supplier-minimum scenarios.

## 3. A1 results: shadow against approved

Held-out library; months 25–36 replayed day by day; targets 90/95/98/99/99.5%.

| Segment | 30-day lead time | 60-day lead time |
|---|---|---|
| Fast & steady (315) | Stock ratio at equal demand served 0.964; **non-inferior**. Stock-outs per product-year 1.78 vs 1.65: **"no more stock-outs" not met**. | 0.952; **non-inferior**. Stock-outs 1.78 vs 1.92. |
| Variable (45) | Shadow serves 94.3% vs 87.7% at the 95% setting, but with about 50% more stock. Approved never reaches 95%, so the stock ratio **cannot be measured: A1 not met**. | Ratio 0.966 (0.892–1.087): **inconclusive. A1 not met.** |
| Occasional (76) | Serves 88.3% vs 82.9%. Neither reaches 95% even at the 99.5% setting: **A1 not met**. | 90.7% vs 85.0%; **not met**. |

**Why Occasional cannot reach 95%.** For lumpy products, the 12 replayed months contain larger orders than the 24 training months
(for example, an average of 2.5 a month in training against 134 units in the replay year). Lost sales on such lumps cannot be
prevented at reasonable stock from 24 months of history. This is a data limitation, not a measurement one.

**Recommendation (owner decision):** for Occasional products, follow the roadmap's own segment defaults and set a **90%** target,
reporting it as a separate A1 criterion.

**Lead-time uncertainty** (30% coefficient of variation) and **supplier minimums** (2 months of demand) widen the same pattern.
Shadow serves more demand on Variable and Occasional products, with more stock; Fast & steady is close to approved
(`inventory-eval-v3-*.json`).

## 4. Performance: results identical to Tag-7, 24 of 24 workbooks (including the integrity report)

The test file is the 5,000-product × 36-month workbook. Chrome's CPU was slowed 4 times (the phone proxy, in this session). The
baseline is commit `edf4ed7`, measured in the same session.

| Change, cumulative | Import (s) | Longest blocked screen |
|---|---|---|
| Baseline `edf4ed7` | **50.2–54.2** | the whole import (about 50 s) |
| + one sheet conversion per upload; month grouping; faster duplicate keys | 38.3–38.9 | — |
| + no formatted cell text or HTML | 37.6–38.0 | — |
| + conversion shared with the integrity check; header row only | 32.2–33.0 | — |
| + compact (dense) sheet storage | 25.7–26.0 | — |
| + rows shared between analyses (the engine never writes to them; enforced by a test) | **24.5–26.0** | — |
| + analysis run in steps, with progress and cancel (read on the page) | 25.1–26.7 | 8.3–9.0 s |
| + Web Worker for reading | 19.6–21.5\* | **4.0–4.4 s** |

**Against the same-session baseline: −52% (target met).** Against the figure reported earlier (43–49 s, an earlier and faster
session), the on-page path is −41% to −49%. That is borderline: the machine was measurably slower today.

\* The worker figures are optimistic: Chrome's CPU slowdown appears to apply to the page, not to the worker thread. The worker's
reliable benefit is responsiveness: the longest frozen-screen period fell from the whole import to about 4 s.

**Still not met:** the 2-second whole-analysis target. Each upload runs three analyses, each taking 3–5 s with 4× slowdown.

## 5. Forecasting

**Candidates evaluated:**

- Croston, SBA, TSB;
- simple exponential smoothing (weights 0.2 and 0.5);
- damped-trend Holt;
- the approved methods.

**Selection v3 rules.** An alternative replaces the approved method only if all of these hold:

1. its lead-time error is at least 10% lower over 4 or more origins;
2. it is also lower over the last 3 origins;
3. the product has no seasonal or level-shift flag;
4. there has been no recent change in level of more than 30%;
5. the product is not lumpy.

**Regression protection, checked on three seeds (including two not used for tuning):**

| Pattern | Previous | v3 by seed: 20261205 / 20261212 / 20261128 | Bound |
|---|---|---|---|
| Lumpy | +1.6% | +1.6% / −1.0% / −0.4% | ≤ +1.6% ✓ |
| Shift up | +4.0% | −1.3% / −0.7% / +0.3% | ✓ |
| Shift down | +10.7% | −0.9% / +0.1% / +2.9% | ✓ |
| Intermittent | — | −6.9% / −7.3% / −7.1% | |
| All patterns | — | −2.3% / −2.0% / −2.8% | |

**Honest reading.** Lumpy (+1.6%, seed 20261205) and shift down (+2.9%, seed 20261128) are still slightly worse than the approved
method on one seed each. Both are within the bounds you set. **Everything stays shadow-only.**

**Launch-plan columns** are implemented: launch month, expected monthly demand, and an optional ramp-up profile. Product-family
analogies and life-cycle curves were researched, not built, because synthetic data cannot validate them.

## 6. Research note

`WHOLE-BUSINESS-INTELLIGENCE-NOTE.md`.

- **Shortlist:** purchasing-budget spend plan; supplier exposure map; BOM root cause; scenario costs; warehouse capacity check.
- **Not yet:** multi-echelon optimisation; DDMRP buffer placement; financing models; machine-learning models; ERP write-back.

## 7. Tests on the current working tree

| Check | Result |
|---|---|
| Full tier (throwaway copy, all time zones, full 1,000-call wrapper) | **68 tests passed (+ pre-flight) of 75.** One FAIL: check-control, the same approved P-009 line, which clears at Tag-8. 4 BLOCKED and 2 REDUCED are the unchanged historical limitations. 0 ERROR. |
| Tag-7 against the working tree, default time zone | **24/24 identical** (23 fixtures plus the 5,000-product workbook; results and integrity report). |
| The same in Asia/Kolkata and America/Los_Angeles | **23/23 identical** (fixtures only; the 5,000-product file was not rerun in those zones). |
| New and raised counts in the registry | PENDING at the guard until Tag-8, as expected. |

**Independent verification.** The reproductions in `MANUAL-20-REPRODUCTIONS.md` use separate arithmetic, not the engine. The
equivalence runs compare against the Tag-7 code. Passing tests on their own are not counted as verification.

## 8. Decisions for the owner

1. **Create Tag-8 on `edf4ed7`.** Until then CI stays red at the guard.
2. **Permission to commit and push** the Phase 2 work in this working tree.
3. **Occasional products:** a 90% demand-served target, reported as its own A1 criterion (section 3).
4. **The optional columns** are now read by the shadow. Adding them to the import route's canonical model and engine map is a
   data-contract change, not done.
5. **Forecast history size.** At 5,000 products × 12 snapshots the uncompressed file is 169 MB. The specification estimated
   40 MB; the evaluation records account for the difference. Compressed, it is 12.7 MB, as estimated. A more compact evaluation
   layout would be a specification change.
6. **Optional purchasing-budget and warehouse-capacity inputs** (research note). These would be customer data format additions.
