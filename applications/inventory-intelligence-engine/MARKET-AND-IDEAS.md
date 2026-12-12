# Market review and product ideas

12 Dec 2026. This document separates what was **verified** from public review sites from what is an **assumption** (my
judgement, not yet tested with customers). It contains no prices.

## What the market shows

### Verified from public reviews and listings, Dec 2026

- **Netstock**
  - G2 rates it 4.6 from about 180 reviews, and its "time to implement" figure is 3 months.
  - Reviewers praise forecasting and ease of use.
  - Recurring complaints are missing features, data-management problems (no roll-ups, no automated extraction), a learning
    curve and a difficult set-up.
  - One Software Advice reviewer reported issues found months after implementation that cost thousands in unnecessary
    inventory.
  - Sources: g2.com/products/netstock; softwareadvice.com Netstock reviews.
- **EazyStock**
  - G2 rates it 4.4 from about 65 reviews, roughly half from small businesses.
  - Reviewers praise ease of use and support.
  - Complaints are interface design, a steep learning curve and implementation delays.
  - One UK reviewer said no software handles sporadic, project-driven lines with very long lead times.
  - Sources: g2.com/products/eazystock; capterra.co.uk.
- **GMDH Streamline**
  - G2 rates it 4.4 from about 260 reviews.
  - Reviewers praise forecasting accuracy.
  - Complaints are limited customisation and data-management issues.
  - Source: G2 comparison page.
- **Small online sellers** are pointed to Shopify-focused tools such as Inventory Planner and Stocky (Shopify community).
- **Large UK consultancies** offer supply-chain "health checks" as consulting projects, for example BDO. They are not aimed at
  small businesses and publish no fixed prices.

### Assumptions, to test with the first customers

- The established tools are subscriptions that need integration and someone to run them daily. A 20–200 person UK business
  without a planner often does not want another system. It wants someone to tell it what is wrong.
- Data quality is the real obstacle (reviews repeatedly mention data-management problems). A consultant who cleans and
  matches the data is worth more to a small business than a better algorithm.
- Nobody in this segment is honest about uncertainty: tools show recommendations without saying how reliable the data behind
  them is. SCIE's evidence-quality labels and "verify before ordering" are a genuine difference, if customers value them.

## Where SCIE should compete

| SCIE strength | Why it matters to a UK SME | Evidence |
| --- | --- | --- |
| No integration, no subscription, results in days | Avoids the 3-month implementations that reviews describe | Verified for competitors; SCIE timing to be measured with the first customer |
| A consultant prepares the data | Data problems are the most common complaint about software | Verified in reviews |
| Honest labels (evidence quality, verify first, never £0 for unknown) | Avoids "issues discovered months later" | Assumption that customers value this |
| Fixed-scope written report, repeatable quarterly | Easy to buy without a retainer | Assumption |

SCIE should **not** compete on daily replenishment, multi-channel order automation or ERP integration. Those are the
software vendors' strengths.

## Ideas

| # | Idea | Problem it solves | Why a customer pays | Effort | When |
| --- | --- | --- | --- | --- | --- |
| 1 | **"What SCIE would have told you" backtest.** Run SCIE on the customer's data as it stood 3–6 months ago and compare its warnings with what actually happened (stock-outs, excess) | Proof of value before buying; SCIE has no track record | Evidence from their own history, not a sales claim | Medium: re-run on truncated history plus a comparison page | **Now**: first sales tool, and it doubles as validation |
| 2 | **Year-end stock provision evidence pack.** Slow-moving, obsolete and no-demand stock with values and evidence, for the accountant and auditor | SMEs must justify obsolescence provisions every year end; usually done by guesswork | Fixed annual deadline, the finance director is the buyer, and auditors ask for it | Low: the classes and values already exist; it is a new report layout | **Next** (Priority 2) |
| 3 | **Accountant and bookkeeper partner channel.** Offer the Health Check through accountancy firms that serve stock-holding SMEs | Finding first customers; accountants see stock problems first | The accountant adds value for their client; we gain warm leads | Low technical, medium commercial | **Now** as a sales approach |
| 4 | **Supplier scorecard pack.** One page per supplier (on time, in full, lateness) that the customer can send to the supplier | Customers know a supplier is unreliable but have no evidence | Leverage in supplier negotiations | Low: the figures exist | Next |
| 5 | **"Before you place a big order" check.** Pay per use: the customer sends a planned order and current data; we confirm it against stock, on order and demand | Large orders placed on unreliable on-order data (exactly the Northstar problem) | Cheap insurance before a large purchase, with no retainer | Low: uses the existing analysis | Next |
| 6 | **Stock due-diligence review** for buyers, investors and insolvency practitioners: an independent view of stock quality and data integrity | Stock value on a balance sheet is often overstated | High value per job, urgent, paid by professionals | Medium: a report variant | Later |
| 7 | **Anonymised sector benchmarks** (stock days, excess share, supplier on-time rate) once there are 10+ customers | "Is our stock level normal?" | Unique data that no single tool has | Low technically; needs customers and consent | Later |
| 8 | **Supplier price-rise and tariff exposure.** For materials with low cover, the cost of a given price rise | A topical question for buyers | Scenario value | Medium | Later |
| 9 | **Data readiness check** (free): a short checklist that tells a prospect whether their export is good enough before they commit | Reduces wasted preparation and qualifies leads | Lead magnet | Low | Next |

