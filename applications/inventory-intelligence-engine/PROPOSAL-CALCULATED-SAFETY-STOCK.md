# Proposal: SCIE-calculated safety stock when the customer has none (11 Dec 2026)

**Status: proposal only. Nothing here is switched on.** The owner asked on 11 Dec 2026 for a proposal before any change. The
existing setting ("Policy driving risk", 0 = the business's own figures, the default) is unchanged.

## 1. Why this matters

Most real exports have no safety stock column. The public-data run (SupplyGraph, a real manufacturer's export) has none, and
retail exports rarely do. Without one, SCIE cannot work out when to order:

| Measured on | Safety stock | Materials to order now | Finding shown |
| --- | --- | --- | --- |
| Northstar (fictional), as supplied | recorded | 42 | "42 materials need ordering now" |
| Northstar with the safety stock left blank | none | **0** | before 11 Dec: nothing. Now: "No ordering advice for 100 materials: no safety stock recorded" |
| Northstar with the safety stock left blank, SCIE-calculated | calculated | 42 | "42 materials need ordering now" |

The finding added on 11 Dec 2026 makes the gap visible: missing advice is now stated rather than silently dropped. It does
not fill the gap.

## 2. The calculation (already in the engine, approved, unchanged)

Safety stock = z × √( lead time × daily demand variability² + (daily demand × lead-time variability)² )

- **z** comes from the service-level setting: 1.65 by default, about a 95% chance of not running out during one lead time.
  It is a setting, not a promise.
- **Daily demand variability** is the standard deviation of monthly sales, converted to days (÷ √30.4).
- **Lead time** is supplied, measured from purchase orders, estimated, or assumed (a default), in that order of preference.
- **Lead-time variability** is measured from purchase orders when there are enough. Otherwise it is 0, which understates the
  buffer.
- Reorder point = daily demand × lead time + safety stock.

## 3. Assumptions, and where they fail

1. Demand is roughly steady and normally distributed. Intermittent demand breaks this (many zero months, then spikes). In
   SupplyGraph, 46% of product-days have no sales, and the calculation then gives large buffers.
2. The lead time is known. An assumed lead time (the 7-day default) can be badly wrong either way.
3. Without purchase orders, lead-time variability is 0, so buffers are too small for unreliable suppliers.
4. The service level is a choice. A higher one ties up more cash, which is a commercial decision for the customer.

## 4. Data needed, and the confidence it earns

| Confidence | When |
| --- | --- |
| High | 12+ months of demand; lead time measured from 5+ purchase orders; demand in most months |
| Medium | 6–11 months; or lead time estimated from fewer orders; or some months with no sales |
| Low | lead time assumed; or fewer than 6 months; or demand in fewer than half the months (intermittent) |
| Not calculated | no demand, or no lead time of any kind: the item is Not Assessed with the reason, as today |

## 5. Measured effect on customer-facing results (shadow measurements, not shown to customers)

| Data | Own safety stock | SCIE-calculated |
| --- | --- | --- |
| Northstar (recorded safety stock exists) | 16 critical, 29 high/critical, 42 to order now; buffers £527,828 | 12 critical, 28 high/critical, 42 to order now; buffers £365,426 |
| Northstar, safety stock blank | 5 critical, **0 to order now** (advice missing) | 12 critical, 42 to order now |
| Retailer copy (lead times assumed 7 days) | 3 critical; buffers £178,119 | 2 critical; buffers £57,763 |
| SupplyGraph (real; derived stock; lead times assumed) | 18 critical; buy-by not possible for any product | **34 critical**; buy-by: 40 of 41 "order now" |

The recorded safety stock is a median 1.34 times the calculated value for Northstar, and 3.2 times for the retailer copy,
because the assumed 7-day lead time is short.

**What the numbers say:**
- Where the customer has no safety stock, calculating one restores the ordering advice. That is the main benefit.
- Where the customer has their own figures, replacing them changes risk classes noticeably. That should stay the customer's
  choice.
- On real intermittent demand with assumed lead times, calculated buffers can flag most products as critical. This is
  exactly where a confident-looking result would be wrong.

## 6. Recommendation

**Option B: calculate only where the customer has none, label it, and limit confidence.**

1. **Per item, not global.** Use the customer's own safety stock wherever recorded. Calculate it only for items with a blank,
   and leave every recorded figure alone. Today the setting is global, so this needs a small engine change: a third policy
   value, "own where recorded, otherwise calculated".
2. **Label it everywhere it appears.** Items show "Safety stock: SCIE-calculated (none recorded)". A finding that depends on
   it says so. The Diagnostic report's scope section says "Safety stock was calculated by SCIE for N items".
3. **Limit the confidence**, using the table in section 4. Findings that rest on Low-confidence calculated buffers are
   labelled Low.
4. **Guardrail for intermittent demand.** Where demand appears in fewer than half the months, don't calculate. Say "demand
   too irregular to calculate a safety stock; please supply your own".
5. **Make it visible on the matching screen.** When the safety-stock column is unmatched, say: "SCIE will calculate safety
   stock for these items (labelled, lower confidence)". Customers then know before they see results.

**Options not recommended:**
- **A, switch the existing setting on when no safety stock is found.** It replaces the customer's own figures wherever they do
  exist. Too blunt.
- **C, leave it off.** That is today's position, now honest thanks to the new finding. But customers without safety stock
  get no ordering advice, and that is most first customers.

## 7. Tests before approval to release

- Hand-worked safety stocks for 5 items, compared with the engine.
- Items with a recorded figure unchanged under option B (every existing golden and test unchanged).
- Labels present on every screen and report where a calculated buffer is used.
- The intermittent-demand guardrail checked on SupplyGraph.
- Confidence capped as in section 4.
- The re-check compares runs correctly when the policy differs (and warns).

**Effort:** one batch, after approval. The engine change is small; most of the work is labelling and tests.

**Decision needed:** approve option B for development (shadow first, then a customer-facing release after review), or choose
A or C.
