# Stage 3C delivery checklist

Updated 28 Nov 2026 (late evening, after the owner's instruction "Continue Stage 3C"). This is the single tracking list for the
frozen `ROADMAP.md` and `FORECAST_HISTORY_SPEC.md`, amendment A1, and the owner's instructions.

**Status meanings**

| Status | Meaning |
|---|---|
| Implemented | Code exists. |
| Tested | Automated tests pass. |
| Verified | Independently re-checked by a separate means: a different calculation, an equivalence tool, or a check by hand. Passing tests alone never count. |
| Physical | Awaiting physical Android testing by the owner. Nothing has been tested on a phone. |
| Real data | Awaiting real customer data. No item has real-data evidence. |

**Evidence meanings:** doc, code, synth (synthetic-data tests), real (real-data validation).

**Repository state:**

- `edf4ed7`: Phase 1.
- `e1d78aa`: the Tag-8 switching commit, pushed. **Tag-8 is to be created by the owner on `e1d78aa`**; Claude's attempts were
  refused (HTTP 403).
- **Phase 2:** committed after the tag exists (see the status report). Until then it is uncommitted on `development/v0.7`.

## Governance

| # | Item | Status | Notes |
|---|---|---|---|
| G1 | Frozen documents and checksums | Verified | No frozen document changed. |
| G2 | Tag-8 | Switching commit `e1d78aa` pushed and tested; **tag pending (owner)** | 66 passed (+ pre-flight) of 73; only the expected check-control ERROR. CI 46197816890: guard "couldn't find remote ref", as expected. |
| G3 | Amendment A1 (measure demand served) | Verified (doc) | Frozen baseline and 95% target retained. |
| G4 | Amendment A2 (90% Occasional target) | **Not created** | No roadmap support, and 90% is not met (`phase2/OCCASIONAL-90-RETEST.md`). |

## Phase 1

All Phase 1 items are **Verified** (Phase 1 exit report and verification report), except real data (owner) and the Android checks
(owner).

## Phase 2

| # | Requirement | Status | Evidence | Key result or limitation |
|---|---|---|---|---|
| 2.1 | Demand-served reorder points and safety stock | Implemented, tested, verified | code, synth | Replay at 95%: Fast & steady is non-inferior on stock, but "no more stock-outs" is **not met** at 30 days (shadow 1.80 vs approved 1.65 per product-year; at 60 days 1.78 vs 1.92). Variable and Occasional are **not met**. |
| 2.2 | Intermittent, lumpy and sparse demand | Implemented, tested, verified | code, synth | Occasional, 30 days: stock-outs 1.12 → 0.40 per product-year, at **+£1,624 stock per product (+£123,457 for the group of 76)**. 95% of demand served is not reached. Assumptions and disproof tests: `phase2/WILLEMAIN-BOOTSTRAP-NOTE.md`. |
| 2.3 | Porras–Dekker empirical windows, or better | Implemented, tested | code, synth | Variable uses windows; Occasional uses the bootstrap. |
| 2.4 | Blended lead-time spread; characterisation test first | Implemented, tested, verified | code, synth | |
| 2.5 | Minimum order, pack size, review period | Implemented, tested | code, synth | |
| 2.5a | **The five optional Products columns in the canonical import route and model** | Implemented, tested, verified | code, synth | EM3; additive; existing files unchanged (24 workbooks plus a workbook with the columns: identical); values validated (`phase2/OPTIONAL-PRODUCTS-COLUMNS.md`). |
| 2.6 | Evidence cards | Implemented, tested | code, synth | Hidden preview (`scie.preview3c = '1'`). |
| 2.7 | Cash and working-capital view | Implemented, tested | code, synth | Preview only. |
| 2.8 | Service-level what-if | Implemented, tested | code, synth | 90/95/98/99%. |
| 2.9 | Ranking by money | Implemented, tested | code, synth | |
| 2.10 | Forecast history: identity, audit trail, archive, integrity | Implemented, tested | code, synth | |
| 2.11 | History download and upload, gzip, size and performance | Implemented, tested; **phone import likely to fail (P-3)** | code, synth | 12.7 MB compressed; 169 MB uncompressed. "40 MB" is an estimate of uncompressed text, not a limit (`phase2/FORECAST-HISTORY-SIZE-CLASSIFICATION.md`). |
| 2.12 | Hand reproduction of 20 items | Verified | synth | 20 of 20. |
| 2.13 | Incremental import and Web Worker | Implemented, tested, verified (results identical) | code, synth | Desktop Chrome, 4× slowdown, same session: 46 s → 21–22 s (page read); longest frozen screen 46 s → about 6 s (worker read). **Worker timings unverified on a phone.** |
| 2.13a | **The alternative-policy analysis on demand** | Implemented, tested, verified (results identical) | code, synth | Saves about 3 s per upload (4× slowdown); the Policy comparison screen's first opening takes about 3.2–3.6 s. |
| 2.14 | Whole analysis within 2 s at 5,000 × 36 | **Not met** | synth | One analysis takes about 4.2 s with 4× slowdown (about 3 s in Node). |
| 2.15 | Monitoring | Implemented, tested | code, synth | Advisory only. |
| 2.16 | Inventory consequences | Implemented (tool), tested | synth | |
| 2.17 | Physical Android checks | Physical (owner) | — | See the list below. |
| 2.18 | Real-data validation | Real data (owner) | — | |

## Forecasting (Phase 3 items brought forward, shadow)

| # | Requirement | Status | Key result |
|---|---|---|---|
| 3.1 | SBA, TSB, Croston, SES, damped trend, adaptive selection | Implemented, tested | Pattern averages stay within the bounds on 3 seeds. **Per product, 6–15 products per seed are materially worse**, mostly intermittent (`phase2/PER-PRODUCT-FORECAST-REGRESSIONS.md`). Shadow only. |
| 3.2 | Launch-plan columns | Implemented, tested | Also in the canonical route (2.5a). |
| 3.3 | Family analogies, life-cycle curves | Researched, not built | |
| 3.4 | Post-shift history; dropping methods that do not earn their place | Outstanding | |

## Physical Android test list (owner; none done)

| # | Check | Expectation |
|---|---|---|
| P-1 | Import the 5,000 × 36 workbook; time to "Analysed."; longest frozen screen; any crash | Desktop proxy: 17–22 s, frozen up to about 6 s; **unverified on a phone** |
| P-2 | Cancel during the analysis; the previous analysis is kept | |
| P-3 | **Forecast-history import, 5,000 × 12 (12.7 MB gzip)** | **Likely to fail:** 13.4 s on the desktop proxy leaves only 1.6 s within the 15 s limit, and memory reached 0.5–1 GB |
| P-4 | Forecast-history export and download on the phone (gzip name and folder) | |
| P-5 | Policy comparison: first opening after a 5,000-product import | about 3.5 s on the desktop proxy |
| P-6 | Hidden Stage 3C preview screens at phone width | |

## Research

| # | Item | Status |
|---|---|---|
| R1 | Whole-business intelligence note | Done (doc) |
| R2 | Willemain bootstrap: assumptions, limits, disproof tests, patent status | Done (doc); patent expiry to be confirmed by a patent professional |
