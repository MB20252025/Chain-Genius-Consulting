# Chain Genius overnight report, 28 December 2026

Dec 28, 2026 · @Benn

## Executive verdict

Chain Genius is technically ready for a first paying customer once you complete four approval steps; tonight made it better at converting free users, keeping Monitor subscribers and running without you. Nothing tonight is live: production is still deploy #36, deploy #37 waits for you, and tonight’s nine commits are on development only.

What materially improved:

- **Free to paid:** the Health Check now closes by naming what that business’s data showed and exactly what happens on upgrade; real sample reports are linked from the home and packages pages.
- **Monitor retention:** each refresh can now say what changed since the last report (new, still open, no longer found), the first concrete reason to stay subscribed beyond “another report”.
- **Owner control:** a customer funnel, sales by product, renewals, refunds and outstanding reports, plus a Monday summary email, all real-customer only.
- **Report quality:** a 3-finding Diagnostic now prints 11 pages instead of 16.
- **Integrity:** two places that would have counted Test Centre activity as real business were fixed.

Overall assessment: the product is now meaningfully more sellable and less dependent on you, but it is still unproven commercially. The engine itself did not get new findings tonight; the proposals in the SCIE section are where the next real gain in intelligence lies, and they need your approval because they change approved findings. The single most valuable thing now is a real customer’s Health Check, not more features.

## Work completed

All changes are on development/v0.7, implemented and verified by tests unless marked otherwise.

| Change | Problem solved | Status |
| --- | --- | --- |
| Health Check closing page names how many areas of exposure were found and how many need action now (counts only), and explains the upgrade steps | Free users saw a generic list and no reason specific to them to buy | Verified (upgrade suite, new check U6b) |
| Sample Stock Diagnostic rebuilt from the real portal pipeline (fictional Paws & Claws Pet Supplies); samples linked from home and packages pages | Buyers could not see the deliverable without finding the Resources page; the old sample used a file name as its title | Verified (links and site suites) |
| Report sections run on instead of each starting a new page | A 3-finding report was 16 pages with several near-empty | Verified: 11 pages; report suite passes |
| SCIE Monitor “Since your last report” section | Monitor had no month-to-month comparison | Logic verified (3 new checks); real builds verified to store the data it needs; a full Monitor build with a previous report not yet run end to end |
| Owner Business view: funnel, sales by product, renewals, refunds, failed payments, outstanding reports | No commercial overview; website visitors are shown as “not measured” rather than guessed | Verified (new check T28b) |
| Payment issues list and active subscriptions exclude Test Centre activity | Your £1 refunds would have shown as payment problems and tests as subscribers | Verified |
| Weekly owner summary email each Monday | You had to log in to know how the business was doing | Verified (new check T28c): once per Monday, real figures only |
| SQL in the new owner views written as literal strings | CI static rule G8 failed after the first version | Fixed; static suite passes |

## SCIE intelligence and report quality

I reviewed generated reports, not just code. SCIE’s existing method is careful (urgency from act-by dates, a confidence label per finding, money figures labelled by kind and never called savings), so the right next step is combining what it already calculates rather than adding new data demands. I did not change any approved finding; the proposals below need your approval because they change SCIE findings and its test baseline.

Proposed new combined indicators (no new customer data needed):

| Indicator | Combines | Methodology | Missing data handling |
| --- | --- | --- | --- |
| Reordering into excess | Open purchase orders + stock already beyond 90 days of cover | Flag a product when stock on hand plus open orders exceeds 90 days of 12-month average demand; amount = order value above that line (upper bound) | Only when open orders are supplied; otherwise silent |
| Stockout with a late supplier | Critical-risk products + that product’s supplier lateness | Raise urgency one step when the product’s main supplier delivered late on most measured orders | Needs at least 3 measured deliveries; otherwise the finding stays as now, marked “supplier not measured” |
| Dead stock still being bought | Products with no sales in 6 months + a purchase in the same period | List with value of the recent purchase | Needs purchase history; otherwise silent |
| Suspicious figures | Negative stock, unit cost far above the product’s own history, sales above stock plus receipts | Data-quality finding naming each record to check, never adjusting the figure | Always available |

