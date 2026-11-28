# Stage 3C Phase 1 — consolidated exit report

**Date:** 28 Nov 2026. **Branch:** `development/v0.7` at `4bcca38` (equal to the remote). Nothing has been committed, tagged,
pushed or deployed, and `main` is unchanged. Everything listed here exists only as uncommitted changes in the working tree.
**Contract:** `stage3-design/stage3c/ROADMAP.md` (frozen). **Verdict:** every Phase 1 exit criterion is met and **no fallback
was used** (section 4). Phase 1 is ready for your exit review. **Phase 2 has not been started.**

## 1. Document freeze

| Document | SHA-256 | Size |
|---|---|---|
| `stage3-design/stage3c/ROADMAP.md` | `d03cebbc09f12b9ed1e6c535eea780936b79b133a43fffd4fecac7f3cab94246` | 15,097 bytes |
| `stage3-design/stage3c/FORECAST_HISTORY_SPEC.md` | `ef9b3ab1805262e78115dae3fb1787073bb6aa5422283e38bcc401ca11b69111` | 11,432 bytes |

- Before writing: branch `development/v0.7`, HEAD `4bcca38` (equal to the remote), clean working tree, and
  `stage3-design/stage3c/` did not exist, so nothing was overwritten.
- After writing, both files were read back and every required element was checked.
- The four corrections:
  1. full snapshot identity (spec rule 2);
  2. append-only evaluation audit trail (rule 7);
  3. the stock-cost criterion, with non-inferiority as the exit criterion (upper 95 % bound ≤ 1.02), superiority claimed only
     when the upper bound is below 1.00, and one re-run allowed when inconclusive (roadmap Phase 2);
  4. archive integrity, using `originalHash`, `archiveHash` and evaluations that carry `snapshotHash` (rule 14).
- The retained items were also checked: contingencies, the Exceptions register, `profileAlgorithm`, the minimum comparison
  sample (10 products and 3 months), the compact format, gzip, performance limits, retention, note B, the five phases and the
  governance rules.
- `CHECKSUMS.sha256` was verified again at the end of Phase 1 (both files OK).
- Both are documentation-only additions. No protected file changed.

**Judgement call recorded in the specification.** Spec rule 6 says a blank month is scored as zero only when the customer's
blank-month answer for that product says so. The answer comes from the customer, never from SCIE.

## 2. Work completed

**A. Synthetic demand library** (`tests/stage3c/demand-library.js`). It is deterministic and seeded, and uses no clock.
- The main library has 12 patterns × 40 products × 36 months:
  - smooth;
  - trend up and trend down;
  - seasonal;
  - erratic;
  - intermittent and lumpy;
  - level shift up and level shift down;
  - outliers;
  - New;
  - Fading, either through trailing zeros or through collapse.
- Each product appears in six variants:
  - the full 36 months;
  - the latest 24, 18 and 12 months;
  - 10 % of recorded months blank;
  - the last 2–3 months blank.
- That gives 2,880 series, plus detection sets of 120 / 200 for shifts and 80 / 200 for seasonality, and 120 borderline series.
- Ground truth is written by the generator.
- Seeds: tuning 20261128, evaluation 20261205 (held out). The library digest is pinned in the test.
- `make-library-workbook.js` builds engine workbooks from Northstar master data. The 480 × 36 fixture is reproducible byte for
  byte (`d8ecb747…`). A blank month is a missing row, never a 0 row.

**B. Replay simulator** (`tests/stage3c/replay.js`). This is a testing tool.
- Rolling origin: the forecaster receives a frozen copy of months 0..b only.
- The forecast starts at the calendar month after the boundary.
- Blank actuals are never scored as zero.
- It reports lead-time error.
- It includes an adapter for the approved engine and a basic inventory replay for Phase 2 to extend.
- Mutation tests show that changing future months never changes a forecast.

**C. Demand profiler** (`CGProfile` in `js/forecasting.js`, version `stage3c-p1-v1`).
- It applies the roadmap formulas:
  - ADI and CV² over a window of at most 24 months starting at the first sale;
  - segments, with precedence New → Too little history → Fading → pattern;
  - reliability labels;
  - calendar-aware outliers, judged on log scale against neighbours within ±3 calendar months, with a second pass so that
    adjacent spikes cannot mask each other;
  - level shifts: the best split, with at least 4 months on each side, a t-test, and a step model that must fit clearly better
    than a straight line;
  - seasonality: an ANOVA F-test on detrended months plus a minimum amplitude;
  - trend flags.
