# Fading Stage 1, round 4: validation and improvements (29 Nov 2026)

**Status:**
- Stage 1 stays **shadow-only, excluded from switch-over, and not ready for customer use**.
- **T4 (a) still FAILS:** the root cause is found, and it is a design trade-off, not a defect.
- All evidence is **synthetic**; no real customer data exists yet.
- Inventory figures are stock values, not money lost or saved.
- No commits, pushes, tags, merges or deployments.

## 1. Summary

| Item | Delivered |
|---|---|
| **T7** | `t7/t7-evaluate.js` at **v2**: customer statuses active / paused / discontinued / **unknown**, with status changes; **`Active_YN` and forward signals** (customer forecast, allocations, open production orders); a classification analysis (never from demand alone; uncertain → Stage 1); confusion matrices and the e/f errors; a signal audit; a `subState` replay; common opening stock. The self-test checks the mechanics only. **No real-data result exists.** |
| **T4 (a)** | Reproduced exactly. **Root cause:** the 24-month Occasional bootstrap window is 54–71% pre-fade demand, so its ROP is a median 1.4–1.7 × approved, and normal reorders buy up to it. **No implementation defect.** One **measurement flaw** (each policy given its own opening stock) is corrected in the analysis tools, with both results kept; it moves the long-fade ratio by only 0.02–0.09. **T4 (a) still fails** and stays reported. |
| **Calendar** | An independent assessment plus a 28-run robustness test. The correction is **sound**. The approved "non-inferior" label is itself seed-sensitive (3 of 7 runs give "superior"). "Non-inferior" is robust under both methods (28/28). "Superior" holds in 13 of 14 calendar runs. **Recommendation:** the calendar method governs future evaluations, reported with intervals. Baselines unchanged. |
| **Safety** | A new registered test (49 checks, 13 stress shapes). **Every suspected product is protected; no safety failure.** 6 weaknesses identified (excess, data gaps, noise; none is under-protection). |
| **Commercial** | 12 mixes × 2 lead times × 3 carrying-cost rates, now with stock value, excess, stock-outs, carrying cost and break-even, under both opening-stock methods. A ranking of which mixes benefit most. |
| **Guard** | All 4 `check-control` differences explained (round 3, §2, unchanged). **The missing 4th filename** is caused by `gone.slice(0,3)` in `check-control.js` line 59. A fix is prepared (`CHECK-CONTROL-MESSAGE-FIX.patch`) and verified in a throwaway copy, but **not applied**: applying it makes the guard report its own change as a new FAIL. It belongs in the Tag-9 bundle. |
| **Full suite** | **73 passed (+ pre-flight) of 81; FAIL 1 (check-control, unchanged), BLOCKED 5, REDUCED 2, ERROR 0, PENDING 31** |

## 2. T7 (`t7/T7-VALIDATION-FRAMEWORK.md`)

**The classification rule analysed (not engine behaviour):**
- **discontinued** only if `Active_YN` = N **and** there is no forward signal;
- a forward signal → likely paused;
- `Active_YN` = N with a forward signal → conflict;
- otherwise uncertain.

Everything that is not discontinued stays on **Stage 1**.

**Measures:** recall within 6 months and detection delay; false suspicion (active, paused); the exit lag after demand returns;
stock-outs, demand served, stock value and excess for approved, v4 (two readings), Stage 1 and `subState`; everything by demand
pattern and product family.

**Self-test (SYNTHETIC; mechanics only):** every constructed case came out as built:
- 18 of 30 discontinued flagged;
- 1 stale flag on a paused product correctly shows up as error e, with extra stock-outs in the replay;
- 1 conflict kept on Stage 1;
- 1 status change reported;
- 0 of 45 active products suspected.

**Real-data cautions:**
- Routine allocations can make every product look "wanted". The audit reports each signal's presence on *active* products.
- Snapshot signals exist only for the latest upload.

