# Chain Genius platform: the original commercial roadmap

The owner's twelve items, in his order. Kept intact; only the status changes as work progresses.
Statuses distinguish: **Built** (code written), **Tested** (automated tests pass locally and in CI), **Deployed** (on the live
site), **Verified live** (checked on the live site itself). Local tests passing never counts as complete.

Last updated 20 Dec 2026. Live version 545fb3b7 = commit a9d70ce (+ deploy request, 623464d), deployed 20 Dec 09:25; commit confirmed from the live version; 16 public files identical to that build; hosted smoke 21/21; 14 public pages checked live in Chrome at desktop and phone width (no errors, no sideways scrolling, no broken links). Later commits are built and tested, NOT deployed.

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | Customer accounts, login and access permissions | Deployed, verified live (hosted checks) | Registration, verification, terms, owner two-step sign-in, forced password change for issued accounts. |
| 2 | Free Health Check versus paid customer access | Deployed. Live: route and served code verified; a real Health Check not yet run live | The Health Check is a short report (SCIE's overview + "what the Diagnostic adds"); paid assessments print the full Diagnostic. One free Health Check per business. Owner to run the phone test. |
| 3 | Subscription-based permissions and locked/unlocked functionality | Deployed 19 Dec 17:55 (87df028); served code verified live | One definition of what each service includes (lib/catalog.js FEATURES/INCLUDES). Customers see it under Billing › Compare services, on the Health Check upgrade, and on each finished paid assessment ("What this assessment includes" / "Available to add"). No new subscriptions: services are bought once; the existing Quarterly Reviews are the only renewing items, the owner can switch them off, and a customer must explicitly agree to the quarterly renewal before checkout (checked by the server too). Entitlements enforce what can be sent (unchanged). |
| 4 | Secure separation of customer data | Deployed, tested | Every customer route checks membership; cross-business access tested (404). |
| 5 | Upgrading a Free Health Check to a paid assessment | Deployed. Live: route present (401 signed out), column and migration verified; no live upgrade run yet | Comparison, owner price, one tap; files and complete matching copied; payment at send; release email; data kept 30 days. Owner case label "Upgraded from Free Health Check": built, tested, NOT deployed. |
| 6 | Standard and Premium service structures and feature differences | Deployed 19 Dec 17:55; served code verified live | Standard = automated services; Premium = consultant support. Comparison table, and "Extra support from your consultant" with each price or "Quoted for each job". |
| 7 | The full customer journey | Partly | Sign-up → upload → matching → send → report → upgrade complete and tested. Remaining: renewal journey for the Quarterly Review, if kept. |
| 8 | Pricing and commercial model | Partly; owner decision | Prices are owner-managed. Live: Diagnostic prices are NOT set yet (customers see "Price on request"). |
| 9 | Genuine Stripe payment integration (history, failures, refunds, cancellations) | Partly | Built against Stripe test mode; live payments wait for the owner's approval. |
| 10 | Showcase account and realistic demonstration experience | Tested end to end locally; live: account exists, own password chosen, 5 assessments | tests/showcase.test.mjs (25 checks). The live journey itself is for the owner to run with the showcase login. |
| 11 | Remaining owner dashboard and customer functionality | Partly; the parts below deployed 19 Dec 17:55 and verified in the served code | Headings page. Prices page shows what each service includes; Business page "Free to paid" (Health Checks, delivered, upgrades, paid assessments, uploads) and "Payment problems" (failed, cancelled, refunded); Work page warns about emails that could not be sent; Outbox shows each email's status with "Send again". Existing: customers, requests, account data and deletion requests. |
| 12 | Commercial readiness: privacy, terms, retention, backups, recovery | Partly | Retention and recovery built. Terms wording on Stripe invoices awaits the owner's approval. |

## Data-mapping improvement work (alongside the roadmap)

- Heading recognition and the matching screen: deployed and verified live on the owner's 17 Dec upload (all four previously
  unconfirmed headings now recognised automatically).
- Goods received in a separate sheet (for example "PO Receipts"): deployed 19 Dec 17:55; on the live site it links all 762 receipts in the owner's 17 Dec file (read-only check). Offered to the customer, never
  automatic: receipts are linked to purchase-order lines by order number (and product, where both sheets have it); part
  deliveries are added up and the latest date used; open orders stay blank; receipts by order only, for orders with several lines,
  are not linked (no guessing). The linked fields are always "Likely" and wait for the person. Existing matches unchanged.
- Not yet: items missing from the data entirely (Item_Type, On_Order_Qty in the 17 Dec file) can only come from the customer.

