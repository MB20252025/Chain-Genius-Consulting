# Fading Stage 1: implementation, test evidence, financial analysis and month-length findings (29 Nov 2026)

**Status.** Stage 1 is **implemented in the shadow code** (`js/forecasting.js`, `CGShadow.policy`), **uncommitted**. It is shadow-only:
it is visible only in the hidden Stage 3C preview, and Fading is **not** enabled in any customer-facing or switch-over behaviour.
There were no commits, pushes, tags, merges or deployments. `main` was not touched.

**Evidence labels used below:**
- **verified**: executed in this session on the implemented code;
- **synthetic**: built on the Stage 3C demand library, with Northstar demonstration unit costs;
- **untested assumption**: not executed.

Nothing has been validated on real customer data or tested on a physical Android phone.

**Two conflicts are open and need your decision (§4):**
1. Two checks in the protected test `tests/test-stage3c-shadow.js` encode the superseded v4 Fading policy, so they now fail.
2. Items 19–20 of the protected hand-reproduction tool `tests/stage3c/manual-20.js` encode the same superseded policy.

I changed neither file. Proposed amendments are given but **not applied**.

---

## 1. What was implemented

**Change.** In `js/forecasting.js`, `CGShadow`, a new block sits before the existing Fading branch (full diff in
`FADING-STAGE1-IMPLEMENTATION.patch`). For a product whose **unchanged** profile segment is `'Fading'`, the code:
- calls the **unchanged** Occasional policy recursively: `policy(x, F, {…P, segment: 'Occasional'}, lastMs, o)`, with the 24-month
  bootstrap and no lookback parameter;
- sets `SS = max(occ.ss, x.ssR, x.ropR − occ.ltDemand)` and `ROP = occ.ltDemand + SS`, using the **engine-calculated** `ropR` /
  `ssR` (never `ropU` / `ssU`);
- if either floor is not finite, drops that term and flags the product (`floorMissing`, with an explanation);
- returns through the shadow's own `fin()`, **without `noOrder`**, so the normal reorder suggestion is kept (MOQ and pack rules
  apply);
- sets `basis = 'suspected fading'`;
- adds the advisory wording. Zero route: "Demand may be fading: *n* recorded months with no sales after regular demand". Collapse
  route: "sales down to *x*%". From 12 zero months: "12 or more months without sales". Always: "Stocked as an occasional seller,
  never below the approved reorder point; please review whether to keep stocking it". A floor explanation, then the Occasional
  policy's own reasons. The six-upload wording is **not** implemented (it needs forecast history; the months-based wording is the
  fallback, as specified).

**Identifiable.**
- A constant `FADING_S1 = true`.
- The shadow version is now **`stage3c-p2-v5-fading-s1`**, so forecast-history method sets differ from v4.
- `CGShadow.FADING_S1` is exported, and every shadow item carries `ver`.

**Reversible.**
- Setting `FADING_S1 = false` restores exactly `stage3c-p2-v4`, including its version string.
- A per-call option `{fadingStage1: false}` gives the v4 branch for analysis and tests. It is part of the `forResult` cache key.

**Unchanged:**
- detection: `CGProfile` is untouched;
- the Occasional branch;
- every other segment;
- the approved calculations: `calculations.js` is untouched;
- `engine-api.js`, the screens and the import code.

---

## 2. Test results (all executed on the implemented code)

