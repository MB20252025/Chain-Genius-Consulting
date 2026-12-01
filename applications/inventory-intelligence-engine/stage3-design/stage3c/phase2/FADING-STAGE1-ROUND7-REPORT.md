# Round 7: finalise the missing-data rule and prepare History V2 (30 Nov 2026)

**Owner instruction:** "Round 7 — Finalise Missing-Data Rule and Prepare History V2".
**Governance:**
- nothing committed, pushed, merged, tagged or deployed;
- **the protected patch is not applied**;
- `tests/accepted-results.json`, `tests/checksums.txt` and every protected test are byte-identical to Round 4/5;
- frozen documents are unchanged;
- historical outputs are kept;
- Fading stays outside production and switch-over;
- the three-month hold and delayed entry stay rejected.

**Evidence:** synthetic only. No customer workbook. No Android device test: the browser checks are headless Chromium with Pixel 5
emulation.

## 1. Protected-file diff: `PROTECTED-PATCH-REVIEW-R7.md`

- It covers all **16 changed lines**, each with its reason and whether it replaces an approved item, plus the exact diff.
- **What it replaces:** two expectations in `test-stage3c-profile.js` and that test's checksum line (all Tag-8). Both change
  because the rule changed. No approved calculation result, snapshot or historical evaluation output is replaced.
- **Registration and counts are correct:**
  - the new test is 163 in its registry entry, its own output and the runner;
  - both hashes match the files;
  - protection count: 490 files + 3 references = 493.
- **Validated in a throwaway copy, with these exact results:**

