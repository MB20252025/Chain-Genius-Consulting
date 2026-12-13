# Genuine sales-history exports still to test (13 Dec 2026)

Tested so far with genuine files: stock and product lists only (Shopify, Xero, QuickBooks Online, Odoo). **No system's
sales-history export has been tested with a genuine file.** Sales history drives forecasts, stock cover and reorder points,
so this is the most important remaining compatibility gap.

The safe source: each system's **own demonstration company or trial with sample data**. The data is the vendor's fictional
data, the export is the system's genuine format, and no customer is involved. Each takes one sitting: sign up (free), open
the demo company, run the report named below, export to Excel or CSV, and send me the file (or put it in a shared folder).
Files stay out of the public repository; I record their names, sizes and fingerprints only.

| Priority | System | Free source of fictional data | Export to send | Also useful from the same session |
| --- | --- | --- | --- | --- |
| 1 | **Microsoft Dynamics 365 Business Central** | Free trial; it opens in the CRONUS demonstration company with sample data | Item Ledger Entries (filter: last 24 months), Open in Excel | Items list; Purchase Lines; Vendors |
| 2 | **Sage 50 Accounts (UK)** | Installed Sage 50 includes Demonstration Data and Practice Data companies (File › Open) | Product transactions / product activity report, exported to CSV or Excel | Products list; Purchase order lines |
| 3 | **Unleashed** | 14-day free trial; choose "add example data" when first signing in | Sales Enquiry or Sales Order lines (Reports › Sales), exported | Stock On Hand Enquiry; Purchase Orders |
| 4 | **Xero** | Demo Company (free with any Xero login; fictional data, resets every 28 days) | Sales by Item (Inventory Item Details) report, exported | Inventory items; Purchase orders |
| 5 | **QuickBooks Online** | Intuit's free sample company ("test drive") | Sales by Product/Service Detail, exported | Products and services; Purchase orders |
| 6 | **Odoo** | Odoo's free trial (with demo data) or the public demo | Sales Analysis by product and month (or Sales Order Lines), exported | Purchase order lines |
| 7 | **Shopify** | A free Shopify development store with test orders (Shopify Partners) | Orders export (line items) | Inventory export |

What I check on each file: SCIE recognises it as sales history; dates, product codes and quantities are matched; returns,
cancellations and non-sale movements are handled (never counted as sales); monthly totals equal the system's own report
totals for two or three products picked by hand; and the readiness message says what else is needed. A file that fails
becomes a test and a fix, then a line in LIBRARY.md.

Caveats: demo data is the vendor's invention, so it proves SCIE reads each **format**, not that its results are right for
a real business. Some demo companies have little sales history (fewer than 6 months would be Red, correctly); that still
tests the format. Real customers' first exports, processed in the portal, are the final check.

Where I cannot do it myself: each source needs an account in your (or the business's) name, and most need Windows or a
sign-in that this workspace cannot reach. If you prefer, give me temporary access to a trial account you create and I can
run the exports through a browser session.
