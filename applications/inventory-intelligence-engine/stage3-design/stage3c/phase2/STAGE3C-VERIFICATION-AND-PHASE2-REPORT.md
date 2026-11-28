# Stage 3C: Phase 1 verification, research and Phase 2 progress

**Date:** 28 Nov 2026
**Branch:** `development/v0.7` at `4bcca38` (equal to the remote)

Nothing has been committed, pushed, tagged, merged or deployed. `main` and the frozen documents are unchanged. Every figure
below comes from **synthetic** data. None of it is evidence of how SCIE performs on real customers' data.

Progress is tracked in `../STAGE3C-CHECKLIST.md`.

## 1. Phase 1 verification

I re-checked everything independently rather than relying on the Phase 1 report.

| Check | Result |
|---|---|
| Repository state | HEAD `4bcca38` equals the remote. `main` on the remote is `8117c72`, unchanged. The approved tag on the remote is `edc0988`. |
| Frozen documents | Both SHA-256 values recomputed and they match `CHECKSUMS.sha256`. |
| Approved files | `checksums.txt` has only added lines. Every removed engine line was replaced by a longer copy of itself (pure additions). No protected file changed. |
| Results unchanged | Tag-7 engine against the current engine: 23/23 workbooks identical in UTC, Kolkata and Los Angeles. Including the 5,000 × 36 workbook, 24/24 in UTC. |
| New tests | All re-run in a throwaway copy; full tier in section 9. |

**Findings:**

1. **Not adequately evidenced: excluded duplicate months reaching the profiles.** That path was untested. I checked it by hand
   (it works) and added a test (profile checks 49 → 50).
2. **Overstated: profiling within 200 ms at 5,000 × 36.** Re-measured, Chrome takes 79–207 ms warm and Node 164–214 ms; the
   first, cold call takes 390–490 ms. The criterion is met in Chrome, but only just. On a phone it will probably not be met.
   This is a risk for Phase 2.
3. **Still open: stale local tag.** My working clone still holds the wrong local Tag-7. I recommend refreshing it from the
   remote; it needs your say-so.
4. **Important: the frozen Phase 2 measurement cannot be applied as written.** It reads each product's stock at exactly 95%
   availability from that product's own curve. On the replay, only 51 of 463 products ever cross 95% at the 90/95/98% targets,
   so the stock-cost criterion cannot be measured. Decision 4 proposes a fix.
5. **Important: "availability" needs a definition.** SCIE's 95% (z = 1.65) protects against running out in a cycle; it is not
   the share of demand served. Measured as share of demand served, the approved method achieves only 83–90% for occasional and
   variable products at its 95% setting.

## 2. P-009 recommendation: apply it

**What it fixes.** The forecast-confidence check treats two unusual months either side of a blank month as one "level shift",
when they are really two separate outliers. The fix judges which months are next to each other on the calendar.

**Evidence** (`../phase1/p009/`):

- Only the gap case changes: 0 outliers and a 2-month shift become 2 outliers and no shift.
- Both control cases are unchanged.
- All 23 repository workbooks are identical with the patch.
- The patched engine passes the current protected level-shift test (9/9), the Phase 3 suite (169) and the forecast-confidence
  test (5/5).

**Why apply it.** The current rule is wrong by definition and can show customers a misleading "level shift" note. The change is
one line, applies only when the calendar positions can be matched, and is otherwise inert. **It needs your approval twice:**
once for the engine change, and once for adding three gap checks to the protected `test-h2-level-shift-spec`.

## 3. Blank-month storage format: safe to approve

The format is `scie.blankMonthPolicy.v1` in the browser, plus a download file `scie-blank-month-answers` v1.

- It follows the pattern you already approved for saved duplicate decisions: it is versioned, keyed by dataset fingerprint,
  ignores damaged entries, and refuses foreign or malformed files.
- It holds the answer, the date, the workbook title and product identifiers. These stay in the customer's own browser or file.
- Its effect is limited to demand profiles. Approved figures still treat blank months as unknown, and tests prove this.

**One gap:** when the product list changes, the dataset fingerprint changes and earlier answers no longer apply. Duplicate
decisions already offer "use decisions from a related workbook"; I will add the same for blank-month answers. That does not
change the format.

**Recommendation:** approve v1.

## 4. Existing code and research