| Check | Result |
|---|---|
| New missing-data test | **163/163** (4 time zones; the runner's 2 zones) |
| Profile test | **54/54** |
| Protection check | **493/493** |
| Full suite | **74 tests passed (+ pre-flight) of 82** |
| Failures | **1, only the previously accepted `check-control`**. It would list 5 changed Tag-8 lines instead of 4. |
| BLOCKED | 5, named in the review §3 |
| REDUCED | 2, named in the review §3 |
| ERROR | 0 |

## 2. Documentation proposals (`proposals/`, drafts, not adopted)

These follow the A1 precedent: the frozen files stay unchanged, and versioned amendments quote the frozen text and give the new
reading.
- **`ROADMAP-AMENDMENT-A2-DRAFT.md`:** defines the three cases and amends the readings of `ROADMAP.md` lines 15, 44, 53 and 213.
  - genuine zero;
  - missing between recorded rows: unknown, or zero only by deliberate answer;
  - missing after the last recorded row: always unknown, never Fading, never scored, warned.
- **`FORECAST_HISTORY_SPEC-AMENDMENT-H1-DRAFT.md`:** the rule 6 reading. Months after the last recorded row are always `missing`.
  If later rows make the month interior, a superseding record follows under rule 7. Records already written are not rewritten.
- **Historical records:** T5 M4 is kept in its original output. The new result is recorded separately.

## 3. T5 and forecasting consistency: `MISSING-DATA-CONSISTENCY-AUDIT.md`

- **M4 is correct under the rule.** Its 2 trailing blanks stay unknown, so there are 3 recorded zeros (below the 5 needed) and it is
  not Fading. The window has 22 recorded months, 19 of them above 0: ADI 1.16, CV² 0, so it is Fast & steady. This is worked by
  hand and matches the engine. The control case M4b (the same blanks, now between recorded rows) is Fading under the answer.
- **The engine is consistent.** I checked:
  - demand preparation, approved demand, trend and forecasting eligibility;
  - gap counts and the blank question;
  - profiles, and both Fading routes;
  - reliability flags, shadow forecasts and the warning;
  - history scoring, snapshots and charts.

  All of them read a month with no row as unknown. No other engine path turns trailing missing data into zero.
- **Found outside the engine:**
  - **MEDIUM, fixed:** the T7 replay and stale checks read missing rows as 0. T7 v3.2 now treats them as unknown; mechanics
    checks 15/15.
  - **LOW, not changed:** the Stage 1 replay harness (`common-v3.js`) reads missing months as 0. This affects 8–23 of 360 "other"
    series per seed, and no Fading group. Changing it would alter recorded T1–T4 outputs; I recommend a versioned v4 replay.
  - **LOW, reported:** an excluded duplicate in the last month counts as a trailing blank in the question table but as data
    received in the warning.
- **Unrelated forecasting behaviour is unchanged:** T6 is 25/25 and the T1–T5 outputs are byte-identical.

## 4. History V2 implementation plan: `HISTORY-V2-IMPLEMENTATION-PLAN.md` (not implemented)

**V2.0 adds two blocks to V1:**
- a 6-field `signals` per snapshot;
- an append-only `statusEvents` log with effective months.

**The plan also covers:**
- precedence for effective dates; "no event = unknown";
- conflicts and outdated statements: detected and reported, never resolved automatically;
- corrections and retraction as superseding events;
- retention and privacy: roles rather than names, and an optional redaction rule;
- migration: V1 files load into V2. **A V2 file cannot be read by today's build.**
- 12 acceptance tests, and a 6-step work order.

## 5. Mobile usability (implemented; preview only; `ROUND7-ENGINE.patch`, `js/ui/screens.js` +13 / −1 lines)

- **A one-line notice at the top of the Safety stock screen**, shown only with the preview on and missing data present: "N
  product(s) have no recent data (preview): missing months are treated as not known, never as zero. See the list".
- **The link jumps straight to the Data review block.**
- **Placement:**
  - mobile: the notice sits 539–622 px down an 851 px screen, i.e. visible without scrolling (previously the review was about 2.5
    screens down);
  - desktop: 269 px;
  - after the link, the block is at the top of the view on both.
- **With the preview off, neither the notice nor the panel appears.**
- No page errors. The rest of the layout is unchanged. The existing browser tests pass (42 and 26).
- Screenshots are in `fading-stage1/round7/browser/`.

## 6. Regression (working tree)

| Run | Result |
|---|---|
| New missing-data test | 163/163 in UTC, Europe/London, America/Los_Angeles, Pacific/Kiritimati |
| Targeted | history 39, replay 17, shadow 27, shadow-phase2 26, fading-stage1 31, fading-safety 49 (all pass); **profile 52/54** (the 2 checks the patch updates) |
| T1–T4 | `run-impl` 30 and 60 days, historical and governing opening: byte-identical |
| T5 | detection byte-identical to the Round 6 output (22/22); repeat byte-identical; oracle 84/84 |
| T2 identity | byte-identical; `compare-impl-v3` pass |
| T6 | 25/25 identical to Tag-7 (RUN=1 and emulation) |
| T7 self-test v3.2 | 15/15 mechanics checks (synthetic) |
| Full tier | **72 tests passed (+ pre-flight) of 81**: FAIL 2 (`check-control`, accepted; `stage3c-profile` 52/54, pending the patch), BLOCKED 5, REDUCED 2, ERROR 0; `check-protection` 492/492 |

Full-tier summaries are in `fading-stage1/round7/`. The runs used throwaway copies, now removed; nothing was written to the
repository's `tests/logs/`.

## 7. Changed files this round

**Engine:**
- `js/ui/screens.js` (notice + anchor; `ROUND7-ENGINE.patch`).

**Tools:**
- `t7/t7-evaluate.js` (v3.2);
- `tools/round6/browser-nodata-check.js` (notice checks).

**Outputs:**
- `t7/t7-selftest-output-v3.2.json` (v3.1 kept);
- `fading-stage1/round7/` (T1–T6 log, T6 outputs, both full-tier summaries, browser evidence).

**Documents:**
- new: this report, `PROTECTED-PATCH-REVIEW-R7.md`, `MISSING-DATA-CONSISTENCY-AUDIT.md`, `HISTORY-V2-IMPLEMENTATION-PLAN.md`,
  `ROUND7-ENGINE.patch`, `proposals/ROADMAP-AMENDMENT-A2-DRAFT.md`, `proposals/FORECAST_HISTORY_SPEC-AMENDMENT-H1-DRAFT.md`;
- updated: `FADING-STAGE1-STATUS.md`.

## 8. Still requiring your approval

1. **The exact diff** in `ROUND6-PROTECTED-PROPOSAL.patch` (review §5). Until then the working tree carries the 2-check profile
   failure.
2. **Amendments A2 and H1** (wording as drafted, or yours).
3. **History V2:** the specification route, the `version: 2` format and the redaction rule, before implementation step 2.
4. **Optional:** a versioned v4 Stage 1 replay that reads missing months as unknown (the LOW finding). Historical outputs would be
   kept.
5. **Tag-9:** not approved; nothing has been done towards it.

## Proactive Engineering Findings

1. **MEDIUM, confirmed and fixed (tool):** T7's replay would have read stopped rows as zero demand on the first real workbook.
   Fixed in v3.2 before any real run.
2. **LOW, confirmed:** the Stage 1 replay harness reads missing months as 0. It affects only "other" series and preserves like-for-like
   comparison. It is worth fixing in a versioned replay.
3. **LOW, confirmed:** the excluded-duplicate edge case differs between the question table and the warning.
4. **FUTURE OPPORTUNITY:** if the missing-data warning becomes customer-facing, the top-of-screen notice pattern makes it a natural
   data-quality alert, especially as History V2 adds `noDataMonths` per upload.
