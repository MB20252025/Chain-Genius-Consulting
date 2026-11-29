# Phase 2 review: evidence, analysis and outstanding decisions (response, 29 Nov 2026)

**State.** Tag-8 = `e1d78aa`; Phase 2 = `d7ed18a`; `main` = `8117c72`. Nothing was moved, merged, tagged or deployed. This file and
the new analysis artefacts are **uncommitted** in the working tree. The registry, the frozen documents, the approved outputs and
the production forecasting code are unchanged.

All figures are synthetic.

**Status words used here:**
- **Implemented**: the code exists.
- **Tested**: automated tests pass.
- **Independently verified**: re-checked by a separate means.
- **Physically tested**: on the phone. **Nothing is physically tested.**

---

## 1. The eight changed test files (Tag-8 `e1d78aa` → Phase 2 `d7ed18a`)

All eight are **modified** files. None was added: the four added files are listed separately below.

| File | Change | Authorised shadow-only work? | Existing protected behaviour altered? |
|---|---|---|---|
| `tests/test-import-stage1.js` | 3 field rules added to the independent canonical specification (`Launch_Month:date:O:BF`, `Launch_Expected_Monthly_Demand:num:O:BF:no`, `Launch_Ramp_Profile:text:O:BF`) | Yes: the optional columns (approved 28 Nov) | **No.** The `items` spec is extended; no existing rule changed. |
| `tests/test-import-mapping.js` | The new quantity added to the field inventory, and as a column in the test's base items file | Yes: the optional columns | **Yes, an expectation was extended:** the inventory count goes from 21 to 22 fields. Every original field's own outcome is still asserted. |
| `tests/test-import-engine-map.js` | Engine map EM2 → EM3; the five `shadow` columns get their own checks; standard-column checks exclude them; field counts updated | Yes: the optional columns | **Yes:** version and count expectations changed, and three standard checks now filter out `read: 'shadow'` columns. |
| `tests/browser-stage3c-chrome.js` | +30 lines, 0 removed: worker, fallback, cancel, preview, history download and upload | Yes (Phase 2) | **No:** additions only (42 → 66 checks). |
| `tests/stage3c/make-library-workbook.js` | 1 line: an optional `productExtra` argument | Yes (tool) | **No:** without the argument the output is unchanged. The protected fixture `stage3c-library-480x36.xlsx` keeps its approved hash. |
| `tests/test-stage3c-shadow.js` | +89 / −8 lines: hand checks for the new methods; two existing checks re-targeted (below); sections 4–5 added | Yes: A1 demand served, and the selection brought into Phase 2 shadow | **Yes:** the expected results of two existing checks changed (below). |
| `tests/stage3c/inventory-eval.js` | Lead-time-uncertainty (`--ltcv`) and supplier-minimum (`--moq`) scenarios; stock-out days, excess, orders, purchases | Yes (tool) | **No change to existing figures.** Independently verified: the Tag-8 version of this tool, run on the current engine at 30 days, gives values identical to the new tool for every field it reports. The new tool only adds `at95Target`. |
| `tests/stage3c/method-eval.js` | An optional seed argument | Yes (tool) | **No:** the default seed is unchanged. |

**Added files (new protected lines, not changed ones):**
- `tests/test-stage3c-performance.js` (15 checks);
- `tests/characterisation/characterisation-lead-time-spread.js` (14);
- `tests/stage3c/history-perf.js`;
- `tests/stage3c/manual-20.js`.

### Diffs of the changed protected behaviour

**`test-import-mapping.js`**
```diff
-  ok(QTY17.length === 17 && DAYS4.length === 4 && eq(nonMoney.slice().sort(), ALL21.slice().sort()) && BLANK.length === 8 &&
+  ok(QTY17.length === 18 && DAYS4.length === 4 && eq(nonMoney.slice().sort(), ALL21.slice().sort()) && BLANK.length === 9 &&
-    items: { h: [..., 'Min_Order_Qty', 'Order_Multiple'], row: i => [..., '12', '13'] },
+    items: { h: [..., 'Min_Order_Qty', 'Order_Multiple', 'Launch_Expected_Monthly_Demand'], row: i => [..., '12', '13', '14'] },
```
Protected behaviour: "the schema has exactly 21 non-money number fields" becomes 22. The money-value rule for the 21 original
fields is unchanged and still asserted field by field.

