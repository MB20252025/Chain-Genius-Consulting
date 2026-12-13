# Evidence for the Green, Amber and Red decisions

Recorded 13 Dec 2026 (owner brief "Prepare Chain Genius for its first live customers", section 5). Produced by
`platform/tests/qc-evidence.test.mjs`; regenerate with `QC_EVIDENCE_OUT=... node tests/run.mjs tests/qc-evidence.test.mjs`.

**What was done.** Each scenario is a fictional business with one known problem planted in otherwise clean data (or none),
sent through the real automated pipeline exactly as a customer's data is: column matching as the portal proposes it, SCIE's
readiness check, SCIE's engine, the PDF built by the browser, the quality rules (`platform/src/lib/qc.js`), then released,
held or returned. The expected decision for every scenario was written down **before** running, as a careful consultant would
decide it. The examples customers can try are included with their published expected outcome. Automatic release was on
(`AUTO_RELEASE = "green"`), as it would be once approved.

**Result: 13 of 14 decisions agree with the expected decision; 1 differs, explained below.** 11 scenarios had a problem planted or too
little data: none was released automatically. 3 had clean data: not all were released automatically.

| Scenario | Problem planted | Expected | Decided (rules) | What happened | Agrees |
| --- | --- | --- | --- | --- | --- |
| clean | nothing: complete, consistent data | GREEN | GREEN  | released | yes |
| clean-12-months | nothing, with 12 months of sales instead of 24 | GREEN | GREEN  | released | yes |
| clean-no-orders | no purchase orders, but supplier lead times stated in the supplier list | GREEN | AMBER A-LIMITED, A-LEADTIME | held | explained (below) |
| short-history | only the last 5 months of sales | RED | RED  | returned | yes |
| missing-costs | no cost for 12 of 40 products, in the stock count and the product list | AMBER (A-VALUE) | AMBER A-LIMITED, A-DQ-HIGH, A-VALUE | held | yes |
| on-order-mismatch | stock count shows 60 on order for 3 products with no open purchase order | AMBER (A-VERIFY) | AMBER A-VERIFY | held | yes |
| no-lead-times | no purchase orders and no supplier lead times | AMBER (A-LEADTIME) | AMBER A-LIMITED, A-LEADTIME | held | yes |
| negative-stock | negative stock on hand for 4 products | AMBER | AMBER A-LOW-URGENT, A-DQ-HIGH | held | yes |
| unknown-sales-codes | a quarter of sales rows for product codes not in the product list or stock count | AMBER | AMBER A-DQ-HIGH | held | yes |
| example:pet-shop | Held for a person: the stock count shows rabbit nuggets on order, but no purchase order supports it ("Verify first"). | AMBER | AMBER A-VERIFY | held | yes |
| example:builders-merchant | Held for a person: an urgent reorder rests on low-confidence data, and allocated stock exceeds usable stock for some items. | AMBER | AMBER A-LOW-URGENT, A-DQ-HIGH | held | yes |
| example:manufacturer | Held for a person: stock on order for materials is not backed by open purchase orders (a reconciliation gap). | AMBER | AMBER A-LOW-URGENT, A-DQ-HIGH | held | yes |
| example:messy-pet-shop | Held for a person: only 9 months of sales, duplicate records and missing costs limit the analysis. | AMBER | AMBER A-LIMITED, A-LOW-URGENT, A-DQ-HIGH, A-LEADTIME | held | yes |
| example:new-gift-shop | Too little sales history: SCIE does not release a report, and tells the business what to add. | RED | RED  | returned | yes |

Rules: A-VALUE stock cost missing for over 20% of stocked items; A-VERIFY a finding SCIE marks "verify first" (here the stock
report and the purchase orders disagree); A-LEADTIME over half of lead times assumed; A-DQ-HIGH a high-severity data-quality
issue; A-LOW-URGENT an urgent finding resting on low-confidence data; A-LIMITED an analysis limited by the data. RED at
intake: SCIE's readiness check says the data cannot support the main analyses, and the customer is told what to add.

**Explained difference: clean-no-orders.** Expected GREEN before running; decided AMBER, and the rule is right about the report: SCIE's engine does not use supplier-list lead times for products bought in (only measured ones, from purchase orders), so this report's reorder advice rests on assumed lead times. The gap is in the analysis, not the rule: letting the reseller analysis use stated supplier lead times when no purchase orders exist needs the owner's approval (reseller reorder rule).

**What this shows.** On these scenarios the rules hold every planted problem and release clean data, including a clean
variant chosen to catch over-caution (a year of history instead of two). The one difference is the rule correctly describing a
report whose advice rests on assumed lead times; it points to an improvement in the analysis, not the rules.
Several held reports cite more than one rule: the rules are cautious, which is intended before real customers.

**What it does not show.** These are invented businesses. Real exports have problems no scenario anticipated. The test that
must pass before automatic release is switched on for real customers is the one on Admin › Business, "Validating the release
rules": the rules' decisions compared with the consultant's own decisions on the first real reports. Recommended threshold
before switching on: at least 20 real reports reviewed, no report the rules called GREEN that the consultant would have
withdrawn or corrected, and no more than one in five AMBER reports approved unchanged (otherwise the rules are holding too
much and need adjusting, with the owner's approval).
