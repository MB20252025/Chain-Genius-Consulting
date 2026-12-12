# Public dataset library

The record of every public dataset SCIE has been tested against, or that we tried to get. Last updated 12 Dec 2026.

**Rules.**
- No dataset is stored in this repository. The runners fetch each one at a pinned version into a cache folder outside it.
- **Real** means records of a real business, anonymised. **Synthetic** means a fictional company. A synthetic dataset is a
  stress test of how SCIE copes with a shape of data. It is never evidence that SCIE works for real businesses.
- The checks test robustness and honesty, not expected figures:
  - nothing crashes;
  - no NaN, "undefined" or £0 stands in for an unknown;
  - every item is classified, or Not Assessed with a reason;
  - matching tells the consultant what it will do.
- Each dataset goes through the same path as a customer workbook: an export shaped as the source system gives it, then
  SCIE's own matching logic with the choices a consultant would make, then the engine.

Runners: `run-public-data.js` (SupplyGraph) and `run-library.js` (the rest). Converters live in `converters.js`. The sources,
licences and pinned versions are listed in `sources.json`.

## Datasets tested

| Dataset | Real or synthetic | Business type | Licence (checked) | What it exercises |
| --- | --- | --- | --- | --- |
| SupplyGraph (Bangladesh FMCG; pinned commit 0e6d010) | **Real** | manufacturer, run as finished products | LGPL 2.1 | real demand, production and issues; no costs, prices, safety stock or POs |
| Olist Brazilian e-commerce (official GitHub, d9e4980) | **Real** | e-commerce marketplace | MIT on the GitHub copy (the Kaggle copy is CC BY-NC-SA; not used) | 112,650 real order lines, 32,951 products, very intermittent demand; no stock, costs or purchasing |
| AdventureWorks (Microsoft SQL Server samples, f0c567a) | Synthetic | manufacturer: multi-level BOM, purchased parts, work orders, several stock locations | MIT | every SCIE sheet at once: 121,317 sales lines, 4,189 PO lines, 43,420 work orders, 637 stock rows over 13 locations |
| Northwind (same repository) | Synthetic | food wholesaler (77 products, 29 suppliers) | MIT | sales lines, a discontinued flag, reorder levels, units on order; no costs and no safety stock |

All licences permit testing. Olist permits use beyond testing under MIT only from its GitHub copy. Of its 32,951 products, 17,983 sold only once.

## Results (12 Dec 2026)

`run-library.js`: 48 checks passed, 0 failed, 0 blocked. `run-public-data.js` (SupplyGraph): 19 passed.

### AdventureWorks (synthetic manufacturer)

**Worked:**
- Matching with ordinary consultant choices: sales lines added up by month, stock at several locations added up,
  year-first text dates, purchase orders, work orders.
- Every check passed, in about 20 seconds for 210 products and 87 to 128 materials.
- Supplier scores came from purchase-order history (49 to 66 suppliers scored).
- Lead times were calculated from the data for 221 items.
- SCIE flagged a large gap between on-order quantities in the stock table and open purchase orders. It is correct to flag
  this: the sample's own data is inconsistent, with "Pending" orders that have already shipped in full.

**Found and fixed (import only, no calculation change):**
1. **Reorder points and safety stock added up across locations.** The stock table repeats the same item-level reorder point
   and safety stock on every location row, as many ERP exports do. SCIE added them up like stock, which doubled or tripled
   them.
   - Measured effect: high-risk items went from 45 to 215 and critical from 16 to 30.
   - Matching now warns: "221 of the 221 items… have exactly the same reorder point and safety stock on every location row".
   - A new tick-box, off unless the consultant chooses it, uses such a figure once.
   - Figures that differ between locations are still added up.
2. **Status words SCIE does not recognise are read as open.** "Rejected" purchase orders (106 lines) counted as stock on
   order. Matching now names each unrecognised word and says it is read as still open. The analysis recognises only
   Received, Closed, Complete, Completed and Cancelled. Changing that would be a business-rule change, so it is a proposal.

