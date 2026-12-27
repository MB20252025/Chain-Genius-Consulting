# Chain Genius development report, 27 December 2026 (afternoon)

Dec 27, 2026 · @Benn

## Executive overview

Deploy #37 succeeded and is live; this session’s work is on development only and SCIE Monitor is now a genuinely historical product. Production is commit 298221f (Worker version 1455f705); development is bb53cec; both CI suites pass on bb53cec.

What materially changed:

- **Monitor has a memory.** Each refresh compares itself with up to 12 earlier reports: new, back again, still open (for how many reports, since when), no longer found. Verified by a full real report build, not only unit tests.
- **Customers can see their position over time** in the portal: each released report with its urgent findings and what changed.
- **SCIE gained four combined indicators in shadow,** computed on every build and shown only to you. On the real pet-shop data one found a product still being bought after six months without a sale, which the current report does not say.
- **A supplier scorecard prototype** now appears on the owner case page from real data, so the new-product idea can be judged before pricing.
- **The Monday email compares weeks** and reports turnaround and Monitor starts and cancellations.

An important correction: SCIE is more advanced than the last report and this brief assumed. Reordering into excess, rising and variable supplier lead times, late and short suppliers, supplier dependency, rising demand, forecasting with accuracy tracking, negative stock and dead stock already exist. Building them again would have duplicated findings.

Business assessment, without inventing results:

| Area | Progress this session |
| --- | --- |
| Software sophistication | Up: multi-report history and combined indicators on top of an already strong engine |
| Product value | Up for Monitor, the recurring product: a concrete reason to stay subscribed |
| Automation | Modestly up: weekly comparisons; owner review of first reports remains by policy |
| Commercial potential | Unproven: still no real customer; scorecard prototype gives a cheap second product to test |
| Scalability | Unchanged and adequate: free-tier infrastructure, no new cost |
| Future saleability | Up slightly: history data and tested methods are assets a competitor cannot copy from the website |

## Software built

Six commits on development/v0.7, all implemented and tested unless marked.

| Commit | Feature | Purpose | Status |
| --- | --- | --- | --- |
| 48be8e8 | Shadow combined indicators (4) + owner case page section | Find problems existing findings miss, without touching approved findings | Implemented and tested: 14 engine checks, plus real pet-shop build |
| 7e3a44a | Monitor history over 12 reports; full end-to-end Monitor build | Show persistence, recurrence and resolution month to month | Implemented and tested end to end (real build, real PDF) |
| 684aa85 | Portal: “Your stock position over time” | Make Monitor’s value visible to the customer | Implemented and tested (own business only) |
| f2574ae | Weekly email: week-on-week, turnaround, Monitor starts and ends | Owner sees trends without logging in | Implemented and tested |
| c7ca806 | Supplier scorecard prototype on owner case page | Test a second product on real data | Implemented and tested (owner only) |
| bb53cec | SCIE accepted count for the per-file static check | Fix CI after the new shadow file | Done; CI passes |

## SCIE intelligence

I inspected the engine and its reorder module before building, and most research directions are already covered. The four new indicators run in shadow: computed on every build, shown on your case page, never in a customer’s report, and changing no approved finding, score or urgency.

New shadow indicators (js/shadow/insights-shadow.js):

| Indicator | Method | Missing data | Real-data result |
| --- | --- | --- | --- |
| Dead stock still being bought | Stock on hand, no sales in each of the last 6 months (6+ months needed), and a non-cancelled order in the last 182 days; amount = order value at its unit cost, else recorded cost | Silent without history, stock or orders; amount left blank, never £0, without a cost | Pet shop: Hamster wheel deluxe, 24 on hand, 3 orders for 18 units (£117) since a last sale over 6 months ago. The current report only lists it as £135 excess |
| Demand outrunning cover | Last 3 months each above average and 30%+ above it, and stock lasting less than lead time + 30 days at the recent rate but not at the average | Needs lead time and 6+ months | Nothing raised on the pet shop or Northstar |
| Purchase price far from recorded cost | Median order unit cost (2+ lines, last year) 3x or a third of recorded cost: likely a pack-size error | Needs 2 priced lines and a cost | Nothing raised |
| One month distorting the average | A month 5x the median of 6+ other selling months and 10+ units | Needs 7 selling months | Nothing raised |

The 20 research directions:

| Direction | Position |
| --- | --- |
| Repeated over-ordering; excess exposure | Covered: RS-ORDER-INTO-EXCESS, EXCESS |
| Supplier reliability deterioration; lead-time uncertainty | Covered: RS-LEADTIME-RISING, RS-LEADTIME-VARIABLE |
| Supplier stockout patterns; late or short deliveries | Covered: RS-STOCKOUT-GAP (allows for supplier slip), RS-SUPPLIER-LATE, RS-SUPPLIER-SHORT |
| Purchasing concentration | Covered: RS-DEPENDENCY-RISK |
| Rising or declining demand; volatility | Covered: DM-RISING, sales-fallen signal, volatility in forecasting |
| Demand rising faster than replenishment | New: demand outrunning cover (shadow) |
| Dead stock still bought | New (shadow) |
| Inconsistent unit costs | New: price check (shadow) |
| Unusual sales patterns | New: one-month spike (shadow) |
| Inconsistent stock records | Partly covered: negative stock; receipts against expected receipts covered by RS-ONORDER-RECON |
| Changes between periods | New: Monitor history (live code, Monitor only) |
| Emergency replenishment; repeated availability problems | Possible next: needs order-date clustering; not built |
| Healthy individually, problematic collectively | Possible next: product-group rollup needs a group column many exports lack |
| Seasonality | Not built: needs 24+ months, which few small businesses supply |

Awaiting your approval: moving any shadow indicator into customer reports, and the retailer wording proposal from the last report.

## Monitor, reports, automation and owner management

**Monitor.** Every report now keeps SCIE’s finding detail (type, urgency, amount, products). A Monitor refresh compares itself with the business’s released reports, up to 12 back, matched by finding type:

- new this month, or back again (seen before, absent last time, with the date last seen);
- still open, with urgency, amount and product changes and, from the third report, “open in N reports in a row, since” a date;
- no longer found, with a caution that this may reflect the files sent rather than action taken.

End-to-end proof: a Diagnostic for the fictional pet shop was built and released; a Monitor refresh with the same files was sent, built, approved and released. The PDF says “The same 2 findings as in your report of 27 Dec 2026, with no change in urgency, products or amounts”, still 11 pages. Products disappearing from files appear as “no longer” in the product changes; renamed product codes cannot be matched (a limitation not yet explained in the report). Entitlements and billing are untouched.

**Reports.** The only change to the customer PDF this session is the Monitor section. Retailer wording for manufacturing terms is still a proposal awaiting approval.

**Automation.** The Monday email now shows each count against the week before, median time from sending to release, and Monitor starts and cancellations. Reports still need your review where policy requires it; nothing releases automatically that did not before.

**Owner management.** Case pages now show the shadow checks and the supplier scorecard prototype. The Business view (from the previous session) holds the funnel, sales by product, renewals, refunds and outstanding reports, real customers only; visitors are shown as not measured.

## Commercial opportunities

The supplier scorecard is the strongest next product: it reuses measures SCIE already makes and now has a working prototype. On the pet-shop data it graded four suppliers, for example Brightpaw Wholesale 58% on time across 36 orders with 11% short deliveries.

| Product | Customer | Reuses | Extra work | Price idea | Delivery |
| --- | --- | --- | --- | --- | --- |
| Supplier Performance Scorecard (one-off) | Wholesalers and retailers with several suppliers | Supplier measures from purchase orders (prototype built) | Customer-facing page or PDF, catalogue entry | £19.99, or included in Diagnostics | Automatic |
| Year-end slow stock review | Any stock business before accounts | Excess, dead stock, the new dead-stock-still-bought check | Short report layout | £29.99 seasonal | Automatic |
| Repeat Diagnostic bundle (2 a year) | Diagnostic customers not ready for Monitor | Existing Diagnostic, Monitor comparison | Catalogue entry | about £69.99 | Automatic |
| Accountant partner reports | Bookkeepers with stock-holding clients | Diagnostic | Partner accounts, white-label cover | Wholesale per report | Automatic, more data responsibility |

Competitors: subscription tools such as Prediko ($49–$199 a month) need a live shop connection; consultants charge £500–1,500 a session. All products above run on existing infrastructure at no extra cost; Stripe fees of about 1.5% + 20p are the only variable cost. Each needs your pricing decision before any Stripe change.

## Technical evidence, security and deployment

Test results on this session’s code:

