# First-customer readiness review

12 Dec 2026 (updated after the second review the same day). This review asks what could stop us onboarding a first paying customer, analysing their data and delivering a
professional written report by email. It reflects evidence from this repository's tests, the public dataset library and a
PDF of the customer report printed in headless Chrome. It contains no prices; those are kept privately.

Status key:
- **Blocker:** must be settled before taking money.
- **Risk:** likely to cause trouble with the first customer.
- **Ready:** checked.

## Onboarding

| Item | Status | Evidence and what to do |
| --- | --- | --- |
| Terms of engagement, liability limit, invoice and payment terms | **Draft ready** (owner to complete and have reviewed) | Drafted 12 Dec 2026 as a private doc, outside this public repository. Earlier note: A one-page engagement letter is needed: scope, delivery by email, data handling, "SCIE suggests, the business decides", no liability for ordering decisions, payment terms |
| Data handling statement (UK GDPR) | **Draft ready** (owner to complete and have reviewed): private doc, 12 Dec 2026 | The pack promises the file is not uploaded to an online service for analysis, but the file arrives by email. State where files are kept (an encrypted laptop), who sees them, and when they are deleted (for example 30 days after delivery). Usually no personal data is involved; say so, and ask customers not to send any |
| Data request pack | Ready | Sector pages, email-first, accurate about what SCIE covers (12 Dec revision) |
| Unusual exports (CSV, several files, two-row headings, US dates) | Risk | Matching handles messy single workbooks (customer simulation, 16 checks). CSV and several files are combined by hand (ONBOARDING step 3). Time the first preparation; quote anything over half a day as extra |

## Analysis

| Item | Status | Evidence and what to do |
| --- | --- | --- |
| A real customer workbook | **Risk** (highest) | Never run. Public data shows SCIE copes with real demand (Olist, SupplyGraph) and synthetic ERP shapes (AdventureWorks, Northwind). The first Health Check is the dress rehearsal: review every figure before sending |
| Retailers and wholesalers | **Risk** | They get risk classes, excess, forecasts and supplier reliability, but no reorder dates or order quantities for products. Products use a standard 7-day replenishment time unless production orders exist (KNOWN-LIMITATIONS 31). Without safety stock there is no ordering advice. The shadow buy-by and calculated safety stock calculations are ready for an approval decision |
| Manufacturers with sub-assemblies | Risk | A multi-level bill of materials must be flattened by hand first |
| Repeated per-item reorder points across sites | Ready | Matching warns, and an opt-in tick-box uses each figure once |
| Discontinued products and materials | Ready | Explicit N or No only; inactive materials still needed are reported (12 Dec) |
| Currency | Risk | Pounds only. A non-sterling export must be converted first |

## Delivery (email-first)

| Item | Status | Evidence and what to do |
| --- | --- | --- |
| Diagnostic report as a PDF | Ready (headless Chrome) | Northstar: 19 pages including the executive summary. A retailer-shaped workbook: 8 pages. The cover names the customer and the issue date. No blank pages; tables wrap. Print it once from the Windows laptop before the first customer |
| Health Check as a PDF | Ready (headless Chrome) | 3 pages, names the customer, tables wrap |
| Report wording for a non-specialist | Improved | The report now opens with an executive summary: plain-language lead, the five most important findings with status (Act now, Act this week, Verify first, Monitor), why each matters, the first step, recommended next steps, and what SCIE knows, estimates, lacks and needs checking. The detailed findings are still dense (material codes) |
| Orders when the on-order data disagrees | Improved | Affected ordering findings say "Verify before ordering" with both on-order figures, and word the orders as conditional. Quantities, tiers and ranking are unchanged |
| Dates | Improved | Act-by dates read "N days before the snapshot"; the report warns when the stock figures are more than 14 days old; the issue date is on the cover |
| Page numbers | Ready (headless Chrome) | "Page N of M" and the consultancy name in the footer |
| Overview headline count includes discontinued items | Decision | Findings and quarterly comparisons leave them out; the Overview tile does not |
| Optional Findings Review | Ready | Wording in the pack and ONBOARDING |
| A worked example to show prospects | Risk | Only the fictional Northstar demo exists. An anonymised case study after the first customer (founding-customer terms) closes this gap |

## Recommended order

1. Engagement letter and data handling statement (owner). Nothing else blocks taking money.
2. A free Health Check for a friendly first business, to prove the process end to end. Time each step.
3. Decide whether retailers and wholesalers should get reorder dates. If so, approve the shadow buy-by and calculated
   safety stock for customer use. This is the biggest gap for the most likely first customers.
4. Print the Diagnostic once from the Windows laptop and read it as the customer would.
