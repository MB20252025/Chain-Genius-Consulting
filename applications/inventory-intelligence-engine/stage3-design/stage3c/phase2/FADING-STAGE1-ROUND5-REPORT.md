# Fading Stage 1, Round 5: implement decisions and advance T7 (29 Nov 2026)

**Owner instruction:** "Fading Stage 1 — Round 5: Implement Decisions and Advance T7".
**Governance:** nothing committed, pushed, tagged, merged or deployed; `main` untouched; Tag-8 and every approved output unchanged;
`tests/accepted-results.json` and `tests/checksums.txt` **not changed this round** (byte-identical to round 4). Stage 1 stays
shadow-only and outside switch-over.
**Evidence:** everything below is **synthetic**. **No real customer data is available, so T7 has still not been run.**

## 1. What was implemented

| Decision | What was done |
|---|---|
| 1 Option C | recorded (`FADING-STAGE1-STATUS.md`). Fading stays outside production and switch-over; T4 (a) still FAILs and stays reported. |
| 2 Common-opening replay | `tools/fading-stage1/run-impl.js` now defaults to the common approved opening stock. `OPENING=own` reproduces the historical outputs **byte for byte**; the new default reproduces the round 4 common-opening outputs byte for byte. T7 already defaulted to it. |
| 3 Calendar correction | decision record and reporting rule added to `a1-calendar/A1-CALENDAR-ASSESSMENT.md`. The original approved A1 outputs and the protected A1 tool are unchanged. |
| **4 Missing-data warning** | **implemented** (§2) |
| 5 `Active_YN` | not used by the engine. T7 v3 measures its accuracy (§3). |
| 6 Tag-9 | not done. No baseline, tag or switching change. |

## 2. The missing-data review warning (implemented)

**What it does.** For each finished good, it counts the consecutive months at the end of the workbook with no data at all. Wording:

> No data received for 6 consecutive month(s), since 2026-05 (last month with data: 2026-04). Please check whether this product's
> rows are still being sent. Missing months are not treated as zero demand, do not mark the product as fading and do not change any
> replenishment figure.

**Where:**
- `CGProfile.noData(hc, o)` and `noDataForResult(r)` in `js/forecasting.js` (+12 / −1): pure functions that read the raw history.
- `dataReview` in `js/engine/engine-api.js` (+15 / −2): a list returned **beside** the shadow results by `CGEngine.shadow()`.
- A "Data review" table in the hidden preview panel (`js/ui/screens.js`, +3): only when `scie.preview3c = '1'`.
- Diff: `ROUND5-ENGINE.patch`.

**Rules and how each is tested** (`tests/test-stage3c-missing-data.js`: **144 passed, 0 failed**, in Europe/London,
America/Los_Angeles and Pacific/Kiritimati):

| Rule | Test |
|---|---|
| exact count | 6 scenarios at every cut from 24 to 36 months, against the expected count |
| clears when data resumes | MD02: rows stop for 4 months, then resume. The warning counts 1 → 4, then disappears at every later cut. A gap that has ended gives no warning. |
| a recorded 0 and an excluded duplicate month count as data arriving | unit checks; text, negative, NaN and infinite values do not |
| missing ≠ zero; never triggers Fading | rows that stop are never marked Fading (0 cuts). Control: the same product with the months recorded as 0 **is** marked Fading, so the test can tell the difference. |
| changes no calculation | at every cut, approved rows, profiles and shadow results are **byte-identical** to the same engine with the warning code removed from its source |

