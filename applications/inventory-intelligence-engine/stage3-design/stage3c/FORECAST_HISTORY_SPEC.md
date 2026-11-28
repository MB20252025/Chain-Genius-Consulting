# Forecast-history specification, version 1

**Status:** frozen 28 Nov 2026 with `ROADMAP.md` (same folder). Capture starts in Stage 3C Phase 2. Checksummed, not
protected; changes need the owner's approval.

## 1. Purpose

Record every forecast SCIE makes, together with everything needed to reproduce and explain it, so that accuracy can later
be measured on demand that was not yet known when the forecast was made. The same record holds the approved ("current")
forecast, the shadow forecast and the customer's own forecast, so comparisons are like for like.

## 2. Storage

- The reliable store is a downloadable and reloadable file: gzip-compressed JSON (`.json.gz`), plain JSON accepted on import.
- Browser storage is an optional convenience for small histories only; it is never relied on for large customers.
- The file holds customer product identifiers and quantities. It stays with the customer and never enters the repository.

## 3. Format (compact layout)

Each snapshot lists its products once; every per-product field is an array in that order. `null` means "not available"
(never zero).

```json
{
  "format": "scie-forecast-history", "version": 1,
  "createdBy": { "app": "SCIE v0.7", "engine": "<build id>" },
  "datasets": {
    "<datasetId>": {
      "label": "<file name>", "firstSeen": "2026-12-01", "lastSeen": "2027-01-04",
      "snapshots": [ {
        "snapshotId": "<sha256 of the identity block, 16 hex>",
        "identity": {
          "datasetId": "<datasetId>", "boundary": "2026-12",
          "inputFp": { "demand": "<hash>", "inventory": "<hash>", "purchaseOrders": "<hash>", "bom": "<hash>",
                       "products": "<hash>", "materials": "<hash>", "suppliers": "<hash>", "productionOrders": "<hash>" },
          "decisionsFp": "<hash of duplicate decisions applied>",
          "blankPolicy": { "customer": "unknown|zero", "overridesFp": "<hash>", "overrides": 3 },
          "settings": { "z": 1.65, "serviceLevel": 0.95, "basis": 12, "fcTest": 6, "fcH": 12, "hor": 3, "pol": 0, "sup": 0,
                        "excess": 90, "...": "every CFG key, in full" },
          "engine": "<build id>", "methodSets": { "current": "approved-v0.7", "shadow": "stage3c-p2-v1" },
          "profileAlgorithm": "stage3c-p1-v1", "leadTimeEstimator": "stage3c-p2-v1", "replaySeed": 12345
        },
        "createdAt": "2027-01-04T09:12:00Z", "revisionOf": null,
        "contentHash": "<sha256 of the full snapshot, canonical JSON, computed at creation>",
        "state": "full",
        "products": ["SKU001", "SKU002"],
        "profile": {
          "segment": ["Variable", "Occasional"], "flags": [["trend"], []],
          "reliability": ["reliable", "caution"], "recorded": [24, 20], "missing": [1, 4], "trailingMissing": [0, 1]
        },
        "series": {
          "current":  { "start": "2027-01", "method": ["wma3", "mean"], "tier": ["tested", "limited"],
                        "confidence": ["Medium", "Low"], "testedError": [0.12, 0.31],
                        "values": [[12 values], [12 values]], "lo80": [[...], [...]], "hi80": [[...], [...]] },
          "shadow":   { "start": "2027-01", "method": [...], "tier": [...], "confidence": [...],
                        "testedLeadTimeError": [...], "values": [...], "lo80": [...], "hi80": [...] },
          "customer": { "start": "2027-01", "values": [[12 values], null] }
        },
        "inventory": { "shadow": { "ss": [...], "rop": [...], "leadTimeDays": [...], "leadTimeSpread": [...],
                                   "ltReliability": [...] } }
      } ],
      "evaluations": {
        "evaluationId": [...], "snapshotId": [...], "snapshotHash": [...], "product": [...], "month": [...],
        "horizon": [...], "series": ["current|shadow|customer", ...], "forecast": [...], "actual": [...],
        "status": ["recorded|missing|excluded", ...], "actualSourceFp": [...], "evaluatedAt": [...],
        "evaluator": [...], "supersedes": [...], "supersededBy": [...], "reason": [...]
      },
      "archive": [ {
        "snapshotId": "...", "originalHash": "<the snapshot's contentHash at creation>",
        "identity": { "...": "copied unchanged" }, "createdAt": "...", "archivedAt": "...",
        "kept": { "products": [...], "segment": [...], "profileAlgorithm": "...",
                  "series": { "current": { "method": [...], "tier": [...], "evaluated": { "<month>|<h>": [...] } },
                              "shadow": { "...": "same" }, "customer": { "evaluated": { "...": "..." } } } },
        "dropped": ["lo80", "hi80", "inventory", "unevaluated horizons"],
        "archiveHash": "<sha256 of this archive record without archiveHash>"
      } ]
    }
  }
}
```

## 4. Rules

1. **Dataset and product identity.** Dataset: the existing dataset fingerprint (product, material and supplier
   identifiers). Product: its identifier; renames are irrelevant.