| # | What | Result |
|---|---|---|
| **T1** | Every suspected cut with demand in the last 24 months (`tools/fading-stage1/run-impl.js`, 3 seeds × 30 and 60 days). Checks: ROP > 0, ≥ `ropR`, ≥ occ.rop; SS ≥ `ssR`, ≥ occ.ss; ROP = ltDemand + SS; 'reorder point'; basis; an order whenever position ≤ ROP | **verified pass**: 4,157 cuts plus 2,640 repeated-gap cuts per lead time, 0 exceptions. 2,501 (30 days) and 2,987 (60 days) cuts were at or below ROP, and **all** received an order. |
| **T2 (a)** | Flagged intermittent and lumpy cuts against their own Occasional (24-month) policy | **verified pass**: 31 cuts per lead time, 0 exceptions |
| **T2 (b)** | Every unflagged cut: the implementation against the v4 branch, field for field | **verified pass**: 18,883 plus 7,440 cuts per lead time, all identical |
| **T3** | Replay demand served ≥ approved − 2 points, every group and seed | **verified pass** (§3): the implementation's replay equals the v3 control exactly |
| **T4 (a)** | Genuine-fade excess ≤ 1.05 × approved | **FAIL, as expected and accepted provisionally (Option C)**: library fades 1.16–1.25, long fades 1.46–1.66 (identical to v3). Fading stays excluded from switch-over. |
| **T4 (b)** | Stock-outs ≤ approved (gap return, repeated gaps) | **verified pass** (identical to v3) |
| **T5** | `run-t5-detection.js` (21 hand cases) and `run-t5-repeat.js` + oracle (84 cuts) on the implemented code | **verified pass**: 21/21 and 84/84. Both outputs are byte-identical to the v2 and v3 outputs, and the exit-lag output is byte-identical too. |
| **T6** | `equivalence.js`: Tag-7 against the implementation, 25 workbooks | **verified pass: 25/25 identical in RUN=1 mode and 25/25 in emulation mode** (`fading-stage1/impl-t6-equivalence.txt`) |
| New | `tests/test-stage3c-fading-stage1.js` (not registered; registration needs your approval) | **verified: 31 passed, 0 failed.** Covers hand-worked floors (Occasional governs, ROP floor binds, SS floor binds, floors not calculable, workbook ROP ignored), the switch, wording, MOQ, detection cases, and the 480-product library (every non-Fading product identical on and off; ordinary Occasional keeps its policy; customer-facing rows unchanged). |
| Identity | `check-impl-vs-v4.js`: the implementation against the pre-implementation engine, **all 2,880 library series** (6 variants) of 3 seeds plus the v3 groups, at 3 cuts | **verified pass** (27 runs). Every run had identical `analyse()` rows, profiles and approved forecasts. Every non-Fading shadow policy was identical apart from `ver`, and only suspected products changed. `CGEngine.runEngine` was identical on every full-length run (0 differing paths). |
| A1 tool | `inventory-eval-scenarios.js` (the tool behind the saved A1 outputs) run on the implementation | **verified**: Fast & steady, Variable, Occasional and Too little history are **identical** to the saved `inventory-eval-v4-30d/60d.json`. Only the Fading row (3 products, the false positives) and the All-products row change. |
| **Full tier** | `run-all.sh --full` in a throwaway copy of the working tree | **70 tests passed (+ pre-flight) of 79; 2 FAIL, 5 BLOCKED, 2 REDUCED, 0 ERROR.** FAIL 1: `check-control`, unchanged from before this round (the 4 changed protected lines of the reduced Tag-9 variant). FAIL 2: `stage3c-shadow`, 2 of 24 checks, **caused by this implementation** (§4). BLOCKED and REDUCED are as before and are not PASS. |

**How shadow results are kept away from customer-facing outputs (verified):**
- T6 equivalence is 25/25 in both modes;
- the identity check found `analyse()` and `runEngine` identical on every full-length run;
- the new test confirms `R.fg` and `R.rm` are unchanged after both shadow runs.

**Full-tier count note.** Last round I reported "72 passed (+ pre-flight)" with only `check-control` failing. This run's PASS
figure is 71 including the pre-flight row, i.e. 70 tests, with one test (`stage3c-shadow`) moving from PASS to FAIL. That implies
the previous round had 71 tests passing and the reported 72 included the pre-flight row. I cannot re-open that log to confirm this,
so treat the earlier figure as possibly over-stated by one.

---

## 3. Reproduction of the v3 results

**Financial and lookback results (verified, tolerance 0).**
- The v3 tools were rerun on a throwaway copy of the working tree with `js/forecasting.js` restored to `deff1c5`. All five v3
  outputs are **byte-identical** to the files delivered last round: `v3-replay-lt30/60`, `v3-replay-lt30-v2days`,
  `v3-lookback-patch-check`, `v3-t5-repeat-engine`. So the lookback-window table and the £ tables of spec v3 §2 and §4 reproduce
  exactly.
- The implementation's own replay (`run-impl.js`) was compared with the v3 prototype's control (`c24`), today's shadow, the
  literal shadow and approved. That is **9,600 product × policy comparisons per lead time, all exactly equal**
  (`impl-vs-v3-reproduction.json`). Per suspected cut, the implemented ROP and SS differ from the prototype formula by at most
  **0** (bit-identical).
