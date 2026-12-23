# Platform test baseline 4: approval record

Owner approval, 23 December 2026: "I approve the Stripe-only changes as the next baseline extension, using the existing evidence of 801 passing local checks and the staging journey results."

| | Suites | Checks |
| --- | --- | --- |
| Baseline 3 (tag `platform-tests-approved-3`, commit 468255d) | 34 | 796 |
| Stripe only: api.test.mjs +2 (P2a, W10b2), report.test.mjs +3 (L1–L3); changed checks listed in `BASELINE-EXTENSION-3.md` | – | +5 |
| Added: capacity.test.mjs (database capacity warning at 70% and 90%, kept as the owner asked on 22 Dec 2026), unchanged as it passed 20/20 | 1 | 20 |
| **Baseline 4 (tag `platform-tests-approved-4`, on the commit that adds this file)** | **35** | **821** |

## Evidence

- **Locally (23 Dec 2026):** all 34 suites passed with 801 checks, and capacity passed 20/20.
- **CI:** run 51209394313 (commit 76dc2b0) reported 0 failed, with api and report PENDING above the approved counts.
- **Staging:** customer journey run 51209394317 passed 22/22 on the Stripe-only build e3cdf6c.

## What does not change

- No assertion was weakened, and no count was lowered.
- Tags `platform-tests-approved-1` to `-3` stay on GitHub for the record.
- Until the tag exists, CI reports every suite as PENDING. Once it exists, the guard and the counts come from the tag.
