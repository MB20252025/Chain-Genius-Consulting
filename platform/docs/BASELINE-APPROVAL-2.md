# Platform test baseline 2: approval record

Owner approval, 21 December 2026 (in conversation): "approve monitor-billing (33), journey (33) and alternatives-review (14), provided their existing CI results and contents are preserved and the approved baseline is updated transparently."

## What baseline 2 is

| | Suites | Checks |
| --- | --- | --- |
| Baseline 1 (tag `platform-tests-approved-1`, commit a9d70ce) | 30 | 706 |
| Added: alternatives-review | 1 | 14 |
| Added: journey | 1 | 33 |
| Added: monitor-billing | 1 | 33 |
| **Baseline 2 (tag `platform-tests-approved-2`, on the commit that adds this file)** | **33** | **786** |

The three suites are added exactly as they ran in CI on 20 December 2026 (latest green platform run: 91eb37e and later). Their contents were not changed for the approval.

## Changes to approved suites included in baseline 2 (already reported, kept as agreed)

- **stripe-connect (9):** SC5-SC7 and SC9 test linking existing Stripe prices instead of the removed automatic creation (owner decision 20 Dec 2026). The count is unchanged and no assertion was weakened. See BASELINE-EXTENSION-2.md.
- **browser (53):** one wait added after `goBack()` (a pre-existing timing race). No assertion changed.
- **upgrade (36):** unchanged. The product wording was corrected instead.

## How it is protected

- `tests/accepted-results.json` names `approvedTag: platform-tests-approved-2`.
- Once the owner creates that tag on this commit, CI takes the guard and the approved counts from the tag. A suite removed, a count lowered or a check failing then fails CI.
- Before the tag exists, CI reports every suite as PENDING (nothing fails, nothing is approved). Baseline 1 stays on GitHub as tag `platform-tests-approved-1` for the record.