- The lookback windows (6/12/18 months) are **not** in the implementation: the approved design is 24 months. Their v3 results
  still stand from the prototype, and they reproduce byte-for-byte.

---

## 4. Conflicts found (stopped; not resolved without your approval)

**C1. `tests/test-stage3c-shadow.js` (protected)** has 2 failing checks.
- Line 55 ("fading: no safety stock, no order suggestion") asserts `ss === 0`, `order === 0`, `policy === 'run down'`.
- Line 69 ("segment rules hold across the library") asserts every Fading item has `order === 0`.
- Both encode the v4 Fading policy that Stage 1 replaces by your decision.
- **I did not change the test.** Weakening it would hide the change; changing it needs your line-by-line approval (P-009).
- **Proposed amendment** (`FADING-STAGE1-PROTECTED-TEST-PROPOSAL.patch`, **not applied**):
  - keep the original v4 assertion, but run it through `{fadingStage1: false}` (so the reversible branch stays protected);
  - add a Stage 1 assertion: basis 'suspected fading', 'reorder point', ROP = ltDemand + SS;
  - change the library check to "every Fading item is on the Stage 1 reorder-point policy".
- **Verified** in a throwaway copy: the amended file gives 25 passed, 0 failed (24 + 1 new check). It needs a new protected line in
  `checksums.txt` and an accepted count of 25: both are your decision.

**C2. `tests/stage3c/manual-20.js` (protected; Phase 2 hand-reproduction evidence).**
- Items 19 and 20 (Fading) now show "NO": the tool's own arithmetic expects SS 0, and the shadow now gives SS 9.6104 and 52.8819
  (`impl-manual-20-output.md`).
- It is not a tier test, so it does not affect the tier count.
- **Not changed.** Proposal: add two Stage 1 items worked by hand (the consistent formula), and keep the v4 items through the
  switch. This needs your approval as a protected-file change.

---

## 5. Aggregate financial analysis: a hypothetical 500-product customer (synthetic)

**Construction** (`tools/fading-stage1/financial-500.py`; one customer per seed, so 3 customers per lead time). Only products
already replayed through the implemented code are used:
- **25 long fades:** evenly spaced through the 80 long-fade products (index ⌊i × 80 / 25⌋), so 13 built from smooth and 12 from
  erratic series, with fade months 14/18/22 and zero / 3–12% fades in rotation.
- **25 repeated gaps:** the same 25 positions of the four-cycle series (a worst-case construct; see spec v3 §5).
- **450 standard products:**
  - all 360 other library products (40 each of smooth, trend up, trend down, seasonal, erratic, level shift up, level shift down,
    outliers, new);
  - 40 intermittent and 40 lumpy;
  - the first 10 genuine library fades.

**Totals are sums of individual product results, never a median times a count:**
- excess value = Σ each product's average value of stock not needed in the next 90 days;
- stock value = Σ average on-hand value;
- stock-outs = Σ events per product-year;
- demand served = units served ÷ units demanded.

**Policies compared:**
- approved (`ropR`);
- today's shadow: the v2 replay definition, which reorders at its ROP;
- today's shadow, literal: no reorder while suspected;
- Stage 1 (the implementation).

**Lead time 30 days** (seeds 20261128 / 20261205 / 20261212)

| Measure | Approved | Today's shadow | Today's shadow, literal | Stage 1 | Stage 1 − approved | Stage 1 − today's shadow |
|---|---|---|---|---|---|---|
| Excess stock value | £3,048,108 / £2,850,392 / £2,101,699 | £4,678,412 / £3,877,219 / £2,786,889 | £4,678,257 / £3,877,668 / £2,787,361 | £5,343,069 / £4,594,852 / £3,189,276 | +£2,294,961 / +£1,744,460 / +£1,087,577 | **+£664,657 / +£717,633 / +£402,387** |
| Average stock value | £8,399,410 / £8,057,494 / £7,187,941 | £9,909,343 / £8,898,424 / £7,685,506 | £9,908,634 / £8,897,905 / £7,685,237 | £10,579,019 / £9,628,004 / £8,095,910 | +£2,179,609 / +£1,570,510 / +£907,969 | +£669,676 / +£729,580 / +£410,404 |
| Stock-out events per year | 808 / 728 / 690 | 726 / 659 / 656 | 761 / 722 / 709 | 701 / 629 / 632 | −107 / −99 / −57 | **−25 / −30 / −24** (−60 / −93 / −77 against the literal shadow) |
| Demand served | 95.06% / 95.16% / 95.68% | 95.87% / 96.09% / 96.42% | 95.86% / 96.07% / 96.40% | 95.87% / 96.12% / 96.42% | +0.81 / +0.96 / +0.75 pts | +0.01 / +0.03 / +0.01 pts |