## 3. T4 (a) (`T4A-ROOT-CAUSE.md`)

| | Opening: own (v2/v3 method) | Opening: common (corrected) |
|---|---|---|
| Library fades ÷ approved, 30 / 60 days | 1.156–1.253 / 1.153–1.186 | 1.155–1.249 / 1.150–1.183 |
| Long fades ÷ approved, 30 / 60 days | 1.462–1.607 / 1.513–1.655 | 1.440–1.571 / 1.444–1.564 |
| T4 (a) | **FAIL** | **FAIL** |
| T3, all groups, seeds and lead times | PASS | PASS |
| T4 (b), gap returns and repeated gaps | PASS | PASS |

**Findings:**
- **The conflict:** history alone cannot tell paused from discontinued. Any history-based cut in excess removes paused protection
  too. Every alternative measured (approved ROP while suspected, a six-month cap, shorter windows, gated 6) fails T4 (a) or breaks
  T2.
- **The only measured route to a pass is customer status:**
  - library fades pass with about **80%** `Active_YN` coverage;
  - long fades pass in all three seeds only at **100%** (90% gives 1.004–1.116; `round4/flag-coverage.json`).
- **Resolution:** no production change. The opening-stock correction is applied in the analysis tooling only. Keep Option C. Decide
  the status rule after T7.

## 4. Calendar (`a1-calendar/A1-CALENDAR-ASSESSMENT.md`)

**Sound:** the month lengths are used only to spread monthly units over days, and the calendar values are facts. The wrapper's as-is
mode proves nothing else changes.

**Robustness (28 runs: 5 daily-spread seeds and 2 bootstrap seeds, per method and lead time):**

| Method, lead time | "superior" | Ratio | Upper bound |
|---|---|---|---|
| approved, 30 days | 3 of 7 | 0.958–0.964 | 0.9937–1.0012 |
| calendar, 30 days | 7 of 7 | 0.958–0.964 | 0.9936–0.9999 |
| approved, 60 days | 0 of 7 | 0.950–0.953 | 1.0014–1.0057 |
| calendar, 60 days | 6 of 7 | 0.941–0.950 | 0.9934–1.0004 |

**Recommendation:**
- The calendar methodology governs future A1 evaluations.
- Report Fast & steady as "non-inferior (robust); superior on the calendar replay, borderline".
- Keep both result sets. The approved baselines are untouched, and the governing verdict is your decision.

## 5. Safety (`FADING-SAFETY-ASSESSMENT.md`)

**All 13 shapes passed every invariant at every cut:** seasonal (3- and 6-month off-seasons), intermittent, lumpy, sparse, returning
(6 and 9 months), residual, fade to zero, missing months (middle, end, after zeros), a single sale after zeros, and `Active_YN` = N on
every product.

**Uncertain products stay on Stage 1:** 36 of 36 suspected cuts protected, and 18 of 18 at or below ROP got an order.

**Weaknesses:**
- **W1:** a product whose rows stop arriving is never suspected. Only `reliability: caution` marks it.
- **W2:** stock-out event counts can rise while service improves.
- **W3:** the suspected state switches.
- **W4:** stock is ordered for dead products.
- **W5:** snapshot-only signals.
- **W6:** routine allocations.

None is under-protection.

**Proposals:**
- W1: review-list wording (for approval).
- W2: use units served as the primary measure (done in T7 v2).
- W5: store the signals in History V2.

## 6. Commercial (synthetic; `round4/commercial-mixes-opening-approved.json` and `-own.json`)

**Labels:**
- **Measured:** stock value, excess and stock-outs, as sums of replayed products.
- **Assumed:** carrying-cost rates of 10, 15 and 25%.
- **Estimated:** annual carrying cost = r × Δ stock value; break-even = what each avoided stock-out must be worth for Stage 1 to pay.

**The table uses common opening stock** (the corrected method). The last column gives the old-method break-even at 15% for
comparison. "—" means Stage 1 avoided no stock-outs at all against today's shadow.

