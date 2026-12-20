# Changelog

## v0.7 Alternative suppliers; one order line counted once (20 Dec 2026; NOT a release, no tag)
- resale-ordering.js: alternatives per product (approved / unconfirmed / not usable, with the reason); RS-DEPENDENCY-RISK leaves out
  products with an approved alternative; new RS-ALT-CHECK (Monitor); productSuppliers reads alternative-supplier columns;
  supplierApprovals and optionsFromBook added. Past-due lines for products in excess are reported under RS-ORDER-INTO-EXCESS
  only (found by the live check: 25 lines counted twice). Reorder dates and quantities unchanged (test-resale-ordering 26/26).
- exposure.js: dependency leaves out products with an approved alternative; a note that no amount is counted in two rows.

## v0.7 Exposure summary and supplier dependency (20 Dec 2026; NOT a release, no tag)
- New js/analysis/exposure.js (CGExposure): reads the engine, reseller and demand results; no calculation of its own.
- resale-ordering.js: sourcing per product (suppliers in the last 12 months), each supplier's share of purchase spend, yearly sales
  value; RS-SUPPLIER-LATE evidence states what depends on each supplier; new RS-DEPENDENCY-RISK. Reorder statuses, dates and
  quantities unchanged (test-resale-ordering 26/26, examples 53/53). Wording: "SCIE's priority findings" (not "stock-health section").
- test-a1-static accepted count 45 -> 46 for the new file, PENDING the owner's approval.

## v0.7 Old orders: three answers; demand-measure study (20 Dec 2026; NOT a release, no tag)
- customer-matching.js prepare(): still coming / not coming / unsure applied to the analysed copy (status marked; not coming as cancelled).
- resale-ordering.js: lines confirmed still coming join RS-OVERDUE (chase); unsure lines are reported in RS-OVERDUE-OLD as to investigate.
- demand-signals.js: cover at the recent rate shown for rising products classed as excess. Excess calculation unchanged after a
  backtest showed responsive measures were less accurate (platform/docs/STUDY-2026-12-20-demand-measure.md).

## v0.7 Stock availability and old orders (19 Dec 2026; NOT a release, no tag)
- js/resale/resale-ordering.js: gapProjection (stock-out within the lead time, open orders on expected dates, lost sales; recent rate
  when sales rise), RS-STOCKOUT-GAP and RS-CRITICAL-COVERED; salesShift warning in RS-REORDER-NOW; RS-OVERDUE-OLD states how many
  products would run out if the old lines are not coming; confirmedNotComing counted and stated. Statuses, dates and suggested
  quantities unchanged (test-resale-ordering 26/26, examples 53/53).
- js/import/customer-matching.js: oldOpenLines() and the customer's answer (opts.oldLines) applied in prepare() to the analysed copy.
- js/analysis/demand-signals.js: open orders from the reseller analysis (ctx.onOrder).

## v0.7 Changes in demand (19 Dec 2026; NOT a release, no tag)
- New js/analysis/demand-signals.js (CGDemand): DM-RISING, DM-FALLING, DM-SPIKE, DM-FORECAST from the engine's results; no engine
  calculation, class, reorder date or quantity changed. Season check against the same months a year earlier where 24 months exist.
  Report section "Changes in demand" added by the platform's report renderer only when there are findings.

