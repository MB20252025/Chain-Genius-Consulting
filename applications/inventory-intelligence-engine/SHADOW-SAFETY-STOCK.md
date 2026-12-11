# Shadow run: SCIE-calculated safety stock where none is recorded (option B)

**Status: SHADOW ONLY.** On 11 Dec 2026 the owner approved option B for development and shadow testing only. Nothing here is
in customer-facing findings, reports or recommendations, and nothing is switched on. The owner will review these results and
the real-data evidence before any decision.

- **Module:** `js/shadow/ss-calc-shadow.js`. It is not loaded by the app and is left out of the online demo.
- **Tests:** `tests/test-ss-calc-shadow.js` (18 checks) and the public-data runner.

## Rules implemented

- **A safety stock the business has recorded is never replaced.** This includes a recorded 0. The test proves that items with
  a recorded figure keep exactly the results they have when every figure is supplied.
- **A figure is calculated only where none is recorded and the data supports it:**
  - 6 or more months of demand history;
  - sales in at least half of those months (very irregular demand is excluded, because the calculation assumes roughly
    steady demand);
  - a lead time of any kind.
- **Items that don't qualify** keep today's behaviour: no ordering advice, with the reason stated (for example "demand too
  irregular to calculate (sales in 3 of 12 months)").
- **Every calculated figure is labelled** "SCIE-calculated (none recorded)".
- **Confidence is capped:**
  - High needs 12+ months, sales in 80%+ of months, and a lead time supplied or measured from 5+ orders;
  - Low applies whenever the lead time is assumed;
  - Medium otherwise.
  - The item's own confidence is lowered to the cap, never raised.
- The calculation itself is the engine's approved one (z = 1.65 by default; demand variability and lead-time variability). It
  is unchanged.

## Results (11 Dec 2026)

| Data | Recorded | Calculated | Not calculated | Critical before → after | Notes |
| --- | --- | --- | --- | --- | --- |
| Northstar (fictional), as supplied | 150 | 0 | 0 | 16 → 16 | nothing changes |
| Northstar, half the safety stocks blank | 75 | 75 | 0 | – | the 75 recorded items are identical to the fully supplied run |
| Northstar, none recorded | 0 | 150 | 0 | – | materials with ordering advice: 0 → 100 |
| Retailer copy (lead times assumed), none recorded | 0 | 50 | 0 | 1 → 2 | all capped at Low (assumed lead times) |
| **SupplyGraph (real FMCG manufacturer), none recorded** | 0 | 31 | **10** | **18 → 34** | the 10 were too irregular; all 31 capped at Low (assumed lead times) |

## What the real data says

1. **The rules work as designed.** Customer figures are untouched, irregular demand is excluded with a reason, and every
   calculated figure is labelled and capped.
2. **On the real manufacturer, critical products nearly double (18 → 34).** Two causes, neither a fault in the rule:
   - the dataset's stock is derived from production and issue flows, not recorded, so many products show little or no stock;
   - every lead time is the assumed default.

   That is why all 31 calculated figures are capped at Low. A customer seeing "34 critical, Low confidence" is being told
   the truth. It is still a lot of red for a first meeting.
3. **I recommend these two refinements before any customer-facing decision:**
   - **Show calculated-safety-stock findings separately**, as "Based on safety stock SCIE calculated (Low confidence): N
     products", rather than mixing them into the main critical count.
   - **Ask for lead times in the data request.** Even rough supplier lead times move calculations from Low to Medium.

## Decision needed later (not now)

Whether to release option B to customers, with or without the two refinements above. My recommendation is to wait for the
first real customer workbook and compare its shadow results with the customer's own view of which products are genuinely at
risk.
