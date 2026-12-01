# Round 8 – Final Historical Test Recovery and Registry Corrections: report

30 Nov 2026 · branch `development/v0.7` · HEAD `deff1c5` (local; remote `d7ed18a`) · working tree only.

Nothing was committed, pushed, tagged, merged, deployed or published. The real repository's history and tags are untouched. All test runs used throwaway copies. All evidence is synthetic, and no customer data was used. The verified historical trees are unpacked outside the repository (`/home/claude/hist/`).

Evidence folder: `fading-stage1/round8/historical/`.

## 1. Result at a glance

**Final full tier, with every verified historical tree supplied** (`historical/full-tier-final-recovery.txt`): **83 tests passed (+ pre-flight) of 85. FAIL 1 (`check-control`), BLOCKED 1 (`phase2-comparison`), REDUCED 0, ERROR 0.** 8,848 checks counted, no registered-count mismatch, and 6 BLOCKED/REDUCED tests ran completely.

| Item | Before this round | After |
|---|---|---|
| `test-phase1` | REDUCED, registry "57 of 125" | **PASS 101/101**, a complete run; registry full count corrected to 101 |
| `test-uom` | FAIL 145/164 (19 failures) | **PASS 164/164** |
| `test-fglt-note` | ERROR (stopped on the corrupt fixture) | **PASS 105/105** |
| `test-forecast-conf` | ERROR (same) | **PASS 206/206** |
| `test-supplier-eligibility` | PASS 301/301 | PASS 301/301 (registry entry back to its Tag-8 form, plus a full count) |
| `test-paging-chrome` | PASS 59/59 | PASS 59/59 (registry entry back to its Tag-8 form, plus a full count) |
| `phase2-comparison` | BLOCKED | **Run in a separate scratch repository**: only the approved N1 wording differs (§5). It stays BLOCKED in the registry |
| `check-control` | FAIL | **FAIL**: known and justified; only Tag-9 clears it (§8) |

**Where the trees are not available (CI, and any machine without the ZIPs),** the fast tier gives 56 of 57 tests passed (+ pre-flight) (`historical/fast-tier-no-trees.txt`). The one failure is `check-control`. The historical tests honestly report BLOCKED or REDUCED there, and the runner now gives the true figure: "98 checks not running", where earlier reports said 122.

## 2. Root causes resolved

| # | Problem | Root cause | Resolution |
|---|---|---|---|
| 1 | `test-phase1` "57 of 125" | Registry recording error: 125 was the Phase 3 count. Phase 3B excluded 6 supplier screens by design (4 workbooks × 6 = 24 checks). The v0.6 final record says "test-phase1: 101 passed" | `full` corrected to 101 (owner-approved, item 1) |
| 2 | `test-fglt-note` and `test-forecast-conf` stopped with ERROR | They read every `.xlsx` under `fixtures/`, and Tag-5 added the deliberately corrupt importer fault F19 | Both now **name** the 17 v0.6 fixtures they were written for. F19 stays covered by `test-import-mapping.js` (FILE_UNREADABLE), which is unchanged; a new check (F4) guards this |
| 3 | 19 `test-uom` failures, 12 `test-phase1` failures, and the `test-fglt-note` C1/C2/C3 failures | These "nothing else changed" comparisons predate approved v0.7 changes (X1, Tag-6 B1, N1, DR-4, F-A2) | The approved differences are listed **exactly**, item by item, in `tests/historical-approved-differences.js`. Everything else is still compared exactly (§3) |
| 4 | `forecast-gaps` failed in `test-forecast-conf` | A post-v0.6 fixture about missing months, where gap-aware forecasting (X1 WP6) legitimately differs from Phase 3 | Not in the named v0.6 set; it is covered by the X1 and Stage 3B gap tests |
| 5 | The runner did not check that a full count was real | The guard ratchets accepted counts but never verified `full` | New runner validation, with its own test (§6) |
| 6 | Three Stage 3B subset tests (H1/H2) stopped when the historical files changed | They pin each file's SHA-256 and line numbers, by design | The two edited files keep their original line layout. The subsets were re-pinned, and only the expected text of the changed lines was updated (§3.5) |

