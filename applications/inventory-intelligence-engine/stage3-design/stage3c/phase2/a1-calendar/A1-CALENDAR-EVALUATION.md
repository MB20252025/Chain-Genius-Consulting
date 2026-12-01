# A1 calendar-correct evaluation, version a1-calendar-v1 (29 Nov 2026)

**Status:**
- This is a **separately versioned evaluation. It is NOT approved.**
- The approved A1 evaluation stays authoritative until you decide otherwise. Its tools (`tests/stage3c/inventory-eval.js`,
  `tests/stage3c/inventory-eval-scenarios.js`) and its outputs (`../inventory-eval-v4-30d.json`, `../inventory-eval-v4-60d.json`) are
  unchanged.
- All results are **synthetic** (the Stage 3C held-out library).

## 1. What this evaluation is

| Item | Value |
|---|---|
| Evaluator version | `a1-calendar-v1` |
| Evaluator | `inventory-eval-calendar.js` (this folder): a wrapper; it modifies nothing on disk |
| Source of the evaluation logic | the protected `tests/stage3c/inventory-eval-scenarios.js`, run unchanged apart from the one line below. The wrapper refuses to run unless the file's SHA-256 is `f9babf18…` (the protected hash). |
| The only change (in memory) | `const DIM = [30, 31, 30, 31, 31, 28, 31, 30, 31, 30, 31, 31];` → the calendar lengths of the replayed months (November 2025–October 2026), **computed from the calendar** by `Date.UTC`, not typed: `[30, 31, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31]` |
| Engine | `js/` at commit `deff1c5` (shadow `stage3c-p2-v4`): the engine that wrote the approved outputs. `reproduce.sh` rebuilds it with `git archive`. |
| Outputs | `inventory-eval-a1-calendar-v1-30d.json`, `inventory-eval-a1-calendar-v1-60d.json`, each with a `provenance` block: evaluator, the wrapper's and the tool's hashes, the replacement made, the months and their lengths, hashes of every engine file, lead time, node and xlsx versions |
| Comparison | `compare-a1.py` → `a1-calendar-v1-comparison.json` (every field: old, new, changed or not) |
| Determinism | fixed seeds inside the tool; no clock in any output. A rerun gives identical files. |
| Non-interference proof | `--asis` runs the same wrapper without the replacement. It reproduces both approved outputs **byte for byte** (verified at both lead times, in `reproduce.sh`). |

**A note on the replayed months.** The tool's comment says "Nov 2026 .. Oct 2027". The library series actually end in October
2026, so the replayed months are November 2025–October 2026. Neither period contains a leap February, so the corrected lengths are
the same either way.

## 2. Old against corrected results

**Lead time 30 days** (221 of 302 fields change)

| Segment | Stock ratio at equal availability (approved → calendar) | 95% interval | Verdict (approved → calendar) | Availability at 95% target, approved / shadow | Stock £ at 95% target, approved / shadow | Stock-outs per product-year, approved / shadow |
|---|---|---|---|---|---|---|
| Fast & steady | 0.964 → 0.9638 | 0.9213–1.0003 → 0.9194–0.9984 | non-inferior (upper bound <= 1.02) → **superior (upper bound < 1.00)** (CHANGED) | 0.9563 / 0.9527 → 0.9568 / 0.9535 | £4,821,416 / £4,488,094 → £4,823,753 / £4,486,370 | 1.648 / 1.797 → 1.708 / 1.838 |
| Variable | not bracketed → not bracketed | 0.9431–1.2383 → 0.9334–1.2364 | not measurable (95% not bracketed) → **not measurable (95% not bracketed)** | 0.8765 / 0.9425 → 0.8775 / 0.9429 | £1,363,834 / £2,070,247 → £1,365,600 / £2,068,294 | 0.8 / 0.556 → 0.8 / 0.533 |
| Occasional | not bracketed → not bracketed | 0.9918–1.4084 → 0.998–1.4184 | not measurable (95% not bracketed) → **not measurable (95% not bracketed)** | 0.8294 / 0.8831 → 0.8295 / 0.8835 | £236,090 / £359,610 → £237,859 / £361,212 | 1.118 / 0.395 → 1.092 / 0.382 |
| Fading | not bracketed → not bracketed | — → — | not measurable (95% not bracketed) → **not measurable (95% not bracketed)** | 0.8918 / 0.4285 → 0.8941 / 0.4285 | £4,577 / £1,724 → £4,577 / £1,720 | 4.333 / 20.667 → 4.333 / 20.667 |
| Too little history | not bracketed → not bracketed | — → — | not measurable (95% not bracketed) → **not measurable (95% not bracketed)** | 0.0103 / 0.0103 → 0.01 / 0.01 | £1,960 / £1,960 → £1,967 / £1,967 | 12.292 / 12.292 → 12.292 / 12.292 |
| All products | not bracketed → not bracketed | 0.9788–1.0842 → 0.9802–1.0835 | not measurable (95% not bracketed) → **not measurable (95% not bracketed)** | 0.9225 / 0.927 → 0.923 / 0.9277 | £6,427,878 / £6,921,636 → £6,433,756 / £6,919,562 | 2.048 / 2.112 → 2.084 / 2.136 |

