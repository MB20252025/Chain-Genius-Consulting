# Retirement of the six historical comparison portions, and the full-tier browser test in CI (21 Dec 2026)

Owner approval, 21 Dec 2026 06:22, verbatim:

- "approve retirement of the six historical comparison portions only. Keep all current-behaviour tests and document exactly what has been retired."
- "approve enabling the full-tier browser test in GitHub CI. Do not weaken existing assertions or alter the approved baseline without documenting the change."

Background and the search for the missing trees: `stage3-design/stage3b-readiness/HISTORICAL-TESTS-DISPOSITION.md` (22 Nov 2026).

## What is retired

These are taken out of the active process. They are not run, and they are not counted as coverage. Every test file stays in the repository unchanged, with its original pass evidence from 9 Nov 2026 (`logs/regression-final-20261109T2300Z.log`). Registry entries keep their name, file, type, blocker or condition, and `full` count, and gain a `retired` record.

| Ref | Registry entry | Registry status | Retired portion | Checks retired | Current behaviour still verified (unchanged, still run) |
|---|---|---|---|---|---|
| H1 | `test-fglt-note` | BLOCKED → RETIRED | Comparison with the v0.6 Phase 2 source tree | 105 (whole file) | `test-h1-fglt-note-current` (3); golden snapshots |
| H2 | `test-forecast-conf` | BLOCKED → RETIRED | Comparison with the v0.6 Phase 3 tree | 206 (whole file) | `test-h2-forecast-conf-current` (5), `test-h2-level-shift-spec` (12) |
| H3 | `test-supplier-eligibility` | BLOCKED → RETIRED | K1–K2, comparison with the Phase 3 tree. The file as a whole needs the tree, so the whole entry is retired | 2 comparison sections (file total 301) | `test-h3-supplier-eligibility-current` (299: sections A–J) |
| H4 | `phase2-comparison` (`run-regression.sh`) | BLOCKED → RETIRED | Whole-engine comparison with tag `v0.6-candidate-4-phase2` | the whole procedure | golden snapshot and confidence snapshot tests |
| H5 | `test-phase1` | REDUCED → PARTLY-RETIRED | Items 1d (same 17 tab names as candidate 3, 4 checks) and 1e (10 tabs rendered byte for byte as candidate 3, 4 workbooks × 10 = 40 checks) | 44 | the other 57 checks of the same file |
| H6 | `test-uom` | REDUCED → PARTLY-RETIRED | Comparison with Phase 1 final | 54 | the other 110 checks of the same file |

H5 and H6 run as before: the same file, the same condition (`C3_TREE` / `P1_TREE` unset), and the same accepted count (57 and 110). They now report PASS, naming the retired checks, instead of REDUCED. If the tree is supplied, the full file still runs and must meet its full count (101 / 164), exactly as before.

**Not retired:** every current-behaviour test, every accepted count, every protected checksum line, and the golden and confidence snapshots. No assertion in any test file was changed. No accepted or full count was lowered.

## Runner change (`run-all.sh`, needs the new approved tag)

- **New status RETIRED:** the test is not run. The row reads `RETIRED`, with the date, the approval, what was retired, and what still verifies the behaviour.
- **New registry status PARTLY-RETIRED:** the entry is validated exactly as REDUCED (same condition, same counts, same failure rules), and reports PASS with "N historical-comparison checks RETIRED".
- **The summary line** now counts RETIRED. A new line lists the retired tests and checks, and says they are not counted as coverage.
- Nothing else changed in the runner (diff: 37 lines, all for these two statuses).

## Full-tier browser test in CI (`test-paging-chrome`)

- **Workflow:** `.github/workflows/v07-full-weekly.yml` gains step 3b. It installs Playwright 1.63.0 and its Chromium outside the repository, as the 21 Nov 2026 environment record `PLAYWRIGHT-ENVIRONMENT.md` describes.
- **Registry:** BLOCKED → normal, accepted 59, the historical count. The blocker field is kept for the record.
- **Test:** the file `test-paging-chrome.js` is unchanged.
- **Packages:** `package.json` and `package-lock.json` are unchanged. Playwright is not added to the recorded environment packages, so the fast tier needs nothing new.

## Guard result before the new tag (tag v0.7-tests-approved-14)

```
FAIL: run-all.sh: CHANGED since the approved baseline (needs approval)
PENDING: test-phase1: status improved REDUCED -> PARTLY-RETIRED
PENDING: test-uom: status improved REDUCED -> PARTLY-RETIRED
PENDING: test-fglt-note: status improved BLOCKED -> RETIRED
PENDING: test-forecast-conf: status improved BLOCKED -> RETIRED
PENDING: test-supplier-eligibility: status improved BLOCKED -> RETIRED
PENDING: phase2-comparison: status improved BLOCKED -> RETIRED
PENDING: test-paging-chrome: status improved BLOCKED -> NORMAL
check-control: 11 passed, 1 failed (baseline v0.7-tests-approved-14 = 419cc9b)
```

The tag-14 guard prints "improved" for any change away from BLOCKED or REDUCED. For the six retirements this is its generic wording only: retirement **reduces** what is checked historically, and it is recorded here as a retirement, not an improvement. The FAIL is the expected one: only the owner's new tag approves a runner change.

## Evidence: full tier with the changed runner (21 Dec 2026, throwaway copy of the repository)

The working-tree runner ran with Playwright 1.63.0 and Chromium 1243 available, the pinned test packages, and Python with pandas and openpyxl:

```
PASS: 107 | FAIL: 1 | BLOCKED: 0 | REDUCED: 0 | RETIRED: 4 | ERROR: 0
Tests: 106 passed (+ pre-flight PASS), of 111 tests.
Checks counted in this run (first zone of each test): 9120
Registered counts: no mismatch
Retired historical comparisons: 4 whole tests (test-fglt-note, test-forecast-conf, test-supplier-eligibility,
  phase2-comparison) and 98 checks in 2 tests (test-phase1, test-uom). Not counted as coverage.
FAIL     check-control   12  11  run-all.sh: CHANGED since the approved baseline (needs approval)   <- expected until tag 15
PASS     test-phase1     57 (full 101)  57   current-behaviour checks 57; 44 historical-comparison checks RETIRED
PASS     test-uom        110 (full 164) 110  current-behaviour checks 110; 54 historical-comparison checks RETIRED
PASS     test-h1-fglt-note-current 3 · test-h2-forecast-conf-current 5 · test-h2-level-shift-spec 12
PASS     test-h3-supplier-eligibility-current 299 · test-paging-chrome 59 · check-protection 525
```

- **Environment:** Node v22.23.5, against a recorded v22.23.4. This is a warning only, and the same as earlier local runs.
- **Still to confirm in CI:** the Playwright install step in GitHub runs for the first time after the owner creates tag 15, because the guard stops the job before any test while it reports the runner change.