2. **Snapshot identity.** `snapshotId` is the hash of the whole `identity` block: dataset, boundary, a fingerprint of every
   input sheet the calculations read, the duplicate decisions applied, the blank-month answer and overrides, every
   calculation setting (all CFG keys in full, including the service level), the engine build, the method sets, the profile
   algorithm, the lead-time estimator version and the replay seed. Any change to any of these is a different snapshot. The
   settings are stored in full, not only as a hash, so a result can always be explained.
3. **Creation date and data cut-off.** `createdAt` is when the snapshot was made; `boundary` is the last month in the data
   and defines what was known. Evaluation always uses the boundary, never the creation time.
4. **Horizon and values.** 12 monthly values from `start` (boundary + 1), with the 80 % range for SCIE's series.
5. **Method and version.** Per-product `method`; `methodSets` versions the whole forecasting logic; `profileAlgorithm`
   versions the profiler; `leadTimeEstimator` versions the lead-time spread calculation.
6. **Actual demand.** Taken from a later upload's demand history (the source of truth); not copied into snapshots. A
   missing month is never scored as zero, unless the customer's blank-month answer for that product says blanks mean zero;
   the evaluation then records status `recorded` with reason `blank treated as zero by customer answer`.
7. **Evaluation audit trail.** Evaluations are append-only. Each record carries the forecast value used, the actual, the
   snapshot and its hash, the fingerprint of the workbook that supplied the actual (`actualSourceFp`), the time, and the
   evaluator version. When a later upload corrects an actual, or an evaluator version changes a result, a **new** record is
   appended with `supersedes` pointing to the original, and the original's `supersededBy` is filled; nothing is overwritten
   or deleted. Reports use the latest non-superseded records and can always show the originals and why they changed.
8. **Repeated uploads.** An identical `identity` produces no new snapshot (`lastSeen` updated). The same boundary with any
   different identity element (for example a corrected file) produces a new snapshot with `revisionOf`. For accuracy, the
   **earliest** snapshot for each boundary and method set is used, so later corrections cannot flatter accuracy; later
   revisions are reported separately.
9. **Like-for-like comparison and minimum sample.** Current, shadow and customer series are compared only on the same
   products, demand periods and evaluation months where all of them and the actual exist. A customer-versus-SCIE (or
   shadow-versus-current) comparison is reported only with at least **10 products in the same category** (segment as
   recorded, rule 10) and at least **3 overlapping evaluated months** with comparable forecasts and actuals; otherwise the
   report says "insufficient data" with no number and no value-added claim. A single upload is never presented as evidence
   that SCIE adds value. Reported results carry their uncertainty interval.
10. **Profile at forecast time.** Evaluations are grouped by the segment recorded in the snapshot, not the current segment.
11. **Profile-algorithm changes.** Results under different `profileAlgorithm` versions are not compared directly. The only
    accepted like-for-like method: re-profile every compared snapshot with the same algorithm, using the newer workbook's
    history cut at each snapshot's boundary; the report states that this was done. Otherwise results are reported per
    version. Classification changes must never appear as forecasting gains.
12. **Integrity and hashing.** Hashes are SHA-256 over canonical JSON (keys sorted, numbers as written, UTF-8).
    `contentHash` is computed once at creation and never recomputed or replaced. On import, every full snapshot's
    `contentHash` and every archive record's `archiveHash` is verified; a mismatch marks the record "unverified" and
    excludes it, and every evaluation pointing to it, from reports (the records are kept and listed). The importer also
    validates format, version and array lengths, and ignores malformed entries. Values are rounded to 2 decimal places
    before hashing.
13. **Size, compression, performance.** Gzip via the browser's `CompressionStream`/`DecompressionStream` in the screen
    layer (asynchronous; the engine stays synchronous); import detects gzip from the file's first bytes and also accepts
    plain JSON; browsers without gzip export plain JSON with a note. Sizes measured from this layout in a scratch run
    (sandbox, Node; estimates, not established facts): 50 products × 12 snapshots ≈ 0.4 MB raw / 0.13 MB gzip; 200 ≈ 1.6 /
    0.5 MB; 5,000 ≈ 40 / 12 MB (the earlier per-product-object layout measured 94 / 18 MB). Phase 2 tests (mandatory):
    files of 50, 200 and 5,000 products × 1 and 12 snapshots; export and import time, peak memory, malformed-file
    validation; desktop Chrome and a low-powered device (the owner's Android phone and the modest Windows laptop).
    Limits: 50–200 products, import and export ≤ 2 s each; 5,000 × 12, import ≤ 15 s with no crash or out-of-memory on the
    phone. If the phone test fails, the history is split into one file per year (same fields).
14. **Retention and archive.** The most recent 12 boundaries are kept in full. An older snapshot is not deleted: it becomes
    an archive record that keeps the identity block unchanged, `originalHash` (its creation `contentHash`), and exactly what
    reproduces its recorded evaluations (per product: method, tier, segment, profile algorithm and the forecast values for
    the evaluated months and horizons); ranges, inventory and unevaluated horizons are dropped and listed in `dropped`. The
    record gets its own `archiveHash`. Evaluations are never deleted and keep `snapshotId` and `snapshotHash`, which match
    the archive's `snapshotId` and `originalHash`, so every result stays traceable. Before any archiving the customer is
    offered a download of the full, unpruned file; with that file, `originalHash` lets anyone verify that the archive came
    from the original. Any further reduction needs the owner's approval first.
15. **Changed datasets.** A new dataset identifier starts a new history. Products may be compared across dataset
    identifiers only after the customer confirms it is the same business, and only for matching product identifiers.