**Lead time 60 days** (232 of 302 fields change)

| Segment | Stock ratio at equal availability (approved → calendar) | 95% interval | Verdict (approved → calendar) | Availability at 95% target, approved / shadow | Stock £ at 95% target, approved / shadow | Stock-outs per product-year, approved / shadow |
|---|---|---|---|---|---|---|
| Fast & steady | 0.9516 → 0.9443 | 0.9027–1.0044 → 0.9003–0.9956 | non-inferior (upper bound <= 1.02) → **superior (upper bound < 1.00)** (CHANGED) | 0.9421 / 0.9476 → 0.9419 / 0.9482 | £6,663,278 / £6,610,215 → £6,666,706 / £6,612,340 | 1.921 / 1.778 → 1.933 / 1.819 |
| Variable | 0.9663 → 0.9758 | 0.8923–1.0872 → 0.8977–1.0922 | inconclusive (upper bound > 1.02) → **inconclusive (upper bound > 1.02)** | 0.9061 / 0.9563 → 0.9056 / 0.9562 | £1,914,316 / £2,534,092 → £1,916,887 / £2,541,211 | 1.378 / 1.067 → 1.378 / 1.022 |
| Occasional | not bracketed → not bracketed | 0.9258–1.4057 → 0.916–1.3987 | not measurable (95% not bracketed) → **not measurable (95% not bracketed)** | 0.8497 / 0.907 → 0.8499 / 0.9073 | £335,530 / £492,308 → £336,434 / £492,756 | 1.197 / 0.618 → 1.211 / 0.645 |
| Fading | not bracketed → not bracketed | — → — | not measurable (95% not bracketed) → **not measurable (95% not bracketed)** | 0.8657 / 0.5592 → 0.8565 / 0.5501 | £5,971 / £2,458 → £6,013 / £2,494 | 6.667 / 16.333 → 7 / 16.333 |
| Too little history | not bracketed → not bracketed | — → — | not measurable (95% not bracketed) → **not measurable (95% not bracketed)** | 0.0114 / 0.0114 → 0.0115 / 0.0115 | £2,537 / £2,537 → £2,530 / £2,530 | 12.25 / 12.25 → 12.167 / 12.167 |
| All products | not bracketed → not bracketed | 0.9556–1.0517 → 0.9545–1.0477 | not measurable (95% not bracketed) → **not measurable (95% not bracketed)** | 0.9138 / 0.9245 → 0.9136 / 0.925 | £8,921,632 / £9,641,609 → £8,928,570 / £9,651,332 | 2.315 / 2.156 → 2.324 / 2.179 |


## 3. Every affected metric and conclusion

**Fields changed:** 221 of 302 (30 days) and 232 of 302 (60 days).

**Unchanged:** the run settings (lead time, scenario options, product counts), the per-segment product counts, and the medians of
products served at the 95% target. The interval for "All products" changes, but its verdict ("not measurable") does not.

