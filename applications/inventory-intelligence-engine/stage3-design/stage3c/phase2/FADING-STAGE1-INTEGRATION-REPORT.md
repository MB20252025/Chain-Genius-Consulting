# Fading Stage 1: test integration, verification, trade-off evidence (29 Nov 2026)

**Scope:** the owner's instruction "Continue the SCIE Stage 3C Phase 2 / Fading Stage 1 work".

**What it includes:**
- C1 and C2 resolved;
- the new test registered;
- the full suite and the guard run;
- a separate month-length proposal;
- trade-off evidence.

**What has not changed:**
- **Stage 1 stays shadow-only and excluded from switch-over. It is not ready for customer use.**
- T4 (a) (excess stock on fading products) **still fails** and is accepted only provisionally (Option C).
- All evidence is **synthetic**. No real customer data was used, and nothing was tested on a physical phone.
- There were no commits, pushes, tags, merges or deployments.

## 1. Summary

| Item | Done |
|---|---|
| **C1** `tests/test-stage3c-shadow.js` | Both original v4 Fading checks are kept with unchanged logic and run explicitly with `{fadingStage1: false}`. Added: a hand-worked Stage 1 equivalent (the approved ROP floor binds), a Stage 1 library rule, and a check that every non-Fading item is identical on both branches. 24 → 27 checks. |
| **C2** `tests/stage3c/manual-20.js` | The 20 original items and their expected results are kept; the 2 fading items are now read from the v4 branch. 2 Stage 1 items were added for the same products, worked by hand (Occasional bootstrap, then the floors). 22/22 reproduced exactly. |
| Registration | `stage3c-fading-stage1` (31 checks, two time zones, fast and full tiers) added to `accepted-results.json`. Its checksum line added, the two changed protected files re-hashed with a dated note, and check-protection raised 490 → 491. |
| Independence proof | A test matrix on three engines (v4, Stage 1 switched off, Stage 1 on): §4 |
| Full suite and guard | **72 tests passed (+ pre-flight) of 80; 1 FAIL (`check-control`, unchanged from before this round), 5 BLOCKED, 2 REDUCED, 0 ERROR** |
| Month lengths | Separate proposal, `MONTH-LENGTH-CORRECTION-PROPOSAL.md`. No protected tool or approved output changed. |
| Trade-off evidence | `tools/fading-stage1/tradeoff-mix.py` → `fading-stage1/tradeoff-mix.json` (§6) |

No production code changed this round: `js/forecasting.js` is as implemented last round, and T6 ran on this exact file.

## 2. Changed and added files this round, with reasons

| File | Protected? | Change | Reason |
|---|---|---|---|
| `tests/test-stage3c-shadow.js` | yes (re-hashed) | 2 original checks routed to the v4 branch; 3 checks added | C1: keep the v4 tests and test Stage 1 |
| `tests/stage3c/manual-20.js` | yes (re-hashed) | the original fading rows read from the v4 branch; 2 Stage 1 rows; 20 → 22; header updated | C2 |
| `tests/accepted-results.json` | registry | `stage3c-shadow` 24 → 27; new `stage3c-fading-stage1` (31); `check-protection` 490 → 491, with notes | registration |
| `tests/checksums.txt` | registry | 2 hashes updated in place; 1 new line; a dated comment naming the previous hashes | registration |
| `tests/test-stage3c-fading-stage1.js` | now protected | content unchanged since last round | registered |
| `stage3-design/stage3c/phase2/MONTH-LENGTH-CORRECTION-PROPOSAL.md` | no | new | item 4 |
| `stage3-design/stage3c/phase2/FADING-STAGE1-INTEGRATION-REPORT.md` | no | new (this file) | reporting |
| `stage3-design/stage3c/phase2/FADING-STAGE1-INTEGRATION-PROTECTED-DIFFS.patch` | no | new: **full diffs of the four protected and registry files** against their state before this round | item 4 of the deliverables |
| `phase2/tools/fading-stage1/tradeoff-mix.py`; outputs `fading-stage1/tradeoff-mix.json`, `integration-full-tier-summary.txt`, `integration-regression-matrix.txt`, `integration-manual-20-output.md` | no | new | evidence |

