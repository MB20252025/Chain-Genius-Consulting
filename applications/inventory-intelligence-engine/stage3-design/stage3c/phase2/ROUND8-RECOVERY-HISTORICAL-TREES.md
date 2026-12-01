# Round 8 recovery, part 2: the historical v0.6 comparisons (30 Nov 2026)

> **Superseded later on 30 Nov 2026** by `ROUND8-FINAL-HISTORICAL-RECOVERY.md` (owner authorisation "Round 8 – Final Historical
> Test Recovery and Registry Corrections"). The failures below were resolved there by naming fixtures and listing approved
> differences exactly; `test-phase1`'s full count is 101, not 125. This report is kept unchanged as evidence.

Working tree on `deff1c5`. Nothing was committed, pushed or tagged. The historical trees are unpacked **outside** the repository
(`/home/claude/hist/`), and nothing from them entered the repository. All runs used throwaway copies. Evidence is in
`fading-stage1/round8/historical/`, and the diagnostic scripts are `tools/round8/hist-diag-*.js` (diagnostics, not tests).

## 1. ZIPs recovered and verified

| ZIP (as uploaded) | SHA-256 | Recorded value | Result |
|---|---|---|---|
| `…v0.6-candidate-4-phase1-final.zip` | `e599240a8cdba81a8fae1e5a54e0463c…` | `e599240a8cdba81a8fae1e5a` (`PROTECTED-VERSIONS.txt`) | **match** |
| `…v0.6-candidate-4-phase2.zip` | `8e9395112e171d31a9f169106681b7f8…` | `8e9395112e171d31a9f16910` (`PROTECTED-VERSIONS.txt`) | **match** |
| `…v0_6-candidate-4-phase3.zip` | `3049fe1f7b484a55500600b7876a476521f91484511b9b11b4f3a5fbb2819c98` | the same full hash (Phase 3 delivery, 9 Nov) | **match** |
| `…v0_6-candidate-4-final.zip` | `cdb1bc99…` | no recorded ZIP hash | not needed by any test. Its 8 application files are byte-identical to release tag `v0.6` |
| `…v0.6-candidate-3_2.zip` (supplied 16:54) | `0630f061d20f4f9b947e858679d088e7b464ba24899275f4c503214eaaadf3a4` | `0630f061d20f4f9b947e8586` | **match** |

Nothing was recreated or substituted.

The repository history does contain one ZIP: `inventory-intelligence-engine.zip`, uploaded and deleted on 5 Nov. Its fingerprint, `4893f360…`, matches none of the recorded values, so it was not used.

## 2. Results with the verified trees

| Test | Before | Now (trees supplied) | Category |
|---|---|---|---|
| `test-supplier-eligibility` | BLOCKED | **PASS 301/301** (2 zones) | resolved; registry NORMAL, accepted 301 (PENDING "status improved") |
| `test-forecast-conf` | BLOCKED | **ERROR**: stops on a deliberately corrupt fixture | runs; see §3 |
| `test-fglt-note` | BLOCKED | **ERROR**: same stop | runs; see §3 |
| `test-uom` | REDUCED 110/164 | **FAIL 145/164** (all 164 checks run) | runs; see §3 |
| `test-phase1` | REDUCED 57/125 | **FAIL 89/101** with C3_TREE (all checks run); REDUCED 57 without it | runs; see §6 |
| `phase2-comparison` | BLOCKED | BLOCKED (unchanged) | needs git tags (and candidate 3); see §5 |

Full tier with the trees supplied (`historical/full-tier-with-historical-trees.txt`): **77 tests passed (+ pre-flight) of 83; FAIL 2
(`check-control`, `test-uom`), ERROR 2 (`test-fglt-note`, `test-forecast-conf`), BLOCKED 1, REDUCED 1**; check-protection 494/494.
Without the trees set, the four comparisons report BLOCKED/REDUCED as before.

## 3. Why three comparisons now fail: approved v0.7 changes, not defects

These tests were written in v0.6 to prove "this phase changed X **and nothing else**" relative to the previous candidate. They are
now run against the v0.7 engine, which has had many approved changes since.

**Every accepted baseline was run with the same trees** (`historical/baselines-v06-to-tag8.txt`). At v0.6 and Tags 1–4, all four
tests pass in full (uom 164, forecast-conf 206, fglt-note 105, supplier-eligibility 301). The differences begin at Tag-5 and Tag-6.
Each one is traced to a commit and an approval (`historical/commit-attribution.txt`):

| Difference | Introduced by | Approval record |
|---|---|---|
| fglt-note and forecast-conf **stop** on `fixtures/import-v1/faults/F19-corrupt-xlsx/items.xlsx` | Tag-5: a deliberately corrupt workbook for the importer's fault tests. These two old tests read every `.xlsx` under `fixtures/` | Tag-5 (Universal Import Stage 1–2) |
| New result fields (`hc`, `na…`, `assess`, `uncomm` …) and export columns `Assessment`, `AssessmentReason` | `a4e05e8` X1 numeric integrity | X1, accepted 21 Nov (`X1-CHANGE-RECORD.md`, owner option (a)); Tag-6 B3/B4 |
| Export columns `Usable`, `Uncommitted`; Excess screen shows four stock quantities | `d3baf89` Tag-6 B1 / Stage 3 Round 2 | Tag-6 B1 |
| Production feasibility wording: "No delay if ordered today (arrives ~N d before start)" replaces "Likely: ~-N d" | Stage 3 (`0d71aab`), N1 | Stage 3 record; accepted at Tag-6 |
| Willow: 12 raw materials change usage (and the values that follow from usage) | `a4e05e8`, X1 issue 20 calendar alignment | predicted in `X1-TASK3-REPORT.md`; Tag-6 A5 |
| Willow data quality: over-production warning added; 19 → 11 short POs; no "Inconsistent PO dates" | Stage 3 F-A2, DR-4 | `STAGE3-CHANGE-REGISTER.md` F-A2 (KEEP); `IMPORT-V1-DIFFERENCE-REGISTER.md` DR-4; Tag-6 B3 |
| `forecast-gaps` fixture: 2 products with missing months forecast differently | fixture added 24 Nov (`6a112cd`); gap-aware forecasting (X1 WP6 and later gap rules) | X1 WP6; Stage 3B Phase 3 rules |
| MRP screen: markup only (one whitespace line); the visible text is identical | `a4e05e8` | (no behaviour change) |

**The key evidence:**

- **Values.** On 16 of the 17 fixtures these tests were written for, every calculated value the old engine produced is identical today. The only difference is newly added fields (`values-phase2-vs-now-17-fixtures.txt`).
- **Exports.** In every export column the two versions share, the values are identical, except for Willow (`export-phase1final-vs-now.txt`).
- **Original fixture set.** With its original fixture set, `test-forecast-conf` passes **206/206** on today's engine (marked DIAGNOSTIC; this is not a registry result).

**No unexplained difference was found.** The supplier-eligibility rules, the forecast-confidence rule and the UOM rules these tests
were built for still pass every check that is specific to them.

## 4. What I did not do

I did not edit the protected tests, which would mean changing their expected results. I did not exclude fixtures in the registry, and I did not mark the failures as passes.

Making these comparisons meaningful again is a test change that needs your approval. Two possible approaches:

- **(a) Scope the old tests to their purpose.** They would read only the fixtures they were written for (the Tag-4 set), and compare only the fields and columns the old version had. The approved later differences would be listed explicitly, Willow included, so any *other* difference still fails.
- **(b) Retire the "nothing else changed" parts as historical.** They proved their point at v0.6 (green at Tags 1–4, recorded above). The rule-specific checks would be kept.

I recommend (a): it keeps the most protection.

## 5. Still outstanding

- **`test-phase1` (68 checks)** needs `inventory-intelligence-engine-v0.6-candidate-3.zip` (expected SHA-256 `0630f061d20f4f9b947e8586…`). It is in the same chat as the others: https://claude.ai/chat/56a74ac7-2245-4fd6-9fff-b37d7df7be1b
- **`phase2-comparison`** needs git tags `c4-base`, `v0.6-candidate-4-phase1-final` and `v0.6-candidate-4-phase2`. ZIPs contain no git history. Running it means creating those tag names over the verified ZIP contents in a throwaway repository outside the project. The files would be exact, but the commit IDs would not match. **I have not done this without your approval.** It also needs the candidate 3 ZIP, for `c4-base`.

## 6. Candidate 3 (supplied later the same day)

The ZIP's SHA-256 matches. It is unpacked outside the repository (`/home/claude/hist/c3`).

**Result.** `test-phase1` with `C3_TREE` gives **89 passed, 12 failed** in both UTC and London.

**Each baseline's own complete tree with the same candidate 3 tree:**
- v0.6, Tag-1, Tag-4 and Tag-5: **101 passed, 0 failed**.
- Tag-6 onwards: 89/12.

**The 12 failures** are 4 workbooks × 3 screens, the same approved changes as in §3:
- Production feasibility: the N1 wording;
- Excess & dead stock: the four stock quantities;
- MRP: a markup-only change; the visible text is identical.

**Registry error found: `full: 125` should be 101.**
- 125 was the Phase 3 count. Phase 3B then excluded 6 supplier screens by design, as the test's own comment says.
- The v0.6 final record already shows `test-phase1: 101 passed, 0 failed`, and the test file is byte-identical to the v0.6 final ZIP.
- So the "68 missing checks" were really 44.

Correcting `full` is a change to accepted evidence, so **it needs your approval and is not applied**.

`phase2-comparison` is still outstanding: it needs git tags (§5), and now has every ZIP it needs.
