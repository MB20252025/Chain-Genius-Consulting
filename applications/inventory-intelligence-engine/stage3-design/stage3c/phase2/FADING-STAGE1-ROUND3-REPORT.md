# Fading Stage 1, round 3: verification, guard, paused vs discontinued, T7, A1 calendar, commercial mixes (29 Nov 2026)

**Status:**
- Stage 1 stays **shadow-only, excluded from switch-over, and not ready for customer use**.
- T4 (a) (excess stock on fading products) **still FAILS** and is accepted only provisionally (Option C).
- All evidence is **synthetic** unless stated. Inventory figures are stock **values**, not money lost or saved.
- There were no commits, pushes, tags, merges or deployments, and `main` was not touched.

## 1. Executive summary

| Item | Result |
|---|---|
| Hand-worked Stage 1 reorder (`manual-20.js`) | Item 23 added: L0442, stock position 171 ≤ Stage 1 ROP 267.483 (the approved ROP floor binds), **order 113 = ceil(267.483 + 16.167 − 171)**, reproduced exactly. Rows 1–22 keep their values. **23 of 23 reproduced.** |
| Guard failure (`check-control`) | **Investigated: the FAIL is correct, and the restriction is retained.** All 4 changed approved lines are known, approved-in-principle feature work. The only correct resolution is the established Tag-9 procedure, which needs your line-by-line acceptance and a tag that I am not authorised to create (§2). |
| Stage 1-related failures | none: every Stage 3C test passes |
| T1–T6 rerun on the current implementation | **all rerun this round**. T1–T5 outputs are byte-identical to last round. T6 is 25/25 in both modes. The identity check passes. |
| Full suite (throwaway copy) | **72 tests passed (+ pre-flight) of 80** |
| PASS / FAIL / BLOCKED / REDUCED / ERROR / PENDING | **72 / 1 / 5 / 2 / 0 / 29** (the runner's PASS 73 includes the pre-flight row) |
| Paused vs discontinued | **The demand history cannot separate them** (21 of 21 identical pairs). Customer data can. A classification proposal is prepared, not implemented (§5). |
| T7 framework | a working tool (`t7/t7-evaluate.js`) and specification; mechanics checked on synthetic data only (§6) |
| A1 calendar-correct evaluation | a separately versioned `a1-calendar-v1` with its own outputs and provenance. The approved outputs reproduce byte for byte. **Fast & steady: non-inferior → superior at both lead times; not approved** (§7). |
| Commercial mixes | 12 customer mixes × 2 lead times × 3 carrying-cost rates (§8) |

## 2. The `check-control` failure, investigated

**What the guard does.** `tests/check-control.js` takes the protected checksum list from the approved baseline tag
(`v0.7-tests-approved-8` = `e1d78aa`) and compares it with the working tree:
- **every baseline line missing from the working tree is a FAIL** ("approved line REMOVED or CHANGED");
- every new line is PENDING.

This is deliberate (P-009, and `tests/README.md` §1): a protected file may change only after you approve the change and the baseline
tag is moved. A passing guard is never approval of an addition.

**The exact difference (computed from the two lists):**
- Tag-8 has 479 lines and the working tree 491.
- **4 Tag-8 lines are changed** and **16 lines are new**; the 16 new lines are 4 re-hashes plus 12 new files.

| Changed protected file (Tag-8 hash) | What changed against Tag-8 | Why | Approval basis |
|---|---|---|---|
| `tests/test-import-stage1.js` (`5a522993…`) | 1 line changed, 1 added: the 3 launch columns added to the optional Products spec | EM3: the 5 optional Products columns integrated into the canonical route | your approval "Integrate the 5 optional Products columns"; reduced Tag-9 variant approved in principle, each line still to be approved individually |
| `tests/test-import-mapping.js` (`c7642166…`) | 4 lines: 17 → 18 quantity fields, 8 → 9 blanks, and the launch-demand column in the test sheet | EM3 | as above |
| `tests/test-import-engine-map.js` (`7a4836b4…`) | 10 lines: EM2 → EM3; mapped 51 → 55; not consumed 43 → 42; totals 96 → 99; shadow-read columns excluded from the Northstar column comparison | EM3 | as above |
| `tests/test-stage3c-shadow.js` (`6dda8b03…`) | the Occasional check uses the cycle measure (Occasional revert); the 2 v4 Fading checks run on the v4 branch; 3 Stage 1 checks added (24 → 27) | Occasional revert (`deff1c5`); Fading Stage 1 (C1) | the Occasional revert decision; your C1 instruction |

**Conclusion:**
- **Do not change the guard, and do not update its baseline by any route other than the established procedure.** The FAIL is the
  guard doing its job. It will stay until the procedure is completed.
- **The procedure** (`tests/README.md` §1, "Creating a baseline tag"):
  1. You accept the PENDING block and each of the 4 changed lines, recorded in `V07-TEST-RECORD.md`.
  2. A switching commit changes exactly three references from `-8` to `-9` (`tests/check-control.js` default `--tag`; the
     `check-control` entry's `"tag"` in `tests/accepted-results.json`; `TAG:` in `.github/workflows/v07-tests.yml`). It also adds the
     table row and a Part A record.
  3. Both tiers are run on that exact commit (the expected single ERROR before the tag exists).
  4. **You create the tag** on that commit.
- Steps 2–4 need commit and tag authority, which this round excludes. Nothing was prepared on GitHub.

## 3. Changed and added files this round

**Protected (full diffs in `ROUND3-PROTECTED-DIFFS.patch`):**

| File | Change | Reason |
|---|---|---|
| `tests/stage3c/manual-20.js` | the Stage 1 hand computation factored into one function (identical arithmetic for rows 21–22, which now also print the position against ROP); row 23 added (Stage 1 at or below ROP, with an order); 22 → 23 rows | item 1.1 |
| `tests/checksums.txt` | `manual-20.js` re-hashed in place; a dated comment naming the previous hash | registration of the above |

**Unchanged this round:** `js/` (sha256 of `forecasting.js` `07a3a010…`), `tests/accepted-results.json`,
`tests/test-stage3c-fading-stage1.js`, `tests/test-stage3c-shadow.js`, every other protected file, frozen documents, approved
outputs.

**New (not protected; all under `stage3-design/stage3c/phase2/`):**

| File | Purpose |
|---|---|
| `FADING-STAGE1-ROUND3-REPORT.md` (this file), `FADING-STAGE1-STATUS.md`, `ROUND3-PROTECTED-DIFFS.patch` | reporting and documentation |
| `PAUSED-VS-DISCONTINUED-INVESTIGATION.md`; `tools/fading-stage1/paused-vs-discontinued-history.js`, `tools/fading-stage1/pvd-consequences.py`; outputs `fading-stage1/pvd-history-identity.json`, `fading-stage1/pvd-consequences.json` | part 2 |
| `t7/t7-evaluate.js`, `t7/T7-VALIDATION-FRAMEWORK.md`, `t7/t7-selftest-output.json` (labelled synthetic) | part 3 |
| `a1-calendar/inventory-eval-calendar.js`, `a1-calendar/compare-a1.py`, `a1-calendar/reproduce.sh`, `a1-calendar/A1-CALENDAR-EVALUATION.md`, `a1-calendar/inventory-eval-a1-calendar-v1-30d.json`, `-60d.json`, `a1-calendar/a1-calendar-v1-comparison.json` | part 4 |
| `tools/fading-stage1/commercial-mixes.py`; output `fading-stage1/commercial-mixes.json` | part 5 |
| `fading-stage1/round3/`: `t1-t5-rerun.txt`, `t6-equivalence.txt`, `impl-vs-v4-identity.json`, `full-tier-summary.txt`, `manual-20-output.md` | the reruns |

## 4. Important decisions

- **The new manual item is chosen by rule, not by hand:** the first Fading product after the two existing ones whose position is
  at or below its Stage 1 ROP. If the data change, the selection stays reproducible.
- **The guard is left failing.** Re-baselining outside the procedure would weaken the very protection the guard exists for.
- **The A1 correction is a wrapper, not an edit.** It hash-checks the protected tool, changes one line in memory, and proves that
  its as-is mode reproduces the approved outputs byte for byte. Both versions now coexist with full provenance.
- **The T7 tool refuses synthetic ground truth** outside self-test mode, and stamps self-test outputs. Synthetic labels cannot
  leak into evidence.
- **In the classifier analysis, misclassified products are chosen by a hash of the product id.** My first rule (every n-th product)
  happened to line up with how the synthetic fades alternate between zero and residual demand, and gave misleading results; it was
  replaced.

## 5. Updated T1–T7 results

| Test | Result this round |
|---|---|
| T1 | **PASS**: 4,157 + 2,640 cuts per lead time; 0 exceptions; every cut at or below ROP received an order (2,501 / 2,987) |
| T2 | **PASS**: 31 flagged cuts with 0 exceptions; 18,883 + 7,440 unflagged cuts identical to the v4 branch |
| T3 | **PASS**: every group, seed and lead time; worst −0.61 points |
| T4 (a) | **FAIL**: library fades 1.16–1.25 × approved, long fades 1.46–1.66. Accepted provisionally (Option C). |
| T4 (b) | **PASS** |
| T5 | **PASS**: 21/21 and 84/84 |
| T6 | **PASS**: 25/25, RUN=1 and emulation |
| T7 | **NOT RUN** (no real data). The framework is ready, with provisional thresholds labelled as such. |
| Identity (implementation against the pre-implementation engine) | **PASS**: 27 runs; customer-facing analysis, profiles, forecasts and `runEngine` identical; only suspected shadow policies differ |

## 6. Full suite and guard

**Status counts** (`run-all.sh --full`, throwaway copy of the working tree):

| Status | Count |
|---|---|
| PASS | **72 tests** (runner PASS 73 including pre-flight) |
| FAIL | **1**: `check-control`, 11/12 (§2) |
| BLOCKED | **5**: `test-fglt-note`, `test-forecast-conf`, `test-supplier-eligibility` (historical trees missing); `phase2-comparison` (tag not on GitHub); `test-paging-chrome` (Playwright not installed) |
| REDUCED | **2**: `test-phase1` 57 of 125; `test-uom` 110 of 164 |
| ERROR | **0** |
| PENDING | **29**: 16 new protected lines; 7 new tests (`stage3c-performance`, `stage3c-shadow-phase2`, `browser-stage3c-phase2`, `stage3c-occasional-revert`, `stage3c-fading-stage1`, `import-optional-columns`, `characterisation-lead-time-spread`); 6 raised counts (`check-protection` 479 → 491, `check-globals` 134 → 136, `test-a1-static` 36 → 37, `import-mapping` 976 → 981, `test-a1-sync-path` 93 → 95, `stage3c-shadow` 24 → 27) |

**Other checks:**
- `check-protection`: 491/491. Remote `main`, `release/v0.6` and `v0.6` are unchanged.
- Stage 3C tests, all PASS: profile 54, replay 17, shadow 27, history 39, performance 15, shadow-phase2 26, occasional-revert 6,
  fading-stage1 31, browser-stage3c 42, browser-stage3c-phase2 26.

## 7. Paused versus discontinued (summary of `PAUSED-VS-DISCONTINUED-INVESTIGATION.md`)

**Findings:**
- **History cannot separate them.** In 21 of 21 synthetic pairs, the paused and the discontinued product have identical histories
  and identical profiles at all 210 cuts, until demand returns.
- **Customer data can.** Fields already in the standard workbook are not used for this today: `Active_YN`, `Forecast_Units`,
  `Allocated_Qty`, open production orders, unique-material purchase orders, `Customer_Orders`, and a successor launch in the same
  family.
- **Run-down is the wrong policy for discontinued products that still sell.** 548 stock-outs a year against 0 under Stage 1
  (30 days, 120 residual-demand fades).
- **The upper bound for a classifier:** a perfect classifier sending discontinued products to the approved policy would cut
  suspected-product stock value by **12–13%** at about the same stock-outs.
- **The errors are asymmetric:**
  - each 5 points of paused products wrongly called discontinued adds roughly 20–30 stock-outs a year in this set;
  - discontinued products wrongly called paused cost only stock.

**Recommendation:**
- Keep Stage 1 as the default.
- Never infer discontinuation from demand.
- Audit the signals in T7.
- Then consider the sub-state proposal, starting with `Active_YN` = N → approved policy.
- Not implemented; this needs your approval.

## 8. T7 framework (summary of `t7/T7-VALIDATION-FRAMEWORK.md`)

**Ground truth:** active, paused or discontinued, with dates and a required source. Synthetic labels are refused.

**Measures:**
- recall within 6 months and detection delay;
- false suspicion of active products;
- suspicion of paused products and their exit lag;
- day-by-day replay consequences (stock-outs, demand served, stock value, excess) for approved, v4 (two readings) and Stage 1;
- everything by pattern and product family.

**Thresholds (all PROVISIONAL):**
- recall ≥ 90%;
- false suspicion ≤ 2%, with 2–5% → report and hold, and > 5% → detection redesign proposal;
- the excess and exposure bands from the decision table.

The self-test checked the mechanics only.

## 9. A1 month lengths: old against corrected (summary of `a1-calendar/A1-CALENDAR-EVALUATION.md`)

**Fields changed:** 221 of 302 (30 days) and 232 of 302 (60 days).

**Only verdict change: Fast & steady, at both lead times, "non-inferior" → "superior".**
- The point estimate is essentially unchanged (0.9640 → 0.9638; 0.9516 → 0.9443).
- The interval's upper bound crosses 1.00: 1.0003 → 0.9984, and 1.0044 → 0.9956.
- In substance both say the shadow holds about 4–6% less stock at equal availability. The label sits within evaluation-detail
  sensitivity.

**Every other verdict is unchanged.**

**Size of the other changes:**
- stock values under 0.5%;
- availability at most 0.9 points;
- stock-outs up to about 5%. I earlier said "under 1%" overall; that was right only for stock values.

**Status:** not approved; the governing verdict is your decision.

## 10. Expanded commercial trade-off

**Method.**
- Each customer mix has 500 products. Every total is a sum of replayed products drawn from three-seed pools without replacement.
- Figures are Stage 1 minus today's shadow.
- **Measured:** Δ average stock value and stock-out events avoided per year.
- **Assumed:** the carrying-cost rate r.
- **Estimated:** break-even = r × Δ stock value ÷ stock-outs avoided, i.e. what each avoided stock-out would have to be worth for
  Stage 1 to pay.

| Mix (500 products) | Paused / discontinued (long + library) / intermittent / lumpy / repeated gaps | 30 days: Δ stock value; stock-outs avoided per year; break-even at r = 10 / 15 / 25% | 60 days: the same |
|---|---|---|---|
| A very few paused, few discontinued | 5 / 10+10 / 40 / 40 / 0 | +£349,962; 25; £1,400 / £2,100 / £3,500 | +£748,533; 15; £4,990 / £7,485 / £12,476 |
| B very few paused, moderate discontinued | 5 / 25+15 / 40 / 40 / 0 | +£446,555; 29; £1,540 / £2,310 / £3,850 | +£716,089; 15; £4,774 / £7,161 / £11,935 |
| C moderate paused, moderate discontinued | 25 / 25+15 / 40 / 40 / 0 | +£583,652; 65; £898 / £1,347 / £2,245 | +£964,441; 32; £3,014 / £4,521 / £7,535 |
| D many paused, moderate discontinued | 75 / 25+15 / 40 / 40 / 0 | +£1,405,556; 150; £937 / £1,406 / £2,343 | +£2,532,251; 111; £2,281 / £3,422 / £5,703 |
| E many paused, few discontinued | 75 / 5+5 / 40 / 40 / 0 | +£993,998; 136; £731 / £1,096 / £1,827 | +£1,903,810; 95; £2,004 / £3,006 / £5,010 |
| F many discontinued, few paused | 5 / 75+25 / 40 / 40 / 0 | +£1,722,281; 62; £2,778 / £4,167 / £6,945 | +£2,701,591; 55; £4,912 / £7,368 / £12,280 |
| G many discontinued, many paused | 75 / 75+25 / 40 / 40 / 0 | +£2,681,307; 183; £1,465 / £2,198 / £3,663 | +£4,517,764; 151; £2,992 / £4,488 / £7,480 |
| H intermittent-heavy (moderate paused/discontinued) | 25 / 25+15 / 120 / 30 / 0 | +£585,475; 89; £658 / £987 / £1,645 | +£967,283; 61; £1,586 / £2,379 / £3,964 |
| I lumpy-heavy (moderate paused/discontinued) | 25 / 25+15 / 30 / 120 / 0 | +£585,468; 78; £751 / £1,126 / £1,877 | +£966,990; 52; £1,860 / £2,789 / £4,649 |
| J mostly regular (moderate paused/discontinued) | 25 / 25+15 / 5 / 5 / 0 | +£583,738; 62; £942 / £1,412 / £2,354 | +£964,357; 32; £3,014 / £4,520 / £7,534 |
| K repeated-gap heavy | 25 / 25+15 / 40 / 40 / 75 | +£676,226; 65; £1,040 / £1,561 / £2,601 | +£1,245,900; 32; £3,893 / £5,840 / £9,734 |
| L last round's 500-product customer shape | 0 / 25+10 / 40 / 40 / 25 | +£466,206; 22; £2,119 / £3,179 / £5,298 | +£706,321; 14; £5,045 / £7,568 / £12,613 |


**What this shows:**
1. **Paused products drive the benefit.**
   - Mixes with many paused products (D, E) break even at about £1,100–£1,400 per avoided stock-out (30 days, r = 15%).
   - Mixes with very few paused products (A, B, L) need £2,100–£3,200. Many discontinued and few paused (F) needs £4,200.
2. **Intermittent- and lumpy-heavy mixes break even lowest** (£990–£1,130 at 30 days, r = 15%). The false positives among them
   are protected by Stage 1 instead of being run down by today's shadow.
3. **Longer lead time raises the break-even about 2–3.6 times:** £2,400–£7,600 at 60 days, r = 15%. More stock is held per avoided
   event.
4. **The carrying-cost assumption scales every break-even linearly** (r = 10% gives two-thirds of the 15% figure, r = 25% five
   thirds). The ranking of mixes does not change.
5. **Limitations of using inventory value:**
   - stock value is not a cash flow;
   - the real cost of holding (capital, space, obsolescence, write-off) and of a stock-out (margin, customer loss, expediting)
     are unknown;
   - "stock-out events" count episodes, not their size;
   - the mixes are hypothetical;
   - the synthetic shapes may not match real products.
   **None of these figures is money lost or saved, and none is customer evidence.**

## 11. Remaining risks and limitations

- **No real data yet.** T7 is not run. The value of Stage 1 depends on a paused / discontinued ratio that nobody has measured.
- **T4 (a) fails;** Option C is provisional.
- **`check-control` fails** until the Tag-9 procedure (needs your acceptance and tag creation).
- **Environment gaps:** 5 BLOCKED and 2 REDUCED tests (historical trees, Playwright).
- **The classification proposal is untested on real data;** `Active_YN` may be poorly maintained (all "Y" in Northstar).
- **The A1 Fast & steady verdict sits on a boundary;** the corrected version is unapproved.
- **No physical Android check** of the preview wording (P-1 to P-6).
- **The T7 replay is modelled:** daily timing, supplier behaviour and lost sales are assumed.

## 12. Branch, HEAD, remote and working tree

- **Branch:** `development/v0.7`.
- **HEAD:** `deff1c5` (local, not pushed). `origin/development/v0.7` is at `d7ed18a`.
- **Working tree:**
  - 12 modified tracked files, all from this and earlier uncommitted rounds;
  - untracked files: the Phase 2 documents and tools, and the new tests from earlier rounds;
  - this round's additions, listed in §3.
- **Stash:** none.

## 13. Confirmation

- No commits, pushes, tags (created or moved), merges or deployments.
- `main` not modified, and its remote reference verified unchanged.
- Tag-8, frozen documents and approved outputs preserved. The approved A1 outputs are proven byte-identical on reproduction.
- No customer-facing or switch-over change. Stage 1 remains shadow-only behind `scie.preview3c = '1'`.

## Proactive Engineering Findings

1. **`Active_YN` is already in the standard workbook but unused for products.** *Confirmed.*
   - **Priority:** HIGH for the Fading roadmap.
   - **Why it matters:** the cheapest reliable discontinuation signal. It needs no new data contract.
   - **Action:** audit it in T7, then propose `Active_YN` = N → approved policy (approval needed).
2. **Run-down is harmful wherever residual demand exists** (548 stock-outs a year in the synthetic residual fades). *Synthetic.*
   - **Priority:** MEDIUM.
   - **Action:** any future discontinued policy should follow the approved forecast, not stop ordering.
3. **The A1 verdict is sensitive to evaluation details at the 1.00 boundary.** *Confirmed.*
   - **Priority:** MEDIUM.
   - **Action:** report intervals, not only labels, in A1 summaries.
4. **The guard's FAIL message lists only the first 3 changed files** (`slice(0,3)`). *Confirmed.*
   - **Priority:** LOW.
   - **Impact:** the 4th changed file (`test-stage3c-shadow.js`) is hidden in the summary line.
   - **Action:** a future guard change could list them all. It is a protected-file change, not made here.
