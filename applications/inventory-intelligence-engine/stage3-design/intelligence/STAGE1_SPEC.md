# Intelligence Network — Stage 1 specification (as built)

Approved by the owner on 5 Dec 2026 ("Stage 1 Final Scope"). Stage 1 only; Stages 5 and 6 are not approved.

## What Stage 1 is

A read-only findings layer over results the engine has already calculated (`CGEngine.runEngine()` or `CGEngine.current()`).
It turns them into ranked, evidenced findings. It has **no UI**, is **not loaded by `index.html`**, and changes no existing
file, calculation, test, baseline or accepted result.

| File | Purpose |
|---|---|
| `js/intelligence/findings.js` | finding structure, severity and confidence mapping, action codes, `validate()`, finder contracts |
| `js/intelligence/finders/material-order.js` | `MAT-ORDER`: materials MRP says to order (ORDER NOW / Order soon), with the receipt-timing flag |
| `js/intelligence/finders/product-stock-risk.js` | `PROD-STOCK`: products the engine rates High or Critical |
| `js/intelligence/registry.js` | identity, de-duplication, 2-step links, ranking, overflow |
| `tests/intelligence/*` | contract, golden, ranking, confidence, registry and boundary tests; `run.js`; the Stage 1.5 gate helper |

## The finding

The 12 blueprint fields — `id`, `rule`, `subject`, `role`, `severity`, `headline` + `why` + `action`, `evidence`, `impact`,
`basis`, `confidence`, `related`, `status` + `history` — plus `when` and `stake`.

- **id** = finder code + subject type + subject id (for example `MAT-ORDER:material:RM022`). Never values.
- **severity** = the engine's `x.sev` with a fixed label: 3 Critical, 2 High, 1 Medium, 0 Low; anything else "Not assessed".
- **action** = a code (`MRP_ORDER_NOW`, `MRP_ORDER_SOON`, `EXPEDITE_OR_ORDER`, `REVIEW_STOCK_POSITION`) whose text is existing
  engine or management-summary wording.
- **when**: materials use MRP's own `by` text, parsed, never recalculated ("overdue by N d" = act now; a date = act by that
  date). Products: act now when the engine's facts say so (no available stock, or flag `fLTp`); otherwise undated. No date is invented.
- **stake** = monthly sales exposure only (materials: `x.exposed`; products: `m × price`, the definition the management summary
  uses). "Exposure, not a loss". `null` with a reason when the engine has no value.
- **impact** = a different, labelled measure (materials: MRP suggested order quantity and value at cost). Never added to stake.
- **confidence**: data confidence = `x.conf` unchanged; missing, null, unknown or "Cannot assess" → "Not assessed", never High.
  Conclusion confidence = data confidence, one step lower when the receipt-timing flag is set.
- **status** is `open` with an empty history (session status is a later stage).

## The one new rule: receipt-timing flag (MRP option A+)

`mrpCalc()` counts every receipt inside the horizon as available at once. The finder walks the same receipts in date order; if
one arrives after the stock is projected to run out at the engine's daily usage, the finding says "act-by may be earlier" and
conclusion confidence drops one step. It produces no date and never affects ranking. Not judged (null) under the On_Order_Qty
setting (`sup = 1`) or without usage or stock. Northstar: one finding flagged (RM022).

## Links (existing joins only, at most 2 steps)

Material → the products that use it (`result.bom`), only when both have findings; labelled *inferred: may be contributing*.
Material → its supplier as context. Roles (cause, symptom, standalone) are set from these links. Links never change severity or
confidence.

## Ranking and overflow

1. Tier = severity (Critical > High > Medium > Low). Not assessed is a separate group.
2. Act now, then dated act-by (earliest first), then undated.
3. Monthly sales exposure, highest first; unknown exposure after known.
4. Id.

`top(perTier)` returns the first N of each tier with the count of the rest, so a long Critical list never hides High items.
No money totals are produced anywhere.

## Not in Stage 1

The production-order finder (every Northstar order is simulated; none of the fixtures has an open order), supplier and forecast
finders, any UI, raw-material confidence inheritance, MRP option B, and any History V2 change.