Retailer wording (proposal): for businesses with no materials, stop listing “Materials, BOM, Production Orders” as not supplied, and replace “check the production or replenishment plan… confirm material availability” with “check when new stock will arrive”. Tonight’s safe change already removes the material tiles that always read £0 for retailers.

Report layout now: 11 pages for the sample (was 16); cover, at-a-glance exposure, executive summary, findings with evidence and confidence, reliability, questions, reordering of bought-in products, method. Remaining layout opportunity: the cover page leaves its top half empty.

## Customer journey, automation and business intelligence

The customer journey is now: home page (products, prices, samples) → free Health Check → a closing page specific to their data → one-click upgrade reusing their files → Diagnostic → Monitor with month-to-month comparison.

What now happens automatically, with no owner action:

- Customer emails: registration, data received, more information needed, report ready, delayed, payment received or failed, refunds, renewal reminders, cancellations, switches.
- Owner emails: every real sale, the first failed renewal, held or failed reports, database capacity, and (new) a Monday summary listing anything that needs attention: outstanding reports, failed payments, failed builds, undelivered emails, server errors, stalled scheduled jobs.
- Daily: data deletion 30 days after release, customer reminders. Every 5 minutes: report builds and email retries.

Still needs you: checking each new customer’s first report before release (approved policy), consultant services, quotes, and refunds.

Owner Business view, real customers only:

| Measure | Available |
| --- | --- |
| Website visitors | Not measured: no analytics, by design |
| Health Checks started, sent, released | Yes |
| Diagnostics bought, and how many after a Health Check | Yes |
| Monitor businesses, active by plan | Yes |
| Renewals, refunds by product, failed payments (90 days) | Yes |
| Repeat customers (2+ payments) | Yes |
| Outstanding reports | Yes, with links |

Not built (needs your decision because it is marketing contact): reminders to past customers to repeat a Diagnostic, and cancellation feedback emails. Both are simple with the existing daily job once you approve wording and an opt-out.

## Revenue opportunities and financial position