| Mix | Lead time | Approved: stock value / excess / stock-outs | Today's shadow: stock / excess / stock-outs | Stage 1: stock / excess / stock-outs | Stage 1 − shadow: Δ stock; Δ excess; stock-outs avoided | Annual carrying cost of Δ stock at 10 / 15 / 25% | Break-even per avoided stock-out at 10 / 15 / 25% | (own-opening break-even at 15%) |
|---|---|---|---|---|---|---|---|---|
| A very few paused, few discontinued | 30 d | £7.58M / £1.74M / 792 | £8.47M / £2.72M / 735 | £8.68M / £2.92M / 724 | +£207,613; +£206,627; 11 | £20,761 / £31,142 / £51,903 | £1,887 / £2,831 / £4,718 | £2,100 |
| B very few paused, moderate discontinued | 30 d | £7.00M / £2.03M / 802 | £7.65M / £2.84M / 712 | £7.80M / £2.99M / 701 | +£147,913; +£146,926; 11 | £14,791 / £22,187 / £36,978 | £1,345 / £2,017 / £3,362 | £2,310 |
| C moderate paused, moderate discontinued | 30 d | £7.90M / £2.53M / 813 | £8.98M / £3.67M / 674 | £9.17M / £3.85M / 650 | +£190,125; +£177,684; 24 | £19,012 / £28,519 / £47,531 | £792 / £1,188 / £1,980 | £1,347 |
| D many paused, moderate discontinued | 30 d | £8.46M / £3.29M / 854 | £9.76M / £4.57M / 713 | £10.34M / £5.12M / 630 | +£579,125; +£550,860; 83 | £57,913 / £86,869 / £144,781 | £698 / £1,047 / £1,744 | £1,406 |
| E many paused, few discontinued | 30 d | £7.81M / £2.45M / 938 | £9.03M / £3.64M / 758 | £9.47M / £4.05M / 675 | +£439,065; +£410,800; 83 | £43,907 / £65,860 / £109,766 | £529 / £793 / £1,322 | £1,096 |
| F many discontinued, few paused | 30 d | £8.87M / £4.04M / 693 | £10.35M / £5.61M / 606 | £10.96M / £6.21M / 594 | +£610,301; +£609,315; 11 | £61,030 / £91,545 / £152,575 | £5,548 / £8,322 / £13,870 | £4,167 |
| G many discontinued, many paused | 30 d | £9.41M / £5.04M / 679 | £11.15M / £6.79M / 545 | £12.19M / £7.81M / 462 | +£1,041,553; +£1,013,287; 83 | £104,155 / £156,233 / £260,388 | £1,255 / £1,882 / £3,137 | £2,198 |
| H intermittent-heavy (moderate paused/discontinued) | 30 d | £6.96M / £2.27M / 789 | £7.59M / £2.97M / 613 | £7.78M / £3.15M / 569 | +£190,507; +£177,759; 44 | £19,051 / £28,576 / £47,627 | £433 / £649 / £1,082 | £987 |
| I lumpy-heavy (moderate paused/discontinued) | 30 d | £7.35M / £2.63M / 848 | £8.49M / £3.82M / 644 | £8.68M / £4.00M / 611 | +£190,587; +£177,858; 33 | £19,059 / £28,588 / £47,647 | £578 / £866 / £1,444 | £1,126 |
| J mostly regular (moderate paused/discontinued) | 30 d | £8.77M / £2.52M / 827 | £9.73M / £3.59M / 784 | £9.92M / £3.77M / 764 | +£190,180; +£177,757; 20 | £19,018 / £28,527 / £47,545 | £951 / £1,426 / £2,377 | £1,412 |
| K repeated-gap heavy | 30 d | £8.45M / £3.74M / 727 | £10.05M / £5.33M / 583 | £10.34M / £5.61M / 559 | +£294,980; +£282,539; 24 | £29,498 / £44,247 / £73,745 | £1,229 / £1,844 / £3,073 | £1,561 |
| L last round's 500-product customer shape | 30 d | £7.77M / £2.35M / 807 | £8.70M / £3.32M / 671 | £8.88M / £3.50M / 667 | +£176,243; +£175,993; 4 | £17,624 / £26,437 / £44,061 | £4,406 / £6,609 / £11,015 | £3,179 |
| A very few paused, few discontinued | 60 d | £10.38M / £3.21M / 1012 | £11.72M / £4.37M / 788 | £12.18M / £4.83M / 790 | +£454,859; +£453,152; -3 | £45,486 / £68,229 / £113,715 | — / — / — | £7,485 |
| B very few paused, moderate discontinued | 60 d | £9.66M / £3.53M / 992 | £10.59M / £4.42M / 758 | £10.85M / £4.68M / 760 | +£254,572; +£252,865; -3 | £25,457 / £38,186 / £63,643 | — / — / — | £7,161 |
| C moderate paused, moderate discontinued | 60 d | £11.01M / £4.47M / 1002 | £12.57M / £5.79M / 775 | £12.91M / £6.12M / 764 | +£342,195; +£330,178; 11 | £34,220 / £51,329 / £85,549 | £3,111 / £4,666 / £7,777 | £4,521 |
| D many paused, moderate discontinued | 60 d | £11.94M / £5.57M / 1024 | £13.67M / £7.06M / 724 | £14.83M / £8.19M / 666 | +£1,154,968; +£1,125,556; 57 | £115,497 / £173,245 / £288,742 | £2,026 / £3,039 / £5,066 | £3,422 |
| E many paused, few discontinued | 60 d | £10.90M / £4.31M / 1121 | £12.51M / £5.67M / 827 | £13.45M / £6.58M / 770 | +£938,219; +£908,807; 57 | £93,822 / £140,733 / £234,555 | £1,646 / £2,469 / £4,115 | £3,006 |
| F many discontinued, few paused | 60 d | £12.46M / £6.55M / 860 | £14.24M / £8.25M / 669 | £15.20M / £9.21M / 672 | +£960,148; +£958,441; -3 | £96,015 / £144,022 / £240,037 | — / — / — | £7,368 |
| G many discontinued, many paused | 60 d | £13.52M / £8.14M / 836 | £15.65M / £10.13M / 575 | £17.51M / £11.96M / 518 | +£1,860,553; +£1,831,141; 57 | £186,055 / £279,083 / £465,138 | £3,264 / £4,896 / £8,160 | £4,488 |
| H intermittent-heavy (moderate paused/discontinued) | 60 d | £9.72M / £3.95M / 926 | £10.83M / £4.92M / 670 | £11.18M / £5.25M / 648 | +£342,542; +£330,419; 22 | £34,254 / £51,381 / £85,635 | £1,557 / £2,336 / £3,893 | £2,379 |
| I lumpy-heavy (moderate paused/discontinued) | 60 d | £10.29M / £4.49M / 988 | £12.14M / £6.19M / 721 | £12.48M / £6.52M / 699 | +£342,227; +£330,251; 22 | £34,223 / £51,334 / £85,557 | £1,556 / £2,333 / £3,889 | £2,789 |
| J mostly regular (moderate paused/discontinued) | 60 d | £12.07M / £4.43M / 1050 | £13.54M / £5.70M / 885 | £13.88M / £6.03M / 874 | +£342,024; +£330,163; 11 | £34,202 / £51,304 / £85,506 | £3,109 / £4,664 / £7,773 | £4,520 |
| K repeated-gap heavy | 60 d | £12.18M / £6.44M / 823 | £15.37M / £9.42M / 602 | £16.00M / £10.04M / 591 | +£628,610; +£616,593; 11 | £62,861 / £94,291 / £157,152 | £5,715 / £8,572 / £14,287 | £5,840 |
| L last round's 500-product customer shape | 60 d | £10.79M / £4.12M / 936 | £12.35M / £5.55M / 746 | £12.59M / £5.80M / 750 | +£245,596; +£245,439; -4 | £24,560 / £36,839 / £61,399 | — / — / — | £7,568 |

