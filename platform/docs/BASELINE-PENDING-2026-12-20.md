# Pending test-baseline changes: itemised for the owner's review (20 Dec 2026)

**Status: proposal only. Nothing here has been approved and the baseline has not been changed.**

## What the baseline is

SCIE's tests are guarded by an approved baseline: a Git tag (currently `v0.7-tests-approved-13`, commit `415e833`) that records
the versions of the test-control files you approved. On every run, the guard (`check-control`) compares the current files with
that tag:

- anything **removed or reduced** since the tag fails the run;
- anything **added** since the tag passes but shows as **PENDING**.

So a passing guard is never approval of an addition (your decision of 12 Nov 2026). Today the guard passes with **22 PENDING
items**: two raised counts and 20 new suites (each new suite also adds one protected-file checksum line).

## What approving would mean

1. You review the items below and say which you accept (all, some, or none).
2. A "switching commit" points the test controls at a new tag, `v0.7-tests-approved-14`, and records your acceptance in
   `tests/V07-TEST-RECORD.md`.
3. The tag is created on that commit (by you through GitHub Releases, or by me only on your explicit instruction for that tag).
4. Afterwards the guard reports 0 PENDING for the accepted items.

**Consequences.** Safeguards become stronger, not weaker: from then on, reducing an accepted suite's count, deleting it or editing
a protected test file **fails** CI instead of showing a warning. No calculation, finding or customer result changes: approval
covers the tests only. The one risk is accepting a count that hides a mistake, which is why each item is listed.

**If you do not approve:** nothing breaks. CI stays green, but these 20 suites stay unprotected: they could be weakened or removed
without CI failing (only a PENDING line would change).

**Not covered by this baseline:** the platform's own tests (portal, payments, matching screen, exposure summary and others in
`platform/tests/`). They run in CI but are not part of SCIE's approved-baseline guard.

## The items

| # | Item | Count | What it protects | Approved feature it covers |
|---|------|-------|------------------|----------------------------|
| 1 | check-protection | 505 → 525 | The protected references (main, release/v0.6, tag v0.6) and the checksum of every protected fixture and test file. +20: one checksum line per new suite below. | — |
| 2 | test-a1-static | 38 → 46 | Static safety rules: no asynchronous code in the wrapper; new files must not touch the engine's internal state (CFG, R, WB). +8: one check per new file since tag 13, including js/resale/resale-ordering.js (13 Dec), js/analysis/demand-signals.js (19 Dec) and js/analysis/exposure.js (20 Dec). | — |
| 3 | onboarding-prep | 36 (new) | Matching-screen preparation options (sales lines added up by month, stock at several locations, several sheets) give exactly the engine results of the clean Northstar workbook. | 11 Dec |
| 4 | customer-sim | 16 (new) | Messy customer exports (title rows, totals, spaces, £ text, UK text dates, two warehouses) give the same results as the clean equivalent. | 11 Dec |
| 5 | fg-buyby-shadow | 25 (new) | **Shadow only**: buy-by dates for bought-in products are not loaded by the app and change no approved result. Approving the test does **not** approve the calculation for real use. | 11 Dec (shadow) |
| 6 | recheck | 26 (new) | The quarterly re-check record and comparison, against hand-made records and two real engine runs. | 11 Dec |
| 7 | ss-calc-shadow | 18 (new) | **Shadow only**: SCIE-calculated safety stock where none is recorded; never replaces the customer's figure; not loaded by the app. Approving the test does **not** approve the calculation for real use. | 11 Dec (shadow) |
| 8 | browser-retail-journey | 45 (new, full tier) | A retailer's journey in real headless Chrome, desktop and Pixel 5 emulation (not a physical phone). | 11 Dec |
| 9 | browser-report-partial | 44 (new, full tier) | The Diagnostic report in the browser (cover, executive summary, print layout) and incomplete manufacturer data. | 11–12 Dec |
| 10 | browser-recheck | 36 (new, full tier) | The quarterly re-check in the browser. | 11 Dec |
| 11 | import-checks | 16 (new) | Import checks from the public dataset library: repeated reorder points across locations, unrecognised statuses. | 12 Dec |
| 12 | approved-rules-20261212 | 30 (new) | Discontinued products kept out of the critical finding; the on-order check only for a measurable difference. | 12 Dec |
| 13 | discontinued-reviews | 28 (new) | Quarterly records count discontinued items separately and compare like for like. | 12 Dec |
| 14 | customer-safety | 28 (new) | Presentation safeguards: "Verify before ordering" wording; no repeated serious-data issues. No calculation changes. | 12 Dec |
| 15 | customer-resources | 20 (new) | The data template and requirements guide match the matching screen's field list; a completed template gives the Northstar analysis. | 12 Dec |
| 16 | safeguards | 13 (new) | Money figures qualified or withheld when costs or bills of materials are missing (KNOWN-LIMITATIONS 32a-c). | 12 Dec |
| 17 | stage3-matching | 10 (new) | The optional Made_or_Bought column: bought-in products need no bill of materials; quantities identical. | 12 Dec |
| 18 | data-intel | 25 (new) | Customer-file profiling, sheet detection, Certain/Likely/Unsure matches (never accepted without a person unless Certain). | 12 Dec |
| 19 | examples | 53 (new) | The fictional example businesses through the same steps as a customer's files. | 12–13 Dec |
| 20 | export-layouts | 30 (new) | Fixtures built from documented export layouts of common systems (Business Central, Unleashed, Odoo and others). | 12–13 Dec |
| 21 | resale-ordering | 26 (new) | Reseller replenishment: engine results unchanged; reorder dates, quantities and supplier links by hand. | 13 Dec |
| 22 | browser-cases | 13 (new, full tier) | Customer cases in headless Chrome: workspace only at the consultant addresses; protected workbooks refused. | 12 Dec |

## Notes for the decision

- Items 1 and 2 are mechanical consequences of the others: if a suite is not accepted, its checksum line (item 1) and, for a new
  file, its static check (item 2) should not be accepted either.
- The work of 19–20 Dec changed only item 2 (one static check per new file). The new tests for stock-outs, old orders, demand,
  the exposure summary and the representative business are platform tests, outside this baseline, as noted above.
- My recommendation: accept all 22. Each suite tests a feature you approved on the date shown, and the two shadow suites only
  prove the shadows stay out of the app. Accepting them protects the work you have already agreed; it changes nothing customers see.
