# Phase 2 review, round 2: response to "Owner Decisions Following Independent DeepSeek Review" (29 Nov 2026)

> **Later note (29 Nov 2026, owner approval of the next round, item 1):** the proposed test described here was registered as
> `tests/test-stage3c-occasional-revert.js` (6 checks), with one registry entry and one new protected line. The
> `proposed-tests/` folder no longer exists. The rest of this document is kept as written.

**State.** Tag-8 = `e1d78aa`, Phase 2 = `d7ed18a`, `main` = `8117c72`: none moved. Everything below is **uncommitted**.

- **The only code change is the approved Occasional shadow revert** in `js/forecasting.js`; it is shadow-only.
- **Unchanged:** the registry, the frozen documents (`CHECKSUMS.sha256`: ROADMAP.md OK, FORECAST_HISTORY_SPEC.md OK), every
  approved output and the approved forecasting engine.

All results use synthetic data. Each result is labelled:
- **measured:** a tool run;
- **estimate:** a calculation from measured inputs;
- **retrospective:** uses the outcomes it is judged on;
- **recommendation.**

Status words: implemented, tested, independently verified, physically tested. **Nothing has been physically tested.**

---

## 1. Occasional shadow revert (approved): result and every resulting test change

**Change:** 6 lines added and 3 removed, in `js/forecasting.js`, inside `CGShadow` only. The full diff is in
`TAG9-PROTECTED-TEST-DIFFS.patch`, at the end.

1. In the selection, `noSel = seg === 'Occasional' || o.selection === false`. Occasional products keep the approved method.
   `selection: false` is an analysis-only switch that turns selection off everywhere.
2. The selection label for Occasional products now reads "v4: Occasional keeps the approved method".
3. The shadow version goes from `stage3c-p2-v3` to `stage3c-p2-v4`. Under `FORECAST_HISTORY_SPEC.md` rule 5 (verbatim:
   "`methodSets` versions the whole forecasting logic"), history snapshots made with v4 are therefore a different method set
   from v3 snapshots.

| Check | Result | Status |
|---|---|---|
| Approved outputs: Tag-7 engine against the working tree, 25 workbooks (23 fixtures, 5,000 × 36, the library with the optional columns) | **25/25 identical**, in both emulation and run-steps mode | measured; independently verified |
| `test-stage3c-shadow` (48), `-history` (39), `-profile` (54), `-replay` (17), `-performance` (15), the lead-time characterisation (14) | all pass **unchanged** | tested |
| Full tier against the real Tag-8 | **68 passed (+ pre-flight) of 75**; the only FAIL is check-control, with the same 8 changed lines as `d7ed18a` and nothing new; BLOCKED 4 and REDUCED 2 unchanged | tested |
| 20 manual reproductions | 20/20, and the table is byte-identical to the committed record | independently verified |
| Proposed new test `phase2/proposed-tests/test-stage3c-occasional-revert.js` (6 checks) | 6/6 on the working tree; **3 of 6 fail on `d7ed18a`**, so it detects the old behaviour | tested; not registered |
| Forecast error after the revert (`method-eval-v4-seed*.txt`) | intermittent 0.0% (was −6.9 / −7.3 / −7.1%); lumpy 0.0% (was +1.6 / −1.0 / −0.4%); all products −2.3 / −1.8 / −2.7% (was −2.3 / −2.0 / −2.8%) | measured |
| Occasional inventory (`inventory-eval-v4-*.json`) | shadow stock £359,610 at 30 days (was £359,547) and £492,308 at 60 days (was £490,352); stock-outs unchanged | measured |

**Test changes caused by the revert:**
- **No existing test file needed any change**, protected or not.
- **One new test is proposed,** because no existing check exercised an Occasional product for which v3 would have chosen an
  alternative. The existing shadow check's hand series always kept the approved method. The new file is outside `tests/` and
  is not in the registry. Registering it would be one new registry entry (`stage3c-occasional-revert`, 6 checks) and one new
  protected line. That is **not done**; it is listed in §5.
- **No change enters the Tag-9 scope** except that proposed addition, if you approve it.

---

## 2. Fading: redesign proposal and genuine-fade tests (investigation only; nothing implemented)

**Rule references (verbatim):**
- `ROADMAP.md` line 58: "Fading (sustained recorded zeros or collapse at the end)".
- The current policy for the segment is a shadow design choice, not a frozen rule. `js/forecasting.js` line 276 reads: "no
  safety stock and no reorder suggestion; review whether to keep stocking it".

**New evidence** (measured; `tools/fading-detection-study.js` → `fading-detection-study-output.json`). Three seeds, 40 genuinely
fading library series per seed; the fade starts 8–11 months before month 36 (`demand-library.js`, case `fading`). Each series
is classified at every cut from month 24 to 35.

**(a) Genuine fades. Current rule, share detected by months of fade seen:**

| Months of fade seen | 1 | 2 | 3 | 4 | 5 | 6+ |
|---|---|---|---|---|---|---|
| 20261205 | 0% | 0% | 0% | 12.5% | 85% | 100% |
| 20261212 | 0% | 0% | 2.5% | 10% | 85% | 100% |
| 20261128 | 0% | 0% | 0% | 5% | 90% | 100% |

Before the fade starts, no series is flagged. **Detection is reliable but late,** about 5 months after a fade begins.

**(b) False positives** (non-fading series flagged Fading, out of 480 product-months per pattern):

| Seed | Intermittent | Lumpy | Erratic |
|---|---|---|---|
| 20261205 | 5 | 2 | 0 |
| 20261212 | 11 | 1 | 0 |
| 20261128 | 5 | 2 | 2 |

No other pattern was flagged.

**Stricter zero-run rules barely help.** A rule requiring the trailing zero run to exceed 1, 1.5 or 2 times the product's own
longest earlier zero run cuts intermittent false positives by at most 5 → 3, and lumpy by 2 → 0, without losing any genuine
fade.

The replay false positives cannot be separated from a real fade by demand history alone. Their trailing runs were 8–14 months,
against earlier runs of 1–4.

**(c) Zero-buffer behaviour, on the three replay false positives:**

| Product | Approved reorder point | Current shadow (Fading) | Occasional policy, if Fading were unconfirmed |
|---|---|---|---|
| L0217 | 9.5 | 3.7 | 16.8 |
| L0240 | 18.9 | 6.5 | 24.7 |
| L0241 | 28.5 | 8.5 | 43.4 |

The Occasional figures come from an analysis call only.

**Proposed design** (recommendation; nothing implemented). It addresses all three issues:

1. **Two states instead of one.**
   - **Fading suspected:** today's detection. The product gets the **Occasional policy**, with a review flag. It is never given
     a zero buffer and never a "no reorder" suggestion.
   - **Fading confirmed:** only with confirmation. Either the customer or user marks the product discontinued, or there is
     extended evidence: a trailing zero run of at least the larger of 12 months and 3 × the product's longest earlier zero run,
     or a collapse sustained for 9 or more months.

   Only a confirmed fade gets the run-down policy: no safety stock, no new orders, excess flagged.
2. **Products whose pattern before the run was intermittent or lumpy** (ADI > 1.32) can only be suspected, never confirmed, from
   demand history alone. Long gaps are part of their pattern.
3. The collapse rule is kept for detection, but it also only reaches "suspected" until confirmed.

**How a confirmation is recorded is open.** Using `Active_YN`, or a new optional column, would be a customer data-format change.
That needs your approval, so it is listed as a decision.

**Tests and evidence needed before Fading can be reconsidered** (none run under the proposed design):
1. **Genuine-fade library tests** (the cuts above), repeated for the proposed rules: detection by months of fade, and the false
   positive rate by pattern.
2. **A rolling replay** that re-profiles every month through months 25–36. The present replay sets the policy once at month
   24, so it never sees a fade happening. Measure the following, against the approved method:
   - demand served for suspected-fading products;
   - excess £ and stock run-down for genuinely fading products.
3. **Proposed acceptance targets, for you to set:**
   - suspected-fading products serve no less demand than the approved method (−2 points at most);
   - genuine fades hold less excess £ than the approved method;
   - intermittent and lumpy false positives at or below 1% of product-months (now 1.0–2.3% for intermittent).
4. **Real data:** a list of products the customer actually discontinued, as ground truth.

Fading stays excluded from switch-over.

---

## 3. Forecast History V2: requirements and timing (future task; the specification is not amended)

**Amendment route.**
- `FORECAST_HISTORY_SPEC.md`, lines 3–4, verbatim: "**Status:** frozen 28 Nov 2026 with `ROADMAP.md` (same folder). Capture
  starts in Stage 3C Phase 2. Checksummed, not protected; changes need the owner's approval."
- The precedent is `ROADMAP-AMENDMENT-A1.md`, verbatim: "`ROADMAP.md` stays frozen and unchanged (SHA-256 `d03cebbc…`); this
  document versions the measurement only."
- **Recommended route:**
  - a new document `FORECAST_HISTORY_SPEC-V2.md`, approved by you, with version 1 kept frozen and unchanged;
  - a new line for V2 in `stage3-design/stage3c/CHECKSUMS.sha256`;
  - file format `"version": 2`.

**Timing** (estimate, from the measured 5,000 × 12 file). Assumptions:
- about 33.7 KB uncompressed per product at 12 uploads, plus about 5.8 KB per product for each further monthly upload;
- the 15 s limit corresponds to about 189 MB at the measured throughput (desktop proxy, CPU slowed 4×);
- the engine's largest text is 536,870,888 characters (measured in Node).

| Products | 15 s import limit passed at about | Largest-text limit reached at about |
|---|---|---|
| 1,000 | 39 uploads (≈ 3.3 years) | 98 uploads (≈ 8 years) |
| 3,000 | **17 uploads (≈ 1.4 years)** | 37 uploads (≈ 3 years) |
| 5,000 | **13 uploads (≈ 1.1 years)** | 25 uploads (≈ 2 years) |

A phone may be slower than the proxy, which would make these earlier. **Recommendation:**
- scope V2 before the first customer with 3,000 or more products reaches about 12 monthly uploads;
- treat the 15 s line, not the largest-text limit, as the planning deadline, as you instructed.

**Requirements V2 must address:**
1. **Bounded import cost:** size and parse time must not grow without limit as history accumulates. For example, store the
   repeated identifiers once per snapshot or run and refer to them by index (86% of today's file is evaluation records, most of
   it repeated identifiers), or carry forward summaries for older evaluations.
2. **No single text above the engine limit:** partitioned or streamed files (per year, or line-delimited), with a manifest.
3. **Rules 7, 12 and 14 kept:** an append-only audit trail with `supersedes` and `supersededBy`, SHA-256 integrity per part
   with a manifest hash, and archive traceability (`originalHash` / `archiveHash`).
4. **Reading v1 files,** with a verified v1 → v2 migration that keeps every hash checkable.
5. **Limits stated per size and history length:** for example, 5,000 products × 36 months imported in ≤ 15 s with no crash
   **on the phone**, plus a peak-memory limit.
6. **Accuracy reports (rules 9 and 10) still computable** from whatever is retained.
7. **Rule 2 unchanged:** files stay with the customer and never enter the repository.

### The 1,362 against 1,374 calculation (verified)

**Definitions** (verbatim, `FORECAST_HISTORY_SPEC.md`):
- rule 3: "`boundary` is the last month in the data and defines what was known";
- rule 4: "12 monthly values from `start` (boundary + 1)";
- rule 6: "Actual demand. Taken from a later upload's demand history".

**Assumption.** One upload per month, at boundaries k = 1…N, with N = 120. The snapshot at boundary k forecasts months k+1 …
k+12. A forecast for month k+h can be evaluated only once an upload contains that month, which requires k + h ≤ N. So snapshot k
gets min(12, N − k) evaluated months.

**Step by step:**
- k = 1…108: 12 each, so 108 × 12 = **1,296**.
- k = 109…119: 11, 10, …, 1, so **66**.
- k = **120** (the most recent boundary): **0**. Its first forecast month is 121, which no upload contains. It is **excluded**
  because it has no outcome yet.
- **Total: 1,296 + 66 + 0 = 1,362.**

**1,374** = 1,296 + 78 (12 + 11 + … + 1) would need min(12, N − k + 1): one more evaluated month per recent snapshot,
including a month for the newest snapshot. That contradicts rules 4 and 6.

**Measured check.** The 200-product, 12-upload file (boundaries 2025-11 to 2026-10) has evaluation records per snapshot of
4,400, 4,000, …, 400, **0**. That is horizons 1–11, the newest snapshot has none, and there are 66 distinct (snapshot, month)
pairs. The same formula with N = 12 gives Σ min(12, 12 − k) = 66; the alternative would give 78. **1,362 is correct.**

**Effect of the difference:** 12 pairs out of 1,362 (0.9%), about 16.5 MB uncompressed at 3,000 products. **It does not affect
any V2 conclusion.**

---

## 4. Other-segment method selection: the earn-its-place analysis