## Website (deployed 19 Dec 19:19; pages verified live)

- New Get started page: the real journey from account to upgrade. Packages page: Free Health Check vs Diagnostic comparison generated from the same service definition as the portal (a test keeps them identical).
- Storage wording corrected everywhere: Cloudflare's Western Europe region (the database has a location hint, not an EU jurisdiction guarantee). "Stored in the EU" is no longer claimed.

## SCIE analysis (supplier performance: deployed 19 Dec 19:19)

- Supplier performance from purchase orders and goods received, in the reseller section, without changing the reorder calculation:
  products planned on a stated lead time the supplier's deliveries do not meet; suppliers taking longer recently; short deliveries;
  widely varying lead times on products already close to reordering. Each appears only when it changes what to do.
- Supplier table adds the slowest 1 in 10 lead time and the last 90 days. Findings are listed Act now, Act this week, Monitor.

## SCIE accuracy fixes from the owner's own 17 Dec data (deployed 19 Dec 19:19; verified on the live code against the owner's workbook, read-only)

Read-only run of the full analysis on the owner's workbook (anonymised log) found, and these commits fix:
- Stock held at 3 warehouses was analysed as 900 separate products (each with the product's full sales). When the stock list shows
  one row per product and location, "add them up" is now ticked for the customer and explained; it can be unticked. Real duplicates
  still get the warning.
- 329 overdue purchase-order lines were all "Act now: chase the supplier", including lines 685 days late (£3.5M recorded value).
  Now: up to 60 days late, chase (Act now); older, "check whether they are still coming" (Act this week, Verify first), because the
  reorder dates count them as arriving.
- "Reorder now" now says how many need a new order and how many depend on open orders; old overdue lines are not repeated as
  orders into excess; widely varying lead times need 12 deliveries and are not repeated for suppliers already reported as late.
- Plain text dates written 2025-11-01 are read without asking (they can only mean one thing); timestamps still ask.
- Figures checked against an independent recount from the raw sheets: lead-time medians agree within a day.

## SCIE changes in demand (deployed 19 Dec 23:20)

- New module js/analysis/demand-signals.js, read from the engine's results (no calculation changed), and a report section "Changes in
  demand" only when there is something to act on: sales rising well above the 12-month plan (Act this week if stock would reach
  safety stock within lead time + 7 days at the recent rate), sales falling well below plan with stock on order or long cover, one
  unusually large month lifting the plan, and the business's own forecasts consistently above or below actual sales.
- Not repeated: products the engine already reports as critical, excess, potentially obsolete or without demand; rises or falls that
  happened in the same months last year (season).
- Challenged on the owner's 17 Dec workbook and six example businesses: no findings, and each candidate's exclusion checked (already
  excess or obsolete, seasonal, or a single high month). The owner's data: sales read correctly (one row per product and month);
  260 of 300 products genuinely in excess (median cover 348 days), already reported by the engine.

## Stock availability, old orders and connected analysis (deployed 19 Dec 23:20; verified read-only)

- Stock-out before replenishment (RS-STOCKOUT-GAP, Act now): day by day over the lead time, with open orders on their expected
  dates (due date plus the supplier's usual lateness), products that run out before any new order could arrive; days without stock,
  units and sales value at risk; the recent rate when sales are rising. Not repeated for products the stock-health section already
  calls critical; when an open order rescues such a product, that is said instead (RS-CRITICAL-COVERED). On the owner's workbook:
  3 products, 25 product-days without stock, about £3,053 of sales at risk.
- Old open orders confirmed by the customer: the matching screen lists open lines over 60 days past due (judged at the stock date)
  and asks whether they are still coming: all, none, or one by one. Nothing changes without an answer; the answer is saved with the
  matching (and copied on a Health Check upgrade), applied to the analysed copy only, and stated in the report. The report says what
  is at stake: on the owner's workbook, 300 lines; if none are coming, 2 more products would run out within the lead time.
- Connected analysis: the demand findings now use the open orders from purchase orders (they were missed for resellers); "Reorder
  now" warns when a product's sales have fallen 40% or more (the suggested quantity, from the approved calculation, is unchanged).
- Representative business for challenging findings: tests/fixtures/representative-wholesaler.mjs ("Northfield Trade Supplies",
  fictional): growth, decline, a seasonal pattern, a one-off month, over-forecasts, a late supplier, receipts in their own sheet,
  old and recent overdue orders. tests/representative.test.mjs checks that each finding names exactly the intended products and that
  steady and seasonal products are not reported.

## Old orders: three answers, required before sending (deployed 19 Dec 23:54; served code verified)

- Each open order line over 60 days past due needs an answer before the assessment can be sent: still coming, not coming, or unsure.
  One tap answers them all; line by line is available; a one-tap answer fills only the unanswered lines. Unanswered lines show as
  one item in "To confirm", so the existing rule (a matching waiting for confirmation cannot be sent) applies.
- Still coming: stays on order and joins the lines to chase for a delivery date. Not coming: treated as cancelled. Unsure: stays on
  order (as the owner asked) and the report lists it under "you are unsure about these: confirm whether they are still coming", with
  what is at stake. Answers saved before this change (not coming / all still coming) still count.
- Owner: the case page shows the customer's answers, with unsure ones highlighted as a point to offer help (built; not checked on
  screen by a test).

