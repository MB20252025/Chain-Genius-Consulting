# Platform test baseline 4: approval record

Owner approval, 23 December 2026: "I approve the Stripe-only changes as the next baseline extension, using the existing evidence of 801 passing local checks and the staging journey results."

| | Suites | Checks |
| --- | --- | --- |
| Baseline 3 (tag `platform-tests-approved-3`, commit 468255d) | 34 | 796 |
| Stripe only: api.test.mjs +2 (P2a, W10b2), report.test.mjs +3 (L1–L3); changed checks listed in `BASELINE-EXTENSION-3.md` | – | +5 |
| Added: quotes.test.mjs (quoted work agreed and paid through Stripe; owner decision 23 Dec 2026, "implement an appropriate Stripe payment route for quoted work"), 17/17 | 1 | 17 |
| Added: capacity.test.mjs (database capacity warning at 70% and 90%, kept as the owner asked on 22 Dec 2026), unchanged as it passed 20/20 | 1 | 20 |
| **Baseline 4 (tag `platform-tests-approved-4`, on the switching commit named in the owner's tag instructions)** | **36** | **838** |

## Evidence

- **Locally (23 Dec 2026):** all 34 suites passed with 801 checks, and capacity passed 20/20.
- **CI:** run 51209394313 (commit 76dc2b0) reported 0 failed, with api and report PENDING above the approved counts.
- **Staging:** customer journey run 51209394317 passed 22/22 on the Stripe-only build e3cdf6c.

## Also in this baseline (same count, wording changed by the owner's 23 Dec decision to keep the full offering)

- monitor-billing **M4**: "the Stock Quarterly Review is retired" becomes "both Quarterly Reviews stay offered".
- monitor-billing **M6**: "the retired Quarterly Review cannot be bought" becomes "the Quarterly Review can still be bought (its checkout opens)": a positive check, not merely the absence of a refusal.
- Test plumbing: one step now picks the Monitor order by product instead of "the newest order". This is not an assertion.
- Evidence: monitor-billing 33/33, quotes 17/17. static 11, browser 53, upgrade 36, automation 56 and journey 33 still pass after the wording changes (23 Dec 2026).

## Correction before tagging (23 Dec 2026)

- The first candidate commit, 6e8e62a, failed in CI. The runner's suite list (`tests/run.mjs`) did not yet include capacity and quotes, so CI reported "has an expected result but the runner no longer runs it". Both suites are now in the list.
- The tag goes on the commit whose CI run executed all 36 suites: see the owner's tag instructions.

## What does not change

- No assertion was weakened, and no count was lowered.
- Tags `platform-tests-approved-1` to `-3` stay on GitHub for the record.
- Until the tag exists, CI reports every suite as PENDING. Once it exists, the guard and the counts come from the tag.
