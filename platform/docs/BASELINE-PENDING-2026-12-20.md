# Pending test-baseline changes: for the owner's review (20 Dec 2026, revised)

**Status: proposal only. Nothing has been approved and the baseline has not been changed.**

## What the baseline is, in one paragraph

SCIE's tests are guarded by an approved baseline: a Git tag (`v0.7-tests-approved-13`, commit `415e833`) recording the test
controls you approved. On every run the guard (`check-control`) compares the current controls with that tag. Anything removed or
reduced fails the run. Anything added passes but is marked **PENDING**, because a passing guard is never approval of an addition.
There are **22 PENDING items** today.

## What approving means

- **What changes:** the guard starts protecting the items you accept. From then on, deleting one, lowering its expected count or
  editing its protected test file makes CI fail, instead of only showing PENDING.
- **What does not change:** no calculation, finding, report or customer result. Approval covers the tests only.
- **Approving a shadow-mode test does not approve the shadow calculation for customers.** It only protects the proof that the
  shadow stays out of customer results.
- **Mechanics:** you say which items you accept. One commit points the controls at `v0.7-tests-approved-14` and records your
  decision in `tests/V07-TEST-RECORD.md`. The tag is created on that commit: by you (GitHub, Releases), or by me only if you
  explicitly tell me to.
- **If you do not approve:** nothing breaks and CI stays green, but these suites can be weakened or removed without CI failing.
- **The one risk in approving:** locking in a count that hides a mistake. That is why each item is listed below with what it checks.

## A. Guard infrastructure (2 items): follow from the others

| Item | Change | What it protects | What approval means |
|---|---|---|---|
| check-protection | 505 → 525 checks | The protected references (main, release/v0.6, tag v0.6) and the checksum of every protected fixture and test file. The +20 are one checksum line for each new suite below. | The test files of the accepted suites cannot be edited without CI failing. If you reject a suite, its checksum line is dropped too. |
| test-a1-static | 38 → 46 checks | Static safety rules on the code: no asynchronous code in the calculation wrapper; new files must not touch the engine's internal state. +8: one check for each new file since tag 13, including the reseller, demand and exposure modules. | Any new module that tries to reach into the engine's state fails CI. |

## B. Established calculations and rules already used in customer reports (5 items)

These protect rules you approved and that already shape what customers receive. Approving them is the most important, because
they are the ones a careless change could silently alter.

| Item | Checks | Approved | What it protects |
|---|---|---|---|
| approved-rules-20261212 | 30 | 12 Dec | Discontinued products (Active N) are left out of the critical finding and listed separately; the on-order check is raised only for a measurable difference. |
| discontinued-reviews | 28 | 12 Dec | Quarterly records count discontinued items separately and compare like for like. |
| safeguards | 13 | 12 Dec | Money figures are qualified or withheld when costs or bills of materials are missing (KNOWN-LIMITATIONS 32a–c). |
| stage3-matching | 10 | 12 Dec | The optional Made_or_Bought column: bought-in products need no bill of materials; quantities stay identical. |
| resale-ordering | 26 | 13 Dec | Reseller replenishment: SCIE's own results are unchanged by it; reorder dates, quantities and supplier links worked by hand; a blank stated lead time is treated as missing, never 0 days. |

## C. New functionality (13 items): intake, presentation and customer journeys

These protect features built since tag 13. None changes a calculation.

| Item | Checks | Approved | What it protects |
|---|---|---|---|
| onboarding-prep | 36 | 11 Dec | Matching-screen preparation (sales lines added up by month, stock at several locations, several sheets) gives exactly the results of the clean Northstar workbook. |
| customer-sim | 16 | 11 Dec | Messy exports (title rows, totals, spaces, £ text, UK text dates, two warehouses) give the same results as the clean version. |
| import-checks | 16 | 12 Dec | Repeated reorder points across locations, unrecognised statuses: warned, with an option that is off unless chosen. |
| data-intel | 25 | 12 Dec | File profiling and Certain / Likely / Unsure matches; nothing except Certain is accepted without a person. |
| export-layouts | 30 | 12–13 Dec | Fixtures built from the documented exports of common systems (Business Central, Unleashed, Odoo and others). |
| examples | 53 | 12–13 Dec | The fictional example businesses go through the same steps as a customer's files. |
| customer-resources | 20 | 12 Dec | The data template and guide match the matching screen's field list; a completed template gives the Northstar analysis. |
| customer-safety | 28 | 12 Dec | Presentation safeguards ("Verify before ordering"; a serious data issue is not repeated). No calculation changes. |
| recheck | 26 | 11 Dec | The quarterly re-check record and comparison, against hand-made records and two real engine runs. |
| browser-retail-journey | 45 | 11 Dec | A retailer's whole journey in a real browser (desktop, and Pixel 5 emulation, not a physical phone). |
| browser-report-partial | 44 | 11–12 Dec | The Diagnostic report in the browser (cover, executive summary, print layout) and incomplete manufacturer data. |
| browser-recheck | 36 | 11 Dec | The quarterly re-check in a real browser. |
| browser-cases | 13 | 12 Dec | Consultant case workspace: only at the consultant's addresses; protected workbooks refused. |

## D. Shadow-mode calculations (2 items)

| Item | Checks | Approved | What it protects |
|---|---|---|---|
| fg-buyby-shadow | 25 | 11 Dec (shadow only) | Buy-by dates for bought-in products: the shadow is not loaded by the app and changes no approved result or finding. |
| ss-calc-shadow | 18 | 11 Dec (shadow only) | SCIE-calculated safety stock where none is recorded: never replaces the customer's figure; not loaded by the app. |

Approving these protects the proof that the shadows cannot reach customers. Bringing either calculation into real use would
still need your separate approval, evidence and its own tests.

## Not part of this baseline

The platform's own tests (portal, payments, matching screen, stock-outs, old orders, demand, exposure summary, alternative
suppliers, owner help signals and others in `platform/tests/`) run in CI on every push but are outside SCIE's approved-baseline
guard. Bringing them under a similar guard is a separate decision (recommended, medium priority).

## Recommendation

Accept all 22. Group B is the most valuable: it locks the approved rules already in customer reports. Groups A and C protect
work you approved, and group D protects the separation of the shadow calculations.
