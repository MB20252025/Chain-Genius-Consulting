# Stage 3C status report 6 (29 Nov 2026)

> **"Most of the measured overall improvement comes from the New-product rule, not forecasting-method selection. Method
> selection contributes only approximately 0.4–0.8% of total error improvement when New products are excluded."**
> That figure was measured before the Occasional revert. Re-measured after it, the contribution is 0.35–0.66% (synthetic, 3
> seeds).

> **Method selection:** "Method selection is not dropped through the frequency clause, but it fails the rule's purpose and the
> Phase 3 per-category criterion." It is **not** a meaningful pass of the earn-its-place test. Its revert in Fast & steady and
> Variable is approved for the next authorised implementation round; **it has not been done in this round.**
>
> "Under the recommended revert, Guard B's residual failures are moot for the reverted segments. If selection were retained
> instead, those failures mean Guard B can only be treated as monitoring, not as protection."

> **Fading:** "The current Fading A1 results measure policy behaviour on false-positive intermittent/lumpy products, not genuine
> fading products. They are therefore not evidence of Fading performance and must be labelled invalid, rather than simply not
> met."

**Evidence labels used in this report:**
- **synthetic:** all results; no real-customer data;
- **measured (desktop):** tool runs in this sandbox, including headless desktop Chrome with the CPU slowed 4×;
- **estimate:** extrapolated from measured inputs;
- **retrospective:** uses later outcomes;
- **untested (phone):** nothing has been run on the owner's Android phone.

Status words: implemented, tested, independently verified, physically tested.

## 1. Forecast accuracy and inventory policy, kept separate

**Forecast accuracy** (synthetic, measured; change in total lead-time error against the approved method, seeds 20261205 /
20261212 / 20261128):

| Source | Change |
|---|---|
| New-product rule | −1.99% / −1.31% / −2.00% |
| Method selection (Fast & steady, Variable) | −0.35% / −0.52% / −0.65%; Variable +0.09 / +0.01 / −0.12 |
| Total | −2.3% / −1.8% / −2.7% |

**Inventory policy** (synthetic, measured; 95% setting). These results come from the stock-buffer rules, not from forecast
accuracy. **None of them is evidence of better forecasting.**

| Segment | Result |
|---|---|
| Fast & steady | stock non-inferior; **"no more stock-outs" not met** at 30 days (1.80 vs 1.65 per product-year) |
| Variable | **not met** |
| Occasional | **not met** (demand served 88.3% at 30 days, 90.7% at 60). Stock +£123,520 (+£1,625 per product, +52.3%) at 30 days and +£156,778 (+£2,063, +46.7%) at 60, for 64.7% and 48.4% fewer stock-outs. |
| Fading | **invalid** (see the statement at the top) |

## 2. What changed this round

| # | Change | Status |
|---|---|---|
| 1 | **Committed (`deff1c5`, local, not pushed):** the Occasional shadow revert; the registered test `tests/test-stage3c-occasional-revert.js` (6 checks; 3 fail on `d7ed18a`); its registry entry and protected line; the review artefacts with their scripts | implemented, tested, independently verified |
| 2 | **Prepared, uncommitted:** the reduced Tag-9 variant. 4 files restored byte-identical to Tag-8; 4 protected files slimmed to their necessary lines; 6 new files; registry and protected lines updated (`TAG9-REDUCED-VARIANT.md`) | implemented, tested; not committed |
| 3 | Estimate for the `EM.OPTIONAL` tidy (`EM-OPTIONAL-ESTIMATE.md`): not necessary, low risk, 10 → 4 changed assertions | estimate; not implemented |
| 4 | Fading stage-1 (suspected state) specification and the confirmation study (`FADING-STAGE1-SPEC.md`) | proposal; not implemented |
| 5 | Interim V1 history limits: warn at 120 / 170 MB, block additions at 200 MB, provisional (`FORECAST-HISTORY-V1-INTERIM-LIMITS.md`) | proposal; not implemented |

**Commit `deff1c5`: exact files** (`git show --stat deff1c5`). No other file is in it.

- **Code:** `js/forecasting.js`.
- **Test and registry:**
  - `tests/test-stage3c-occasional-revert.js`;
  - `tests/accepted-results.json` (the new entry; check-protection 483 → 484);
  - `tests/checksums.txt` (1 new protected line).
- **Review documents:** `stage3-design/stage3c/phase2/`:
  - `PHASE2-REVIEW-RESPONSE.md`;
  - `PHASE2-REVIEW-RESPONSE-2.md` (with a dated note that the proposed test was registered);
  - `PHASE2-STATUS-REPORT-5.md`;
  - `TAG9-PROTECTED-TEST-DIFFS.patch`.
- **Evidence outputs:** `stage3-design/stage3c/phase2/`:
  - `per-origin-forecast-records.json` and `-v2.json`;
  - `guard-analysis-output.txt`;
  - `earn-its-place-output.json` and `-detail-output.txt`;
  - `fading-detection-study-output.json`;
  - `inventory-eval-v4-30d.json` and `-60d.json`;
  - `method-eval-v4-seed*.txt` (3);
  - `equivalence-tag7-vs-occasional-revert*.txt` (2).
