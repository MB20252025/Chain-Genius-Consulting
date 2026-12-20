# Platform test baseline: extension 1 (proposal, not approved)

20 December 2026. Prepared for the owner's decision. Nothing here changes the approved baseline.

## The approved baseline stays as it is

- Tag `platform-tests-approved-1` on commit `a9d70cef576a92b65c467b12fa2b9db39e17336e` (created by the owner).
- 30 suites, 706 checks, as approved by the owner on 20 Dec 2026.
- `tests/accepted-results.json` keeps `approvedTag: platform-tests-approved-1`. The CI guard (`tests/check-baseline.mjs`) compares every run against the version of that file at the tag. The two suites below are not in that version, so the guard reports them as PENDING, and they cannot change the approved baseline's counts.

## The extension: two suites added after the approval

| Suite | Checks | What it protects |
|---|---|---|
| `tests/journey.test.mjs` | 33 | The whole customer journey with a fictional garden centre: registration and email confirmation, the Free Health Check (upload, matching, report, release), the upgrade without re-uploading, the price shown, sending is refused without agreeing to the invoice, the report is held until the owner records the payment, then released; messages, account and billing, owner notifications, phone-width screens. |
| `tests/alternatives-review.test.mjs` | 14 | The consultant's alternative-supplier review: the customer's own column is picked up by the matching; the case page lists what the analysis saw (listed, previous, verified, not usable); an approval needs a reason; a supplier the customer marks inactive or not approved, or one not in the supplier list, cannot be approved; an often-late supplier needs a written reason; only the consultant can approve; the effect appears after a rebuild; withdrawal; the audit trail; what the customer sees. No change to reorder calculations. |

Together: 2 suites, 47 checks. With the approved baseline, that makes 32 suites and 753 checks, which is what passed in CI on commit f1eabf9.

## Review

- Both suites use fictional data only, and they test what the code does (requests and rendered screens), not its source text.
- They exercise the payment rule and the alternative-supplier approval process, which the owner has asked for, through the same routes the live portal uses.
- Neither suite changes an approved calculation or an approved expected result.
- Conclusion: both are sound and worth adding as a documented extension.

## If the owner approves

1. A switching commit: `approvedTag` becomes `platform-tests-approved-2`, the two suites are recorded with their counts, and this page is marked approved. The CI workflow is not changed.
2. The owner creates the tag `platform-tests-approved-2` on that exact commit, the same way as the first tag.
3. Platform CI is rerun. The guard should then report 32 suites with none PENDING.

Until then, CI keeps running the two suites, and they keep being reported separately from the approved baseline.
