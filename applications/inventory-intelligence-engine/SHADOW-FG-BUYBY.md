# Shadow run: buy-by dates for bought-in finished products (P1)

**Status: SHADOW ONLY.** The owner approved this on 11 Dec 2026 for a shadow run only. Nothing here is shown to customers.
The calculation (`js/shadow/fg-buyby-shadow.js`) is not loaded by the app, and no screen, report, finding or export
mentions it. `tests/test-fg-buyby-shadow.js` proves this, and also proves that running it changes no approved result. It
needs a separate review and approval before it can appear anywhere a customer sees it.

## Rule under review

It mirrors the approved material rule ("order at safety stock", 7 Dec 2026). Full text is in the module header.

- **Scope:** finished products with no bill of materials, meaning bought-in products (retail and wholesale). Products that
  are made are left to production planning.
- **Act-by days:** the number of days until projected stock reaches safety stock, minus the lead time. Projected stock uses
  the engine's own daily demand, available stock and safety stock. Stock on order counts.
- **Suggested quantity:** demand over the planning horizon + safety stock − available − on order, rounded up to the minimum
  order quantity.
- **Value:** quantity × unit cost. It is null, never £0, when the cost is unknown.
- **Status and urgency:** the same thresholds as materials.
- **Missing inputs:** the product is Not Assessed, with the reason. Nothing is estimated in its place.

## Results (11 Dec 2026)

**Northstar (manufacturer):** no product is in scope, because all 50 have a bill of materials. No approved result changes.

**Northstar finished products only, run as a retailer:**

| Status | Products |
| --- | --- |
| ORDER NOW (Act now) | 8 |
| Order soon (Act this week / Monitor) | 2 (both Monitor) |
| Plan | 40 |
| Not Assessed | 0 |

All 3 products the engine rates Critical are ORDER NOW in the shadow, so the two never contradict each other.

## What the shadow run shows, and what I recommend before approval

1. **The quantity horizon is wrong for retail. Change it before approval.** Using the 12-month planning horizon, the shadow
   suggests a year of stock in one order: FG033 would be £304,371. That is right for checking material shortfalls over a
   year, but no retailer orders that way.
   - **Recommendation:** suggest one review period of demand (default 1 month, set in Settings) plus safety stock minus
     what's on hand and on order. Keep the act-by date as it is.
2. **Lead times are assumed (7 days) for every product.** Retail exports rarely include them, and there are no purchase
   orders for finished products in this data.
   - **Recommendation:** add an optional "Lead time (days)" column for products to the matching screen. Show "lead time
     assumed" clearly on every row, and set confidence to at most Medium when the lead time is assumed.
3. **Five products are ORDER NOW that the engine rates healthy or medium risk** (FG040, FG023, FG046, FG033, FG029). This
   happens because the rule orders at safety stock plus lead time, which is earlier than the risk classification reacts.
   It's consistent with how materials work, but a retailer will ask why a "healthy" product must be ordered now.
   - **Recommendation:** word these as "reorder now to stay above safety stock", not as a risk.
4. **On-order stock with no date is assumed to arrive one lead time away.** That's cautious, and it's stated on every row.
   It's worth keeping.

## Approval needed (later, separately)

Approval is needed for the rule above with changes 1 and 2, then a second shadow run on the first real retail workbook,
before any customer-facing use. This is a business-rule decision for the owner. It is not authorised by this shadow run.
