# Evidence for the Green, Amber and Red decisions

Recorded 13 Dec 2026 (owner brief "Prepare Chain Genius for its first live customers", section 5). Produced by
`platform/tests/qc-evidence.test.mjs`; regenerate with `QC_EVIDENCE_OUT=... node tests/run.mjs tests/qc-evidence.test.mjs`.

**What was done.** Each scenario is a fictional business with one known problem planted in otherwise clean data (or none),
sent through the real automated pipeline exactly as a customer's data is: column matching as the portal proposes it, SCIE's
readiness check, SCIE's engine, the PDF built by the browser, the quality rules (`platform/src/lib/qc.js`), then released,
held or returned. The expected decision for every scenario was written down **before** running, as a careful consultant would
decide it. The examples customers can try are included with their published expected outcome. Automatic release was on
(`AUTO_RELEASE = "green"`), as it would be once approved.

**Result: 14 of 15 decisions agree with the expected decision; 1 differs, explained below.** 12 scenarios had a problem planted or too
little data: none was released automatically. 3 had clean data: not all were released automatically.

| Scenario | Problem planted | Expected | Decided (rules) | What happened | Agrees |
| --- | --- | --- | --- | --- | --- |
| clean | nothing: complete, consistent data | GREEN | GREEN  | released | yes |
| clean-12-months | nothing, with 12 months of sales instead of 24 | GREEN | GREEN  | released | yes |
| clean-no-orders | no purchase orders; supplier lead times stated in the supplier list, products linked by the product list's Supplier column | GREEN | AMBER A-LIMITED | held | explained (below) |
| no-orders-unknown-supplier | no purchase orders, and the product list names suppliers the supplier list does not have | AMBER (A-LEADTIME) | AMBER A-LIMITED, A-LEADTIME | held | yes |
| short-history | only the last 5 months of sales | RED | RED  | returned | yes |
| missing-costs | no cost for 12 of 40 products, in the stock count and the product list | AMBER (A-VALUE) | AMBER A-LIMITED, A-DQ-HIGH, A-VALUE | held | yes |
| on-order-mismatch | stock count shows 60 on order for 3 products with no open purchase order | AMBER (A-VERIFY) | AMBER A-VERIFY | held | yes |
| no-lead-times | no purchase orders and no supplier lead times | AMBER (A-LEADTIME) | AMBER A-LIMITED, A-VERIFY, A-LEADTIME | held | yes |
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

**Explained difference: clean-no-orders.** Expected GREEN before running. With the supplier links, A-LEADTIME no longer fires (lead times come from the supplier list, shown per product). The report is still held AMBER by A-LIMITED: SCIE's readiness check says lead times are stated rather than measured, and supplier performance cannot be assessed without purchase orders. That limitation is real and the report states it; whether a report whose only limitation is this may be released automatically is an owner decision (it would make shops without purchase orders eligible for automatic release).

**What this shows.** On these scenarios the rules hold every planted problem and release clean data, including a clean
variant chosen to catch over-caution (a year of history instead of two). The one difference is a shop with no purchase orders: its
lead times now come from the supplier list (no longer assumed), but SCIE's readiness check still calls them limited (stated,
not measured) and supplier performance unavailable. Releasing such reports automatically is an owner decision.
Several held reports cite more than one rule: the rules are cautious, which is intended before real customers.

**What it does not show.** These are invented businesses. Real exports have problems no scenario anticipated, so this is
evidence the rules are sensible, not proof they are accurate on real customers.

**Rules version 2026-12-13b.** Since the first evidence run: R-FACTS (the report is never released if
SCIE's figures cannot be read: fail safe), A-STALE (stock count over 60 days old, or over 60 days from the latest sales
month), and every decision now stores its evidence (the figures each rule looked at) and the rules version.

## Recommendation: the evidence needed before automatic release is switched on

Keep `AUTO_RELEASE` off in production. Every report waits for the consultant, who approves or withdraws it; the portal
records each decision beside the rules' verdict (Admin › Business, "Validating the release rules"). Switch it on only when
all of these are true:

1. **At least 30 real reports reviewed**, from at least 10 different businesses and at least three kinds of business (for
   example retail, wholesale, manufacturing), so one customer's data does not dominate.
2. **No false GREEN:** of the reports the rules called GREEN, none was withdrawn or materially corrected by the consultant.
   A single one means stop, find which rule missed it, add or tighten that rule (with your approval), and count again.
3. **At least 5 GREEN reports approved unchanged.** Without them there is no evidence the rules ever release anything.
4. **AMBER is not mostly noise:** if more than half of AMBER reports are approved unchanged, the rules hold too much; adjust
   the rule causing it before switching on (otherwise automation saves little).
5. **Every RED was right:** the customer could not have been given a sound report from that data.

Then switch on for the Free Health Check first (lowest stakes), keep REVIEW_FIRST_REPORTS = "on" (every customer's first
report still checked), and look at a sample of released reports each week. Expect about two months of real trading to
reach 30 reports, depending on demand.
