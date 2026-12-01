# Round 8 – Outstanding Issues and Regression Recovery: report

30 Nov 2026 · branch `development/v0.7` · HEAD `deff1c5` (local; remote at `d7ed18a`) · working tree only.
Nothing was committed, pushed, tagged, merged or deployed. All test runs used throwaway copies. All evidence is synthetic.

## 0. Result at a glance

Full tier after recovery (throwaway copy, `fading-stage1/round8/full-tier-recovery.txt`):

| Category | Before (Round 8 final) | After | Tests |
|---|---|---|---|
| **Passed** | 75 (+ pre-flight) | **76 (+ pre-flight)** | +1: `test-paging-chrome` 59/59 |
| **Failed** | 1 | **1** | `check-control`. The cause is known and justified, but only a new tag clears it (§2.1, §10) |
| **Blocked** | 5 | **4** | `test-fglt-note`, `test-forecast-conf`, `test-supplier-eligibility`, `phase2-comparison` |
| **Reduced** | 2 | **2** | `test-phase1` 57/125, `test-uom` 110/164 (122 checks not run) |
| Error | 0 | 0 | |
| Not applicable | 0 | 0 | |

Total: 83 tests. The 76 passes are not "76 of 83 fully covered": 122 checks inside REDUCED tests did not run, and 4 tests are BLOCKED.

All seven remaining non-passes have **one root cause each that is outside my authority or outside this environment**:

- the FAIL needs the owner's Tag-9;
- the six BLOCKED and REDUCED tests need the owner's historical v0.6 source trees, which are not on GitHub.

None of them is unexplained.

> **Update (30 Nov, later):** you supplied the historical ZIPs. See `ROUND8-RECOVERY-HISTORICAL-TREES.md`: `test-supplier-eligibility` now passes 301/301. Three comparisons now run, and all their differences trace to approved v0.7 changes. Candidate 3 and `phase2-comparison` are still outstanding.

## 1. Original issues

1. `check-control` FAIL: 5 approved Tag-8 lines in `checksums.txt` had changed. The message named only 3 of them.
2. BLOCKED:
   - `test-fglt-note`;
   - `test-forecast-conf`;
   - `test-supplier-eligibility`;
   - `phase2-comparison`;
   - `test-paging-chrome`.
3. REDUCED: `test-phase1` (57 of 125), `test-uom` (110 of 164).

## 2. Root causes and resolution

### 2.1 `check-control`: legitimate changes; the fix needs Tag-9

**Why it fails.** The guard compares the working tree with tag `v0.7-tests-approved-8`, which exists on the remote. Five protected test files have changed since that tag. Their approved lines therefore no longer match, and the guard rightly fails.

**Each change was examined by running the Tag-8 version of the file against the current code** (evidence: `fading-stage1/round8/recovery-tag8-versions-on-current-code.txt`). Every Tag-8 failure is the old expectation of a behaviour the owner has since approved. None is a defect:

| # | File | Tag-8 version on current code | Cause (approved change) | Weakening? |
|---|---|---|---|---|
| 1 | `test-import-stage1.js` | 611/616 (1 per zone): items has 3 extra fields `Launch_Month`, `Launch_Expected_Monthly_Demand`, `Launch_Ramp_Profile` | Stage 3C optional Products columns (owner approval 28 Nov 2026) | No. Assertion count 45 → 45. The field list is extended, and every Tag-8 rule is still asserted |
| 2 | `test-import-mapping.js` | 971/976 (1 per zone): "exactly 21 non-money number fields" | The same columns: 22 fields | No. 159 → 159 assertion lines; the accepted count rose from 976 to 981 |
| 3 | `test-import-engine-map.js` | 45 passed, 10 failed per zone: map version EM2, 60 columns, Launch_Month date column | Engine map EM3 with the launch columns (same approval) | No. 54 → 54; every check is kept and updated to EM3 |
| 4 | `test-stage3c-shadow.js` | 21 passed, 3 failed: Occasional ROP, Fading "run down", library segment rule | Occasional revert (owner decision 29 Nov) and Fading Stage 1 shadow (approved 29 Nov) | No. 24 → 27 checks. **The original Fading assertions are kept verbatim** on the `{fadingStage1: false}` branch, and Stage 1 checks were added alongside them |
| 5 | `test-stage3c-profile.js` | 52 passed, 2 failed: the 14,400-series oracle (1,064 differ) and the hand case "3 blanks as zeros" | Round 6 rule (owner instruction 30 Nov): trailing missing months are always unknown | No. 54 → 54; the oracle and the hand case encode the new rule (U 23, 2 zeros, 1 trailing unknown) |

The `accepted-results.json` ratchet also passes against Tag-8: no count was lowered and no status was weakened.

**Why I did not "fix" it in the working tree.** The only ways to turn this FAIL green without a new tag would be:

- reverting approved behaviour, which would change production policy;
- editing the guard or the Tag-8 reference, which would weaken the safeguard;
- re-hashing over the Tag-8 lines, which is the blind checksum update the brief forbids.