**Superseded:** `FADING-STAGE1-PROTECTED-TEST-PROPOSAL.patch` (last round) is replaced by the applied change, which keeps the original
library check unchanged as well. It is kept for the record.

**Unchanged this round:**
- `js/` (all files);
- every other protected test;
- the A1 tools (`inventory-eval*.js`);
- frozen documents, the spec v2 and v3 files and their outputs;
- Tag-8, `main`.

The earlier uncommitted work (the reduced Tag-9 variant) is as before.

## 3. Decisions taken (and why)

- **The original assertions keep their exact logic.** Only their input changed: `{fadingStage1: false}`. The original v4 behaviour is
  still checked, not loosened. Each message gained "(stage3c-p2-v4 branch, {fadingStage1: false})" so a failure says which branch
  broke.
- **Stage 1 checks are added beside the v4 checks, not in place of them.** Each version is testable on its own, and the matrix
  (§4) shows each set fails when its own behaviour is absent.
- **The Stage 1 hand check sets `ropR` above the Occasional ROP,** so it exercises the floor. A case where the floor never binds
  would not test the approved rule.
- **manual-20 keeps its 20 original items, now 22 rows,** rather than replacing the two fading items. The Phase 2 exit evidence
  ("20 sampled items") stays reproducible, and the Stage 1 items are additional. Both new Stage 1 items happen to have a stock
  position above their ROP, so neither demonstrates an order. Normal orders are covered by the new test and by T1 (2,501 and
  2,987 cuts with an order).
- **The new test runs in two time zones** (it passed in UTC, America/New_York and Pacific/Auckland) and in both tiers.
- **Registry notes** follow the existing pattern: what changed, why, the previous hash and PENDING until the Phase 2 exit. The
  guard will report the new and changed lines as PENDING until you move the approved tag. That is expected, and it is not a pass.

## 4. Test results (all executed this round unless stated)

| Run | Result |
|---|---|
| `test-stage3c-fading-stage1.js` | **31 passed, 0 failed** (UTC, America/New_York, Pacific/Auckland) |
| `test-stage3c-shadow.js` (updated) | **27 passed, 0 failed** (UTC and America/New_York) |
| `manual-20.js` | **22 of 22 reproduced exactly**, exit 0 |
| Original v4 regression: the original shadow test (hash-checked reconstruction, sha256 `cea59bdb…`) | **24/24 on the v4 engine (deff1c5); 24/24 with `FADING_S1 = false`**; 22/24 with Stage 1 on (the 2 v4 Fading checks; expected) |
| Updated shadow test on the v4 engine, and with the switch off | 25/27: only the 2 new Stage 1 checks fail, which shows they detect the absence of Stage 1 |
| Relevant Stage 3C tests (in the full tier) | profile 54, replay 17, shadow 27, history 39, performance 15, shadow-phase2 26, occasional-revert 6, fading-stage1 31, browser-stage3c 42, browser-stage3c-phase2 26: **all PASS** |
| **Full tier** (`run-all.sh --full`, throwaway copy) | **72 tests passed (+ pre-flight) of 80** (runner: PASS 73 including pre-flight); **1 FAIL, 5 BLOCKED, 2 REDUCED, 0 ERROR** |
| **Guard** (`check-control`, against Tag-8 `e1d78aa`) | **FAIL, 11 of 12**: "4 approved line(s) REMOVED or CHANGED". These are the same 4 lines as before this round: the 3 import tests and `test-stage3c-shadow.js`, which already differed from Tag-8 in the reduced Tag-9 variant. **No new changed approved line.** Everything else is PENDING growth (new tests, raised counts, new protected lines), which needs your tag move. |
| `check-protection` | 491/491. The protected references (`main`, `release/v0.6`, tag `v0.6`) are unchanged on the remote. |
| T1–T6 on the implementation | executed last round on the same `js/forecasting.js` (unchanged since; sha256 `07a3a010…`); not rerun |

**Remaining failures, blocked tests and reduced coverage:**
- **FAIL:** `check-control`. It is pre-existing, and it will clear only when you approve the four changed protected lines and move
  the approved tag.