| Source | Licence and fit | Verdict |
|---|---|---|
| [Nixtla StatsForecast](https://github.com/Nixtla/statsforecast) (CrostonSBA, TSB, ADIDA, IMAPA, AutoETS) | Apache-2.0, well maintained. Python with numba, so not usable in a browser. | **Adapt.** Use it as the reference for method definitions and as a way to cross-check results offline. Reimplement the small formulas (done for SBA and TSB). No dependency. |
| [tsintermittent (Kourentzes)](https://cran.r-project.org/package=tsintermittent) | GPL; R | **Ideas only, no code copied.** Its central lesson, from [Kourentzes 2014](https://kourentzes.com/forecasting/2014/06/11/on-intermittent-demand-model-optimisation-and-selection/): tune and select sparse-demand methods on lead-time / inventory measures, not one-step error. SCIE's replay already works that way. |
| Bootstrap lead-time demand for sparse items: Willemain et al. 2004; [Syntetos, Babai & Gardner 2015](https://www.bauer.uh.edu/gardner/docs/pdf/Forecasting%20intermittent%20demand%20R2%20(JBR)%203.pdf); [Zhou & Viswanathan 2011](https://ideas.repec.org/a/eee/proeco/v133y2011i1p481-485.html); [Porras & Dekker: a lead time starts with a demand](https://core.ac.uk/download/1555485.pdf) | Published methods | **Adopted.** Shadow safety stock for occasional and variable products uses each product's own empirical lead-time quantile. The Porras–Dekker refinement is the next step. |
| [Stockpyl](https://github.com/LarrySnyder/stockpyl) (Snyder) | GPL-3; Python | **Ideas only.** Useful later for order quantities and the newsvendor / (s,S) formulas, as a cross-check. |
| JavaScript forecasting packages (zodiac-ts, nostradamus, holtwinters) | Small, barely maintained | **Rejected.** Writing the few formulas ourselves is safer than adding a dependency. |
| anofox-forecast (WebAssembly AutoETS) | Heavy binary dependency | **Not now.** Revisit only if ETS selection becomes a measured need. |

## 5. Independent improvements I recommend

Listed by measurable impact on customers' stock and purchasing.

1. **Define service as share of demand served (fill rate).** Customers understand it, and it is what the replay measures.
   This is the biggest correctness gain for occasional and variable items.
2. **Include the review period and minimum order / pack size in reorder points and order quantities.** Today's reorder points
   ignore how often the customer actually orders, which under-protects products reviewed monthly.
3. **Plan for New products before their first sale**, from the launch plan or a similar product. Both methods currently leave
   them with almost no stock (1% availability on the replay).
4. **Wire the cash view and evidence cards to screens:** stock £ freed or needed, and why. This is what makes the shadow
   results usable for a consultant.
5. **Keep the engine fast with results-identical refactors:** done so far, with equivalence proof.

## 6. Phase 2 progress

| Done in this session | Evidence |
|---|---|
| Shadow recommendations engine (`CGShadow`, `CGEngine.shadow`), covering regular, occasional, New, Fading and too-little-history products | 20 checks worked out by hand. Approved figures are unchanged. |
| Forecast history v1 engine (`CGEngine.history`): snapshot identity, append-only evaluation with supersession, rule-9 report, archive with the original hash, tamper detection, import validation | 35 checks. SHA-256 agrees with Node's crypto library. |
| Replay evaluation tool (`tests/stage3c/inventory-eval.js`) | Day-by-day replay on held-out data, with the stock ratio and its 95% confidence range. |
| Results-identical speed-ups to the approved engine | 24/24 workbooks identical. Node analysis at 5,000 × 36: 5.0 → 2.9 s. |

**Replay results.** Synthetic data, held-out seed, months 25–36, at the 95% setting.

| Segment (products) | Lead time | Stock: shadow ÷ approved at equal availability (95% interval) | Verdict |
|---|---|---|---|
| Fast & steady (315) | 30 d | 0.965 (0.923–1.000) | Non-inferior |
| Fast & steady (315) | 60 d | 0.953 (0.906–1.007) | Non-inferior |
| Variable (45) | 60 d | 0.976 (0.909–1.093) | Inconclusive |
| Variable (45), Occasional (76) | 30 d | — | Not measurable: neither method reaches 95% of demand served |

**Honest reading.**

- For regular products the shadow method needs about 3–5% less stock for the same availability. That is not proven better
  (superiority), only no worse.
- At 30 days, shadow has slightly more stock-out events for Fast & steady products (1.78 against 1.65 per product-year). The
  frozen "stockouts no higher" criterion is therefore **not met yet**.
- For occasional and variable products the measurement definition needs your decision (4) before a verdict is possible.
- **Phase 2 is not complete.**

## 7. Phase 2 implementation sequence

| Milestone | What | Files | Tests and evidence | Done when |
|---|---|---|---|---|
| **M2.0 Performance** (in progress) | More results-identical speed-ups (sheet conversion reuse, cheaper duplicate keys). Shadow figures computed after the first screen appears. | `calculations.js`, `excel-import.js`, `shell.js` | Equivalence on every workbook in 3 time zones. Chrome timing. | Analysis plus shadow at most 2 s at 5,000 × 36 in desktop Chrome. |
| **M2.1 Shadow policy completion** | Review period; minimum order and pack size; fill-rate targets (if decision 4 allows); Porras–Dekker refinement for occasional items | `forecasting.js` | Shadow test growth; replay | Replay criteria met or a reasoned fallback used. |
| **M2.2 Blended lead-time spread** | Characterisation test of today's lead-time spread, then the approved estimator in shadow | `forecasting.js`, new test | Characterisation test, simulation re-run | Matches the simulation's error bands. |
| **M2.3 Intermittent method selection** | Choose SBA, TSB or the approved method per product by lead-time replay error (brought forward from Phase 3: decision 5) | `forecasting.js` | Replay by segment | Lower lead-time error with no stock increase. |
| **M2.4 Screens** | Evidence cards, cash view, service-level what-if on existing screens, marked as previews | `screens.js`, `shell.js` | Browser test, desktop and Pixel 5 | Hand reproduction of 20 items. |
| **M2.5 History files** | Download and upload with gzip, size and performance tests (rule 13) | `shell.js`, new test | 50, 200 and 5,000 products × 1 and 12 snapshots | Rule 13 limits met. |
| **M2.6 Phase 2 exit** | Full tier, criteria table, Exceptions register, report | — | Physical Android checks (owner) | Every mandatory criterion met. |

Order: M2.0 and M2.1 first (they decide the replay verdict), then M2.2 and M2.3, then M2.4 and M2.5, then M2.6.

## 8. Decisions that need you

1. **Accept the Phase 1 exit and the new test counts (Tag-8).** Moving the approved tag is your operation.
2. **P-009:** apply the one-line engine fix, and add three gap checks to the protected level-shift test. Recommended.
3. **Blank-month storage format v1.** Recommended.
4. **Phase 2 measurement (changes the frozen roadmap):**
   - read equal-availability stock from **segment totals** rather than per product;
   - add 99% and 99.5% targets so the curve reaches 95%;
   - define availability as **share of demand served**.

   Recommended: without this, the stock-cost criterion cannot be measured for most products.
5. **Roadmap order:** bring SBA/TSB selection (Phase 3) and order quantities with minimum order and pack size (Phase 4) into
   Phase 2, shadow only, because your latest instruction asks for those improvements now. Recommended.
6. **Keep the results-identical speed-ups to approved engine code.** They are refactors, which normally need approval; they are
   proven identical on all 24 workbooks. Recommended.
7. **Refresh my stale local Tag-7** from the remote. Housekeeping only.

## 9. Tests

Full tier, run in a throwaway copy whose code is byte-identical to the working tree:

- **65 tests passed (+ pre-flight) of 73.**
- **2 FAIL**, both "count above accepted": check-globals 133 → 134 and sync-path 92 → 93, caused by the new `CGShadow`.
- The 4 BLOCKED and 2 REDUCED results are unchanged historical limitations.
- 0 ERROR.

After the two accepted counts were raised, both tests were re-run directly: check-globals passed 134/134 and sync-path passed
93/93. check-control passed 12/12 against `edc0988`. The full tier itself was not re-run after the count change.

New counts are PENDING until accepted at a phase exit:

| Test or count | New value |
|---|---|
| Profile test | 50 |
| Replay test | 17 |
| Browser test | 32 |
| Shadow test | 20 |
| History test | 35 |
| check-protection | 478 |
| check-globals | 134 (`CGProfile`, `CGShadow`) |
| sync-path | 93 |