| Group (30 days) | Approved | Today's shadow | Stage 1 | Stage 1 − shadow | Stock-outs per year: shadow → Stage 1 (literal shadow) | Stage 1 ÷ approved, £-weighted / equal-cost |
|---|---|---|---|---|---|---|
| 25 long fades | £927,004 / £953,442 / £542,300 | £912,722 / £717,093 / £430,212 | £1,554,683 / £1,389,005 / £797,645 | +£641,961 / +£671,912 / +£367,433 | 13 → 0 (44) / 15 → 0 (74) / 21 → 0 (74) | 1.677/1.704 · 1.457/1.451 · 1.471/1.458 |
| 25 repeated gaps | £500,201 / £639,014 / £422,327 | £858,266 / £958,300 / £572,243 | £880,890 / £999,285 / £601,208 | +£22,624 / +£40,985 / +£28,965 | 0 → 0 (0) in every seed | 1.761/1.779 · 1.564/1.653 · 1.424/1.450 |
| 450 standard | £1,620,903 / £1,257,936 / £1,137,072 | £2,907,425 / £2,201,825 / £1,784,434 | £2,907,496 / £2,206,562 / £1,790,423 | +£71 / +£4,737 / +£5,989 | 713 → 701 (717) / 644 → 629 (648) / 635 → 632 (635) | 1.794/1.804 · 1.754/1.752 · 1.575/1.663 |

**Lead time 60 days**

| Measure | Approved | Today's shadow | Today's shadow, literal | Stage 1 | Stage 1 − approved | Stage 1 − today's shadow |
|---|---|---|---|---|---|---|
| Excess stock value | £5,275,595 / £4,972,126 / £3,708,638 | £7,091,305 / £6,423,332 / £4,856,362 | £7,091,962 / £6,424,791 / £4,856,241 | £8,252,927 / £7,532,555 / £5,534,877 | +£2,977,332 / +£2,560,429 / +£1,826,239 | **+£1,161,622 / +£1,109,223 / +£678,515** |
| Average stock value | £11,703,910 / £11,318,832 / £9,988,689 | £13,689,677 / £12,790,449 / £11,226,346 | £13,689,826 / £12,790,650 / £11,225,558 | £14,856,309 / £13,910,233 / £11,912,662 | +£3,152,399 / +£2,591,401 / +£1,923,973 | +£1,166,632 / +£1,119,784 / +£686,316 |
| Stock-out events per year | 1,002 / 868 / 885 | 804 / 700 / 706 | 843 / 765 / 753 | 781 / 661 / 685 | −221 / −207 / −200 | **−23 / −39 / −21** (−62 / −104 / −68 against the literal shadow) |
| Demand served | 94.03% / 94.35% / 94.81% | 94.89% / 95.57% / 95.94% | 94.88% / 95.55% / 95.92% | 94.91% / 95.60% / 95.95% | +0.88 / +1.25 / +1.15 pts | +0.01 / +0.03 / +0.02 pts |

| Group (60 days) | Approved | Today's shadow | Stage 1 | Stage 1 − shadow | Stock-outs per year: shadow → Stage 1 (literal shadow) | Stage 1 ÷ approved, £-weighted / equal-cost |
|---|---|---|---|---|---|---|
| 25 long fades | £1,391,442 / £1,426,900 / £830,886 | £1,160,210 / £1,033,987 / £684,519 | £2,190,778 / £2,028,691 / £1,303,826 | +£1,030,568 / +£994,704 / +£619,307 | 15 → 0 (51) / 20 → 0 (85) / 21 → 0 (68) | 1.575/1.595 · 1.422/1.414 · 1.569/1.528 |
| 25 repeated gaps | £865,567 / £1,120,857 / £746,956 | £1,584,519 / £1,856,866 / £1,166,483 | £1,714,187 / £1,961,410 / £1,213,729 | +£129,668 / +£104,544 / +£47,246 | 0 → 0 (0) in every seed | 1.980/2.038 · 1.750/1.827 · 1.625/1.636 |
| 450 standard | £3,018,586 / £2,424,368 / £2,130,797 | £4,346,576 / £3,532,478 / £3,005,360 | £4,347,962 / £3,542,454 / £3,017,322 | +£1,386 / +£9,976 / +£11,962 | 789 → 781 (792) / 680 → 661 (680) / 685 → 685 (685) | 1.440/1.440 · 1.461/1.448 · 1.416/1.472 |