**The rule** (verbatim, `ROADMAP.md` line 120): "| Earn its place | dropped if removing it changes total error < 1 % and it is
chosen for < 5 % of products | Mandatory |". It is a Phase 3 exit criterion for forecasting methods (`ROADMAP.md` lines 110–122).
The measure (line 123, verbatim): "primary, error in total demand over the lead time".

**Method** (measured):
- **Tool:** `tools/per-origin-forecast-records-v2.js` → `per-origin-forecast-records-v2.json` (code v4), analysed by
  `tools/earn-its-place.py` and `tools/earn-its-place-detail.py`.
- **Window:** 10 evaluation origins (months 23–32), 3-month lead time, 3 seeds.
- **Total error** = Σ |lead-time forecast − actual| over every product and origin.
- **Isolating selection:** every forecast is computed twice, with selection on (`sh`) and off (`ns`, the analysis switch).
  Every other shadow rule, **including the New-product rule, is in both**, so `sh − ns` is selection alone. No New-product
  improvement is attributed to selection: the New segment's selection effect is exactly 0.
- **Comparison baseline:** the shadow with selection off. **Denominator:** that baseline's total error over all products
  (also shown excluding the New segment).
- **Guard B (decision-time):** at each origin, the alternative is used only if, over that product's own earlier origins whose
  outcomes are known (at least 3), its error was no higher than with selection off.

### A. Total-error contribution (change in total error from selection; negative = selection lowers error)

| Seed | All products, unguarded | All products, Guard B | Without the New segment, unguarded / Guard B | Fast & steady (within segment) unguarded / Guard B | Variable (within segment) unguarded / Guard B |
|---|---|---|---|---|---|
| 20261205 | −0.36% | −0.11% | −0.36% / −0.11% | −0.75% / −0.35% | **+0.31% / +0.35%** |
| 20261212 | −0.53% | −0.30% | −0.53% / −0.30% | −0.87% / −0.51% | **+0.03% / +0.05%** |
| 20261128 | −0.66% | −0.62% | −0.67% / −0.63% | −0.96% / −0.56% | −0.39% / −0.99% |

**Removing selection changes total error by 0.11–0.66%, below 1% on every seed, with or without Guard B.**

Selection is active only in Fast & steady and Variable. Occasional, Fading, New and Too little history have no selection, so
their effect is 0. In Variable, selection makes error worse on 2 of 3 seeds.

**Per candidate method** (change in total error if only that method is removed):
- every method is between −0.24% and +0.41%;
- SBA and TSB removal *lowers* error on some seeds, meaning they make error worse there.

### B. Share of products for which selection is chosen

| Seed | All products | Eligible for selection (≥ 1 origin) | Alternative chosen (≥ 1 origin) | Chosen after Guard B |
|---|---|---|---|---|
| 20261205 | 467 | 263 (56.3%) | 188: **40.3% of all, 71.5% of eligible** | 143: 30.6% / 54.4% |
| 20261212 | 465 | 264 (56.8%) | 177: **38.1% / 67.0%** | 129: 27.7% / 48.9% |
| 20261128 | 475 | 265 (55.8%) | 182: **38.3% / 68.7%** | 135: 28.4% / 50.9% |

**At product-origin level:** 1,654–1,678 eligible product-origins and 475–508 chosen. Each candidate method is chosen for
6.4–28.1% of eligible products.

**What "eligible" means.** Selection was actually evaluated for the product at the origin:
- at least 4 earlier back-test origins;
- no seasonal or level-shift flag;
- no recent level change;
- not lumpy;
- not Occasional.

These are the same tests as the code, recomputed by the tool. Consistency check: no product-origin chose an alternative
without being eligible.

**Why eligible is the right denominator for the 5% test.** "Chosen for < 5 % of products" asks how often a method is picked
when it can be picked. Products that can never be offered an alternative (Occasional, New, Fading, flagged) would dilute the
share and make any method look rarely used. The all-products figure is shown as well. Neither is replaced by the Guard B
rejection count.

### C. The roadmap rule under both readings

| Reading | Condition 1: removal changes total error < 1% | Condition 2: chosen for < 5% of products | Outcome for selection as a whole | Outcome per candidate method |
|---|---|---|---|---|
| 1. Both conditions must hold ("and", as written) | **met** (0.11–0.66%) | **not met** (67–72% of eligible; 38–40% of all) | **not dropped** | none dropped (each chosen for 6–28%) |
| 2. Either condition suffices ("or") | met | — | **dropped** | all dropped (each < 1%) |

**Related Phase 3 criterion, for information.** `ROADMAP.md` line 117, verbatim: "| Per category: median lead-time error | ≥ 5 %
lower, improved for ≥ 55 % of products, 95 % interval excludes zero | Fallback: exit with no new method retained, experiments
and reasons documented |".

- **Fast & steady:**
  - median product change 0.0% over all products, and −0.7% to −2.8% over the products touched;
  - improved for 28–33% of all products, and 55–65% of those touched.
- **Variable:**
  - median 0.0% over all products, and −0.0% to +2.4% over those touched;
  - improved for 18–23% of all products.
- **Result:** the "≥ 5 % lower" part **fails in both segments on every seed.** The 95% interval was not computed, because that
  part already fails.

**Recommendation on interpretation.** The text says "and", and the roadmap is frozen, so formally the rule is applied as written
and selection is **not dropped** by it. But it survives only through condition 2: it changes forecasts for 38–40% of products
while moving total error by under 1%. The Phase 3 scope lists ""earn its place" removal" (line 113, verbatim). My reading of its purpose, which the roadmap does
not state further: methods stay only when they add measurable value. Wide use without material benefit does not meet that aim. It is churn, more to
explain, and more exposure to the regressions below. I recommend:

- **(i)** record that selection **passes the literal "and" rule but fails its purpose and the "or" reading;**
- **(ii)** record that it fails the Phase 3 per-category criterion, whose own fallback is "exit with no new method retained";
- **(iii)** **revert method selection in the remaining segments in a later approved round**, keeping the candidate methods and
  these experiments documented. Until then it stays shadow-only, and nothing is reverted now.

If you would rather clarify the rule's wording, that would need a versioned roadmap amendment.

### D. Guards

- **Retrospective, theoretical (Guard A).** It uses the outcomes it is judged on, so it is a ceiling, not a protection. It is
  not evidence that selection can be made to work.
- **Deployable safeguard (Guard B).** It is **not proven protection.**
  - **Before the revert,** it missed L0212 (+79 points), L0223 (+52), L0226 (+70) and L0244 (+52, lumpy). Those are now handled
    by the Occasional revert, not by Guard B.
  - **After the revert, it still misses:**
    - L0197 (Variable, 46.7 → 51.8% WAPE);
    - L0105 (Fast & steady, 10.8 → 16.0%);
    - three library fading series classified Fast & steady or Variable (L0455 202.8 → 228.2%, L0465 2,086 → 2,773%, L0473
      146.6 → 164.4%; all very small volumes).

    It misses them because their earlier origins showed the alternative as no worse.
  - Guard B also gives up a large part of the gain: total-error effect −0.11 / −0.30 / −0.62%, against −0.36 / −0.53 /
    −0.66% unguarded.
  - The Phase 3 regression-guard figures (products more than 20% worse because of selection): 6 / 5 / 6 unguarded, and 4 / 1 /
    5 with Guard B.
- **Monitoring after a regression (the flag: ≥ 10% and ≥ 5 WAPE points worse over the latest 10 windows).** It **detects** a
  regression once it has happened, over enough windows; it does not prevent one. On the recorded errors it would have flagged
  every reported case, but only in hindsight.

---

## 5. The protected test files for Tag-9: individual review

**Method** (measured). Each Tag-8 version of a test was run against the **current** code, which shows exactly which original
assertions the new behaviour breaks. The complete before-and-after diffs are in `TAG9-PROTECTED-TEST-DIFFS.patch` (440 lines)
and are reproduced at the end of this document.

| File | Tag-8 version against current code | Original protected assertion | New assertion | Addition-only possible? | Lines that genuinely must change |
|---|---|---|---|---|---|
| `test-import-stage1.js` | **fails 1 assertion** (×5 zones): "fields differ: extra [Launch_Month, Launch_Expected_Monthly_Demand, Launch_Ramp_Profile]" | the canonical `items` table has exactly the 14 fields of the design, each with its policy | 17 fields (the 3 launch fields: optional, blank-and-flag) | **No.** The assertion is an exact match with the canonical model, so any added field breaks it. A separate file cannot help, because the original file would still fail. | the `items` SPEC entry (1 statement). Necessary because the approved canonical-model change alters what the assertion pins. |
| `test-import-mapping.js` | **fails 1** (×5): "exactly 21 non-money number fields" | an exact inventory of 21 number fields (17 quantities, 4 lead times), so none can escape the money-value check | 22 (18 quantities) | **No,** for the same reason (exact inventory). | the quantity list, the count assertion, and the base `items` header (the new field needs a column in the test file). Necessary for the new number field. |
| `test-import-engine-map.js` | **fails 10** (×5) | EM2 structure: 60 standard columns in Northstar order, name/generic marking, 9 date columns, 96 canonical fields accounted for (51/2/43), 5 shared fields, version EM2 | EM3: the same checks on the 61 standard and derived columns, the shadow columns checked separately, 99 fields (55/2/42), 6 shared, version EM3 | **Partly.** If the shadow columns were kept in a separate `EM.OPTIONAL` list instead of inside `Products.columns`, 6 of the 10 original assertions would pass unchanged. Only the version, report-version and two accounting assertions would have to change; the new checks would move to a new file. That needs a change to `engine-map.js` and `engine-workbook.js` (import code, shadow columns only), **not made.** | **at least 4** (version ×2, field accounting ×2), because the canonical model and map version change. With the current design, 10 assertions plus one filter line. |
| `browser-stage3c-chrome.js` | **passes 42/42** (with the Tag-8 `make-library-workbook.js`) | the Phase 1 preview and profile screens on desktop and mobile | the same 42, plus 24 Phase 2 checks (worker, page fallback, cancel, preview, history download and upload) | **Yes.** Move the 24 additions to a new file (for example `browser-stage3c-phase2.js`) and restore this file to Tag-8. Original protection fully kept. | **none** |
| `stage3c/make-library-workbook.js` | the Tag-8 version works for every Tag-8 test | builds the synthetic workbook; the protected fixture hash is pinned separately and unchanged | adds an optional `productExtra` argument; output without it is unchanged | **Yes.** A new helper that adds the columns to the built workbook; restore this file. | **none** |
| `test-stage3c-shadow.js` | **fails 1 of 24:** "occasional: rate from the selected method; ROP = 95th percentile of 35 two-month totals" | 24 checks of the Phase 1 shadow (SBA, TSB, percentiles, segments, selection v1) | 48: the 24 (2 re-targeted to `measure: 'cycle'`, the selection rewritten for v3), plus 24 additions | **Mostly.** **Verified:** the Tag-8 file with **one line changed** (the occasional policy call made with `measure: 'cycle'`) passes **24/24** on the current code. The 24 additions can move to a new file (for example `test-stage3c-shadow-phase2.js`). | **1 line.** Necessary because the shadow's default measure is now share of demand served (A1), so the Occasional reorder point under the default comes from the bootstrap. |
| `stage3c/inventory-eval.js` | **independently verified:** the Tag-8 tool on the current code gives values identical to the new tool for every field it reports | replay tool (not a test with a count) | scenarios and extra measures added | **Yes.** A new tool file (for example `inventory-eval-v2.js`); restore this one. | **none** |
| `stage3c/method-eval.js` | **independently verified:** the Tag-8 tool (default seed) gives byte-identical output to the new tool at seed 20261205 on the same code | evaluation tool | a seed argument | **Yes.** A new wrapper, or a new tool file; restore this one. | **none** |

**Consolidated minimum.** The protected lines that genuinely must change are in **4 files**:
- `test-import-stage1.js`: 1 statement;
- `test-import-mapping.js`: 3 lines;
- `test-import-engine-map.js`: at least 4 assertions under the alternative design, or 10 under the current one;
- `test-stage3c-shadow.js`: 1 line.

**4 files** could be restored byte-identical to Tag-8, with their additions moved to new files: `browser-stage3c-chrome.js`,
`make-library-workbook.js`, `inventory-eval.js`, `method-eval.js`. That would cut the changed approved lines from 8 to 4 and turn
the rest into new tests and new protected lines, which you approve individually.

**Not done:** no file was restored and no new file was created in `tests/`. This is a proposal.

**Changes from the Occasional revert:** none to existing tests. The proposed new test (§1) would be one new file, one new
registry entry and one new protected line.

**Proposed individual approval list for Tag-9** (P-009 principle, one by one; nothing accepted):
1. Changed protected lines, minimum set:
   - `test-import-stage1.js` (items spec);
   - `test-import-mapping.js` (field inventory);
   - `test-import-engine-map.js` (version and accounting; and whether to adopt the `EM.OPTIONAL` design first);
   - `test-stage3c-shadow.js` (one line).
