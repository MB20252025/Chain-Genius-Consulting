# Proposal: month-length correction in the A1 replay evaluation (29 Nov 2026)

**Status:** proposal only. No protected tool and no approved output has been changed. All figures are synthetic and were measured
in throwaway copies; the evidence is in `fading-stage1/month-length/`.

## 1. The issue

The replay tools spread each replayed month's units over that month's days, using a hand-typed list of month lengths. The lists are
wrong for November–October:

| Tool | Status | List used (Nov … Oct) | Calendar |
|---|---|---|---|
| `tests/stage3c/inventory-eval.js` | protected; A1 evaluation | 30, 31, **30, 31**, 31, **28**, 31, 30, 31, **30, 31**, 31 | 30, 31, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31 |
| `tests/stage3c/inventory-eval-scenarios.js` | protected; wrote the saved A1 outputs `inventory-eval-v4-30d/60d.json` | the same list | the same calendar |
| `phase2/tools/fading-stage1/run-t1-t4.js` | analysis (v2 Fading) | 31, 30, 31, 31, 28, 31, 30, 31, 30, 31, 31, 30 | already superseded by the calendar-correct v3 harness |

**Total days are right (365); only how they are split between months is wrong.** So a month's demand lands on slightly wrong days.

## 2. Which calculations are affected

**Affected:** the day-by-day replay only. That covers:
- daily demand positions;
- stock on hand;
- the timing of replenishments;
- the results derived from them:
  - availability (share of demand served);
  - stock value at the 95% target;
  - stock-outs per product-year;
  - stock-out days;
  - hindsight excess;
  - orders and purchases;
  - the bootstrap confidence intervals and verdicts built on them.

**Not affected:**
- the policies themselves (decided from monthly data);
- forecasts and demand profiles, so detection is unaffected;
- every customer-facing output;
- T1, T2 and T5;
- the Fading detection and confirmation studies.

## 3. What changes (measured; as-is against calendar, every output field compared)

**Reproduction first.** The as-is runs reproduce the saved A1 outputs **byte for byte**, so the comparison is against the real
evidence.

| A1 tool, lead time | Fields changed | Verdict changes |
|---|---|---|
| scenarios tool, 30 days | 221 of 302 | **Fast & steady:** "non-inferior (upper bound ≤ 1.02)" → "**superior (upper bound < 1.00)**". The 95% interval goes from 0.9213–1.0003 to 0.9194–0.9984. |
| scenarios tool, 60 days | 232 of 302 | **Fast & steady:** the same change. The interval goes from 0.9027–1.0044 to 0.9003–0.9956. |
| `inventory-eval.js`, 30 / 60 days | 170 of 240 / 176 of 240 | the same Fast & steady change at both lead times |

**Every other verdict is unchanged:**
- Variable: "not measurable" (30 days), "inconclusive" (60 days);
- Occasional: "not measurable";
- Fading: "not measurable", and labelled invalid in any case;
- Too little history and All products: "not measurable".

**Size of the other changes is small.** Occasional at 30 days:
- stock at the 95% target goes from £236,090 / £359,610 (approved / shadow) to £237,859 / £361,212;
- the reported "+£123,520" becomes +£123,353;
- stock-outs go from 1.118 / 0.395 to 1.092 / 0.382 per product-year.

**v2 Fading:**
- replay fields changed: 550 of 1,003 at 30 days and 528 at 60;
- the largest change in a T4 ratio is 0.020, and in a T3 difference 0.57 points;
- no pass or fail label changed;
- T1, T2, floor and state statistics are unchanged.

**Interpretation.** The correction moves one approved verdict to a **better** category. That verdict was sitting within 0.0003
(30 days) and 0.0044 (60 days) of the 1.00 boundary, so the verdict was not robust to small evaluation details either way.

## 4. Replace, or version separately?

**Recommendation: a separately versioned evaluation, not a replacement.**
- The old outputs are approved evidence and were cited in decisions. Rewriting them would break the audit trail and the
  byte-for-byte reproducibility shown above.
- The correction does not make the old results invalid in any decision-relevant way except one verdict category. Showing both is
  more honest than silently upgrading Fast & steady to "superior".
- The v2 Fading files stay as they are. Spec v3 already uses calendar month lengths, and the implementation report (§7) records
  the differences.

## 5. Safest way to preserve historical reproducibility

1. **Never edit the two protected tools' default behaviour.** Add the calendar as an explicit option (for example `--calendar`),
   or, cleaner, a new tool file that imports the same code with the month lengths taken from the calendar. That is the
   `daysOf()` approach already used in `tools/fading-stage1/common-v3.js`.
2. **Add an equivalence check:** the default mode must reproduce `inventory-eval-v4-30d.json` and `-60d.json` byte for byte. This
   was already demonstrated today.
3. **Write the corrected results to new files** (for example `inventory-eval-v5-calendar-30d.json`). Print the month-length
   list into the output, so every result records its own calendar.
4. **Add a dated note to the A1 record.** It should give both verdicts for Fast & steady and state which one governs future
   decisions. That choice needs your decision.
5. **Register and protect the new tool or option** under the usual P-009 rule, with each protected-line change approved
   individually.

**Decision needed:**
- whether to implement steps 1–5;
- which Fast & steady verdict governs from now on. I recommend quoting the calendar-correct "superior" verdict, with the note that
  it sits close to the boundary.