**Sensitivity of Stage 1 − today's shadow** (excess value, whole customer):

| Variant | 30 days | 60 days |
|---|---|---|
| Main (evenly spaced; 4-cycle repeated gaps) | +£664,657 / +£717,633 / +£402,387 | +£1,161,622 / +£1,109,223 / +£678,515 |
| 2-cycle repeated gaps instead | +£687,700 / +£743,645 / +£414,709 | +£1,219,649 / +£1,232,781 / +£690,630 |
| Long fades = the first 25 (all smooth-based) | +£239,159 / +£268,474 / +£234,726 (long fades 1.04–1.10 × approved) | +£349,907 / +£394,569 / +£356,468 (1.25–1.28) |
| Long fades = the last 25 (all erratic-based) | +£1,108,437 / +£757,487 / +£973,502 (1.65–1.91) | +£2,185,719 / +£1,289,379 / +£1,487,975 (1.61–1.83) |

**What this shows (synthetic):**
- **Stage 1's cost for this customer is almost entirely its 25 long fades.** It is +£0.40M to +£0.72M of excess value at 30 days
  and +£0.68M to +£1.16M at 60 days against today's shadow. The repeated gaps add £23k–£130k, and the 450 standard products add
  £71 to £12k.
- **In return:** about 21–39 fewer stock-out events a year against today's shadow as replayed (60–104 fewer against the literal
  shadow), and the long fades' own stock-outs fall to 0. Demand served barely moves (+0.01 to +0.03 points).
- **Most of the difference between the customer's approved and shadow totals is not Stage 1.** About £1.3M at 30 days for seed
  20261128 comes from today's existing shadow on the 450 standard products, before Stage 1 is applied.
- **The result is very sensitive to what kind of product fades.** Smooth-based long fades cost about a third as much as
  erratic-based ones. The real mix is unknown.

**Unit costs and cost invariance (stated precisely):**
- The Northstar unit costs (£18.62–£143.32) are **illustrative**, not customer values.
- **Each product's** excess ratio (Stage 1 ÷ approved) is **cost-invariant**: its unit cost multiplies both sides.
- A **group** ratio is a cost-weighted average. It is invariant to any **uniform** change of costs (all costs × k), but not to a
  change in **relative** costs.
- **Measured:** with every unit cost set equal, the 25-long-fade ratio moves by at most 0.04 (for example 1.569 → 1.528). The
  standard group moves by up to 0.09.
- So "the long-fade ratio is cost-invariant" holds per product and under uniform scaling. The group ratio is approximately, not
  exactly, invariant.

**Limitations:**
- one hypothetical mix; three seeds; synthetic demand;
- the repeated-gap scenario has no stock-outs under any policy, so it does not test availability;
- the long-fade realism is unknown (spec v3 §3);
- the 25-product samples make the totals sensitive to selection (table above);
- replay windows differ by group: months 24–35 for 36-month products, 20–47 for the four-cycle series;
- the excess value is a hindsight measure (stock not needed in the next 90 days).

---

## 6. T7 decision framework (review thresholds, not automatic policy changes)

**Measurements on the first real dataset (with the discontinued / paused / active list):**
- **E**: the long-fade excess ratio, Stage 1 ÷ approved, summed over discontinued products in the replay;
- **FS**: false suspicion, the share of active product-months suspected;
- **R**: recall, the share of discontinued products suspected within 6 months of their last sale;
- **LF**: the share of the range that is discontinued.

**Changes to policy or detection always need your separate approval.**