**A conflict found, for your decision.** The existing Stage 3C Phase 1 D preview lets the customer answer "blank months mean zero
sales". Under that answer, the preview profile fills trailing blank months with 0. **Trailing missing months can then mark a product
Fading in the preview** (verified: a steady product whose rows stop becomes Fading). That contradicts decision 4 ("must never be
treated as zero demand, trigger Fading"). Approved figures are not affected.
- I did **not** change the blank-month answer: it is earlier, separately decided behaviour.
- I made the warning truthful under that answer instead. It states that the customer's answer makes the preview count these months as
  zero, and it never claims otherwise. This is tested, including the per-product "unknown" override.
- **Options:** (a) the blank-month answer applies only to months between recorded months, never after the last one; or (b) keep it
  as is, with the wording. I recommend (a).

## 3. T7 advanced to v3 (`t7/t7-evaluate.js`; `T7-VALIDATION-FRAMEWORK.md` §0, §5, §7, §8)

**Towards a genuine customer run:**
- `--check`: a readiness report (reads only). It covers the signals present and their coverage, stale-looking flags, truth coverage,
  and which measures will be measurable, for example "only N observable discontinuations: fewer than 10 gives a very wide range".
- `--template`: a truth file listing every product, with `Active_YN` and the last month with demand as **reference columns only**. The
  class is never pre-filled.
- `--status-history`: monthly status snapshots, so the rule is applied **at every cut** (W5). Invalid rows are refused with the row
  number.

**New measurements:**
- **Status coverage and stale or conflicting labels:** `Active_YN` = N precision and coverage against the truth; costly flags (N on
  paused or active products); stale-looking flags (N with demand in the last 3 months; Y with none for 12 months); conflicts (N with a
  forward signal).
- **Forward signals:** for each one, presence on paused against discontinued products, marked "does not separate" above 10% on
  discontinued products (W6).
- **High-value products:** A/B/C by consumption value. Errors and consequences by class, and every misclassified A product listed
  with its units not served and excess under Stage 1 and under the rule.
- **Units served first:** every consequence row leads with demand served, units not served and units wanted. Stock-out events are a
  secondary column (W2).

**Mechanics check (SYNTHETIC; NOT T7 EVIDENCE),** `t7/t7-selftest-output-v3.json`. It runs 12 self-checks, all PASS, and exits 1 if
any fails.
- The constructed late flag shows as a classification delay of 3–10 months.
- The routine allocation hides a discontinued product.
- A premature N on the highest-value active product is listed as an A error, with 0 units not served (it was never suspected, so the
  rule never acted on it).
- **Switching is measurable only with the status history:** 32 classification changes with it, 0 without.

**CLI checks (synthetic workbook):**
- synthetic truth sources are refused (exit 3);
- invalid status-history rows are refused (exit 3);
- the template leaves class and source blank;
- `--check` reports NOT READY without a truth file or without any N flag.

## 4. Suspected-state switching (investigated; nothing implemented): `SUSPECTED-STATE-SWITCHING.md`

**Where it happens.** Switching is concentrated in repeatedly interrupted products: all 240 synthetic repeated-gap products flip.
Gap-and-return products enter once and leave once, which is intended.

| Option | Effect | Safety |
|---|---|---|
| hold on exit (`exit3`) | flips 240 → 115; about 4% fewer units not served on returning products, for 0.9–1.2% more stock | mostly protective under Stage 1 |
| delay on entry (`enter2`) | removes every flip | **lowers the reorder point** in 59–298 cuts per group (both lead times), at the start of a pause |

- In **no** option was a suspected product ever below the approved reorder point.
- **The trade-off reverses** if suspected products ever receive *less* protection than approved (for example the T7 status rule, or a
  run-down stage).
- **Recommendation:** reject `enter2`. Consider `exit3` only after T7 measures real switching, and only with an automatic switch-off
  if suspected protection ever falls below approved. A wording-only alternative is in §5 of that document.

## 5. Test and protection results

| Check | Result |
|---|---|
| New: `test-stage3c-missing-data` | **144 passed, 0 failed** (3 time zones). Not registered (needs approval), so not in the suite. |
| Targeted Stage 3C tests | profile 54/54, shadow 27/27, shadow-phase2 26/26, fading-stage1 31/31, fading-safety 49/49, history 39/39 |
| T1–T4 | `run-impl.js` 30 and 60 days, both opening methods: **byte-identical** to the recorded outputs; T3 and T4 (b) PASS, **T4 (a) FAIL** (unchanged; Option C) |
| T5 | detection 21/21 and the oracle 84/84; outputs byte-identical |
| T2 identity | `check-impl-vs-v4.js` byte-identical |
| T6 | **25/25 identical to Tag-7** in RUN=1 and in emulation mode (rerun, because `js/` changed) |
| Full tier (throwaway copy) | **73 tests passed (+ pre-flight) of 81**: FAIL 1, BLOCKED 5, REDUCED 2, ERROR 0. Same as round 4. |
| `check-protection` | 492/492 |
| `check-control` | **FAIL** 11/12: the same 4 changed protected lines. Expected until Tag-9; not changed. |
| Registration proposal | verified in a throwaway copy: with `ROUND5-REGISTRATION-PROPOSAL.patch` applied, `check-protection` passes 493/493 |

**Artefacts:** the full tier ran in `/tmp/scie-full5` and the registration check in `/tmp/reg5copy`. Nothing was written to the
working repository's `tests/logs/`. The repository received only the files in §7.

## 6. Remaining failures and limitations

- **T4 (a) FAIL** (accepted under Option C); **check-control FAIL** (Tag-9 not approved). BLOCKED 5 and REDUCED 2 are environment
  gaps, not passes.
- **No real data.** T7, the switching measurements and the commercial figures are all synthetic.
- **No physical Android check** was done. The new preview table was **not opened in a browser**: the existing browser tests passed,
  but none of their workbooks is known to produce a missing-data row.
- The blank-month conflict in §2 is open.
- The new test is not in the suite until registered.
- History V1 still stores no status signals: T7's per-cut classification needs the customer's own status history, or History V2.

## 7. Changed files (this round)

**Engine (tracked; diff in `ROUND5-ENGINE.patch`):** `js/forecasting.js`, `js/engine/engine-api.js`, `js/ui/screens.js`.

**New test (untracked, unregistered):** `tests/test-stage3c-missing-data.js`.

**Tools:**
- `stage3-design/stage3c/phase2/t7/t7-evaluate.js` (v3);
- `tools/fading-stage1/run-switching.js` (new);
- `tools/fading-stage1/run-impl.js` (default opening).

**Outputs:**
- `t7/t7-selftest-output-v3.json` (new; v2 kept);
- `fading-stage1/round5/`: `switching-lt30.json`, `switching-lt60.json`, `t1-t6-rerun.txt`, `t6-equivalence-run.txt`,
  `t6-equivalence-emulation.txt`, `full-tier-summary.txt`.

**Documents:**
- new: `FADING-STAGE1-ROUND5-REPORT.md` (this file), `SUSPECTED-STATE-SWITCHING.md`, `ROUND5-ENGINE.patch`,
  `ROUND5-REGISTRATION-PROPOSAL.patch` (**not applied**);
- updated: `FADING-STAGE1-STATUS.md`, `t7/T7-VALIDATION-FRAMEWORK.md` (v3), `a1-calendar/A1-CALENDAR-ASSESSMENT.md` (decision
  record).

**Not changed:**
- `tests/accepted-results.json`, `tests/checksums.txt` and every protected test;
- Tag-8, the approved outputs and frozen documents;
- `main`.

## 8. Recommendations requiring your approval

1. **Register the missing-data test:** apply `ROUND5-REGISTRATION-PROPOSAL.patch`. It adds a PENDING entry of 144 checks and a
   checksum line, and raises check-protection to 493. It would join the Tag-9 bundle.
2. **The blank-month conflict:** limit the "blanks mean zero" answer to months between recorded months (option a, §2).
3. **Switching:** reject `enter2`. Decide on `exit3` only after a real T7 run.
4. **First real T7 run:** `--check` and `--template` on a customer workbook, then the full run. Add `--status-history` if the
   customer can supply past statuses.
5. **History V2:** store the status fields listed in `T7-VALIDATION-FRAMEWORK.md` §8.
6. **Tag-9**, when you are ready: it now also needs the check-control message fix and, if approved, the registration above.

## Proactive Engineering Findings

1. **HIGH, confirmed:** the "blanks mean zero" preview answer turns trailing missing months into zeros, which can mark a product
   Fading in the preview.
   - Evidence: §2 reproduction; the `test-stage3c-missing-data` checks under that answer.
   - Impact: preview only; approved figures are unaffected. But it contradicts decision 4 and could produce false Fading reviews
     when a customer's extract simply stops sending a product.
   - Action: option (a), behind a test that trailing blanks are never filled.
   - Stage: before any Fading switch-over.
2. **MEDIUM, confirmed (synthetic):** hold-on-exit smoothing is protective only while suspected products get at least the approved
   policy.
   - Action: any future smoothing must carry an automatic switch-off and an invariant test.
   - Stage: with any Stage 2 design.
3. **MEDIUM, unverified opportunity:** the readiness check (`--check`) is cheap and needs no truth file.
   - Commercial benefit: running it on a prospect's first workbook would show within minutes whether their status data can support
     status-aware stocking.
   - Validation: the first real workbook.
4. **LOW, confirmed:** the new preview table has not been viewed in a browser. One preview check with a workbook whose rows stop
   (Android Chrome first) would close this.
