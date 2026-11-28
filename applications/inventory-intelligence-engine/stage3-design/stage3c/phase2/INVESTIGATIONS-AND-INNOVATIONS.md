# Stage 3C: investigations and recommended innovations

**Date:** 28 Nov 2026. This answers the owner's request to investigate three findings and to recommend improvements beyond the
roadmap. All figures are synthetic unless stated, and synthetic figures are relative evidence only.

## 1. Forecasting new products

**Problem.** In the replay, a product launched after the training months gets about 1% of its demand served by **both** the
approved method and the shadow method. Neither has anything to go on before the first sale. After launch, the shadow "New" rule
(recent average × lead time, no safety stock) cut the 3-month forecast error from 79.1% to 57.4% (`method-eval-output.txt`),
but before the first sale there is still nothing.

**Established practice:**
- Forecasting by **analogy**: the new item's demand is taken from like-items chosen by attributes such as product family, size
  or purpose.
- Fitting simple **life-cycle curves** to the launches of similar products. Research on 170 Dell products found that triangles
  and trapezoids, grouped by data-driven clustering, forecast best (Hu et al. 2017).
- Using **structured judgment**, then tracking and adjusting once sales arrive.

**Recommendation** (two steps, both shadow-first):
1. **Launch plan input.** A customer-supplied expected monthly quantity and launch month per new product. This needs a new
   optional workbook column or a small form, which is a change to the import contract.

   Until there are 3 months of sales, the plan is blended with actual sales, weighted by months observed (k/(k+3)), and
   uncertainty is wide. The product is flagged "plan-based, estimated" on its evidence card.
2. **Analogue curve.** Group past launches in the same product family (`Product_Family`) and fit a simple triangle-shaped
   launch curve: the first 6–12 months of each, scaled to its own level. Use the family's median curve, scaled to the launch
   plan or to the first months of sales.

   It only applies where the workbook contains at least 3 earlier launches in that family; otherwise it says so.

**Limitations.** SME workbooks rarely contain enough past launches, so step 1 matters more. The synthetic library cannot
validate step 2, because its families do not share launch behaviour. That validation needs real data.

**Decision for the owner:** whether to add an optional "launch plan" input. It is a scope and import-format change.

## 2. Choosing the forecasting method per product, from demonstrated performance

**Implemented (shadow).** For each product, the approved method, SBA and TSB are re-run from up to 8 earlier calendar origins,
using only the months known at each origin. The error of each one's lead-time total is measured. An alternative replaces the
approved method only if its mean absolute lead-time error is **at least 10% lower over at least 3 origins**. Products flagged
seasonal or level-shifted keep the approved method, because SBA and TSB ignore both. This follows the advice to select
sparse-demand methods on lead-time and inventory measures rather than one-step error (Kourentzes 2014).

**Result** (held-out library, 3-month lead time, 4,634 forecasts; `method-eval-output.txt`):

| Pattern | Change in lead-time error |
|---|---|
| Erratic | −4.8% |
| Intermittent | −4.6% |
| Outliers | −2.0% |
| Smooth, trend, seasonal | within ±1% |
| Lumpy | +1.6% |
| Shift up | +4.0% |
| Shift down | +10.7% |
| Fading | +3.8% |
| **Overall** | **−2.5%** |

**What I changed in response to the evidence:**
- TSB as the rate for Fading products was 18% worse, so the approved forecast is kept for them.
- Selection for seasonal and shifted products made them worse, so those products are excluded from selection.

**Remaining weakness.** Shifts that the profiler has not yet detected at that boundary still pick slow-reacting methods.

**Next step:** add one fast-reacting candidate (simple exponential smoothing with a high smoothing weight, or the approved ma3)
and re-run. This is shadow-only and routine, so no owner decision is needed.

## 3. Continuous monitoring and alternative evaluation

**Implemented (shadow, inside forecast history).** For each product and each forecast series (current, shadow, customer):
- a **tracking signal**: cumulative error divided by mean absolute deviation. Alert when it exceeds 4 with 6 or more months of
  results. This is the classical bias monitor; Trigg's smoothed version is a standard alternative.
- **deterioration**: the last 3 months' error is more than 1.5 times the earlier error.
- **alternative better**: over 6 or more shared months, the shadow series' error is at least 10% lower than the current one.

All of it is advisory only: no method changes automatically. Results always use the earliest snapshot for each month
(specification rule 8), so later corrections cannot flatter them.

**Limitations.** It needs repeated real uploads; with one upload it shows "not enough months yet". The thresholds are textbook
defaults and should be calibrated on real histories in Phase 5.

## 4. Independent recommendations

| # | Recommendation | Benefit | Limitation | Cost | Recommend |
|---|---|---|---|---|---|
| 1 | **Run the analysis in a Web Worker** (a background thread in the browser) | The screen stays responsive during the 7–9 s analysis on a phone (4× CPU slowdown at 5,000 products) | Engine and screens must exchange data as messages, which is an architecture change | Medium | **Yes**, Phase 2 M2.0. **Owner decision:** architecture. |
| 2 | **Incremental import:** keep each converted sheet and re-analyse without re-reading the file | Re-analysis after a decision drops by the time it takes to convert the sheets (about 0.7 s at 5,000 products on desktop; much more on a phone) | Memory use | Low–medium | Yes, roadmap note A (import took 43–49 s at 5,000 products with 4× CPU slowdown) |
| 3 | **Set safety stock directly for share of demand served**, where the reorder point is chosen so expected demand served meets the target | Matches what customers mean by "95%". Closes the 7–12 point shortfall for occasional and variable items. | Needs a demand-served formula or a short simulation per product, with care on speed | Medium | Yes, Phase 2 M2.1 |
| 4 | **Porras–Dekker:** lead-time totals measured from a month with demand | Better buffers for sparse items | Small | Low | Yes |
| 5 | **Order quantities using pack size, minimum order and review period from the data** | Real purchase suggestions | Finished goods have no minimum-order or pack-size columns. Adding them is an import contract change. | Low | Engine done (parameters). **Owner decision:** add optional columns. |
| 6 | **Rank actions by cash** (consultant view): stock £ released versus stock-out risk per product | Directly commercial | None | Low | Yes, with the M2.4 screens |
| 7 | **Demand-sensing alerts** from the tracking signal at upload time | Early warning of shifts | Needs history | Low | Yes, after M2.5 |
| 8 | **Machine-learning or global models** (models trained across all products, e.g. LightGBM) | Sometimes more accurate in large retail catalogues | Heavy, opaque, needs much data. No evidence it helps SMEs with tens to thousands of items and 24–36 months. | High | **No**, not now |

## Sources

- [Hu, Acimovic, Erize, Thomas & Van Mieghem, "Forecasting Product Life Cycle Curves: Practical Approach and Empirical Analysis" (M&SOM 2017)](https://www.kellogg.northwestern.edu/academics-research/research/detail/2017/forecasting-product-life-cycle-curves-practical-approach-and-empirical/)
- [SAS forecasting blog: forecasting new products by analogy](https://blogs.sas.com/content/forecasting/2014/01/09/forecasting-new-products-part-2-by-analogy)
- [Kourentzes (2014), "On intermittent demand model optimisation and selection"](https://kourentzes.com/forecasting/2014/06/11/on-intermittent-demand-model-optimisation-and-selection/)
- [Tracking signal (Wikipedia)](https://en.wikipedia.org/wiki/Tracking_signal)
- [Porras & Dekker, lead-time demand for slow-moving items](https://core.ac.uk/download/1555485.pdf)
