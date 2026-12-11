# Public-data testing programme

This tests SCIE against realistic, publicly published business data, without anyone downloading files by hand. It
complements the fictional datasets (Northstar and the synthetic scenarios). It does not replace testing on a real customer
workbook.

## Rules

- **No public data is committed to this repository.** `run-public-data.js` fetches each source at a pinned version into a
  cache folder outside the repository (`PUBLIC_DATA_DIR`, default `<system temp>/scie-public-data`). It refuses a cache folder
  inside the repository.
- `sources.json` records, for every source, its publisher, licence and pinned version. It also says which figures are real
  and which the converter derives (for example, stock worked out from production and issues). Derived figures are never
  described as recorded ones.
- The checks are about robustness and honesty, not about matching a reference answer:
  - nothing crashes;
  - every shown figure is a number or "not available", never NaN, "undefined" or £0 for an unknown;
  - every product is classified, or is Not Assessed with a reason;
  - missing data is reported;
  - findings are produced;
  - the quarterly re-check works between two real periods;
  - the shadow buy-by calculation behaves.
- A source that cannot be reached is reported as **BLOCKED**, never as passed.

## Sources (11 Dec 2026)

| Source | Business type | Status |
| --- | --- | --- |
| SupplyGraph (FMCG manufacturer, Bangladesh; LGPL 2.1) | manufacturer, run as finished products | **Runs**: 15 checks pass |
| Online Retail II (UCI; UK online gift retailer, about one million invoice lines; CC BY 4.0) | retailer and wholesaler | BLOCKED: host not on the network allow-list |
| Demand Prediction in Retail book data (44 SKUs, 100 weeks) | e-commerce retailer | BLOCKED: host not on the allow-list; licence to confirm |

To unblock the two retail sources, the owner can allow `archive.ics.uci.edu` and `demandprediction.github.io` in claude.ai
Settings › Capabilities. No files need downloading.

## What the first real-data run found (and what was fixed)

These are on SupplyGraph, an export shaped like a typical ERP one: no costs, prices, safety stock, suppliers or purchase orders.

1. **Fixed:** findings printed "undefined" after product codes when the product list had no names.
2. **Fixed (owner rule: unknown values never shown as zero):** monthly sales at risk read "£0 a month" when no selling
   prices were recorded. It now says the value is not available. When only some products have prices, the total says how
   many products it covers.
3. **Fixed:** the matching screen refused workbooks without a supplier list. That list can now be left out, and the
   consequence is stated.
4. **Recorded, not changed (approved calculation):** without unit costs, the engine holds each stock value as
   not-a-number internally. Every screen already shows it as "not available", and the checks prove no such figure is shown.
5. **Product insight:** with no safety stock recorded, which is common, the buy-by rule cannot run for any product. SCIE
   already has a "SCIE-calculated safety stock" setting. Offering it automatically when the customer has none is a
   recommendation for the owner.

## Running

```
NODE_PATH=<pinned test node_modules> node tests/public-data/run-public-data.js
```

The first run needs git and network access. The exit code is 0 when every reachable source passed, 1 when a check failed,
and 3 when nothing could be run. It is not part of the fast or full tiers, because those must not depend on the network.