**Findings:**
1. **The correction changes the commercial picture more than T4 (a).** With common opening stock, the stock-outs Stage 1 avoids on
   **long fades disappear**: today's shadow had none either, once it was no longer started with low stock. The benefit now comes
   almost entirely from **paused products and false-positive intermittent or lumpy products**.
2. **Who benefits most (30 days, r = 15%):**
   - intermittent-heavy (£649 per avoided stock-out);
   - many paused, few discontinued (£793);
   - lumpy-heavy (£866);
   - many paused (£1,047).
3. **Who benefits least:**
   - many discontinued and few paused (£8,322);
   - last round's 500-product shape (£6,609).
   At 60 days, **mixes with very few paused products avoid no stock-outs at all** (A, B, F, L): Stage 1 only adds stock there.
4. **30 days against 60 days:** at 60 days Stage 1 holds about 1.4–2.2 times as much extra stock and avoids fewer stock-outs, so the
   break-even is about 2.6–4.6 times higher, or unreachable.
5. **Carrying cost:** the extra stock costs an estimated £15k–£260k a year at 30 days (10–25%), and £25k–£465k at 60 days, for these
   500-product mixes. This is an estimate from assumed rates. The real cost depends on capital cost, storage and write-off risk,
   which are unknown.
6. **Not proven savings:**
   - no figure here is money lost or saved;
   - stock value is not a cash flow;
   - the value of an avoided stock-out (margin, customer retention, expediting) is unknown;
   - the mixes and demand shapes are constructed.