- It runs only when asked, through `CGEngine.profiles()`. It is never called inside `analyse()`.

**D. Blank months** (`CGEngine.blanks`, plus a question on Data Management › Duplicates & gaps).
- The answer is held per dataset, with per-product overrides.
- Answers can be downloaded and loaded again. A malformed file is refused.
- The answer changes demand profiles only. Every approved figure still treats a blank month as unknown, and the tests prove this.

**E. P-009.** The fix and its evidence are prepared but **not applied** (section 7).

**F. Real data.** The request and a local, aggregate-only validation script are ready. **No real data has been obtained.**

**G. Performance.** Measured (section 5).

## 3. Files

**Modified, all additive:**
- `js/forecasting.js`: adds `CGProfile`.
- `js/engine/engine-api.js`: adds `blanks` and `profiles`.
- `js/ui/screens.js`: adds the blank-month panel.
- `js/ui/shell.js`: adds two click handlers.
- `tests/accepted-results.json`: count growth and new entries.
- `tests/checksums.txt`: 8 new protected lines plus a comment. No line was changed or removed.

**Created:**
- In `tests/`:
  - `test-stage3c-profile.js`
  - `test-stage3c-replay.js`
  - `browser-stage3c-chrome.js`
  - `stage3c/demand-library.js`
  - `stage3c/make-library-workbook.js`
  - `stage3c/replay.js`
  - `stage3c/perf-phase1.js`
  - `fixtures/stage3c/stage3c-library-480x36.xlsx`
- In `stage3-design/stage3c/`:
  - `ROADMAP.md`
  - `FORECAST_HISTORY_SPEC.md`
  - `CHECKSUMS.sha256`
- In `stage3-design/stage3c/phase1/`:
  - this report
  - `equivalence.js` and its output
  - `perf-phase1-5000x36.json`
  - `replay-baseline.js` and its output
  - `p009/` (proposed `forecasting.p009.js`, `P-009.patch`, evidence script and outputs)
  - `real-data/` (`REAL-DATA-REQUEST.md`, `validate-real-data.js`)

**Not changed:** every protected test, golden snapshot and baseline; `main`; tags; `M1-DESIGN.md`; `KNOWN-LIMITATIONS.md`;
the backlog; and `V07-TEST-RECORD.md` (I propose the entry at the exit, below).

## 4. Exit criteria

All results are on the held-out seed 20261205. Thresholds were tuned on seed 20261128 only.

| Criterion | Target | Achieved | Result |
|---|---|---|---|
| Arithmetic against an independent calculation | 100 % | 14,400 / 14,400 (7,200 series × 2 answers) | **Met** |
| Segment, 36 months (n = 480) | ≥ 95 % overall, ≥ 90 % per pattern | 99.6 %; lowest pattern 97.5 % (erratic) | **Met, no fallback** |
| Segment, 24-month cut | ≥ 90 % | 99.2 % | **Met** |
| Segment, 12-month cut | report | 81.7 %; weakest are Fading 12.5 %, intermittent and lumpy 40 % (mostly classed "Too little history", by design) | Reported |
| Level shifts ≥ 40 % found within ±2 months (n = 120) / false alarms (n = 200) | ≥ 90 % / ≤ 5 % | 95.0 % (114) / 1.0 % (2) | **Met** |
| Seasonality ≥ 30 % found (n = 80) / false alarms (n = 200) | ≥ 90 % / ≤ 10 % | 100 % / 0.5 % | **Met** |
| Existing outputs unchanged except P-009 cases | exact | 23 / 23 workbooks identical to the Tag-7 engine; P-009 not applied, so no exception needed | **Met** |
| Profiling at 5,000 × 36 | ≤ 200 ms | Chrome median 108 ms; Node median 164 ms (warm). First cold call 321–490 ms | **Met** (see limitation 3) |
| Import at 5,000 × 36 | measured | Chrome 15.1 s import to ready (median of 3); Node 7.4 s | Reported: below 30 s, so note A is not triggered |
| Real-data status recorded | yes | Recorded: not obtained | **Met** |

