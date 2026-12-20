# SCIE Monitor: how it works (20 December 2026)

The owner's decisions, as implemented. Code: `src/lib/periods.js` (dates), `src/lib/monitor.js` (refreshes, grace period, daily job), `src/routes/billing.js` (checkout, notifications, switching, cancelling), `src/routes/owner.js` (price linking, owner view). Tests: `tests/monitor-billing.test.mjs` (33 checks, proposed extension: not part of the approved baseline until the owner approves it).

## The service

- **SCIE Monitor (monthly)**: £29.99 a month. **SCIE Monitor (annual)**: £299.99 a year. The amounts are the owner's, set on the Prices page and linked to the Stripe prices, never in the code.
- Both give one refreshed SCIE **stock** analysis per monthly entitlement period, from updated data the customer uploads. A refresh is sent as a "SCIE Monitor refresh" assessment and analysed exactly as a Stock Diagnostic (`analysis: 'diagnostic-stock'`; stock-only matching). It does not include the manufacturing analysis or any consultant time.
- Optional and independent. No Diagnostic is needed first. There is no trial, and nothing is ever subscribed without the customer ticking the agreement on the Billing page.
- One Monitor per business. A second checkout is refused, and the customer is pointed to switching instead.
- Shown and sold only when online payments are on and **both** Monitor prices are linked (`monitorReady`). Until then it doesn't appear anywhere for customers.

## Monthly entitlement periods: the actual date rules

- Periods are counted from the subscription's start date and time (its **anchor**), in UTC, not from calendar months.
- Each period starts on the anchor's day of the month, at the anchor's time.
- In a month that has no such day (anchor on the 29th, 30th or 31st), the period starts on that month's **last day**. The next period goes back to the anchor's day.
- This is the same rule Stripe uses to date monthly renewals, so a monthly plan's paid period is exactly one entitlement period.

| Anchor | Period starts |
| --- | --- |
| 31 Jan 2027 | 31 Jan, 28 Feb, 31 Mar, 30 Apr, 31 May, 30 Jun, 31 Jul, 31 Aug, 30 Sep, 31 Oct, 30 Nov, 31 Dec; the 12th ends 31 Jan 2028 |
| 30 Jan 2027 | 30 Jan, 28 Feb, 30 Mar, 30 Apr ... |
| 29 Feb 2028 | 29 Feb, 29 Mar, 29 Apr ... 29 Jan; the year ends 28 Feb 2029 (Stripe's renewal date). Year 2 starts 28 Feb 2029, its later periods return to the 29th |

- **Annual:** each paid year is divided into exactly **12** contiguous periods. The 12th ends exactly when the paid year ends.
- **Monthly:** one period, exactly the paid month.

## Issuing refreshes

- Refreshes are issued only inside a **paid** period. The subscription records `paid_from` / `paid_until` only when a payment succeeds. (Stripe moves its own period on even when a renewal fails, so Stripe's period is never used for this.)
- The first refresh is issued when the first payment succeeds.
- Each later refresh is issued when its period starts, by whichever runs first:
  - the daily job (03:17 UTC);
  - the customer opening the portal;
  - the customer sending a Monitor refresh;
  - the payment notification.
- Every period that has started and is missing is created. A missed daily job therefore loses nothing, and a paid year always shows exactly 12 on record.
- **No duplicates:** a unique database index (`entitlements_monitor_period`: business, product, period start) means a refresh cannot exist twice, whatever runs at the same moment. Tested with five processes at once.
- **No carry-over:** a refresh is usable only until its period ends.
- **Next annual cycle:** it starts only when the annual renewal is paid. A failed renewal issues nothing for the new year.

## Switching between monthly and annual

- Done in the portal (Billing › Your SCIE Monitor › Switch). Plan changes are switched off in Stripe's own billing pages.
- Technically it's a Stripe subscription schedule:
  - the current plan runs to the end of the paid period;
  - the new price starts at that renewal;
  - nothing is charged or refunded in between (no proration).
- The customer sees the scheduled switch and its date, and is emailed a confirmation.
- **Cancelling a scheduled switch** releases the schedule. The plan, the period and the refreshes are unchanged, and the customer is emailed.
- **No refresh is added or removed by a switch.** The old plan's last period ends exactly where the new plan's first period starts, and the plan changes only when the first invoice on the new price is **paid**.

## Cancelling

- Cancelled in the portal (or Stripe's billing pages, set up by the owner's Connect button to cancel at the end of the period).
- The subscription ends at the end of the period already paid for. On an annual plan, the remaining monthly refreshes of the paid year are still issued as each period starts.
- After it ends, nothing more is issued.
- "Keep my subscription" withdraws a cancellation before it takes effect.
- No automatic refund for unused time. The owner can refund from the Payments page at his discretion, and the law's mandatory rights are unaffected.

## Failed renewal: the 14-day grace period

1. **First failure:** `past_due_since` is recorded. The customer is emailed (with the date the grace period ends), and the portal shows a banner.
2. **During the 14 days:**
   - Stripe retries the payment;
   - the unused refresh from the last paid period stays usable;
   - no new refresh is issued.
3. **Payment succeeds:** the grace period ends, and the new period's refresh is issued.
4. **14 days pass unpaid:** the daily job ends the subscription. It is marked ended at once, Stripe is asked to cancel it, and the customer is emailed. Nothing further is issued.

## Quarterly Stock Review transition

- **Stock:** withdrawn from new purchases automatically once Monitor is ready (`replacedBy: 'monitor'`). It was never removed: existing subscribers keep it, and an assessment already paid for can still be started.
- **Manufacturing:** stays until a Manufacturing Monitor exists.

## Stripe prices

- The Prices page **links** existing Stripe prices. It no longer creates Stripe products or prices.
- A link is accepted only if the Stripe price is:
  - active, in the key's mode (test on staging), and in GBP;
  - exactly the amount set on the Prices page;
  - the right type: one-off for a Diagnostic, monthly or yearly for the Monitor plans, every 3 months for a Quarterly Review;
  - licensed (not metered), with no trial;
  - on an active product that no other SCIE service uses (both Monitor plans must be prices of the same Stripe product).
- Changing an amount on the Prices page unlinks a price that no longer matches, so checkout can never charge a different amount from the one shown.
- `scripts/stripe-setup.mjs` (which created prices) is no longer part of the procedure. It stays in the repository only because its test is in the approved baseline; removing it is a baseline change to propose to the owner.
