# Chain Genius development report, 27 December 2026 (evening)

Dec 27, 2026 · @Benn

## Summary, system position and assessment

This session made the new SCIE checks more trustworthy and made onboarding easier: the four shadow indicators were reviewed for false positives and now explain every result, and customers have step-by-step export guides for Shopify, Square, Xero and Excel. Nothing was deployed; all work is on development and both CI suites pass.

| Environment | Position |
| --- | --- |
| Production | Deploy #37, commit 298221f, Worker 1455f705 (verified earlier today; unchanged) |
| Development | a672add; Platform tests and SCIE v0.7 tests pass on this commit |
| Staging | Unchanged since 27 Dec morning; not used this session (changes were report, website and owner-view work, verified locally with the real report pipeline) |
| Pending deployment requests | None |
| Open pull requests | PR #3, free uptime check, waiting for your merge |

Honest assessment: Chain Genius is becoming more capable and more distinctive. Monitor history, combined indicators and the scorecard are things a spreadsheet does not do. It is not yet proven commercially: there are no paying customers, payments are not set up, and the new indicators are tested on fictional example data only. The work most likely to move the business now is your payment setup and a first real Health Check, not further features.

## Work completed

Five commits this session, all implemented and tested.

| Commit | Area | Change | Why |
| --- | --- | --- | --- |
| afa2709 | SCIE intelligence | Dead-stock indicator now requires earlier sales, so a newly listed product that has never sold is not called dead stock; every indicator item carries a plain reason; a spike in the latest month is flagged as possibly a real change | False-positive review of the shadow indicators |
| afa2709 | Supplier scorecard | Grades on 3 to 9 orders are marked “limited evidence”; fewer than 3 stay ungraded | Avoid judging small suppliers on too little history |
| 3047a1f | Onboarding | New public page: export guides for Shopify, Square, Xero and Excel stock sheets, what SCIE needs, common problems; linked from Resources and the sitemap | Getting the right export is the likeliest place a new customer stops |
| 576a46a | Onboarding | Portal help gains Square and the current Xero menu; the upload screen links the export guides | Help where the customer needs it, consistent with the public guides |
| a672add | Monitor | The comparison says plainly that a changed product code shows as one code no longer listed and one newly listed | Explain the limit rather than guess matches |

By area:

- **SCIE intelligence:** of the ten combined ideas in the brief, the reorder module already covers late-supplier stockout risk, rising and variable lead times, reordering into excess and supplier dependency. New in shadow (from earlier today, now hardened): dead stock still bought, demand outrunning cover, price far from cost, one-month spikes. Category-level problems and emergency purchases were not built: many exports have no category column, and “emergency” cannot be told apart from normal orders without order reasons.
- **Monitor:** history over up to 12 reports, back-again findings and the customer timeline were built earlier today; this session added the code-matching explanation. Automatic matching of renamed codes was not built, because the stored detail has codes but not descriptions, and matching on descriptions alone can merge different products.
- **Reports:** the real pet-shop Diagnostic and its Monitor refresh were rebuilt and checked after each change (56/56 report checks). No layout change this session.
- **Website and portal:** export guides as above; checked at phone width (no sideways scrolling).
- **Commercial:** the scorecard prototype is fairer on limited data; it remains owner-only, with no price or product created.
- **Automation and owner views:** no change this session (the weekly email comparisons were added earlier today).

## Testing, security and outstanding work

| Test | Result |
| --- | --- |
| SCIE insights-shadow (now 16 checks: never-sold products excluded, reasons per item) | 16/16; first run crashed on a syntax error I introduced, fixed before commit |
| Platform report (real pet-shop Diagnostic and Monitor builds, shadow and scorecard isolation, Monitor wording) | 56/56 |
| Platform browser 53, static 11, links 18, site 8, dashboard-help 11 | All pass |
| CI on a672add | Platform tests pass; SCIE v0.7 tests pass (new or raised counts shown as PENDING until you tag them) |

Security: no authentication, payment, entitlement or data-access code changed this session. The shadow and scorecard data remain owner-only, re-checked by tests. No new risk found.

| Status | Items |
| --- | --- |
| Completed and tested | Shadow hardening; scorecard evidence labels; export guides; portal help; Monitor code-matching wording |
| Partially completed | None left half-integrated |
| Not started | Category-level analysis; renamed-code matching; staging run of today’s work; market research articles and LinkedIn material beyond the existing plan |
| Approval-dependent | Shadow indicators into customer reports; baseline tags for PENDING tests; deployment of development; scorecard as a paid product |

## Owner decisions and next priorities

Genuine decisions for you:

1. Which shadow indicators, if any, go into customer reports (dead stock still being bought is the strongest).
2. Confirm or revert the two earlier engine presentation changes (material tiles for retailers, report page breaks).
3. Tag the PENDING test counts once you are happy with what they check.
4. When to deploy development to production; I will run staging first.
5. Merge PR #3 for downtime emails.

Next ten priorities:

| # | Priority | Value | Effort |
| --- | --- | --- | --- |
| 1 | Your payment setup, then a first real Health Check | Highest: proves the business | Owner time |
| 2 | Staging run, then deploy development | High | Small |
| 3 | Promote dead stock still being bought, once approved | High | Small |
| 4 | Retailer wording for manufacturing terms, once approved | High trust value | Small |
| 5 | Customer-facing supplier scorecard (inside the Diagnostic first, priced later if wanted) | Medium to high | Medium |
| 6 | Store product descriptions with findings, so renamed codes can be suggested for the customer to confirm | Medium: Monitor accuracy | Medium |
| 7 | Monitor trend line in the portal (urgent findings over time) | Medium: retention | Small |
| 8 | Two search-friendly articles: cash tied up in slow stock; choosing what to reorder | Medium: acquisition | Small, needs approval to publish |
| 9 | Category rollup where a category column exists | Medium | Medium |
| 10 | Year-end slow stock review product | Medium, seasonal | Small, needs pricing |