2. **The choice** between the current 8 modified files and the reduced variant (4 restored, plus new files).
3. New tests:
   - stage3c-performance (15);
   - characterisation-lead-time-spread (14);
   - the files split out by the reduced variant, if chosen;
   - stage3c-occasional-revert (6), if approved.
4. Raised counts:
   - check-protection, check-globals, test-a1-static, test-a1-sync-path (the new `read-worker.js` and the new protected lines);
   - import-mapping, import-engine-map, browser-stage3c-chrome, stage3c-shadow.

   In the reduced variant, the last four would change differently.
5. New protected lines: the 4 added files, plus any split-out files.

### Fixture integrity (measured)

- `git diff --stat e1d78aa d7ed18a -- tests/fixtures tests/snapshots`: **no file changed.**
- In `checksums.txt`, no `file` line for a fixture or snapshot differs between the two commits. All **339** pinned fixture and
  snapshot lines match the working-tree files.
- **`stage3c-library-480x36.xlsx`:**
  - Tag-8 SHA-256 `d8ecb74716861756d910930f07ecb41e579de81a1f5eff092af96d8fffdd4aec`;
  - Phase 2 SHA-256 `d8ecb74716861756d910930f07ecb41e579de81a1f5eff092af96d8fffdd4aec`;
  - the same git object `e44443c9` in both commits.

  **Unchanged.**
- **The 25th comparison workbook** (the library with the optional columns) is **not a pinned fixture.** It lives outside the
  repository. Its generator is now saved as `tools/make-optional-columns-workbook.js`. Regenerating it gives sheet-for-sheet
  identical content.

---

## 6. Artefacts: existence and reproducibility

### The five from the previous round (measured: they exist; size and SHA-256 prefix given)

All paths are relative to `stage3-design/stage3c/phase2/`.

| # | Path | Exists | Contents | Enough to reproduce? |
|---|---|---|---|---|
| 1 | `PHASE2-REVIEW-RESPONSE.md` (24,392 B, `f9b46729…`) | yes | the first review response | it is the report; its numbers are reproduced by items 2–5. Two figures there are superseded here (selection contribution and the per-file review). |
| 2 | `per-origin-forecast-records.json` (623,199 B, `a4add55b…`) | yes | 3 seeds × 480 products × origins 12–32 (9,727 / 9,605 / 9,915 records): approved, shadow and actual 3-month totals; **code `d7ed18a` (shadow v3)** | **Yes.** **Verified:** rerunning item 4 against the `d7ed18a` code gives a **byte-identical** file. Against the reverted working tree it differs, as expected, so it is tied to `d7ed18a`. |
| 3 | `guard-analysis-output.txt` (19,580 B, `b0016532…`) | yes | every guard table in the first response | **Yes.** **Verified:** `python3 tools/guard-analysis.py` reproduces it byte for byte. |
| 4 | `tools/per-origin-forecast-records.js` (2,164 B) | yes | the generator of item 2 | **yes:** `node tools/per-origin-forecast-records.js <app dir at d7ed18a> 20261205 20261212 20261128` |
| 5 | `tools/guard-analysis.py` (4,797 B) | yes | the guard analysis | **yes.** It also reads `per-product-forecast-eval.json`, which is committed in `d7ed18a`. |

### New in this round (all uncommitted)

**Reports:**
- this file;
- `PHASE2-STATUS-REPORT-5.md`;
- `TAG9-PROTECTED-TEST-DIFFS.patch`.

**Tools:**
- `tools/per-origin-forecast-records-v2.js` → `per-origin-forecast-records-v2.json` (v4 code; adds selection-off forecasts,
  segment, eligibility and method);
- `tools/earn-its-place.py` → `earn-its-place-output.json`;
- `tools/earn-its-place-detail.py` → `earn-its-place-detail-output.txt`;
- `tools/fading-detection-study.js` → `fading-detection-study-output.json`;
- `tools/make-optional-columns-workbook.js`.

**Proposed test:** `proposed-tests/test-stage3c-occasional-revert.js`.

**Evidence:**
- `equivalence-tag7-vs-occasional-revert.txt` and `-run.txt`;
- `inventory-eval-v4-30d.json` and `-60d.json`;
- `method-eval-v4-seed20261205.txt`, `-20261212.txt`, `-20261128.txt`.

**Code (approved revert):** `js/forecasting.js`.

All generators are deterministic: fixed seeds, no clock.

### Proposed commit message (no trailers, per `CLAUDE.md`)

```
Stage 3C Phase 2 review: Occasional shadow revert (approved) and review evidence (shadow-only; uncommitted until approved)

Code: js/forecasting.js CGShadow only. Occasional products keep the approved forecasting method; shadow version
stage3c-p2-v4; analysis switch selection:false. Approved engine and outputs unchanged: Tag-7 vs this tree 25/25 workbooks
identical (emulation and run-steps modes). No existing test changed. Registry unchanged; Tag-9 not created.

Review evidence (stage3-design/stage3c/phase2/), with the raw data and the scripts that produce every figure:
- per-origin-forecast-records.json (code d7ed18a, shadow v3) <- tools/per-origin-forecast-records.js;
  guard-analysis-output.txt <- tools/guard-analysis.py; PHASE2-REVIEW-RESPONSE.md
- per-origin-forecast-records-v2.json (shadow v4, selection on/off) <- tools/per-origin-forecast-records-v2.js;
  earn-its-place-output.json and -detail-output.txt <- tools/earn-its-place.py, tools/earn-its-place-detail.py
- fading-detection-study-output.json <- tools/fading-detection-study.js (investigation only; no redesign implemented)
- inventory-eval-v4-*.json, method-eval-v4-seed*.txt, equivalence-tag7-vs-occasional-revert*.txt
- TAG9-PROTECTED-TEST-DIFFS.patch, PHASE2-REVIEW-RESPONSE-2.md, PHASE2-STATUS-REPORT-5.md
- proposed-tests/test-stage3c-occasional-revert.js (proposed; not registered)
Synthetic data only. Physical Android and real-data validation not done.
```

---

## Decisions that still require your approval

1. **Commit** of the revert and these artefacts (proposed message above).
2. **Register the proposed Occasional-revert test**: one new registry entry and one new protected line.
3. **Tag-9 test scope:** the current 8 modified files, or the reduced variant (4 restored plus new files). If reduced, whether
   to adopt the `EM.OPTIONAL` engine-map design (an import-code change) to cut `test-import-engine-map.js` from 10 changed
   assertions to 4. Then each changed protected line, individually.
4. **Method selection in Fast & steady and Variable:** accept my reading (it passes the literal "and" rule only through the
   frequency clause, and fails its purpose, the "or" reading and the Phase 3 per-category criterion). If so, approve a revert in
   a later round, or keep it shadow-only for real-data validation.
5. **Fading:** the two-state design; whether confirmation may use `Active_YN` or a new optional column (a data-format
   decision); and the acceptance targets in §2.
6. **Forecast History V2:** confirm the route (a new V2 document, v1 kept frozen) and the timing (scope before about 12 uploads
   for customers with 3,000 or more products).

---

## Appendix: complete diffs (Tag-8 `e1d78aa` → Phase 2 `d7ed18a`), and the working-tree revert

### `tests/test-import-stage1.js`

```diff
diff --git a/applications/inventory-intelligence-engine/tests/test-import-stage1.js b/applications/inventory-intelligence-engine/tests/test-import-stage1.js
index ed16f03..ce5244f 100644
--- a/applications/inventory-intelligence-engine/tests/test-import-stage1.js
+++ b/applications/inventory-intelligence-engine/tests/test-import-stage1.js
@@ -110,7 +110,10 @@ const SPEC = {
     'Date_Format_By_File:text:O:BF', 'Source_Files:text:O:BF', 'Mapping_Name:text:O:BF'],
   items: ['Item_ID', 'Item_ID:id:R:RJ', 'Item_Name:text:R:BF', 'Item_Group:text:O:BF', 'Is_Sold:flag:R:RJ', 'Replenishment:enum:R:RJ', 'Unit_of_Measure:text:O:BF',
     'Standard_Cost:num:O:BF:no', 'Selling_Price:num:O:BF:no', 'Default_Supplier_ID:id:O:BF', 'Purchase_Lead_Time_Days:num:O:BF:no', 'Production_Lead_Time_Days:num:O:BF:no',
-    'Min_Order_Qty:num:O:BF:no', 'Order_Multiple:num:O:BF:no', 'Active:flag:O:BF'],
+    'Min_Order_Qty:num:O:BF:no', 'Order_Multiple:num:O:BF:no', 'Active:flag:O:BF',
+    // Stage 3C optional launch-plan fields (owner approval 28 Nov 2026, not in the M1 design): optional; an invalid value is blanked
+    // and flagged (BF), even for the date, so a bad plan never rejects the item.
+    'Launch_Month:date:O:BF', 'Launch_Expected_Monthly_Demand:num:O:BF:no', 'Launch_Ramp_Profile:text:O:BF'],
   locations: ['Location_ID', 'Location_ID:id:R:RJ', 'Location_Name:text:O:BF', 'Include_In_Available:flag:O:BF'],
   stock: ['Item_ID+Location_ID', 'Item_ID:id:R:RJ', 'Location_ID:id:O:RJ', 'Snapshot_Date:date:R:RJ', 'On_Hand_Qty:num:R:RJ:flag', 'Allocated_Qty:num:O:RJ:no', 'On_Order_Qty:num:O:RJ:no',
     'Reorder_Point_Qty:num:O:RJ:no', 'Safety_Stock_Qty:num:O:RJ:no', 'Unit_Cost:num:O:BF:no'],
```

### `tests/test-import-mapping.js`

```diff
diff --git a/applications/inventory-intelligence-engine/tests/test-import-mapping.js b/applications/inventory-intelligence-engine/tests/test-import-mapping.js
index ec483c6..0f66459 100644
--- a/applications/inventory-intelligence-engine/tests/test-import-mapping.js
+++ b/applications/inventory-intelligence-engine/tests/test-import-mapping.js
@@ -668,7 +668,8 @@ console.log('\n--- S12A Part A: currency and non-currency code classification');
 // existing invalid value ("abc") in the same place: severities, partial-import results and permissions must be identical.
 console.log('\n--- S12B Part B: currency values in quantity and lead-time fields');
 {
-  const QTY17 = ['items.Min_Order_Qty', 'items.Order_Multiple', 'stock.On_Hand_Qty', 'stock.Allocated_Qty', 'stock.On_Order_Qty', 'stock.Reorder_Point_Qty', 'stock.Safety_Stock_Qty',
+  // Stage 3C (owner approval 28 Nov 2026): + items.Launch_Expected_Monthly_Demand, an optional quantity (blanked when invalid).
+  const QTY17 = ['items.Min_Order_Qty', 'items.Order_Multiple', 'items.Launch_Expected_Monthly_Demand', 'stock.On_Hand_Qty', 'stock.Allocated_Qty', 'stock.On_Order_Qty', 'stock.Reorder_Point_Qty', 'stock.Safety_Stock_Qty',
     'demand.Units', 'demand.Forecast_Units', 'sales_lines.Ordered_Qty', 'sales_lines.Shipped_Qty', 'supplier_items.Min_Order_Qty', 'po_lines.Ordered_Qty', 'po_lines.Received_Qty',
     'bom.Qty_Per', 'production_orders.Planned_Qty', 'production_orders.Completed_Qty'];
   const DAYS4 = ['items.Purchase_Lead_Time_Days', 'items.Production_Lead_Time_Days', 'suppliers.Standard_Lead_Time_Days', 'supplier_items.Lead_Time_Days'];
@@ -678,14 +679,14 @@ console.log('\n--- S12B Part B: currency values in quantity and lead-time fields
   const REQUIRED = ['stock.On_Hand_Qty', 'demand.Units', 'sales_lines.Ordered_Qty', 'po_lines.Ordered_Qty', 'bom.Qty_Per', 'production_orders.Planned_Qty'];
   const ALL21 = QTY17.concat(DAYS4), BLANK = ALL21.filter(f => !MUST.includes(f) && !HIST.includes(f)); // value blanked; Please check; row kept
   const nonMoney = []; for (const [t, def] of Object.entries(C.TABLES)) for (const f of def.fields) if (f.type === 'num' && !MP.moneyFields(t).includes(f.name)) nonMoney.push(t + '.' + f.name);
-  ok(QTY17.length === 17 && DAYS4.length === 4 && eq(nonMoney.slice().sort(), ALL21.slice().sort()) && BLANK.length === 8 &&
+  ok(QTY17.length === 18 && DAYS4.length === 4 && eq(nonMoney.slice().sort(), ALL21.slice().sort()) && BLANK.length === 9 &&
     eq(ALL21.filter(f => C.field(f.split('.')[0], f.split('.')[1]).req).sort(), REQUIRED.slice().sort()),
-    'field inventory: the schema has exactly 21 non-money number fields — 17 quantities and 4 lead times in days — and the 6 required ones are as expected (nothing omitted)');
+    'field inventory: the schema has exactly 22 non-money number fields — 18 quantities (17 + the Stage 3C launch demand) and 4 lead times in days — and the 6 required ones are as expected (nothing omitted)');
 
   // a minimal 25-row dataset per table; row 1 of the table under test gets the value (1 row of 25 = 4%, below the 5% history threshold)
   const N = 25, IT = [...Array(N)].map((_, i) => 'A' + (i + 1));
   const BASE = {
-    items: { h: ['Item_ID', 'Item_Name', 'Is_Sold', 'Replenishment', 'Purchase_Lead_Time_Days', 'Production_Lead_Time_Days', 'Min_Order_Qty', 'Order_Multiple'], row: i => [IT[i], 'W' + i, 'Y', 'Buy', '10', '11', '12', '13'] },
+    items: { h: ['Item_ID', 'Item_Name', 'Is_Sold', 'Replenishment', 'Purchase_Lead_Time_Days', 'Production_Lead_Time_Days', 'Min_Order_Qty', 'Order_Multiple', 'Launch_Expected_Monthly_Demand'], row: i => [IT[i], 'W' + i, 'Y', 'Buy', '10', '11', '12', '13', '14'] },
     stock: { h: ['Item_ID', 'Snapshot_Date', 'On_Hand_Qty', 'Allocated_Qty', 'On_Order_Qty', 'Reorder_Point_Qty', 'Safety_Stock_Qty'], row: i => [IT[i], '2026-10-31', '7', '0', '0', '2', '1'] },
     demand: { h: ['Item_ID', 'Period_Start', 'Units', 'Forecast_Units'], row: i => [IT[i], '2026-09-01', '3', '3'] },
     sales_lines: { h: ['SO_ID', 'Line_No', 'Item_ID', 'Order_Date', 'Ordered_Qty', 'Shipped_Qty'], row: i => ['SO' + i, '1', IT[i], '2026-09-05', '2', '2'] },
```

