# Platform test baseline: extension 2 and one approved suite changed (proposal, not approved)

20 December 2026. For the owner's review. Nothing here alters the approved baseline (tag `platform-tests-approved-1`: 30 suites, 706 checks) without the owner's approval.

## 1. New suite: monitor-billing (33 checks), proposed extension

`tests/monitor-billing.test.mjs` tests SCIE Monitor billing end to end on the real Workers runtime, against a local stand-in for Stripe (signed webhooks as Stripe sends them; no real account). It covers:
- the date rules, including the 31st and 29 February;
- exactly 12 refreshes per annual year;
- first refresh on payment;
- no duplicates under concurrency;
- catch-up after a missed job;
- switching both ways, and cancelling a switch;
- cancelling and keeping the subscription;
- the 14-day grace period, a successful retry, and grace expiry;
- emails;
- the owner's view;
- data separation;
- Monitor price linking.

It is recorded in `tests/accepted-results.json` as PENDING, separately from the approved suites, like extension 1 (journey 33, alternatives-review 14).

## 2. Changed: stripe-connect (approved, 9 checks): same count, four checks rewritten

**Why:** the owner decided on 20 December 2026 that the Prices page must not create Stripe products or prices (no duplicates); existing Stripe prices are linked instead. Four approved checks tested exactly the behaviour that was removed:

| Check | Before (approved) | Now |
| --- | --- | --- |
| SC5 | Setting a price creates a Stripe product and a £495 one-off price | Setting a price creates nothing in Stripe; checkout stays off until a price is linked |
| SC6 | The Quarterly Review is created as a 3-monthly price | A linked price that renews, or charges a different amount, is refused with the reason |
| SC7 | Saving the same price again creates nothing new | The matching one-off £495 test price is linked; saving the same amount keeps it linked and creates nothing |
| SC9 | Checkout uses the price the platform created | Checkout uses the linked Stripe price |

- SC1–SC4 and SC8 are unchanged. The suite still has 9 checks, so the guard's count comparison passes.
- The *content* of an approved suite has changed, though, so this is reported here for approval, not treated as routine.
- The rewritten checks are not weaker: they test the new rule (link-only, with validation) as strictly as the old ones tested creation.

## 3. Changed: browser (approved, 53 checks): a timing fix, no check changed

- **The problem:** the suite intermittently stopped with `net::ERR_ABORTED` after check B18o, about 1 run in 3. It went back from the /scie/ redirect and opened the next page before the return had finished loading.
- **Not caused by the Monitor work:** reproduced on the earlier commit 5ec7766 (1 failure in 3 runs) as well as on the new code.
- **The fix:** `goBack()` now waits for the page to finish loading (`waitUntil: 'networkidle0'`). No check was removed, loosened or renamed, and the count is still 53.

## 4. Not changed

- `stripe-setup.test.mjs` (13, approved) still passes. The setup script it tests is no longer part of the procedure (see `docs/MONITOR.md`). Removing the script and its test would reduce the approved baseline, so it is left in place until the owner decides.
- No other approved suite was edited for this work. The full run after the change: see the commit message.

## If approved

- A switching commit sets `approvedTag` to the next tag and records journey 33, alternatives-review 14, monitor-billing 33, and stripe-connect 9 (new content).
- The owner creates that tag on that exact commit.
