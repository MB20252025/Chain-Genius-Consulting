# Occasional products: the 90% target retest (28 Nov 2026)

Owner instruction of 28 Nov 2026, item 2: find the roadmap statement supporting a 90% target for Occasional products, retest at
90% for 30- and 60-day lead times, and create `ROADMAP-AMENDMENT-A2.md` only if the target is both justified and achieved.

**Result: not justified and not achieved. No A2 has been created.** Amendment A1 and its 95% target are unchanged.

All figures are synthetic: the held-out library (76 Occasional products), months 25–36 replayed day by day,
`tests/stage3c/inventory-eval.js`.

## 1. The roadmap statement: none found

I searched `ROADMAP.md`, `ROADMAP-AMENDMENT-A1.md`, `FORECAST_HISTORY_SPEC.md`, `M1-DESIGN.md`, the Tag-6 outstanding
roadmap, the Stage 3B blueprint, every other Markdown file in the repository, and past conversations. **No statement supports a
90% target for Occasional products.**

My earlier recommendation said to "follow the roadmap's own segment defaults". **That was wrong. The roadmap has no segment
defaults.** I withdraw it.

What the roadmap does say goes the other way:

- `ROADMAP.md` §8, decision 4: "Service level held at 95 % throughout the Phase 2 evaluation; other settings what-if only."
- `ROADMAP.md` Phase 4 scope lists "adjustable service levels" as later work, needing real data and your approval of the
  switch-over.

The only 90% figures in the roadmap are profile-accuracy criteria (for example "≥ 90 % per pattern") and the lowest of the
frozen replay targets (90/95/98%). Neither is a service target for a segment.

## 2. Retest at 90% demand served

The method is the same as A1's. The segment's total demand served and total stock in pounds form a curve for each method across
the 90/95/98/99/99.5% settings, read at 90% by linear interpolation, never by extrapolation.

| Lead time | Approved: highest demand served reached | Shadow: highest reached | Stock at 90% served: approved | Stock at 90% served: shadow | Verdict at 90% |
|---|---|---|---|---|---|
| 30 days | 87.1% (at the 99.5% setting) | 90.7% | **not reached** | £412,671 (between the 98% and 99% settings) | **not measurable: not met** |
| 60 days | 90.2% (at the 99.5% setting) | 95.5% | £456,504 | £476,154 | stock ratio **1.043**: the shadow needs **4.3% more** stock for the same demand served; non-inferiority needs ≤ 1.02 (the upper bound of the 95% interval), so this is **not met** |

With lead-time uncertainty (30% coefficient of variation) and supplier minimums (2 months), at 30 days, the approved method
still never reaches 90%. So the 90% comparison is not measurable there either (`inventory-eval-v3-30d-ltcv03.json`,
`-30d-moq2.json`).

**Reading.** The shadow serves more of the demand of Occasional products only because it holds more stock. At equal demand
served it is no more efficient than the approved method, and at 60 days it is slightly less efficient. A 90% target would not turn
this into a pass, and it would not be justified by the roadmap.

## 3. Stock uplift in pounds, with the stock-out reduction (95% setting, as A1)

76 Occasional products:

| | 30-day lead time | 60-day lead time |
|---|---|---|
| Average stock: approved → shadow | £236,090 → £359,547 | £335,530 → £490,352 |
| **Extra stock, whole group** | **+£123,457 (+52%)** | **+£154,822 (+46%)** |
| **Extra stock per product** | **+£1,624** | **+£2,037** |
| Stock-outs per product-year | 1.12 → 0.40 (−65%) | 1.20 → 0.62 (−48%) |
| Stock-outs avoided per year, whole group | about 55 | about 44 |
| Extra stock per stock-out avoided each year | about £2,250 | about £3,520 |
| Stock-out days per product-year | 4.17 → 2.21 | 4.14 → 2.26 |
| Demand served | 82.9% → 88.3% | 85.0% → 90.7% |
| Hindsight excess (stock that a perfect forecast would not have needed) | £144,202 → £256,767 | £229,917 → £374,237 |
| Purchases in the replay year | £544,587 → £574,222 (+5%) | £553,474 → £589,990 (+7%) |

The "extra stock per stock-out avoided" figure is capital tied up, not an annual cost. Turning it into a cost needs a holding-cost
rate, which the synthetic data does not support. A fresh run of the evaluation tool tonight reproduced these figures exactly.

## 4. Recommended next step

- **Leave A1 and its 95% target unchanged.** Keep Variable and Occasional recorded as **not met**.
- **Don't set a 90% target** on the present evidence: no roadmap support, and no pass even at 90%.
- **The question for real data** is not which target to use. It is whether about £1,600–£2,000 of extra stock per Occasional
  product is worth about two-thirds fewer stock-outs for that business. If you want that trade-off measured formally, a later
  amendment could add a "stock-outs avoided per £ of extra stock" criterion. That is your decision, and it is not proposed here.
- **Before any switch-over**, check Occasional on the first real dataset. If its large orders are known customer orders placed
  ahead, a forecast is the wrong tool and an order-book rule would serve better.
