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