- **BLOCKED** (environment, not caused by this work): `test-fglt-note`, `test-forecast-conf`, `test-supplier-eligibility` (historical
  source trees missing), `phase2-comparison` (tag not on GitHub), `test-paging-chrome` (Playwright not installed).
- **REDUCED:** `test-phase1` (57 of 125) and `test-uom` (110 of 164), from missing historical trees.
- **Known design failure (not a test failure):** T4 (a).

**Count history.** Last round's run was 70 of 79, which is consistent with this run: +1 test registered, and `stage3c-shadow` back
to PASS. Two rounds ago I reported 72 of 79. That cannot be reconciled with 1 FAIL, 5 BLOCKED and 2 REDUCED (72 + 8 = 80), so that
figure was over-stated by one.

## 5. T1–T7 status

| Test | Status |
|---|---|
| T1 | **pass** (implementation; 4,157 + 2,640 cuts per lead time; 0 exceptions) |
| T2 | **pass** (31 flagged cuts; 18,883 + 7,440 unflagged cuts identical) |
| T3 | **pass** (every group, seed and lead time; worst −0.61 points) |
| T4 (a) | **FAIL**: library fades 1.16–1.25 × approved, long fades 1.46–1.66. Accepted provisionally (Option C). **Fading excluded from switch-over.** |
| T4 (b) | **pass** (stock-outs ≤ approved for gap returns and repeated gaps) |
| T5 | **pass** (21/21 + 84/84; byte-identical to before) |
| T6 | **pass** (25/25 against Tag-7, RUN=1 and emulation; run on the current `js/`) |
| T7 | **not executed: the real-data gate.** No threshold or policy has been changed on synthetic results. |

## 6. Trade-off evidence: extra inventory against fewer stock-outs (synthetic)

**Method.** `tradeoff-mix.py` takes sums of individual product results from the implementation's replay; products are taken evenly
spaced from each replayed group. For each product mix it reports, for Stage 1 against today's shadow, against the literal shadow
(which never reorders while suspected) and against approved:
- the change in average stock **value**;
- the change in excess value;
- stock-out events per year;
- units not served.

**Labels:**
- **Inventory value is not money lost or saved.** A pound of extra stock is a pound held, not a pound lost. Its cost to the
  business is the carrying cost (capital, storage, write-off risk), which I do not know for any customer.
- **The break-even figure is an estimate.** It assumes a carrying-cost rate *r* (15% a year, an illustrative assumption) and
  computes what each avoided stock-out event would need to be worth for Stage 1 to pay: r × Δstock value ÷ stock-outs avoided.

**30 days, Stage 1 against today's shadow** (seeds 20261128 / 20261205 / 20261212; measured unless marked):

| Mix | Δ average stock value | Stock-out events avoided per year | Break-even per avoided event at r = 15% (**estimate**) |
|---|---|---|---|
| 25 long fades | +£645,524 / +£682,921 / +£375,443 | 13 / 15 / 21 | £7,448 / £6,829 / £2,682 |
| 80 long fades | +£1.65M / +£1.54M / +£1.46M | 42 / 34 / 46 | £5,907 / £6,802 / £4,758 |
| 25 paused (gap-return) products | +£396,737 / +£307,489 / +£255,888 | 55 / 36 / 37 | £1,082 / £1,281 / £1,037 |
| 80 paused products | +£1.54M / +£0.99M / +£0.89M | 144 / 140 / 136 | £1,606 / £1,061 / £983 |
| 25 repeated gaps | +£22,625 / +£40,984 / +£28,965 | 0 | — (no benefit in this scenario) |
| 40 library fades | +£9,753 / +£10,247 / +£28,431 | 0 | — |
| 25 long fades + 25 paused | +£1.04M / +£0.99M / +£0.63M | 68 / 51 / 58 | £2,299 / £2,913 / £1,633 |
| 25 long fades + 80 paused | +£2.19M / +£1.67M / +£1.27M | 157 / 155 / 157 | £2,089 / £1,619 / £1,210 |
| 80 long fades + 25 paused | +£2.05M / +£1.85M / +£1.71M | 97 / 70 / 83 | £3,171 / £3,963 / £3,099 |
| 500-customer specials (25 long fades + 25 repeated gaps) | +£668,149 / +£723,906 / +£404,408 | 13 / 15 / 21 | £7,709 / £7,239 / £2,889 |

