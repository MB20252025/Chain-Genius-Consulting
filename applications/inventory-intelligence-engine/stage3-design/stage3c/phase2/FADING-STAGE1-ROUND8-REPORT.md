# Round 8: consolidation, versioned replay and History V2 (30 Nov 2026)

**Owner instruction:** "Round 8 — Full Engineering Authority: Consolidation, Versioned Replay and History V2".
**Within the authority given:**
- engine, test, registry, checksum and documentation changes made as listed in §8;
- nothing committed, pushed, merged, tagged or deployed;
- no production forecasting policy changed; Fading not enabled for customers;
- no historical result overwritten.

**Evidence:** synthetic only. No customer workbook. No Android device test: the browser checks are headless Chromium at
1280 × 800 and with Pixel 5 emulation.

## 1. What I implemented

1. **Missing-data rule finalised.**
   - `ROUND6-PROTECTED-PROPOSAL.patch` is applied unchanged: I re-checked it and found no defect.
   - `test-stage3c-profile` is 54/54.
   - `test-stage3c-missing-data` is registered (163).
   - **Amendments final as separate documents:** `stage3c/ROADMAP-AMENDMENT-A2.md` and `stage3c/FORECAST_HISTORY_SPEC-AMENDMENT-H1.md`.
     `ROADMAP.md` and `FORECAST_HISTORY_SPEC.md` are byte-identical (`d03cebbc…`, `ef9b3ab1…`), and the drafts are kept.
2. **Versioned Stage 1 replay v4** (`common-v4.js`, opt-in with `REPLAY=v4`): missing months are unknown, not zero. The comparison
   is in `REPLAY-V4-COMPARISON.md` (§3).
3. **History V2: specified, implemented and tested** (`stage3c/FORECAST_HISTORY_SPEC_V2.md`):
   - engine: `history.v2` in `js/engine/engine-api.js`;
   - preview UI: capture records signals; a status line; "Download a copy for older SCIE versions".
4. **T7 v3.3:**
   - `--history` reads a V2 file (signals and statements, verified);
   - high-value exposure without labels;
   - per-cut classification uses the latest snapshot at or before each month.

## 2. Engineering decisions and why

| Decision | Reason |
|---|---|
| **History V2 is additive, with separately hashed V2 blocks** (V1 fields, rules and hashes untouched) | Removing the V2 blocks always leaves a valid V1 file, so **recovery is guaranteed** (`toV1`). The upgrade records the V1 file's canonical hash, so the recovery copy can be checked against the original. |
| **Capture alone stays V1; recording signals upgrades** (the preview does both) | The V1 behaviour and its protected test (`test-stage3c-history`, 39/39) stay valid unchanged. |
| **Version detection** | This build reads versions 1 and 2. A higher version is refused, naming the version, and the current history is unchanged. A damaged V2 file is refused with its reason. |
| **Older SCIE builds** | They refuse version 2 rather than load or overwrite it. **This is tested against the real Tag-8 engine read from git**, which also reads the recovery copy. |
| **No free text in the status log**: sources are one of 10 roles; reasons are codes | The instruction "do not store personal names". Any extra column is refused, so a name cannot enter by any route. |
| **Conflicts are reported, never resolved** | Two different statuses for the same effective month give status `conflict`. Corrections must name the event they supersede. Disagreements with `Active_YN`, forward signals, stopped rows and statements older than 12 months are flagged and never change a status. |
| **Status import is all or nothing**, and identical statements are not added twice | Partial imports and silent duplicates are the usual ways an audit trail gets corrupted. |
| **Hash chain over the status log** | It detects a changed, removed or reordered statement, or an inconsistent supersession. A log that does not verify gives no statuses. |
| **Sheet months use the engine's own rule** (+12 h, UTC month) | Found during testing: without it, signals were read from the wrong month in a +14 h time zone. Now verified in 5 time zones. |
| **V2 counts come from the engine summary** | The first full-tier run caught arithmetic in `shell.js`, which breaks the screen rule (`test-view-contract` 761/762). I moved the counts into `history.summary`, and the test is back to 762/762. |
| **v4 replay is opt-in and the v3 outputs are kept** | Every recorded output stays reproducible byte for byte; v4 is the replay to use for new measures. |

## 3. Old versus new replay (`REPLAY-V4-COMPARISON.md`)

| Comparison | Result |
|---|---|
| Recorded groups, 30 and 60 days: classification, Fading detection, all T1/T2 checks, ROP and SS | **identical** |
| Products with any unknown demand day | **0 of 2,400** |
| Demand served, stock-outs, stock and excess | **byte-identical** |
| T3 and T4 (b) | **unchanged** (pass) |
| T4 (a) | **unchanged** (FAIL, 1.52× / 1.50× long-fade excess) |

