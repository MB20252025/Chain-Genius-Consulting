# Forecast-history specification, amendment H1: scoring months after the last recorded row

**Status:** approved by the owner on 30 Nov 2026 (Round 8, item 1), together with roadmap amendment A2. `FORECAST_HISTORY_SPEC.md`
stays frozen and **unchanged** (SHA-256 `ef9b3ab1…`, as in `CHECKSUMS.sha256`); its rule 6 wording is kept as the historical
record. The draft is kept at `phase2/proposals/FORECAST_HISTORY_SPEC-AMENDMENT-H1-DRAFT.md`. The only changes from it are this
status paragraph and the closing section.

The three cases (zero, missing between recorded rows, missing after the last recorded row) are defined in roadmap amendment A2.

## Rule 6 (actual demand)

**Frozen text (historical baseline):**

> 6. **Actual demand.** Taken from a later upload's demand history (the source of truth); not copied into snapshots. A missing
> month is never scored as zero, unless the customer's blank-month answer for that product says blanks mean zero; the evaluation
> then records status `recorded` with reason `blank treated as zero by customer answer`.

**H1 reading:**

> 6. **Actual demand.** Taken from a later upload's demand history (the source of truth); not copied into snapshots. A recorded 0
> is scored as 0. A missing month is never scored as zero, with one exception: a missing month **between the product's recorded
> months** (after its first month with demand and before its last recorded month), where the customer's blank-month answer for
> that product says blanks mean zero. The evaluation then records status `recorded` with reason `blank treated as zero by customer
> answer`. A month **after the product's last recorded month** is always recorded as `missing`, whatever the answer. If a later
> upload brings rows for later months, so that the month now lies between recorded months, a new record supersedes the `missing`
> one under rule 7 (with the reason recorded); the original is kept.

## Rule 3 of the format (`profile.trailingMissing`)

No wording change. Under H1 the stored count of months after the last recorded month is the same under every blank-month answer.
Before H1, a "blanks mean zero" answer made it 0.

## Historical records

**Evaluation records already written under the frozen rule are not rewritten.**
- A month that was scored 0 by the answer, and that H1 would now record as `missing`, is changed only by the normal rule 7
  mechanism: a later evaluation appends a superseding record, with the reason `actual changed in a later upload` and the evaluator
  version.
- Capture is preview-only, and I know of no history collected from a customer. Any history file you have saved yourself stays
  as it is until it is evaluated again, and then only by appending records.

## Evidence

`tests/test-stage3c-missing-data.js` part 8:
- under "zero", a month after the last recorded month is `missing`;
- after rows resume, it is scored 0 and supersedes the `missing` record;
- without the answer it stays `missing`.

`tests/test-stage3c-history.js` 39/39 is unchanged: its blank month lies between recorded months.

## Implementation

Implemented in `js/engine/engine-api.js` (`hEvaluate`, Round 6); tested by `tests/test-stage3c-missing-data.js` part 8 (registered
30 Nov 2026). History V2 (`FORECAST_HISTORY_SPEC_V2.md`) applies H1 unchanged.
