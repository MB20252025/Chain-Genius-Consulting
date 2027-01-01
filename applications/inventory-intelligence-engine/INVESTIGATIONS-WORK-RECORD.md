# SCIE investigation capabilities: work record

The owner's brief of 31 December 2026, 13:06. This file records what was started, completed, paused and still remaining. It is
updated as work moves.

**Branch:** `feature/scie-investigations`, from `development/v0.7` at e76c6f4. Pushed to GitHub; no workflow runs on this branch.
It is not merged or deployed, and the staging version is unchanged. Any integration into the release must follow the existing
approval process.

## Completed before the scheduled staging run (31 Dec, 13:06 to about 15:00 UTC)

All results below are **local checks only**: the unit tests, the platform suites run locally, and a local portal seeded from clean
with the fictional demonstration businesses. None of this work has been on staging, and nothing here is a staging result.

| # | Capability | Commits | Where it appears | Local evidence |
| --- | --- | --- | --- | --- |
| 1 | Root Cause & Consequence Investigator | 95802c4, cbc12f3 | Report section "Why these problems are happening" after the exposure summary; overview card. Diagnostic, Monitor and Quarterly; not the Free Health Check | `tests/test-investigate.js` 25/25 |
| 2 | Monitor Change Explainer | d232168 | "Why it changed" at the end of "Since your last report" (PDF); a card on "Changes over time". Monitor and Quarterly, when the previous report holds a snapshot | `tests/test-change-explain.js` 37/37 |
| 3 | Decision-Sensitivity Checker | 38c0561 | Report section "How sure are the ordering decisions?" after the investigation; overview card. Paid reports only, at most 5 | `tests/test-sensitivity.js` 19/19 |
| – | Review plan for the 14 shadow supplier behaviours | this commit | `knowledge/SHADOW-BEHAVIOUR-REVIEW-PLAN.md` | preparation only |

Platform suites on the branch (local): results-access 11/11, report 74/74, platform-static 11/11. Local seed of the branch
portal from clean: 38/38.

The customer-side check covered the Monitor, Quarterly, Stock Diagnostic, Manufacturing and Health Check guests. Each guest's results,
every results area, report history and PDF text were searched: none held a restricted string (calculated safety stock or reorder point,
`ssR`/`ropR`/`ropGap`, or the stored change snapshot). The Health Check showed none of the three capabilities. The new cards were
checked at 1280 and 390 px wide, with no overflow.

## Portal script syntax guard (owner approval 31 Dec, 21:31)

`platform/tests/static.test.mjs` has a new check, G10. Every script in `public/js` (8 files) must parse as the classic browser script it
is loaded as. It uses Node's built-in `vm.Script`, which compiles a script without running it, so there is no new dependency and no
extra test stage; it runs in the existing static suite.

Evidence (local):
- With the code as committed, the suite passed 12/12.
- With the earlier defect put back into `results.js` (the template closed one line early), G10 failed with
  "results.js: Unexpected identifier '$'".
- After restoring the file (git shows no difference), the suite passed 12/12 again.

It catches a syntax error that would stop a portal script loading. It does not catch runtime errors, or clashes between scripts
loaded on the same page.

Integration note: this adds one check to platform-static (11 to 12), so the baseline guard's expected counts will differ from tag
`platform-tests-approved-9` until a new approved tag is set through the existing process.

## How each one keeps to the brief

- **Rule-based.** No model, no Workers AI and no external AI service is used, and no customer data leaves the portal.
- **No duplicated calculations.**
  - The investigator reads results SCIE has already made.
  - The change explainer compares two stored snapshots and never runs the engine again.
  - The sensitivity checker has every re-assessed decision made by the reseller analysis itself, and uses the analysis's own
    act-by margin for lead times.
- **Restricted fields.** None reads or shows calculated safety stock or reorder points. The change snapshot keeps stock, orders,
  sales, cost and risk level only, and is never sent to the customer.
