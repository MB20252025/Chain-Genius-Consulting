# Known limitations (v0.6 candidate 4 final)
Verified facts are marked (V); things not tested are marked (NT).
1. **Supplier on-time delivery (OTD) is measured on received deliveries only.** Purchase orders that are overdue but not yet received at the snapshot are NOT counted in OTD or any other supplier metric (final v0.6 business rule). A supplier with many overdue open orders can therefore look better than it is. Quantified example: Northstar SUP011 has 2 such lines; counting them would move its OTD from 31.3% to 27.8% and its score about 2 points (it is already High risk). (V) Revisit in v0.7.
2. **Forecast-confidence changes are covered by dedicated tests but are not fully represented in the historical golden snapshots.** The snapshots contain no confidence level or wording; test-forecast-conf (206) and verify.py (17) are the evidence. (V)
3. Numeric text quantities such as "120" are invalid in v0.6: excluded from the metrics they cannot support and flagged High in Data quality. No safe parsing until v0.7. (V)
4. Suppliers with no valid evidence for a metric are "Not Assessed — Insufficient Evidence"; weights are never renormalised; where every metric has some valid lines but fewer than the evidence minimum, the existing formula is used unchanged. (V)
5. ~~Unapplied Settings edits lost on tab switch~~ **RESOLVED in final hardening** (in-memory draft; kept across tab switches, rotation and a new import; cleared by Apply and Reset). (V)
6. ~~Summary 12 px sideways scroll at 360 px with a long file name~~ **RESOLVED in final hardening** (heading wraps; file name shown in full). (V)
7. Performance (accepted): analyse() at 5,000 items about 1.05 s (target 2 s met) but about 20% slower than Phase 2 since the Phase 3 missing-value check; this is a known v0.6 characteristic and a possible v0.6.1 optimisation candidate; tab switching meets 300 ms on desktop but not under the 4x CPU simulation (MRP, Forecast accuracy); 15,000 items are slow on the simulation (analysis plus first render 43 s). (V)
8. **No physical Android device has been used.** All browser results are headless desktop Chrome, resized or CPU-throttled. File picker, touch, memory and real phone speed are unverified. (NT)
9. Duplicate PO rows are flagged, not removed; received above ordered is flagged High; the importer needs the eight documented sheet names and columns; one-line-per-PO assumptions as documented in earlier candidates. (V, unchanged)
10. Finished-goods safety stock excludes production-time variability (a note explains this; formula unchanged by decision). (V)
11. The Suppliers screen has fixed ordering and no interactive sort/filter control. (V)
12. The Git history from before the earlier recovery is not recoverable (historical, see CHANGELOG).
13. Code is monolithic (global scope, one large analyse()); modularisation is v0.7. (V)

## v0.7 additions (12 Nov 2026, M1 pre-tag Commit 2; the entries above are unchanged)

14. **Lead times: three known problems.** H1 was corrected in M1 pre-tag Commit 4 (`893e9a9`). The small-sample evidence-quality issue and the seven-day assumed-data limitation remain open. Outstanding lead-time decisions are recorded in `M1-DESIGN.md`:
    - **Arithmetic defect (H1)** — **corrected in Commit 4 (`893e9a9`)**: when a material's lead time came from the supplier's purchase-order history, average supplier lateness was added on top, although the history already contains it, so the lateness was counted twice (synthetic case: 26 days of history, 6 days late, used as 32 days; 26 days since Commit 4). Lateness is now added only to a stated lead time or a supplier standard; the supplier's observed lateness is still reported on the supplier. (V)
    - **Evidence-quality defect (small samples)**: a lead time calculated from one or two purchase orders is labelled "Calculated" like one from many, and its variability comes from one or two points. (V)
    - **Assumed-data limitation (7-day fallback)**: a purchased item with no stated lead time and no supplier delivery history is given the 7-day production default, labelled "Assumed (default setting)", and the "Lead times" confidence area is rated Low. The default is used only when the material's default supplier has no received purchase orders at all, so no lateness is ever added to it; a material with no history of its own whose supplier has history for other materials gets that supplier's purchase-order average instead (see `PROACTIVE-IMPROVEMENT-BACKLOG.md` P-004). (V)
15. **Duplicate stop-and-resolve is a requirement, not yet built.** The agreed policy is that a conflicting duplicate stops the affected import until an explicit resolution is supplied (see `M1-DESIGN.md`). Stage 1 only detects duplicate keys; the stop belongs to Stage 2, and resolution for canonical input to M1b. No current code stops an import, applies a resolution or detects that a changed source cancels one. (NT)