At 60 days the pattern is the same and the break-even values are higher: about £1,900–£5,100 for paused products and
£4,500–£10,300 for 25 long fades (`tradeoff-mix.json`). Against the literal shadow, more events are avoided (for 25 long fades 44–74 a year
instead of 13–21), so the break-even values are lower.

**What this shows, and what it does not:**
1. **The benefit comes from paused products; the cost comes from discontinued ones.** Paused (gap-return) products give the
   stock-out reduction at a break-even of about £1,000–£1,300 per avoided event (30 days, r = 15%). Long fades cost 2–7 times
   as much per avoided event. Against approved, long fades avoid no stock-outs at all: approved already had none for them.
2. **The 500-product result in last round's report understates the benefit side.** That mix had no paused products, so it
   measured almost only the cost. This is the main sensitivity: **the ratio of paused to discontinued products decides whether
   Stage 1 is worthwhile.** That ratio is exactly what T7 must measure.
3. **Repeated-gap products add a small cost and no measured benefit.** Under the unchanged rules they are suspected only in the
   first cycle, and this scenario never stocks out under any policy (spec v3, R13).
4. **Units not served fall** by £118k–£190k a year at unit cost for 25 paused products. This is a value of *units*, not a lost-sales
   or margin figure: margin per unit is unknown.
5. **None of this is customer evidence.** The demand shapes, the 25/80 counts, the unit costs and r are constructed or assumed.
   **T7 stays the gate**, with the decision table in `FADING-STAGE1-IMPLEMENTATION-REPORT.md` §6, unchanged.

## 7. Month-length correction proposal

See `MONTH-LENGTH-CORRECTION-PROPOSAL.md` (separate; nothing applied). In short:

- **Affected:** the day-by-day replay in two protected A1 tools (and the superseded v2 Fading harness). The totals are right (365
  days); only the split between months is wrong.
- **What changes:**
  - **one A1 verdict changes at both lead times: Fast & steady moves from non-inferior to superior.** It sat within 0.0003 / 0.0044
    of the boundary;
  - every other verdict is unchanged;
  - the other figures move by under 1%.
- **Recommendation:** a **separately versioned** calendar-correct evaluation, written to new files. The default mode must keep
  reproducing the approved outputs byte for byte (already demonstrated). Add a dated note that gives both verdicts. Choosing the
  governing verdict is your decision.

## 8. Branch, commit and working tree

- **Branch:** `development/v0.7`.
- **HEAD:** `deff1c5` (local, unpushed). `origin/development/v0.7` is at `d7ed18a`.
- **Working tree:** modified, not staged. The files changed this round are listed in §2; the remaining modified and untracked files
  are from earlier rounds.
- **Stash:** none.

**Confirmed:**
- **no commits, pushes, tags (created or moved), merges or deployments** this round;
- `main` untouched, and its remote reference verified unchanged by check-protection;
- Tag-8 untouched;
- no frozen document or approved output modified;
- no customer-facing or switch-over behaviour activated;
- Stage 1 is shadow-only, visible only behind `scie.preview3c = '1'`.

## Proactive Engineering Findings

1. **The value of Stage 1 depends on the ratio of paused to discontinued products** (§6). *Synthetic.*
   - **Priority:** HIGH for the real-data plan.
   - **Action:** T7 must report this ratio and the per-group £ and stock-out results. The customer's ground-truth list must
     separate paused from discontinued products, and record why a product paused.
2. **The A1 Fast & steady verdict sits on a boundary** (§7). *Confirmed.*
   - **Priority:** MEDIUM.
   - **Action:** the versioned evaluation in the proposal.
3. **manual-20's two Stage 1 items show no order** (positions above ROP). *Confirmed.*
   - **Priority:** LOW.
   - **Action:** a future item chosen with position ≤ ROP would demonstrate a Stage 1 order by hand. This needs another
     protected-file change, so it was not done unasked.