The guard is doing its job.

**What I prepared instead:**

- **`ROUND8-RECOVERY-TAG9-SWITCHING.patch`** contains exactly the 3 switching references (`check-control.js` default tag, `accepted-results.json` check-control `tag`, workflow `TAG:`). It also contains the message fix, so the guard lists **every** changed line, not just the first three. That is 8 changed lines in all.
- **A Tag-9 simulation in an isolated scratch repository.** It used a bare remote under `/tmp/t9`. The project remote was not touched, and no real tag exists.
  - The Tag-8 guard reproduces the FAIL.
  - After the switching patch and a scratch tag, the Tag-9 guard gives **12/12 PASS, 0 PENDING**.
- **Protection stays meaningful under Tag-9** (probed in the same scratch repository):

  | Probe | Tag-9 guard result |
  |---|---|
  | Lower an accepted count (missing-data 163 → 160) | **FAIL** "accepted count LOWERED" |
  | Edit 3 protected tests *and* blindly re-hash their lines | **FAIL**, lists all 3 files |
  | Relabel a passing test BLOCKED | **FAIL** "blocker changed; status weakened" |
  | Edit `run-all.sh` | **FAIL** "CHANGED since the approved baseline" |

- **Tag-8 evidence is kept.** The Tag-8 tag is unchanged. The Tag-8 file versions are recoverable from it, and their results against today's code are recorded in the evidence file above.

### 2.2 `test-paging-chrome`: environmental; **resolved**

- **Cause:** environmental. Round 8 tried to install a new Playwright browser, and the download is blocked. In fact, this environment already has **Playwright 1.63.0** (`/opt/node-tools/node_modules`) and its matching browser, **Chrome for Testing 153.0.8010.12** (`/opt/pw-browsers/chromium-1243`). The runner's `NODE_PATH` simply did not include that module folder.
- **Correction:** no test change. The full tier was run with `NODE_PATH=/home/claude/pindeps/node_modules:/opt/node-tools/node_modules`. The registry entry is now NORMAL, `accepted: 59`. The `blocker` key is kept, because the Tag-8 guard treats any change to it as weakening; it can be dropped in the Tag-9 bundle. The guard reports this as PENDING "status improved", which is the owner's acceptance item.
- **Result:** 59/59 in the full tier.
- **What this is and isn't:** an automated, headless desktop Chrome with phone-sized viewports (a 1,500-item workbook). **It is not a test on a physical Android device.** A manual check on your Android phone in Chrome is still the genuine device test.
- **Note:** because the entry is now NORMAL, running the full tier *without* that `NODE_PATH` will FAIL this test rather than skip it. That is deliberate: a missing browser should be visible.

### 2.3 Four BLOCKED and two REDUCED: missing historical source trees (external)

Every one of these compares today's engine with a **v0.6-era source tree**:

| Test | Needs | Source |
|---|---|---|
| `test-fglt-note` (all of it) | Phase 2 tree at `PHASE2` | repo `inventory-intelligence-engine-c4-phase2`, tag `v0.6-candidate-4-phase2` (`f663295…`), or its ZIP (sha256 `8e939511…`) |
| `test-forecast-conf` (all) | Phase 3 tree via `P3_TREE` or `/home/claude/p3tree.txt` | repo `inventory-intelligence-engine-c4-phase3` (named in `verify-protected.sh`) or its ZIP |
| `test-supplier-eligibility` | the same Phase 3 tree. The file reads it before its first output, so no partial count is possible without editing a protected test | as above |
| `phase2-comparison` (`run-regression.sh`) | git tags `c4-base`, `v0.6-candidate-4-phase2`, `v0.6-candidate-4-phase1-final` | the c4 repositories |
| `test-phase1` (68 checks) | `C3_TREE` (candidate 3) | tag `v0.6-candidate-3` (`5a376d8…`) or ZIP `0630f061…` |
| `test-uom` (54 checks) | `P1_TREE` (phase 1 final) | tag `v0.6-candidate-4-phase1-final` (`7664564…`) or ZIP `e599240a…` |

**What I tried:**

- fetching each commit from GitHub by short and full hash (refused: "not our ref"; these commits were never pushed);
- searching this machine: all 42 `app.js` copies are post-v0.6, there are no candidate ZIPs, and `/mnt/user-data/outputs` is empty.

**Why I did not work around it:**

- Rebuilding these trees from memory or from later code would be fabricated evidence.
- Rewriting the tests to skip the comparisons would weaken their assertions.
- Relabelling them (for example BLOCKED → REDUCED) is flagged as weakening by the guard, and rightly so.

So they stay BLOCKED and REDUCED, honestly labelled. **Classification:** infrastructural/data (the historical artefacts are not in any location reachable here). They are not defects.

**What would clear them:** upload the four candidate ZIPs listed in `tests/PROTECTED-VERSIONS.txt` plus the c4-phase3 ZIP, or push those repositories and tags. I would then:

1. verify each ZIP against its recorded SHA-256 prefix;
2. unpack each outside the repository;
3. set `PHASE2`, `P3_TREE`, `C3_TREE` and `P1_TREE`;
4. run all six.

This is about 20 minutes. The protected snapshot hashes (`7f38bc56…`) can also be checked with `verify-protected.sh`.

## 3. Exact files changed in this round

| File | Change |
|---|---|
| `tests/accepted-results.json` | the `test-paging-chrome` entry only: `status` removed, `accepted: 59` added, reason updated (old reason kept inside it); `blocker` unchanged |
| `stage3c/phase2/ROUND8-RECOVERY-TAG9-SWITCHING.patch` | new; **not applied** |
| `stage3c/phase2/ROUND8-RECOVERY-REPORT.md` | new (this file) |
| `stage3c/phase2/fading-stage1/round8/full-tier-recovery.txt` | new evidence |
| `stage3c/phase2/fading-stage1/round8/recovery-tag8-versions-on-current-code.txt` | new evidence |
| `stage3c/phase2/fading-stage1/round8/recovery-verification-reruns.txt` | new evidence |
| `tests/V07-TEST-RECORD.md` | a Round 8 recovery section is appended |

No engine, UI, forecasting, test, runner, guard, checksum or workflow file was changed in this round.

## 4. Changes

The only behavioural change is in test bookkeeping: `test-paging-chrome` now runs in the full tier. Production behaviour is unchanged (proved in §6).

## 5. Tests added or modified

None added or modified. One registry entry was changed (above). No assertion was removed or relaxed.

## 6. Final regression and independent verification

| Run | Result |
|---|---|
| Full tier | **76 passed (+ pre-flight) of 83; FAIL 1, BLOCKED 4, REDUCED 2, ERROR 0**; 8,081 checks counted |
| `check-protection` | **494/494** |
| `check-control` (Tag-8 guard) | 11 passed, 1 failed (the 5 lines in §2.1); 36 PENDING lines for owner acceptance |
| History V2 | **59/59** in UTC, Europe/London, America/Los_Angeles, Pacific/Kiritimati. This includes the Tag-8 engine refusing a V2 file, and V1 recovery copies being valid |
| Missing-data rule | 163/163 in the same 4 zones |
| Replay v4, 30 and 60 days | byte-identical rerun (reproducible); v3-vs-v4 comparisons byte-identical |
| T1–T4 v3 replays (own and common opening, 30 and 60 days) | all 4 byte-identical to the recorded results |
| T5 detection | byte-identical to the accepted Round 6 set (22/22) |
| T6 (RUN=1, against Tag-7) | 25 of 25 workbooks identical |
| T7 self-test | identical to the v3.3 record except one hash field. The v3.3 record names the `engine-api.js` hash before the Round 8 History V2 summary fix, so the difference is expected; every finding is identical |
| Unintended change | since the Round 8 final full tier, only `accepted-results.json` and documents changed; the throwaway runs left no changes |

**One run needed explaining.** History V2 showed 55 passed, 1 failed in a copy made *without* git history. The test reads Tag-8 from git, so it correctly fails rather than silently skipping. In a git-backed copy, the result is 59/59. This is environmental, not a regression.

## 7. Protection results

- `check-protection` 494/494.
- The protection floor is unchanged.
- Fading is shadow-only.
- Option C is kept.
- There is no three-month hold and no delayed entry.
- Missing months are unknown.
- Status imports are all-or-nothing, and the hash chain is verified.
- T1–T6 accepted results are unchanged and T7 findings are preserved.
- No historical result was rewritten. Synthetic and genuine evidence remain separate; no genuine data was used.

## 8. Replay comparisons

Replay V4 remains the method. Its reruns, and the comparisons with v3, are byte-identical to Round 8 (§6). Nothing in the replay code changed.

## 9. Limitations

- **`check-control`** stays FAIL until you create Tag-9. I cannot create or move tags.
- **Six tests** need historical source trees that are not available here (§2.3).
- **`test-paging-chrome`** is automated headless Chrome, not a device test. No Android or real-data testing has been done.
- **CI** runs only `--fast`, so it never runs `test-paging-chrome`. The GitHub runner would also need Playwright 1.63 and its browser before that test could run there.
- **Real-world validation:** T7 is still unrun on a genuine customer workbook.

## 10. Decisions needing your approval

1. **Tag-9.** Do you accept the 5 changed approved lines (§2.1) and the 36 PENDING items (new tests, raised counts, `test-paging-chrome` BLOCKED → NORMAL)? If so:
   1. apply `ROUND8-RECOVERY-TAG9-SWITCHING.patch`;
   2. commit and push;
   3. you create `v0.7-tests-approved-9` on that exact commit, as in the Tag-8 procedure.

   This clears the only FAIL.
2. **Historical trees.** Will you supply the candidate ZIPs or repositories (§2.3)? Or would you prefer to formally retire those six comparisons as permanently unavailable? Retiring them would be a registry decision that only you can make.
3. **Commit.** Do you approve committing the working tree (Round 8 plus this recovery)? Nothing has been committed.