## 3. The historical comparison tests

**Principle.** Each test keeps its original purpose: "this phase changed X, and nothing else", compared with the protected candidate. Every approved v0.7 change is named with its approval. A check passes only if the difference is exactly the approved one.

### 3.1 Shared definition: `tests/historical-approved-differences.js` (new, protected)

**Fixtures.** The 17 v0.6 workbooks. These were unchanged from v0.6 to Tag-4, when all four tests passed in full.

**New result fields.** Each item must gain **exactly** these fields; this is checked per item:
- finished goods (11): `assess costZero gap hc na naD naP naR naSS naWhy uncomm`;
- raw materials (13): `assess bomInc costZero hc mPart na naD naP naR naSS naWhy uncomm useNA`.

They come from X1 (`a4e05e8`, accepted 21 Nov) and, for `uncomm`, Tag-6 B1. Every field that existed before must keep its value.

**Export columns.** `ENG_FG` and `ENG_RM` gain exactly `Usable`, `Uncommitted` (Tag-6 B1), `Assessment` and `AssessmentReason` (X1 option (a)). The original columns keep their order and values.

**Screens, reversed exactly.** Today's screen is converted back to the old layout, and the result must be **byte-identical** to the old screen:
- **Production feasibility (N1, Tag-6 R-09):** "No delay if ordered today (arrives ~N d before start)" is turned back into "Likely: ~-N d", with the same N.
- **Excess & dead stock (Tag-6 B1, Option C view):** the old summary line and Qty column are rebuilt from the KPI boxes and the "Physical" figure. Every row must also obey Uncommitted = max(Physical, Usable) − Allocated.
- **MRP (X1):** exactly one blank line from an empty notice slot is removed; the visible text is identical.

**Willow only** (X1 Appendix C issue 20, "raw-material usage summed parents by row position, not by month"; predicted in `X1-TASK3-REPORT.md`; Tag-6 A5):
- **Values:** the 12 materials `ing 001 002 004 005 006 009 011 013 015 017 018 020` may change. Outside them, only the ABC cumulative share (a running share of the total) and `WF-I957`'s trend (one of the 6 gap products) may change. Totals must be identical, and the approved change must actually be present.
- **Independent confirmation:** the 12 are exactly the multi-parent materials of the 6 products with internal gaps. `ing 021`, the 13th material of those products, has a single parent, so a row-position shift cannot affect it. It is unchanged, as expected.
- **Data quality:** exactly 5 findings leave and 5 arrive, identical against both Phase 1 final and Phase 2. They come from Phase 3 item 2, DR-4 (owner decision A4) and F-A2 (B3).
- **Screens:** the 6 screens that show those values (Health, Materials, MRP, Excess, Reorder policy, Demand forecast) are checked through their values; every other Willow screen must be identical.

### 3.2 The 19 `test-uom` failures, individually

Every one compares today's engine with the Phase 1 final tree. "Common columns identical" was checked **cell by cell**.