## Excess stock and a more responsive demand measure (study complete; approved calculation kept)

- Backtested on the owner's workbook and three example businesses: reacting to 3-month rises predicted next-quarter sales worse in
  every case (owner's data: 54% error against 19% for the 12-month average). The approved calculation is kept; the "Sales are rising"
  finding now shows the cover at the recent rate for rising products classed as excess. Full note:
  platform/docs/STUDY-2026-12-20-demand-measure.md. Revisit with 3+ years of sales.

## Quarterly Review renewals (deployed 19 Dec 23:54, Stripe test mode only; live payments still off)

- A reminder email before each renewal is charged (date, amount, how to stop it); a failed renewal payment emails the customer
  (how to fix or cancel), shows on their Billing page, and is listed for the owner under payment problems; retries do not repeat
  the email or the record. The billing button now reads "Manage subscription, cards and invoices". Two more webhook events
  (invoice.payment_failed, invoice.upcoming) are registered when the payment set-up is run.

## Exposure summary and supplier dependency (deployed 20 Dec 00:25; verified on the owner's workbook, one fix pending deployment)

- "At a glance: where the business is exposed" opens the Diagnostic report: sales at risk from stock-outs, critically low stock,
  orders past due, purchases needed, old orders that may not be coming, sales relying on single often-late suppliers, orders into
  excess, stock and orders for products whose sales fell, stock beyond 90 days of cover, forecast bias; with how far to rely on the
  figures. Each item: amount, what the money measures, basis (Recorded / Calculated / Estimate), products, and links to the findings
  (R1, D2 ...). Ordered by priority, then a fixed order of significance (losing sales first), never by comparing different kinds of
  money. No grand total. No product counted twice in an item; overlaps between items stated.
- Supplier dependency: the late-supplier finding states what depends on each supplier (products, yearly sales, share of purchase
  spend); a new Act this week finding for products to order now that come only from an often-late supplier with slow deliveries,
  with the extra days to allow. On the owner's workbook: 11 products, 6 to 9 extra days.
- On the owner's workbook (read-only): 222 products single-sourced; every supplier often late; the largest takes 8.1% of spend.

## Live check of the exposure summary (20 Dec, read-only) and the fix (fix deployed 20 Dec 04:30; verified: 10 of 10 on the owner's workbook)

- scripts/verify-report.mjs renders the Diagnostic PDF with the hosted service's own report code and checks: the summary in the
  PDF equals the analysis; it is on page 2; each reference (R1, D2 ...) shows the finding it names; products are counted once in
  each item; no order line is counted in two items. On the live code with the owner's workbook: 9 of 10 checks pass.
- Found: 25 order lines past due for products already in excess were counted both as "past due" (chase) and "orders into excess"
  (reduce or cancel). Fixed (NOT deployed): such lines are reported once, under orders into excess, with "do not chase them";
  past due on the owner's workbook falls from £333,820 (28 products) to £46,397 (4). With the fix: 10 of 10.
- The summary says that a product can appear in more than one row (different measures), but no amount is counted twice.

## Alternative suppliers (deployed 20 Dec 04:30; on the owner's workbook: no alternative columns yet; 60 earlier suppliers seen, all also often late, so none relied on)

- Read from the customer's own files, with nothing to fill in: alternative-supplier columns in the product list ("Alternative
  supplier", "Secondary supplier", "Supplier 2" ...; several codes per cell), an approval column in the supplier list
  ("Approved", "Approval status", "ASL" ...), the supplier list's Active column, and suppliers that delivered the product over
  12 months ago. The matching screen says what it found.
- Approved (relied on) only when the supplier list records it as approved, or it is listed AND has supplied that product before.
  Never when inactive, not approved, also often late, or not found. Anything else is "not confirmed": shown, never relied on.
- Effects: the dependency finding and exposure item leave out products with an approved alternative (and say so); unconfirmed
  alternatives are named with "check it is approved"; a new Monitor finding flags listed back-ups that cannot be relied on.
  Reorder dates and quantities unchanged.

## Owner dashboard: customers who may need help (deployed 20 Dec 04:30; screen-checked on a local portal: one row per customer, phone layout fixed after; later changes NOT deployed)

- On the work list (first, with a count) and the case page: unsure or unanswered old orders, an export with many matches to
  confirm, problems in the files, files uploaded but not sent (3 days), more data not received (5 days), the customer's open
  questions. Never shown to the customer. Old-order answers were already on the case page.

## Customer journey (audit 20 Dec 2026; built and tested, NOT deployed)

- tests/journey.test.mjs walks a fictional garden centre through all ten stages on a phone (discover, register, Free Health
  Check, upload and matching, report, upgrade, paid Diagnostic, full report, billing and account, what next), with the owner's
  Work page alongside and every email recorded. Screens were reviewed by eye.
- Fixed: a paid assessment with online payments off could be sent, analysed and RELEASED with no price confirmed and no
  payment: now the customer confirms the price and paying by invoice when sending; the report is released only once the owner
  records the payment ("Record invoice as paid" on the case page; work-list item "Payment to record"; owner email "INVOICE TO
  SEND"). Also: next-step card and one-tap Free Health Check on the dashboard; the customer's report before the upgrade offer;
  no consultant-review offer on the free Health Check; Health Check PDF named as such; stale wording after sending; New
  customers and follow-up on the Work page.
- Outstanding owner decisions: live prices (Admin > Prices: none appear on the live site's portal yet), live payments (Stripe),
  email provider (emails wait in the outbox until one is set up).

## Alternative suppliers: consultant review (built and tested, NOT deployed)

- Four kinds: listed, previous, verified (customer's supplier list approves it, or listed and supplied before), approved by the
  consultant. Only verified and approved are dependable. The customer's own inactive or not-approved marks cannot be
  overridden; an often-late supplier only with a written reason. Case page review, audit trail per customer, applied at the
  next build, removed on organisation closure.

## Free Health Check: short exposure summary (deployed 20 Dec 09:25; tested locally on a rendered PDF; headline money cards kept by the owner's decision)

- After the headline figures: the areas of exposure, their priority, how many products each affects, and one plain sentence on
  what it could mean. No amounts, evidence, finding references or recommendations: the Diagnostic gives those (said on the
  page, and added to "What the full SCIE Diagnostic adds"). Checked by eye on a rendered PDF.
- Note for the owner: the Health Check's existing headline cards (from SCIE's Overview, approved earlier) do show money
  (inventory value, potential excess value). Keep or remove is an owner decision.

## Customer resources: optional extra columns (deployed 20 Dec 09:25; guide section verified live)

- Template ("Read me first") and guide list three optional columns: Supplier and Alternative supplier on the product list,
  Approved on the supplier list, with how SCIE uses them. The data sheets keep SCIE's exact headings. Regenerated from source
  by platform/scripts/build-resources.mjs, so they cannot drift.

## Platform tests in CI (running; owner approved 30 suites / 706 checks; tag platform-tests-approved-1 to be created by the owner)

- Until 20 Dec the platform tests ran only by hand (earlier reports wrongly said CI). Now all 30 run on every push on free
  GitHub runners, then a guard like SCIE's (accepted-results.json, tag platform-tests-approved-1). The first runs found 9 suites
  that only worked on the development machine (fixed) and one stale expectation (payment events, fixed).

## Test baseline

- Itemised explanation of the 22 pending items, grouped as guard infrastructure, established calculations, new functionality and shadow-mode calculations; final version explains the items that are not straightforward behaviour checks (tamper check, source-reading checks, full-tier-only browser suites, shadow suites) for the owner's review: platform/docs/BASELINE-PENDING-2026-12-20.md. The baseline
  has not been changed.

## Notifications

- Existing and deployed: every email recorded in the outbox; automatic retries with back-off for 3 days; customer release email only on formal release (never for a draft or approval); owner told when data is sent and when a report is held.
- Deployed 19 Dec 17:55 (served code verified; no live email sent yet): owner email when a customer uploads files (one per assessment per 30 minutes); failed emails counted on the Work page; per-email status (Sent / Retrying / Failed / Waiting) and "Send again" in the Outbox.

## Planned future capability

AI-assisted heading matching: not started, by the owner's decision (19 Dec 2026). First measure what the improved matching engine
achieves without AI. No API is connected or paid for; any design must not send customer data externally or incur charges without
an agreed privacy and cost approach.