| Observation on real data | Threshold | Action (review only) |
|---|---|---|
| Long-fade excess at or above the synthetic range | E ≥ 1.46 | Investigate, and **test Gated-6 on the customer's data**. Check T2 (no false-positive intermittent or lumpy product below its own policy), excess £, and stock-outs on paused products. Keep Option C until you decide. |
| Excess between "materially lower" and the synthetic range | 1.30 ≤ E < 1.46 | Treat as consistent with synthetic. Keep Option C; no investigation needed. *(The 1.30 boundary is my proposal: below every synthetic 24-month result, and near the 6-month-window band.)* |
| Materially lower excess | E < 1.30 | **Assess whether the synthetic T4 (a) failure was unrealistic.** Compare real fade shapes (gradual or step, depth, residual sales) with the long-fade construction. If E ≤ 1.05, T4 (a) would pass on real data; report it, and do not change the criterion. |
| False suspicion within the provisional target | FS ≤ 2% | Meets T7 (provisional) |
| False suspicion above target | 2% < FS ≤ 5% | **Report and hold the design.** No detection change. Note that the synthetic intermittent rate (1.0–2.3%) already brushes 2%. |
| False suspicion high | FS > 5% | **Prepare a detection redesign proposal before any switch-over.** Detection stays unchanged until you approve. |
| Recall below target | R < 90% within 6 months | Report. Not in your list: I propose treating it like 2% < FS ≤ 5% (report, hold, no change). |
| Few long fades | LF < 2% of the range | **Assess whether aggregate exposure is small:** sum the Stage 1 − shadow excess £ over the discontinued products, against the customer's total stock value. |
| Moderate share | 2% ≤ LF ≤ 10% | Assess the aggregate £ (as in §5) against the stock-out reduction on paused products; no default action. |
| Many long fades | LF > 10% | **Assess whether aggregate exposure is material, and investigate Gated-6.** If E ≥ 1.46 as well, this is the highest-priority case. |
| Paused products (always) | — | Report exit lag, stock-outs and excess against approved and today's shadow. This is where the Stage 1 safety benefit should appear. If paused products show no stock-out benefit, the case for Option C weakens. Report it. |

**Combinations:**
- When several rows apply, the most conservative action wins: a detection proposal (FS > 5%) comes before Gated-6 testing.
- Nothing in this table enables Fading in switch-over.

---

## 7. Month-length correction: exactly what changed

**Method (verified).** Each replay tool was run twice on the pre-implementation engine, once as it is and once with **only** the
month-length list set to the calendar (Nov–Oct: 30, 31, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31). Every output field was compared
(`tools/fading-stage1/month-length/`, `fading-stage1/month-length/month-length-findings.json`).

**(a) The v2 Fading results** (`run-t1-t4.js`; v2 used 31, 30, 31, 31, 28, 31, 30, 31, 30, 31, 31, 30 for Nov–Oct):

| | 30 days | 60 days |
|---|---|---|
| Fields compared | 1,003 | 1,003 |
| Fields changed | 550 | 528 |
| T1, T2, floor statistics, state changes (162 fields) | **unchanged** | **unchanged** |
| Replay section (T3 / T4 values, stock £, stock-outs) | 550 of 840 changed | 528 of 840 changed |
| Largest change in a T4 ratio | 0.020 | 0.008 |
| Largest change in a T3 difference | 0.57 points | 0.51 points |
| Pass / fail labels that changed | **none** | **none** |

The changed ratios include:
- genuine T4, seed 20261205: 1.233 → 1.253;
- genuine T3, seed 20261205: −0.83 → −0.62 points;
- lumpy T3, seed 20261128: 10.68 → 10.92.

The full list is in the findings file.

Results that do not use the replay are unaffected: T5, exit lag, the detection study and the floor-binding shares. **The v2 document
statements derived from the replay are affected by up to these amounts:** the T3 and T4 tables, and "gap-return stock costs +44% to
+76%". No v2 conclusion changes.

