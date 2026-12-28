# Chain Genius development report, 28 December 2026 (overnight)

## A. Executive summary

The four shadow indicators are now much harder to fool, and I can make a clear recommendation on which are ready for customers. The main gain this session: seasonal stock no longer looks like a problem, every item carries a confidence level, and a set of fictional business scenarios proves the indicators stay silent when nothing is wrong (a healthy 50-product business raised nothing). Nothing was deployed; production is unchanged.

This session was narrower than the brief: one substantial improvement, fully tested, rather than many partial ones. Most of the brief's combined-intelligence ideas already exist in SCIE (section C), so the useful work was making the new indicators trustworthy rather than adding more.

## B. Work completed

| Commit | Area | Change |
| --- | --- | --- |
| 77b3b39 | SCIE intelligence | Seasonal safeguards for "dead stock still being bought" and "demand outrunning cover"; confidence level (High, Medium, Low) with its basis on every item; 9 fictional business scenarios; confidence and seasonal flag shown on the owner case page |
| this report | Documentation | This report |

Earlier on 27 December (see DEVELOPMENT-REPORT-2026-12-27-PM.md and -EVE.md): shadow indicators, Monitor history and customer timeline, supplier scorecard prototype, weekly summary comparisons, export guides.

## C. SCIE intelligence

What the brief's combinations already map to (not rebuilt, to avoid duplicate findings):

