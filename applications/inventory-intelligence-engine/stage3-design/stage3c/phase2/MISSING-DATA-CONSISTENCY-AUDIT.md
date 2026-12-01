# Missing-data consistency audit (Round 7, 30 Nov 2026)

**Question:** does every part of SCIE read missing months the same way, under the corrected rule?
- recorded 0 = zero;
- missing between recorded rows = unknown, or zero only by the customer's deliberate answer (shadow profiles and history scoring);
- missing after the last recorded row = always unknown.

**And is the changed T5 M4 result correct?**

**Method:** I read the code paths that touch demand history and searched for null-to-zero coercion (`|| 0`, `?? 0`, sums over
calendar arrays) in `js/`, the Stage 3C test harnesses and the analysis tools. Line references are to the working tree of
30 Nov 2026.

## 1. Engine (`js/`): consistent

| Part | How a month with no row is read | Verdict |
|---|---|---|
| Demand history preparation (`calculations.js` ~line 178) | `hc` per calendar month: the sum of the month's usable rows, or `null` when there are none. A blank or non-numeric `Units_Sold` is not usable. | unknown ✔ |
| Approved monthly demand `m` | mean of the **recorded** months in the recent calendar window (`recentC`). If the window has none, `null` (D6). | trailing months excluded, never zero ✔ |
| Approved trend, spread, annual figure | recorded values only (`h`, `recentC`) | ✔ |
| Approved forecasting eligibility and methods | the recorded series `h`. The engine already warns: "the last recorded month is N month(s) before the forecast start". | not zero ✔. (Stale, not zero: see finding 3.) |
| Gap counts (`gapsOf`: leading, interior, trailing) | from `null` positions | ✔ |
| Blank-month question (`engine-api.js` `bStatus`) | lists interior and trailing blanks. The answer now applies to interior blanks only (Round 6). The question text says so. | ✔ |
| Demand profiles (`forecasting.js` `profile`) | the "zero" answer fills only months between the first sale and the last recorded month (Round 6). U, D, ADI and CV² use recorded values. | ✔ |
| Fading detection, zero route | counts **recorded** zeros from the end, skipping `null` | missing never counted ✔ |
| Fading detection, collapse route | "last 6" and "18 before" are **recorded** months, skipping `null` | ✔ |
| Reliability flags (`missLast6`, `trailingMissing`) | count `null` | ✔. Since Round 6 `trailingMissing` is the same under both answers; before, the "zero" answer made it 0. |
| Shadow forecasts and policies (`CGShadow`) | recorded months ("SBA on the recorded months (blank months skipped, never zero)"); the Fading v4 branch uses the approved forecast | ✔ |
| Missing-data warning (`noData`, `dataReview`) | the raw history: trailing months with no row. An excluded duplicate counts as arrived. | ✔ |
| Forecast-history scoring (`hEvaluate`) | `missing` unless the month is between recorded months **and** the answer is zero (Round 6) | ✔ |
| History snapshot | stores `trailingMissing` and the profile, as above | ✔ |
| Charts (`app.js`) | an unknown month is drawn as a gap, never as 0 | ✔ |

## 2. T5 M4: the new result is correct under the approved rule

**Case:** 24 months of 10, then 0, 0, 0, then 2 blank months at the end, with the "blanks mean zero" answer.

- **Under the rule** the 2 blanks are after the last recorded row, so they stay unknown. The zero route therefore counts **3**
  recorded zeros, and Fading needs at least max(5, ⌈4 × ADI_before⌉) = 5. So it is not Fading.
- **Pattern:** the window is the last 24 calendar months (indices 5–28). It has 22 recorded months, 19 of them above 0.
  ADI = 22/19 = 1.16, CV² = 0.00, so it is smooth → **Fast & steady**. That is exactly the engine's result ("ADI 1.16, CV² 0.00:
  smooth").
- **Before Round 6:** the 2 blanks became zeros, making 5 recorded zeros → Fading. That is the behaviour the rule now forbids.
- **The control case M4b** (the same blanks followed by a recorded 0, so they lie between recorded rows) is Fading under the answer:
  6 zeros ≥ 5. The answer still works where it is meant to.

## 3. Findings outside the engine (analysis tools and harnesses)

| # | Where | What | Priority | Action taken |
|---|---|---|---|---|
| 1 | `t7/t7-evaluate.js` (T7 replay, stale-flag checks) | a month with no row was read as 0 demand (`|| 0`) in the replay and in "Y with no demand for 12 months" | **MEDIUM**: on a real workbook with stopped rows it would understate demand and overstate excess, and call missing data "no demand" | **Fixed in T7 v3.2**, a non-protected tool. Unknown months are left out of demand served and units wanted. Days whose next 90 days include unknown demand are left out of the excess measure (`unknownDemandDays` reported). Stale checks separate "recorded zero" from "no rows" (`Y_noRows12Months`). The readiness "quiet" count requires recorded rows. 3 new mechanics checks: 15/15. Self-test consequences identical to v3.1 except for the new stopped product. |
| 2 | `tools/fading-stage1/common-v3.js` line 90 (Stage 1 replays, T1–T4) | `u = s.values[m] \|\| 0`: a missing month is replayed as 0 demand | **LOW**: only the "other" group has series with missing months (17, 23 and 8 of 360 per seed); none of the Fading groups do. The same actuals feed every policy, so comparisons stay like for like, but units wanted are slightly understated there. | **Not changed**: changing it would alter the recorded T1–T4 outputs. Recommendation: fix it in a versioned replay (v4) with the historical outputs kept. |
| 3 | approved forecasts for products whose rows stopped | the forecast continues from the last recorded months (stale, **not zero**), with the engine's existing warning | **LOW / FUTURE**: this is not a zero-interpretation, so it is outside this rule | none. The missing-data warning now also points at these products. |
| 4 | blank-month question table vs the missing-data warning | an **excluded duplicate** in the last month counts as a "blank month at the end" in the question table (`gapsOf` sees `null`), but as data received in the warning (`noData`) | **LOW**: a display difference in one edge case; no figure changes | reported only. Fixing it would change approved `gap` counts, which needs your approval. |

**No other place was found** where missing trailing data is read as zero. The protected A1 tools (`tests/stage3c/inventory-eval*.js`)
contain no null-to-zero default for demand.
