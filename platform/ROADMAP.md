# Chain Genius platform: the original commercial roadmap

The owner's twelve items, in his order. Kept intact; only the status changes as work progresses.
Statuses distinguish: **Built** (code written), **Tested** (automated tests pass locally and in CI), **Deployed** (on the live
site), **Verified live** (checked on the live site itself). Local tests passing never counts as complete.

Last updated 19 Dec 2026. Live version 6d2c9585 (commit 967a146 = 168d0d7 plus the deploy request), deployed 19 Dec 14:24.

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | Customer accounts, login and access permissions | Deployed, verified live (hosted checks) | Registration, verification, terms, owner two-step sign-in, forced password change for issued accounts. |
| 2 | Free Health Check versus paid customer access | Deployed. Live: route and served code verified; a real Health Check not yet run live | The Health Check is a short report (SCIE's overview + "what the Diagnostic adds"); paid assessments print the full Diagnostic. One free Health Check per business. Owner to run the phone test. |
| 3 | Subscription-based permissions and locked/unlocked functionality | Built, tested, NOT deployed (deploy request of c626c80 blocked by an automatic safety check, 19 Dec 17:40) | One definition of what each service includes (lib/catalog.js FEATURES/INCLUDES). Customers see it under Billing › Compare services, on the Health Check upgrade, and on each finished paid assessment ("What this assessment includes" / "Available to add"). No new subscriptions: services are bought once; the existing Quarterly Reviews are the only renewing items, the owner can switch them off, and a customer must explicitly agree to the quarterly renewal before checkout (checked by the server too). Entitlements enforce what can be sent (unchanged). |
| 4 | Secure separation of customer data | Deployed, tested | Every customer route checks membership; cross-business access tested (404). |
| 5 | Upgrading a Free Health Check to a paid assessment | Deployed. Live: route present (401 signed out), column and migration verified; no live upgrade run yet | Comparison, owner price, one tap; files and complete matching copied; payment at send; release email; data kept 30 days. Owner case label "Upgraded from Free Health Check": built, tested, NOT deployed. |
| 6 | Standard and Premium service structures and feature differences | Built, tested, NOT deployed | Standard = automated services; Premium = consultant support. Comparison table, and "Extra support from your consultant" with each price or "Quoted for each job". |
| 7 | The full customer journey | Partly | Sign-up → upload → matching → send → report → upgrade complete and tested. Remaining: renewal journey for the Quarterly Review, if kept. |
| 8 | Pricing and commercial model | Partly; owner decision | Prices are owner-managed. Live: Diagnostic prices are NOT set yet (customers see "Price on request"). |
| 9 | Genuine Stripe payment integration (history, failures, refunds, cancellations) | Partly | Built against Stripe test mode; live payments wait for the owner's approval. |
| 10 | Showcase account and realistic demonstration experience | Tested end to end locally; live: account exists, own password chosen, 5 assessments | tests/showcase.test.mjs (25 checks). The live journey itself is for the owner to run with the showcase login. |
| 11 | Remaining owner dashboard and customer functionality | Partly; latest parts built and tested, NOT deployed | Headings page (deployed). Not deployed yet: Prices page shows what each service includes; Business page "Free to paid" (Health Checks, delivered, upgrades, paid assessments, uploads) and "Payment problems" (failed, cancelled, refunded); Work page warns about emails that could not be sent; Outbox shows each email's status with "Send again". Existing: customers, requests, account data and deletion requests. |
| 12 | Commercial readiness: privacy, terms, retention, backups, recovery | Partly | Retention and recovery built. Terms wording on Stripe invoices awaits the owner's approval. |

## Data-mapping improvement work (alongside the roadmap)

- Heading recognition and the matching screen: deployed and verified live on the owner's 17 Dec upload (all four previously
  unconfirmed headings now recognised automatically).
- Goods received in a separate sheet (for example "PO Receipts"): built, tested, NOT deployed. Offered to the customer, never
  automatic: receipts are linked to purchase-order lines by order number (and product, where both sheets have it); part
  deliveries are added up and the latest date used; open orders stay blank; receipts by order only, for orders with several lines,
  are not linked (no guessing). The linked fields are always "Likely" and wait for the person. Existing matches unchanged.
- Not yet: items missing from the data entirely (Item_Type, On_Order_Qty in the 17 Dec file) can only come from the customer.

## Notifications

- Existing and deployed: every email recorded in the outbox; automatic retries with back-off for 3 days; customer release email only on formal release (never for a draft or approval); owner told when data is sent and when a report is held.
- Built and tested, NOT deployed: owner email when a customer uploads files (one per assessment per 30 minutes); failed emails counted on the Work page; per-email status (Sent / Retrying / Failed / Waiting) and "Send again" in the Outbox.

## Planned future capability

AI-assisted heading matching: not started, by the owner's decision (19 Dec 2026). First measure what the improved matching engine
achieves without AI. No API is connected or paid for; any design must not send customer data externally or incur charges without
an agreed privacy and cost approach.
