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

`run-library.js`: 53 checks passed, 0 failed, 0 blocked (after the owner-approved rule changes of 12 Dec 2026). `run-public-data.js` (SupplyGraph): 19 passed.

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
2. **Status words SCIE does not recognise are read as open.** Matching now names each unrecognised word and says it is read as
   still open. **Approved and done (12 Dec):** the exact statuses "Rejected" and "Void" are now cancelled, so they never count
   as stock on order. AdventureWorks's rejected lines had already been received before the snapshot, so its figures did not
   change.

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
- **Discontinued products shown as critical.** Four of the five "critical risk of running out" products were discontinued
  items with no stock. Matching warns when a column named like "Discontinued" (the opposite meaning) is matched to Active.
  **Approved and done (12 Dec):** products marked Active = N or No are left out of the critical finding and listed in their
  own Monitor finding. With the column prepared correctly, the critical finding now names 1 product, not 5.
- **"Verify on-order quantities before ordering"** was raised even when no purchase orders were supplied ("exceeds… by 0
  units"), and with a negative "exceeds" figure when purchase orders exceeded the stock table (AdventureWorks). **Approved and
  done (12 Dec):** it is raised only for a measurable difference. A negative difference reads "Snapshot-dated POs exceed
  inventory on-order by …". Without purchase orders or on-order quantities, the summary says the check could not be made.

### Olist (real e-commerce)

**Worked:**
- The real export (orders and products only) is refused clearly: SCIE needs a stock position.
- A stock column that is empty in every row is refused, never read as zero stock.
- Scale: with real sales for the 500 and 3,000 best-selling products, and illustrative stock (one month of average sales,
  invented and labelled as such), every check passed in 2.9 s and 8.7 s.

**Found:**
- **Real marketplace demand is very intermittent.** Among the 3,000 best sellers, the median product sold in only 6 of 24
  months. Products that sold 65 to 73 units and then stopped are classed "No recorded demand". The class is driven by recent
  demand, but the label read as if the product never sold. **Approved and done (12 Dec):** customers now read "No demand
  recorded in the supplied period" when the item never sold in the data, or "No demand in the last 12 months" when it sold
  earlier and 12 months of data cover the window (the window's real length if the setting or the data make it shorter).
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

### Correction (12 Dec 2026): a real, open bill-of-materials dataset does exist

The earlier statement that no real open BOM dataset exists was wrong. The **Mendeley "Automotive production network"** dataset
qualifies: "Data for: Optimisation model for multi-item multi-echelon supply chains with nested multi-level products",
Moetz et al., DOI 10.17632/pr3sdy5vp3.1, published 9 May 2020.
- **Status: available, but blocked here.** It is published and downloadable under CC BY 4.0, which permits testing.
  data.mendeley.com is not on this session's network allow-list (one attempt on the official host was refused by the proxy),
  and no official copy exists on an allowed host.
- **Real?** The paper (European Journal of Operational Research, 2021) says it uses real industry data from a multi-stage
  automotive network. The dataset page itself does not say how the data was anonymised.
- **Contents:**
  - a product structure of 28,049 items over several levels (cars, engines, gears);
  - 12 sites with their assigned products, starting and maximum stock;
  - 11 transport links with lead times and capacities;
  - bills of materials;
  - car demand over 14 days.
- **Suitability for SCIE:** partial, and still valuable.
  - It is the best available real test of BOM scale and multi-level structure.
  - It cannot test the full workflow: there is no monthly sales history (only 14 days of demand), no costs or prices, no
    purchase-order or supplier performance history, and the network has several sites.
  - SCIE would need the multi-level BOM flattened first, which is a known limitation.

**Access attempt (12 Dec, second batch):** the official site is still refused here, and its file listing cannot be read
through any allowed route. No mirror is used.

The same host also serves **DataCo SMART supply chain** (DOI 10.17632/8gx2fvg2k6.5): order lines with delivery performance
from a retailer and distributor. Allowing one host would therefore open two datasets.

To use it: allow `data.mendeley.com` in Settings › Capabilities. I would then add a converter: flatten the BOM to purchased
parts, take one plant's stock, and treat the 14-day demand as a short demand history clearly labelled as such.

## Candidates identified, round 1 (12 Dec 2026; not yet obtained)
Found in independent research; none downloaded, because their hosts are not on this session's allow-list. Licences checked
from the publishers' pages.

| Candidate | Real? | Licence | What it would test | Host |
| --- | --- | --- | --- | --- |
| USAID Supply Chain Shipment Pricing / GHSC-PSM Health Commodity Delivery | Real | US government open data | real PO dates, desired and actual delivery: supplier reliability, lead-time variability, messy headings | data.usaid.gov |
| Car parts, 2,674 monthly series 1998-2002 (Hyndman, expsmooth; Monash copy) | Real | open (Zenodo); package GPL | intermittent spare-parts demand | zenodo.org |
| NHS Prescription Cost Analysis, monthly | Real | Open Government Licence 3.0 | UK monthly quantities with a GBP cost; seasonality | NHSBSA open data portal |
| ONS Annual Business Survey (stocks and turnover by SIC) | Official statistics | Open Government Licence | UK sector stock-cover benchmarks (to verify the detail published) | ons.gov.uk |
| US Census Manufacturing and Trade Inventories and Sales | Official statistics | public domain | inventory-to-sales ratios by sector | census.gov |

**Ruled out:** Dominick's Finer Foods (Kilts Center): academic research use only.

**System export layouts** (column headings from the publishers' documentation; no data): Shopify product and inventory
CSV, Xero Items, Sage 50 ITEM.CSV, Unleashed products. Today's name-only suggestions find none of Variant SKU, Variant
Inventory Qty, Variant Price or Cost per item in a Shopify product export, suggest Status -> Active (Y/N) although Shopify uses
active / draft / archived, miss Sage's Item ID, and cannot read Shopify's one-column-per-location inventory export. These
layouts are proposed as the core of the Stage 3 matching benchmark.

**Stage 3 (12 Dec 2026):** the headings documented for Shopify (product, inventory, orders), Xero Items, Sage 50 inventory items
and Unleashed products are now suggested for the right SCIE columns (test-stage3-matching.js, EX1-EX3); Shopify "Available" is
deliberately not suggested as quantity on hand. Shopify's one-column-per-location inventory export is still not readable: use the
"All states" export (one row per location) with "add up locations". AdventureWorks now passes the ERP's MakeFlag as "Make or
Buy" into the new "Made or bought in" column: its 69 bought-in products are recognised and its material figures are no longer
withheld (library 56 passed, 0 failed).


## Export layouts (12 Dec 2026, owner brief section 7)

What "tested" means here: a fixture built **from the column headings the publisher documents**, run through SCIE's matching
(`tests/test-export-layouts.js`, 16 checks). **No real export file from any of these systems has been tested yet**; that needs a
customer's own export (the real-file policy applies: processed locally, never in the repository).

| System | Export | Headings recognised (examples) | Double-counting guard | Status |
| --- | --- | --- | --- | --- |
| Shopify | Inventory, "All states" (one row per location) | SKU, Location, On hand (current), Committed (not editable) → allocated, Incoming (not editable) → on order | "Available" and "On hand (new)" never used | Documented headings; fixture tested |
| Shopify | Inventory, "Available" (one column per location) | location columns converted to one row per location, then added up | available stock is never taken as on hand without a person; nothing matched to allocated | Documented layout; fixture tested |
| Shopify | Products; orders (line items) | Variant SKU, Title, Variant Price, Cost per item; Created at, Lineitem quantity, Lineitem sku | | Documented headings; fixture tested |
| QuickBooks Online | Products and services | Product/Service Name, SKU, Sales Price / Rate, Purchase Cost, Quantity On Hand, Reorder Point | | Documented headings; fixture tested |
| Odoo | Inventory › Reporting › Stock; Stock by location; products | Product, On Hand, Incoming, Unit Cost; Location, Inventoried Quantity, Reserved Quantity → allocated; Internal Reference, Sales Price, Cost | "Free to Use" (stock after reservations) never used as stock | Documented headings; fixture tested |
| Business Central | Items; stock; purchase lines; production | No., Description, Base Unit of Measure, Unit Cost, Unit Price, Replenishment System → made or bought in, Inventory, Qty. on Purch. Order, Qty. on Sales Order → allocated, Reorder Point, Safety Stock Quantity | | Documented field names; fixture tested (also the manufacturer example) |
| Xero | Inventory items | *ItemCode, ItemName, PurchasesUnitPrice, SalesUnitPrice | | Documented headings; fixture tested (test-stage3-matching EX1) |
| Sage 50 | Inventory items | Item ID, Item Description | | Documented headings; fixture tested |
| Business Central | Item ledger entries (sales history) | Posting Date → sale date, Item No., Quantity; Entry Type found: only Sale rows kept and their negative quantities made positive (returns reduce the month) | purchases and adjustments never counted as sales; quantity held as Unsure until the person keeps the sales rows | Documented fields (Microsoft Item Ledger Entry table); fixture tested (LG1-LG5) |
| Business Central | Purchase lines | Document No., Buy-from Vendor No., Order Date, Expected Receipt Date, Quantity, Quantity Received, Direct Unit Cost Excl. VAT | read as purchase orders, never as sales | Documented fields (Purchase Line table); fixture tested (BCP1). Item code ("No.") chosen by the person |
| Sage 50 | Product transactions (sales history) | Type, Product Code, Date, Quantity; only GO (goods out) kept | GI, GR, AI, AO, MI, MO, DI, DO, WO never counted as sales | Documented transaction types (Sage glossary); fixture tested (LG6-LG7) |
| Unleashed | Stock On Hand Enquiry | Product Code, Warehouse → location, Qty On Hand, Allocated Qty, Avg Cost → unit cost | "Available Qty" and "Total Cost" never used | Documented columns (Unleashed help centre); fixture tested (UL1-UL2) |
| Odoo | Any export showing products as "[internal reference] name" | split into Internal Reference (the code) and Name; the original kept | | Fixture tested (OD1-OD2) **and real export tested** (RX22-RX23) |
| Unleashed | Products | *Product Code, *Product Description, Default Purchase Price, Default Sell Price, Minimum Order Quantity | | Documented headings; fixture tested |

Searches for genuine Sage 50, Unleashed and Business Central exports in public repositories (13 Dec 2026: GitHub code search on
each system's own headings) found none; those layouts are tested only on fixtures built from the publishers' documentation.

Known gaps: Business Central purchase lines head the item code "No.", too general to match without a person; Business Central "Lead Time Calculation" holds date formulas (2W, 14D), not days, so it is never taken as a lead
time without a person (convert to days first); QuickBooks documents "Quantity as of date" as MM/DD/YYYY in some regions, which
SCIE does not read as text (choose an Excel date); Shopify and Odoo purchase orders for products bought for resale are not
analysed (SCIE reads purchase orders for materials only: KNOWN-LIMITATIONS).
Sources: help.shopify.com (inventory CSV), quickbooks.intuit.com (import products and services), the Odoo 20 Community book
(cybrosys.com, inventory reporting), learn.microsoft.com (Business Central item table fields).

## Real export files (13 Dec 2026, owner brief section 3)

Genuine inventory exports published in public GitHub repositories, found by searching for each system's exact export
headings. **None of these repositories states a licence**, so the files are not copied into this repository: they are fetched
into `PUBLIC_DATA_DIR/exports` (by sparse `git clone` of the commit below) and only read by `tests/public-data/run-exports.js`.
They are other people's test or small-shop data; they show that SCIE reads each system's real layout, not that SCIE's results
are right for a real business. Not commercial validation.

| File (cache name) | System and layout | Source repository and path | Commit | Rows | SHA-256 (first 16) |
| --- | --- | --- | --- | --- | --- |
| shopify-old-bandisha.csv | Shopify inventory, older layout | shrodinger123/bandisha `ynf_products/inventory_export.csv` | 5d2f51b | 2 | f6fbd01508911e4f |
| shopify-old-jevon.csv | Shopify inventory, older layout, 2 locations | Jevon-James/Jevon-James-2.myshopify.com `inventory_export (5) (1).csv` | d3a0777 | 57 | 07975f838f6ff9c2 |
| shopify-allstates-olbap.csv | Shopify "All states" | new-olbap/stock-shopify `exemples/export_shopify.csv` | 9179487 | 9 | b24bd8a35e9b8bc2 |
| shopify-available-omar.csv | Shopify "Available", 3 locations | Omar-tn/automatedInventoryService `inventory_export_1.csv` | 6b3ca97 | 24 | 57f5b171d2769fb9 |
| shopify-available-chageni.csv | Shopify "Available", 11 locations | mitsoltech8/Chageni-Garden `inventory_export_1.csv` | 9a6f448 | 57 | d90ba58fd09c0285 |
| shopify-available-schoolshoes.csv | Shopify "Available", 1 location, no SKUs | AdamTV/School-Shoes `SchoolShoes/inventory_export.csv` | 088910d | 244 | 39d8c04a5c2bd7d3 |
| xero-andi.csv | Xero inventory items (older, no quantity) | AndiAlvin/testing_v2_20250711 `Xero/InventoryItems.csv` | eaa1eba | 1 | 8887a52f4dd0f507 |
| xero-andi-qty.csv | Xero inventory items with Quantity | same repository, `Xero/InventoryItems-20250721.csv` | eaa1eba | 16 | 905d21612616c49b |
| xero-kenzo.csv | Xero inventory items (`*ItemCode`) | KenzoRei/TWL-UPS-Invoice-Parser `data/mappings/InventoryItems-20260319.csv` | 346bddc | 73 | 61d5c1f57baf91e6 |
| quickbooks-team23.csv | QuickBooks Online products and services | nalvarez508/team23-backend `OO3_Inventory.csv` | 8be7424 | 2,965 | af2715fe8968830a |
| odoo-products-isgalvez.csv | Odoo product list export (default list columns) | isgalvez24/odoo-mqtt-addon `demo_data/demo_data_3.csv` | 7093abb | 6 | ee398583b23ac88c |
| odoo-count-harrybird.csv | Odoo stock count, products as "[internal reference] name" | harrybirdnz/dev `.config/Code/User/History/11a46fdd/wzVQ.csv` | 27dbeaa | 41 | c6af15ffc7d866e3 |
| shopify-orders-xeno-stripped.csv | Shopify orders export (sales history, one row per order line) | Sanskar325/backend-xeno `orders_export_1.csv` | d1d61a5 | 12 | feebeda8b86cc61e |
| odoo-docs-order-lines.csv | Odoo quotations with related order lines (official documentation sample) | odoo/documentation `content/applications/essentials/export_import_data/o2m-quotations-order-lines.csv` | 40b252c | 5 | c39a02908e8005b1 |
| xero-sales-invoices-runpantry.csv | Xero sales invoices export (fictional `.example` businesses; drafts, voided, credit note) | just-every/run-pantry `fixtures/xero/sales-invoices.csv` | dc439a4 | 8 | 490c6b81333b48ce |

**What the real files found (all fixed, 13 Dec 2026), which the heading-only tests had missed:**
1. Shopify's older export (Location, Incoming, Unavailable, Committed, Available, On hand) and the "All states" export were taken
   for the one-column-per-location layout, so their quantity columns were treated as locations and the rows were mangled.
2. QuickBooks' "Sales Price / Rate" was suggested as the allocated quantity (it shared the word "sales" with "Qty on sales
   order"). A money heading is now never matched to a quantity, and a quantity heading never to money.
3. A byte-order mark at the start of the Xero and QuickBooks files hid the first heading (ItemCode, Product/Service Name).
4. Shopify's "not stocked" marker made "On hand" look like text, so it was not matched. It is now read as blank.
5. One export holds both the product list and the stock (Shopify, Xero, QuickBooks); only one role was used. The other is now
   offered too, as Likely, for the person to confirm.
6. Shopify products without a SKU had no code. SCIE now offers the handle and option values as the code (the person chooses).
7. After the location conversion the sheet was guessed as a bill of materials; it is now recognised as stock, and "Available"
   is offered for stock on hand only as Unsure, with the reason.

**Sales history exports (13 Dec 2026, RX24–RX33).** Three genuine sales layouts, cached with personal data removed: the Shopify
orders file had its 30 customer, address, email and payment columns stripped before caching (49 columns kept); the Odoo file is
Odoo's own documentation sample; the Xero file names only fictional `.example` businesses. What they found (all fixed):
8. Text dates were never read without the person choosing the order, so all three gave no monthly sales by default. SCIE now
   reads the dates themselves: all year-first (Shopify, Odoo) or day-first with a day over 12 → it offers that order; month-first
   (US, as in the Xero file) → it explains and asks for a re-export; anything ambiguous still asks. Nothing is guessed.
9. Odoo exports related lines under their order with the order's date blank on every line after the first. "Copy each order's
   details to its lines" is now offered.
10. Xero invoice exports include drafts and voided invoices (never issued) and credit notes (positive quantities). "Keep issued
    invoices; count credit notes as returns" is now offered.
Not yet covered: Shopify cancelled or refunded orders (the cached file has none), and invoices without item codes (services only;
SCIE says no product code is matched rather than inventing one).

**Result:** `run-exports.js` 36 passed, 0 failed. The engine is not run on these files: they hold no sales history.

### Tested with real files, and supported by documented headings only

| System | Status |
| --- | --- |
| Shopify | **Tested with real files**: older, "All states" and "Available" layouts (6 files) |
| Xero | **Tested with real files**: inventory items export (3 files) |
| QuickBooks Online | **Tested with real files**: products and services export (1 file, 2,965 items) |
| Sage 50 | Documented headings only: no genuine export found in public repositories |
| Unleashed | Documented headings only: no genuine export found (its API fields are public, its CSV exports are not) |
| Odoo | Documented headings only: no genuine stock export found |
| Business Central | Documented headings only. Field names confirmed against Microsoft's own source code (microsoft/BCApps, MIT licence: "Qty. on Purch. Order", "Qty. on Sales Order"), but no exported file was found |

Not yet tested with any real file: sales-history exports from any of these systems (Shopify orders, Xero invoices, QuickBooks
sales by product). The first customer's files remain the real test (the real-file policy).