- **Causes.**
  - The investigator labels each cause as confirmed, a contributing factor or a possible risk.
  - The change explainer shows what the records cannot explain as "other changes in the data", never as a guessed cause.
  - The sensitivity checker gives no range for an assumed lead time: it states the lead time at which the decision would change.
- **Money.** No amount is added to another of a different kind.
- **Placement.** No new customer pages. The explanations sit in the existing report and results areas.

## Paused, and why

Nothing was paused before the scheduled staging run. The branch has its own folder and its own local portal (port 8791). The
staging work uses `development/v0.7` in the main folder. When the scheduled run starts at 00:20 UTC on 1 January, branch work
pauses whenever it would compete for the same resources: staging deploys, GitHub Actions minutes or the browser allowance.

## Remaining

- Staging verification of the three capabilities. This needs the owner's decision to integrate the branch, through the existing
  approval process.
- Manufacturing decisions (materials) in the sensitivity checker: the first version covers bought-in products only.
- The CPU cost on a staging Worker has not been measured. The checks run in the report's browser session, not in the Worker. Locally
  they took under 50 ms each on the fictional businesses.

## Blockers

None for the branch work. The shadow-behaviour review cannot start until suitable real customer data exists.

## 1 January 2027: targeted checks, materials, combined checks (after the staging run)

All of this is **local evidence only**: unit checks, the platform suites run locally and a local portal seeded from clean. None of
it has been on staging.

The branch was brought up to date with `development/v0.7` (commit 79503c3). That includes tonight's file-store fix, which the
staging run proved.

### Root Cause & Consequence Investigator
- New check IV17 covers all four demo businesses. Every confirmed cause, contributing factor and risk is traced to the record it
  names, for every product in its problem:
  - the finding's own items;
  - stock against lead time;
  - no open order;
  - the reorder-point verdict;
  - excess stock;
  - the feasibility rows;
  - the material supplier's record.
- Existing checks still pass:
  - no product appears in two problems;
  - no grand total of different kinds of money;
  - the stock-out exposure equals the exposure summary;
  - sentinel values in every restricted field never reach the output.
- `tests/test-investigate.js`: 29/29.

### Monitor Change Explainer
- The genuine before-and-after check (the pet shop's October and November data, run through SCIE as the portal does) found two
  real problems. Both are fixed:
  - **Deliveries were worked out from stock and sales.** That meant a stock-count error could be read as a delivery. Snapshots now
    keep the units received to date from the customer's purchase-order lines. Deliveries are those recorded receipts (£1,559 across
    9 products, exactly as the purchase-order file shows). A stock count that doesn't match receipts and sales is reported as a data
    question ("Grain-free dog food 12kg −3; check those counts").
    - If the newer purchase-order file doesn't reach back to the last report, deliveries are worked out from stock and sales, and
      the report says so.
  - **In the report build, the snapshot was taken before the reseller analysis**, so stored snapshots had no open orders or
    suppliers. It is now taken last.
- The causes listed now always add up exactly to the change; anything left over is shown as unexplained.
- Each amount is rounded once, so the words always match the figure.
- Confirmed with snapshots made from the real engine results:
  - no restricted fields (sentinel check);
  - the comparison never runs SCIE again.
- `tests/test-change-explain.js`: 45/45.

### Decision-Sensitivity Checker
- Limits confirmed:
  - at most 40 decisions checked;
  - at most 5 reported, with the rest counted;
  - urgent decisions first;
  - every reported change is one SCIE's own analysis makes.
- A lead-time alternative must now differ by 3+ days and 20%+. A single day either way is noise, not a decision change.
- **Manufacturing materials: implemented, reusing SCIE's own MRP results** (no new calculation).
  - An MRP order-by date moves day for day with the lead time.
  - Alternatives come only from a material supplier's measured deliveries (5+), and only where the material's own lead time is
    not measured.
  - An assumed lead time gets the exact point where the decision changes.
  - Verified against the MRP recalculated with the other lead time:
    - all 36 expected changes found;
    - the assumed-lead-time threshold exact to the day.
  - Materials are checked only for packages that include materials (Manufacturing Diagnostic and Quarterly Manufacturing Review).
    Material decisions are removed from Stock packages as a second safeguard.
