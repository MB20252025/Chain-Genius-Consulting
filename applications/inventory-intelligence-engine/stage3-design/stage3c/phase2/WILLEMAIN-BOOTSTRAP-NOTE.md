# Willemain bootstrap for Occasional products: assumptions, limitations, and what would disprove it (28 Nov 2026)

**Scope.** This note covers the shadow reorder point for Occasional (sparse, intermittent and lumpy) products in
`js/forecasting.js` (`boot`, used inside `CGShadow.policy`). It is shadow only: no approved figure uses it.

## 1. What SCIE does

1. **History.** The product's recorded months, from its first sale; the last 24 months are used.
2. **Each simulated lead time.** K months (the lead time rounded up to whole months) are drawn at random, **independently and
   with replacement**, from those 24 months.
3. **Jitter.** Each non-zero month drawn is jittered to max(1, round(x + Z·√x)), where Z is standard normal. Zero months stay
   zero.
4. **Lead-time total.** The K months are summed and scaled by L/K, giving one simulated lead-time total.
5. **Repetitions.** 1,000 totals are drawn. The random generator is seeded from the product code (FNV-1a and mulberry32), so the
   same product always gives the same figures.
6. **Reorder point.** The largest of three values:
   - the forecast lead-time demand;
   - the empirical demand-served point on the 1,000 totals (shortages within 5% of each order at 95%);
   - the percentile of the totals at the service setting.
7. **Fallbacks.** With fewer than 12 past lead-time windows, the bootstrap is not used. The method falls back to percentiles of the
   past windows, or, with too little history, to a normal buffer marked **estimated**.

**Source and licence.** The method is from Willemain, Smart and Schwarz, *International Journal of Forecasting* 20(3), 2004,
375–387. Smart Software patented it in the US (US 6,205,431, filed 29 Oct 1998, granted 20 Mar 2001). Google Patents lists it as
"Expired – Lifetime", anticipated expiration 29 Oct 2018. Google states that this status is an assumption, not a legal conclusion.
**I am not a lawyer;** before commercial use, a patent professional should confirm the expiry and that there is no live patent in
another country.

**Differences from the published method:**

| Published (patent claims 3–8) | SCIE | Effect |
|---|---|---|
| Zero or non-zero months follow a two-state Markov chain (dry spells and busy spells) | Months drawn independently | SCIE ignores runs of demand. See A1 below. |
| Jitter S = 1 + INT(x + Z√x); if S ≤ 0, S = x | max(1, round(x + Z√x)) | Very small difference for sizes of 1–2 units. |
| The paper's comparison uses a fixed lead time | Fixed lead time (no lead-time spread) | See A4 below. |

## 2. Assumptions

| # | Assumption | Holds when | Breaks when |
|---|---|---|---|
| A1 | Months are independent | demand months come at random | demand comes in runs (a project, a season, a contract) or long dry spells |
| A2 | The last 24 months represent the next lead time | stable demand | a trend, a level change, end of life, a new big customer |
| A3 | Recorded zeros are true zero demand | sales are not lost silently | lost sales during stock-outs are recorded as zero (censored demand) |
| A4 | The lead time is known and fixed | reliable suppliers | lead times vary widely (the bootstrap leaves out lead-time spread) |
| A5 | Size variation is like a Poisson count (variance about the mean) | many small independent orders | sizes are fixed multiples (always 50 or 100), or one customer's orders |
| A6 | Past large orders could happen again at random | large orders are unplanned | large orders are known in advance (order book, call-offs, projects) |

## 3. Known limitations (synthetic evidence)

- **Lumpy demand: 95% of demand served is not reached.** Occasional reached at most 90.7% of demand served at 30 days and 95.5%
  at 60 days, even at the 99.5% setting. The replay year had larger orders than the 24 training months, which no resampling of
  the training months can produce.
- **Stock-outs fall at a price.** Stock-outs are 65% fewer at 30 days, with £1,624 more stock per product. At equal demand served,
  the shadow is no more efficient than the approved method (`OCCASIONAL-90-RETEST.md`).
- **Minimum history.** The bootstrap needs at least 12 past lead-time windows: 11 months plus the lead time in whole months, so
  12 months for a one-month lead time. It samples at most the last 24 months, so a short history gives a narrow base. Below
  that, the fallbacks apply.
- **All evidence so far is synthetic.** The library generates months independently, as A1 assumes, so it cannot test A1, A3 or
  A6.

## 4. What real-world evidence would show it is unsuitable

To test on the first real dataset, per Occasional product (segment results where n ≥ 10):

| Test | Disproves suitability if | Assumption |
|---|---|---|
| **Calibration.** Over the replay year, the share of lead-time windows whose actual demand exceeds the bootstrap reorder point. | Clearly above the expected miss rate (for example, more than twice 5% at the 95% setting, judged with a binomial interval). | all |
| **Runs.** A runs test, or the lag-1 autocorrelation, of zero/non-zero months. | Significant clustering in a meaningful share of products. Then the Markov version (as published) or a block bootstrap is needed. | A1 |
| **Stability.** The last 6 months against the earlier 18. | Frequent level changes or end-of-life patterns; the reorder point then overshoots or undershoots. | A2 |
| **Stock-outs in the history.** Zero months that coincide with zero stock on hand. | Frequent coincidence: demand is understated, and the reorder point is too low. | A3 |
| **Lead-time spread.** Purchase-order lead times. | Coefficient of variation above about 0.3: lead-time spread must be added. | A4 |
| **Order sizes.** The spread of non-zero sizes, and the share from the largest customer. | Fixed multiples, or one customer dominating: an order-book rule fits better than a forecast. | A5, A6 |
| **Business result.** Replay stock-outs and stock £ against the approved method. | No fewer stock-outs than the approved method, or extra stock the business judges not worth it. | — |

**If any of the first three fail broadly, the Occasional shadow method should not be offered for switch-over** until it is
revised. The choice of revision follows the failure: a Markov or block bootstrap for A1, a shorter or weighted window for A2,
demand correction for A3.