| Brief's combination | Existing coverage |
| --- | --- |
| Increasing lead times + low stock; supplier deterioration + dependent products | RS-LEADTIME-RISING, RS-STOCKOUT-GAP (allows for each supplier's slip), RS-DEPENDENCY-RISK |
| Repeated purchasing + persistent excess; high purchasing + slowing sales | RS-ORDER-INTO-EXCESS, EXCESS; new shadow: dead stock still being bought |
| Increasing demand + insufficient cover | DM-RISING; new shadow: demand outrunning cover |
| Declining demand + increasing cover | Sales-fallen signal in the reorder module; excess and dead-stock models |
| Excess materials + reduced production; production demand + materials shortage | Manufacturing material findings (MRP, materials at risk, excess materials) |
| Repeated shortages + unreliable replenishment | Partly: RS-SUPPLIER-LATE and RS-STOCKOUT-GAP; "repeated emergency purchases" not built (orders carry no reason, so emergency cannot be told from normal) |

New this session, calculation and safeguards (js/shadow/insights-shadow.js):

- **Seasonal safeguard, dead stock still bought:** with 18+ months of history, if the same 6 quiet months a year earlier were also without sales and sales followed, the item is marked possibly seasonal, Low confidence, with the reason "may be stock bought ahead of a season".
- **Seasonal safeguard, demand outrunning cover:** with 15+ months, if the same 3 months a year earlier were also above average, the item is marked possibly seasonal, Low confidence.
- **Confidence:** dead stock High with 12+ months of history and 2+ recent orders, else Medium; demand outrun High with 12+ months, else Medium; price check Medium with 3+ order lines, Low with 2; spike Medium, Low when it is the latest month. Seasonal items are always Low.
- Unchanged: no money figure is ever called a saving; dead-stock value is the value of recent orders (a purchase value), blank when no cost exists.

Readiness recommendation for customer reports (your decision, section I):

| Indicator | Recommendation | Reason |
| --- | --- | --- |
| Dead stock still being bought | Ready, High and Medium confidence only | Concrete action (stop ordering), new to the report, seasonal cases excluded, silent on healthy and new products; real example found (Hamster wheel deluxe, pet shop) |
| Demand outrunning cover | Needs more evidence | Overlaps DM-RISING in subject; value is in the timing, but tested only on fictional data; nothing raised on either example business |
| Purchase price far from recorded cost | Keep internal (owner data check) | Usually a pack-size or unit error to fix before analysis, not a customer finding |
| One-month sales spike | Keep internal (owner data check) | Promotions are legitimate; useful for you when checking a report, not as a finding |

## D. Validation

| Test | Result | Kind of evidence |
| --- | --- | --- |
| SCIE insights-shadow, 25 checks (was 16): 9 new scenarios SC1-SC9 | 25/25 | Fictional data |
| SC1 Christmas range bought in late summer | Raised only as possibly seasonal, Low | Fictional |
| SC2 line stopped selling 8 months ago, still bought | High, £300 of orders | Fictional |
| SC3 steady product; SC6 sold-out discontinued product | No warning | Fictional |
| SC4 summer peak seen last year | Possibly seasonal, Low | Fictional |
| SC5 genuine new growth | High | Fictional |
| SC7 past promotion; SC8 price check by number of lines | Medium; Low on 2 lines, Medium on 3+ | Fictional |
| SC9 healthy 50-product business with normal noise | Nothing raised (0 false positives) | Fictional |
| Platform report suite (real pet-shop build through the report pipeline) | 56/56; PS-1023 High confidence, not seasonal | Example data, local |
| Platform browser suite | 53/53 | Local |
| CI on 77b3b39 | Platform tests pass; SCIE v0.7 tests pass (insights-shadow 25 PENDING your tag) | CI |

Failures on the way, fixed before commit: a missing brace made the code set fields on an item that had not been raised (caught by the scenario run); one scenario of mine used stock that correctly did not trigger the rule, corrected to test what was intended.

None of this is real-world validation: no real customer data has been analysed.

## E. Commercial impact

A finding that is wrong once costs more trust than ten right findings earn. The seasonal safeguard and the no-warning scenarios mean the strongest new finding can be offered without embarrassing a garden centre in spring or a gift shop in autumn. "Stop buying this" with an order value is the kind of concrete, money-linked action a spreadsheet does not surface, and it is the clearest reason yet to pay for the Diagnostic.

Positioning assessment (internal): the strongest reasons a small business would pay are (1) a written list of what to reorder now and what to stop buying, from exports they already have, with no software to install; (2) supplier facts they suspect but have never measured (on-time share, typical lateness); (3) for Monitor, seeing month by month whether problems are fixed. The website already says what each product is and its price; the weakest point remains proof: no customer has used it.

## F. Customer experience

No customer-facing change this session (the shadow work is owner-only by design). On 27 December: export guides, portal help for Square and Xero, the history table, and the Health Check closing page.

## G. Automation

No change this session. The weekly owner email (week-on-week, turnaround, Monitor starts and ends) and owner-only checks on every report build remain from 27 December.

## H. Outstanding opportunities

Supplier-to-stock link on the scorecard (which supplier's products carry stockout exposure); category rollup where a category column exists; a short "since last time" summary sentence at the top of Monitor reports; two search-friendly articles; a staging run of everything since 27 December morning.

## I. Owner decisions

1. **Dead stock still being bought in customer reports.** Why it matters: the most concrete new action SCIE can give. Recommendation: approve for High and Medium confidence items, excluding possibly seasonal ones. If deferred: it stays visible to you only, on each case page.
2. **Two earlier engine presentation changes** (material tiles hidden for retailers, report sections running on). Why: the engine's working rules ask for your approval. Recommendation: keep both (16 pages became 11; retailers no longer see £0 material tiles). If deferred: they remain on development and are not live.
3. **Tag the PENDING tests** (insights-shadow 25, test-a1-static 47, and the platform suites). Why: CI shows them as pending until you accept them. Recommendation: tag after reading section D. If deferred: nothing breaks.
4. **Deploy development to production**, after a staging run. Why: Monitor history, the customer timeline, export guides and the Health Check closing page are not live. Recommendation: after your payment setup, so the first customers get them. If deferred: production stays at deploy #37.
5. **Merge PR #3** (free downtime alert). If deferred: no alert if the site stops.

## J. Technical position

| Item | State |
| --- | --- |
| Production | Deploy #37, commit 298221f, Worker 1455f705 |
| Development | 77b3b39 (plus this report) |
| Staging | Last deployed 27 December morning; not used this session |
| Pull requests | PR #3 (uptime check) open |
| Deployment requests | None pending |
| CI | Platform and SCIE v0.7 tests pass on 77b3b39 |
| Security | No authentication, payment, entitlement or data-access code changed; shadow data stays owner-only (tested) |
| Unresolved | None in code; the approvals above |

## K. Next priorities

1. Your payment setup and a first real Health Check.
2. Staging run, then deploy development.
3. Promote dead stock still being bought (if approved).
4. Retailer wording for manufacturing terms (if approved).
5. Supplier scorecard: connect suppliers to the products at stockout risk.
6. One-sentence "since last time" summary at the top of Monitor reports.
7. Monitor trend line in the portal.
8. Two articles for search (cash tied up in slow stock; what to reorder this week), for your approval to publish.
9. Category rollup where data allows.
10. Year-end slow stock review product (needs pricing).

## L. Honest assessment

The product is more trustworthy than yesterday: its newest finding now knows when not to speak, which matters more than adding findings. As a business, Chain Genius has not changed: no payments are live, no customer has used it, and every new check is validated on fictional or example data only. The next real step forward is commercial, not technical.