| # | Check | Cause | Approved? |
|---|---|---|---|
| 1 | U11 Northstar export | `ENG_FG`/`ENG_RM` +4 columns; every original cell identical | Yes (B1, X1) |
| 2 | U11 `scenario-allfuture` export | same | Yes |
| 3 | U11 `scenario-nohist` export | same | Yes |
| 4 | U11 `scenario-nopo` export | same | Yes |
| 5 | U11 `scenario-s0` export | same | Yes |
| 6 | U11 `scenario-three` export | same | Yes |
| 7 | U11 `scenario-unknown` export | same | Yes |
| 8 | U11 `scenario-combined` export | same | Yes |
| 9 | U11 `scenario-dupexact` export | same | Yes |
| 10 | U11 `scenario-dupkey` export | same | Yes |
| 11 | U11 `scenario-multiline` export | same | Yes |
| 12 | U11 `scenario-overrec` export | same | Yes |
| 13 | U11 `scenario-overshort` export | same | Yes |
| 14 | U11 `scenario-partial` export | same | Yes |
| 15 | U11 `scenario-posupconflict` export | same | Yes |
| 16 | U11 `scenario-splitline` export | same | Yes |
| 17 | U11 Willow calculations | cover and related values on the 12 issue-20 materials only | Yes (X1 issue 20) |
| 18 | U11 Willow data quality | exactly the 5 out and 5 in listed above | Yes (Phase 3 item 2, DR-4/A4, F-A2) |
| 19 | U11 Willow export | +4 columns; `ENG_RM` changes only on the 12 materials and ABC cum%; `ENG_Forecast` changes only for `WF-F355` and `WF-N525` (gap products, X1 WP6); `ENG_DataQuality` follows #18 | Yes |

**No genuine defect was found.**

### 3.3 The 12 `test-phase1` differences (item 1e)

The 12 failing checks are 3 screens × 4 workbooks: Northstar, `overshort`, `combined` and `multiline`.

| Screen | Change | Approval |
|---|---|---|
| Production feasibility | "Likely: ~-6d" → "No delay if ordered today (arrives ~6d before start)" (same N) | N1, Stage 3 (`0d71aab`), accepted at Tag-6 (R-09) |
| Excess & dead stock | summary line → 4 KPI boxes; Qty → Uncommitted + "Physical · Allocated · Usable" | Tag-6 B1 (Option C view) |
| MRP | one extra blank line in the markup; the visible text is identical | X1 (`a4e05e8`) |

After exact reversal, all 12 render byte-identically to candidate 3: **101/101**. They were not reinterpreted as passes. Each one passes only because the screen has precisely the approved form, and any other change fails (§4).

### 3.4 Per-test changes

- **`test-fglt-note`:** names its fixtures. C1 uses the exact field rules; C3 uses the exact Willow findings; C2 reverses the approved screen changes and requires byte equality. It still has 105 checks, as at v0.6.
- **`test-forecast-conf`:** names its fixtures; the comparison itself is unchanged. 206 checks, as at Tag-4.
- **`test-phase1`:** 1e reverses the three approved screen changes and requires byte equality. 101 checks.
- **`test-uom`:** U11 names its fixtures, requires exactly the 4 added export columns, and applies the exact Willow rules. 164 checks.

### 3.5 Subset tests kept working

`test-h1-fglt-note-current`, `test-h2-forecast-conf-current` and `test-h2-level-shift-spec` run parts of these files where no tree exists. They pin each file's hash and remove fixed line numbers, so they rightly stopped when the files changed.

- The two edited files now keep their **original line layout** (24 and 45 lines).
- Each subset was re-pinned. Only the expected start text of lines whose code changed was updated: 14–16 in `test-fglt-note`, 43 in `test-forecast-conf`.
- The same lines and the same number of checks are removed, so the subsets give 3, 5 and 12 checks, as before.

## 4. Fault detection: the updated tests still catch unexpected changes

Each fault was injected into a throwaway copy of the engine:

| Fault | Result |
|---|---|
| Safety-stock z 1.65 → 1.66 | `test-fglt-note` 68 failures; `test-uom` 17 |
| Short-receipt finding reworded | `test-fglt-note` 32; `test-uom` 16 |
| MRP note text changed by one character | `test-fglt-note` 32; `test-phase1` 4 |
| N1 number off by one | `test-fglt-note` 32; `test-phase1` 4 |
| Forecast bias threshold shifted | `test-forecast-conf` 5 |

The rules themselves are tested without trees in `test-historical-approved-differences.js` (37 checks, in the fast tier and CI). Writing that test exposed a weakness in my first version: the added-field check used the union across items, so one item missing an approved field would have passed. It is now checked per item.