## v0.7 Accuracy from the owner's 17 Dec data (19 Dec 2026; NOT a release, no tag)
- Matching: multiLocation() recognises a stock list with one row per product and location; plain YYYY-MM-DD text dates are read in
  any date setting (timestamps still need the person's choice).
- Reseller findings: RS-OVERDUE limited to lines up to 60 days late; RS-OVERDUE-OLD (Act this week, Verify first) for older lines;
  RS-REORDER-NOW title splits new orders from open-order cover; RS-ORDER-INTO-EXCESS leaves out lines reported as old overdue;
  RS-LEADTIME-VARIABLE needs 12 deliveries and skips suppliers in RS-SUPPLIER-LATE, whose evidence now shows the spread.
  The reorder calculation is unchanged (test-resale-ordering 26/26, examples 53/53).

## v0.7 Supplier performance from goods received (19 Dec 2026; NOT a release, no tag)
- Reseller section (js/resale/resale-ordering.js): four findings from purchase orders and receipts: RS-LEADTIME-STATED (planned
  on a stated lead time the supplier's own deliveries do not meet), RS-LEADTIME-RISING (last 90 days against the 9 months before),
  RS-SUPPLIER-SHORT (1 delivery in 5 or more short), RS-LEADTIME-VARIABLE (slowest 1 in 10 far above typical, on products already
  close to reordering). Each only when it changes what to do. The reorder calculation, lead-time choice and dates are unchanged
  (test-resale-ordering 26/26, examples 53/53). Findings listed Act now, Act this week, Monitor (stable).
- Supplier table: slowest 1 in 10 lead time, last-90-days median; short deliveries counted over lines with both quantities.

## v0.7 Free Health Check versus Diagnostic, and the upgrade (19 Dec 2026; NOT a release, no tag)
- Recognition: four more alternative headings from the owner's 17 Dec upload: "Sales_Month" (Month_Start), "Stock_On_Hand_Units"
  (On_Hand_Qty), "Purchase_Order_ID" (PO_ID), "Promised_Delivery_Date" (Promised_Date). Values are still checked before acceptance.
- Platform (no change to SCIE's calculations or ordering): the Free Health Check prints SCIE's own Overview print (the short report)
  instead of the full Diagnostic; a customer upgrades a released Health Check to a Diagnostic without uploading or matching again.
  See platform/ROADMAP.md.

## v0.7 Upload matching: recognition and attention-first screen (19 Dec 2026; NOT a release, no tag)
- Recognition: headings with the same words once unit and currency words are read alike are recognised ("Allocated_Units",
  "Reorder_Point_Units", "Safety_Stock_Units", "Unit_Cost_GBP", "Payment_Terms_Days", "Warehouse_ID", "Active_Status"), from
  the owner's own test upload of 17 Dec 2026 that could not be matched. Values are still checked before anything is accepted;
  the "Available is not stock on hand" safeguard is kept. Headings SCIE does not need are explained, not flagged as problems.
- Matching screen: "Your heading" and "SCIE field" labelled; matches recognised automatically hidden by default; "What SCIE
  still needs" panel (fields nothing supplies and their effect); unused headings with a searchable "Use it as" list of open
  SCIE fields (format and units shown); "Changed by you" / "Confirmed by you"; "Ask for help with this heading".
- Owner: Headings page (unused headings across assessments, matchings waiting, help requests, heading rules). Rules only
  suggest (never more than Likely), never change a saved matching. Calculations and ordering rules unchanged.

## v0.7 One commercial site on Workers Free (13 Dec 2026, owner's final build brief; NOT a release, no tag, not deployed)
- One site: the company website at the root and the customer platform beside it (sign-in at /signin.html), under one strict
  security policy (the website's inline styles and script become files at build). The separate staging environment, its
  workflows and the reviewer preview were retired: reviewers use the real site.
- Owner control centre: Payments (every payment, status filters, refunds through Stripe), Prices (prices and availability shown
  on the website and portal; Stripe products and prices created automatically), People and activity (suspend and restore),
  Showcase (a customer account with every package and no payments, initial password shown once, own password required at first
  sign-in, never counted as a customer or revenue, no admin access).
- Payments: with only the Stripe secret key, one admin button creates the payment-notification endpoint; live keys are refused
  by the deploy workflow (owner approval needed).
- Email without paid services: the owner's Gmail through SMTP with an app password (Workers TCP sockets), outbox fallback.
- Deploy: "Deploy Chain Genius" workflow (check-only or deploy; finds or creates the free database; sets secrets from GitHub
  secrets; generates the password pepper), "Roll back Chain Genius", "Check Chain Genius". GO-LIVE.md for the owner.
- Tests: api 154 (+20 owner, showcase, prices), new smtp 5, stripe-connect 9, site 8; all platform suites pass.

## v0.7 Workers Free and sales-history exports (13 Dec 2026, owner decisions; NOT a release, no tag)
- Platform fits Cloudflare Workers Free (owner: no platform spending until at least two paying customers): files kept in the
  D1 database when there is no R2 bucket (lib/d1-files.js, schema 0008); password rounds configurable (staging 20,000) with a
  secret pepper, older hashes upgraded at sign-in; staging uploads capped at 3 MB; one report build per scheduled run (50
  database queries per invocation on Free; a build uses about 19). Measured locally: every request 1.6-10 ms of processing.
- Deploy staging workflow: "check account only" (read-only: databases, storage, Workers, triggers) and "deploy staging",
  which finds the staging database by name or creates it free, and creates the password pepper once. The owner no longer
  sends a database ID. STAGING-GUIDE.md rewritten for Free: four owner steps.
- Sales history from genuine Shopify, Odoo and Xero exports (personal data removed or fictional): text-date order read from
  the dates themselves and offered (month-first US dates refused with an explanation); Odoo related order lines filled down
  (offered); Xero invoice lists keep issued invoices and count credit notes as returns (offered). Matching layer only; SCIE's
  calculations and ordering rules unchanged. Tests: real exports 41 -> 54; new platform test intake-offers (10).
- Reports for shops without purchase orders stay Amber and need review (owner decision; reconsider after real-world use).

## v0.7 Supplier lead times and the staging trial (13 Dec 2026, owner approval; NOT a release, no tag)
- Reseller analysis: a clearly named supplier column in the product list links products bought in to the supplier list's
  stated lead times (source shown per product; unknown suppliers and blank lead times reported, never guessed); measured
  lead times still take precedence; SCIE's engine input unchanged (separate sheet). Fixed: a blank stated lead time was read
  as 0 days (also in the purchase-order path).
- Staging: ENVIRONMENT = "staging" (red banner, "[TEST]" emails, sign-up confirms fictional data only); one-time set-up page
  for the consultant account; GitHub workflows run only by the owner: Deploy staging, Roll back staging, Check staging.
  STAGING-GUIDE.md; SALES-HISTORY-EXPORTS-NEEDED.md.

## v0.7 Launch readiness (13 Dec 2026, owner brief; NOT a release, no tag)
- Release rules 2026-12-13b: R-FACTS (fail safe: never released if SCIE's figures cannot be read), A-STALE (stock count over
  60 days old or over 60 days from the latest sales month); every decision stores its evidence and rules version, shown to
  the consultant. QC-EVIDENCE.md: the evidence required before automatic release is switched on.
- Customer journey: "What next" after a report (fixed: a name clash showed the old pre-report box instead); the progress box
  now describes automated packages correctly (quality checks, not "your consultant approves everything").
- Website: homepage leads with the concrete offer and the free Health Check; contact page gives customers and new
  enquiries a route besides LinkedIn. LAUNCH-CHECKLIST.md: the owner's steps in order, with costs.

## v0.7 First live customers: hosting, integrations, real data, quality evidence (13 Dec 2026, owner brief; NOT a release, no tag)
- Hosting: one deploy command (checks, database changes, deploy; refuses placeholders and unconfirmed production); the portal
  records its own address when APP_URL is not set (staging needs no manual address); the deployed version shown on System.
- Email: retries with the provider's idempotency key (5 min, 20 min, 1 h, 4 h), an invalid address not retried, undelivered
  emails counted on System; customers' messages acknowledged with a reference; customers told when a report is being checked
  or delayed.
- Payments: a set-up script creates the Stripe products, quarterly prices, webhook and self-service settings from the
  owner's prices file (never committed); receipts and invoices for every payment; refunds in part; each subscription
  renewal a payment record; cancellations told to the customer; "Check connections" verifies email and every price and never
  shows a service as connected until it passes.
- Real business data: Business Central item ledger entries and Sage 50 product transactions reduced to sales only; Business
  Central purchase lines read as purchase orders; Unleashed stock on hand; Odoo "[code] name" split (two genuine Odoo exports
  tested); the data guide and help say which report to export from each system and how far each is tested.
- Quality evidence: planted-problem scenarios through the real pipeline (QC-EVIDENCE.md).
- Commercial: How it works corrected for the hosted, automated service (analysis no longer described as on our own computer);
  packages say prices are shown before buying; "What next" after a report (Findings Review, Quarterly Review, new assessment).

## v0.7 Automated business, next stage (13 Dec 2026, owner brief; NOT a release, no tag)
- Example businesses: six (a GREEN garden centre with clean data and a RED new gift shop with 3 months of sales added); each
  records its expected quality outcome. test-examples.js 42 -> 53.
- Customer platform: example reports built by the real automated pipeline (built once, reused), with the quality decision shown;
  SCIE itself for the consultant only; duplicate payments prevented; confirmation emails on sending; all reports in one list;
  customers manage their own team; error log, scheduled-run records and retry for failed builds; the consultant's decisions
  recorded to validate the release rules before automatic release is switched on.

## v0.7 Scalable service: automatic release, payments, missing stock cost (13 Dec 2026, owner brief; NOT a release, no tag)
- **Missing stock cost** (`CGIntel.fillStockCost`, applied by the portal to the workbook it builds): where a stock line has no
  cost, the cost recorded for that code in the product or material list is used; never zero, never estimated; the report's
  scope says how many lines. Shops whose stock export has no cost (Shopify, Xero, a stock count) now get stock values. The
  engine is unchanged (test-examples EXC1-EXC3).
- **Customer platform**: Green/Amber/Red release rules; automatic release of GREEN reports (setting); the customer told
  automatically what to add when SCIE needs more data; background jobs with claiming, a concurrency limit and retries; Stripe
  payments, subscriptions, customer portal and signed webhooks; package entitlements; standard and premium offerings; consultant
  review as a paid add-on; billing pages; business reporting. See platform/PLATFORM.md.
- Website Packages page: the standard automated service and premium consultant services (no prices).

## v0.7 Reseller replenishment, real export files (13 Dec 2026, owner brief; NOT a release, no tag)
- **Reseller replenishment** (`js/resale/resale-ordering.js`, new; separate from the engine): for products bought for resale,
  the latest date to order so stock (counting open purchase orders on their expected dates) stays above safety stock, with a
  suggested quantity (one month of sales plus safety stock, less stock and open orders); lead times measured from the
  business's own orders; supplier delivery (on time, over 3 days late, short); overdue orders; open orders for products already
  in excess; on-order reconciliation. Built on the shadow revision-2 rule; the engine never reads these lines, and its results
  are proven identical (test-resale-ordering RS10).
- **Matching from real exports**: Shopify older and "All states" layouts no longer mistaken for the location layout; money never
  matched to a quantity (QuickBooks "Sales Price / Rate"); byte-order marks removed; Shopify "not stocked" read as blank; one
  export offered as both product list and stock (Likely); Shopify products without SKUs can use handle and options; the
  converted Shopify "Available" offered for stock on hand only as Unsure; "count date" recognised as the stock date.
- Readiness for resellers: supplier delivery and lead times measured from their purchase orders (previously "not supported").
- Example pet shop and builders merchant: planted open, overdue and excess-adding purchase orders, and an on-order mismatch.
- Tests: test-resale-ordering.js (20); public-data/run-exports.js (36, real files, not in the repository); test-examples.js and
  test-data-intel.js updated for the reseller rule (counts unchanged).

## Customer platform, third batch (13 Dec 2026; platform/, NOT deployed)
- **Automatic PDF reports**: SCIE's own Diagnostic report, built by a headless browser (Cloudflare Browser Rendering) from the
  case's matched files, with the consultant's commentary on its own page, the reseller section, and a scope line true for the
  hosted service. Draft only: review, rebuild after commentary, approve (frozen), release.
- **Automation**: a complete matching goes straight to analysis on sending; drafts are built hourly; the consultant is told
  when a draft is ready or a build fails; customers get one reminder per unfinished step. Uncertain matching, more information
  needed, failed builds, reviews and releases go to the consultant's "Needs you" queue.
- **Customer guidance**: a "How it works" page; what to send by package; what happens next; how to read the report; the data
  guide and template served by the portal (the earlier link was broken).
- **Hosted-testing kit**: preflight check, staging environment, hosted smoke test, first-admin script, DEPLOY-RUNBOOK.md.

## v0.7 Customer data intelligence, example businesses, export layouts, report workflow (12 Dec 2026, owner brief; NOT a release, no tag)
- **Data intelligence** (js/import/data-intel.js, new; reads data only, no calculation): profiling of every file (rows, columns,
  kinds, blanks, repeated rows, numbers stored as text, currencies, mixed or ambiguous date formats, codes with spaces or
  different capitals); what each sheet probably is (including goods received and stock movements, which SCIE does not read);
  Certain / Likely / Unsure for every matched column with the reason and a preview, Certain accepted automatically and
  everything else waiting for a person; relationships between files (codes that match only once tidied, codes with no match,
  duplicate codes, with their impact); validation after matching; readiness by analysis (Ready / Ready with limitations / More
  information required / Not supported); remembered matchings with changed-heading detection. Generic words alone ("number",
  "date", "price") are no longer evidence for a match.
- **Matching headings** (customer-matching.js field list): headings documented by Shopify, QuickBooks Online, Odoo, Business
  Central, Xero, Sage 50 and Unleashed. Shopify "Available" and Odoo "Free to Use" are never taken as stock on hand without a
  person; Shopify's one-column-per-location export can be converted to one row per location and added up.
- **Example businesses** (examples/generate.js, new): four seeded, fictional businesses (pet shop, builders merchant, 2,500-item
  manufacturer, messy pet shop) in their own export layouts, every expected finding checked against the real engine.
- **SCIE welcome** heading: "Smarter Decisions. A More Resilient Supply Chain."
- Tests: test-data-intel.js (25), test-examples.js (39), test-export-layouts.js (16); test-a1-static 42 -> 43.
- No calculation, ordering rule, baseline, approved test or protected file changed.

## Customer platform, second batch (12 Dec 2026; platform/, NOT deployed)
Replace a file; file check status (checked, worth a look, could not be read, with instructions); the new matching screen with
confidence, reasons, previews, accept / change / not in my data / "I haven't sent the remaining sheets"; relationships, checks
and readiness after matching; remembered matchings per customer (never from or to an example); consultant matching review;
example businesses selectable in the dashboard and analysable in SCIE; report versions (draft, commentary, approval that
freezes the file by its SHA-256, release after the hash is checked again, supersession, withdrawal); CSV files read without
guessing US date order. Platform tests: static 9, links 18, API 134, browser 49.

## Website, second batch (12 Dec 2026; repository root)
Navigation: Home, What SCIE does, How it works, Packages, Resources, Contact, Customer login. New pages: What SCIE does, Data
requirements (by analysis, from the same table as readiness), Example businesses (with file downloads), Guides, Questions,
Customer login (portal opens at launch). Packages: included-in-every-package, Custom Support as one-off Findings Review, Problem
Investigation, Bespoke Analysis and Improvement Support. Data protection rewritten for the hosted portal (Cloudflare, EU).
Nothing is live until the owner approves publishing.

## v0.7 Stage 3 matching: made or bought in, export layouts (12 Dec 2026, owner approval; NOT a release, no tag)
- **Made or bought in.** New optional Products column. Products marked "Bought" (also B, Bought in, Purchased, Resale) need no
  bill of materials and no longer count towards the bill-of-materials gap that qualifies or withholds material figures; a note
  says how many. Blank or other values: exactly as before. Presentation only: quantities identical. Template, examples and
  data guide updated. Evidence: AdventureWorks' own MakeFlag identifies its 69 bought-in products; nothing is withheld.
- **Export layouts.** Column headings documented by Shopify, Xero, Sage 50 and Unleashed are suggested for the right SCIE
  columns (suggestions only). Shopify "Available" is not suggested as quantity on hand.
- Test: tests/test-stage3-matching.js (10, fast and full).

## Customer platform (12 Dec 2026; platform/, not the app; NOT deployed)
Cloudflare Worker portal and API with D1 and R2 (EU): registration, sign-in with optional two-step for customers and compulsory
two-step for the consultant, dashboard, multi-file Excel/CSV upload, OneDrive/SharePoint/Google Drive sharing links, in-browser
checking, profiling and column matching with SCIE's own matching code, separate assessments, reports, messages, consultant
admin area (customers, assessments, status, reports, notes, requests, outbox, retention, audit), "Analyse in SCIE" from the admin
area, automatic 30-day data deletion with deletion records. 159 platform checks. See platform/PLATFORM.md.

## v0.7 Customer cases, Stage 2 (12 Dec 2026, owner approval; NOT a release, no tag)
Each customer engagement is a separate case, kept only in the browser on the consultant's own computer (IndexedDB). No
calculation, ordering rule, baseline or protected file changed; with no case open the app behaves exactly as before.
- **Cases.** Case board (new case, list, restore) and a case page: stage, files, Analyse, email tick, report sent / not
  proceeding, log. Case numbers `CG-YYYYMMDD-XXXX`. Opening `?case=<id>` keeps that case's saved settings apart from every other
  case and from the no-case workspace.
- **Files.** Excel and CSV only. Password-protected Excel files are refused with the instruction to open them in Excel and save
  an unprotected copy (no decryption in SCIE).
- **Retention reminders.** Data files due for deletion 30 days after the report is sent or the customer does not proceed;
  inactive cases reminded at 45 days, due at 60; the case record at 365 days; unticked email copies; incomplete deletions.
- **Deletion records.** Deleting data files records what was deleted and lists every backup held. The deletion is complete only
  when each backup is marked destroyed, or "cannot destroy" with a reason. A case cannot be deleted for good while a backup is
  unaccounted for. Deleted cases go to a 14-day bin first.
- **Encrypted backups.** AES-256-GCM with a key from PBKDF2-SHA-256 (600,000 iterations), using the browser's own Web Crypto (no
  crypto written here); passphrase of 12+ characters; each backup verified by decrypting it, and recorded with fingerprint and
  location. Restore refuses a case already present or deleted for good, and drops any file already deleted or past its
  deletion date, so a restore cannot bring back deleted data.
- Test: tests/browser-cases-chrome.js (13 checks, full tier).

## Website: packages, process, data protection, resources (12 Dec 2026; repository root, not the app)
New pages packages, how-it-works, data-protection, resources and terms (summary), added to the navigation and footer of every
page. Prices read "Fixed price, confirmed in writing" until the owner approves published figures. Resources holds two sample
Diagnostics built from fictional, labelled demonstration data, the data template and the data requirements guide (both
generated from the app's own field list).

## v0.7 Financial safeguards (12 Dec 2026, owner approval; NOT a release, no tag)
Money figures that missing data would make misleading are qualified or withheld (KNOWN-LIMITATIONS 32a-c). Findings, the
Health Check and Diagnostic headline tiles and their wording only; no calculation, ordering rule or baseline changed. With
complete data (full Northstar) the findings are exactly as before.
- **Missing unit costs.** One blank cost no longer removes the excess finding. If items with excess have no cost, the figure
  reads "At least £X" and names them; with no costs at all, "N items hold more than 90 days of need" with no £ figure.
- **Bill of materials.** Share of sales value from products sold without a bill of materials (units if prices are missing):
  - above 0% and under 5%: a data finding names the products, material findings are capped at Medium confidence and say
    requirements may be understated (results below 5% are not treated as accurate);
  - 5% or more: material order quantities, order values and material excess are withheld; materials flagged to order stay
    listed;
  - no bill of materials at all: material ordering findings are withheld, with a data finding.
  Materials in stock but in no bill of materials: "usage not recorded" when bought, received or ordered in the 12 months to
  the snapshot (or when products lack a bill of materials), ordering not assessed; otherwise "no recorded use", shown
  separately as possibly obsolete. Neither counts towards excess.
- **Short sales history.** Under 12 months: a Monitor warning and demand-based confidence at most Medium; under 6 months: an
  Act this week warning and confidence Low.
- **Headline figures.** The excess and "materials needing action now" tiles use the safeguarded figures, and a "Read these
  figures with care" note under the tiles says what is qualified or withheld.
- Threshold of 5% chosen after comparing 5, 10, 15 and 20% on Northstar and AdventureWorks (135 runs); evidence in the owner's
  design document of 12 Dec 2026.

## v0.7 Customer Resources, Stage 1 (12 Dec 2026, owner approval; NOT a release, no tag)
- **Data template with instructions.** New button "Download the data template (with instructions)" on the welcome screen.
  The workbook has a "Read me first" sheet (how to fill it in, which sheets each business needs, every column with whether it
  is required and how to write it, and what each analysis needs), an "Examples" sheet with two fictional rows per sheet, and
  the eight data sheets with SCIE's exact headings and no rows. Examples never sit on the data sheets, so they cannot be
  analysed by mistake. A completed template goes straight into the analysis. The old headings-only template is kept as a
  second button ("Headings only").
- **Data requirements guide.** "What data do I need?" now shows, for each of nine analyses, the minimum, recommended and
  optional information and what SCIE does when it is missing. The statements come from running the engine on the fictional
  Northstar data with each kind of data removed, and a test checks them against the engine.
- **One source of truth.** The template and the guide are built from the matching screen's field list, so they cannot
  disagree with it. New file `js/resources/customer-resources.js`, loaded by the shell after the matching screen.
- No calculation, ordering rule, finding, baseline or tag changed.

## v0.7 final report review (12 Dec 2026, fifth batch; NOT a release, no tag)
- **Duplicate removed.** Findings 3 ("1 serious data issue to correct") and 4 ("Verify on-order quantities") described the
  same on-order difference. When the on-order finding is raised, that difference is no longer repeated as a serious data
  issue. The on-order finding gives both figures in plain words and says it is the issue counted in the headline figures.
  Other serious data issues keep their own finding. The Data quality list and the headline count are unchanged. Northstar
  now has 8 findings, not 9.
- **Wording.**
  - Urgent ordering findings whose on-order figures disagree read "42 materials need ordering now (15 suppliers): urgent,
    but check what is already on order before buying". Monitor-tier findings don't say "urgent".
  - The impact line reads "Indicative new orders, to verify first".
  - Plain wording: "minimum (safety) stock you recorded", "Act-by dates from SCIE's material planning".
  - "The action list" replaces "This week's action list", since the snapshot can be weeks old.
  - "Upper bound" is used everywhere.
- **PDF.** Long findings flow across pages instead of leaving a near-empty page; 19 pages.
- **Tests.**
  - test-customer-safety 26 → 28.
  - test-onboarding-prep, browser-report-partial and browser-recheck now expect 8 findings.
  - test-approved-rules now checks the plain on-order wording.

## v0.7 report review fixes (12 Dec 2026, fourth batch; NOT a release, no tag)
- **Per-material action.**
  - Where the on-order figures disagree, each material's action reads "Verify before ordering" (the calculated action is
    kept underneath).
  - The quantity and value columns are headed "Indicative".
  - The finding text says "Then order only what is still needed. SCIE's indicative quantities cover N orders".
  - The wording is consistent across the summary, findings and tables.
- **Executive summary reconciles.**
  - The counts are counts of findings, and the summary says so.
  - Every finding has exactly one status.
  - A new "All findings by status" table lists every finding by its number, with a total.
  - The lead says how many materials sit inside the findings to verify ("orders for 62 materials, 42 of them already due at
    the snapshot") and that those are urgent too.
  - Root cause of the confusion: findings to verify keep their urgency (42 materials Act now), but were counted only under
    "Verify first". The status column now shows the urgency underneath.
- **Dates in one style.** "31 Oct 2026" on the cover, the Health Check, the summary and the findings. Act-by dates read
  "24 Oct 2026 (overdue by 7 days at snapshot)" in tables and "… 7 days before the snapshot, so already overdue then" in
  sentences, rounded to the nearest day so the date and the day count agree. No ISO dates remain in the customer report.
- **Plain English.**
  - The summary gives each top finding a plain "What it means" and "What to do first".
  - A "Key terms" list explains act-by date, stock snapshot, on order, minimum (safety) stock, lead time, data confidence
    and sales at risk.
  - The finding detail label "Consider" is now "What to do".
  - All technical detail is kept.
- **Tests.** test-customer-safety 21 → 26; browser-report-partial updated (count unchanged).
- **Ideas investigated** (MARKET-AND-IDEAS.md): a historical backtest prototype (works mechanically; not yet safe to sell),
  the year-end provision pack (recommended next) and the pre-purchase check (needs one new figure, so needs approval).

## v0.7 customer-safety review and report (12 Dec 2026, third batch; NOT a release, no tag)
- **Verify before ordering.** When a material's on-order quantity in the stock records disagrees with the open purchase
  orders:
  - its ordering finding is marked "Verify before ordering", with both figures and the reason (which supply source SCIE
    counted);
  - the title adds "verify on-order quantities first";
  - the orders are worded as conditional ("Then place the orders that are still needed: up to N");
  - the material table shows "On order: records / POs".

  Order quantities, values, tiers and ranking are unchanged (presentation only).
- **Executive summary** at the start of the Diagnostic:
  - a plain-language lead;
  - the five most important findings, each with a status (Act now, Act this week, Verify first, Monitor), why it matters,
    the money involved and the first step;
  - recommended next steps;
  - what SCIE knows, estimates, lacks and needs checking;
  - what evidence quality means and the three money measures.

  The full findings follow unchanged.
- **Wording.** Data confidence is now defined everywhere a customer sees it as "the quality of the evidence … not a rating
  of a supplier, product or team" (cards, findings legend, executive summary, confidence table column). The label itself
  stays "Data confidence" because an approved test protects it; renaming it is a decision for the owner. The on-order action
  is in plain English.
- **Dates.**
  - Act-by dates read "N days before the snapshot" (never "ago"), and the finding says it is measured at the snapshot.
  - The report warns when the stock figures are more than 14 days older than the issue date.
- **PDF.** "Page N of M" and the consultancy name are in the footer, and the material tables are more compact. The customer
  report was checked page by page in headless Chrome.
- **Tests.** New test-customer-safety (21). browser-report-partial 42 → 44. check-protection 516 → 517.
- **Records.** MARKET-AND-IDEAS.md (verified competitor evidence kept separate from assumptions, and ideas);
  FIRST-CUSTOMER-READINESS.md updated.

## v0.7 discontinued items in reviews, inactive materials, email-first service (12 Dec 2026; NOT a release, no tag)
- **Quarterly reviews.**
  - Records leave discontinued items out of the high/critical and critical counts and count them separately
    (`kpis.discontinued`, `discontinuedAtRisk`). They keep the counts with them (`…All`) and say how they count
    (`countBasis`).
  - Comparisons are like for like: an item discontinued in either analysis is left out of both sides and listed under
    "Discontinued items". An earlier-format record is compared on the same items. Sales exposure and purchasing get no
    better/worse verdict when a status change is involved.
- **Inactive materials.** Only Materials Active_YN "N" or "No" counts.
  - A material still used by a product not marked discontinued gets a new finding at its ordering urgency
    ("N inactive materials are still needed by products you sell"), naming the products. It is never dropped.
  - A material used by no active product leaves the ordering findings, the materials-to-order count and suggested
    purchasing, and is listed.
- **Tests first.** test-discontinued-reviews (28) was written before the change: on the previous code it had 5 failures and
  then crashed. check-protection 515 → 516. test-approved-rules signature no longer includes the review counts.
- **Email-first service.** Data request pack, ONBOARDING and QUARTERLY-STOCK-REVIEW now say:
  - Health Check: a short written summary by email;
  - Paid Diagnostic: a full written report as a PDF;
  - Findings Review: an optional call or meeting, priced separately;
  - no meeting is required.
- **Data request pack accuracy.** For retailers and wholesalers the pack:
  - no longer claims lead times decide reorder timing;
  - states what the Stock Diagnostic covers (no reorder dates or quantities for finished products yet);
  - drops pack size and minimum order quantity for products.

  It also says how discontinued materials are treated.
- **Report readiness.**
  - The Diagnostic cover and the Health Check name the customer (typed by the consultant, kept per workbook in the browser)
    and show the issue date.
  - In print, long findings no longer leave blank pages, tables wrap instead of being cut off, and screen hints are hidden.
  - browser-report-partial 39 → 42.

## v0.7 owner-approved rule changes (12 Dec 2026; NOT a release, no tag)
- **Discontinued products.** Products marked Active = N or No are left out of the critical-risk finding and listed in a new
  Monitor finding ("N discontinued products at critical risk left out of the risk findings"). A blank or unclear status
  counts as still sold. Risk classes, scores, ordering advice and headline counts are unchanged.
- **On-order check.** It is raised only for a measurable difference:
  - without purchase orders or on-order quantities: "On-order quantities not checked… not evidence that they agree";
  - when the quantities agree: "agree";
  - a negative difference is worded the right way round;
  - the wording of a positive difference is unchanged.
- **Rejected and Void.** Exact "Rejected" and "Void" purchase-order statuses are cancelled, never outstanding supply.
- **No-demand wording.** Customers read "No demand recorded in the supplied period", or "No demand in the last 12 months"
  when 12 months of data cover the window. The internal class is unchanged.
- **Chart fix.** The Inventory area's "Listed items by stock class" chart filtered on class names the engine never uses, so its
  Obsolete and No demand bars always showed 0. They now show the real counts.
- **Tests.** New test-approved-rules-20261212 (30; it fails on the previous engine). check-protection 514 → 515. The public
  dataset library now has 53 checks.
- **Correction.** A real open BOM dataset exists: the Mendeley automotive network (CC BY 4.0). It is blocked here and only
  partly suitable; see LIBRARY.md.

## v0.7 public dataset library (12 Dec 2026; NOT a release, no tag)
- **Library.** Four public datasets ran through matching and the engine, with 48 checks in a new runner (run-library.js). The
  record is tests/public-data/LIBRARY.md:
  - Olist e-commerce (real);
  - SupplyGraph (real, run earlier);
  - AdventureWorks manufacturer (synthetic);
  - Northwind wholesaler (synthetic).

  No data is in the repository.
- **Import checks (no calculation change):**
  - Matching warns when every location row repeats the same reorder point and safety stock, which would otherwise be added
    up. A new tick-box, off by default, uses such figures once. On AdventureWorks the repeats had raised high-risk items from
    45 to 215.
  - Matching names purchase- and production-order status words SCIE reads as still open, such as "Rejected" and "Void".
  - Matching warns about an Active column whose name means the opposite ("Discontinued"), and says the active flag is not
    yet used in the risk findings.
  - New test-import-checks (16; 8 fail on the previous code). check-protection 513 → 514.
- **Proposals, not changed (customer-facing rules):**
  - leave discontinued items out of the risk findings;
  - raise "Verify on-order quantities" only when there is a real difference;
  - read "Rejected" and "Void" as cancelled;
  - reword "No recorded demand" when the product sold earlier.

## v0.7 first-customer readiness batch (11 Dec 2026; NOT a release, no tag)
- **Customer simulation.** Three realistic exports went through matching and the engine:
  - a report-style wholesaler export (title rows, Total rows, stray spaces, lower-case codes, £ text, UK dates, sales lines,
    two warehouses);
  - a retailer with only sales and stock exports;
  - a manufacturer with German headings.

  Fixes:
  - heading-row detection;
  - Total and blank-code rows left out and reported;
  - codes trimmed;
  - an option to ignore capitals in codes;
  - the product list may be left out;
  - export-style sheet names suggested.

  Each messy export now gives identical results to a clean workbook of the same data (new test-customer-sim, 16).
- **Agreed actions** survive analysing the same workbook again (they were wiped). browser-recheck 34 → 36.
- **Mobile Reports.** No app fault was found:
  - the check script clicked a hidden menu entry;
  - the viewer's phone emulation blocks taps on the bottom edge.

  The demo's fictional earlier analysis now loads as a script, not a fetch, so it also works from a local file.
- **Data request pack:** lead times per supplier and per product, safety stock emphasised. ONBOARDING says exactly which lead
  times SCIE uses today.
- **Public data:** FreshRetailNet-50K (real retailer, CC BY 4.0) listed; blocked until huggingface.co is allowed.
- check-protection 512 → 513. Calculated safety stock stays in shadow.

## v0.7 agreed-actions and safety-stock shadow batch (11 Dec 2026; owner approvals: option B shadow only, agreed actions; NOT a release, no tag)
- **Agreed actions** (Reports): per finding, record what the business agreed, who and by when.
  - Saved with the analysis record (browser and file) and printed as the report's last section.
  - The next Quarterly Stock Review opens with "Progress on the actions agreed last time": each action alongside whether its
    finding is still raised, and how urgent it is now.
- **Fix:** after viewing a comparison, "Open the diagnostic report" silently produced a Quarterly Stock Review against that
  comparison. The plain report now opens plain; the review is opened from the comparison itself.
- **Option B safety stock, shadow only** (`js/shadow/ss-calc-shadow.js`, not loaded by the app): calculated only where none is
  recorded and the data supports it, labelled, confidence capped, irregular demand excluded. Results are in
  SHADOW-SAFETY-STOCK.md, including real data: on SupplyGraph 31 calculated, 10 excluded, critical 18 → 34.
- **Public data:** option B measured on SupplyGraph (19 checks). Recorded that no real, open dataset with bills of materials
  exists.
- **Tests:**
  - new test-ss-calc-shadow (18);
  - recheck 22 → 26;
  - browser-recheck 26 → 34;
  - test-a1-static 39 → 40 (one more file checked);
  - check-protection 511 → 512.
  - All PENDING.

## v0.7 Quarterly Stock Review batch (11 Dec 2026; owner instructions; NOT a release, no tag)
- **Quarterly Stock Review report.** With an earlier analysis loaded, the Diagnostic report becomes a Quarterly Stock Review.
  The cover summarises the changes, and section 1 is "Changes since the last review". QUARTERLY-STOCK-REVIEW.md describes
  the service: what the customer receives, the process and the pricing structure.
- **No ordering advice is now stated, not silent.** A new data finding, "No ordering advice for N materials: no safety stock
  recorded", appears when MRP cannot advise. Before this, those materials simply dropped out of the ordering findings.
- **PROPOSAL-CALCULATED-SAFETY-STOCK.md:** the calculation, its assumptions, the data needed, confidence levels and the
  measured effect on four datasets. It recommends option B (calculate only where none is recorded, labelled, confidence-limited).
  Nothing is switched on.
- **Public-data programme:**
  - three more real datasets listed (blocked until their hosts are allowed);
  - a messy-export scenario (a product code twice) proves the duplicate is warned about and reported;
  - a measurement with SCIE-calculated safety stock;
  - 18 checks pass.
- **Tests:**
  - onboarding-prep 33 → 36;
  - browser-recheck updated for the Quarterly Stock Review (26).
  - All PENDING.

## v0.7 re-check and public-data batch (11 Dec 2026; owner approvals: quarterly re-check, P1 revision 2 shadow, public-data testing; NOT a release, no tag)
- **Quarterly re-check** (Reports): every analysis keeps a short record (headline figures, findings, risk class per item) in
  the browser, and it can be saved and loaded as a file. Comparing with an earlier record shows:
  - headline figures: earlier, now, change, better or worse;
  - what improved and what the new risks are;
  - findings resolved, new and still open.

  Unknown values are never compared as zero, and changes are never called savings. The Diagnostic report gains section 6,
  "Changes since the last analysis". The demonstration includes a fictional earlier analysis to show the feature.
- **P1 revision 2 (shadow only):** one review period of demand, optional product lead times, and assumed lead times capping
  confidence. Results are in SHADOW-FG-BUYBY.md.
- **Public-data testing programme** (tests/public-data): SupplyGraph, a real FMCG manufacturer's data fetched at a pinned
  version and never committed, passes 15 checks. The two retail sources are blocked by the network allow-list. Fixes it
  led to:
  - findings no longer print "undefined" for unnamed products;
  - monthly sales at risk is "not available" rather than £0 without selling prices (owner rule);
  - the Suppliers sheet may be left out.
- **Tests:**
  - new test-recheck (22) and browser-recheck (26);
  - onboarding-prep 28 → 33;
  - fg-buyby-shadow 19 → 25;
  - check-protection 509 → 511.
  - All PENDING.

## v0.7 owner-decisions batch (11 Dec 2026; owner approvals P1 shadow, P2, P3; NOT a release, no tag)
- **P2: unknown values never shown as zero.**
  - When no material needing a new order has a unit cost, the suggested purchasing value is unknown, not £0.
  - When only some have a cost, findings say "£X for N of M materials".
  - Money cards with no value read "Value not available".
  - Values with every cost recorded are unchanged (Northstar £1,988,107).
- **P3: the Diagnostic report is the customer report.** The older management summary is marked "for internal use" and still
  prints, unchanged.
- **P1 shadow run:** buy-by dates for bought-in finished products, in `js/shadow/` (not loaded by the app). Results and
  recommendations are in SHADOW-FG-BUYBY.md. Not customer-facing.
- **Retail wording:** businesses without materials see "products" instead of "finished goods", and no material counts on
  the Overview.
- **DATA-REQUEST-PACK.md:** customer-facing data requests for manufacturers, retailers, and wholesalers and distributors.
- **Tests:**
  - new test-fg-buyby-shadow (19);
  - onboarding-prep 25 → 28 (P2);
  - browser-retail-journey 41 → 45;
  - browser-report-partial 32 → 39;
  - check-protection 508 → 509.
  - All PENDING.

## v0.7 report and incomplete-data batch (11 Dec 2026; continued development directive; NOT a release, no tag)
- **Diagnostic report** (Reports › Management report › Open the diagnostic report): the paid analysis as one printable
  document, with a cover, headline figures, every priority finding in full, how far to rely on the results, questions for the
  business, and scope and method. It is composed from the existing screens, so nothing is recalculated. The older summary
  counts are left out so the document carries one set of figures.
- **Incomplete data:** schedule attainment without production orders, supplier performance and the Overview supplier table
  without purchase orders now say so. Charts with no values explain what is missing (unit costs, or the data the chart
  needs) instead of "the engine has no values".
- **New test:** browser-report-partial (32 checks, PENDING).

## v0.7 finished-products batch (11 Dec 2026; master development directive; NOT a release, no tag)
- **Businesses without materials (retail, wholesale, pet shops):** What to buy, On-order reconciliation and the policy
  comparison explain what the workbook does not contain instead of showing empty charts and tables; the Overview leaves out
  material panels and, in its confidence list, areas that do not apply (the full list is unchanged under Data confidence).
- **Matching:** "Sale date", "order date", "invoice date" and similar columns are suggested for the month; with "finished
  products only" ticked, a missing item-type column is filled as finished products (no warning; identical results).
- **New test:** browser-retail-journey (41 checks, desktop and Pixel 5 emulation): a retailer-style export prepared through
  the matching options gives the same findings as the same data prepared by hand. test-onboarding-prep 23 → 25. Both PENDING.

## v0.7 onboarding-ready batch (11 Dec 2026; master development directive; NOT a release, no tag)
- **Column matching prepares real exports:** sales lines added up into monthly units; several sheets of one layout combined;
  multi-location stock added up per item; UK and ISO text dates; "finished products only" businesses. Calculations unchanged:
  each option produces the workbook SCIE already analyses (tests prove identical results to the hand-prepared workbook).
- **GBP:** the check reminds that all money is treated as pounds sterling unless the user confirms it (not a block).
- **Missing sheets:** reported as one "data not supplied" Monitor finding, not as serious data issues; the Overview
  data-issues card no longer counts them; the Production area is hidden when the only orders are illustrative.
- **Free Health Check:** the Overview prints as a two-page Health Check (headline figures, top findings, highest-risk
  products, confidence).
- **ONBOARDING.md:** the eight-step consultant-led onboarding process.
- **New test:** test-onboarding-prep (23 checks), PENDING until the next approved tag.

## v0.7 Stage 3B Phase 3 completion – Tag-7 preparation (27 Nov 2026; owner decisions; NOT a release, no tag)
- **Gap warning corrected:** it no longer claims methods are excluded when none is. It now names exactly the methods
  the gap excludes, or says none is left out.
- **test7:** the old 6-month-gate check is replaced by a three-boundary test (2, 3 and 4 months, including the method
  selected); 118 → 120.
- **Phase 3 suite:** 157 → 168 (warning checks).
- **Owner decisions recorded:**
  - strict moving-average windows confirmed;
  - persistence formats approved as an exception;
  - retrospective acceptance of the pending registry block, and per-phase acceptance from Tag-8.
- The Tag-7 switching commit is prepared (see V07-TEST-RECORD).

## v0.7 Stage 3B Phase 3 follow-up – minimum history per method, reliable saved decisions (27 Nov 2026; owner decisions; NOT a release, no tag)
- **Forecasting history:** the single 6-month gate is gone. Each method keeps its own minimum (average and 3-month
  averages: 3 months; 6-month average and trend: 6; seasonal: 24), and every forecast states its reliability:
  calculable, limited, tested, or comparable. A method that cannot be tested no longer stops the others being tested.
  Unchanged for gap-free 9+ months (except 24–26 seasonal months).
- **Saved decisions:** renaming a product, material or supplier keeps them. Time zones, re-saving and blank columns no
  longer break them. Decisions from an earlier version of a workbook are offered where the records match exactly.
  "Download my decisions" and "Load a decisions file" restore them after browser data is cleared. Decisions saved
  on 25 Nov are still recognised.
- **x1-wp5:** two assertions superseded one-for-one, with the owner's approval.
- **Tests:**
  - `phase3-demand-calendar` 89 → 157; `browser-phase3-chrome` 34 → 40.
  - The x1-wp5 checksum was re-hashed; this needs the next baseline tag.
  - test7 line 124 (the old 6-month gate) fails, with a replacement proposed for approval.
- **Repository:** the remote URL is updated to the canonical `MB20252025/Chain-Genius-Consulting`.

## v0.7 Stage 3B Phase 3 – duplicate months, missing months, global forecast boundary (25 Nov 2026; owner Phase 3 authorisation; NOT a release, no tag)
- **Duplicates (rules A–C):** every row is kept and never summed. Until the customer decides, the first row in the
  file is used (stated as a temporary default). The new **Data Management › Duplicates & gaps** screen offers three
  choices per month: use the first row, use another row, or exclude the month. Decisions are saved in this browser per
  dataset and return for review when the records change.
- **Missing months (D):** the calendar keeps every month from first to last, including months no product records.
  Missing is unknown, never zero; charts show gaps.
- **Forecasts (E, F):** every forecast starts the month after the last month in the workbook. Gaps no longer cut a
  product's history down to its last unbroken run or refuse a forecast. Moving averages need their exact months;
  trend and seasonal use calendar positions. Missing months at the end lower reliability, with a warning. Results
  for workbooks without gaps or duplicates are unchanged (proven).
- **Month reading:** a Month_Start date read as local midnight (up to 12 hours from UTC) stays in its own month.
- **Tests:**
  - new: `phase3-demand-calendar` (89 checks) and `browser-phase3-chrome` (34 checks).
  - raised counts: `test-view-contract` 745 → 762; `check-globals` 126 → 132; `test-a1-sync-path` 85 → 91;
    `check-protection` 461 → 467.
  - all of the above are PENDING.
  - `x1-wp5` has 2 assertions in conflict with rules D/F; the test is left unchanged and reported.

## v0.7 Stage 3B Phase 2 completion – chart months, S12–S15, phone labels (24 Nov 2026; owner authorisation; NOT a release, no tag)
- **Demand chart and missing months:** "recorded forecast drawn early" was not reproduced. Four display defects found and
  corrected (no forecast calculation changed): the original chart hid the recorded forecast whenever a month was missing;
  both charts drew the forecast a month late after a missing last month; the new chart repeated a duplicate month's first
  recorded value; the new chart's month labels were a month early in browsers west of UTC. New protected fixture
  `tests/fixtures/forecast-gaps/`.
- **S12–S15 proven** (3-month range, bias £ at cost, the consistency warning, the reorder-policy explanations) and now
  shown on the new screens. S1–S11 proofs re-run: 0 failures.
- **Phone charts:** long labels wrap instead of being cut off; no chart label is ever skipped; long ranking charts show a
  named top or bottom 10–15.
- **Performance:** three regressions found at 5,000 items and fixed; analyse() unchanged against the Phase 2 code on the
  same machine; every screen switch under 300 ms.
- **Tests:** `test-view-contract` 402 → 745; `test-a1-sync-path` 83 → 85; `check-protection` 459 → 461. PENDING.

## v0.7 Stage 3B Phase 2 – S11, Demand & Planning, Procurement (23 Nov 2026; owner Phase 2 authorisation; NOT a release, no tag)
- **S11** (Excess & dead stock values) moved verbatim into `CGShared.excessModel` and proven (G1 3/3; G2 453,313 values;
  G3 952 renders; six synthetic edge workbooks). The Excess screen now shows the value cards.
- **New screens:** Demand forecast, Forecast accuracy, Safety stock & reorder points, What to buy, Supplier performance,
  On-order reconciliation. Every headline figure is checked against the original tab's rendered output.
- **Recorded, not shown:** four further inline calculation sites (S12–S15); the screens say where the figure is.
- **Tests:** `test-view-contract` 202 → 402; `test-a1-sync-path` 82 → 83. PENDING.
- **Performance (5,000 items):** `analyse()` about 0.6 s; every screen switch under 170 ms.

## v0.7 Stage 3B Phase 1 – navigation, design and first screens (23 Nov 2026; owner Stage 3B navigation approval; NOT a release, no tag)
- **Spec v1 frozen** (`stage3-design/stage3b/SCIE-NAVIGATION-AND-SCREEN-SPEC-v1.md`); N-1 to N-6 recorded.
- **Shared calculations (N-4).** The ten inline calculation sites of the original tabs moved verbatim into `CGShared`
  (`js/app.js`), so the original tabs and the new screens use one implementation. Proved by three separate checks:
  verbatim move, 3,038 values identical over 22 workbook runs, 748 tab renders byte-identical. `calculations.js` and
  `forecasting.js` unchanged.
- **Navigation map v1** in `js/views/areas.js`: six areas, three utility areas, Advanced view with all 17 tabs,
  original-tab links, area-scoped filters, conditional Production.
- **New screens** (`css/scie.css`, `js/ui/`, Chart.js 4.6.1 vendored under MIT): navy and forest-green shell, KPI
  cards, item panel (presentation only), "See original tab" links. Bespoke Overview, Inventory, Reports and Data
  screens; the other subsections use the generic view-model layout. Loaded by `js/app.js` (`index.html` unchanged).
- **Tests:** `test-view-contract` 128 → 202; `check-globals` 124 → 126; `test-a1-static` 32 → 36;
  `test-a1-sync-path` 78 → 82. All PENDING growth until the Tag-7 cycle.
- **Performance (5,000 items):** every screen switch under 100 ms; `analyse()` about 0.9 s, as at Tag-6.

## v0.7 Stage 3B Phase 0 – foundations (22 Nov 2026; owner Stage 3B authorisation; NOT a release, no tag)
- **View-model layer** (`js/views/contract.js`, `js/views/areas.js`).
  - One engine access point and a data contract with provenance, completeness, confidence and drill-down.
  - View-models for all 17 existing tabs.
  - The approved six-area navigation map (D-4), with Production shown only when there is production data.
  - "Unknown" is never shown as zero or NaN.
  - No arithmetic in the view layer apart from counting and sort order: totals use the existing X1 partial-total rule.
- **Tests:** `test-view-contract`, 128 checks on Northstar, faulty Northstar and Willow, in the fast and full tiers.
  - Every KPI, chart value and table cell is checked against its engine field by an independent resolver.
  - It also checks that the 17 existing tabs and the engine results are unchanged.
  - The new test and its checksum line are PENDING until the Tag-7 cycle.
- **Records:** `stage3-design/stage3b/` (owner decisions D-1 to D-8, architecture decisions, implementation and acceptance record, blueprint amendments).
No calculation, screen, CSS or workflow changed. The new files are not yet loaded by `index.html` (Phase 1).

## v0.7 Stage 3B readiness (22 Nov 2026; owner readiness authorisation; NOT a release, no tag)
- **Tests.** Four new full-tier tests restore 307 original current-behaviour checks hidden behind the BLOCKED historical
  tests H1–H3, and add 9 new approval-spec checks. Each is hash-pinned to its protected original and was shown to fail when
  the behaviour it covers is broken.
  - `test-h1-fglt-note-current`: 3 checks (finished-goods production-time caveat).
  - `test-h2-forecast-conf-current`: 5 (the MAD = 0 note).
  - `test-h2-level-shift-spec`: 9 (approved confidence levels).
  - `test-h3-supplier-eligibility-current`: 299 (supplier eligibility A–J).
  - Registry and checksum additions are PENDING until the next baseline tag.
- **Records.**
  - Final disposition of H1–H6.
  - Dated correction to KNOWN-LIMITATIONS 19.
  - Independent protection-check script.
  - Readiness record with an owner decision register.
  - Stage 3B blueprint (planning only).
  - Note: the message of commit `5be757a` also names this entry and the V07-TEST-RECORD entry; both were added in the
    commit that follows it.
No engine, calculation, interface, CSS, workflow or baseline change.

## v0.7 Tag-6 candidate r4 (22 Nov 2026; owner-authorised completion; NOT a release, Tag-6 not created)
- **Exports never contain "NaN".** Every ENG_ sheet writes an unknown value as an empty cell (it was only ENG_FG/ENG_RM);
  ENG_POReconciliation.GapValueGBP was the case seen (defect A).
- **Demand chart by calendar month.** Unknown months are gaps in the line, never zero and never NaN points; a recorded 0 is
  still drawn at 0; a note says how many months are unknown. Fixes a browser console error on Willow (defect B).
- **Records:** owner-completed human checks (all five passed, 22 Nov 2026); the A3 Tag-6 decision; registry assessment of
  all 50 pending items; outstanding roadmap.
No calculation changed; none of the owner-checked figures is affected.

## v0.7 Tag-6 candidate r3 (22 Nov 2026; owner-approved change plan; NOT a release, Tag-6 not created)
- **Totals no longer blank out.** The dead-stock totals and the reconciliation gap value show a partial total with its
  coverage ("£X partial: N of M items") when some values are unknown, instead of "£–" (E-1).
- **Unknown allocations are not dead stock.** An item with a blank, unreadable or negative Allocated_Qty and stock on hand
  is "Not Assessed" in the stock class, not "No recorded demand" or another dead-stock class (A2).
- **New warning:** "Stock fully allocated to orders but no recorded demand: check the allocations" (A1). Committed stock is
  still never dead stock.
- **A3 (owner-approved departure):** availability keeps using usable stock; the dead-stock basis stays max(physical,
  usable) − allocated. The planned "Usable on-hand exceeds physical on-hand" warning was **not** shipped: it conflicts with
  the accepted Stage 2 rule B6 (usable can legitimately exceed physical when a location is negative) and was stopped.
- **Dead-stock view:** summary cards, one principal Uncommitted column, and Stock detail (physical, allocated, usable).
  Negative on-hand is shown as a flag, not a negative £ value. The Excel export adds Usable and Uncommitted (B1).
- **ABC note** when items could not be valued: "classes are based on N of M items…" (B2).
- **Documentation:** KNOWN-LIMITATIONS 16–20 (population s.d., 90-day excess rule, route differences, historical tests,
  lead-time provenance, GBP only, display precision).
- **Tests:** new test-tag6-changes.js (23 checks, five zones); test-stage3-round2 R2-VIEW follows the new view.
No calculation of figures changed. Details: stage3-design/tag6/.

## v0.7 Stage 3 Round 2 (18 Nov 2026; uncommitted, awaiting owner review)
- **Allocated stock is never dead stock.** An item is listed as excess, obsolete, slow-moving or with no demand only while stock not committed to orders remains (the larger of physical and usable stock, minus allocated). A fully allocated item is no longer listed. (js/calculations.js)
- **Dead-stock view shows four quantities:** Physical, Allocated, Usable and Unallocated usable, with a note explaining each. Final layout awaits the owner's choice of mock-up. (js/app.js)
- **New data-quality checks:** negative planned or completed production quantities (High); completed above planned (Medium); negative lead times (High). The BOM quantity warning no longer mentions scrap. (js/calculations.js)
- Numeric-validation and cross-route options were investigated as separate experiments; none is adopted.
Details: STAGE3-CHANGE-REGISTER.md, Round 2.

## v0.7 Stage 3 engineering completion (18 Nov 2026; uncommitted, awaiting owner review)
- **Invalid numbers are now reported.** Text, NaN or Infinity in a numeric column (costs, quantities, lead times, demand) used to pass silently and corrupt results; a High data-quality warning now names each column and row. (js/calculations.js)
- **Dead-stock flags count usable stock too.** "No recorded demand", "Potentially obsolete" and the no-demand warning now flag stock held on either basis, physical or usable on-hand, so an item whose locations net to zero or below but which holds usable stock is no longer missed. Stock value is unchanged. (js/calculations.js)
- **Wording:** "Allocated exceeds on-hand" now reads "Allocated exceeds usable on-hand" (same check). (js/calculations.js)
- **Result gate contract RG3:** the output version now reflects that a group total may be a partial total. (js/import/result-gate.js)
- **Test tool:** the snapshot comparison no longer crashes when a section is empty. (tests/compare-snapshots.js)
Details: STAGE3-CHANGE-REGISTER.md.

## v0.6 (candidate, awaiting owner acceptance)
Added: supplier completeness and "Not assessed" handling for suppliers with no delivery history; Confidence tab with plain-language reasons; Settings with 28 documented thresholds (default, why, what changes); clear fallback messages when a file cannot be read; sticky first column on mobile tables; snapshot-aware PO classification and supply-source modes.

Fixed in the final v0.6 pass:
1. **Failed import left the app inconsistent.** A rejected, unreadable or wrong-structure file replaced the stored workbook and file name while the screen still showed the earlier analysis; Recalculate then failed and Export mixed a wrong workbook ("Sheet1") with the old results. The previous workbook and name are now kept unless the new file is read and analysed, and the message says the previous analysis is unchanged. (js/excel-import.js)
2. **Dates depended on the computer's timezone.** SheetJS returns date cells at local midnight but the engine reads them as UTC. In UK summer time, displayed dates were a day early; in New York, Kolkata and Auckland some calculated outputs also differed from v0.5. Dates are now normalised to the same calendar date at UTC midnight when rows are read. Results for UTC and London are unchanged. (js/excel-import.js, rows())
3. **Two Settings descriptions said "As above".** Now self-contained wording (text only). (js/app.js)

Unchanged: all calculations, scoring formulas, colours, themes, styling and contrast (colour work deferred by the owner).

Not in v0.6: currency handling, units of measure, data contracts, SME demonstration dataset, modularisation (Stages C and D).

## v0.6 final verification pass (candidate, still awaiting owner approval)
Fixed:
4. **Contrast.** Measured every visible text element on all 17 tabs in light and dark. Failures were the small risk labels (Watch 2.38, High 2.85, OK 4.25 in light; Critical 2.97, OK 3.81 in dark) and white text on the dark-mode accent colour (header, active tab, Recalculate/Export/Reset buttons, 2.73). Only text colours were changed, in css/styles.css (appended block): light .s2 #e67e22 to #b45309, .s1 #d4a017 to #8a6500, .s0 #2e8b57 to #267a4d; dark .s3 to #ff7b6b, .s0 to #4cc38a, and dark text on the accent to #0b1220. Chart/line colours and layout are unchanged. Real-Chrome sampled minimum is now 4.97 (light) and 5.68 (dark). Two chart-legend line swatches (the dashed and dotted glyphs) stay below 4.5 because they mirror the chart line colours; they are non-text graphics and were left alone.
5. **Supplier-performance confidence ignored definite PO data faults.** With duplicate PO numbers or impossible quantities (High severity, Purchase Orders) the rating stayed High. It is now capped at Medium and the reason says so. Northstar is unaffected (still High). (js/app.js, confAreas)

Test-side change: tests/verify_sup.py now classifies raw materials by Materials-sheet membership, as the app does, instead of the Northstar label Item_Type == "Raw_Material" (labels vary between workbooks). All six original supplier scenarios still pass.

Added tests and tools: test-po-edge.js, test-structure.js, mkedge.js, mkstructure.js, verify_structure.py, run-edge-scenarios.sh, gen-large-workbook.js, perf-node.js, perf-chrome.js; fixtures/edge, fixtures/structure; ANDROID-TESTING.md.

Documented limitations (behaviour confirmed by test, not changed):
- Duplicate PO rows are flagged but not removed: exact duplicate PO numbers (High flag) and re-keyed duplicates (Medium "possible duplicate", may be a genuine repeat order) are still counted in supplier scores and outstanding quantities. Only the High case lowers confidence.
- Received above ordered is flagged High. (Candidate 3: fill is now capped per PO line and excess is reported separately.)
- The importer needs the eight sheet names and the documented column names. Sheet order, extra sheets, extra columns, column order, ID format, the Item_Type label and a missing Forecast_Units column are tolerated. Currency is assumed to be GBP (column names), units of measure are not converted.
- **Performance targets are NOT met at large sizes** (see tests/TEST-RECORD.md): time grows in line with item count; every row of the big tables is drawn at once.

Historical limitation (accepted only if the owner agrees): the Git repository from earlier sessions, with seven checkpoint commits, is not recoverable. No .git directory, bundle or pack exists in the project, either backup or the sandbox. The session transcript recorded the hashes and messages below; they are listed for reference only and no history was recreated. The current repository starts from one new commit.
2b8c913 Checkpoint 0: v0.6 pre-acceptance state; 2ad7f33 Fix tests/browser-chrome.js missing parenthesis, add APP_ROOT override; d5a5907 load @sparticuz/chromium with require; e45796f PDF check parses the real PDF; 4b38f8e Settings validation message box; 28f1024 performance step no longer overwrites global R, require 17 distinct tabs; 65791c6 contrast check flagged as visual check, --non-visual flag.

## v0.6 second verification pass (candidate 2, awaiting owner approval)
Changed (calculations, snapshots and exports are unchanged; all 10 v0.5 golden sections still identical):
6. **Paged tables.** Tables draw 200 rows at a time. Below the table: "Showing the first 200 of N rows. All N rows are used in the calculations and are included in the Excel export." with "Show 200 more" and "Show all N rows" buttons; the scroll position is kept. Nothing is dropped: R, every calculation, recommendation and the Excel export hold every record. Tables of 200 rows or fewer (all of Northstar) look exactly as before. (js/app.js, tbl())
7. **PO numbers are no longer wrongly called duplicates.** The importer treats the Purchase Orders sheet as line-level. One PO number may carry several lines. Now: whole-row copies are High "Duplicate records"; same PO number and material with different details is Medium (split delivery or entry error); one PO number with two suppliers is Medium; a PO number with lines for several materials is a Low information note. The "possible duplicate (same supplier, material, date, qty)" check now skips matches inside one PO number. Before this, a legitimate multi-line PO was flagged High and lowered supplier-performance confidence. (js/calculations.js)

Added: tests/test-paging.js, test-paging-chrome.js; scenarios edge/multiline, splitline, posupconflict; gen-large-workbook.js --items=N (exact item counts); perf-chrome.js "Show more" timing; Android-paging-test-1500-items.xlsx (outside the project, for phone testing).

Test-side change: in test-po-edge.js one assertion changed on purpose: an exact duplicate (same PO number) is no longer additionally listed as "possible duplicate"; the High flag covers it.

Proposed, NOT implemented (need owner approval):
- Over-received quantities: change the supplier fill rate to count at most the ordered quantity on each PO (details and numbers in tests/TEST-RECORD.md). Northstar results would not change.
- Smaller page on narrow screens (50 rows).
- Cache the Summary, MRP and Forecast accuracy results per analysis so revisiting a tab is instant.
- Label supplier counts as order lines.

Performance after paging is in tests/TEST-RECORD.md. The analyse() target is met at 5,000 items and missed at 15,000; the tab-switch target is met on desktop Chrome at 5,000 items and missed at 15,000 (3 tabs) and on the phone-speed proxy.

## v0.6 candidate 3 (awaiting owner approval; candidate 2 is preserved unchanged)
Approved changes:
1. **200-row pagination** (carried from candidate 2): every record stays in the calculations, recommendations and Excel export; the screen shows a page at a time with "Show more" and "Show all".
2. **Duplicate PO detection** (carried from candidate 2): a PO number repeated across lines for different materials is a normal multi-line PO (Low note), not a duplicate.
3. **Supplier fill capped per PO line.** Each line now counts at most its ordered quantity, so excess on one line can no longer cancel a shortage on another. Excess is reported separately: new Suppliers-tab column "Over-delivered units" (with line count) and new export columns `OverDeliveredUnits` and `OverDeliveredLines` in ENG_Suppliers. Fill % can no longer exceed 100. The score formula and weights are unchanged. (js/calculations.js, js/app.js, js/excel-import.js)
4. **Safe caching.** `mrp()` and `feas()` (which feed MRP, Production feasibility and Summary) are cached on the analysis result, keyed on the current settings; a new analysis starts empty. Forecast accuracy was already cached. The MRP view sorts a copy so the cache is never reordered.
5. **50-row first page on narrow screens** (600 px wide or less); 200 elsewhere. "Show more" adds one page (50 or 200); "Show all" unchanged.

Code review:
- B1 four dead duplicate views removed (rendered HTML of all 17 tabs identical before and after).
- B2 **defect fixed**: the Excel export no longer adds sheets to the uploaded workbook (it works on a copy).
- B3 no cross-file defects; permanent check added (tests/check-globals.js).
- B4, B5 findings and proposals only, nothing changed: see tests/CODE-REVIEW-FINDINGS.md.

Expected supplier-scoring difference from the per-line cap: only suppliers with an over-delivered line AND a different line with a shortage, or an over-delivery that previously pushed fill above 100, score differently, and only by the 15% fill component. Across all 16 supplier scenarios only the over-receipt scenario changed: SUP008 60.55 -> 60.39, SUP015 65.50 -> 65.45, SUP014 74.22 -> 74.03, SUP006 53.78 -> 53.70. No risk class changed. Northstar is unchanged (no over-receipts). Old expected output kept as tests/fixtures/edge/supplier-output-overrec.pre-cap-candidate2.json.

Test-side changes (deliberate): test-po-edge.js assertion for the over-receipt scenario now expects a capped fill with excess reported separately; verify_sup.py applies the cap and checks it independently; test-paging-chrome.js now covers five screen widths.

Added: test-fillcap.js, test-export-repeat.js, test-cache.js, check-globals.js, run-regression.sh, run-perf-c3.sh; scenarios partial, overshort, combined (fixtures/edge); perf-chrome.js accepts VW (width) and FIRST (cold tab).

Unchanged: all other calculations, colours, themes and contrast; the v0.5 golden and v0.6 baseline snapshots (same SHA-256).

## v0.6 candidate 4, Phase 1 (awaiting owner approval; Phase 2 onward NOT started; v0.6 NOT frozen)
Base: the exact tree of Git tag `v0.6-candidate-3` (commit 5a376d829834af047576e59c09ed1529649583aa). Candidate 3 (ZIP, folder, Git state) was not modified. Candidate 4 lives in its own folder and Git repository (branch candidate-4; base tag c4-base = candidate 3 tree).

1. **Forecast accuracy duplicate: nothing to remove.** Candidate 3 already deleted the dead duplicate (change B1). Verified: exactly one `views['Forecast accuracy']` definition remains and every tab renders identically to candidate 3.
2. **Math.min(100, fill): KEPT, not removed.** Verification shows the guard is not redundant. Fill cannot exceed 100% on valid data (checked on 9 workbooks), but impossible quantities that the app already flags High (for example ordered -10 and received -30) give fill 300% and, without the guard, a score above 100. Negative received quantities give negative fill. Removing it would change scores for such data. Left as is; see "Remaining issues".
3. **Over-delivered columns added to the live Suppliers table** (js/app.js): "Over-delivered units" and "Over-delivered lines", straight after "Fill %", equal to the export fields `OverDeliveredUnits` and `OverDeliveredLines`. **This corrects a candidate 3 defect:** candidate 3's changelog said the column had been added, but the edit went into a duplicate view that was later deleted, so the screen never showed it (the engine value, the export columns and the score note were correct). The first version of the new column also showed raw HTML text; caught by the new test and fixed (wrapped in `H()`).
4. **Responsive pagination** (js/app.js): 200 rows above 600 px, 50 rows at or below 600 px. When the screen crosses the line, the current tab is redrawn once, 150 ms after resizing stops (a burst of resizes gives one redraw). "Show all" and "Show more" choices, the scroll position, the Demand forecast SKU selector, the policy filter and the production-order toggle are kept. The redraw happens only when the tab holds a table longer than 50 rows, so other tabs, including unapplied Settings inputs, are left alone. A resize that does not change the page size does nothing.
Also: check-globals.js now compares character positions, not line numbers, so same-line declarations are judged correctly (it caught the new `pgSize` ordering as a false positive); the resize listener is guarded so the Node test harnesses, which have no `window`, still load app.js.

Not changed: forecasting, confidence rules, safety-stock calculations, supplier scoring weights and formula, all other business rules; snapshots (both still SHA-256 7f38bc56...).

Added tests: tests/test-phase1.js (125 checks), tests/test-responsive-chrome.js (35 checks); both write one line per check with VERBOSE=1.

## v0.6 candidate 4, Phase 1 FINAL (awaiting owner approval; v0.6 NOT frozen)
No application code changed after Phase 1 (only tests and records were added). Added: tests/check-standalone.js, tests/test-suppliers-export-chrome.js, tests/test-blank-qty.js; test-blank-qty added to run-regression.sh.
Kept, as instructed: the `Math.min(100, fill)` guard; supplier scoring unchanged; zero and negative quantity lines are NOT excluded.
Blank-quantity behaviour (documented, not changed; see tests/TEST-RECORD.md and tests/test-blank-qty.js): one blank Received_Qty or Ordered_Qty on a scored PO line makes that supplier's fill and score NaN; NaN fails every cut-off so the supplier is classed High risk ("Performance problem") despite adequate evidence; the screen shows a dash, the Excel export carries NaN; the "Missing values" flag does not fire if the blank is in the first data row.
The exact Git commit of Phase 1 final is in the annotated tag `v0.6-candidate-4-phase1-final` and in the Phase 2 records.

## v0.6 candidate 4, Phase 2: unit-of-measure corrections (awaiting owner approval; v0.6 NOT frozen)
Base: Git tag `v0.6-candidate-4-phase1-final`, commit 7664564a192cc298763ab9b0a593995219e13639 (itself based on `v0.6-candidate-3`, commit 5a376d829834af047576e59c09ed1529649583aa). Candidate 3 and Phase 1 final are unchanged and recoverable by tag and by ZIP.
Approved corrections only (js/calculations.js, two lines plus a small helper):
1. **Units are compared after trimming spaces and ignoring case.** " each", "each ", tabs, non-breaking spaces, " kg", " pcs " are no longer falsely flagged as "Unrecognised unit of measure".
2. **EA is treated as each.** It is the only alias added. EA, ea, Ea and " EA " are recognised.
3. **The fractional-BOM check now uses the same normalised unit.** Before, only the exact lower-case text "each" was checked, so "Each", "EACH", " each " and "EA" materials were never flagged for fractional BOM quantities (Northstar with every unit written "Each": 0 flagged, now 197, the same as "each").
Deliberately NOT changed: no other aliases. "pack", "pc", "PC", "lb", "kgs", "ea.", "each.", "eaches", "e a", "cs", empty or blank units and zero-width-space variants stay flagged as unrecognised and are never converted or counted as "each", because their meaning is unknown or ambiguous (a "pack" has no stated size). The uploaded unit text is never rewritten. The accepted list is unchanged: each, kg, m, l, g, pcs, set, box.
Changed results (compare-trees.js, Phase 1 final vs Phase 2, 23 workbooks): 18 identical in every analysis result, every tab and every export sheet (Northstar, all 6 supplier scenarios, all 9 edge scenarios, the structure workbook, Northstar with units written "pack"). 5 differ, only in data-quality findings and the three tabs that display them (Data quality, Client questions, Summary) plus the ENG_DataQuality export sheet: items, risk classes, actions, safety stock, reorder points, MRP, feasibility, suppliers, forecasts, confidence areas and totals are identical in all 23. No unexpected difference.
Added tests: tests/test-uom.js (164 checks), tests/compare-trees.js (reporting tool); run-regression.sh runs test-uom against the Phase 1 final code for comparison. Evidence: tests/logs/uom-matrix-BEFORE-20261109T185500Z.txt and uom-matrix-AFTER-20261109T185500Z.txt (40 unit spellings), tests/logs/compare-phase1final-vs-phase2-20261109T190500Z.txt.
Not touched, as instructed: forecast credibility and finished-goods lead-time assumptions; supplier scoring; the `Math.min(100, fill)` guard; zero and negative quantity lines; blank-quantity behaviour.

## Candidate 4, Phase 3 (candidate, awaiting owner review; base: tag v0.6-candidate-4-phase2)
Implemented (reporting and interface only; no calculation, scoring, forecasting or rule changed):
1. **Missing-value detection (js/calculations.js, js/excel-import.js).** A blank in the first data row no longer hides a column. Every column is inspected (header row plus all rows). Blank = empty cell, empty string, whitespace-only text, formula returning "", or an Excel error cell. Zero, FALSE and text such as "TBC" are not blanks. An entirely blank column is now reported as "Column X contains no values (every cell in the column is empty)" (Medium), distinct from an absent column (no finding) and from scattered gaps ("Missing values in X"). Example rows are now the true spreadsheet row numbers (before: a sequence number that did not match the sheet). Expected data-quality change: only workbooks with blank columns or first-row blanks (of the 23 test workbooks, structure/willow only: "Missing values in Notes" becomes "Column Notes contains no values").
2. **Finished-goods lead-time note (js/app.js).** Three explanatory sentences (Reorder policy, Finished goods, Settings "Fixed rules") state that finished-goods safety stock assumes a fixed production time and excludes production-time variability. Text only; every calculated value is identical to Phase 2.
3. **Scroll position kept across rotation (js/app.js).** Pre-Phase 3 check found the debounced redraw could lose the scroll position because the browser clamps it before the redraw. The position is now remembered from scroll events before the resize.
Investigation only (no change): blank/invalid supplier quantities (tests/INVESTIGATION-1-BLANK-QUANTITIES.md); forecast credibility (tests/INVESTIGATION-3-FORECAST-CREDIBILITY.md). Pre-check: tests/PRE-PHASE3-CHECK.md.
Test changes: three tests that pin earlier-candidate output were updated for the intended changes above (test-phase1 1e tolerates only the three Phase 3 sentences; test-blank-qty now expects the first-row blank to be flagged; test-uom U11 exempts only the willow missing-value reclassification). New: test-missing-values (63), test-fglt-note (105), test-prephase3 (41), investigation scripts.
Unchanged: all calculations, supplier scoring (Math.min(100, fill) kept), forecasting, thresholds, colours and themes.

## v0.6 candidate 4, Phase 3B: minimum safe supplier fix and forecast confidence (awaiting owner review; base: tag v0.6-candidate-4-phase3; Phase 4 NOT started; v0.6 NOT frozen)
Implements approved decisions 1-7 of the Phase 3B brief. Supplier score formula, weights (50/20/15/15), `Math.min(100,fill)` cap, per-line `Math.min(Received,Ordered)`, risk cut-offs (75/60), `supMinPO` and evidence thresholds are unchanged. Weights are not renormalised.

**Calculation changes (suppliers).** Each metric now uses only the lines that can support it: on-time and lateness use lines with a valid Promised_Date; fill and over-delivery use lines with numeric Ordered_Qty > 0 and Received_Qty >= 0. Blank, text (including "120"), negative and otherwise invalid quantities no longer enter the sums (before: a blank gave NaN and High risk; a text value was concatenated; a negative could lift fill above 100). If a required metric has no valid line the score is null and the state is the exact string "Not Assessed — Insufficient Evidence" (reason "Data problem" when lines exist but are unusable, "No delivery history" otherwise); valid metrics such as on-time % stay visible. Evidence (Adequate/Limited/None) is judged on the smallest count of valid lines across the metrics. New supplier fields: nOtd, nLt, nFill, invQ, invD, reason, dpNote.
**Data quality.** New High finding "Non-numeric quantity…" (text in Ordered_Qty/Received_Qty) and a Medium finding for missing/invalid Promised_Date. Confidence for supplier performance treats these like the existing definite PO faults.
**Forecast confidence (decision 5).** Two or more consecutive extreme months (the existing level-shift warning, `shift>0`) add one point to the existing confidence counter, i.e. confidence falls by one level. Accuracy, bias, verdict, finding, data-quality class and outlier counts are unchanged. Wording (decision 6): the Why text now says confidence is lowered by one level, and the level-shift sentence is no longer appended separately. MAD = 0 (decision 7): an informational note says outlier detection was not applied; no scoring rule.
**Interface / wording.** Suppliers table and Overview show "Evidence (n POs, m with valid quantities)" and a data-problem note; Summary "Manage weak suppliers" counts only scored suppliers, states how many are Not Assessed — Insufficient Evidence and "not counted as problems"; Settings fixed-rules text updated. If no supplier can be assessed the Summary says so instead of "at least 0 PO(s)".
**Exports.** ENG_Suppliers: new columns Assessment, InvalidQuantityLines, InvalidDateLines; Score is blank (null) when not assessed, Risk shows the exact state string; no NaN anywhere.
**Unchanged on valid data:** all item results, all 15 Northstar supplier scores/classes/evidence/rank, all golden snapshots.
**Not implemented (needs your decision):** counting orders overdue at the snapshot but not yet received as late (changes valid-data scores; see tests/quantify-overdue-open.js: Northstar affects only SUP011, OTD 31.3% to 27.8%, already High risk); safe parsing of numeric text (v0.7).
**Tests.** New: test-forecast-conf.js (206), test-supplier-eligibility.js (301). Updated for intended changes only: test-blank-qty (now asserts the corrected behaviour), test9, test-export-nohistory, test-phase1, test-uom, test-fglt-note, test-prephase3 (formula regexes), verify.py (adds the level-shift point), verify_sup.py and 3 stored supplier outputs (label only). Reports: tests/PHASE3B-ARCHITECTURE-CHECK.md, INVESTIGATION-SUPPLIER-IMPACT.txt, SUMMARY-WEAK-SUPPLIER-IMPACT.txt.

## v0.6 candidate 4, Phase 4: final verification and release-candidate gate (tag v0.6-candidate-4-rc; NOT final; v0.6 NOT frozen or released)
**No application code changed**: js/, css/, index.html and assets/ are byte-identical to tag v0.6-candidate-4-phase3b (commit e265f8b268302ae0c6eea5743b5c84a9acace4d9). Phase 4 adds tests, logs and reports only. Verdict: CONDITIONAL PASS (see tests/TEST-RECORD.md and OUTSTANDING-DECISIONS.md).
Added: tests/test-na-constraints.js (88 checks; the three Not Assessed constraints), tests/test-p4-chrome.js (81 checks; 17 tabs at desktop, 412 and 360 px for 3 workbooks: found 2 pre-existing low-severity issues, which are reported, not fixed), tests/perf-chrome-p4.js (copy of perf-chrome.js plus a warm pass), tests/run-verbose.sh (keeps every individual assertion), reports PHASE4-GOLDEN-COMPARISON-REPORT.md, PHASE4-PERFORMANCE-REPORT.md, PHASE4-CODE-REVIEW-FINDINGS.md, root KNOWN-LIMITATIONS.md and OUTSTANDING-DECISIONS.md. Nine existing suites and test-paging-chrome gained a logging-only VERBOSE line so every assertion can be recorded (no assertion changed). run-regression.sh now includes test-na-constraints.
Documentation retained from Phase 3B: supplier OTD is measured on received deliveries and overdue open POs are not counted; forecast-confidence changes are covered by dedicated tests but are not fully represented in the historical golden snapshots (both in KNOWN-LIMITATIONS.md and the golden report).
Issues reported and awaiting your decision: (1) unapplied Settings values lost on tab switch (pre-existing); (2) 12 px sideways scroll at 360 px on Summary with a long file name (pre-existing). Informational: analyse() about 20% slower than Phase 2 since Phase 3 (still about 1.05 s at 5,000 items; target 2 s).

## v0.6 candidate 4 FINAL (tag v0.6-candidate-4-final; from RC 555e448; verdict in tests/TEST-RECORD.md)
Two UI-only fixes, nothing else (calculations.js, forecasting.js, excel-import.js, index.html and assets are byte-identical to the RC):
1. **Settings drafts survive tab switches.** Unapplied Settings text is kept in an in-memory draft (js/app.js setDraft, separate from the applied CFG), restored when Settings is redrawn, cleared by Recalculate (Apply) and Reset. Navigating triggers no calculation. Investigation first confirmed the old behaviour genuinely discarded the value (CFG was never affected).
2. **Summary no longer overflows at 360 px.** css/styles.css: h2 gets overflow-wrap:anywhere so a long file name wraps; the name is shown in full.
Added: tests/test-final-chrome.js (76 checks; negative control run on the RC), run-regression.sh unchanged. Documentation updated: TEST-RECORD (10 failed assertions and resolution, results), golden and performance reports, code-review findings, KNOWN-LIMITATIONS, OUTSTANDING-DECISIONS.
Unchanged by decision: analyse() about 20% slower than Phase 2 (accepted; v0.6.1 optimisation candidate); overdue open POs excluded from supplier OTD; 15,000-item and simulated-mobile performance limits; no physical Android testing.
