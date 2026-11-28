# Stage 3C delivery checklist

**Updated:** 28 Nov 2026. This is the single tracking list for every Stage 3C requirement: the frozen `ROADMAP.md` and
`FORECAST_HISTORY_SPEC.md`, plus the owner's instruction "Phase 1 Verification and Completion".

**Status meanings**

| Status | Meaning |
|---|---|
| **Verified** | Implemented, tested, and the evidence has been re-checked. |
| **Implemented** | Code and tests exist, but evidence or acceptance is still to come. |
| **In progress** | Work has started. |
| **Outstanding** | Not started. |
| **Waiting** | Blocked on real data or an owner decision. |

**Evidence meanings**

| Evidence | Meaning |
|---|---|
| doc | A document only. |
| code | Implemented functionality. |
| synth | Tested on synthetic data. |
| real | Validated on real customer data. |

**No item has real-data evidence yet.**

All approvals are the owner's. Nothing is committed: everything is in the working tree of `development/v0.7` at `4bcca38`.

## Documents and governance

| # | Requirement | Status | Evidence | Notes |
|---|---|---|---|---|
| G1 | Roadmap and specification frozen, with checksums | Verified | doc | SHA-256 re-checked 28 Nov. |
| G2 | Phase 1 exit accepted, with the new and raised test counts (Tag-8) | Waiting (owner) | — | Owner approved the plan on 28 Nov; the Tag-8 request follows full verification. |
| G3 | Measurement definition for the Phase 2 criteria | Verified (doc) | doc | Versioned as `ROADMAP-AMENDMENT-A1.md`. The frozen definition is kept as the baseline. |
| G4 | Exceptions register | Verified (empty) | doc | |

## Phase 1: evidence and profiles

| # | Requirement | Status | Evidence | Notes |
|---|---|---|---|---|
| 1A | Synthetic demand library: 480 products × 36 months, cuts, missing-month variants, detection sets | Verified | code, synth | Reproducible; the digest is pinned. |
| 1B | Replay simulator, leak-proof | Verified | code, synth | Includes mutation tests. |
| 1C | Profiler: ADI/CV², segments, lifecycle, level shifts, seasonality, outliers, reliability | Verified | code, synth | Profiling time at 5,000 × 36 is marginal: see 1G. |
| 1D | Blank months: question, per-customer answer, per-product overrides, applied to profiles | Verified | code, synth | Storage format v1 approved on 28 Nov. |
| 1D+ | Blank-month answers carried to a related dataset after the product list changes | Implemented, tested | code, synth | Earlier answers are offered, never applied or deleted silently. 4 engine checks and 10 browser checks. |
| 1E | P-009 fix and evidence | Implemented, applied, tested | code, synth | Approved on 28 Nov. The spec test has 3 gap checks (9 → 12). Its protected line was changed, so the guard reports it until Tag-8. |
| 1F | Real-data request and local validation script | Verified | doc, code | **No real data has been obtained.** |
| 1G | Import time at 5,000 × 36 | Verified | synth | Chrome 12–15 s. Profiling: Chrome 79–207 ms; Node 164–214 ms; cold first call 390–490 ms. |

## Phase 2: shadow inventory (in progress)

| # | Requirement | Status | Evidence | Notes |
|---|---|---|---|---|
| 2.0 | Performance: whole analysis at most 2 s at 5,000 × 36 in desktop Chrome | In progress | code, synth | Results-identical speed-ups approved. Desktop Chrome: analysis 1.5–3.2 s plus 0.6–0.8 s for shadow figures. Phone proxy (4× CPU): 500 products analyse in 0.7 s and import in 5–6 s; 5,000 products analyse in 7–8 s and import in 43–49 s. **Not met.** |
| 2.1 | Shadow reorder points and safety stock from the approved forecasts, with measured lead-time errors | Implemented | code, synth | `CGShadow`. 20 checks worked out by hand. |
| 2.2 | Occasional sellers: replay-based (empirical) lead-time demand | Implemented | code, synth | 95th percentile of the product's own lead-time totals. SBA (a standard method for sparse demand) gives the demand rate. |
| 2.2+ | Variable products: buffer at least the empirical quantile | Implemented | code, synth | Added after the replay showed the normal-distribution buffer under-protects skewed demand. |
| 2.3 | Blended lead-time spread estimator, preceded by a characterisation test | Outstanding | — | Approved design: own spread weighted (n−1)/(n−1+4) towards the supplier's pooled spread. |
| 2.4 | Forecast-based excess | Implemented | code, synth | In the shadow results; no screen yet. |
| 2.5 | Evidence cards (why each figure) | In progress | code | An explanation is attached to each shadow item; no screen yet. |
| 2.6 | Cash view | In progress | code | Totals are computed; no screen yet. |
| 2.7 | Service-level what-if, with 95% held fixed | Implemented (engine) | code, synth | `CGEngine.shadow(level)`; no screen yet. |
| 2.8 | Forecast history v1: snapshot identity, append-only audit trail, archive integrity, retention, import validation | Implemented (engine) | code, synth | `CGEngine.history`. 35 checks. |
| 2.9 | Forecast history: download and upload with gzip, screen | Outstanding | — | |
| 2.10 | History file size and performance tests (spec rule 13) | Outstanding | — | |
| 2.11 | Replay evaluation against the Phase 2 criteria | Implemented (tool) | synth | See the report, section 6. Fast & steady is non-inferior; Variable and Occasional are not measurable under the frozen definition. |
| 2.12 | Hand reproduction of 20 items | Outstanding | — | |
| 2.13 | Physical Android checks | Outstanding (owner) | — | |
| 2.14 | Order quantities with minimum order, pack size and review period | Implemented (engine) | code, synth | Brought forward on 28 Nov. Finished goods have no minimum-order or pack-size data (needs a decision). |
| 2.15 | Monitoring: tracking signal, deterioration, alternative better | Implemented (engine) | code, synth | `CGEngine.history.monitor`. Advisory only. |
| 2.16 | Reorder point set for share of demand served | Outstanding | — | The next M2.1 step; closes the shortfall for occasional and variable products. |

## Phase 3: methods (shadow)

| # | Requirement | Status | Evidence | Notes |
|---|---|---|---|---|
| 3.1 | SBA and TSB, with product-level selection by demonstrated lead-time error | Implemented, tested | code, synth | Brought into Phase 2 on 28 Nov. Overall lead-time error −2.5%; worse for shifts and lumpy products (see the investigations note). |
| 3.2 | Simple and damped exponential smoothing, blending | Outstanding | — | |
| 3.3 | Post-shift history; "earn its place" removal | Outstanding | — | |
| 3.4 | Better forecasts for New products, before and after first sale | In progress | synth | After launch, the shadow 'New' rule cuts error from 79% to 57%. Before the first sale, it needs launch-plan input (a decision). |
| 3.5 | Better forecasts for Fading products | In progress | code | Shadow runs stock down; TSB (which lets the forecast decay when demand stops) is available. |

## Phases 4 and 5

| # | Requirement | Status | Notes |
|---|---|---|---|
| 4.x | Real-data validation and switch-over | Waiting (real data) | Queued under note B. |
| 5.x | Learning from real accuracy | Outstanding | Needs 2.8–2.9 and real uploads over time. |
