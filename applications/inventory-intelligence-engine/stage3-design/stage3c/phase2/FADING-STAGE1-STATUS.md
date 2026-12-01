# Fading Stage 1: current status (30 Nov 2026; updated in Round 8)

This is the single place that says what Stage 1 is, what has been tested, and what remains. It supersedes nothing: the
specifications (`FADING-STAGE1-SPEC-v3.md`), the implementation report and the integration reports stay as the detailed record.

**Stage 1 is shadow-only and NOT ready for customer use.** Fading is excluded from switch-over.

## 1. Approved behaviour against Stage 1 shadow behaviour

| | Today's approved behaviour (what customers see) | Stage 1 shadow behaviour (preview only, `scie.preview3c = '1'`) |
|---|---|---|
| Which products | every product, same method | only products today's unchanged detection marks **Fading** (suspected). Every other product's shadow result is byte-identical to before. |
| Reorder point | approved method (`ropR`) | `ROP = Occasional lead-time demand + SS`, never below the approved `ropR` |
| Safety stock | approved method (`ssR`) | `SS = max(Occasional SS, ssR, ropR − Occasional lead-time demand)`, using the 24-month Willemain bootstrap; never below `ssR` |
| Order suggestion | normal | normal (no "run down"); MOQ and pack rules applied |
| Wording | — | advisory only: "Demand may be fading: …; stocked as an occasional seller, never below the approved reorder point; please review". A "12 or more months without sales" line from 12 zero months. No confirmation, ever. |
| The v4 shadow it replaces | — | no safety stock, no order ("run down"). Still available, and tested, through `{fadingStage1: false}`, or by setting `FADING_S1 = false` (which restores version `stage3c-p2-v4`). |
| Customer-facing outputs | unchanged | **cannot** change them. T6 is 25/25 identical to Tag-7, and the identity check shows `analyse()` and `runEngine` identical on 2,880 series. |

## 2. What is implemented

- **`js/forecasting.js`:** the Stage 1 block, its switch, version `stage3c-p2-v5-fading-s1`, the cache key, and an export
  (+23 / −3 lines).
- **Tests:**
  - `tests/test-stage3c-fading-stage1.js` (31 checks, registered);
  - `tests/test-stage3c-shadow.js` (27: the v4 checks kept on the v4 branch, plus the Stage 1 equivalents);
  - `tests/stage3c/manual-20.js` (23 hand reproductions, including 3 Stage 1 items; one of them generates an order);
  - `tests/test-stage3c-fading-safety.js` (round 4: 49 checks on 13 stress shapes; every suspected product protected; registered, PENDING).
- **Round 5, missing-data review warning** (owner decision 4): `CGProfile.noData` / `noDataForResult` (`js/forecasting.js`),
  `dataReview` beside the shadow results (`js/engine/engine-api.js`), and a table in the hidden preview panel (`js/ui/screens.js`).
  It states how many consecutive months a product's data has not arrived and clears when data resumes. It changes no calculation.
  Test: `tests/test-stage3c-missing-data.js` (163 checks after Round 6; **not registered**: registration needs your approval,
  `ROUND6-PROTECTED-PROPOSAL.patch`, which supersedes the Round 5 patch; review in `REGISTRATION-REVIEW.md`).
- **Round 6, blank-month rule** (owner instruction 30 Nov 2026): months after a product's last recorded month are always unknown,
  whatever the "blanks mean zero" answer; that answer applies only to blank months between recorded months (profiles and
  forecast-history scoring). Missing data can no longer make a product Fading under any answer. `test-stage3c-profile` (protected)
  reports 2 failed checks that encode the superseded rule until the proposal is approved.
- **Round 7:** the corrected rule is approved in principle (owner decision 1). The proposal is fully reviewed and validated
  (`PROTECTED-PATCH-REVIEW-R7.md`) and **not applied**. Amendment drafts A2 and H1 are in `proposals/`. A consistency audit
  (`MISSING-DATA-CONSISTENCY-AUDIT.md`) found the engine consistent. T7 is at v3.2: missing rows are unknown in its replay. A
  preview-only notice at the top of the Safety stock screen links to the data review. The three-month hold and delayed entry remain
  rejected.
