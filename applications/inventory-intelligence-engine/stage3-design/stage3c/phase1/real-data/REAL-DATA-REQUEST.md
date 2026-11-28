# Request for real business data — SCIE Stage 3C

**Status (28 Nov 2026): no real data has been obtained.** This request is ready for the owner to send. Phase 4 of
`../../ROADMAP.md` stays queued until a dataset arrives (roadmap note B).

## What we are asking for

At least one, ideally two, anonymised exports from a small or medium business that holds stock (a manufacturer, distributor,
wholesaler or retailer), in the same workbook layout SCIE already reads:

| Sheet | Minimum |
|---|---|
| Demand History | 24 months or more (36 preferred), monthly, for at least 50 products |
| Purchase Orders | at least 200 received orders, with order, promised and received dates |
| Products, Materials, Suppliers, Inventory, BOM (if they make things) | as normally exported |

Blank months should be left blank, not filled with zero, unless that is how the business records "no sales". SCIE will ask
which it is.

## How the data is protected

- The business gives written permission first. The owner records the date and what was agreed.
- The file is processed only on the owner's own computer, never uploaded to a server, never placed in the repository and never
  shared with Claude or any other online service. Anonymisation alone does not make it safe to share.
- The business may replace product, material and supplier names and identifiers with codes before sending. Quantities and dates
  are needed as they are.
- Only aggregate statistics may leave the owner's computer: counts, proportions and bucketed distributions, with a segment
  reported separately only where it has at least 10 products (owner-approved rule, 28 Nov 2026). The proportions describe that
  business only; they are never used as market benchmarks.
- The file is deleted when the agreed work is finished, unless the business agrees otherwise.

## What the owner runs

On the owner's own computer, with Node.js installed (nothing else to install):

```
node stage3-design/stage3c/phase1/real-data/validate-real-data.js "C:\path\to\their workbook.xlsx" --out "C:\Users\<you>\Documents\scie-summary.json"
```

The script refuses to write its summary inside the repository folder. It prints only aggregate statistics (see the script's
header) and whether the dataset meets the Phase 4 minimum (50+ products, 24+ months, 200+ received orders). Read the summary
before sharing it with anyone.

## What we give back

A short, plain-English summary for the business: how its products divide into demand patterns, how complete its history is, and
(after Phase 4) how SCIE's recommendations compare with its current stock settings. Nothing is changed in their systems.

## Draft message to a business (the owner adapts it)

> We are testing an inventory planning tool for small and medium businesses and would value 24–36 months of your sales history
> and purchase-order dates, exported from your system. You can replace product and supplier names with codes. The file stays on
> my computer, is never uploaded anywhere, and is deleted afterwards. In return you get a free summary of your demand patterns
> and, later, a comparison of the tool's suggested stock levels with your current ones. Would you be willing to help?
