# Stage 3C: status after "Continue Stage 3C" (28 Nov 2026, late evening)

All figures are synthetic. **Physical Android testing and real-data validation remain outstanding.** Worker timings are
**unverified** until they are measured on a phone. Everything new is shadow-only, hidden behind `scie.preview3c = '1'`. No
approved customer-facing output has changed.

## 1. Tag-8 and commits

| Ref | Hash | What |
|---|---|---|
| `edf4ed7` | edf4ed7cb6acbdeca1cf44693d43418bbfbedcb6 | Phase 1 (pushed earlier) |
| `e1d78aa` | e1d78aac25fae54385f2849435a67960ff8deef4 | Tag-8 switching commit (the three baseline names → `-8`, README row, Part A) |
| **`v0.7-tests-approved-8`** | → `e1d78aa` | created by the owner; verified from the remote; guard on `e1d78aa`: 12 passed, 0 failed, 0 PENDING |
| Phase 2 commit | see the final message | this work, on top of `e1d78aa` |
| `main` | `8117c72` | unchanged |

**Why Tag-8 is on `e1d78aa`, not `edf4ed7`.** My earlier report wrongly said to tag `edf4ed7`. That commit still named
Tag-7 in the three places the guard reads, so a tag on it would never have been used. You chose the switching commit
(`tests/README.md`, MUST steps 1–5).

## 2. Occasional at 90%: no A2

- **No roadmap statement supports 90%.** My earlier "segment defaults" claim was wrong and is withdrawn. `ROADMAP.md` §8 decision
  4 holds 95% through Phase 2.
- **At 90% demand served:**
  - 30 days: the approved method never reaches 90%, so the comparison is **not measurable (not met)**.
  - 60 days: stock ratio 1.043, so the shadow needs 4.3% more stock: **not met**.
- **In pounds, at 95% (76 products):**
  - 30 days: **+£123,457 (+£1,624 per product)** for 65% fewer stock-outs (1.12 → 0.40 per product-year).
  - 60 days: **+£154,822 (+£2,037 per product)** for 48% fewer (1.20 → 0.62).
- A1 is unchanged. Variable and Occasional stay **not met** at 95%. Fast & steady's "no more stock-outs" stays **not met** at 30
  days.
- **Detail:** `OCCASIONAL-90-RETEST.md`.

## 3. Optional Products columns in the canonical route: done

- **What changed:**
  - CDv1 gains `Launch_Month`, `Launch_Expected_Monthly_Demand` and `Launch_Ramp_Profile`;
  - the existing `Min_Order_Qty` and `Order_Multiple` now also feed Products;
  - the engine map goes from EM2 to EM3, with the columns marked `read: 'shadow'`.
- **When a column is written:** only when the field is mapped and a product row has a value.
- **Validation:**
  - canonical route: invalid values are blanked and flagged; no item is ever rejected;
  - direct upload: invalid values are ignored and listed in `CGEngine.shadow().inputIssues`.
- **Evidence:** the Tag-7 engine against this tree, on the 23 fixtures, the 5,000 × 36 workbook and a library workbook with all
  five columns filled: **25/25 identical**.
- **Detail:** `OPTIONAL-PRODUCTS-COLUMNS.md`.

## 4. Forecast history: classified, no change

- The spec's 40 MB is an **estimate of the uncompressed text**, not a limit. Its limits are times (15 s) and no crash.
- Compressed: 12.7 MB measured, against 12 MB estimated.
- Uncompressed: 169 MB, because the evaluation records make up 86% of it. Most of each record is repeated identifiers.
- **Detail and options:** `FORECAST-HISTORY-SIZE-CLASSIFICATION.md`.

## 5. Alternative analysis on demand: done (reported separately)

`R.alt` (read only by Policy comparison) is now calculated when first read, with its own run's settings and workbook. `R.altS`
stays eager, because the approved risk notes need it.

