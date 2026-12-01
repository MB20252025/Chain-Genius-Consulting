# Paused versus discontinued: can SCIE tell them apart? (investigation, 29 Nov 2026)

**Status:**
- This is an investigation and a proposal only. **Nothing here is implemented.**
- Stage 1 behaviour and Fading detection are unchanged.
- All measured figures are **synthetic**; the labels "paused" and "discontinued" in them come from how the test products were
  *built*, not from any customer.
- Inventory figures are stock **values**, not money lost or saved.

## 1. Answer

1. **From the demand history alone, SCIE cannot distinguish a temporarily paused product from a discontinued one at the moment it
   goes quiet.**
   - The difference between them lies in the future (whether demand comes back), not in the past.
   - Demonstration (`tools/fading-stage1/paused-vs-discontinued-history.js` → `fading-stage1/pvd-history-identity.json`): in **21
     of 21** synthetic pairs, a discontinued-to-zero product and a paused product built on the same base series have **identical
     demand histories** up to the month before the paused one returns.
   - Today's detection gives them **identical profiles at all 210 cuts compared**; both are suspected at 107 of them.
   - Any rule that looks only at past demand, whatever its thresholds, must give such a pair the same answer.
   - This is why "no evidence-only confirmation" (your decision 6) is the right rule. A zero-demand period of any length does not show
     discontinuation.
2. **Reliable separation needs information about intent.** Several fields in the standard SCIE workbook already carry some of it,
   and the engine does not use them for this today (§2).
3. **Classification has value only if paused products are rarely called discontinued** (§5).
   - Calling a discontinued product "paused" costs only the stock Stage 1 already holds.
   - Calling a paused product "discontinued" costs stock-outs when it returns.
   - So any classification must demand strong evidence before saying "discontinued", and must default to Stage 1 when unsure.
