# Test baseline: final review for the owner's approval (20 Dec 2026)

**Status: for decision. Nothing has been approved; the baseline has not been changed.**

## 1. What you are approving

SCIE's tests are guarded by an approved baseline: the Git tag `v0.7-tests-approved-13` (commit `415e833`). On every push, the
guard (`check-control`) compares the test controls with that tag: anything removed or reduced fails CI; anything added passes but
is marked **PENDING**. There are 22 PENDING items.

Approving an item means the guard protects it: deleting it, changing its expected count or editing its test file fails CI. It
changes no calculation, finding, report or customer result. Mechanics: you name the items you accept; one commit points the
controls at `v0.7-tests-approved-14` and records your decision; the tag is created on that commit (by you, or by me only on your
explicit instruction). Counts are exact: a suite that suddenly passes MORE checks also fails until someone records why.

## 2. Things that are not a straightforward behavioural safeguard (read before deciding)

1. **check-protection (505 → 525) is a tamper check, not a behaviour test.** It verifies checksums of protected test and fixture
   files and the protected references. The +20 are one line per new suite. It is what makes approval of the other items mean
   something; on its own it tests nothing the product does.
2. **test-a1-static (38 → 46) reads source code, it does not run it.** It enforces structural safety rules (no asynchronous code
   in the calculation wrapper; new modules must not touch the engine's internal state). A genuine safeguard against a class of
   mistakes, but structural: the +8 are one check per new file.
3. **Four browser suites are not run by CI.** browser-retail-journey (45), browser-report-partial (44), browser-recheck (36) and
   browser-cases (13) are in the full tier only. CI runs the fast tier on every push, so approving these protects their files and
   counts, but their behaviour is checked only when the full tier is run (by hand, at checkpoints). I ran all four today:
   45, 44, 36 and 13 passed, exactly their recorded counts. A Pixel 5 emulation is used, not a physical phone.
4. **Two suites test code customers never see.** fg-buyby-shadow (25) and ss-calc-shadow (18) test shadow calculations that the
   app does not load. Their value is proving the shadows stay out of customer results. Approving them does not approve the
   calculations; using either for real needs your separate approval, evidence and tests.
5. **Four individual checks read source text rather than behaviour**, inside suites that are otherwise behavioural:
   approved-rules-20261212 (the Excel export and item panel share one wording helper), safeguards F13 (the headline figures use
   the safeguarded values), and customer-resources R5 twice (the guide escapes every value; the page loads in the right order).
   They protect real properties, but would fail on a harmless rewrite and pass a change that keeps the text but not the meaning.
   I recommend accepting them as they are, and replacing them with behaviour checks over time.

## 3. The 22 items by kind

**A. Guard infrastructure (2):** check-protection, test-a1-static (see points 1 and 2).

**B. Established calculations and rules already in customer reports (5), the most valuable to lock:**

| Item | Checks | What it protects |
|---|---|---|
| approved-rules-20261212 | 30 | Discontinued products kept out of the critical finding and listed separately; the on-order check only for a measurable difference. |
| discontinued-reviews | 28 | Quarterly records count discontinued items separately and compare like for like. |
| safeguards | 13 | Money figures qualified or withheld when costs or bills of materials are missing. |
| stage3-matching | 10 | Made_or_Bought: bought-in products need no bill of materials; quantities identical. |
| resale-ordering | 26 | Reseller reorder dates, quantities and supplier links worked by hand; SCIE's own results unchanged; a blank lead time is missing, never 0. |

**C. New functionality (13), none changes a calculation:**

| Item | Checks | What it protects |
|---|---|---|
| onboarding-prep | 36 | Matching preparation (monthly totals, several locations, several sheets) gives the clean workbook's exact results. |
| customer-sim | 16 | Messy exports give the same results as the clean version. |
| import-checks | 16 | Repeated reorder points across locations, unrecognised statuses: warned, never changed silently. |
| data-intel | 25 | Certain / Likely / Unsure matches; only Certain is accepted without a person. |
| export-layouts | 30 | Documented exports of common systems (Business Central, Unleashed, Odoo and others). |
| examples | 53 | The fictional example businesses go through the same steps as customer files. |
| customer-resources | 20 | Template and guide match the matching screen's field list; a completed template gives the Northstar analysis. |
| customer-safety | 28 | "Verify before ordering" wording, act-by dates, one status per finding, data confidence defined as evidence quality. |
| recheck | 26 | Quarterly re-check record and comparison. |
| browser-retail-journey | 45 | Retailer journey in a real browser (full tier only, point 3). |
| browser-report-partial | 44 | Diagnostic report in the browser; incomplete manufacturer data (full tier only). |
| browser-recheck | 36 | Quarterly re-check in the browser (full tier only). |
| browser-cases | 13 | Consultant case workspace only at the consultant's addresses; protected workbooks refused (full tier only). |

**D. Shadow-mode calculations (2):** fg-buyby-shadow 25, ss-calc-shadow 18 (point 4).

## 4. Recommendation

Accept all 22, understanding points 1 to 5. If you prefer to lock only genuine behaviour checks that CI runs automatically,
accept groups B and C without the four browser suites, plus the two shadow suites; check-protection and test-a1-static then
need adjusting to match (I would prepare that).

## 5. Correction, and the platform tests

Earlier versions of this document said the platform's own tests (portal, payments, reports, matching screen, exposure summary and
others in `platform/tests/`) ran in CI on every push. **That was wrong: they ran only when I ran them by hand**, plus the hosted
smoke checks after each deploy. From commit a282c6b they run in CI on every push (workflow "Platform tests", free GitHub runners,
no secrets, nothing deployed), followed by a guard (`platform/tests/check-baseline.mjs`) that works like SCIE's: expected counts
in `platform/tests/accepted-results.json`, approved by a tag `platform-tests-approved-1`. Until you create that tag every platform
suite is PENDING and the guard fails only on failing suites. That is a separate approval from the 22 items above.