## Tag-6 additions (22 Nov 2026, owner decision B5 of the Tag-6 change plan; the entries above are unchanged)

16. **Standard deviation is the population form** (divide by n). Demand and lead-time variability, and therefore
    safety stock and reorder points, use it. With 12 months of data the sample form (n − 1) would give about 4.4%
    higher safety stock. Recorded behaviour, not yet reviewed as a policy.
17. **Excess stock uses a 90-day rule:** unallocated usable stock above 90 days of average daily demand (12 months);
    with no demand, all unallocated usable stock. Stock on order, safety stock and the forecast are not considered.
    A forecast-based definition is planned as separate work.
18. **The two input routes read text numbers differently.** The import route converts "1,200", "(25)" and "£5" (money
    columns) into numbers. The direct workbook route does not: those cells are Not Assessed with a reason, and a
    High warning names them. The same workbook can therefore give different results by route.
19. **Six historical comparison tests cannot run in full.** Four are BLOCKED and two REDUCED because the v0.6
    zips and tags they compare against (`tests/PROTECTED-VERSIONS.txt`) are not available. They compare with v0.6-era
    code; golden and confidence snapshots now cover the same ground.
    *(22 Nov 2026, after Tag-6:)* formally deferred by the owner. Each test, its reason and the conditions for revisiting it
    are in `stage3-design/tag6/DEFERRED-HISTORICAL-TESTS.md` (H1–H6). They do not block Stage 3B.
    The six, as recorded at Tag-6 (none passed, deleted, retired or reduced; counts unchanged):
    - H1 `test-fglt-note`: BLOCKED. Missing: the v0.6 Phase 2 source tree (`inventory-intelligence-engine-c4-phase2` zip).
    - H2 `test-forecast-conf`: BLOCKED. Missing: the v0.6 Phase 3 tree (historical zip, named in `p3tree.txt`).
    - H3 `test-supplier-eligibility`: BLOCKED. Missing: the same Phase 3 tree.
    - H4 `phase2-comparison`: BLOCKED. Missing: the git tag `v0.6-candidate-4-phase2`, not on GitHub.
    - H5 `test-phase1`: REDUCED, 57 of 125 checks. Missing: the tag `c4-base`, needed for item 1e.
    - H6 `test-uom`: REDUCED, 110 of 164 checks. Missing: the tag `v0.6-candidate-4-phase1-final`, needed for the comparison
      with Phase 1 final.
    They can be revisited if the material becomes available or the owner makes a separate decision.
    *(Correction, 30 Nov 2026, owner-approved (Round 8 final recovery, item 1); original text above unchanged as evidence:)* H5's full
    count is **101, not 125**. 125 was the Phase 3 count; Phase 3B then excluded six supplier screens by design (24 checks), and the
    v0.6 final test record shows "test-phase1: 101 passed". So H5 ran 57 of 101 (44 not run, not 68), and "122 checks not
    running" was really 98. *(Update, 30 Nov 2026:)* the owner supplied the historical ZIPs (fingerprints verified). With them, H1,
    H2, H3, H5 and H6 run completely and pass, with the approved v0.7 differences listed exactly in
    `tests/historical-approved-differences.js`; H4 ran in a separate scratch repository with reconstructed tags. Without the trees
    (for example in CI) they still report BLOCKED or REDUCED. See `stage3-design/stage3c/phase2/ROUND8-FINAL-HISTORICAL-RECOVERY.md`.
    *(Amendment, 22 Nov 2026, Claude, Stage 3B readiness authorisation; original text above unchanged.)*
    - **Final disposition:** reconstruction failed. Searches covered the four recorded commits, all branches and tags, all of
      git history, the session filesystem and the uploads folder; the only zip found is the v0.5 original, whose hash
      matches none of the four. The historical-comparison parts of H1–H6 are technically retired from the active
      process, with their original 9 Nov pass evidence kept.
    - **Correction:** the statement above that "golden and confidence snapshots now cover the same ground" was incomplete.
      Three current behaviours were in fact untested in v0.7: the finished-goods production-time caveat (H1), the MAD = 0
      note (H2) and supplier-eligibility sections A–J (H3).
    - **Restored and added:** 307 original checks restored and 9 new checks added, in `test-h1-fglt-note-current`,
      `test-h2-forecast-conf-current`, `test-h2-level-shift-spec` and `test-h3-supplier-eligibility-current` (PENDING the
      next baseline tag).
    - **Registry:** the six entries stay unchanged until the owner decides at the next tag.
    - **Details:** `stage3-design/stage3b-readiness/HISTORICAL-TESTS-DISPOSITION.md`.