4. **Running a discontinued product down (the v4 shadow's "no reorder") is not the right policy even when the label is right**, if
   any demand remains.
   - Synthetic long fades that keep 3–12% of their old demand had **548 stock-outs a year** (30 days; 120 products) when run down.
     They had **0** under Stage 1 and 3 under the approved policy.
   - The better target for a confirmed discontinuation is the **approved policy**, which follows the falling forecast, not "stop
     ordering".

## 2. Indicators available in the standard workbook (none of them is used for this today)

| Indicator | Where | What it suggests | Reliability, and how it fails |
|---|---|---|---|
| `Active_YN` = N | Products sheet (standard format; also in Northstar) | the customer says the product is not active, i.e. **discontinued** | Strongest, because it is the customer's own statement. It fails if the flag is maintained carelessly: all 50 Northstar products are "Y", and many systems leave the default. A "Y" says little; an "N" says a lot. |
| `Forecast_Units` > 0 for the coming months | Demand History sheet | the customer still plans to sell, i.e. **paused** (or active) | Moderate. It fails if forecasts are copied from history, never updated, or blank. Today SCIE uses it only for forecast accuracy. |
| `Allocated_Qty` > 0 | Inventory sheet | stock is already promised to customers, i.e. **not discontinued** | Moderate to strong for "still wanted". It fails on stale allocations. |
| Open production orders for the product | Production Orders sheet (`Order_Status`, planned dates) | the business intends to make more, i.e. **paused** | Strong where present. Not every business plans this way. |
| Open purchase orders for its BOM materials | Purchase Orders sheet with the BOM | **paused**, if the materials are unique to the product | Weak to moderate, because materials are often shared. |
| `Customer_Orders` falling to 0 after many customers, or after one | Demand History sheet | a single customer stopping suggests a lost account; many stopping together suggests a market or product issue | Weak on its own. It helps explain a pause; it does not decide one. |
| A new product in the same `Product_Family` with a `Launch_Month` near the fade | Products sheet (optional launch columns) | **replacement**, so the old product is likely discontinued | Moderate. It needs a product family to be filled in, and families can hold unrelated products. |
| Earlier gaps that returned at the same calendar months | the demand history itself | **seasonal pause** | Moderate, and only with at least two years of history. It is still probabilistic. |
| Residual demand (some sales continue at a lower level) | the demand history itself | **not a clean stop**: whatever the label, the product still needs stocking | Strong for the *policy* question ("is there demand to serve?"), not for the label |

**Not available without a data-contract change:** a status column with a discontinuation date, a replacement SKU or a last-buy
date. You decided earlier not to add a customer column for Fading, so these are noted only as a future option. Adding one would
need your approval of a data-contract change.

## 3. Proposed classification (for approval later; not implemented)

Fading detection stays exactly as it is. It decides only **"suspected"**. The proposal adds a review sub-state for suspected
products, from the fields above:

| Sub-state | Evidence required | Proposed policy while suspected |
|---|---|---|
| **Discontinued (customer-stated)** | `Active_YN` = N, or an explicit discontinued answer recorded in a review (forecast history). **Never inferred from demand alone.** | the **approved policy** (it follows the falling forecast and keeps serving residual demand). Not "run down", unless the customer also states there is no further demand. Advisory flag: "marked discontinued by you; stock is no longer protected above the approved level". |
| **Likely paused (forward signal)** | at least one forward signal: open allocation, open or planned production order, customer forecast > 0 for the next months, or a repeating seasonal gap | **Stage 1** (unchanged). Advisory flag naming the signal. |
| **Uncertain (default)** | none of the above | **Stage 1** (unchanged); the current review wording |

**Why the default is Stage 1:**
- The cost of wrongly protecting a discontinued product is extra stock, which is visible and reversible at the next review.
- The cost of wrongly running down a paused product is stock-outs when demand returns. That is harder to recover, and it falls on
  customers.

**Uncertain cases:**
- They stay on Stage 1 with the review flag.
- If you approve it, a recorded customer answer in forecast history would move a product to "discontinued".
- Time alone never moves a product, consistent with decisions 5 and 6.

## 4. Effect on reorder point, safety stock and excess (synthetic, measured; sums of replayed products, 3 seeds pooled)

The policies are applied **while the product is suspected**: approved; run down (no reorder: the v4 shadow); Stage 1 (the
implementation).

**30 days:**

| Group (products) | Policy | Average stock value | Excess value | Stock-outs per year | Units not served per year, at unit cost |
|---|---|---|---|---|---|
| Discontinued to zero (120) | approved | £4.36M | £4.36M | 0 | £0 |
| | run down | £3.32M | £3.32M | 0 | £0 |
| | **Stage 1** | **£6.34M** | **£6.34M** | 0 | £0 |
| Discontinued, residual 3–12% (120) | approved | £2.95M | £2.66M | 3 | £305 |
| | run down | £3.24M | £3.00M | **548** | £152,888 |
| | **Stage 1** | £4.87M | £4.58M | 0 | £0 |
| Library fades (120) | approved / run down / Stage 1 | £2.50M / £2.87M / £2.92M | £2.12M / £2.50M / £2.55M | 18 / 17 / 17 | £28,537 / £36,995 / £36,995 |
| Paused (240) | approved | £6.15M | £4.12M | 502 | £1,601,783 |
| | run down | £5.97M | £4.11M | **655** | £3,256,364 |
| | **Stage 1** | £9.58M | £7.15M | **86** | £665,201 |
| Repeated gaps (240) | approved / run down / Stage 1 | £6.36M / £9.51M / £9.80M | £5.03M / £8.18M / £8.47M | 0 / 0 / 0 | £0 |

**What a classifier would be worth (the whole synthetic set above, 30 days):**

| Scenario | Average stock value | Stock-outs per year |
|---|---|---|
| Stage 1 for every suspected product (today's shadow) | £33.52M | 103 |
| Run down every suspected product (v4) | £24.91M | **1,220** |
| **Perfect** classifier; discontinued → run down | £28.81M | 651 (the residual-demand products stock out) |
| **Perfect** classifier; discontinued → approved | **£29.19M (−13% against Stage 1)** | **107** |
| …with 5% of paused products called discontinued | £28.98M | 133 |
| …with 10% | £28.84M | 151 |
| …with 25% | £27.53M | 252 |
| …perfect on paused, 25% of discontinued called paused | £30.62M | 108 |
| …perfect on paused, 50% of discontinued called paused | £31.75M | 102 |

**At 60 days the pattern is the same:**
- Stage 1 for all: £54.02M and 164 stock-outs;
- perfect classifier to approved: £47.31M (−12%) and 166;
- 10% of paused products wrong: 210 stock-outs;
- 25% wrong: 323.

**Reading:**
- The prize for a good classifier is **about 12–13% less stock value** across suspected products, at about the same stock-outs.
  That is the upper bound, with perfect labels.
- **Each 5 points of paused products wrongly called discontinued add roughly 20–30 stock-outs a year** in this set (about 480 paused and repeated-gap products).
- **Wrongly calling a discontinued product paused costs only stock:** stock-outs unchanged, the saving shrinks.
- Hence the asymmetric evidence rule in §3.
- "Units not served at unit cost" is a value of units, not lost margin. The cost of a stock-out to a customer is unknown.

**Caveats:**
- These are synthetic constructions. Real discontinuations may taper, leave spares demand, or be preceded by a last-buy spike.
- The classifier scenarios assume the label is known from the first suspected month, which is optimistic.
- In the replay, the approved policy is applied in every month for a product labelled discontinued, not only while it is
  suspected (a modelling simplification).
- Misclassified products are chosen by a hash of the product id.

## 5. How a classification would be tested

1. **T7 first.** The framework in `t7/` measures how well today's detection does against a customer's own active / paused /
   discontinued list. That comes before any classifier.
2. **Audit the signals on the same data:**
   - for each indicator in §2, how often it is present;
   - how often it agrees with the ground truth (sensitivity and specificity, by class);
   - how far ahead it appears.
   These measurements belong in the T7 report. No real figures exist yet.
3. **Error targets, asymmetric and provisional, for you to set:**
   - paused called discontinued: e ≤ 5%;
   - discontinued called paused: f is not constrained (it costs stock only).
4. **Replay consequences:** the T7 tool's day-by-day replay, run with the proposed sub-state policy, compared with Stage 1 and
   approved.
5. **Synthetic tests only of mechanics.** For example: an `Active_YN` = N product gets the approved policy; a product with an open
   allocation stays on Stage 1. Synthetic labels are never evidence of accuracy.

## 6. Risks of false classification

| Error | Consequence | Mitigation |
|---|---|---|
| Paused called discontinued | stock-outs when demand returns (measured above), a lost customer, expediting | evidence-only-from-customer rule; Stage 1 default; review flag |
| Discontinued called paused | stock held above approved (Stage 1's known excess, T4 (a)) | visible in the review list; a customer flag moves it |
| A stale `Active_YN` = Y | no harm: it falls back to "uncertain", i.e. Stage 1 | — |
| A stale `Active_YN` = N on a live product | under-protection: approved policy instead of Stage 1, which is still the approved policy customers have today | show the flag and the date in the review, and ask for confirmation when demand reappears |
| Forecast copied from history | false "paused" signal | treat a forecast that equals trailing actuals as no signal (to be measured in T7) |
| Shared materials on purchase orders | false "paused" signal | use only materials unique to the product |

## 7. Recommendation

1. **Keep Stage 1 as it is**, as the default for every suspected product.
2. **Do not infer discontinuation from demand.** This is consistent with decision 6, and §1 shows it cannot be done reliably.
3. **Next evidence step:** run T7 with the signal audit (§5.2) on the first real dataset.
4. **Then decide** whether to approve the sub-state proposal in §3. Its first and cheapest element is honouring `Active_YN` = N →
   approved policy; it needs no new data.
5. **Separately**, the residual-demand finding argues that "run down" should not be the policy for any suspected product with
   remaining demand. Today's approved behaviour does not run anything down, so customers are not affected.
