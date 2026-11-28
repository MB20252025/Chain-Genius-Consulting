# Forecast history: the "40 MB" figure, classified (28 Nov 2026)

Owner instruction of 28 Nov 2026, item 4: quote the exact statement, establish what it applies to, and explain the measured sizes.
**No change to `FORECAST_HISTORY_SPEC.md` is proposed here until you approve it.** The specification is frozen and checksummed;
it is not edited.

## 1. The exact statement

`FORECAST_HISTORY_SPEC.md`, rule 13 "Size, compression, performance", reads:

> Sizes measured from this layout in a scratch run (sandbox, Node; estimates, not established facts): 50 products × 12
> snapshots ≈ 0.4 MB raw / 0.13 MB gzip; 200 ≈ 1.6 / 0.5 MB; 5,000 ≈ 40 / 12 MB (the earlier per-product-object layout measured
> 94 / 18 MB).

The limits in the same rule are:

> Limits: 50–200 products, import and export ≤ 2 s each; 5,000 × 12, import ≤ 15 s with no crash or out-of-memory on the phone.
> If the phone test fails, the history is split into one file per year (same fields).

## 2. Classification

| Question | Answer |
|---|---|
| Is 40 MB a limit? | **No.** It is labelled an estimate ("estimates, not established facts"). The specification has no size limit. Its limits are times (≤ 2 s; ≤ 15 s) and "no crash or out-of-memory on the phone". |
| Which representation does 40 MB describe? | **Raw**, meaning the uncompressed JSON text. The rule gives each size as "raw / gzip". The gzip estimate for 5,000 × 12 is 12 MB. |
| Does it apply to the file on disk? | The file on disk is the gzip file (`.json.gz`, rule 2), so the on-disk estimate is the **12 MB**, not the 40 MB. 40 MB describes the text after decompression, which is also what the browser holds in memory while it reads the file. |
| Was my earlier wording right? | Partly. I called it "the specification's estimate of 40 MB", which is correct. You read it as a limit; it isn't one. |

## 3. What was measured (synthetic, `history-perf.json`)

| 5,000 products × 12 snapshots | Estimate (rule 13) | Measured | Ratio |
|---|---|---|---|
| Compressed (on disk, `.json.gz`) | 12 MB | **12.7 MB** | 1.06 |
| Uncompressed JSON text | 40 MB | **168.7 MB** | 4.2 |
| Import, Chrome, CPU slowed 4× (decompress + parse + verify every hash) | limit ≤ 15 s | **13.4 s** | 89% of the limit |

## 4. Why the uncompressed size is four times the estimate

This was measured by breaking the 200- and 5,000-product files down by section:

| 5,000 × 12 | Raw | Gzip |
|---|---|---|
| 12 snapshots | 24.2 MB | 4.8 MB |
| Evaluations: 638,340 records × about 237 bytes | **144.5 MB** | 7.9 MB |
| Whole file | 168.7 MB | 12.7 MB |

- **The snapshots alone (24 MB) are within the 40 MB estimate.** The estimate's figures fit a file without its evaluation records.
  That the estimate left the evaluations out is my inference; the scratch run that produced it is not in the repository.
- **The evaluations make up 86% of the uncompressed text.** They are append-only (rule 7): each upload evaluates every
  product, demand series, evaluation month and horizon that has an actual, so by 12 uploads there are about 128 records per
  product.
- **Most of each record is repeated identifiers**, which explains why the evaluations compress 18-fold. Share of the evaluation
  text:

  | Field | Share |
  |---|---|
  | `snapshotHash`: a 64-character hash, the same for every record of a snapshot | 28% |
  | `evaluatedAt`: timestamp | 11% |
  | `evaluator` | 9% |
  | `evaluationId` | 8% |
  | `snapshotId` | 8% |
  | `actualSourceFp` | 8% |
  | All other fields, including the forecast and actual values | 28% |

  Every one of these fields is required by the specification for audit and traceability (rules 7, 12 and 14).

## 5. Consequences

- **The on-disk size is as estimated.** 12.7 MB will download and upload on a phone.
- **Memory and time on the phone are the risk.** Importing means decompressing 169 MB of text, then parsing it. Desktop Chrome
  peaked at 0.5–1 GB of memory. With 4× CPU slowdown it took 13.4 s, leaving 1.6 s within the 15 s limit. This is now on the
  physical Android list as **likely to fail** (`../STAGE3C-CHECKLIST.md`, item P-3).
- **The specification's own fallback (one file per year) does not help this case.** Twelve monthly snapshots are one year
  already, so a year's file is this file.

## 6. Options, for your decision (none started)

1. **No change.** Run the phone test first, as rule 13 requires. If it fails, use the specification's fallback (one file per
   year).
2. **Clarify the wording of rule 13**, so that the 40 MB is visibly the estimate of the uncompressed text without evaluations,
   and add the measured sizes. This is a change to a frozen document, so it needs your approval.
3. **Compact the evaluation layout:** store `snapshotHash`, `evaluator` and `evaluatedAt` once per snapshot or run, and refer to
   them by index. From the shares above, this would cut the uncompressed size by about 40%; that is arithmetic, not a
   measurement. It is a format change (rules 3 and 7) and would need a version 2 of the specification.

**Recommendation:** option 1, keeping option 3 ready, because only the phone test can show whether the size is a real problem.
If the phone fails, the specification's own fallback won't help (see section 5), so option 3 would be the next step.