20. **Lead time, currency and display precision.** *LT-1 (7 Dec 2026):* with setting `ltMat` = 1 (the default), a material
    with at least 4 deliveries received in the 12 months before the snapshot uses the mean of its own order-to-receipt times;
    an erratic supplier can still mislead that mean, and 4-5 deliveries are a small sample. The rule below applies otherwise,
    and to every material when `ltMat` = 0. Raw-material lead time is Materials.Lead_Time_Days plus the
    default supplier's average lateness (received − promised, over lines received and ordered by the snapshot date,
    added only if positive). When no lead time is stated, the fallback order is: the supplier's standard lead time,
    then the supplier's average order-to-receipt time, then the default setting. Its variability (σLT) is the population s.d. of
    order-to-receipt days. Finished-goods lead time is the mean of completed production orders' actual durations
    (minimum 1 day). The test data cannot tell the stated rule from "order-to-receipt", because every promised date
    equals order date + Materials lead time; a dedicated test file is planned (E-7). All money is read and shown as
    GBP: there is no currency column or conversion. Screens round money to £1 and quantities to 0–1 decimal places;
    calculations and the Excel export use full precision.
21. **No genuine non-production workbook has been tested in the new screens.** Stage 3B shows the Production area only
    when the workbook has production data (spec v1 §10). The rule is tested with synthetic workbooks in
    `test-view-contract`, but no real workbook from a business without production (a distributor or retailer) has
    been run through the new screens. **Outstanding validation:** obtain such a workbook (anonymised) and check that
    Production is hidden, that no screen refers to production, and that every other area still works.
22. **Duplicate-month decisions are kept in the browser until downloaded.** (Stage 3B Phase 3, 25 Nov 2026;
    updated 27 Nov 2026.)
    - Decisions are stored in the browser's site storage under the dataset identity (product, material and supplier
      identifiers). Renaming a product, material or supplier keeps them.
    - The customer can download them as a file and load it in another browser, or after the site data is cleared.
      Without that file, clearing site data loses them.
    - Adding or removing a product, material or supplier makes a different dataset. Earlier decisions are then offered
      only where the records match exactly, and they are not applied unless the customer chooses.
    - Changing a product's identifier makes it a different product.
    - Two identical records cannot be told apart (either gives the same value).
    - When storage is blocked, decisions last only until the page is closed (the screen says so).
    - Decisions are not yet written to the Engine output workbook: designed, not implemented
      (`stage3-design/stage3b/phase3/README.md` §5).