- **Round 8 (owner authority, 30 Nov 2026):**
  - the protected patch is applied: the profile test is 54/54 and the missing-data test is registered (163);
  - amendments A2 and H1 are final, and the frozen originals are unchanged;
  - replay v4 (missing months unknown) gives results identical to v3 on every recorded group, so no conclusion changed;
  - History V2 is implemented (`FORECAST_HISTORY_SPEC_V2.md`) and tested by `test-stage3c-history-v2.js`, registered with 59 checks;
  - T7 is at v3.3;
  - Option C is kept; Fading stays shadow-only; the hold and delayed entry are not implemented.

## 3. What has been tested (all synthetic; this round's reruns are marked)

| Test | Result |
|---|---|
| T1 floors, reorder suggestion | **PASS**: 4,157 + 2,640 cuts per lead time, 0 exceptions (rerun Round 5: byte-identical) |
| T2 no loss of protection; unaffected products identical | **PASS** (rerun) |
| T3 demand served ≥ approved − 2 points | **PASS** (rerun) |
| T4 (a) genuine-fade excess ≤ 1.05 × approved | **FAIL**: library fades 1.16–1.25, long fades 1.46–1.66; with common opening stock (round 4) 1.15–1.25 and 1.44–1.57. Accepted only provisionally (Option C). Root cause (`T4A-ROOT-CAUSE.md`): no implementation defect. The 24-month Occasional bootstrap is mostly pre-fade demand, and normal reorders buy up to that higher ROP. |
| T4 (b) gap-return stock-outs ≤ approved | **PASS** (rerun) |
| T5 detection and exits unchanged | **PASS**: 21/21 + 84/84 (rerun) |
| T6 Tag-7 equivalence | **PASS**: 25/25 in both modes (rerun) |
| T3 / T4 method | **common approved opening stock governs** from Round 5 (owner decision 2); the earlier own-opening results are kept (`OPENING=own` reproduces them) |
| T7 real-data gate | **NOT RUN**: no real data. The framework is at **v3.1** (`t7/`): label-free readiness assessment (columns, data problems, signal verdicts, status-history availability, customer questions), truth template, status history, high-value reporting, units served first. |
| Full suite and guard | Round 5: 73 tests passed (+ pre-flight) of 81; FAIL 1 (check-control, the same 4 lines: Tag-9 not approved), BLOCKED 5, REDUCED 2 |

## 4. What remains provisional

- **Option C** (accepting T4 (a)): **approved in Round 5** (owner decision 1), with Fading kept outside production and switch-over.
- **The T7 thresholds:** ≥ 90% recall within 6 months; ≤ 2% false suspicion; the review bands.
- **The 1.30 boundary** in the T7 decision table: my proposal.
- **The paused / discontinued sub-state proposal:** not approved, not implemented.
- **The calendar-correct A1 evaluation** (`a1-calendar/`): **approved for future A1 evaluations in Round 5** (owner decision 3). The original approved outputs are preserved.
- **`Active_YN`:** not approved for automatic policy changes (owner decision 5). Analysed in T7 only.
- **Smoothing of the suspected state:** investigated, not implemented (`SUSPECTED-STATE-SWITCHING.md`).

## 5. Why Fading is excluded from switch-over

1. **T4 (a) fails.** On discontinued products, Stage 1 holds more stock than the approved policy. With the approved floor kept, no
   tested variant fixes this.
2. **The trade-off depends on a real-world ratio nobody has measured:** paused products (where Stage 1 avoids stock-outs) against
   discontinued ones (where it only adds stock).
   - In synthetic mixes with common opening stock (round 4), the estimated break-even value per avoided stock-out event ranges from
     about £650 to £8,300 at a 15% carrying cost and a 30-day lead time.
   - That is an assumption-laden estimate, not a measurement.
3. **The demand history cannot tell paused from discontinued** when a product goes quiet (§3 of
   `PAUSED-VS-DISCONTINUED-INVESTIGATION.md`).
4. **The realism of the synthetic long fades is unknown.**

## 6. Evidence needed before any customer use

1. **T7 on at least one real dataset**, with a customer-supplied active / paused / discontinued list, plus the signal audit.
2. **A decision on the provisional thresholds and on Option C**, in the light of 1.
3. **Rerun on the real data:** the per-product £ and stock-out comparison, by product type and lead time.
4. **Only then:** a decision on switch-over, on the classification proposal, and on Gated-6 if excess is high.
5. **Before release:**
   - physical Android checks of the preview wording (P-1 to P-6, outstanding);
   - the guard baseline moved through the Tag-9 procedure (round 3 report, §2).
