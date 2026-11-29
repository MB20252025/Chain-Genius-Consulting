# Stage 3C status report 5 (29 Nov 2026)

> **"Most of the measured overall improvement comes from the New-product rule, not forecasting-method selection. Method
> selection contributes only approximately 0.4–0.8% of total error improvement when New products are excluded."**
>
> That was measured before the Occasional revert. **Re-measured after it** (measured; synthetic, 3 seeds, total error over the
> lead time), method selection contributes **0.36–0.66%** of total error. That is measured against the shadow with selection
> off; against the approved method it is 0.35–0.65%. With Guard B it contributes **0.11–0.62%**. All of it
> is in Fast & steady; in Variable, selection makes error worse on 2 of 3 seeds. **Selection passes the earn-its-place rule only
> as literally worded,** and fails the Phase 3 per-category criterion. I recommend reverting it in a later approved round (§3).

All figures are synthetic. **Nothing has been physically tested on a phone, and nothing validated on real data.**

**Labels used:** measured, estimate, retrospective, recommendation. Status words: implemented, tested, independently verified,
physically tested.

## 1. What makes up the change, separately

Change in total lead-time forecast error against the approved method (measured, per seed 20261205 / 20261212 / 20261128;
`per-origin-forecast-records-v2.json`; denominator = the approved method's total error):

| Source | Effect on total forecast error | Where |
|---|---|---|
| **New-product rule** (recent average × lead time; not a forecasting method) | **−1.99% / −1.31% / −2.00%** | New segment only (−26% to −28% within it) |
| **Forecasting-method selection** (after the Occasional revert) | **−0.35% / −0.52% / −0.65%** | Fast & steady −0.44 / −0.53 / −0.53; Variable +0.09 / +0.01 / −0.12 |
| Fading rule (the approved forecast kept, × lead time) | +0.06% / 0 / 0 | Fading |
| Occasional, Too little history | 0 | — |
| **Total** | **−2.3% / −1.8% / −2.7%** | (`method-eval-v4-seed*.txt`) |

**Inventory-policy and stock-buffer effects are a different thing from forecast accuracy.** The shadow's inventory results
come mainly from its buffer rules:
- the demand-served safety stock, with the cycle buffer as a floor;
- the Willemain bootstrap for Occasional products;
- empirical windows for Variable.

Evidence that the buffers, not the forecasts, drive the stock results (measured): removing method selection from Occasional
products changed their forecast error from −7% to 0%, yet barely moved their stock (30 days: £359,547 → £359,610) and left
stock-outs unchanged.

**So no inventory result in this work is evidence of better forecasting.** The A1 results also stand as reported, all at the
95% target:
- Fast & steady: non-inferior on stock, but **"no more stock-outs" not met** at 30 days (1.80 vs 1.65 per product-year);
- Variable: **not met**;
- Occasional: **not met**.

## 2. Decisions applied this round

- **Occasional shadow revert (approved): implemented, tested, independently verified.**
  - Approved outputs: 25/25 workbooks identical.
  - No existing test changed.
  - A proposed new test detects the old behaviour.
  - Occasional, 95% setting:
    - 30 days: approved £236,090 → shadow £359,610 (**+£123,520 for the group, +£1,625 per product, +52.3%**); stock-outs
      1.118 → 0.395 per product-year (−64.7%);
    - 60 days: £335,530 → £492,308 (**+£156,778, +£2,063 per product, +46.7%**); stock-outs 1.197 → 0.618 (−48.4%).

    The 95% target stays **not met**. Demand served is 88.3% at 30 days and 90.7% at 60.
- **Fading:** investigated; redesign proposed; **not implemented.** Fading stays excluded from switch-over.
- **Forecast History V2:** requirements and route identified; **not started.**

## 3. Method selection in the remaining segments

The full analysis is in `PHASE2-REVIEW-RESPONSE-2.md` §4. In short:

- **Effect:** removing selection changes total error by 0.11–0.66%, under the 1% threshold.
- **Frequency:** it is chosen for 67–72% of the eligible products (38–40% of all products). That is far above 5%.
- **Under the rule as written ("and"):** it is **not dropped**, because the frequency condition is not met.
- **Under "or":** it is **dropped.**
- **Phase 3 per-category criterion** (median ≥ 5% lower): **fails** in Fast & steady and Variable on every seed.
- **Recommendation:** revert in a later approved round. Shadow-only until then; nothing reverted now.
- **Guard B is not proven protection.** It still misses individual regressions, for example L0197 (Variable) and L0105
  (Fast & steady). The monitoring flag detects a regression only after it has happened.

## 4. Outstanding

| Item | Status |
|---|---|
| Physical Android tests P-1 to P-6, including forecast-history import (likely to fail) | outstanding (owner) |
| Real-data validation | outstanding (owner) |
| Whole analysis ≤ 2 s at 5,000 × 36 | **not met** (deferred) |
| Worker-to-page hand-over (about 6 s frozen screen) | deferred |
| Fading redesign | proposal only |
| Forecast History V2 | future task; scope before about 12 uploads for customers with 3,000 or more products |
| Method selection in other segments | recommended revert, awaiting your decision |
| Tag-9 scope | individual review prepared; nothing accepted |
| Willemain patent review | queued for the stage before commercial switch-over |

## 5. Repository

| Ref | Hash |
|---|---|
| Tag-8 | `e1d78aa` |
| Phase 2 | `d7ed18a` |
| `main` | `8117c72` |

The Occasional revert and this round's artefacts are uncommitted. The registry and frozen documents are unchanged.

## 6. Tests on the working tree

- **Full tier** (all time zones, against the real Tag-8, on a throwaway copy of the working tree with the revert): **68 tests
  passed (+ pre-flight) of 75.** One FAIL: check-control, the same 8 changed approved protected lines as `d7ed18a` and nothing
  new. 4 BLOCKED and 2 REDUCED unchanged; 0 ERROR. Tested.
- **Approved outputs:** Tag-7 against the working tree, 25/25 workbooks identical (emulation and run-steps modes). Measured;
  independently verified.
- **Frozen documents:** `CHECKSUMS.sha256` OK.