**Why identical:** the only missing months in these groups are before launch, and those are never replayed.
**Conclusion: the old treatment did not affect any recorded conclusion.**

**Stress test** (gaps and stopped rows inside the window: 337–352 complete series per seed, 3 seeds, each in 4 shapes):
- demand served is the same in v3 and v4;
- v3 **understated stock-out rates** (stopped 6 months, approved: 0.48 vs 0.97 per product-year);
- v3 **overstated hindsight excess** by up to 6.5× (£16.3m vs £2.5m);
- v3 distorted shadow-against-approved excess ratios (stopped 3 months: 1.25× in v3 vs 2.01× in v4);
- missing months triggered Fading at no cut.

## 4. History V2: implementation and compatibility

**Implemented and tested.** `tests/test-stage3c-history-v2.js`: **59/59** in UTC, Europe/London, America/Los_Angeles and
Pacific/Kiritimati. It is registered.

| Requirement | Status |
|---|---|
| existing history files remain readable | ✔ V1 read and verified exactly as before; V1 capture unchanged |
| migration safe, validated, recoverable | ✔ additive; V1 part byte-identical; `toV1` equals the original (canonical hash) |
| older versions cannot silently corrupt newer files | ✔ the Tag-8 engine refuses V2 with an error |
| version detection and clear errors | ✔ higher version, damaged header and damaged columns are each refused with a reason |
| historical records and status changes preserved | ✔ append-only; corrections supersede; chain verified |
| signal snapshots per upload | ✔ `Active_YN`, last and next forecast, allocation, open orders, missing-data count, unit cost, columns present |
| append-only status history with effective dates and source roles | ✔ |
| no personal names | ✔ roles and codes only; free-text columns refused |
| conflicting and outdated statements | ✔ reported; never guessed |

**Browser check** (`tools/round8/browser-history-v2-check.js`): 18/18 at both sizes.
- Capture records signals.
- The panel shows "History format 2".
- The older-version copy downloads as version 1.
- The normal download is version 2, and reloading it verifies both parts.

**Not yet built:**
- a screen for importing customer statements (V2.0 does it through `history.v2.importStatuses`, used by T7 tooling and tests);
- a redaction rule (not needed: no names are stored).

**Remaining risk (stated, not hidden):** a version-2 file can be read only by this build or later. The preview says so and offers
the older-version copy.

## 5. T7 readiness improvements (v3.2 → v3.3)

1. **`--history`:** a History V2 file supplies:
   - the status history, from verified snapshots;
   - the labels (latest effective statement; conflicts left out and listed).

   Integration check (synthetic, `tools/round8/t7-history-integration.js`): 4 uploads; 91 statements; READY FOR T7; 1 deliberate
   conflict excluded; per-cut classification from the snapshots.
2. **High-value exposure without labels:** A products carrying any signal that makes a wrong classification possible, with their
   value. These are the first products to ask the customer about.
3. **Per-cut classification** carries the latest snapshot forward between uploads. Before, months between uploads created false
   switching (445 spurious changes in the integration run; now 0).
4. **Already in place and still checked:**
   - required and optional columns;
   - data quality;
   - stopped rows, as unknown not zero;
   - signal verdicts for `Active_YN`, forecasts, allocations and open orders;
   - stale and conflicting flags;
   - what still needs the customer.

   Self-test: 15/15 (synthetic).

## 6. Test results

| Run | Result |
|---|---|
| **Full tier** (throwaway copy, final) | **75 tests passed (+ pre-flight) of 83**: FAIL 1, BLOCKED 5, REDUCED 2, ERROR 0 |
| FAIL | `check-control`, the previously accepted failure. It lists 5 changed Tag-8 lines: test-import-stage1, test-import-mapping, test-import-engine-map, test-stage3c-shadow, test-stage3c-profile; the message names only the first three. It clears only at Tag-9, which is not approved. |
| BLOCKED | `test-fglt-note`, `test-forecast-conf`, `test-supplier-eligibility` (historical trees); `phase2-comparison` (tag not on GitHub); `test-paging-chrome` (Playwright browser not installable) |
| REDUCED | `test-phase1` (57 of 125); `test-uom` (110 of 164) |
| `check-protection` | **494/494** (491 files + 3 references) |
| New and changed tests | history-v2 59/59, missing-data 163/163, profile 54/54, history 39/39, view-contract 762/762, browser Stage 3C 42 and 26 |
| T1–T4 | v3 replays at 30 and 60 days, historical and governing opening: byte-identical |
| Replay v4 | reproducible: a byte-identical rerun |
| T5 | detection 22/22 (Round 6 set, byte-identical); repeat byte-identical; oracle 84/84 |
| T2 identity | byte-identical; `compare-impl-v3` pass |
| T6 | 25/25 identical to Tag-7 (RUN=1 and emulation), rerun after the last engine change |
| Targeted | replay 17, shadow 27, shadow-phase2 26, fading-stage1 31, fading-safety 49 (all pass) |

