# Baseline extension 3: Stripe-only payments (proposed, 23 December 2026)

Owner decision, 22 Dec 2026: "We will use Stripe only for paid Diagnostics and SCIE Monitor. We will not offer bank transfer or manual invoice payment. Customers must pay before submitting a paid Diagnostic. Stripe should handle the payment and customer receipt." ... "Remove outdated invoice-payment assumptions from the platform and customer-facing wording."

This needs the owner's approval as a new approved baseline (platform-tests-approved-4). Until then the guard reports the two grown suites as PENDING. No count was lowered. Every assertion below that was changed tests the new rule at least as strictly as the old one tested the invoice route.

## Behaviour changed

- **Sending a paid assessment needs a purchase, always** (`lib/entitlements.js canSend`). Online payments on: "Buy … before sending". Off: "paid for online before it is sent, and online payment is not open yet". The `agreeInvoice` route is gone.
- **Assessments already sent unpaid under the earlier invoice terms** (for example the live verification case) stay held until the owner records the payment, now **whether or not online payments are on**. Before, the hold lifted silently once payments were switched on.
- **Checkout no longer asks Stripe for a post-payment invoice.** That cost 0.4% of the transaction, capped at US$2 per invoice. Stripe's receipt is the record.
- **Free-of-charge grants** (owner screen "Grant uses free of charge", formerly "Record a purchase paid another way") are stored at £0. They never count as revenue or as a paying customer.
- **Wording:** invoice wording is removed from the portal send screen, case page, emails, owner work list and case card, FAQ and help. The owner header reads "Owner area".

## Checks added (count grows)

| Suite | Check | What it proves |
|---|---|---|
| api (161 → 163) | P2a | A paid Diagnostic with no purchase is refused (402), even with `agreeInvoice: true` |
| api | W10b2 | A purchased assessment has no payment to record |
| report (40 → 43) | L1 | An assessment sent under the earlier terms shows the customer that payment is awaited |
| report | L2 | The owner's queue lists the payment to record, naming the earlier terms |
| report | L3 | Recording the payment clears the hold once; a second record is refused |

## Checks changed (same count)

| Suite | Check | Before (invoice route) | Now (Stripe only) |
|---|---|---|---|
| api | P2 | Sent after agreeing to the invoice | Sent with a purchase in place (granted by the owner in the test) |
| api | O13, O14 | One paying customer (A, invoice recorded) | No paying customer: neither the showcase account nor a free grant counts |
| report | P26 | Released by recording the invoice | Released by the consultant; no payment step |
| upgrade | U13b | "You pay when you send the Diagnostic" | "You pay online before you send the Diagnostic" |
| upgrade | U21, U24 | Sent agreeing to the invoice; released by recording it | Sent with its purchase; released by the consultant |
| retry | T1 | Label: "no purchase is needed" | Label: "with its purchase in place" (same assertion) |
| automation | B4 | Checkout includes a post-payment invoice | Checkout includes **no** post-payment invoice |
| browser | B18, B26d | Agree to the invoice; record it as paid | Purchase granted first; no payment card |
| journey | J7a–J7f, J8c–J8e | Invoice terms shown, agreement required, invoice emails, "Payment to record", release after recording | Told it is paid online first; sending refused without a purchase; sent once purchased with no invoice wording in screens or emails; no payment to record; report reaches the customer; no payment card |
| alternatives-review | (send step) | Agreed to the invoice | Purchase granted first |

## Test vehicle

Suites that need a sent paid assessment now put the purchase in place with the owner's grant endpoint (`POST /api/admin/orgs/:id/entitlements`). The online purchase itself stays covered by automation.test.mjs (checkout and webhook) and the staging Stripe test (S1–S23).

A test-only route, `POST /api/test/legacy-unpaid` (TEST_MODE only), simulates a case sent under the earlier terms for L1–L3.

## Evidence (local, 23 Dec 2026)

All 34 approved suites pass: 801 checks (796 approved + 5 added). capacity.test.mjs: 20/20 (proposed, not yet in CI).
