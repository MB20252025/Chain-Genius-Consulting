# Stage 3C: status after the owner's decisions of 28 Nov 2026

Nothing has been committed, pushed, tagged or merged. `main` and the frozen documents are unchanged.

The only tag operation was the one you approved: my local copy of Tag-7 was refreshed from the remote and now points to
`edc0988`.

Every figure in this report comes from synthetic data and is relative evidence only.

**Status words used below:**

| Word | Meaning |
|---|---|
| Implemented | The code exists. |
| Tested | Automated tests pass. |
| Verified | The evidence has been re-checked independently. |
| Outstanding | Not done. |

## 1. Phase 1 verification: complete, ready for Tag-8

### Full test tier

Run in a throwaway copy whose code is identical to the working tree: **66 tests passed (+ pre-flight) of 73**.

| Result | Count | Detail |
|---|---|---|
| FAIL | 1 | check-control. This is the expected guard signal for the approved P-009 change: the protected checksum line of `test-h2-level-shift-spec.js` changed. It clears when you move the approved tag. |
| BLOCKED | 4 | Historical limitations, unchanged. |
| REDUCED | 2 | Historical limitations, unchanged. |
| ERROR | 0 | |

### Results compared with the approved Tag-7 engine

Every workbook in the repository, plus the 5,000-product synthetic workbook: **24 of 24 identical**. Before P-009 the comparison
was also identical in the Kolkata and Los Angeles time zones.

P-009 changes nothing on these workbooks because none of them contains its gap case. Its effect is proven by the three new
protected checks:

- two of them fail on the old engine and pass on the new one;
- the third (the control case) passes on both.

### Frozen documents

Checksums re-verified: unchanged.

### Tag-8 request

Moving the approved tag accepts the following.

| Test | Old | New |
|---|---|---|
| check-protection | 467 | 479 |
| check-globals | 132 | 134 |
| test-a1-sync-path | 91 | 93 |
| test-h2-level-shift-spec (P-009) | 9 | 12 |
| stage3c-profile | new | 54 |
| stage3c-replay | new | 17 |
| browser-stage3c-chrome | new | 42 |
| stage3c-shadow | new | 24 |
| stage3c-history | new | 39 |

It also accepts:

- 12 new protected checksum lines;
- the one changed protected line (the level-shift spec test).

**Important: the tag can only point at a commit.** Tag-8 therefore needs, in this order:

1. your permission for a commit of this work on `development/v0.7`;
2. your permission to push it;
3. then you create the tag yourself.

I have done none of these.

## 2. The seven decisions: what was done

| # | Decision | Status |
|---|---|---|
| 1 | Verify before requesting Tag-8 | Done (section 1). |
| 2 | P-009 | **Implemented, tested, verified.** The fix is applied and the three protected gap checks are added. Full tier run afterwards. |
| 3 | Blank-month format, and persistence across product-list changes | **Implemented, tested.** Earlier answers are offered for the new workbook and used only when the customer presses "Use these answers". Answers already given in the new workbook always win. The old workbook's answers are never deleted. 4 engine checks and 10 browser checks (desktop and Pixel 5 emulation). |
| 4 | Evaluation measures demand actually served | **Documented and implemented.** `ROADMAP-AMENDMENT-A1.md` versions the change. `inventory-eval.js` reports segment level and product level, at targets 90, 95, 98, 99 and 99.5%. The frozen ratio is kept as the historical baseline. |
| 5 | Method selection and order quantities brought into Phase 2, shadow only | **Implemented, tested.** Nothing is shown to customers. |
| 6 | Performance refactors | **Implemented, verified** (24 of 24 identical). The 2-second target is **not met** (section 3). |
| 7 | Refresh local Tag-7 | Done. |

## 3. Phase 2: honest position

### Evaluation under amendment A1

Measured on the held-out library.

| Segment | 30-day lead time | 60-day lead time |
|---|---|---|
| Fast & steady (315 products): stock ratio, shadow ÷ approved, at equal demand served | 0.963 (0.919–0.999): **superior** | 0.959 (0.903–1.016): **non-inferior** |
| Fast & steady: stock-outs per product-year (approved / shadow) | 1.65 / 1.78: **shadow higher, criterion not met** | 1.92 / 1.77 |
| Variable (45 products) | not measurable | 0.975, inconclusive |
| Occasional (76 products) | not measurable | not measurable |

"Not measurable" means neither method reaches 95% of demand served, even at the 99.5% setting. This is the strongest finding so
far: for sparse products, SCIE's service setting does not translate into demand served. The fix is a reorder point set directly
for demand served (milestone M2.1, outstanding).

At product level, a 12-month replay rarely reaches 95% for a single product (only 30–36 of 463 products do), so product-level
results are reported as comparisons at the 95% target.

### Method selection

Measured as lead-time forecast error.

| Pattern | Change |
|---|---|
| All products | **−2.5%** |
| Erratic | −4.8% |
| Intermittent | −4.6% |
| Level shift down | +10.7% (worse) |
| Level shift up | +4.0% (worse) |
| Lumpy | +1.6% (worse) |

### Performance

**Desktop Chrome, 5,000 products × 36 months:**

| Step | Time |
|---|---|
| Analysis | 1.5–3.2 s |
| Shadow figures (extra) | 0.6–0.8 s |

**Phone proxy (Chrome with CPU slowed 4 times; an emulation, not a real phone):**

| Size | Analysis | Import |
|---|---|---|
| 500 products | 0.7 s | 5–6 s |
| 5,000 products | 7–8 s | 43–49 s |

The 2-second target is **not met**.

### Phase 2 is not complete

**Outstanding:**

- **M2.0:** speed, including a background thread for the analysis (a Web Worker) and incremental import;
- **M2.1:** reorder points set for demand served, and the Porras–Dekker refinement for sparse items;
- **M2.2:** the blended lead-time spread estimator, with its characterisation test;
- **M2.4:** evidence cards, cash view and service what-if on screen, as previews;
- **M2.5:** downloading and uploading forecast history, compressed with gzip, plus file-size tests;
- hand reproduction of 20 items;
- physical Android checks.

**Implemented and tested in the engine:**

- shadow policies;
- method selection;
- order rounding to minimum order and pack size, and a review period;
- forecast history v1, including evaluation, archive and integrity;
- monitoring.

See `../STAGE3C-CHECKLIST.md` for every item.

## 4. Investigations and innovations

Details are in `INVESTIGATIONS-AND-INNOVATIONS.md`. In short:

- **New products:** a launch plan input first, then curves from similar earlier launches. The synthetic library cannot validate
  the curves.
- **Product-level method selection:** implemented; see section 3.
- **Monitoring:** implemented (tracking signal, deterioration, alternative-better). It needs real repeated uploads.
- **Recommended next:**
  - reorder points set for demand served;
  - Web Worker and incremental import;
  - ranking actions by cash.
- **Not recommended now:** machine-learning (global) models.

## 5. Decisions needed from you

1. **Tag-8 sequence.** Permission to commit this work on `development/v0.7` and to push it, so that you can create Tag-8. I
   recommend accepting all the counts in section 1.
2. **Launch plan input for new products.** An optional workbook column or a small form. This changes the import contract.
3. **Optional minimum-order and pack-size columns for finished goods.** This changes the import contract.
4. **Web Worker architecture for the analysis.** It is the main route to a responsive phone experience at large sizes.