**Could not handle:**
- **The multi-level bill of materials as exported.** 141 of the 199 "materials" are sub-assemblies the company makes. They
  have no supplier or lead time, so SCIE treated them as materials with an assumed lead time. The results are only
  meaningful after a consultant flattens the BOM to purchased parts, which the converter can do.
- **Currency:** values are in US dollars. SCIE has no currency conversion, so they were treated as £ only to exercise the
  arithmetic.

### Northwind (synthetic wholesaler)

**Worked:**
- No cost prices, so stock value is shown as unknown, not £0.
- No safety stock, so ordering advice is Not Assessed and matching explains why.
- The partial last month was warned about.
- It ran in 0.2 s.

**Found:**
- **Discontinued products shown as critical.** Four of the five "critical risk of running out" products are discontinued
  items with no stock. SCIE records an Active (Y/N) column but its risk findings do not use it. Matching now says so. It
  also warns when a column named like "Discontinued" (the opposite meaning) is matched to Active. Leaving inactive items out
  of the findings is a business-rule change, so it is a proposal.
- **"Verify on-order quantities before ordering"** is raised as an Act-this-week finding even when no purchase orders were
  supplied. In that case it reads "exceeds… by 0 units". It is also raised when the purchase orders exceed the stock table,
  with a negative "exceeds" figure (AdventureWorks). This is an existing customer-facing finding, so the correction is a
  proposal and has not been made.

### Olist (real e-commerce)

**Worked:**
- The real export (orders and products only) is refused clearly: SCIE needs a stock position.
- A stock column that is empty in every row is refused, never read as zero stock.
- Scale: with real sales for the 500 and 3,000 best-selling products, and illustrative stock (one month of average sales,
  invented and labelled as such), every check passed in 2.9 s and 8.7 s.

**Found:**
- **Real marketplace demand is very intermittent.** Among the 3,000 best sellers, the median product sold in only 6 of 24
  months. Products that sold 65 to 73 units and then stopped are classed "No recorded demand". The class is driven by recent
  demand, but the label reads as if the product never sold. The wording is a proposal: "No demand in the last 12 months".
- SCIE offers nothing to a business that has sales but no stock records (common in e-commerce). A sales-only demand and
  forecast report is a product idea, not a defect.

### SupplyGraph (real FMCG manufacturer)

The findings are recorded in README.md. The "undefined" names, £0 sales at risk and the compulsory supplier list were fixed
on 11 Dec.

## Tried and not obtainable here

These hosts are not on this session's network allow-list. Under the session's rules I do not route around that through
other hosts or mirrors. Where an official source exists on an allowed host (Olist's own GitHub, Microsoft's own GitHub), it
was used.

| Dataset | Real? | Why it matters | Blocked by |
| --- | --- | --- | --- |
| M5 forecasting (Walmart: 3,049 products, 10 stores, daily) | Real | retail at scale, prices, events | data on Google Drive; the repository holds code only |
| Online Retail II (UK gift wholesaler, about 1M lines) | Real | UK SME wholesale, returns, cancellations | archive.ics.uci.edu |
| Hierarchical pasta sales | Real | brand sales through retail | archive.ics.uci.edu |
| MEVGAL dairy sales | Real | food manufacturer to retailers | zenodo.org |
| Bosnian retailer benchmark | Real | retail, 8 years | data.4tu.nl |
| FreshRetailNet-50K | Real | stockout flags (lost sales) | huggingface.co |
| Demand Prediction in Retail | Real | e-commerce weekly SKUs | demandprediction.github.io |
| Kaggle datasets (supply-chain, DataCo, store-item demand) | mixed | many | need the owner's own Kaggle sign-in; I will not enter credentials |

No real, openly licensed dataset with bills of materials, production orders and stock together has been found. The first real
customer workbook will be SCIE's first real BOM test.