**`test-import-engine-map.js`**
```diff
-ok(deepFrozen(EM) && EM.VERSION === 'EM2' && ...
+ok(deepFrozen(EM) && EM.VERSION === 'EM3' && ...
-  ... s.columns.filter(c => !c.derived).map(c => c.column) ...          (Northstar column order)
+  ... s.columns.filter(c => !c.derived && c.read !== 'shadow').map(c => c.column) ...
-const allCols = EM.SHEETS.flatMap(s => s.columns), ...
+const allCols = EM.SHEETS.flatMap(s => s.columns.filter(c => c.read !== 'shadow')), ...
-  ... && shared.length === 5,
+  ... && shared.length === 6,
-  ok(all.length === 96 && ...      /  ok(m.size === 51 && sel.length === 2 && nc.length === 43 && ...
+  ok(all.length === 99 && ...      /  ok(m.size === 55 && sel.length === 2 && nc.length === 42 && ...
-  ... c.field && ((fieldType(s, c) === 'date') !== dateCols.has(c.column)) ...
+  ... c.field && c.read !== 'shadow' && ((fieldType(s, c) === 'date') !== dateCols.has(c.column)) ...
-ok(deepFrozen(B.report) && B.report.mapVersion === 'EM2', ...
+ok(deepFrozen(B.report) && B.report.mapVersion === 'EM3', ...
```
Protected behaviour changed:
- the map version and field-accounting totals;
- the Northstar-order, read-by-name and date-type checks now apply to the 61 standard and derived columns only.

The five shadow columns are checked separately instead (Products last, readers, types, cell writing, omission when unused).

**`test-stage3c-shadow.js`**
```diff
-  const s98 = S.policy(x, F, p, last, { service: 0.98 }); ok(near(s98.ss, S.invN(0.98) * sig) && ...
+  const s98 = S.policy(x, F, p, last, { service: 0.98, measure: 'cycle' }); ok(near(s98.ss, S.invN(0.98) * sig) && ...
-  ... { p, s } = run(base(hc)) ...                                       (occasional check, default measure)
+  ... s = S.policy(base(hc), ..., { measure: 'cycle' }) ...
-  (selection v1: SBA and TSB only; an alternative needs >= 10% lower mean error)
+  (selection v3: every candidate; >= 10% lower over 4+ origins AND lower over the 3 most recent origins)
-  ... near(s.ltDemand, rate * 2) ...
+  ... near(s.ltDemand, pick === 'approved' ? F0.f[0] + F0.f[1] : rate * 2) ...
```
Protected behaviour changed in the shadow (not in any approved output):

1. **The shadow's default measure** is now share of demand served (A1). The original cycle-service expectations are kept, but under
   the explicit `measure: 'cycle'`.
2. **The selection rule expected by the test** is v3, not v1.
3. **For Occasional products with the approved method kept,** the expected lead-time demand is now the approved month-by-month
   forecast summed over the lead time, not the first month's forecast × lead time. This is the correction recorded on 28 Nov.

### What the Phase 2 exit tag (Tag-9) would need to accept

The guard against the real Tag-8, on `d7ed18a`, shows 22 PENDING items and 1 FAIL:

| Kind | Items |
|---|---|
| Raised counts (8) | check-protection 479 → 483; check-globals 134 → 136; test-a1-static 36 → 37; import-mapping 976 → 981; import-engine-map 276 → 301; test-a1-sync-path 93 → 95; browser-stage3c-chrome 42 → 66; stage3c-shadow 24 → 48 |
| New tests (2) | stage3c-performance 15; characterisation-lead-time-spread 14 |
| New protected lines (12) | the 8 re-hashed files above, plus the 4 added files |
| **Changed approved protected lines (1 FAIL, 8 lines)** | the 8 files above |

**Pattern.** Tag-8 accepted 22 PENDING items and **1** changed line. This follows the same pattern but with **8** changed lines.
The procedure is in `tests/README.md`:
- step 1 (verbatim): "Change exactly the three references above to the new tag name."
- step 2 (verbatim): "*From Tag-8 onwards (owner decision, 27 Nov 2026):* PENDING items are accepted by the owner
  incrementally, at the end of each phase, and recorded in `V07-TEST-RECORD.md` then."

**Not accepted:** the registry is unchanged.

---

## 2. Forecast-history specification