**(b) Outside Fading: the A1 inventory evaluation has the same kind of error.** `tests/stage3c/inventory-eval.js` and
`inventory-eval-scenarios.js` (protected; they produce the saved A1 outputs) use 30, 31, **30, 31**, 31, **28**, 31, 30, 31,
**30, 31**, 31 for Nov–Oct. The calendar is 30, 31, **31, 28**, 31, **30**, 31, 30, 31, **31, 30**, 31.
- **Reproduction:** the as-is runs reproduce the saved `inventory-eval-v4-30d.json` and `-60d.json` byte for byte.
- **Fields changed by the correction:** 221 of 302 (30 days) and 232 of 302 (60 days).
- **One A1 verdict changes, at both lead times: Fast & steady moves from "non-inferior (upper bound ≤ 1.02)" to "superior (upper
  bound < 1.00)".**
  - The 95% interval's upper bound moves from 1.0003 to 0.9984 (30 days) and from 1.0044 to 0.9956 (60 days).
  - The change is in the favourable direction, but it shows the reported verdict sat on a boundary that month lengths can tip.
- **Every other verdict is unchanged.**
- **Occasional example:** stock at the 95% target moves from £236,090 / £359,610 (approved / shadow) to £237,859 / £361,212 at
  30 days. The reported "+£123,520" becomes +£123,353.
- **I did not change either tool** (protected; approved outputs). Correcting them is your decision. It would change approved A1
  outputs.

---

## 8. Changed files (working tree; all uncommitted)

**Changed this round:**
- `js/forecasting.js`: the Stage 1 block, the switch, the version, the cache key, the export. +23 / −3 lines. Full diff:
  `FADING-STAGE1-IMPLEMENTATION.patch`.

**New this round:**
- `tests/test-stage3c-fading-stage1.js` (31 checks; **not registered**; its full text is in the same patch);
- `stage3-design/stage3c/phase2/`: `FADING-STAGE1-IMPLEMENTATION-REPORT.md` (this file), `FADING-STAGE1-IMPLEMENTATION.patch`,
  `FADING-STAGE1-PROTECTED-TEST-PROPOSAL.patch` (not applied);