The other variants are reported only:
- 18-month cut: 98.8 %;
- 10 % blank: 99.8 %;
- last 2–3 months blank: 99.0 %;
- the borderline set (n = 120): 96 Fast & steady, 13 Variable, 11 Occasional.

**Fallbacks used:** none. **Exceptions register:** no entry.

## 5. Tests and independent validation

**Full tier, in a throwaway copy:** **65 tests passed (+ pre-flight)** of 71; 0 FAIL, 0 ERROR.
- The 4 BLOCKED and 2 REDUCED results are the same historical limitations as before.
- Checks counted in this run (first zone of each test): 7,552.

**Growth, PENDING until you accept the Phase 1 exit under the Tag-8 rule:**

| Item | Approved | Now |
|---|---|---|
| check-protection | 467 | 475 (+8 protected files) |
| check-globals | 132 | 133 (`CGProfile`) |
| test-a1-sync-path | 91 | 92 |
| stage3c-profile | – | 49 (fast and full tiers, 2 time zones) |
| stage3c-replay | – | 17 (fast and full tiers, 2 time zones) |
| browser-stage3c-chrome | – | 32 (full tier) |

`test-view-contract` is unchanged at 762. During development, one check caught a string `+` in `shell.js`; it was replaced by a
template.

**Independent validation:**
- Expected results come from separate code paths:
  - arithmetic recomputed with plain loops;
  - hand-written cases;
  - generator ground truth;
  - a replay compared with direct engine calls (480 / 480 boundaries identical).
- Equivalence against the Tag-7 engine (`edc0988`) on every repository workbook: 23 / 23 identical, comparing the whole result,
  forecasts, forecast assessment, MRP, client questions and confidence.
- The profile test was run in UTC, Kolkata and Los Angeles: 49 / 49 in each.

**Test artefacts:**
- The run wrote one log under `tests/logs/` in the throwaway copy only.
- Screenshots and synthetic files went to `/tmp`.
- The original working tree gained no run artefacts.

## 6. Decisions taken under the Phase 1 authorisation (with reasons)

1. **Profiler in `forecasting.js`, not a new file.** The script list is asserted by protected `check-globals`; a new file would
   need a supersession.
2. **Profiles are not shown on screens yet; only the blank-month question is.** Adding a profile display would change
   customer-facing output beyond Phase 1 scope D. Evidence cards in Phase 2 are the right place for profiles.
3. **CV² leaves out isolated outlier months** (the raw value is kept as `cv2raw`). One spike otherwise turns a steady product
   "erratic".
4. **Outliers are judged on a log scale.** On the raw scale, normal erratic demand was flagged about 8 % of the time.
5. **Shift and seasonality tests run only for regular sellers (ADI ≤ 1.32), never for New or Fading products.** They are not
   meaningful on sparse demand.
6. **Fading rule:**
   - trailing recorded zeros of at least max(5, 4 × ADI); or
   - the last 6 recorded months average ≤ 25 % of the median of the 18 before them.

   The collapse threshold was tuned from 20 % on seed A. Blank months neither extend nor break a run of zeros.
7. **The blank-month answer applies only after a product's first sale**, because the profile window starts there. The question
   counts blanks after the first recorded month, consistent with the existing gap table.
8. **New storage format `scie.blankMonthPolicy.v1`** and download format `scie-blank-month-answers` v1. These are **new formats:
   flagged for your approval** (persistence formats need their own approval).

## 7. P-009 status

- The fix is prepared in `p009/forecasting.p009.js` (`P-009.patch`, a one-line change). It judges adjacency on calendar
  positions and falls back to the old rule if positions cannot be matched.
- **It is not applied:** the approved engine is unchanged.
- Evidence:
  - The gap case changes from 0 outliers / 2 shift months to 2 outliers / 0 shift months. The level-shift sentence disappears
    from the explanation; confidence stays Low in that case.
  - Both controls are identical.
  - All 23 repository workbooks are identical under the patch.
  - The patched engine also passes the current `test-h2-level-shift-spec` (9 / 9), the Phase 3 suite (169) and
    `test-h2-forecast-conf-current` (5).
