# Platform test baseline 5: approval record

Owner approval, 28 December 2026: tag the platform suites once the exact results and counts are verified, both CI suites pass, and the tests represent the intended baseline. No failed, pending or unverified results.

| | Suites | Checks |
| --- | --- | --- |
| Baseline 4 (tag `platform-tests-approved-4`, commit 155e741) | 36 | 838 |
| report.test.mjs 43 → 58 (+15): reports flow without forced page breaks, Health Check closing page, Monitor "Since your last report" and full end-to-end build (M-C, M-E1–E5), report history, shadow indicators and supplier scorecard shown to the owner only and never in customer reports (P20c–e), and the approved dead-stock release (DS1–DS2) | – | +15 |
| upgrade.test.mjs 36 → 37 (+1): a Test Centre Monitor can never be set to renew | – | +1 |
| Added: test-centre.test.mjs, 44/44 (owner-only £1 live tests through the real journey; owner decision 27 Dec 2026, "Build it as designed") | 1 | 44 |
| **Baseline 5 (tag `platform-tests-approved-5`, on the switching commit that names it)** | **37** | **898** |

## Evidence

- CI run 52283005528 (commit 543cf8e) passed: 0 failed. report, upgrade and test-centre were PENDING at exactly the counts above, and every other suite matched its approved count.
- Locally (28 Dec 2026): report 58/58, browser 53/53.

## What does not change

- No assertion was weakened, and no count was lowered.
- Tags `platform-tests-approved-1` to `-4` stay where they are.
