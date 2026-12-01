# Independent assessment of a1-calendar-v1 (round 4, 29 Nov 2026)

**Decision record (Round 5, 29 Nov 2026, owner decision 3: "Calendar correction — APPROVED"):**
- **Future A1 evaluations use actual calendar month lengths** (the `a1-calendar-v1` method: `inventory-eval-calendar.js`).
- **The original approved A1 outputs are preserved unchanged** (`inventory-eval-v4-30d.json`, `-60d.json`; the wrapper's `--asis`
  mode reproduces them byte for byte). They are not re-labelled or overwritten.
- **Reporting rule:** non-inferiority is reported as **robust**; superiority as **borderline**, always with the confidence intervals
  (§3: superior in 13 of 14 calendar runs, non-inferior in 28 of 28).
- The protected A1 tool (`tests/stage3c/inventory-eval-scenarios.js`) is unchanged; the calendar method is applied by the wrapper.

**Status before the decision (round 4):**
- **Both evaluations are kept.**
  - The approved A1 evaluation and its outputs are unchanged.
  - The calendar-correct evaluation `a1-calendar-v1` was unapproved until Round 5.
- All results are **synthetic**.
- New evidence: `robustness.js` → `robustness-a1-calendar-v1.json` (28 runs).

## 1. Is the correction methodologically sound?

**Yes.**
- **What the month lengths do in the A1 replay.** They are used for exactly one thing: spreading each replayed month's units over
  that month's days. Lead times are in days, review is continuous, and nothing else uses calendar dates.
- **Which months are replayed.** The library series run November 2023 – October 2026 (`make-library-workbook.js`), and the tool
  replays series months 25–36, so the replayed months are November 2025 – October 2026. The tool's own comment ("Nov 2026 .. Oct
  2027") is wrong about the year, but harmless: both periods have the same month lengths.
- **What was wrong.** The approved list (30, 31, **30, 31**, 31, **28**, 31, 30, 31, **30, 31**, 31) gives February 31 days and April
  28. So a month's units are compressed into, or spread over, the wrong number of days. Annual totals are unchanged (365 days).
- **What the correction does.** It replaces the list with the calendar, computed by `Date.UTC`, not typed. Nothing else changes.
  The wrapper proves this: its as-is mode reproduces both approved outputs byte for byte.
- **What it cannot do.** It does not make the replay "more real" in any other respect. Daily demand is still a seeded random spread
  of monthly totals.

## 2. Why Fast & steady changes verdict

**The verdict rule:**
- "superior" if the 95% bootstrap interval's upper bound is below 1.00;
- "non-inferior" if it is at most 1.02.

**The approved result sits on the boundary.** At 30 days the upper bound is **1.0003**. A change of 0.0004 flips the label.

**What the correction moves:**
- The upper bound goes to 0.9984 at 30 days and to 0.9956 at 60 days (from 1.0044).
- The point estimates barely move: 0.9640 → 0.9638, and 0.9516 → 0.9443.

## 3. Is the result robust? (measured)

**The test.** Each method was re-run with **equally valid replay seeds**:
- 5 seeds for the random daily spreading (the approved value 1000, plus 2000, 3000, 4000, 5000);
- 2 extra seeds for the bootstrap.

That makes 7 runs per method and lead time, 28 in all.

| Method, lead time | "superior" | "non-inferior" | Ratio range | Upper bound range |
|---|---|---|---|---|
| approved month lengths, 30 days | **3 of 7** | 4 of 7 | 0.958–0.964 | 0.9937–1.0012 |
| calendar month lengths, 30 days | **7 of 7** | 0 | 0.958–0.964 | 0.9936–0.9999 |
| approved month lengths, 60 days | **0 of 7** | 7 of 7 | 0.950–0.953 | 1.0014–1.0057 |
| calendar month lengths, 60 days | **6 of 7** | 1 of 7 | 0.941–0.950 | 0.9934–1.0004 |

All other segment verdicts are identical in all 28 runs: "not measurable", and Variable "inconclusive" at 60 days.

**Reading:**
1. **The approved verdict is itself not robust at 30 days.** Under the approved method, changing only the random daily spread turns
   "non-inferior" into "superior" in 3 of 7 runs. The reported label depended on the seed.
2. **"Non-inferior" is robust under both methods** (28 of 28: every upper bound is at most 1.006, well inside the 1.02 margin).
3. **"Superior" is nearly robust under the calendar method** (13 of 14 runs). It is not robust under the approved method (3 of 14).
4. **The calendar method usually lowers the upper bound at the same seeds, but not always.** At 60 days it is lower at all 7 seed
   settings (by 0.002–0.009). At 30 days it is lower at 5 of 7; at the other two it is higher by 0.001 and 0.004. I have not
   established why the shift is mostly downward. A plausible but **unverified** explanation is that the correct month lengths match
   the library's seasonal shapes better. It should not be relied on.

## 4. Recommendation

- **The calendar-correct methodology should govern future A1 evaluations.** It is factually correct, fully provenanced and
  reproducible, and it changes nothing else.
- **The verdict should not be reported as a bare label.** Recommended wording for Fast & steady:
  - "non-inferior, robustly: the 95% upper bound is at most 1.006 in all 28 seed and method variants";
  - "superior on the calendar-correct replay (upper bound 0.998 at 30 days and 0.996 at 60 days), but the 'superior' label is
    borderline: 13 of 14 calendar variants, and 3 of 14 on the approved replay".
- **Do not overwrite the approved outputs.** If you adopt the calendar method:
  1. register `a1-calendar/inventory-eval-calendar.js` and its as-is equivalence check as protected (P-009, each line approved);
  2. add a dated note to the A1 record giving both results and this robustness table;
  3. make interval reporting standard in A1 summaries.
- **Choosing the governing verdict is your decision.** Nothing here approves the calendar result.