## 5. Phase 2 comparison (reconstructed tags, separate scratch repository)

**Repository.** A fresh, separate repository was used, with no remote. The real repository was not touched, and none of these tags exist in it.

**Tags.** `c4-base` (from candidate 3), `v0.6-candidate-4-phase1-final` and `v0.6-candidate-4-phase2` were created as orphan commits. Each tree is **identical** to the verified ZIP content (file manifests compared). Every commit and tag message says "RECONSTRUCTED … NOT the original commit …", names the ZIP and gives its SHA-256.

**Limitations.**
- The commit IDs, dates, authors and history are not the originals.
- `c4-base` is built from the candidate 3 ZIP. The original was recorded as candidate 3's exact tree except screenshot PNGs.
- The ZIPs omit `.git` and `tests/logs/regress-*.json`.
- The script uses the trees' files only, so none of this affects the result.

**Result** (`run-regression.sh`, unchanged; log in `historical/phase2-comparison/`):
- 45 of 45 test runs exit 0 (22 tests × 2 zones, plus `check-globals`).
- Python verifier 17/17.
- All 16 supplier and edge scenarios PASS.
- Golden v0.5 and v0.6.0: ALL SECTIONS IDENTICAL in 5 zones.
- **Against Phase 2:** one section (`feas`) differs, in 3 rows, all the approved N1 wording with identical numbers. This is the same in all 5 zones.

The script's exit code ignores that line, so it was checked separately; no other difference exists.

The registry entry stays BLOCKED, because the real repository lacks the tags. Its note records this result.

## 6. Runner: registered full-count validation (`tests/run-all.sh`)

**What a "complete run" is.** A run is complete when nothing documented limits it:
- a NORMAL test;
- a REDUCED test whose documented reason does not apply here;
- a BLOCKED test whose blocker is absent here.

**Rules.**
- A complete run must execute exactly the registered full count (passed + failed). Otherwise it fails with "REGISTERED FULL COUNT MISMATCH", naming the number **missing** or **unexpectedly added**.
- A complete run of a BLOCKED or REDUCED test that passes is reported as PASS "complete run: N of N", with a warning that the registry status itself is unchanged.
- Incomplete runs are judged against the accepted count, as before.
- A summary line lists mismatches, complete runs and incomplete runs.
- NORMAL tests without a full count keep their existing rules.
- The runner never writes the registry, so it cannot lower a count. The Tag-8 guard also rejects a lowered full count (it reported "full count LOWERED 125 -> 101" for the approved correction).

**Test.** `test-runner-fullcount.js` (19 checks) runs the real runner on a temporary registry of dummy tests: added, missing, complete, incomplete, failing plus mismatched, BLOCKED with and without a full count, the summary, and no change to the registry.

## 7. Every file changed in this round

| File | Change |
|---|---|
| `tests/historical-approved-differences.js` | **new**: the exact approved differences and comparison rules |
| `tests/test-historical-approved-differences.js` | **new**: 37 checks |
| `tests/test-runner-fullcount.js` | **new**: 19 checks |
| `tests/test-fglt-note.js`, `test-forecast-conf.js`, `test-phase1.js`, `test-uom.js` | updated (§3.4); protected, re-hashed |
| `tests/test-h1-fglt-note-current.js`, `test-h2-forecast-conf-current.js`, `test-h2-level-shift-spec.js` | re-pinned (§3.5); protected, re-hashed |
| `tests/run-all.sh` | full-count validation (§6); control file |
| `tests/accepted-results.json` | `test-phase1` full 125 → 101; full counts on `test-fglt-note` (105), `test-forecast-conf` (206), `test-supplier-eligibility` (301) and `test-paging-chrome` (59); the last two back to their Tag-8 entries; 2 new tests; `check-protection` 494 → 497; `phase2-comparison` result note; `test-uom` reason |
| `tests/checksums.txt` | 7 lines re-hashed in place (previous hashes kept in the comment), 3 new lines |
| `KNOWN-LIMITATIONS.md`, `stage3-design/tag6/DEFERRED-HISTORICAL-TESTS.md` | dated corrections; the original text is kept |
| `tests/V07-TEST-RECORD.md` | correction and result section appended |
| `stage3c/phase2/ROUND8-RECOVERY-TAG9-SWITCHING.patch` | regenerated against the current tree (8 changed lines); **not applied** |
| `stage3c/phase2/ROUND8-RECOVERY-HISTORICAL-TREES.md` | pointer to this report |
| this report; `fading-stage1/round8/historical/*` (evidence); `tools/round8/hist-diag-*.js` (diagnostics) | new |