## 7. Changed and added files (all uncommitted)

**Protected / registry (full diffs in `ROUND4-PROTECTED-DIFFS.patch`):**

| File | Change | Reason |
|---|---|---|
| `tests/test-stage3c-fading-safety.js` | **new**, 49 checks | item 4 |
| `tests/accepted-results.json` | new entry `stage3c-fading-safety` (49, two zones, both tiers); `check-protection` 491 → 492 with a note | registration |
| `tests/checksums.txt` | new protected line plus a dated comment | registration |

**Non-protected, modified:**

| File | Change | Effect on old outputs |
|---|---|---|
| `tools/fading-stage1/common-v3.js` | `replay(…, opening)` option | default `own` unchanged: `run-impl.js` default output re-verified byte-identical |
| `tools/fading-stage1/run-impl.js` | `OPENING` environment option | none by default |
| `tools/fading-stage1/commercial-mixes.py` | input-file argument; ranking | default numbers identical to round 3 (verified) |
| `t7/t7-evaluate.js` | v2 | — |
| `t7/T7-VALIDATION-FRAMEWORK.md` | v2 | — |
| `FADING-STAGE1-STATUS.md` | updated | — |

**New (non-protected):**
- tools: `tools/fading-stage1/run-t4-rootcause.js`, `tools/fading-stage1/flag-coverage.py`, `a1-calendar/robustness.js`;
- outputs: `a1-calendar/robustness-a1-calendar-v1.json`, `t7/t7-selftest-output-v2.json`, and in `fading-stage1/round4/`:
  `t4-rootcause-lt30.json`, `t4-rootcause-lt60.json`, `impl-replay-opening-approved-lt30.json`, `impl-replay-opening-approved-lt60.json`,
  `flag-coverage.json`, `commercial-mixes-opening-approved.json`, `commercial-mixes-opening-own.json`, `full-tier-summary.txt`;
- documents: `T4A-ROOT-CAUSE.md`, `a1-calendar/A1-CALENDAR-ASSESSMENT.md`, `FADING-SAFETY-ASSESSMENT.md`, this report,
  `ROUND4-PROTECTED-DIFFS.patch`, `CHECK-CONTROL-MESSAGE-FIX.patch` (**not applied**).