Verbatim from `stage3-design/stage3c/FORECAST_HISTORY_SPEC.md`, rule 13 (lines 125–133), the whole paragraph:

> 13. **Size, compression, performance.** Gzip via the browser's `CompressionStream`/`DecompressionStream` in the screen
>     layer (asynchronous; the engine stays synchronous); import detects gzip from the file's first bytes and also accepts
>     plain JSON; browsers without gzip export plain JSON with a note. Sizes measured from this layout in a scratch run
>     (sandbox, Node; estimates, not established facts): 50 products × 12 snapshots ≈ 0.4 MB raw / 0.13 MB gzip; 200 ≈ 1.6 /
>     0.5 MB; 5,000 ≈ 40 / 12 MB (the earlier per-product-object layout measured 94 / 18 MB). Phase 2 tests (mandatory):
>     files of 50, 200 and 5,000 products × 1 and 12 snapshots; export and import time, peak memory, malformed-file
>     validation; desktop Chrome and a low-powered device (the owner's Android phone and the modest Windows laptop).
>     Limits: 50–200 products, import and export ≤ 2 s each; 5,000 × 12, import ≤ 15 s with no crash or out-of-memory on the
>     phone. If the phone test fails, the history is split into one file per year (same fields).

- **The 40 MB wording:** "5,000 ≈ 40 / 12 MB", within "Sizes measured … (sandbox, Node; estimates, not established facts)".
  It is an estimate of raw (uncompressed) size, against 12 MB gzip. It is not a limit.
- **The 15-second limit:** "5,000 × 12, import ≤ 15 s".
- **The no-crash requirement:** "with no crash or out-of-memory on the phone".
- **The storage form** (rule 2, verbatim): "gzip-compressed JSON (`.json.gz`), plain JSON accepted on import."

**How the measurements relate (5,000 × 12; desktop Chrome with the CPU slowed 4×; synthetic; tested, not physically tested):**

| Requirement | Measured | Standing |
|---|---|---|
| Size estimate, gzip (the file on disk) | 12.7 MB | close to the 12 MB estimate |
| Size estimate, raw | 168.7 MB (24.2 MB snapshots + 144.5 MB evaluation records) | 4.2 × the estimate. Not a requirement, but it is what must be decompressed and parsed. |
| Import ≤ 15 s | 13.4 s | within, by 1.6 s, on a desktop proxy; **not tested on the phone** |
| No crash or out-of-memory on the phone | desktop heap 0.5–1 GB | **unknown; checklist P-3, likely to fail** |

**Scaling: 3,000 products, 10 years of monthly uploads (120 boundaries).** These are calculated estimates from the measured
5,000 × 12 file, not measurements.

- **Measured inputs:**
  - 1.934 evaluation records per product for each (snapshot, evaluated month) pair;
  - 237 bytes per record raw;
  - gzip ratio 18.4 for evaluations and 5.0 for snapshots;
  - 0.40 KB raw per product per full snapshot.
- **Pairs over 120 boundaries:** each snapshot is evaluated at horizons 1–12, giving 12 × 108 + 66 = 1,362. That is 2,634
  records per product, or 7.9 million records.
- **Rule 14 (verbatim) keeps 12 full snapshots:** "The most recent 12 boundaries are kept in full." It archives the rest. The
  archive size is unmeasured; I assume 50–85% of a snapshot.

| | Raw (uncompressed) | Gzip |
|---|---|---|
| Evaluations | ≈ 1.87 GB | ≈ 102 MB |
| 12 full snapshots + 108 archives | ≈ 80–125 MB | ≈ 16–25 MB |
| **Whole file after 10 years** | **≈ 1.95–2.0 GB** | **≈ 118–127 MB** |

**Consequences:**

1. **The whole file stops working after about 3 years.** In practice it cannot exist in one piece beyond that. The largest single
   text the JavaScript engine can hold is 536,870,888 characters (measured in Node's V8; Chrome uses the same engine, but this
   was not tested in a browser). The raw file passes that size at about 37 monthly uploads (≈ 105 MB at 12 uploads, then
   ≈ 17.3 MB more per month). After that, neither import (`JSON.parse` of the whole text) nor export (`JSON.stringify`) is
   possible.
2. **The 15-second budget is exceeded much earlier,** at about 17 uploads, using the measured desktop-proxy throughput of
   12.6 MB/s raw.
3. **Rule 13's fallback, "split into one file per year", would bring each year's file to about 213 MB raw (≈ 13 MB gzip).**
   That is under the string limit, but about 17 s to import on the proxy, so still over the 15 s limit.

So for long histories, the frozen layout will need a version 2 of the specification. Options include a compact evaluation
layout, or reports carried forward instead of raw records. **The specification is not amended here.**

---

## 3. Occasional stock cost (95% target kept, recorded as **not met**; no A2)

The A1 target, verbatim (`ROADMAP-AMENDMENT-A1.md`, line 24): "Targets | 90%, 95%, 98% | 90%, **95%, 98%, 99%, 99.5%**." Line
27: "A segment whose curve does not reach 95% in either method is reported **"not measurable"**. It counts as **not met**, never
as passed."

**Valuation basis, identical for both policies** (`tests/stage3c/inventory-eval.js`, line 9, verbatim): "Stock £ = average on-hand
x unit cost." The unit cost is the engine's own product cost from the training workbook (`x.cost`), the same value for both
policies. The average on-hand comes from the same day-by-day replay of months 25–36. Both policies are run at the 95% setting.

| 76 Occasional products | 30-day lead time | 60-day lead time |
|---|---|---|
| Approved-policy baseline stock | £236,090 | £335,530 |
| Shadow-policy stock | £359,547 | £490,352 |
| Additional, whole group | +£123,457 | +£154,822 |
| Additional, per product | +£1,624 | +£2,037 |
| Stock increase | **+52.3%** | **+46.1%** |
| Stock-outs per product-year | 1.118 → 0.395 (**−64.7%**) | 1.197 → 0.618 (**−48.4%**) |
| Stock-out days per product-year | 4.17 → 2.21 (−47%) | 4.14 → 2.26 (−45%) |
| Demand served (A1 measure) | 82.9% → 88.3%: **95% not met** | 85.0% → 90.7%: **95% not met** |

These figures are tested and independently verified: a fresh run of the evaluation tool reproduced them exactly, and the
Tag-8 version of the tool gives identical values.

---

## 4. Per-product forecasting guard (design and retrospective test; not implemented)

**Where the regressions come from (verified).** Every origin where a materially worse product's shadow forecast differs from the
approved one is a case of **method selection choosing an alternative**:
- 87 origins: SBA, TSB, Croston, SES or damped trend for intermittent products;
- 9: lumpy;
- 6: fading;
- 4: trend down;
- 3: erratic.

**Definitions** (as already used for the recorded results): a product is "materially worse" when the shadow's summed lead-time
error over the 10 evaluated windows is ≥ 1.10 × the approved error **and** ≥ 5% of the product's actual demand higher.
"Rejected" means the guard used the approved forecast at an origin where the shadow differed.

**Guard designs tested:**
- **A. Retrospective threshold, as you asked.** Reject a product's alternative if its recorded error increase is ≥ T WAPE
  points, and ≥ 10%.
  - **Caution:** this uses the very windows it is judged on, so it is circular. It shows the best a perfect guard could do. It
    cannot be deployed, because at decision time the product's future error is unknown.
- **B. Deployable (decision-time) guard.** At each origin, use the alternative only if, over the product's own earlier origins
  whose outcomes are already known (at least n = 3), the shadow's error was ≤ (1 + ρ) × the approved error.
- **C. No method selection for Occasional products** (approximated here by the library's intermittent and lumpy labels).

The records are `per-origin-forecast-records.json`, with origins 12–32 so that guard B has evidence. They were consistency-checked
against the recorded results: the same 15 / 6 / 6 materially worse products.

**Results, per seed (20261205 / 20261212 / 20261128).** Each cell gives materially worse / materially better / rejected, then the
change in lead-time error against the approved method.

| Guard | 20261205 | 20261212 | 20261128 |
|---|---|---|---|
| None (as recorded) | 15/41/0; all −2.3, intermittent −6.9, lumpy +1.6, up −1.3, down −0.9 | 6/34/0; −2.0, −7.3, −1.0, −0.7, +0.1 | 6/50/0; −2.8, −7.1, −0.4, +0.3, +2.9 |
| A, T = 5 pts | 0/41/15; −2.5, −10.0, +0.1, −1.3, −0.9 | 0/34/6; −2.0, −10.5, −1.0, −0.7, +0.1 | 0/50/6; −3.0, −8.4, −0.4, +0.3, +2.9 |
| A, T = 10 | 3/41/12; −2.5, −9.5 | 2/34/4; −2.0, −9.7 | 2/50/4; −2.8, −8.4 |
| A, T = 20 | 7/41/8; −2.5, −9.3 | 3/34/3; −2.0, −9.4 | 4/50/2; −2.8, −7.9 |
| A, T = 50 | 9/41/6; −2.4, −9.0 | 4/34/2; −2.0, −8.9 | 5/50/1; −2.8, −7.4 |
| B, n ≥ 3, ρ = 0 | 10/34/89; −2.2, −6.3, +1.4, −0.7, −0.7 | 3/25/90; −1.7, −1.9 | 4/44/90; −2.7, −3.3, down +3.8 |
| B, n ≥ 3, ρ = 0.10 | 13/39/25; −2.3, −6.7 | 7/31/23; −1.8, −4.1 | 5/44/26; −2.7, −3.9 |
| B, n ≥ 3, ρ = 0.25 | 14/40/10; −2.3, −6.5 | 7/32/9; −2.0, −5.8 | 5/47/8; −2.8, −5.2 |
| C, no selection for Occasional | **4/25/45; −2.3**, intermittent 0, lumpy 0 | **0/18/45; −1.8** | **2/35/45; −2.7** |

**The largest regressions under each guard.** Each cell is the guarded WAPE; the arrow shows approved → unguarded shadow.

| Product (seed) | Approved → shadow | A, T = 5 | B, ρ = 0 | B, ρ = 0.10 | C |
|---|---|---|---|---|---|
| L0210 (05), **+112 pts** | 58 → 170 | 58 | **58 (caught)** | 127 | 58 |
| L0231 (05) | 146 → 233 | 146 | 146 | 174 | 146 |
| L0226 (05) | 110 → 181 | 110 | **181 (missed)** | 181 | 110 |
| L0244 (05), lumpy | 63 → 114 | 63 | **114 (missed)** | 114 | 63 |
| L0212 (12) | 145 → 224 | 145 | **224 (missed)** | 224 | 145 |
| L0223 (12) | 150 → 201 | 150 | **201 (missed)** | 201 | 150 |
| L0206 (28) | 110 → 169 | 110 | 110 | 110 | 110 |
| L0236 (28) | 99 → 148 | 98 | 108 | 148 | 99 |

### Findings

1. **No deployable per-product threshold reliably catches the regressions.** Guard B at ρ = 0 catches the +112-point product
   L0210 and L0206. It misses L0212 (+79 points), L0223, L0226 and L0244 at every ρ tested, because those products' earlier
   origins showed the alternative as no worse. It rejects about 90 products per seed, and the intermittent improvement falls
   from about −7% to −1.9% to −6.3%.
2. **The retrospective threshold "works" only because it looks at the outcome.** At T = 5 it catches everything by definition.
   At T = 10 it leaves 2–3 per seed.
3. **Most of the headline group gain is not from method selection.** It comes from the New-segment rule (−26% to −28% on New
   products, where no alternative is ever chosen). With New products set aside, method selection is worth only −0.4% to −0.8%
   of total error unguarded, and −0.3% to −0.7% with Occasional excluded (guard C).
4. **Guard C removes 11, 6 and 4 of the 15 / 6 / 6 regressions** (leaving 4 / 0 / 2: three fading products with very small volumes, one
   erratic, one trend-down). It keeps the overall group change at −2.3 / −1.8 / −2.7%, against −2.3 / −2.0 / −2.8% unguarded. The
   regression bounds all hold. But it gives up the whole intermittent selection gain (−7% → 0).

### Recommendation

- **Revert method selection for Occasional products** (keep the approved method there) until the approach is reworked. For the
  intermittent and lumpy group, no deployable guard keeps the improvement and also catches the regressions. Under your rule, that
  improvement does not survive, so selection should not stand for that group.
- **For the other segments,** keep selection in the shadow, with guard B (n ≥ 3, ρ = 0) as the decision rule. Its residual
  benefit is small (≈ 0.3–0.7% of total error). Before any switch-over, it should be re-judged on real data against the
  roadmap's earn-its-place rule (`ROADMAP.md`, line 120, verbatim): "| Earn its place | dropped if removing it changes total
  error < 1 % and it is chosen for < 5 % of products | Mandatory |".
- **Recommended threshold for monitoring and acceptance** (not a decision rule): flag a product when its error is ≥ 10% worse and
  ≥ 5 WAPE points worse than the approved method over its latest 10 evaluated windows. On the recorded errors, this is the
  smallest threshold that captures every reported regression, including the +112-point one. Higher thresholds (10, 20, 50
  points) let 2–9 regressions per seed through without preserving any more of the gain.

Nothing is implemented. The production forecasting behaviour is unchanged.

---

## 5. Fading products: why 43% against 89% (investigated; the exclusion stands)

**What the frozen roadmap says** (`ROADMAP.md`, line 58, verbatim): "Fading (sustained recorded zeros or collapse at the end)".
It defines the segment only.

**The Fading policy is a shadow design choice, not an agreed business rule.** In `js/forecasting.js` (line 276), Fading products
get no safety stock and no reorder suggestion. The roadmap states no Fading policy.

**Findings (synthetic, 30-day replay; investigated and reproduced):**

1. **The three products the profiler put in the Fading segment at month 24 are false positives.** Two are library
   *intermittent* series and one *lumpy*, each with a long zero run just before the cut:

   | Product | Profiler's reason | Last 12 training months |
   |---|---|---|
   | L0217 | "the last 14 recorded months are all zero" | all zero |
   | L0240 | zero run before the cut | `0,0,21,20,0,0,0,0,0,0,0,0` |
   | L0241 | "demand in the last 6 months averages 11% of the typical month before" | |

2. **Demand then resumed in the replay year:**
   - L0217: `0,0,16,9,0,0,10,0,0,0,9,0`
   - L0240: 125 units over 6 months
   - L0241: 49 units

3. **The shadow's Fading rule set no safety stock.** Reorder points are 3.7 / 6.5 / 8.5, against 9.5 / 18.9 / 28.5 for the
   approved method. The products ran out: demand served was 42.9% against 89.2%.
4. **In practice it would be worse.** The rule also gives "no reorder suggestion" (`order: 0`), whereas the replay still placed
   orders.
5. **The 40 library products labelled *fading* were not classified Fading at month 24** (34 Fast & steady, 6 Variable): their
   fade comes later in the series. So this replay never tested the Fading rule on genuinely fading products. It tested it only
   on false positives.

**Conclusion:** the gap comes from the profiler's Fading detection misclassifying intermittent and lumpy products after a long
zero run, combined with a zero-buffer policy. It is not a property of real fading demand. The segment had only 3 products, below
the n ≥ 10 reporting threshold.

**Recommendation:** keep Fading excluded from switch-over, as instructed. Before it is reconsidered:
- (a) require the Fading test to beat the product's own intermittency (for example, a zero run of at least about 3 × the
  product's typical gap between demands, or a confirmed end of life);
- (b) in the shadow, give suspected-Fading products the Occasional policy until the fade is confirmed;
- (c) test on series that fade before the cut, and on real data.

None of this is implemented.

---

## 6. Willemain patent

Queued for the stage before any commercial switch-over (checklist R2). No work done now.

## 7. Evidence standard

Applied above: every frozen-document, target, specification or business-rule statement is quoted verbatim with its file and
line. From now on, status words follow the four you set.

## 8. Deferred, as instructed

- The worker-to-page hand-over (about 6 s frozen screen).
- The 2-second target (not met).
- Physical Android testing.
- Real-data validation.

---

## New working-tree artefacts (uncommitted)

All in `stage3-design/stage3c/phase2/`:
- this report;
- `tools/per-origin-forecast-records.js`;
- `per-origin-forecast-records.json`;
- `tools/guard-analysis.py`;
- `guard-analysis-output.txt`.

## Decisions requiring your approval

1. **Method selection for Occasional products:** revert it in the shadow (recommended), or keep it shadow-only unchanged until
   reworked.
2. **Guard design for the other segments:** decision-time n ≥ 3, ρ = 0, plus the monitoring flag (≥ 10% and ≥ 5 WAPE points).
3. **Fading detection rework** (5 a–c), before Fading is reconsidered.
4. **Forecast-history format version 2** before long histories (more than about 17 monthly uploads at 3,000 products). A spec
   change.
5. **Tag-9 scope:** accepting the 22 PENDING items and 8 changed lines, when you are ready.