The market is not low-competition: subscription forecasting tools are well established, but they need a live connection to your shop or ERP and a monthly fee. Chain Genius’s distinct position is a one-off written report from exports, with no integration and no subscription required. Competitor prices: Prediko from $49 to $199 a month ([Getapp](https://www.getapp.com/all-software/a/prediko/)); StockTrim from $49 a month and Netstock from about $900 a month ([Hack’celeration comparison](https://hackceleration.com/labs/use-case/inventory-replenishment-software)); UK on-site audit consultants about £500–1,500 a session ([Green Fulfilment](https://www.greenfulfilment.co.uk/?p=12498)).

| Opportunity | Target customer | Problem | Price idea | Effort | Running cost | Automated? | Data risk |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Supplier scorecard (one-off) | Wholesalers with many suppliers | Which suppliers are late and how often | £19.99, reusing Diagnostic files | Small: SCIE already measures lead times | None | Yes | None new |
| Year-end slow-stock review | Any stock business before accounts | What to write down or clear | £29.99, seasonal | Small: excess and slow-moving exist | None | Yes | None new |
| Accountant partner reports | Bookkeepers with stock-holding clients | A credible stock review for their client | Wholesale price per report | Medium: partner accounts | None | Yes | Moderate: third party handles client data |
| Annual Diagnostic bundle | Diagnostic customers | Repeat check without monthly cost | 2 Diagnostics a year at a small discount | Small | None | Yes | None |
| Data-preparation service | Businesses whose exports are messy | Getting usable files | Quoted | Manual | Your time | No | Low |

None is built; each needs your pricing decision. I would start with the supplier scorecard: lowest effort, reuses existing analysis.

Financial position: current infrastructure cost is £0 a month (Cloudflare Free, GitHub free for a public repository, Stripe pay-per-transaction). Tonight added no ongoing cost. Stripe UK card fees are about 1.5% + 20p, so a £39.99 Diagnostic nets about £39.19 (estimate, 98%) and a £29.99 Monitor month about £29.34. The real constraint on margin is your time per first report, not infrastructure.

## Security, testing and deployment

Security and reliability review: customer separation, two-step sign-in for the owner, upload checks (by file content), forced-download reports, Stripe signature and replay checks, entitlement rules and Test Centre isolation were reviewed and hold. Two genuine integrity problems were found and fixed: Test Centre refunds appearing as payment issues, and Test Centre subscriptions counted as active subscribers. Remaining risks: no automatic downtime alert until PR #3 is merged; backups are verified monthly by the existing job (next check 1 January).

Testing evidence (tonight’s code):

| Where | Suite | Result |
| --- | --- | --- |
| CI, commit 30c300a | Platform tests (all suites) | Pass |
| CI, commit 30c300a | SCIE v0.7 quick tier | Pass |
| Local | test-centre (incl. funnel isolation, weekly summary) | 44/44 |
| Local | report (incl. Monitor comparison, stored findings) | 47/47 |
| Local | upgrade (incl. Health Check closing page) | 37/37 |
| Local | automation 56, representative 15, api 163, browser 53, static 11, links 18, site 8, owner-help 18 | All pass |
| CI, earlier commit e4c33cb | Platform static rule G8 | Failed, then fixed in 30c300a |

Outstanding checks: a full Monitor build with a previous report (logic tested; real build path not yet exercised); the SCIE weekly browser tier; staging was not redeployed tonight, so tonight’s changes have no staging run yet.

Deployment position:

| Item | State |
| --- | --- |
| Production | Deploy #36, commit c3a9a3f |
| Deploy #37 (commit 298221f, 27 Dec fixes) | Waiting for your approval |
| Tonight (commits after 298221f, up to 30c300a) | development/v0.7 only; no deploy request queued, to avoid stacking runs behind #37 |
| Read-only database check (run 52046395945) | Waiting for your approval |
| PR #3 uptime check | Open, waiting for your merge |

## Owner action list

Only these need you; everything else I can do.

1. **Approve deploy #37** ([run 52050394339](https://github.com/MB20252025/Chain-Genius-Consulting/actions/runs/52050394339)): puts the 27 Dec safety fixes live. Then tell me, and I will queue one deploy for tonight’s work, after a staging run.
2. **Approve the read-only database check** ([run 52046395945](https://github.com/MB20252025/Chain-Genius-Consulting/actions/runs/52046395945)): it changes nothing.
3. **Open payments:** owner area → Payments → Connect payment notifications, then link the four live price IDs under Prices.
4. **Run the Test Centre round:** five packages at £1 each, then refund each.
5. **Decide on the SCIE proposals** (the four combined indicators and the retailer wording): say yes to any and I will build them with tests and a new SCIE baseline for you to tag.
6. **Optional decisions:** merge PR #3 (downtime alert); approve wording for past-customer reminders; choose whether to price the supplier scorecard.

## Next ten development priorities

Ranked by commercial value first, then customer benefit, effort and risk.

| # | Priority | Value | Effort | Risk |
| --- | --- | --- | --- | --- |
| 1 | Deploy tonight’s work after a staging run | High: conversion and retention features go live | Small | Low |
| 2 | Retailer wording and “not supplied” list (SCIE proposal) | High: trust with the main target group | Small | Low, needs baseline |
| 3 | “Reordering into excess” indicator | High: concrete cash finding | Medium | Low |
| 4 | “Stockout with a late supplier” indicator | High: better urgency | Medium | Low |
| 5 | Export guides for Shopify, Square and Xero with screenshots | High: likeliest drop-off point | Small | None |
| 6 | Past-customer reminder (3 months after a Diagnostic, opt-out) | Medium: repeat sales | Small | Low, needs wording approval |
| 7 | Supplier scorecard product | Medium: new revenue from existing analysis | Small | Low |
| 8 | Suspicious-figures data check | Medium: protects report credibility | Medium | Low |
| 9 | Monitor history page in the portal (all past reports with their changes) | Medium: retention | Medium | Low |
| 10 | Cover page layout and a one-page summary option | Low to medium: polish | Small | None |

Sources: competitor prices from the pages linked in the revenue section, checked 28 Dec 2026.
