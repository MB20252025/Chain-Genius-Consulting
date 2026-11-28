# Stage 3C roadmap

**Status:** frozen 28 Nov 2026 by owner approval ("Stage 3C — Final Design Approval, Document Freeze and Phase 1
Implementation"). This document is the implementation contract for Stage 3C. It is checksummed but not protected; any
change needs the owner's approval and a new checksum entry. Companion: `FORECAST_HISTORY_SPEC.md` (same folder).

**Starting point:** `development/v0.7` at `4bcca38`; approved baseline `v0.7-tests-approved-7` = `edc0988`.

## 1. Principles

- **Shadow first.** No new forecasting or inventory calculation influences customer decisions before the separately
  approved Phase 4 switch-over. New results appear beside approved ones and never replace them.
- **The customer remains in control.** SCIE recommends; it never places orders.
- **Explainability.** Every recommendation carries an evidence card, and reliability is labelled throughout.
- **Missing data never silently becomes zero.** A blank month is unknown unless the customer says blanks mean zero (rule in
  section 2, Phase 1 D); even then, approved calculations keep treating it as unknown until Phase 4.
- **Simulation results are relative.** Synthetic results, including the lead-time simulation, show how robust one approach
  is compared with another. They do not predict real-world improvement.
- **Real data before switch-over.** A permissioned, anonymised SME dataset, processed locally on the owner's machine, is
  required before Phase 4. Only approved aggregate statistics may enter the repository: reported per segment where a
  segment has at least 10 products, combined otherwise. Segment proportions describe that customer's own data, never market
  benchmarks.
- **Methods earn their place.** No method is retained for sophistication alone (Phase 3 rules).

## 2. Phases, scope, exit criteria and contingencies

**Contingency rule (all phases).**
- A phase that meets a fallback tolerance defined in this section may exit, with the limitation recorded in the Exceptions
  register (section 6). The original target is not treated as achieved.
- A phase below its fallback, or missing any mandatory criterion, is extended; the next phase does not begin.
- No tolerance is relaxed or invented at a review. Fallbacks exist only where this section defines them.

### Phase 1 — Evidence and demand profiles (2–3 weeks of work)

**Scope**
- A. Synthetic demand library: 480 products × 36 months (12 patterns × 40), 12-, 18- and 24-month cuts, missing-month
  variants (scattered and recent blocks), detection sets (120 with a level shift, 200 without; 80 seasonal, 200 not),
  a borderline set (report only). Thresholds are tuned on one seed and accuracy is measured on a held-out seed.
- B. Replay simulator (test and evaluation tool): forecasts only ever see data up to their calendar boundary; reproducible
  (seeded); calendar-correct.
- C. Demand profiler: ADI and CV² (formulas below), pattern, segment, New and Fading lifecycle, level shifts, calendar-aware
  outliers, trend and seasonality flags, reliability (coverage, longest gap, recent missing months). Computed lazily in
  shadow; no approved output changes.
- D. Blank months: detect, ask the customer whether blanks mean zero sales, apply the answer per customer with per-product
  overrides, record it. In Phase 1–3 the answer affects demand profiles (shadow) only.
- E. P-009: investigate and prepare the fix and evidence. **The protected-test supersession needs separate explicit
  approval; Phase 1 exit does not depend on it.**
- F. Real-data request and a local validation script that outputs only approved aggregate statistics.
- G. Measure import time at 5,000 items × 36 months (note A).

**Profile formulas.** Window: from the product's first month with positive demand to the global last month, at most the
last 24 months for the pattern. U = window months with a usable recorded value (a recorded 0 counts; a missing month and an
excluded duplicate month do not; under a "blanks mean zero" answer a blank in the window counts as 0 for profiles only).
D = months in U with demand > 0.
ADI = |U| / |D|. CV² = (s / x̄)², s the sample standard deviation (n − 1) of the non-zero quantities, x̄ their mean.
Pattern: smooth (ADI ≤ 1.32, CV² ≤ 0.49), erratic (ADI ≤ 1.32, CV² > 0.49), intermittent (ADI > 1.32, CV² ≤ 0.49),
lumpy (both above). Segments: Fast & steady (smooth), Variable (erratic), Occasional (intermittent, lumpy), New (first
sale in the last 6 months), Fading (sustained recorded zeros or collapse at the end), Too little history (|U| < 12 or
|D| < 4). Trend and seasonality are flags, not segments. Reliability: reliable if coverage ≥ 80 %, no gap longer than 2
months and at most 1 missing month in the last 6; caution otherwise; insufficient when no pattern can be assigned.

| Exit criterion | Target | Status |
|---|---|---|
| Profiler arithmetic against an independent calculation | 100 % | Mandatory |
| Segment correct, 36 months, held-out seed (n = 480) | ≥ 95 % overall, ≥ 90 % per pattern | Fallback: ≥ 90 % overall, ≥ 85 % per pattern |
| Segment correct, 24-month cut | ≥ 90 % overall | Mandatory |
| Segment correct, 12-month cut | reported | Report only |
| Level shifts ≥ 40 %: found within ±2 months (n = 120) / false alarms (n = 200) | ≥ 90 % / ≤ 5 % | Mandatory |
| Seasonality ≥ 30 % amplitude, 36 months: found (n = 80) / false alarms (n = 200) | ≥ 90 % / ≤ 10 % | Mandatory |
| Existing outputs unchanged on every workbook, except P-009 cases | exact | Mandatory |
| Profiling time at 5,000 items × 36 months | ≤ 200 ms | Mandatory |
| Import time at 5,000 × 36 | measured, device recorded | Report only (note A) |
| Real-data status recorded | yes | Mandatory |

### Phase 2 — Shadow inventory recommendations (3–4 weeks of work)

**Scope:** reorder points and safety stock from the existing forecasts, with errors measured over the whole lead time;
replay-based estimates for occasional sellers; the blended lead-time spread estimate (own estimate weighted
(n − 1)/(n − 1 + 4) towards a blend of the supplier's absolute and relative pooled spreads), preceded by a test recording
today's behaviour; forecast-based excess; evidence cards; cash view; service-level what-if with 95 % held throughout;
forecast-history capture (`FORECAST_HISTORY_SPEC.md`). Approved outputs unchanged.

**Stock-cost criterion (statistical definition).** Replay of library months 25–36 after setting policies on months 1–24,
both methods at the same target, ordering rule and lead times; each method run at targets 90 %, 95 % and 98 %.
For each product, stock £ at 95 % achieved availability is read from its availability–stock curve by linear interpolation
between the two bracketing targets (no extrapolation: a product whose method cannot bracket 95 % is reported separately
and counts as a failure of the availability criterion for that method). The statistic is the ratio
R = Σ shadow stock £ / Σ current stock £ over products in the segment set, with a 95 % confidence interval from a
stratified bootstrap (products resampled within segment, 2,000 resamples, fixed seed).
- **Non-inferiority (mandatory exit criterion):** upper 95 % bound of R ≤ 1.02.
- **Superiority (claim only, never required):** upper 95 % bound of R < 1.00. Only then may SCIE describe the shadow method
  as needing less stock.
- **Inconclusive:** point estimate ≤ 1.00 but upper bound > 1.02. The replay may be repeated once with more replications
  (new seeds, recorded in advance); if still inconclusive, the criterion is not met.
- **Worse:** point estimate > 1.00 and upper bound > 1.02: not met.

| Exit criterion (replay at 95 %, segments with ≥ 20 products) | Target | Status |
|---|---|---|
| Availability achieved | within ±2 points | Fallback: within ±3 points |
| Stock £ at equal availability | non-inferior (definition above) | Mandatory |
| Stockouts per product-year | not higher (upper 95 % bound of the paired difference ≤ 0) | Mandatory |
| Excess £ | not higher (same bootstrap ratio, upper bound ≤ 1.02) | Mandatory |
| Stock £ in any one segment | point ratio ≤ 1.05 | Mandatory |
| Shadow figures reproducible by hand (20 sampled items) | 100 % | Mandatory |
| Whole analysis at 5,000 × 36, desktop Chrome | ≤ 2 s | Mandatory |
| Forecast history written, re-read, validated | exact round trip | Mandatory |
| History size and performance tests (spec rule 13) | limits met | Mandatory |
| Physical Android Chrome checks of changed screens (owner) | done | Mandatory |

### Phase 3 — Forecasting methods (3–4 weeks of work, shadow only)

**Scope:** simple and damped-trend exponential smoothing, SBA, TSB, blending of the top methods; post-shift candidate
history when ≥ 6 months follow a level shift; "earn its place" removal.

| Exit criterion | Target | Status |
|---|---|---|
| Per category: median lead-time error | ≥ 5 % lower, improved for ≥ 55 % of products, 95 % interval excludes zero | Fallback: exit with no new method retained, experiments and reasons documented |
| Gain reaches the replay | stock £ at equal availability non-inferior and point estimate lower | Required for any retained method |
| Regression guard | no category median > 2 % worse; ≤ 10 % of products > 20 % worse | Mandatory for any retained method |
| Earn its place | dropped if removing it changes total error < 1 % and it is chosen for < 5 % of products | Mandatory |
| Forecasting time at 5,000 × 36 | ≤ 600 ms | Mandatory |

Measures: primary, error in total demand over the lead time; secondary, MASE; also bias; WAPE kept for continuity.

### Phase 4 — Real-data validation and switch-over (4–6 weeks of work; queued until real data is available)

**Scope:** local real-data validation; the switch-over (**baseline change: explicit owner approval**); adjustable service
levels; applying the blank-month answer to approved calculations (part of the switch-over); P-004 average lead-time
fallback; proposed order quantities (minimum order, pack size) exported for human approval.

| Exit criterion | Status |
|---|---|
| ≥ 1 dataset (ideally 2) with 50+ products, 24+ months, 200+ received orders, permission recorded | Mandatory |
| Replay criteria met on real data for segments with ≥ 10 products (availability ±3 points) | Mandatory |
| ≥ 80 % of 30 sampled recommendations judged reasonable by the owner or the SME | Mandatory |
| "Not Assessed" rate not higher | Mandatory |
| Generator recalibrated to the real distributions | Mandatory |
| Final physical Android check before the baseline event | Mandatory |
| Every protected-test supersession explicitly approved | Mandatory |

### Phase 5 — Learning (3–4 weeks of work)

**Scope:** real accuracy from the forecast history; value added over the customer's own forecasts; stable method choice;
drift alerts; customer-facing replay.

| Exit criterion | Status |
|---|---|
| Real accuracy reported from real customer uploads; every comparison meets spec rule 9 or reports "insufficient data" | Mandatory |
| A method changes only when better by the agreed margin over 3 periods | Mandatory |
| No cross-version profile comparison without the like-for-like method (spec rule 11) | Mandatory |

## 3. Notes

**A. Import performance.** Measured in Phase 1. If import at 5,000 × 36 exceeds 30 seconds, incremental import is
assessed within Phase 2's scope. Phase 1 does not optimise in advance.

**B. Real-data dependency.** If real data has not arrived by the end of Phase 3: Phase 3 exits normally if its own criteria
are met; Phase 4 is queued ("waiting for real data", not open); Phase 5 does not start. Roadmap status is then "Phases 1–3
complete; Phase 4 queued; Phase 5 not started".

## 4. Delivery estimate

| Milestone | Engineering time | Elapsed time |
|---|---|---|
| Phase 1 then Phase 2 (sequential): shadow recommendations ready | 5–7 weeks | about 6–9 weeks, including exit reviews and Android checks |
| Phases 3 and 5 | 6–8 weeks | — |
| Phase 4 | 4–6 weeks | start depends on real data |
| Whole Stage 3C | 18–27 weeks | about 5–7 months if real data arrives by Phase 3 |

## 5. Governance

| Phase | Protected tests likely touched | Est. review cycles | Baseline-change risk |
|---|---|---|---|
| 1 | check-globals, test-a1-static, test-a1-sync-path (count growth); test-view-contract (count growth); test-h2-level-shift-spec (P-009: supersession, explicit approval) | 2–3 | Low |
| 2 | counts as above; test-view-contract; Phase 3 suite (growth); characterisation-lead-time (added test of today's behaviour) | 3–4 | Low (shadow) |
| 3 | counts; test-view-contract; Phase 3 suite (growth); test7, test8, x1-wp5 untouched | 3–5 | Low (shadow) |
| 4 | golden v0.5 and v0.6.0, confidence snapshots, same-results, test7, test9, x1-wp5, x1-material-integrity, test-missing-values, test-po-edge, test-fillcap, test-na-constraints, characterisation-lead-time, regress | 4–6 | High: the baseline event |
| 5 | counts, view-contract; export tests if history is ever written into the output workbook | 3–5 | Medium |

**Ordinary phase-exit reviews:** one consolidated report per phase; new tests and higher counts accepted at that phase
exit (per-phase acceptance, Tag-8 onwards); no review gates for individual implementation steps.

**Explicit owner approval, never folded into a phase review:** protected-test supersession (including P-009); the Phase 4
baseline change; new tags; changes to `main`; deployments. Approval of this roadmap authorises none of these.

## 6. Exceptions register

Empty at the freeze. Each entry: phase; criterion; target; achieved result; fallback relied on (must be one defined in
section 2); documented limitation; date of the owner's exit review.

| # | Phase | Criterion | Target | Achieved | Fallback used | Limitation | Owner review |
|---|---|---|---|---|---|---|---|

## 7. Risks and limitations

- Synthetic data may not represent real SMEs until calibrated against real data.
- The lead-time simulation uses normal noise only and shows relative robustness only.
- Pattern labels from 12 months of history are weak.
- The 2-second analysis target may come under pressure from back-testing.
- Import time at 5,000 × 36 is a known risk (note A).
- Real-data availability depends on outside parties.
- Phase 4 is review-heavy.
- Forecast-history files hold customer product identifiers and quantities: they stay with the customer and never enter
  the repository.
- History files are large at 5,000 products (spec rule 13).

## 8. Decisions recorded at the freeze

1. Roadmap approved with the final technical corrections.
2. Aggregate statistics approved as proposed, per segment where n ≥ 10, combined otherwise; proportions are the customer's own.
3. Forecast-history capture starts in Phase 2 under `FORECAST_HISTORY_SPEC.md`.
4. Service level held at 95 % throughout the Phase 2 evaluation; other settings what-if only.
5. Blank months: ask the customer; apply per customer with per-product overrides; never converted automatically.