Not recommended:
- **More analysis screens.** The customer sees the PDF, not the screens.
- **A self-service web app for customers.** It would compete with established tools on their strengths.
- **AI chat over the results.** It adds risk to accuracy and gives little proof of value.

## Investigations (12 Dec 2026, fourth batch)

### 1. Historical backtest ("what SCIE would have told you")

**What was tried.** I built a prototype outside the repository on the fictional Northstar data:
- roll finished-product stock back 1–4 months (stock + units sold since − units produced since);
- cut the sales history at that date;
- reopen purchase and production orders completed after it;
- run SCIE as it would have run then;
- compare the products it flagged with those below safety stock at the real snapshot.

**What happened.**
- The pipeline works end to end.
- The results on Northstar are poor: it caught 0–1 of the 3 products in trouble, with 2–3 false alarms.
- Northstar's shortages are planted data faults, not demand developing over time, so this says little about real data.
- More importantly, SCIE's risk classes describe the position **now** (cover against lead time), not a forecast months ahead.
  A backtest must use a horizon close to the lead time, or it will understate SCIE.
- The finished-goods rollback needs complete production and receipt records. Materials need consumption from the bill of
  materials, which is an estimate.

**Verdict.**
- Valuable as a **validation tool for us** on the first real customer's data, which needs their permission.
- **Not yet safe to sell as proof of value.** A poor or misleading backtest would damage credibility.
- Next step: run it on the first real workbook with a lead-time horizon, then decide.
- Effort to productise: medium.

### 2. Year-end stock provision evidence pack

**What SCIE already has:**
- stock class (excess, slow-moving, potentially obsolete, no demand);
- uncommitted stock and value at cost;
- months since the last sale;
- excess value.

**What is needed:**
- age bands (for example 6–12 months and over 12 months without sales);
- a one-page summary per band;
- an evidence table auditors can sample;
- a clear statement that **the provision percentage is the business's and auditor's decision, not SCIE's**.

**Limits.**
- Over-12-month bands need at least 24 months of sales history.
- With 12 months (as in Northstar) it can only show "no sale in the supplied period".

**Verdict.**
- Low effort, a clear buyer (the finance director, at a fixed date) and no new calculations, only a report layout.
- **Recommended as the next paid product after the Diagnostic.** Ask year-end customers for 24 months of sales.

### 3. Pre-purchase stock check

**What it would do.** The customer sends a planned order (items, quantities). SCIE shows for each line:
- current stock, stock on order and recent usage;
- weeks of cover before and after the order;
- whether the order pushes the item into excess;
- whether the on-order position is reliable (the new "verify" logic).

**What is needed.** An order-lines input and one new figure, "cover after this order". That is a new customer-facing
calculation, so it needs the owner's approval before it is built.

**Verdict.**
- A natural no-retainer service, and it directly reuses the "verify before ordering" logic.
- Effort: low to medium.
- **Recommended after the first customer.** Use it first as a manual service (run the analysis, write a short email) to test
  demand before building anything.
