# Intelligence Network — History V2 role for findings (design only)

Stage 1 deliverable: a design, not an implementation. Nothing in History V2 is changed. The owner's condition (5 Dec 2026):
History V2's persistence structure is **not** extended until compatibility with Tag-10 has been demonstrated by a dedicated test.

## Purpose

Compare successive uploads of the same dataset and classify each finding as new, improved, deteriorated, unchanged, resolved or
no longer assessable.

## What comparison needs

| Need | Source |
|---|---|
| Dataset identity | `r.dsId`, the existing history dataset key. Only uploads of one dataset are compared |
| Upload identity | the snapshot `identity` from `hSnapshot()` (`js/engine/engine-api.js`): per-sheet `inputFp`, `snapshotId`. Same `snapshotId` = same upload, nothing to compare |
| Finding identity | the Stage 1 id: finder code + subject type + subject id. Never values |
| Evidence fingerprint (new) | hash of severity, act-by bucket, exposure rounded to £100, conclusion confidence, timing flag |
| Finder version (new) | `rule.version` and the layer version; if they differ between uploads the comparison is labelled "rules changed" and makes no improved or worse claims |

## Classification (previous upload P → current upload C)

| Class | Rule |
|---|---|
| New | in C, not in P, and the subject was assessable in P |
| Deteriorated | severity up, or act-by more than 7 days earlier |
| Improved | severity down, or act-by more than 7 days later |
| Unchanged | same severity and act-by bucket (exposure changes are reported, not classed) |
| Resolved | in P, not in C, and the subject is present and assessable in C |
| No longer assessable | in P, not in C, and the subject is missing or its severity is null in C. **Never reported as resolved** |
| Source changed | a relevant sheet fingerprint changed and a needed column disappeared: no class, reason shown |

## Storage it would need

History stores forecasts, signals and statuses, not findings, so a previous upload's findings cannot be rebuilt. Proposed: an
additive block `v2.findings` (`hv2-findings-1`), one entry per upload. It would hold ids, codes, severity, act-by bucket,
evidence hash, finder version and its own hash; no free text and no £ beyond the rounded figure (spec V2 principles 1, 2, 6).
It would be recorded only by an explicit call (as `recordSignals`); `capture()` would be unchanged.

## Compatibility: unproven

On reading the code, `hVerify2()` checks only `signals` and `statusEvents`, so a Tag-10 reader appears to ignore an extra
block, and `toV1()` drops all of `v2`. This is **not yet demonstrated**. Before anything is built, a dedicated test must load a
file carrying the extra block with the Tag-10 engine and show:

- it loads;
- it verifies as before;
- `toV1()` recovery still matches `migration.v1CanonicalHash`;
- a later save does not lose the block.

If any of these fails, the change becomes a format version change with its own approval.

## Stage

Implementation no earlier than Stage 4, under its own spec amendment, approval and tag.