### `tests/test-import-engine-map.js`

```diff
diff --git a/applications/inventory-intelligence-engine/tests/test-import-engine-map.js b/applications/inventory-intelligence-engine/tests/test-import-engine-map.js
index 2a0755f..fe7cd22 100644
--- a/applications/inventory-intelligence-engine/tests/test-import-engine-map.js
+++ b/applications/inventory-intelligence-engine/tests/test-import-engine-map.js
@@ -79,7 +79,7 @@ const roundTrip = wb => X.read(X.write(wb, { type: 'array', bookType: 'xlsx' }),
 // ===================== S1: K1 — the engine map =====================
 console.log('\n--- S1 engine map: structure, frozen, coverage of every engine column, uniqueness');
 const deepFrozen = o => !(o && typeof o === 'object') || (Object.isFrozen(o) && Object.values(o).every(deepFrozen));
-ok(deepFrozen(EM) && EM.VERSION === 'EM2' && EM.CANONICAL_VERSION === C.VERSION, 'the map is frozen at every level, version EM2 (EM1 + the Stage 2 available-stock column), for canonical CDv1');
+ok(deepFrozen(EM) && EM.VERSION === 'EM3' && EM.CANONICAL_VERSION === C.VERSION, 'the map is frozen at every level, version EM3 (EM2 = EM1 + the Stage 2 available-stock column; EM3 = EM2 + the five Stage 3C optional Products columns, owner approval 28 Nov 2026), for canonical CDv1');
 { let threw = false; try { vm.runInContext('"use strict"; CGImport.engineMap.SHEETS[0].columns[0].field = "x"', ctx); } catch (e) { threw = true; }
   ok(threw && EM.SHEETS[0].columns[0].field === 'Item_ID', 'a write to the map is refused (strict mode) and the map is unchanged'); }
 const calc = read('js/calculations.js');
@@ -88,13 +88,15 @@ ok(eq(EM.SHEETS.map(s => s.sheet), need), `the map's sheets are exactly the engi
 // Northstar is the standard layout the engine was built on: the map must list every one of its columns, in order.
 {
   const ns = X.read(fs.readFileSync(path.join(__dirname, 'fixtures', 'northstar', 'Chain_Genius_Project_001_Northstar_Dataset_1.xlsx')), { cellDates: true });
-  const wrong = EM.SHEETS.filter(s => !eq(X.utils.sheet_to_json(ns.Sheets[s.sheet], { header: 1 })[0], s.columns.filter(c => !c.derived).map(c => c.column))).map(s => s.sheet);
-  ok(wrong.length === 0, `apart from adapter-calculated extensions, every sheet lists exactly the Northstar workbook's columns, in the same order (60 columns)${wrong.length ? ' — differ: ' + wrong.join(', ') : ''}`);
+  const wrong = EM.SHEETS.filter(s => !eq(X.utils.sheet_to_json(ns.Sheets[s.sheet], { header: 1 })[0], s.columns.filter(c => !c.derived && c.read !== 'shadow').map(c => c.column))).map(s => s.sheet);
+  ok(wrong.length === 0, `apart from adapter-calculated extensions, and the Stage 3C optional columns, every sheet lists exactly the Northstar workbook's columns, in the same order (60 columns)${wrong.length ? ' — differ: ' + wrong.join(', ') : ''}`);
 }
 // Every column name the engine reads by name (property access or quoted name in calculations.js and forecasting.js) is in the map.
 const engineSrc = calc + '\n' + read('js/forecasting.js');
 const tokens = new Set([...engineSrc.matchAll(/\.([A-Z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)+|SKU)\b/g), ...engineSrc.matchAll(/['"]([A-Z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)+|SKU)['"]/g)].map(m => m[1]));
-const allCols = EM.SHEETS.flatMap(s => s.columns), colNames = new Set(allCols.map(c => c.column));
+// Stage 3C (EM3): the five optional 'shadow' columns are checked separately below; allCols is the standard and derived columns.
+const shadowCols = EM.SHEETS.flatMap(s => s.columns.filter(c => c.read === 'shadow'));
+const allCols = EM.SHEETS.flatMap(s => s.columns.filter(c => c.read !== 'shadow')), colNames = new Set(allCols.map(c => c.column));
 const unknown = [...tokens].filter(t => !colNames.has(t));
 ok(tokens.size === 43 && unknown.length === 0, `all ${tokens.size} column names the engine reads by name are in the map (mapped or listed as not supplied)${unknown.length ? ' — missing: ' + unknown.join(', ') : ''}`);
 ok(allCols.every(c => (c.read === 'name') === tokens.has(c.column) && ['name', 'generic'].includes(c.read)),
@@ -119,7 +121,7 @@ ok(EM.SHEETS.every(s => { const f = s.columns.filter(c => c.field).map(c => c.fi
   EM.SHEETS.forEach(s => s.columns.filter(c => c.field).forEach(c => (where[s.table + '.' + c.field] = where[s.table + '.' + c.field] || []).push(s)));
   const disjoint = (a, b) => a.select && b.select && Object.keys(a.select).some(k => k in b.select && a.select[k] !== b.select[k]);
   const shared = Object.entries(where).filter(([, ss]) => ss.length > 1);
-  ok(shared.every(([, ss]) => ss.length === 2 && ss[0].table === 'items' && disjoint(ss[0], ss[1])) && shared.length === 5,
+  ok(shared.every(([, ss]) => ss.length === 2 && ss[0].table === 'items' && disjoint(ss[0], ss[1])) && shared.length === 6, // EM3: + Min_Order_Qty (Products, shadow)
     `a canonical field feeds two sheets only for items shared by Products and Materials, whose selections are disjoint (${shared.map(([k]) => k.split('.')[1]).join(', ')})`);
 }
 // Every canonical field is accounted for exactly once: mapped, a row selector, or "not consumed" with a reason.
@@ -128,19 +130,32 @@ ok(EM.SHEETS.every(s => { const f = s.columns.filter(c => c.field).map(c => c.fi
   const m = new Set(EM.SHEETS.flatMap(s => s.columns.filter(c => c.field).map(c => s.table + '.' + c.field)));
   const sel = EM.SELECTORS.map(x => x.table + '.' + x.field), nc = EM.NOT_CONSUMED.map(x => x.table + '.' + x.field);
   const counts = all.map(k => [m.has(k), sel.includes(k), nc.includes(k)].filter(Boolean).length);
-  ok(all.length === 96 && counts.every(n => n === 1) && new Set(nc).size === nc.length && [...sel, ...nc].every(k => all.includes(k)),
+  ok(all.length === 99 && counts.every(n => n === 1) && new Set(nc).size === nc.length && [...sel, ...nc].every(k => all.includes(k)),
     `all ${all.length} canonical fields are accounted for exactly once: ${m.size} mapped, ${sel.length} row selectors, ${nc.length} not consumed`);
-  ok(m.size === 51 && sel.length === 2 && nc.length === 43 && EM.NOT_CONSUMED.every(x => x.reason.length > 15) && EM.SELECTORS.every(x => x.reason.length > 15),
-    '51 mapped, 2 selectors (Is_Sold, Replenishment), 43 not consumed; every selector and not-consumed entry has a reason');
+  ok(m.size === 55 && sel.length === 2 && nc.length === 42 && // EM3: + Order_Multiple and the 3 launch fields mapped; Order_Multiple no longer 'not consumed'
+     EM.NOT_CONSUMED.every(x => x.reason.length > 15) && EM.SELECTORS.every(x => x.reason.length > 15),
+    '55 mapped, 2 selectors (Is_Sold, Replenishment), 42 not consumed; every selector and not-consumed entry has a reason');
 }
 // Types: every date column the engine checks for non-dates is fed by a canonical date field, and date fields feed only those.
 {
   const dateCols = new Set([...calc.matchAll(/badD\(\w+,\[([^\]]+)\]/g)].flatMap(m => m[1].split(',').map(s => s.replace(/['\s]/g, ''))));
   const fieldType = (s, c) => C.field(s.table, c.field).type;
-  const bad = EM.SHEETS.flatMap(s => s.columns.filter(c => c.field && ((fieldType(s, c) === 'date') !== dateCols.has(c.column))).map(c => s.sheet + '.' + c.column));
+  const bad = EM.SHEETS.flatMap(s => s.columns.filter(c => c.field && c.read !== 'shadow' && ((fieldType(s, c) === 'date') !== dateCols.has(c.column))).map(c => s.sheet + '.' + c.column));
   ok(dateCols.size === 9 && bad.length === 0, `the engine's ${dateCols.size} date columns are fed by canonical date fields, and no other column is${bad.length ? ' — wrong: ' + bad.join(', ') : ''}`);
 }
 
+// Stage 3C optional Products columns (EM3, owner approval 28 Nov 2026): exactly five, last on Products, read only by the shadow.
+{
+  const P = EM.SHEETS.find(s => s.sheet === 'Products'), sc = P.columns.slice(-5), shadowSrc = read('js/engine/engine-api.js');
+  ok(shadowCols.length === 5 && eq(sc, shadowCols) && eq(sc.map(c => c.column), ['Minimum_Order_Qty', 'Pack_Size', 'Launch_Month', 'Launch_Expected_Monthly_Demand', 'Launch_Ramp_Profile']) &&
+    eq(sc.map(c => c.field), ['Min_Order_Qty', 'Order_Multiple', 'Launch_Month', 'Launch_Expected_Monthly_Demand', 'Launch_Ramp_Profile']),
+    'Stage 3C: exactly five optional "shadow" columns, last on Products, fed by items Min_Order_Qty, Order_Multiple and the three launch fields');
+  ok(sc.every(c => (c.column === 'Minimum_Order_Qty' || !tokens.has(c.column)) && new RegExp('p\\.' + c.column + '\\b').test(shadowSrc)) && /m\.Minimum_Order_Qty|Minimum_Order_Qty/.test(calc),
+    'Stage 3C: analyse() and forecasting.js never read them by name (Minimum_Order_Qty only on Materials, as before); engine-api.js shadowInputs reads each one from Products');
+  ok(eq(sc.map(c => C.field('items', c.field).type), ['num', 'num', 'date', 'num', 'text']) && sc.every(c => C.field('items', c.field).onInvalid === 'blank-flag' && !C.field('items', c.field).req),
+    'Stage 3C: optional, blank-and-flag on an invalid value (never a rejected item); types num, num, date, num, text');
+}
+
 // ===================== S2: K2 — cell writing on a hand-written dataset =====================
 console.log('\n--- S2 cell writing: types, absent values, absent columns, unplaced items, fail-closed');
 const mapping = (tables) => ({ format: 'CG-IMPORT-MAPPING', version: 1, name: 'test', files: {}, tables: Object.fromEntries(Object.entries(tables).map(([t, fs_]) => [t, { sources: [{ file: t + '.csv', columns: Object.fromEntries(fs_.map(f => [f, { source: f }])) }] }])) });
@@ -171,11 +186,26 @@ const B = EW.build(DS, M1);
 const wb = B.workbook;
 ok(JSON.stringify(DS) === before2, 'build() does not change the dataset it is given');
 ok(eq(wb.SheetNames, need), 'the workbook has the engine\'s eight sheets in its order');
-ok(deepFrozen(B.report) && B.report.mapVersion === 'EM2', 'the report is frozen and names the map version');
+ok(deepFrozen(B.report) && B.report.mapVersion === 'EM3', 'the report is frozen and names the map version');
 const hdr = s => engineHeaders(wb, s);
 ok(eq(hdr('Products'), ['SKU', 'Product_Name', 'Product_Family', 'Unit_of_Measure', 'Standard_Cost_GBP', 'Selling_Price_GBP']) &&
   eq(hdr('Materials'), ['Material_ID', 'Material_Name', 'Unit_of_Measure', 'Standard_Cost_GBP', 'Default_Supplier_ID', 'Lead_Time_Days', 'Minimum_Order_Qty']),
   'columns are written only for mapped fields: Active not mapped, so no Active_YN column on Products or Materials');
+{ // Stage 3C optional columns: written only when mapped AND a product row has a value; values become cells of the canonical type
+  const L3 = ['Order_Multiple', 'Launch_Month', 'Launch_Expected_Monthly_Demand', 'Launch_Ramp_Profile'];
+  const M3 = mapping(Object.assign({}, ...Object.entries(M1.tables).map(([t, sp]) => ({ [t]: Object.keys(sp.sources[0].columns).concat(t === 'items' ? L3 : []) }))));
+  const DS3 = Object.assign({}, DS, { items: DS.items.map((r, i) => Object.assign({}, r, { Order_Multiple: null, Launch_Month: null, Launch_Expected_Monthly_Demand: null, Launch_Ramp_Profile: null },
+    r.Replenishment === 'Make' && i === DS.items.findIndex(x => x.Replenishment === 'Make') ? { Min_Order_Qty: 50, Order_Multiple: 6, Launch_Month: '2026-03-01', Launch_Expected_Monthly_Demand: 40, Launch_Ramp_Profile: '25,50,100' } : {})) });
+  const DSnone = Object.assign({}, DS, { items: DS.items.map(r => Object.assign({}, r, { Order_Multiple: null, Launch_Month: null, Launch_Expected_Monthly_Demand: null, Launch_Ramp_Profile: null }, r.Replenishment === 'Make' ? { Min_Order_Qty: null } : {})) });
+  const w3 = EW.build(DS3, M3).workbook, h3 = engineHeaders(w3, 'Products'), wN = EW.build(DSnone, M3);
+  const cell = col => { const c = h3.indexOf(col); return w3.Sheets.Products[X.utils.encode_cell({ r: 1, c })]; };
+  ok(eq(h3.slice(-5), ['Minimum_Order_Qty', 'Pack_Size', 'Launch_Month', 'Launch_Expected_Monthly_Demand', 'Launch_Ramp_Profile']) && cell('Minimum_Order_Qty').t === 'n' && cell('Minimum_Order_Qty').v === 50 &&
+    cell('Pack_Size').v === 6 && cell('Launch_Month').t === 'd' && cell('Launch_Expected_Monthly_Demand').v === 40 && cell('Launch_Ramp_Profile').t === 's' && cell('Launch_Ramp_Profile').v === '25,50,100',
+    'Stage 3C: with product values the five optional columns are written last on Products, as number, date and text cells');
+  ok(eq(engineHeaders(wN.workbook, 'Products'), ['SKU', 'Product_Name', 'Product_Family', 'Unit_of_Measure', 'Standard_Cost_GBP', 'Selling_Price_GBP']) &&
+    wN.report.sheets.find(x => x.sheet === 'Products').omitted.filter(o => /optional Stage 3C column/.test(o.why)).length === 5,
+    'Stage 3C: mapped but with no product value, no optional column is written (Products as before) and each omission is reported');
+}
 ok(eq(hdr('Inventory'), ['Snapshot_Date', 'Item_ID', 'On_Hand_Qty', 'Allocated_Qty', 'On_Order_Qty', 'Unit_Cost_GBP']) && eq(hdr('Suppliers'), ['Supplier_ID', 'Supplier_Name']),
   'unmapped fields (Reorder_Point_Qty, Safety_Stock_Qty, Country…) and not-supplied columns (Item_Type, Location) are absent, not empty');
 ok(eq(hdr('Demand History'), ['Month_Start', 'SKU', 'Units_Sold', 'Forecast_Units']) && !hdr('Demand History').includes('Customer_Orders'),
```

### `tests/browser-stage3c-chrome.js`

```diff
diff --git a/applications/inventory-intelligence-engine/tests/browser-stage3c-chrome.js b/applications/inventory-intelligence-engine/tests/browser-stage3c-chrome.js
index d3ad87c..edba9be 100644
--- a/applications/inventory-intelligence-engine/tests/browser-stage3c-chrome.js
+++ b/applications/inventory-intelligence-engine/tests/browser-stage3c-chrome.js
@@ -75,6 +75,36 @@ const sleep = ms => new Promise(r => setTimeout(r, ms));
       chk(T('"Use these answers" pressed'), await press('[data-blank-adopt]'));
       s = await state(); chk(T('earlier answer now used for this workbook'), s.answer === 'zero' && s.panel.includes('Earlier answers used'), s.answer);
       chk(T('clear on the new workbook'), await press('[data-blank-answer="clear"]'));
+      /* background reading (Web Worker), cancellation and the on-page fallback give the same analysis */
+      const LIB = path.join(__dirname, 'fixtures', 'stage3c', 'stage3c-library-480x36.xlsx'), snapR = () => page.evaluate(() => JSON.stringify({ fg: R.fg.map(x => [x.id, x.ssR, x.ropR, x.exQty, x.hc]), dq: R.dq, alt: R.alt.fg.map(x => x.ropR), altS: R.altS.fg.map(x => x.ropR) }));
+      await page.evaluate(() => localStorage.setItem('scie.readOnPage', '0')); await load(FX);
+      const pathW = await page.evaluate(() => document.body.dataset.readPath), rW = await snapR();
+      chk(T('the workbook is read in a background thread'), pathW === 'worker', pathW);
+      await page.evaluate(() => localStorage.setItem('scie.readOnPage', '1')); await load(FX);
+      chk(T('on-page fallback: same analysis as the background read'), (await page.evaluate(() => document.body.dataset.readPath)) === 'page' && (await snapR()) === rW);
+      await page.evaluate(() => localStorage.setItem('scie.readOnPage', '0'));
+      { const inp = await page.$('#f'); await inp.uploadFile(LIB); await page.waitForSelector('#stCancel', { timeout: 20000 }); await page.evaluate(() => document.querySelector('#stCancel').click()); await page.waitForFunction(() => /cancelled/i.test(document.querySelector('#st').textContent), { timeout: 60000 }); await sleep(300);
+        const after = await page.evaluate(() => ({ st: document.querySelector('#st').textContent, n: R.fg.length }));
+        chk(T('cancel: reading stops and the previous analysis is unchanged'), /previous analysis/.test(after.st) && after.n === series.length && (await snapR()) === rW, after); }
+      /* Stage 3C preview (hidden by default): shadow recommendations, what-if, evidence, forecast history download and upload */
+      await page.evaluate(() => localStorage.removeItem('scie.preview3c')); await load(FX); await page.evaluate(() => CGShell.go('planning', 'policy')); await sleep(300);
+      chk(T('preview hidden unless switched on'), (await page.$('[data-p3c-panel]')) === null);
+      await page.evaluate(() => localStorage.setItem('scie.preview3c', '1')); await page.evaluate(() => CGShell.go('planning', 'policy')); await sleep(300);
+      const pv = await page.evaluate(() => { const p = document.querySelector('[data-p3c-panel]'); return p ? { t: p.innerText, d: p.querySelectorAll('details').length, base: JSON.stringify(R.fg.map(x => [x.ssR, x.ropR])) } : null; });
+      chk(T('preview panel: labelled not approved, cash view, ranked evidence'), pv && /not approved/.test(pv.t) && /Cash and working capital/.test(pv.t) && pv.d >= 10, pv && pv.t.slice(0, 200));
+      chk(T('what-if 98% pressed'), await press('[data-set="p3cSvc=0.98"]'));
+      const pv2 = await page.evaluate(() => { const p = document.querySelector('[data-p3c-panel]'); return { t: p.innerText, base: JSON.stringify(R.fg.map(x => [x.ssR, x.ropR])) }; });
+      chk(T('what-if changes the shadow figures only'), pv2.t !== pv.t && pv2.base === pv.base);
+      const DL = path.join(SHOTS, `downloads-${mode}`); fs.mkdirSync(DL, { recursive: true }); const dl = await page.target().createCDPSession(); await dl.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
+      chk(T('"Add this analysis to the history" pressed'), await press('[data-p3c-capture]'));
+      chk(T('history summary shown'), /1 snapshot\(s\)/.test(await page.evaluate(() => document.querySelector('[data-p3c-panel]').innerText)));
+      const before = new Set(fs.readdirSync(DL)); chk(T('"Download history" pressed'), await press('[data-p3c-download]'));
+      let gz = null; for (let i = 0; i < 40 && !gz; i++) { await sleep(250); gz = fs.readdirSync(DL).find(n => !before.has(n) && /\.gz$/.test(n)); }
+      const bytes = gz ? fs.readFileSync(path.join(DL, gz)) : null;
+      chk(T('the history downloads compressed (gzip bytes 1f 8b) and decompresses to the history format'), bytes && bytes[0] === 0x1f && bytes[1] === 0x8b && JSON.parse(require('zlib').gunzipSync(bytes).toString()).format === 'scie-forecast-history', gz);
+      if (bytes) { const inp = await page.$('input[data-p3c-load]'); await inp.uploadFile(path.join(DL, gz)); await sleep(800); }
+      chk(T('loading the downloaded history verifies every record'), /History loaded: 1 record\(s\) verified/.test(await page.evaluate(() => document.querySelector('[data-p3c-panel]').innerText)));
+      await page.evaluate(() => localStorage.removeItem('scie.preview3c'));
       await load(NS); await goDup(); s = await state();
       chk(T('Northstar (no blank months): no question shown'), s.panel === null && s.products === 0);
       chk(T('no page errors'), errs.length === 0, errs);
```

### `tests/stage3c/make-library-workbook.js`

```diff
diff --git a/applications/inventory-intelligence-engine/tests/stage3c/make-library-workbook.js b/applications/inventory-intelligence-engine/tests/stage3c/make-library-workbook.js
index e729ad4..38b8fd6 100644
--- a/applications/inventory-intelligence-engine/tests/stage3c/make-library-workbook.js
+++ b/applications/inventory-intelligence-engine/tests/stage3c/make-library-workbook.js
@@ -20,7 +20,7 @@ function workbook(list, opt) {
   const prod = [], bom = [], inv = I.filter(r => r.Item_Type !== 'Finished_Good'), dem = [];
   list.forEach((s, k) => {
     const base = fgs[k % fgs.length], id = s.sku || s.id, p = P.find(x => x.SKU === base);
-    prod.push(Object.assign({}, p, { SKU: id, Product_Name: 'Synthetic ' + s.pattern + ' ' + id }));
+    prod.push(Object.assign({}, p, { SKU: id, Product_Name: 'Synthetic ' + s.pattern + ' ' + id }, (opt.productExtra || {})[id] || {})); // productExtra: optional Stage 3C columns (launch plan, minimum order, pack size)
     B.filter(b => b.SKU === base).forEach(b => bom.push(Object.assign({}, b, { SKU: id })));
     const ir = I.find(r => r.Item_ID === base); inv.push(Object.assign({}, ir, { Item_ID: id }));
     const n = s.values.length, first = 36 - n; // a cut series occupies the most recent months
```

### `tests/test-stage3c-shadow.js`

```diff
diff --git a/applications/inventory-intelligence-engine/tests/test-stage3c-shadow.js b/applications/inventory-intelligence-engine/tests/test-stage3c-shadow.js
index 12d8a27..582e04a 100644
--- a/applications/inventory-intelligence-engine/tests/test-stage3c-shadow.js
+++ b/applications/inventory-intelligence-engine/tests/test-stage3c-shadow.js
@@ -15,6 +15,12 @@ ok(near(S.tsb([0, 4, 0, 0, 6]), 4.2 * 0.829), 'TSB by hand: probability 1 -> 0.9
 ok(S.sba([0, 0, 0]) === 0 && S.tsb([0, 0]) === 0, 'no demand -> rate 0');
 ok(near(S.invN(0.95), 1.6448536, 1e-6) && near(S.invN(0.975), 1.959964, 1e-6) && Math.abs(S.invN(0.5)) < 1e-9 && near(S.invN(0.01), -2.326348, 1e-6), 'inverse normal: 95%, 97.5%, 50%, 1%');
 ok(S.quant([1, 2, 3, 4, 5], 0.5) === 3 && near(S.quant([10, 20], 0.95), 19.5), 'percentile with linear interpolation');
+ok(near(S.croston([0, 4, 0, 0, 6]), 2) && near(S.ses([10, 20, 40], 0.5), 27.5), 'Croston by hand (4.2 / 2.1 = 2); exponential smoothing at weight 0.5 by hand (10 -> 15 -> 27.5)');
+{ const d = S.damped([10, 12, 14], 2); /* by hand: l=10,b=2; i=1: l=0.3*12+0.7*(10+1.8)=11.86, b=0.1*1.86+0.81*2=1.806; i=2: l=0.3*14+0.7*(11.86+1.6254)=13.63978, b=0.1*1.77978+0.81*1.806=1.640838; h1=l+0.9b, h2=l+(0.9+0.81)b */
+  ok(near(d[0], 13.63978 + 0.9 * 1.640838, 1e-6) && near(d[1], 13.63978 + 1.71 * 1.640838, 1e-6), 'damped trend by hand (alpha 0.3, beta 0.1, phi 0.9)'); }
+ok(near(S.lossG(0), 0.3989423, 1e-6) && near(S.lossG(1), 0.0833155, 1e-5) && near(S.lossG(-1), 1.0833155, 1e-5), 'normal loss function G(0), G(1), G(-1)');
+{ const k = S.kFill(10, 100, 0.95); ok(near(10 * S.lossG(k), 5, 1e-6), `fill-rate k: 10 x G(k) = 5% of an order of 100 (k ${k.toFixed(4)})`); }
+ok(near(S.sEmp([0, 10, 20, 30], 10, 0.5), 15, 1e-9), 'empirical reorder point by hand: mean shortage (0+0+5+15)/4 = 5 = 50% of 10 at 15');
 /* 2. policies by segment, on hand-made products (lead time 61 days = 2 months) */
 const last = Date.UTC(2026, 9, 1), base = (hc, o) => Object.assign({ id: 'T', hc, h: hc.filter(v => v !== null), lt: 2 * DPM, ltS: 0, cost: 10, av: 50, pos: 50 }, o || {});
 const run = x => { const F = ctx.__fc(x, last), p = P.profile(x.hc); return { F, p, s: S.policy(x, F, p, last) }; };
@@ -31,20 +37,28 @@ const run = x => { const F = ctx.__fc(x, last), p = P.profile(x.hc); return { F,
   const sm = S.policy(base(hc, { pos: 0 }), F, p, last, { moq: 500 }); ok(sm.order === 500 && /minimum order/.test(sm.why.join()), 'order raised to the minimum order quantity');
   const sp = S.policy(base(hc, { pos: 0 }), F, p, last, { pack: 7 }); ok(sp.order % 7 === 0 && sp.order >= Math.ceil(sp.rop + F.f[0]) && sp.order - Math.ceil(sp.rop + F.f[0]) < 7, 'order rounded up to whole packs');
   const sr = S.policy(x, F, p, last, { reviewDays: DPM }); ok(sr.reviewDays > 0 && sr.ltDemand > s.ltDemand && /review period/.test(sr.why.join()), 'a review period extends the protection interval');
-  const s98 = S.policy(x, F, p, last, { service: 0.98 }); ok(near(s98.ss, S.invN(0.98) * sig) && s98.ss > s.ss, 'what-if 98% uses its own z and raises safety stock');
+  { const Q = Math.max(F.f[0], 0), k = S.kFill(sig, Q, 0.95); ok(s.measure === 'share of demand served' && near(s.ss, Math.max(1.65 * sig, k * sig)), 'regular, demand served: safety stock = max(cycle buffer, fill-rate buffer)'); }
+  const s98 = S.policy(x, F, p, last, { service: 0.98, measure: 'cycle' }); ok(near(s98.ss, S.invN(0.98) * sig) && s98.ss > s.ss, 'what-if 98% uses its own z and raises safety stock');
 }
 { // occasional: 36 months of 0/8 -> SBA rate, 95th percentile of 2-month totals
-  const hc = Array.from({ length: 36 }, (_, i) => ((i * 7) % 5 === 0 ? 8 + (i % 4) : 0)), { p, s } = run(base(hc)), win = [];
+  const hc = Array.from({ length: 36 }, (_, i) => ((i * 7) % 5 === 0 ? 8 + (i % 4) : 0)), { p } = run(base(hc)), s = S.policy(base(hc), ctx.__fc(base(hc), last), P.profile(hc), last, { measure: 'cycle' }), win = [];
   for (let i = 0; i + 2 <= 36; i++) win.push(hc[i] + hc[i + 1]);
   const srt = win.slice().sort((a, b) => a - b), q = srt[Math.floor(0.95 * 34)] + (srt[Math.ceil(0.95 * 34)] - srt[Math.floor(0.95 * 34)]) * (0.95 * 34 - Math.floor(0.95 * 34));
   /* method selection worked out here: the approved method, SBA and TSB from the same 8 earlier origins; an alternative needs a
      mean absolute lead-time error at least 10% lower than the approved method's */
-  const F0 = ctx.__fc(base(hc), last), err = { approved: [], sba: [], tsb: [] };
-  for (let t = 34; t >= ({ mean: 3, ma3: 3, ma6: 6, wma3: 3, trend: 6, seasonal: 24 })[F0.best] && err.approved.length < 8; t--) { const a = hc[t] + hc[t + 1], f = ctx.__FM[F0.best](hc.slice(0, t), 2); err.approved.push(f[0] + f[1] - a); err.sba.push(S.sba(hc.slice(0, t)) * 2 - a); err.tsb.push(S.tsb(hc.slice(0, t)) * 2 - a); }
-  const mae = k => err[k].reduce((x, y) => x + Math.abs(y), 0) / err[k].length; let pick = 'approved'; ['sba', 'tsb'].forEach(k => { if (mae(k) <= 0.9 * mae('approved') && mae(k) < mae(pick)) pick = k; });
-  const rate = pick === 'sba' ? S.sba(hc) : pick === 'tsb' ? S.tsb(hc) : F0.f[0];
-  ok(s.selection && s.selection.origins === 8 && s.selection.method === (pick === 'approved' ? F0.best : pick) && near(s.selection.mae.sba, mae('sba')) && near(s.selection.mae.tsb, mae('tsb')) && near(s.selection.mae.approved, mae('approved')), `method selection by lead-time error: ${pick} (approved ${mae('approved').toFixed(2)}, SBA ${mae('sba').toFixed(2)}, TSB ${mae('tsb').toFixed(2)})`);
-  ok(p.segment === 'Occasional' && s.basis === 'occasional' && win.length === 35 && near(s.ltDemand, rate * 2) && near(s.rop, Math.max(rate * 2, q)), `occasional: rate from the selected method; ROP = 95th percentile of 35 two-month totals (${q})`);
+  /* selection v3, worked out here: every candidate from the same 8 origins; an alternative needs >= 10% lower error over 4+ origins
+     AND lower error over the 3 most recent origins (intermittent: no level-change guard) */
+  const F0 = ctx.__fc(base(hc), last), K = Object.keys(S.CAND), err = { approved: [] }; K.forEach(k => { err[k] = []; });
+  for (let t = 34; t >= ({ mean: 3, ma3: 3, ma6: 6, wma3: 3, trend: 6, seasonal: 24 })[F0.best] && err.approved.length < 8; t--) { const a = hc[t] + hc[t + 1], f = ctx.__FM[F0.best](hc.slice(0, t), 2); err.approved.push(f[0] + f[1] - a); K.forEach(k => { const g = S.CAND[k](hc.slice(0, t), 2); err[k].push(g[0] + g[1] - a); }); }
+  const mae = (k, n) => { const e = err[k].slice(0, n || 99); return e.reduce((x, y) => x + Math.abs(y), 0) / e.length; }; let pick = 'approved';
+  K.forEach(k => { if (mae(k) <= 0.9 * mae('approved') && mae(k, 3) < mae('approved', 3) && mae(k) < mae(pick)) pick = k; });
+  const rate = pick !== 'approved' ? S.CAND[pick](hc, 1)[0] : F0.f[0];
+  ok(s.selection && s.selection.origins === 8 && s.selection.method === (pick === 'approved' ? F0.best : pick) && K.every(k => near(s.selection.mae[k], mae(k))) && near(s.selection.mae.approved, mae('approved')), `method selection v3 by lead-time error: ${pick} (approved ${mae('approved').toFixed(2)}, ${K.map(k => k + ' ' + mae(k).toFixed(2)).join(', ')})`);
+  ok(p.segment === 'Occasional' && s.basis === 'occasional' && win.length === 35 && near(s.ltDemand, pick === 'approved' ? F0.f[0] + F0.f[1] : rate * 2) && near(s.rop, Math.max(rate * 2, q)), `occasional, cycle measure (frozen baseline): rate from the selected method; ROP = 95th percentile of 35 two-month totals (${q})`);
+  /* demand-served measure (A1): Willemain bootstrap of the last 24 months, ROP so that expected shortage <= 5% of the order */
+  const sf = run(base(hc)).s, bs = S.boot(hc.slice(-24), 2, 'T', 1000), esc = r => bs.reduce((a, v) => a + Math.max(0, v - r), 0) / bs.length, Qf = sf.ltDemand / 2;
+  ok(sf.measure === 'share of demand served' && JSON.stringify(S.boot(hc.slice(-24), 2, 'T', 1000)) === JSON.stringify(bs) && sf.rop >= S.quant(bs, 0.95) - 1e-9 && esc(sf.rop) <= 0.05 * Qf + 1e-6 && sf.rop >= sf.ltDemand, `occasional, demand served: bootstrap is reproducible; ROP ${sf.rop.toFixed(1)} keeps expected shortage ${esc(sf.rop).toFixed(3)} within 5% of the order ${Qf.toFixed(2)}`);
+  ok(Math.max(...bs) > Math.max(...win), 'the bootstrap can produce lead-time totals above anything recorded');
 }
 { // new: launched 3 months ago
   const hc = new Array(33).fill(null).concat([10, 20, 30]), { s } = run(base(hc));
@@ -68,5 +82,72 @@ const run = x => { const F = ctx.__fc(x, last), p = P.profile(x.hc); return { F,
   ok(items.every(i => i.why.length > 0), 'every item carries its explanation (evidence)');
   ok(items.filter(i => i.segment === 'Fading').every(i => i.order === 0) && items.filter(i => i.segment === 'New').every(i => i.ss === 0), 'segment rules hold across the library');
 }
+/* 4. M2.1-M2.2 additions (28 Nov 2026): blended lead-time spread, raw materials, optional Products columns, ranking */
+{
+  // blended spread by hand: material A (supplier S) 3 orders 10, 12, 14; B (S) 5 orders 20, 20, 24, 16, 20 -> pooled differences 2 + 4 = 6 < 8 -> portfolio pool
+  const obs = [10, 12, 14].map(d => ({ m: 'A', s: 'S', d })).concat([20, 20, 24, 16, 20].map(d => ({ m: 'B', s: 'S', d }))), lb = S.ltBlend(obs, { C: 30 });
+  const sA = 2, mA = 12, sq = (4 + 0 + 4) + (0 + 0 + 16 + 16 + 0), rel = (4 / 144 + 0 + 4 / 144) + (0 + 0 + 16 / 400 + 16 / 400 + 0), pa = Math.sqrt(sq / 6), pr = Math.sqrt(rel / 6), wA = 2 / 6;
+  ok(near(lb.A.sd, wA * sA + (1 - wA) * Math.sqrt(pa * pr * mA)) && lb.A.basis === 'portfolio pool (estimated)' && lb.A.n === 3, `blended lead-time spread by hand: material A ${lb.A.sd.toFixed(3)} days (weight ${wA.toFixed(2)} own)`);
+  ok(lb.C.basis === 'assumed' && near(lb.C.sd, 6), 'no lead-time history: 20% of the stated 30 days, marked assumed');
+  const obs2 = obs.concat([5, 7, 9, 11].map(d => ({ m: 'D', s: 'S', d }))), lb2 = S.ltBlend(obs2, {});
+  ok(lb2.A.basis === 'supplier pool', 'with 8+ pooled differences at the supplier, the supplier pool is used');
+  // raw material by hand
+  const x = { id: 'R', lt: 2 * DPM, m: 100, hc: [80, 120, 100, 100, 90, 110], moq: 500, pos: 0, av: 0, cost: 2 }, sdU = Math.sqrt((400 + 400 + 0 + 0 + 100 + 100) / 5), tot = Math.sqrt(sdU * sdU * 2 + ((100 / DPM) * 3) ** 2);
+  const rp = S.rmPolicy(x, { sd: 3, basis: 'supplier pool', why: 'w' });
+  ok(near(rp.ltDemand, 200) && near(rp.ss, Math.max(1.65 * tot, S.kFill(tot, 500, 0.95) * tot)) && rp.order === 500, 'raw material by hand: usage x lead time, usage and lead-time spread combined, minimum order applied');
+}
+{
+  const L2 = require('./stage3c/demand-library.js'), W2 = require('./stage3c/make-library-workbook.js');
+  const lib = L2.build(L2.SEEDS.evaluate).series.filter(s => s.set === 'library' && s.variant === 'full'), pick = lib.filter(s => s.pattern === 'new').slice(0, 2).concat(lib.filter(s => s.pattern === 'smooth').slice(0, 10));
+  const none = Object.assign({}, lib.find(s => s.pattern === 'smooth' && !pick.includes(s)), { values: new Array(36).fill(null) }); none.values[0] = 0; // a product with no sales yet (one recorded zero)
+  const set = pick.concat([none]), extra = { [pick[0].id]: { Launch_Month: new Date(Date.UTC(2026, 4, 1)), Launch_Expected_Monthly_Demand: 120, Launch_Ramp_Profile: '25,50,100' },
+    [none.id]: { Launch_Month: '2026-12', Launch_Expected_Monthly_Demand: 60 }, [pick[2].id]: { Minimum_Order_Qty: 5000, Pack_Size: 7 } };
+  const wbA = W2.workbook(set, { title: 'plain' }), wbB = W2.workbook(set, { title: 'plain', productExtra: extra });
+  const ra = ctx.__go(wbA), A = JSON.stringify({ fg: ra.fg.map(x => [x.id, x.ssR, x.ropR, x.exQty, x.sev]), dq: ra.dq }), rb = ctx.__go(wbB), B = JSON.stringify({ fg: rb.fg.map(x => [x.id, x.ssR, x.ropR, x.exQty, x.sev]), dq: rb.dq });
+  ok(A === B, 'the optional Products columns change no approved figure and raise no data-quality message');
+  const sh = ctx.__E.shadow(), lp = sh.items[pick[0].id], hc = rb.fg.find(x => x.id === pick[0].id).hc, li = 30, sold = hc.slice(li).filter(v => v !== null), k = sold.length, own = sold.reduce((a, b) => a + b, 0) / k, w = k / (k + 3);
+  const lt = rb.fg.find(x => x.id === pick[0].id).lt / DPM, age = 36 - li, plan = 120 * 1;
+  let ltd = 0; for (let i = 0; i < Math.ceil(lt); i++) ltd += (w * own + (1 - w) * plan) * Math.max(0, Math.min(1, lt - i));
+  ok(lp.basis === 'launch plan' && near(lp.ltDemand, ltd) && lp.ss === 0, `launch plan blended with ${k} months of sales by hand (launch May 2026 = month 31, ramp complete)`);
+  const ln = sh.items[none.id]; ok(ln.basis === 'launch plan' && near(ln.ltDemand, 60 * (rb.fg.find(x => x.id === none.id).lt / DPM)) && /no sales yet/.test(ln.why.join()), 'launch plan for a product with no sales yet');
+  const mq = sh.items[pick[2].id]; ok(mq.order === 0 || (mq.order >= 5000 && mq.order % 7 === 0), 'Products Minimum_Order_Qty and Pack_Size are applied to the shadow order');
+  ok(sh.ranking.length === sh.totals.policies && sh.ranking.every((r, i, a) => i === 0 || a[i - 1].shortRisk >= r.shortRisk), 'ranking: shortage risks first, then cash release');
+  ok(Object.keys(sh.rm).length === rb.rm.length && Object.values(sh.rm).some(p => /supplier pool|portfolio pool/.test(p.ltSpreadBasis)), 'raw materials get shadow policies with the blended lead-time spread');
+}
+/* 5. optional Products columns in the canonical import route (EM3; owner approval 28 Nov 2026) and value checks */
+{
+  const L2 = require('./stage3c/demand-library.js'), W2 = require('./stage3c/make-library-workbook.js');
+  const lib = L2.build(L2.SEEDS.evaluate).series.filter(s => s.set === 'library' && s.variant === 'full'), set = lib.filter(s => s.pattern === 'smooth').slice(0, 6);
+  const extra = { [set[0].id]: { Minimum_Order_Qty: -5, Pack_Size: 'six' }, [set[1].id]: { Launch_Month: 'soon', Launch_Expected_Monthly_Demand: 40 },
+    [set[2].id]: { Launch_Expected_Monthly_Demand: 30, Launch_Ramp_Profile: '25,half,100' }, [set[3].id]: { Launch_Month: '2026-06' }, [set[4].id]: { Minimum_Order_Qty: 200, Pack_Size: 12 } };
+  ctx.__go(W2.workbook(set, { title: 'plain', productExtra: extra }));
+  const iss = ctx.__E.shadow().inputIssues, has = (id, col) => iss.some(i => i.sku === id && i.column === col);
+  ok(iss.length === 5 && has(set[0].id, 'Minimum_Order_Qty') && has(set[0].id, 'Pack_Size') && has(set[1].id, 'Launch_Month') && has(set[2].id, 'Launch_Ramp_Profile') && has(set[3].id, 'Launch_Month') && !iss.some(i => i.sku === set[4].id),
+    `direct upload: unusable optional values are listed in shadow().inputIssues (5: negative, text, bad month, bad ramp entry, month without demand), valid ones are not (${iss.length})`);
+  ok(ctx.__E.shadow() === ctx.__E.shadow(), 'shadow() with input issues is still memoised');
+  // canonical route: Stage 1 cleaning, then the engine map writes the optional columns
+  const ic = vm.createContext({ console }); vm.runInContext(fs.readFileSync(path.join(APP, 'assets', 'xlsx.mini.min.js'), 'utf8'), ic);
+  ['canonical', 'read', 'clean', 'mapping', 'validate', 'engine-map', 'engine-workbook'].forEach(f => vm.runInContext(js('import/' + f + '.js'), ic, { filename: f + '.js' }));
+  const G = ic.CGImport, V = G.validate, IX = ic.XLSX;
+  ok(V.rampProfileProblem('25,50,100') === null && V.rampProfileProblem('25; 50 100') === null && V.rampProfileProblem('0.25,1') === null && /numbers/.test(V.rampProfileProblem('25,half')) &&
+    /numbers/.test(V.rampProfileProblem('-10,50')) && /numbers/.test(V.rampProfileProblem('25%,50%')) && /36/.test(V.rampProfileProblem(Array(37).fill(100).join(','))),
+    'ramp-up profile check: lists of numbers of 0 or more (commas, semicolons, spaces) accepted; text, negatives, "%" and more than 36 values refused');
+  const H = ['Item_ID', 'Item_Name', 'Is_Sold', 'Replenishment', 'Min_Order_Qty', 'Order_Multiple', 'Launch_Month', 'Launch_Expected_Monthly_Demand', 'Launch_Ramp_Profile'];
+  const rows = [['P1', 'Widget', 'Y', 'Make', '50', '6', '2026-03-01', '40', '25,50,100'], ['P2', 'Gadget', 'Y', 'Make', '', '', '2026-13-01', '£40', '25,lots'], ['M1', 'Steel', 'N', 'Buy', '500', '', '', '', '']]
+    .concat(Array.from({ length: 22 }, (_, i) => ['Q' + i, 'Other ' + i, 'Y', 'Make', '', '', '', '', '']));
+  const csv = a => a.map(r => r.map(v => /[",]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v).join(',')).join('\n') + '\n', mapping = { format: 'CG-IMPORT-MAPPING', version: 1, name: 'S3C', files: { 'items.csv': { dateFormat: 'ISO' }, 'stock.csv': { dateFormat: 'ISO' } }, dataset: { Snapshot_Date: '2026-10-31' },
+    tables: { items: { sources: [{ file: 'items.csv', columns: Object.fromEntries(H.map(h => [h, { source: h }])) }] }, stock: { sources: [{ file: 'stock.csv', columns: { Item_ID: { source: 'Item_ID' }, Snapshot_Date: { source: 'Snapshot_Date' }, On_Hand_Qty: { source: 'On_Hand_Qty' } } }] } } };
+  const r = V.importFiles(mapping, [{ name: 'items.csv', text: csv([H].concat(rows)) }, { name: 'stock.csv', text: csv([['Item_ID', 'Snapshot_Date', 'On_Hand_Qty']].concat(rows.map(x => [x[0], '2026-10-31', '5']))) }]);
+  const it = id => (r.dataset.items || []).find(x => x.Item_ID === id), bl = f => (r.issues.find(i => i.code === 'FIELD_BLANKED' && i.table === 'items' && i.field === f) || { rows: [] }).rows;
+  ok(it('P1') && it('P1').Launch_Month === '2026-03-01' && it('P1').Launch_Expected_Monthly_Demand === 40 && it('P1').Launch_Ramp_Profile === '25,50,100' && it('P1').Order_Multiple === 6,
+    'canonical route: valid launch-plan values become canonical values (ISO date, number, text)');
+  ok(it('P2') && it('P2').Launch_Month === null && it('P2').Launch_Expected_Monthly_Demand === null && it('P2').Launch_Ramp_Profile === null && bl('Launch_Month').length === 1 && bl('Launch_Expected_Monthly_Demand').length === 1 &&
+    /ramp-up profile/.test((bl('Launch_Ramp_Profile')[0] || {}).reason) && (r.dataset.items || []).length === rows.length,
+    'canonical route: an invalid month, a money value as demand and a bad ramp profile are blanked and flagged; no item is rejected');
+  const B = G.engineWorkbook.build({ items: r.dataset.items, stock: r.dataset.stock }, mapping), ws = B.workbook.Sheets.Products, hdr = IX.utils.sheet_to_json(ws, { header: 1 })[0], P1r = IX.utils.sheet_to_json(ws, { raw: true }).find(x => x.SKU === 'P1');
+  ok(hdr.slice(-5).join() === 'Minimum_Order_Qty,Pack_Size,Launch_Month,Launch_Expected_Monthly_Demand,Launch_Ramp_Profile' && P1r.Minimum_Order_Qty === 50 && P1r.Pack_Size === 6 && P1r.Launch_Expected_Monthly_Demand === 40 && P1r.Launch_Ramp_Profile === '25,50,100' &&
+    Object.prototype.toString.call(P1r.Launch_Month) === '[object Date]' && B.report.mapVersion === 'EM3',
+    'canonical route: the engine workbook carries the five optional columns with the names the shadow reads');
+}
 console.log(`test-stage3c-shadow: ${pass} passed, ${fail} failed`);
 process.exit(fail ? 1 : 0);
```

### `tests/stage3c/inventory-eval.js`

```diff
diff --git a/applications/inventory-intelligence-engine/tests/stage3c/inventory-eval.js b/applications/inventory-intelligence-engine/tests/stage3c/inventory-eval.js
index 6bd1a30..c56937b 100644
--- a/applications/inventory-intelligence-engine/tests/stage3c/inventory-eval.js
+++ b/applications/inventory-intelligence-engine/tests/stage3c/inventory-eval.js
@@ -35,24 +35,28 @@ const info = {}; R.fg.forEach(x => { const h = x.hc.filter(v => v !== null); inf
 function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
 const DIM = [30, 31, 30, 31, 31, 28, 31, 30, 31, 30, 31, 31]; // Nov 2026 .. Oct 2027 (the replayed months follow the 24 training months)
 function daily(s, k) { const r = rng(1000 + k), d = []; s.values.slice(24).forEach((u, m) => { const a = new Array(DIM[m]).fill(0); const n = Math.min(u, 400), unit = u / Math.max(1, n); for (let i = 0; i < n; i++) a[Math.floor(r() * DIM[m])] += unit; d.push(...a); }); return d; }
-function sim(dem, rop, q) {
-  if (rop === null) return null; let stock = rop + q, served = 0, want = 0, sum = 0, outs = 0, wasOut = false; const pipe = [];
+/* scenario options: --ltcv=0.2 random lead time per order (normal, coefficient of variation; at least 30% of the stated lead time);
+   --moq=2 a supplier minimum order of that many months of average demand (both methods' orders are raised to it) */
+const ARG = k => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? +a.split('=')[1] : 0; }, LTCV = ARG('ltcv'), MOQM = ARG('moq');
+function sim(dem, rop, q, k) {
+  if (rop === null) return null; const r = rng(77 + k), nz = () => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }, moq = MOQM * q;
+  let stock = rop + q, served = 0, want = 0, sum = 0, outs = 0, wasOut = false, daysOut = 0, orders = 0, bought = 0, excess = 0; const pipe = [];
   for (let t = 0; t < dem.length; t++) {
-    while (pipe.length && pipe[0].at <= t) stock += pipe.shift().q;
-    const s = Math.min(stock, dem[t]); served += s; want += dem[t]; stock -= s; const out = s < dem[t] - 1e-9; if (out && !wasOut) outs++; wasOut = out;
-    const ip = stock + pipe.reduce((a, b) => a + b.q, 0); if (ip <= rop) pipe.push({ at: t + LT, q: rop + q - ip });
-    sum += stock;
+    for (let i = pipe.length - 1; i >= 0; i--) if (pipe[i].at <= t) { stock += pipe[i].q; pipe.splice(i, 1); }
+    const s = Math.min(stock, dem[t]); served += s; want += dem[t]; stock -= s; const out = s < dem[t] - 1e-9; if (out && !wasOut) outs++; if (out) daysOut++; wasOut = out;
+    const ip = stock + pipe.reduce((a, b) => a + b.q, 0); if (ip <= rop) { const lt = LTCV ? Math.max(Math.round(LT * 0.3), Math.round(LT * (1 + LTCV * nz()))) : LT, qq = Math.max(rop + q - ip, moq); pipe.push({ at: t + lt, q: qq }); orders++; bought += qq; }
+    sum += stock; let need = 0; for (let j = t + 1; j < Math.min(dem.length, t + 91); j++) need += dem[j]; excess += Math.max(0, stock - need); // hindsight excess: stock not needed in the next 90 days
   }
-  return { served, want, avgStock: sum / dem.length, outs };
+  return { served, want, avgStock: sum / dem.length, outs, daysOut, orders, bought, excess: excess / dem.length };
 }
-const res = {}; lib.forEach((s, k) => { const d = daily(s, k), I = info[s.id]; res[s.id] = { seg: I.seg, cost: I.cost }; ['approved', 'shadow'].forEach(m => { res[s.id][m] = TG.map(t => sim(d, pol[m][s.id][t], I.q)); }); });
+const res = {}; lib.forEach((s, k) => { const d = daily(s, k), I = info[s.id]; res[s.id] = { seg: I.seg, cost: I.cost }; ['approved', 'shadow'].forEach(m => { res[s.id][m] = TG.map(t => sim(d, pol[m][s.id][t], I.q, k)); }); });
 /* aggregate curves, interpolation, bootstrap */
 const ids = Object.keys(res).filter(id => res[id].approved.every(Boolean) && res[id].shadow.every(Boolean));
 function curve(set, m) { return TG.map((t, i) => { let sv = 0, w = 0, st = 0; set.forEach(id => { const r = res[id][m][i]; sv += r.served; w += r.want; st += r.avgStock * res[id].cost; }); return { a: w ? sv / w : 1, s: st }; }); }
 function at95(c) { const p = c.slice().sort((x, y) => x.a - y.a); for (let i = 0; i + 1 < p.length; i++) if (p[i].a <= 0.95 && p[i + 1].a >= 0.95) { const f = p[i + 1].a === p[i].a ? 0 : (0.95 - p[i].a) / (p[i + 1].a - p[i].a); return p[i].s + f * (p[i + 1].s - p[i].s); } return null; }
 function ratio(set) { const a = at95(curve(set, 'approved')), b = at95(curve(set, 'shadow')); return a && b !== null ? b / a : null; }
 const segs = {}; ids.forEach(id => (segs[res[id].seg] || (segs[res[id].seg] = [])).push(id));
-const rb = rng(20261128), out = { leadDays: LT, products: ids.length, segments: {} };
+const rb = rng(20261128), out = { leadDays: LT, leadTimeCV: LTCV, moqMonths: MOQM, products: ids.length, segments: {} };
 function boot(groups) { const v = []; for (let b = 0; b < (QUICK ? 300 : 2000); b++) { const s = []; groups.forEach(g => { for (let i = 0; i < g.length; i++) s.push(g[Math.floor(rb() * g.length)]); }); const r = ratio(s); if (r !== null) v.push(r); } v.sort((x, y) => x - y); return v.length ? { lo: v[Math.floor(v.length * 0.025)], hi: v[Math.ceil(v.length * 0.975) - 1], n: v.length } : null; }
 const report = (name, set, groups) => {
   const ca = curve(set, 'approved'), cs = curve(set, 'shadow'), r = ratio(set), ci = boot(groups), py = set.length * 1, oa = set.reduce((q, id) => q + res[id].approved[1].outs, 0), os = set.reduce((q, id) => q + res[id].shadow[1].outs, 0);
@@ -68,8 +72,10 @@ const report = (name, set, groups) => {
     curve: { approved: ca.map(p => [+p.a.toFixed(4), Math.round(p.s)]), shadow: cs.map(p => [+p.a.toFixed(4), Math.round(p.s)]) },
     stockRatioAtEqualAvailability: r === null ? 'not bracketed' : +r.toFixed(4), ci95: ci && { lo: +ci.lo.toFixed(4), hi: +ci.hi.toFixed(4) },
     verdict: r === null || !ci ? 'not measurable (95% not bracketed)' : ci.hi < 1 ? 'superior (upper bound < 1.00)' : ci.hi <= 1.02 ? 'non-inferior (upper bound <= 1.02)' : r <= 1 ? 'inconclusive (upper bound > 1.02)' : 'worse',
-    stockoutsPerProductYear: { approved: +(oa / py).toFixed(3), shadow: +(os / py).toFixed(3) }, perProductBracketed95: `${br}/${set.length}` };
+    stockoutsPerProductYear: { approved: +(oa / py).toFixed(3), shadow: +(os / py).toFixed(3) },
+    at95Target: ['approved', 'shadow'].reduce((o, m) => { const g = f => set.reduce((q, id) => q + f(res[id][m][1], res[id]), 0); o[m] = { stockoutDaysPerProductYear: +(g(r => r.daysOut) / py).toFixed(2), averageStockGBP: Math.round(g((r, x) => r.avgStock * x.cost)), hindsightExcessGBP: Math.round(g((r, x) => r.excess * x.cost)), ordersPerProductYear: +(g(r => r.orders) / py).toFixed(2), purchasedGBP: Math.round(g((r, x) => r.bought * x.cost)) }; return o; }, {}), perProductBracketed95: `${br}/${set.length}` };
 };
 Object.entries(segs).forEach(([k, v]) => report(k, v, [v]));
 report('All products', ids, Object.values(segs));
+if (process.env.DBG) { const o = ids.filter(id => res[id].seg === process.env.DBG).map(id => { const r = res[id].shadow[4]; return [id, +(r.served / r.want).toFixed(3), Math.round(r.want), +pol.shadow[id][0.995].toFixed(1), +info[id].q.toFixed(1)]; }).sort((a, b) => a[1] - b[1]).slice(0, 8); console.error(JSON.stringify(o)); }
 console.log(JSON.stringify(out, null, 1));
```

### `tests/stage3c/method-eval.js`

```diff
diff --git a/applications/inventory-intelligence-engine/tests/stage3c/method-eval.js b/applications/inventory-intelligence-engine/tests/stage3c/method-eval.js
index aa0358d..b3e88cb 100644
--- a/applications/inventory-intelligence-engine/tests/stage3c/method-eval.js
+++ b/applications/inventory-intelligence-engine/tests/stage3c/method-eval.js
@@ -2,14 +2,15 @@
 // Held-out library (seed 20261205, variant full). At each boundary b = 23..32 (months known: 0..b only), a 3-month lead time:
 // approved = the approved forecast summed over 3 months; shadow = CGShadow's lead-time demand (approved method, SBA or TSB as
 // selected from the product's own earlier forecasts, and the segment rules). Error = |forecast total - actual total| over the
-// next 3 months, summed and divided by the actual total, by pattern. Usage: node tests/stage3c/method-eval.js
+// next 3 months, summed and divided by the actual total, by pattern. Usage: node tests/stage3c/method-eval.js [seed]
+// (default: the evaluation seed 20261205; the selection rules were adjusted on it, so a fresh seed is the independent check)
 'use strict';
 const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
 const L = require('./demand-library.js'), APP = path.join(__dirname, '..', '..');
 const ctx = vm.createContext({ XLSX, console, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
 vm.runInContext(['calculations.js', 'forecasting.js'].map(n => fs.readFileSync(path.join(APP, 'js', n), 'utf8')).join('\n;\n') + '\n;this.__f=fcast;this.__S=CGShadow;this.__P=CGProfile;', ctx);
 const DPM = 365 / 12, ms = Array.from({ length: 36 }, (_, i) => Date.UTC(2023, 10 + i, 1)), by = {};
-L.build(L.SEEDS.evaluate).series.filter(s => s.set === 'library' && s.variant === 'full').forEach(s => {
+L.build(+(process.argv[2] || L.SEEDS.evaluate)).series.filter(s => s.set === 'library' && s.variant === 'full').forEach(s => {
   const q = by[s.pattern] || (by[s.pattern] = { a: 0, sh: 0, act: 0, n: 0, alt: 0 });
   for (let b = 23; b <= 32; b++) {
     const hc = s.values.slice(0, b + 1), x = { id: s.id, hc, h: hc.filter(v => v !== null), lt: 3 * DPM, ltS: 0, cost: 1, av: 0, pos: 0 }, F = ctx.__f(x, ms[b]), P = ctx.__P.profile(hc);
# Working-tree change after d7ed18a (Occasional shadow revert, uncommitted): git diff d7ed18a -- js/forecasting.js
```

### `js/forecasting.js`

```diff
diff --git a/applications/inventory-intelligence-engine/js/forecasting.js b/applications/inventory-intelligence-engine/js/forecasting.js
index 0032a4e..3f7b46f 100644
--- a/applications/inventory-intelligence-engine/js/forecasting.js
+++ b/applications/inventory-intelligence-engine/js/forecasting.js
@@ -221,7 +221,7 @@ const CGProfile=(()=>{
  * Suggested order (for a person to approve): when stock position <= reorder point, enough to reach reorder point + one month of
  * forecast demand. Shortage risk: available stock below forecast lead-time demand. */
 const CGShadow=(()=>{
- const VER='stage3c-p2-v3',SBA_A=0.1,MAXO=8;
+ const VER='stage3c-p2-v4',SBA_A=0.1,MAXO=8;
  /* inverse standard normal (Acklam), for what-if service levels; 95% uses CFG.z so the comparison with approved figures is like for like */
  const invN=p=>{const a=[-39.69683028665376,220.9460984245205,-275.9285104469687,138.357751867269,-30.66479806614716,2.506628277459239],b=[-54.47609879822406,161.5858368580409,-155.6989798598866,66.80131188771972,-13.28068155288572],c=[-0.007784894002430293,-0.3223964580411365,-2.400758277161838,-2.549732539343734,4.374664141464968,2.938163982698783],d=[0.007784695709041462,0.3224671290700398,2.445134137142996,3.754408661907416];
   if(p<=0||p>=1)return NaN;const pl=0.02425;let q,r;if(p<pl){q=Math.sqrt(-2*Math.log(p));return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1)}
@@ -295,8 +295,11 @@ const CGShadow=(()=>{
    const flat=!P.flags.some(f=>f==='seasonal'||/^level-shift/.test(f)),rec=k=>mae(c[k].slice(0,3)),rv=hc.filter(q=>q!==null),l3=rv.slice(-3),p9=rv.slice(-12,-3),av=a=>a.length?a.reduce((q,v)=>q+v,0)/a.length:0,
     moved=P.pattern!=='intermittent'&&p9.length>=6&&av(p9)>0&&Math.abs(av(l3)/av(p9)-1)>0.3,margin=0.9,lumpy=P.pattern==='lumpy';
    /* (4) lumpy demand keeps the approved method: on three seeds every alternative rule tried made lumpy products worse (+2.7% to +5.0%) */
-   if(flat&&!moved&&!lumpy&&c.approved.length>=4)Object.keys(CAND).forEach(k=>{if(m[k]!==null&&m[k]<=margin*m.approved&&rec(k)<rec('approved')&&m[k]<m[pick])pick=k});return {pick,mae:m,n:c.approved.length,err:c[pick]}})();
-  if(sel)out.selection={method:sel.pick==='approved'?F.best:sel.pick,mae:sel.mae,origins:sel.n,rule:'v3: 10% lower over 4+ origins and lower over the last 3'};
+   /* (5) Occasional products keep the approved method (owner decision 29 Nov 2026, after the per-product review: no deployable guard
+      kept the gain and caught the regressions). o.selection===false turns selection off everywhere (analysis tools only). */
+   const noSel=seg==='Occasional'||(o&&o.selection===false);
+   if(flat&&!moved&&!lumpy&&!noSel&&c.approved.length>=4)Object.keys(CAND).forEach(k=>{if(m[k]!==null&&m[k]<=margin*m.approved&&rec(k)<rec('approved')&&m[k]<m[pick])pick=k});return {pick,mae:m,n:c.approved.length,err:c[pick]}})();
+  if(sel)out.selection={method:sel.pick==='approved'?F.best:sel.pick,mae:sel.mae,origins:sel.n,rule:seg==='Occasional'?'v4: Occasional keeps the approved method':'v3: 10% lower over 4+ origins and lower over the last 3'};
   if(seg==='Occasional'){const v=(x.hc||[]).slice(P.first>=0?P.first:0).filter(q=>q!==null),rate=sel&&sel.pick!=='approved'?CAND[sel.pick](v,1)[0]:sel&&F&&F.ok?F.f[0]:sba(v),win=[];
    if(sel)why.push(`demand rate by ${sel.pick==='approved'?'the approved method ('+F.best+')':CNAME[sel.pick]}, chosen on lead-time error over ${sel.n} earlier forecasts`);
    for(let i=0;i+K<=v.length;i++){let s=0;for(let j=0;j<K;j++)s+=v[i+j];win.push(s*L/K)}
```