**Unchanged:** `js/` (`forecasting.js` sha256 `07a3a010…`), all other protected tests, approved A1 outputs, frozen documents, Tag-8,
`main`.

## 8. Test results

| Run | Result |
|---|---|
| `test-stage3c-fading-safety.js` | **49/49** (UTC, America/New_York) |
| Stage 3C tests in the full tier | all PASS: profile 54, replay 17, shadow 27, history 39, performance 15, shadow-phase2 26, occasional-revert 6, fading-stage1 31, fading-safety 49, browser-stage3c 42, browser-stage3c-phase2 26 |
| T1–T4 | `run-impl.js` default rerun **byte-identical** to the recorded outputs; T3 and T4 (b) PASS and T4 (a) FAIL under both opening methods |
| T5 | 21/21 and 84/84, outputs byte-identical |
| T6 | not rerun this round. `js/` is unchanged since its round 3 rerun (25/25 both modes; identical sha256). |
| T7 | NOT RUN: no real data |
| **Full suite** | **PASS 73, FAIL 1, BLOCKED 5, REDUCED 2, ERROR 0; PENDING 31** (the runner's PASS 74 includes the pre-flight row) |
| Guard `check-control` | **FAIL, 11/12:** the same 4 changed approved lines (unchanged since round 3); now 18 new protected lines PENDING |
| `check-protection` | **492/492**; remote `main`, `release/v0.6` and `v0.6` unchanged |

**BLOCKED** (environment):
- `test-fglt-note`, `test-forecast-conf`, `test-supplier-eligibility`: historical trees missing;
- `phase2-comparison`: tag not on GitHub;
- `test-paging-chrome`: Playwright not installed.

**REDUCED:** `test-phase1` 57 of 125; `test-uom` 110 of 164.

## 9. Still unresolved

1. **T4 (a) FAIL.** It is a design trade-off. It can only be resolved by customer status data (T7) or by accepting it (Option C).
2. **T7 not run:** no real data.
3. **`check-control` FAIL.** It needs the Tag-9 procedure: your line-by-line acceptance, the switching commit, and the tag you create.
   The message fix belongs in that bundle.
4. **Which A1 verdict governs:** your decision.
5. **Proposals awaiting approval:** the W1 wording; the `Active_YN` rule (after T7); adopting common opening stock as the
   governing T3/T4 method.
6. **Physical Android checks** (P-1 to P-6) are outstanding.

## 10. Branch and working tree

- **Branch:** `development/v0.7`.
- **HEAD:** `deff1c5` (local, unpushed). `origin/development/v0.7` is at `d7ed18a`.
- **Working tree:** 12 modified tracked files (from this and earlier rounds) and 36 untracked entries.
- **Stash:** none.
- No commits, pushes, tags, merges or deployments; `main` and Tag-8 untouched; Stage 1 is shadow-only.

## Proactive Engineering Findings

1. **Opening-stock assumption in every replay harness** (v2, v3, the implementation runs, T7 v1). *Confirmed.*
   - **Priority:** HIGH for evidence quality.
   - **Impact:** it inflated the stock-out benefit of Stage 1 on long fades.
   - **Action:** use common opening stock as the governing method (proposal), and keep the old results labelled.
2. **"Superior" A1 labels can depend on a random seed.** *Confirmed.*
   - **Priority:** MEDIUM.
   - **Action:** report intervals and seed robustness in A1.
3. **Data gaps: trailing missing rows are never reviewed** (W1). *Confirmed.*
   - **Priority:** MEDIUM.
   - **Action:** a review-list wording proposal.
4. **The guard summary truncates to three files.** *Confirmed.*
   - **Priority:** LOW.
   - **Action:** apply the prepared patch in the Tag-9 bundle.