- `stage3-design/stage3c/phase2/tools/fading-stage1/`: `run-impl.js`, `check-impl-vs-v4.js`, `compare-impl-v3.py`,
  `financial-500.py`; and `month-length/`: `run-t1-t4-calendar.js` (v2's script with only the month list changed),
  `run-inventory-eval-calendar.sh`, `compare-month-length.py`;
- `stage3-design/stage3c/phase2/fading-stage1/`:
  - implementation runs: `impl-replay-lt30.json`, `impl-replay-lt60.json`, `impl-vs-v3-reproduction.json`,
    `impl-vs-v4-identity.json`, `impl-t6-equivalence.txt`, `impl-full-tier-summary.txt`;
  - T5 and exit lag on the implementation: `impl-t5-detection.json`, `impl-t5-repeat-engine.json`, `impl-t5-repeat.json`,
    `impl-exit-lag.json`;
  - other evidence: `impl-a1-inventory-eval-scenarios-lt30/60.json`, `impl-manual-20-output.md`, `impl-reproduction-check.txt`,
    `financial-500.json`;
  - `month-length/` (8 tool outputs, 2 calendar replays, `month-length-findings.json`).

**Not touched:** every protected test, the registry (`accepted-results.json`, `checksums.txt`), frozen documents, the v2 and v3
specifications and their outputs, `calculations.js`, `engine-api.js`, the screens, and `main`.

The earlier uncommitted work (the reduced Tag-9 variant, earlier documents) is unchanged. The local commit `deff1c5` is still
unpushed.

**Artefacts from test runs:**
- the full tier ran in `/tmp/scie-full` (a throwaway copy) and wrote its logs there, not to the repository;
- the T6, v3-reproduction and month-length runs used `/tmp` copies;
- `tests/stage3c/manual-20.js` writes to stdout only.

---

## 9. Reproduction (from `stage3-design/stage3c/phase2`, `NODE_PATH` holding `xlsx`; deterministic)

```
# implementation (working-tree js)
node ../../../tests/test-stage3c-fading-stage1.js                                   # 31 checks
node tools/fading-stage1/run-impl.js 30 > fading-stage1/impl-replay-lt30.json        # T1-T4 on the implementation, about 10 min each
node tools/fading-stage1/run-impl.js 60 > fading-stage1/impl-replay-lt60.json
python3 tools/fading-stage1/compare-impl-v3.py > fading-stage1/impl-vs-v3-reproduction.json   # exit 1 on any difference
node tools/fading-stage1/run-t5-detection.js; node tools/fading-stage1/run-t5-repeat.js > fading-stage1/v3-t5-repeat-engine.json
python3 tools/fading-stage1/t5-repeat-oracle.py
python3 tools/fading-stage1/financial-500.py > fading-stage1/financial-500.json
# pre-implementation copy: a throwaway copy of the app with js/forecasting.js from deff1c5 (git show HEAD:...), e.g. /tmp/app-v4/<app>
node tools/fading-stage1/check-impl-vs-v4.js /tmp/app-v4/<app> > fading-stage1/impl-vs-v4-identity.json
SCIE_APP=/tmp/app-v4/<app> node tools/fading-stage1/run-v3-replay.js 30      # byte-identical to fading-stage1/v3-replay-lt30.json (likewise 60, V2DAYS=1, patch check)
# T6 (from the app folder; Tag-7 js from git archive v0.7-tests-approved-7)
RUN=1 NEWREAD='{"cellText":false,"cellHTML":false,"dense":true}' node stage3-design/stage3c/phase1/equivalence.js <tag-7 app> . tests/fixtures <5000x36.xlsx> <optional-columns.xlsx>
# full tier, in a throwaway copy of the repository
bash tests/run-all.sh --full
# month lengths (pre-implementation copy)
SCIE_APP=/tmp/app-v4/<app> node tools/fading-stage1/month-length/run-t1-t4-calendar.js 30 > fading-stage1/month-length/t1-t4-calendar-lt30.json   # and 60
bash tools/fading-stage1/month-length/run-inventory-eval-calendar.sh /tmp/app-v4/<app> 30 fading-stage1/month-length [inventory-eval-scenarios.js]   # and 60
python3 tools/fading-stage1/month-length/compare-month-length.py > fading-stage1/month-length/month-length-findings.json
```

**Script dependencies:**
- `run-impl.js` and `check-impl-vs-v4.js` need `common-v3.js`, which needs `common.js`;
- `compare-impl-v3.py` needs the impl and v3 replay outputs;
- `financial-500.py` needs the impl replay outputs;
- `compare-month-length.py` needs the v2 outputs, the calendar outputs and the saved A1 outputs.

---

## 10. Outstanding limitations and the next recommended action

**Limitations:**
- **All evidence is synthetic.** T7 (real data) is not executed.
- **Two protected-file conflicts (C1, C2) are unresolved.** Until C1 is decided, the full tier carries a second FAIL.
- **The new test is not registered**, so it is not run by the tier.
- **The six-upload wording is not implemented.** It needs forecast history; the months-based wording is the fallback.
- **Not checked:** the preview screen showing the new `why` lines on a physical Android phone. It renders `why` as before, so it is
  expected to work, but it is untested.
- **The A1 month-length error (§7 b)** affects approved outputs and is not corrected.

**Next recommended action:** decide C1, the protected-test amendment. It is the only change needed to make the full tier reflect
Stage 1 without hiding the v4 branch. Then decide whether to register `test-stage3c-fading-stage1.js`. Both come before any commit.

---

## Proactive Engineering Findings

1. **The A1 month lengths are wrong in protected tools** (§7 b). *Confirmed* behaviour.
   - **Priority:** MEDIUM. One approved verdict (Fast & steady) sits on a boundary that the correction tips. The change is
     favourable, but the recorded basis is wrong.
   - **Impact:** no customer output; it concerns evidence quality.
   - **Action:** a dated correction of both tools, then the A1 outputs regenerated (needs your approval: they are approved outputs).
   - **Testing:** rerun A1; compare verdicts.
2. **The month-length lists were hand-typed in at least three tools.** *Confirmed.*
   - **Priority:** LOW.
   - **Action:** derive them from the calendar (as `common-v3.js` `daysOf` now does) in any future tool.
3. **The financial exposure depends heavily on the shape of the fading product** (smooth-based about a third of erratic-based; §5).
   *Synthetic, unverified on real data.*
   - **Priority:** MEDIUM for commercial messaging. Do not quote a single £ figure to customers.
   - **Action:** make T7 report exposure by demand pattern before fading.
4. **Today's shadow already holds +£0.7M–£1.6M more excess than approved for the 500-product customer** (30 days), before Stage 1,
   almost all of it in the 450 standard products. *Synthetic.*
   - **Priority:** MEDIUM. This is A1 territory (Variable and Occasional are already "not measurable" or "inconclusive"); it is
     outside Fading.
   - **Action:** none now; keep it visible in the Phase 2 decisions.