**Not changed:**
- the engine, UI and forecasting code (`js/`);
- missing-data rules, History V2 and Replay V4;
- Fading (shadow-only) and the protection floor;
- customer-data safeguards and the CI workflow;
- `check-control.js` and `check-protection.js`;
- `test-import-mapping.js`.

## 8. Protection results

- **`check-protection`:** 497/497.
- **`check-control` (Tag-8 guard):** FAIL, 9 passed and 3 failed. All three are expected and clear only at Tag-9:
  - `run-all.sh` changed (item 4);
  - the `test-phase1` full count was lowered 125 → 101 (item 1, approved);
  - 12 approved checksum lines changed: the 5 from earlier in Round 8, the 4 historical tests and the 3 subset tests.
- **Tag-9 rehearsal** (scratch repository and scratch remote only): the guard gives 12/12 with 0 PENDING. Under Tag-9 these are still rejected:
  - a lowered full count;
  - a lowered accepted count;
  - an edited and blindly re-hashed approved-difference file;
  - a changed runner;
  - a loosened `reduced_condition`.

  `check-protection` catches an edited protected file whose checksum line was not updated.

## 9. Other regression

| Check | Result |
|---|---|
| History V2 | 59/59 in UTC, London, Los Angeles and Kiritimati (V1 compatibility and integrity included) |
| Missing-data rule | 163/163 in the same 4 zones |
| Replay V4, 30 and 60 days | byte-identical to the Round 8 record; v3-vs-v4 comparisons byte-identical |
| T1–T4 v3 replays (common and own opening, 30 and 60 days) | all 4 byte-identical to their accepted records (`round4/impl-replay-opening-approved-lt30/60.json`, `impl-replay-lt30/60.json`) |
| T5 detection | byte-identical to the accepted Round 6 set |
| T6 | not rerun in this round: `js/` is unchanged since the Round 8 run (25/25 identical to Tag-7) |
| T7 self-test | identical to the v3.3 record except one field: the `engine-api.js` fingerprint (the record predates the Round 8 History V2 summary fix; current `d45c740c…`); every finding identical |

## 10. Remaining limitations

- **`check-control`** fails until you create Tag-9.
- **`phase2-comparison`** cannot run in the real repository without the original tags; its result exists only from the scratch reconstruction (§5).
- **Historical trees.** The historical tests run completely only where the verified trees are present (here: `/home/claude/hist`, `/home/claude/p3tree.txt`). Elsewhere, including CI, they report BLOCKED/REDUCED. The ZIPs live only in your old chat and your downloads.
- **`test-paging-chrome`** is headless Chrome, not a physical Android device.
- **Approval wording.** N1, DR-4 and the Tag-6 approvals are cited from the repository's own records; I relied on those records' wording.

## 11. Decisions needing your approval

1. **Tag-9.** Accept the changed lines and PENDING items above. Then apply `ROUND8-RECOVERY-TAG9-SWITCHING.patch`, commit and push, and create `v0.7-tests-approved-9` on that commit. This clears the only FAIL.
2. **Commit** the working tree (Round 8, the recovery, and this round).
3. **Optional: keep the verified ZIPs as release attachments,** so the historical comparisons can be repeated. This publishes the files, so it is your decision.