- **Analysis scripts:** `stage3-design/stage3c/phase2/tools/` (7 scripts).
- **Not included:** no unrelated working-tree change existed at the time of the commit.

## 3. Reproducibility disclosures (kept)

- `per-origin-forecast-records.json` was produced from the **`d7ed18a` code (shadow v3)** by `tools/per-origin-forecast-records.js`.
  It reproduces byte for byte **only from that code**. From later code it differs, as expected, because of the Occasional revert.
- `guard-analysis-output.txt` reproduces byte for byte from `tools/guard-analysis.py`.
- `per-origin-forecast-records-v2.json` (shadow v4) comes from `tools/per-origin-forecast-records-v2.js`.
- `inventory-eval-v*` and `method-eval-v*` came from the d7ed18a versions of the two tools. In the reduced variant those
  versions are `inventory-eval-scenarios.js` and `method-eval-seeds.js`, **verified** to reproduce `inventory-eval-v4-60d.json`
  and `method-eval-v4-seed20261212.txt` byte for byte.
- The 25th comparison workbook is regenerated by `tools/make-optional-columns-workbook.js`, with identical content.

## 4. Guard B: retrospective labelling

The analysis of which regressions Guard B missed is **retrospective**: it uses the later outcomes of the evaluated windows to
identify them. Guard B itself decides only from earlier outcomes. Missed after the Occasional revert (retrospective): L0197
(Variable), L0105 (Fast & steady), and three very-low-volume fading library series. Under the approved revert these become moot
for Fast & steady and Variable.

## 5. Forecast history (corrections)

- **The 1,362 figure applies at N = 120 monthly uploads only.** The general formula is pairs(N) = Σ_{k=1..N} min(12, N − k):
  N = 12 → 66 (measured in the 200-product file); N = 24 → 210; N = 120 → 1,362.
- **Upload counts at the proposed interim thresholds** (estimate, desktop-proxy throughput; untested on the phone):
  - 3,000 products: W1 at about 13, W2 at about 16, block at about 18;
  - 5,000 products: about 11, 12 and 13.
- **V2:** the route is approved (`FORECAST_HISTORY_SPEC-V2.md`; V1 stays frozen). Scoping starts before about 12 uploads for
  customers with 3,000 or more products. Not started.

## 6. Repository

| Ref | Hash |
|---|---|
| `main` | `8117c72` (unchanged) |
| Tag-8 | `e1d78aa` |
| Phase 2 | `d7ed18a` (remote tip of `development/v0.7`) |
| **Local commit** | **`deff1c5`** (not pushed) |

**Uncommitted in the working tree:**
- the reduced variant (10 modified test, registry and protected-line files; 6 new files);
- this report;
- `EM-OPTIONAL-ESTIMATE.md`, `TAG9-REDUCED-VARIANT.md`, `TAG9-REDUCED-VARIANT.patch`;
- `FADING-STAGE1-SPEC.md`, `tools/fading-confirmation-study.js`, `fading-confirmation-study-output.json`;
- `FORECAST-HISTORY-V1-INTERIM-LIMITS.md`.

**Unchanged:** frozen documents (`CHECKSUMS.sha256` OK), approved outputs and production forecasting.

## 7. Tests

| Run | Result | Label |
|---|---|---|
| Fast tier, before commit `deff1c5` | 48 passed (+ pre-flight) of 49. One FAIL: check-control, the 8 changed lines then in scope. `stage3c-occasional-revert` 6/6. | measured |
| **Full tier on the reduced variant** (throwaway copy of the working tree; real Tag-8) | **72 passed (+ pre-flight) of 79.** One FAIL: check-control, **4 changed approved lines** (the four files in §2 of `TAG9-REDUCED-VARIANT.md`). BLOCKED 4 and REDUCED 2 are historical. 0 ERROR. New tests: `import-optional-columns` 26/26, `stage3c-shadow-phase2` 26/26, `browser-stage3c-phase2` 26/26 (desktop and Pixel 5 **emulation**, not a phone), `stage3c-occasional-revert` 6/6. | measured |
| Approved outputs after the revert | Tag-7 against the code: 25/25 identical | measured; independently verified |

## 8. Decisions requiring your approval

1. **Push** `deff1c5` to `development/v0.7`. Commit was approved; push was not named.
2. **Commit of the reduced variant** as prepared. Then approve individually:
   - each of the 4 changed protected lines (`TAG9-REDUCED-VARIANT.md` §2);
   - the 11 new protected lines and 6 new tests in the PENDING list.
3. **The `EM.OPTIONAL` tidy:** whether to do it (10 → 4 changed assertions in `test-import-engine-map.js`).
4. **Fading stage 1:** rules S1–S3, P1–P4 (in particular the approved-method floor) and R1–R4; acceptance tests T1–T7 and
   their targets; and no evidence-only confirmation rule (Z12 as flag text only).
5. **Interim history limits:** W1 = 120 MB, W2 = 170 MB, B = 200 MB (provisional, to be lowered by the phone test P-3), and the
   blocking behaviour.
6. **The method-selection revert** for Fast & steady and Variable, when you authorise the next implementation round.