**One failed run during the round:** the first full tier had FAIL 2: `test-view-contract` 761/762, the `shell.js` arithmetic described
in §2. It is fixed and kept as evidence in `fading-stage1/round8/full-tier-first-run-view-contract-defect.txt`.

## 7. Remaining limitations

- **Real-world:** no customer workbook, no real statements, no real History V2 file. T7 remains unrun on genuine data.
- **T4 (a) FAILs** (Option C kept). Fading is shadow-only and excluded from switch-over. The hold and delayed entry are not
  implemented, and the protection floor is unchanged.
- **Tag-9 is not approved,** so `check-control` keeps failing on 5 lines. New tests and checksum lines are PENDING (36 warning lines).
- **History V2:** no screen yet for importing customer statements, and V2 files are unreadable by older builds (recovery copy
  offered).
- **No Android device test.**

## 8. Exact changed files (this round)

**Engine** (`ROUND8-ENGINE.patch`):
- `js/engine/engine-api.js` (+121/−4: History V2, import version handling, summary counts);
- `js/ui/shell.js` (+9/−4);
- `js/ui/screens.js` (+1/−1).

**Protected tests and registry:**
- `tests/test-stage3c-profile.js` (the Round 6 patch: 2 checks);
- `tests/accepted-results.json`:
  - `check-protection` 492 → 494;
  - `stage3c-profile` note;
  - new `stage3c-missing-data` (163);
  - new `stage3c-history-v2` (59);
- `tests/checksums.txt`:
  - profile test re-hashed;
  - `test-stage3c-missing-data.js` (`6a524219…`) added;
  - `test-stage3c-history-v2.js` (`3894509a…`) added;
  - dated comments.

**New test:** `tests/test-stage3c-history-v2.js`.

**Specifications:**
- new: `stage3c/FORECAST_HISTORY_SPEC_V2.md`, `stage3c/ROADMAP-AMENDMENT-A2.md`, `stage3c/FORECAST_HISTORY_SPEC-AMENDMENT-H1.md`;
- frozen originals unchanged.

**Tools:**
- new: `tools/fading-stage1/common-v4.js`, `compare-replay-v3-v4.js`, `run-missing-stress.js`, `tools/round8/t7-history-integration.js`,
  `tools/round8/browser-history-v2-check.js`;
- changed: `tools/fading-stage1/run-impl.js` (`REPLAY` option; default output unchanged), `t7/t7-evaluate.js` (v3.3).

**Outputs** (`fading-stage1/round8/`):
- `impl-replay-v4-lt30/60.json`, `compare-replay-v3-v4-lt30/60.json`, `missing-stress-lt30/60.json`;
- `t7-history-integration/`, `browser/`;
- `t1-t6-and-targeted.txt`, the T6 outputs, both full-tier summaries;
- `t7/t7-selftest-output-v3.3.json`.

**Documents:**
- new: this report, `REPLAY-V4-COMPARISON.md`, `ROUND8-ENGINE.patch`;
- updated: `t7/T7-VALIDATION-FRAMEWORK.md` (§10), `FADING-STAGE1-STATUS.md`.

## 9. Ready for the next stage

- **A real customer workbook can be assessed today without labels:** `t7-evaluate.js --check`. It gives columns, data problems,
  signal verdicts, stopped rows and high-value exposure.
- **Customer statements and signal history can be collected safely over time:** History V2, with a guaranteed recovery path.
- **The full T7 run can take its labels and status history straight from a History V2 file.**
- **Replay v4 is the measure to use** for any future Stage 1 or T7 consequence analysis.
- **Your decisions, when ready:**
  - Tag-9 (it would now carry the 5 changed lines and the new registrations);
  - a statement-import screen;
  - the first real-data T7 run.

## Proactive Engineering Findings

1. **HIGH, confirmed and fixed:** History V2 signals were read from the wrong month in far-east time zones (+14 h). This would
   have mislabelled snapshot months for customers there. Fixed by using the engine's month rule; verified in 5 zones.
2. **MEDIUM, confirmed and fixed:** the first V2 UI did arithmetic in the screen layer, against the view contract. The full tier
   caught it, and the counts moved to the engine.
3. **MEDIUM, confirmed and fixed (tool):** T7 classified months between uploads as "no snapshot". With non-monthly uploads, that
   produced false switching. It now carries the latest snapshot forward.
4. **LOW, confirmed:** the guard message names only 3 of the 5 changed Tag-8 lines. The fix is in `CHECK-CONTROL-MESSAGE-FIX.patch`,
   for Tag-9.
5. **FUTURE OPPORTUNITY:** a statement-import screen on top of `history.v2.importStatuses`, with the role picker, would let a
   consultant record customer statuses during a site visit. Each one would be audit-trailed, with no names stored.