| Where | Suite | Result |
| --- | --- | --- |
| CI, commit bb53cec | Platform tests | Pass |
| CI, commit bb53cec | SCIE v0.7 tests (insights-shadow 14 and test-a1-static 47 shown as PENDING, by design) | Pass |
| CI, commits 48be8e8 to c7ca806 | SCIE v0.7 tests | Failed: test-a1-static counted 47 against 46 accepted (one per-file check for the new module); fixed in bb53cec |
| Local | report: 56/56, incl. Monitor end-to-end build (M-E1 to M-E5), history (M-C4), shadow and scorecard isolation | Pass |
| Local | test-centre 44/44 (weekly email week-on-week), browser 53/53, static 11/11, api 163/163 | Pass |
| Local | SCIE insights-shadow 14/14; it changes no engine result (checked on Northstar) | Pass |

Report builds: the pet-shop Diagnostic and its Monitor refresh were built locally with the real report pipeline (11 pages each). Staging was not redeployed this session.

Security and data isolation: the new customer history route returns only the customer’s own business (tested against a second business); shadow checks and the scorecard are excluded from every customer response (tested). No authentication, payment or entitlement code changed. No defect was found this session beyond the CI count above.

Deployment position:

| Item | State |
| --- | --- |
| Production | Deploy #37, commit 298221f, Worker 1455f705; database check passed (15 migrations, no test business, 0 live prices linked) |
| Development | bb53cec: all work from the 27–28 Dec reports and this session, not deployed |
| Staging | Last deployed 27 Dec with the morning’s changes |
| Pending deployment requests | None. I did not queue one, as you asked |
| Payments | Inactive: no webhook secret, no linked prices |

## Awaiting your approval, and next priorities

These need you; everything else continues without you:

1. **Confirm or revert two engine changes from the previous session.** The engine’s own working rules (applications/inventory-intelligence-engine/CLAUDE.md, which I read this session) ask for your approval before engine presentation changes: hiding material tiles for businesses with no materials (screens.js) and letting report sections run on (scie.css). Both are tested and revertible.
2. **Shadow indicators into customer reports:** say which of the four, if any.
3. **SCIE baseline tag** for the PENDING items (insights-shadow 14, test-a1-static 47) and the platform suites.
4. **Retailer wording** proposal (from the previous report).
5. **Supplier scorecard pricing,** if you want it as a product.
6. **A deploy of development** to production when you are ready; I will run staging first.

Next ten priorities:

| # | Priority | Commercial value | Effort | Risk |
| --- | --- | --- | --- | --- |
| 1 | Deploy development (after staging) so Monitor history and conversion changes reach customers | High | Small | Low |
| 2 | Promote “dead stock still being bought” to customer reports | High: a concrete stop-buying action | Small | Low, needs approval |
| 3 | Supplier scorecard as a customer product | Medium to high: second product | Medium | Low |
| 4 | Retailer wording for manufacturing terms | High trust value | Small | Low, needs approval |
| 5 | Explain renamed product codes in the Monitor section, and let the customer map old to new codes | Medium: retention accuracy | Medium | Low |
| 6 | Monitor trend chart in the portal (urgent findings over time) | Medium: retention | Small | None |
| 7 | Export guides for Shopify, Square and Xero | High: conversion | Small | None |
| 8 | Repeated-shortage detection from order-date clustering | Medium | Medium | Low |
| 9 | Product-group rollup where a category column exists | Medium | Medium | Low |
| 10 | Year-end slow stock review product | Medium, seasonal | Small | Low |

## Proactive engineering findings

| Finding | Evidence | Status | Priority | Recommended action |
| --- | --- | --- | --- | --- |
| The current report does not say a product with no sales is still being bought | Pet shop: Hamster wheel deluxe, 3 orders since its last sale; report shows only £135 excess | Confirmed on example data | HIGH | Approve IN-DEAD-BOUGHT for customer reports |
| Monitor matching cannot follow a renamed product code | Comparison matches finding types and product codes as recorded | Confirmed limitation | MEDIUM | Say so in the report; later, let customers map codes |
| My earlier proposals duplicated existing findings | Reorder module already holds RS-ORDER-INTO-EXCESS and RS-LEADTIME-\* | Confirmed; corrected here | MEDIUM | Check the engine before proposing; done this session |
| SCIE CI failed silently between commits | test-a1-static count rose with the new file | Confirmed; fixed | LOW | Check CI after each engine file addition |
| Supplier on-time shares are low across all pet-shop suppliers (58–71%) | Scorecard prototype | Example data only, unverified for real customers | FUTURE OPPORTUNITY | Use the scorecard in sales conversations once real data exists |