- **Separate approval needed for two things:**
  1. applying the engine change, which alters approved output in gap cases;
  2. superseding `test-h2-level-shift-spec` to add the gap case (proposed: +3 checks covering the gap case, the wording, and
     the adjacent control).
- This did not block any other work.

## 8. Limitations

1. All accuracy figures are on **synthetic** data. They show relative robustness only, not real-world accuracy.
2. **12-month histories classify poorly** (81.7 %). This is mainly by design: intermittent products and Fading products often
   have too little history to label.
3. **Performance was measured in a cloud sandbox** (2 vCPU Xeon 2.1 GHz, 7.8 GB, Linux, headless Chrome 153). It was not
   measured on your Windows laptop or Android phone.
   - The first, cold profiling call took up to 490 ms; warm medians were 108 ms (Chrome) and 164 ms (Node).
   - On a slower phone, the ≤ 200 ms target may not hold. This should be checked during the Phase 2 Android checks.
4. **No physical Android testing was done.** The browser test uses Pixel 5 emulation.
5. On mobile, the blank-month panel is a plain block rather than a card. Its per-product buttons sit in a sideways-scrolling
   table.
6. Held-out misses for shifts (6 of 120) mostly came from the step-versus-line fit rule. I did not retune on seed B.

## 9. Risks

- **Real data:** none yet, so Phase 4 remains queued (note B).
- **The new storage format needs your approval** before release.
- **Phone performance** of import at 5,000 × 36 is likely to be well above the desktop 15 s.
- **Accuracy:** the replay baseline (`replay-baseline-output.txt`) shows the approved engine's lead-time error is high for
  intermittent (73 %), lumpy (114 %), New (84 %) and Fading (206 %) products. This is the Phase 2/3 opportunity, and also a
  current-accuracy caveat.

## 10. Recommendations

1. Accept the Phase 1 exit and the growth above. That means moving the approved tag (Tag-8), which is your operation.
2. Decide separately on P-009: apply it, and supersede the spec test with +3 checks.
3. Approve, or change, the blank-month storage and download formats.
4. Send the real-data request.

**Phase 2 readiness:** ready to start after your review. Phase 2's replay comparisons can build on the replay tool, the profiler
(segments for occasional sellers and the evidence cards) and the baseline.

## 11. Proposed V07-TEST-RECORD entry (not written; needs your approval)

> 28 Nov 2026, Stage 3C Phase 1 (uncommitted on `development/v0.7` at `4bcca38`): full tier 65 tests passed (+ pre-flight) of 71,
> 0 FAIL / 0 ERROR, 4 BLOCKED / 2 REDUCED unchanged. PENDING growth: check-protection 475, check-globals 133, test-a1-sync-path 92,
> new stage3c-profile 49, stage3c-replay 17, browser-stage3c-chrome 32; 8 new protected lines.

## Proactive Engineering Findings

1. **Stale local tag in the working clone.**
   - **Reference and evidence:** local `v0.7-tests-approved-7` points at `8117c72` (the first, incorrect tag); the remote has
     `edc0988`. With the stale tag, `check-control` reports ERROR, because the file is not in that commit.
   - **Status:** confirmed.
   - **Priority:** MEDIUM. It makes local guard runs fail and can mislead.
   - **Action:** I did not touch the clone's tags. For the full-tier run I fetched the correct tag into the throwaway copy only.
     I recommend refreshing the local tag from the remote; it is a tag operation, so it needs your say-so.
2. **Current-engine accuracy on sparse and lifecycle products is poor** (replay baseline above).
   - **Status:** confirmed on synthetic data.
   - **Priority:** HIGH commercially. These products often hold the most excess stock.
   - **Action:** Phase 2 and 3 as planned (SBA and TSB, lifecycle handling).
   - **Testing:** the replay baseline is now the comparator.
3. **Cold-start cost of profiling** (first call up to 490 ms).
   - **Status:** confirmed.
   - **Priority:** LOW.
   - **Action:** if Phase 2 shows profiles on load, compute them after first render.
4. **Mobile layout of per-product answers.**
   - **Status:** confirmed by screenshot.
   - **Priority:** LOW.
   - **Action:** use a card and stacked buttons when profiles get their Phase 2 screen.
   - **Testing:** the browser test plus a physical Android check.
