# Platform test baseline 3: approval record

Owner approval, 21 December 2026: "I approve the new monitor-refunds suite (10/10), provided you preserve its current assertions and test coverage."

| | Suites | Checks |
| --- | --- | --- |
| Baseline 2 (tag `platform-tests-approved-2`, commit 217460d) | 33 | 786 |
| Added: monitor-refunds (SCIE Monitor refund policy: refund in full and end, partial goodwill refund) | 1 | 10 |
| **Baseline 3 (tag `platform-tests-approved-3`, on the commit that adds this file)** | **34** | **796** |

- monitor-refunds is added exactly as it passed in CI on commit 3058825 (10/10). Its assertions are unchanged.
- No other suite changes. Tags `platform-tests-approved-1` and `-2` stay on GitHub for the record.
- Before the tag exists, CI reports every suite as PENDING. After it exists, the guard and counts come from the tag.