- On the demo manufacturer's data, 40 material decisions were checked and none can change. Its measured lead times don't differ
  materially from those SCIE used.
- `tests/test-sensitivity.js`: 26/26.

### CI coverage
The three capabilities' tests were engine test files that CI doesn't run. A new platform suite, `tests/investigations.test.mjs`,
runs them: 100 checks in one suite. At integration this adds one suite and 100 checks to the platform counts, on top of the static
check G10. The baseline guard's expected counts therefore change, and a new approved tag is needed through the normal process.

### Combined checks (local)
- All platform suites on the branch: 38 suites, 911 passed, 0 failed, before the new suite was added (static 12/12, results-access
  11/11, report 74/74).
- Local portal seeded from clean: 38/38. This covers registration, release gates, packages, vouchers, isolation and the
  restricted-string scan.
- Per ready-made guest, the portal results, every allowed area (Excel included), report history and the PDF text were checked:

| Report | Why these problems | How sure | Why it changed |
| --- | --- | --- | --- |
| Free Health Check | no | no | no |
| Stock Diagnostic | yes | yes | no |
| Manufacturing Diagnostic | yes | yes (40 material decisions checked) | no |
| Monitor | yes | yes | yes |
| Quarterly Stock Review | yes | yes | yes |

- In every report:
  - nothing restricted appeared;
  - no area outside the package opened;
  - the portal and PDF tell the same story.
- The cards were checked at 1280 and 390 px wide, with no overflow.

### Still outstanding
- Staging verification of the three capabilities, after a separate integration decision.
- Supplier-level lead-time evidence is an average across a supplier's products. It is used only for a product or material whose
  own lead time isn't measured.

## 1 January 2027 (morning): integration, staging and portal work

### Integration (owner approval, 1 Jan 03:49)
- `feature/scie-investigations` merged into `development/v0.7` (6764103).
- Accepted counts recorded, pending the owner's tags:
  - platform-static 12;
  - the new investigations suite 100;
  - engine test-a1-static 53 (one per-file check for each of the three new modules).
- The engine static check found the three modules using the engine-state name `R`; they now use `RES` (6fa3505).

### CI
On the merged portal code (c73f649):
- Platform tests: 40 suites, 1,055 passed, 0 failed.
- Platform guard: 0 failed, 2 pending.
- v0.7 engine tests: 85 passed, 0 failed.
- Engine guard: pending test-a1-static 50 → 53.

### Staging: actual results
- **Journey on a616a9b: 27 of 28 passed.** The check that failed (I6) was too strict. It required an investigation even though the journey's garden centre has no urgent problems. The Diagnostic correctly showed the decision check in the portal and PDF. The Monitor refresh showed "why it changed" in the portal and PDF. The Free Health Check showed neither, and nothing restricted appeared anywhere. I6 now requires the investigation only when the report has urgent stock or cash problems; it has not been re-run yet.
- **Rebuild of the Stock and Manufacturing demonstrations (4442ab7): 31 passed, 0 failed before the run was stopped.**
  - S3b passed for both Stock Diagnostics and both Manufacturing Diagnostics: investigation and decision check in portal and PDF, materials included.
  - Fresh journeys passed for the Health Check, Stock and Manufacturing.
  - The run stalled at the Monitor fresh journey because Cloudflare's daily browser allowance had run out, and was cancelled.
- **The seed now hands over the encrypted passwords and vouchers straight after S1 and S5.** A stopped run had left the guests' new passwords undelivered. Rehearsed locally (38/38); recovered on staging (run 53095431761, stopped after S6). The private register was rebuilt at 05:42 UTC and sent.
- Staging now runs the merged portal work (4295090).

### Still to prove on staging (scheduled for 2 Jan, 00:20 UTC, after the browser allowance resets)
- The journey with I6 (conditional) and I7 (PDF fonts TrueType only).
- A rebuild of the Monitor and Quarterly demonstrations.
- S7–S12 of the demo seed.