23. **The forecast-credibility level-shift rule is not calendar-aware.** (Stage 3B Phase 3, 25 Nov 2026; restated 27 Nov
    2026 at the owner's request.)
    - *What happens:* two extreme months either side of a missing month are treated as adjacent, so they count as a level
      shift instead of two outliers.
    - *Effect:* only forecast-assessment confidence, by at most one level. Accuracy and verdict are unaffected.
    - *Why it was not changed:* it is the protected level-shift rule (`test-h2-level-shift-spec`).
    - *Plan:* Stage 3C, with a gap case added to that test (backlog P-009).

    The former second item (the single 6-month forecast gate) was resolved on 27 Nov 2026 by owner decision: each method
    now has its own minimum (`stage3-design/stage3b/phase3/README.md` §4).

24. **Forecasts understate demand by about 8.5% after lost sales.** (Recorded 7 Dec 2026 at the owner's request.)
    - *What happens:* forecasts are built from recorded sales. Sales lost while a product was out of stock are never
      recorded, so the history, and the forecast built on it, understates demand.
    - *Evidence (synthetic businesses only):* a bias of about -8.5% against true expected demand in independent validation
      (6 businesses, 360 products, 7 Dec 2026). Recorded-to-true demand over 12 months was 0.97 for steady products, 0.91
      for trending and 0.69 for intermittent ones (development, Wave 1). The research candidate that improved accuracy
      did not change the bias.
    - *Likely cause:* unrecorded lost sales during stock-outs. Sales history alone cannot reveal them.
    - *Plan:* none approved. Correcting it would need stock-out dates or lost-order records. The forecasting research
      candidate stays on its own branch (`candidate/forecast-selection`) and is not integrated.

25. **Ordering protects the workbook's safety stock unless the calculated policy is selected.** (Recorded 7 Dec 2026.)
    - *What happens:* ordering v1 sets the act-by date so that projected stock stays above the safety stock SCIE uses for the
      material. With "Policy driving risk" = 0 (the default) that is the business's own `Safety_Stock_Qty` from the workbook;
      with 1 it is SCIE's calculated safety stock, which the service-level setting sizes.
    - *Effect:* under the default, changing the service level changes SCIE's recommended safety stock and reorder points, not
      order dates. The validation (VAL-AB) and the extra-stock estimates used the default, i.e. the workbooks' own safety stock.
    - *Wording:* describe the buffer the new rule protects as "the safety stock you have set" unless the calculated policy is
      selected. The service-level panel states which one drives order dates.


26. **Order quantities use the minimum order quantity only; there is no economic order quantity or material pack size.** (Recorded 8 Dec 2026.)
    - *What happens:* a suggested material order is the net need rounded up to a whole multiple of the material's
      `Minimum_Order_Qty`. There is no EOQ (ordering-cost against holding-cost trade-off) and no separate pack or case size for
      materials. Product `Minimum_Order_Qty` and `Pack_Size` are read as optional planning details only.
    - *Effect:* where suppliers sell in packs that differ from the minimum order, the buyer must round the quantity.

27. **For finished products, a blank safety stock skips the "below safety stock" check.** (Recorded 8 Dec 2026.)
    - *What happens:* materials with a blank customer-recorded safety stock get no ordering advice (Not Assessed). For finished
      products the risk class is still set from stock, cover and the reorder point, and the "below safety stock" test is skipped.
      The blank is never treated as zero and is listed under Data quality.

28. **The column-matching screen covers SCIE's eight-sheet layout.** (Recorded 8 Dec 2026.)
    - *What happens:* a customer's own sheet and column names can be matched to SCIE's fields, but each SCIE sheet must come from
      one customer sheet: data spread over several sheets, or held in a different structure (for example one row per sale rather
      than units per month), must be arranged first. Suggestions come from a fixed list of common names; anything else is
      chosen by the customer. Item_Type values are expected as Finished_Good or Raw_Material.
    - *Update 11 Dec 2026:* the screen now also handles, as options the consultant chooses: one row per sale (added up into
      monthly units, with a warning when the last month looks incomplete); data spread over several sheets of the same layout
      (stacked); stock held at several locations (added up into one row per item, refused if the snapshot dates differ); UK
      (dd/mm/yyyy) or ISO text dates; and a "finished products only" business with no materials or bill of materials (shown as
      a "data not supplied" Monitor finding, and the Production area hidden). Still not handled: different sheet layouts per
      site, currencies other than GBP (the screen reminds the user that all money is treated as GBP), pack sizes, and US
      (mm/dd) text dates. Item_Type labels such as FG/RM were found to make no difference to the results. With "finished products only" ticked, a missing item-type column is filled as finished products.
    - *Update 11 Dec 2026 (customer simulation):* the matching screen now finds the heading row below title and "printed on"
      lines; leaves out rows without a code and "Total"/"Grand Total" rows (and reports how many); trims stray spaces from
      codes; offers "Treat codes as the same whatever the capitals"; accepts a workbook with no product list (products are
      taken from the codes in the sales and stock, with names, costs and prices missing); and suggests sheets named like
      common exports ("sales_export", "Stock Valuation"). Still not handled: CSV files (put them into one Excel workbook
      first), several files at once, merged heading cells spanning two rows, and US (mm/dd) text dates.

29. **The hosted online demonstration cannot print or download.** (Recorded 8 Dec 2026.)
    - *What happens:* the Claude artifact viewer blocks printing and downloads, so in that copy the print, PDF, Excel export and
      template buttons are hidden with a note. They work when SCIE is opened from its own address or folder.

30. **Found by the public dataset library.** (Recorded 12 Dec 2026.)
    - *Resolved 12 Dec 2026 (owner approval):*
      - discontinued products (Active = N or No) are left out of the critical finding and listed separately;
      - exact "Rejected" and "Void" purchase orders are cancelled;
      - the on-order check is raised only for a measurable difference;
      - the no-demand wording says what the data covers.
    - Other unrecognised purchase- and production-order statuses (for example "Deleted") are still read as open. Matching
      names each one.
    - Materials marked inactive are still assessed; only finished products are left out.
    - A multi-level bill of materials (sub-assemblies the business makes) is not supported. Sub-assemblies are treated as
      purchased materials, so the BOM must be flattened to purchased parts first.
    - Changing these is a business-rule change and needs the owner's approval. See tests/public-data/LIBRARY.md.

31. **Found in the first-customer readiness review.** (Recorded 12 Dec 2026.)
    - Finished products always use a standard replenishment time (7 days, labelled as an assumption) unless production orders
      exist. Supplier or product lead times and purchase orders for products are not used for products. A retailer or
      wholesaler gets risk classes and supplier reliability, but no reorder dates or order quantities. The pack says so.
    - The Overview headline "items at high or critical risk" still includes discontinued items. Only the findings and the
      quarterly comparison leave them out.
    - Delivery is email-first: the consultant prints the report to PDF from the browser. This was checked in headless
      Chrome only (Diagnostic about 13 pages, Health Check 3 pages), not yet on the owner's Windows laptop.

32. **IMPORTANT: financial findings can mislead when essential data is missing.** (Found 12 Dec 2026 while writing the data
    requirements guide; owner instruction 12 Dec 2026 to record as important. Existing behaviour, not yet changed: options
    await the owner's approval and must not change approved calculations, ordering rules or baselines without it.)
    Measured on the fictional Northstar data (excess at 90 days; Northstar's true figure is £106,934):
    - **32a. One missing unit cost removes the excess-stock finding.** A single blank unit cost on one stock row, even an
      item with no excess, makes the total excess value unknown, and the finding is then not produced at all. With 10% of
      costs blank, the same. The Excess screen still lists the items.
    - **32b. A missing or incomplete bill of materials greatly overstates excess and understates ordering.** No bill of
      materials: excess £1,429,163 (13 times the true figure) and 13 materials to order instead of 62. A third of materials
      missing from the bill of materials: £658,199 (6 times), with no warning. Half the products without a bill of
      materials: £392,627 (3.7 times), with only a general data warning.
    - **32c. Short sales history gives no headline warning.** With 3 months of sales, excess is £132,268 (+24%) and no
      finding mentions the short history; forecasts are marked limited on the forecast screens only.
    - **Status (12 Dec 2026):** safeguards implemented as approved (CHANGELOG "Financial safeguards"); the engine figures
      themselves are unchanged.

33. **Left by the financial safeguards.** (Recorded 12 Dec 2026.)
    - SCIE cannot tell a product the business makes from one it buys in ready-made, so bought-in products count as "no bill
      of materials". AdventureWorks (69 bought-in accessories and clothing lines, 5.4% of sales value) therefore has its
      material figures withheld. **Resolved where the data says so (Stage 3, owner approval 12 Dec 2026):** the optional
      Products column "Made or bought in" marks bought-in products, which then need no bill of materials. With
      AdventureWorks' own MakeFlag passed through, exactly its 69 bought-in products are recognised, no product is left
      without a bill of materials, and nothing is withheld. Without the column, the behaviour is as before.
    - The What to buy screen still shows the engine's ordering status for materials whose usage is not recorded; the
      "Not assessed: usage not recorded" label is applied in the findings and the report, not yet on that screen.
    - The "usage not recorded / no recorded use" rule is tested on a constructed obsolete material only; no dataset so far
      contains genuinely obsolete materials.
    - The 5% threshold rests on two synthetic datasets; review it after the first real manufacturer's data.

34. **Purchase orders for products bought for resale: analysed separately, on a rule still to be confirmed.** (Recorded 12 Dec
    2026; revised 13 Dec 2026.) The engine still reads purchase orders for materials only. Since 13 Dec 2026 a reseller's
    purchase orders go to a separate module (`js/resale/resale-ordering.js`) that the engine never sees: reorder dates using open
    orders on their expected dates, measured lead times, supplier delivery, overdue orders, orders into excess stock and on-order
    reconciliation. It appears in the PDF built by the portal (section "Reordering products you buy in"), not in SCIE's own
    screens (SCIE's script list is pinned by a protected test). Its ordering rule is the bought-in product rule reviewed in
    shadow (revision 2), which the owner has not yet approved for customer use as a business rule: see the decision in the
    final report. Products whose lead time is assumed are marked and capped at Medium confidence. Sales for products without a
    SKU (Shopify handle-and-options keys) are not yet linked automatically: the sales export must use the same code.
35. **Matching quality rests on documented headings and fictional examples.** (Recorded 12 Dec 2026.) Export layouts are
    recognised from the headings each publisher documents and from four fictional businesses; no real customer export has
    been matched yet. Certain / Likely / Unsure is a guide for review, not a guarantee: zero wrong Certain matches in these
    tests is necessary, not sufficient. Real-export acceptance (the real-file policy) remains required.
36. **The automatic PDF is SCIE's report printed by a headless browser.** (Recorded 13 Dec 2026.) Locally it is tested with
    Cloudflare's own Browser Rendering binding in local mode (a local Chrome). Cloudflare's hosted browsers have not run it yet:
    the hosted smoke test (`platform/tests/hosted-smoke.mjs`, SMOKE_WRITE) proves that after deployment. If the binding or
    APP_URL is missing, builds fail with a plain reason and the consultant uploads the PDF by hand, as before.
37. **Real exports tested: Shopify, Xero, QuickBooks and Odoo stock and product files only.** (Updated 13 Dec 2026.) Sage 50,
    Unleashed and Business Central are supported through the publishers' documented fields only (no genuine export was found in
    public repositories); their sales-history layouts (Sage product transactions, Business Central item ledger entries) are
    tested on fixtures built from that documentation. No system's sales-history export has been tested with a real file.
    Business Central purchase lines head the item code "No.", which the person chooses. See `tests/public-data/LIBRARY.md`.
38. **Automatic release rules are new and have only been exercised on fictional data.** (Recorded 13 Dec 2026.) The rules are
    deliberately cautious: of the six example businesses, the clean garden centre is GREEN, four are AMBER for genuine reasons
    and the new gift shop is RED. Automatic release is off unless the owner
    sets AUTO_RELEASE = "green". Recommended: run with it off, compare the rules' decisions with the consultant's for the first
    customers, then switch it on. Capacity for many simultaneous customers is designed for, not demonstrated.
39. **Stock cost from the product list.** (Recorded 13 Dec 2026.) When the stock report has no cost, the product or material
    list's cost is used, as stated in the report. If the two record different costs for the same code, the stock report's
    cost is kept (it is the observed one) and SCIE's existing data-quality check reports the difference.
40. **Stock movement lists as sales history.** (Recorded 13 Dec 2026.) Business Central item ledger entries and Sage 50 product
    transactions are recognised and, when the person chooses, reduced to sales rows only (Business Central's negative sale
    quantities made positive, so a return reduces the month). Until then their quantity is never accepted as units sold.
    Sage "GR" (goods returned) rows are left out rather than guessed as customer returns or supplier returns. A movement list
    from another system is recognised only when its type column holds plain words such as "Sale" or "Shipment".
41. **New businesses may start up to 10 assessments a day** (a limit against misuse; more by contacting the consultant).
42. **Supplier lead times for shops without purchase orders** (updated 13 Dec 2026, owner approval). When the product list
    has a clearly named supplier column ("Supplier", "Supplier code", "Vendor"...), the reseller analysis links each product
    to its supplier's stated lead time in the supplier list and says so in the report; lead times measured from purchase
    orders always take precedence. Not covered: a supplier column with another heading (for example "Supplied by"), which is
    not recognised; a supplier the supplier list does not have, or one with a blank lead time, keeps the assumed lead time and
    is listed in the report. SCIE's engine itself is unchanged and still assumes lead times for these products.
43. **No public support email on the website** (contact is LinkedIn, and Messages in the portal for customers) until the
    owner chooses an address on the company domain.
44. **Workers Free processing limit for report builds.** (Recorded 13 Dec 2026.) Every portal request was measured within Free's
    10 ms of processing, except the report build, which runs Cloudflare's browser and cannot be measured locally. It is
    measured at the first staging build. If it exceeds the limit, the build is retried twice, then marked failed with the
    consultant told, and the consultant uploads the PDF by hand. Staging uploads are capped at 3 MB on Free.
45. **Sales-history exports not yet covered.** (Recorded 13 Dec 2026.) Shopify cancelled or refunded orders (no genuine sample
    with them yet), month-first (US) dates (refused: the customer re-exports with UK or year-first dates), and invoice exports
    without item codes (services only; SCIE matches no product code rather than inventing one). Text dates where every number
    is 12 or under still need the customer to choose the order.