**Results:**
- **Equivalence:** results identical. RUN mode compares Tag-7's `run()` with this tree's run steps, with `R.alt` read only after
  the settings and workbook were changed: **25/25 identical**.
- **Mutation check:** a naive lazy version that ignores the captured settings is detected.

**Timing.** Desktop Chrome with the CPU slowed 4×, 5,000 × 36, 3 runs each, all in the same session:

| Version | Read on the page | Read in the worker\* | Longest frozen screen (worker) | Policy comparison, first opening |
|---|---|---|---|---|
| `edf4ed7` | 45.9–46.2 s | — | 45.7–46.0 s (page) | 0.16–0.18 s |
| Phase 2 before this change | 24.6–25.4 s | 19.5–20.9 s | 5.6–6.3 s | 0.16–0.20 s |
| **Now** | **21.3–22.5 s** | **17.0–18.6 s\*** | **6.1–7.4 s** | **3.2–3.6 s** |

\* Unverified for phones: Chrome's slowdown may not apply to the worker thread.

**Reading the table:**
- The change saves about 3 s per upload. The cost moves to the first opening of Policy comparison.
- **The longest frozen screen measured tonight is about 6 s, not the 4 s reported earlier.** Tonight's measurement uses a 50 ms
  heartbeat, which also counts the hand-over of the workbook from the worker. The reliable finding is the reduction from about
  46 s to about 6 s.
- Step times (worker path): analysis 4.2 s; alternative 0 s (deferred); alternative supply 3.0 s; integrity 3.1 s.
- **The 2-second target is not met:** one analysis takes 4.2 s under 4× slowdown.

## 6. Additional checks

- **5,000-product workbook, Asia/Kolkata and America/Los_Angeles:** identical in both modes (`equivalence-5000-timezones.txt`).
- **Per-product forecasting:** 6–15 products per seed are materially worse, mostly intermittent; 34–50 are materially better.
  The averages hid this. Detail: `PER-PRODUCT-FORECAST-REGRESSIONS.md`.
- **Forecast-history import** is on the Android list as **likely to fail** (checklist P-3).
- **Willemain bootstrap** assumptions, limitations and disproof tests: `WILLEMAIN-BOOTSTRAP-NOTE.md`. The US patent
  (US 6,205,431) appears expired since 2018; a patent professional should confirm.

## 7. Tests on the committed tree

| Check | Result |
|---|---|
| Full tier, all time zones (guard against Tag-8: simulated locally, then confirmed against the real tag) | **68 passed (+ pre-flight) of 75.** One FAIL: check-control, 8 changed approved protected lines (below). BLOCKED 4 and REDUCED 2 are the historical limitations. 0 ERROR. |
| Guard against the real Tag-8 | 22 PENDING (new or raised counts, new protected lines) and the same 1 FAIL |
| Equivalence | 25/25 (emulation), 25/25 (run steps), 5,000 × 36 in two more time zones: identical |

**The 8 changed approved lines** (CI stays red at the guard until you accept them at the Phase 2 exit):
- `test-import-stage1.js`, `test-import-mapping.js`, `test-import-engine-map.js`: the optional columns;
- `test-stage3c-shadow.js` and `browser-stage3c-chrome.js`: Phase 2 checks;
- `stage3c/inventory-eval.js`, `method-eval.js`, `make-library-workbook.js`: evaluation-tool options.

Each change adds checks or options. Please review the diffs before accepting them.

## 8. Decisions for you

1. **Accept the Phase 2 registry block** (22 PENDING and 8 changed lines) at the Phase 2 exit, in a later Tag-9.
2. **Forecast-history size:** option 1 (phone test first) recommended; option 3 (compact evaluations, spec v2) in reserve.
3. **Occasional:** keep 95% and **not met**. Optionally, a later criterion for "stock-outs avoided per £ of extra stock".
4. **Per-product guard for selection rule v3** (recommended before any switch-over).
5. **Patent check** on the Willemain method before commercial use.
