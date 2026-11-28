# Shadow forecasting: per-product regressions (28 Nov 2026)

Owner instruction of 28 Nov 2026, item 6: check individual products, not just group averages, and identify any materially worse
products.

The data is synthetic: the held-out library, variant "full", 3 seeds. The set-up is the same as `tests/stage3c/method-eval.js`:
10 forecast origins per product (months 23–32), with a 3-month lead time.

- **Tool:** `tools/per-product-forecast-eval.js`.
- **Output:** `per-product-forecast-eval.json`.
- **"Materially worse"** was fixed before looking at the results. The shadow's absolute lead-time error, summed over the 10
  windows, must be both:
  - at least 10% above the approved method's;
  - at least 5% of the product's actual demand higher (5 points of WAPE).

## 1. Summary

| Seed | Products | Shadow differs from approved at ≥ 1 origin | Unchanged | **Materially worse** | Materially better |
|---|---|---|---|---|---|
| 20261205 (tuning seed) | 467 | 257 | 210 | **15 (3.2%)** | 41 |
| 20261212 | 465 | 239 | 226 | **6 (1.3%)** | 34 |
| 20261128 | 475 | 259 | 216 | **6 (1.3%)** | 50 |

**The group averages hide individual regressions.** The pattern averages stay within your bounds on every seed. Even so, 6–15
products per seed get materially worse.

## 2. Where the materially worse products are

| Pattern | 20261205 | 20261212 | 20261128 | Note |
|---|---|---|---|---|
| Intermittent | 7 | 6 | 4 | **The main concern.** The group improves by about 7%, but 4–7 products per seed get much worse: up to +112 WAPE points (58% → 170%). |
| Lumpy | **4** | 0 | 0 | Library "lumpy" series that the profile does not classify as lumpy, so the "lumpy keeps the approved method" rule does not reach them. One had no demand at all in the 10 windows, and the shadow forecast some. |
| Fading | 3 | 0 | 0 | Tiny actual demand inflates WAPE: 2,086% → 2,773%. The units involved are small. |
| Erratic | 1 | 0 | 1 | +5 to +10 points |
| Trend down | 0 | 0 | 1 | 10.8% → 16.6% |
| Smooth, trend up, seasonal, shift up, shift down, outliers, new | 0 | 0 | 0 | worst increase on any product: ≤ 4.7 points (≤ 19 points for fading) |

The product codes (for example `L0212`) are per seed: the same code is a different series in each seed. All codes are in the JSON
file.

## 3. Reading and recommendation

- This does not change the regression protection you set: every pattern average stays within +1.6% (lumpy), +4% (shift up) and
  +10.7% (shift down). It does show that **an average-based rule can still make some individual intermittent products
  noticeably worse.**
- **Everything stays shadow-only.** Nothing here reaches an approved output.
- **Recommendation for later (not implemented):** before any switch-over, add a per-product guard to the selection. For
  example, keep the approved method unless the alternative is also better on the product's own most recent 6 origins. Then
  re-check that the group gains survive the guard. This is a change to selection rule v3, so it needs your approval.
- **Real data** is the deciding test, because the synthetic library's intermittent series are generated independently month to
  month.