**Changed (all of them replay-derived):**
- the three-point and five-point availability-against-stock curves;
- availability at the 95% target;
- stock value at the 95% target;
- the stock ratio at equal availability and its 95% bootstrap interval;
- stock-outs and stock-out days per product-year;
- hindsight excess;
- orders and purchases;
- the product-level statistics (median stock ratio, shares served more or less, bracketed counts);
- the frozen-targets-only ratio (one segment).

**Size of the changes:**

| Metric | Size of change |
|---|---|
| Stock value at the 95% target | under 0.5% |
| Availability | at most 0.9 points (Fading, 60 days); otherwise at most 0.1 points |
| Stock-outs per product-year | up to about 4–5% (for example Variable shadow 0.556 → 0.533; Occasional shadow at 60 days 0.618 → 0.645; Fast & steady approved at 30 days 1.648 → 1.708) |

**Correction to my earlier summary:** the stock-out changes are larger than the "under 1%" I gave in the last round's report. That
figure applies only to stock values.

**Conclusions:**

| Segment | Change |
|---|---|
| **Fast & steady** | **The verdict changes at both lead times**, from "non-inferior (upper bound ≤ 1.02)" to "superior (upper bound < 1.00)" |
| Variable | unchanged: "not measurable" at 30 days, "inconclusive" at 60 days |
| Occasional | unchanged: "not measurable" |
| Fading | unchanged: "not measurable"; this segment is already labelled invalid |
| Too little history | unchanged: "not measurable" |
| All products | unchanged: "not measurable" |

## 4. Why the Fast & steady verdict changes

**The verdict rule** (in the protected tool):
- "superior" if the 95% interval's upper bound is below 1.00;
- "non-inferior" if it is at most 1.02.

**What actually moves.** The point estimate barely changes: 0.9640 → 0.9638 at 30 days, and 0.9516 → 0.9443 at 60 days. The
interval keeps about the same width. The upper bound moves from **1.0003 to 0.9984** (30 days) and from **1.0044 to 0.9956**
(60 days).

**Why it moves.** A few days of demand shift between months: for example January gains a day and February loses three relative to
the old list. That changes which day each unit lands on, so a handful of replenishment cycles and stock-outs fall differently. That
is enough to move an upper bound that was sitting 0.0003 above the line.

**What it means for the evidence:**
- **Both versions say the same thing in substance.** At equal availability, the Fast & steady shadow holds about 3.6% (30 days)
  and 4.8–5.6% (60 days) less stock than approved, and it is clearly within the 1.02 non-inferiority margin.
- **The approved verdict and the corrected verdict differ only in which side of 1.00 the upper bound falls.** That boundary is
  inside the sensitivity of the evaluation to small details. Neither "superior" claim should be relied on as robust.
- **Recommended wording, if you adopt the corrected evaluation:** "superior on the calendar-correct replay (upper bound 0.998 /
  0.996), non-inferior on the approved replay (1.000 / 1.004); the difference is within evaluation-detail sensitivity".
- **Which verdict governs is your decision.** Nothing here approves the corrected one.

## 5. Reproduction

From the repository root, with `NODE_PATH` holding `xlsx`:

```
bash applications/inventory-intelligence-engine/stage3-design/stage3c/phase2/a1-calendar/reproduce.sh
```

It rebuilds the `deff1c5` engine in a temp folder, proves the as-is runs are byte-identical to the approved outputs, writes the two
calendar-correct outputs and the comparison, then removes the temp folder.

## 6. Relationship to other evidence

- **Not affected:**
  - the Fading Stage 1 spec v3 and implementation evidence (the v3 harness already uses calendar month lengths: `common-v3.js`
    `daysOf`);
  - T1, T2 and T5;
  - every customer-facing output.
- **v2 Fading results:** affected by up to 0.020 on any T4 ratio and 0.57 points on any T3 difference, with no pass/fail change
  (`../fading-stage1/month-length/month-length-findings.json`). The v2 documents are kept as they are.
- **Next steps, if you want the corrected evaluation adopted:**
  1. Decide the governing verdict.
  2. Register this evaluator as a protected tool. Its own checksum line and an as-is equivalence check would be added under the
     usual P-009 rule, with each line approved individually.
  3. Record a dated note in the A1 record.
