# Platform test baseline 7: proposed for the owner's approval (28 Dec 2026)

| | Suites | Checks |
| --- | --- | --- |
| Baseline 6 (tag `platform-tests-approved-6`, commit 4a0a387) | 37 | 898 |
| report.test.mjs 58 → 71 (+13) | – | +13 |
| upgrade.test.mjs 37 → 38 (+1) | – | +1 |
| **Proposed baseline 7 (tag `platform-tests-approved-7`, on the switching commit that names it)** | **37** | **912** |

## The 14 added checks

| Check | What it verifies |
| --- | --- |
| SI1 | Supplier behaviour and arrival risk run on a real build and reach the owner only: not in the customer's case data or PDF |
| RQ1 | Report-quality scoring rules (strong versus weak evidence; parts without data are left out and named) |
| RQ2 | A real build carries the internal quality score, owner only |
| SF1 | An oversized build summary is trimmed and stays valid JSON (it used to be cut, which could store invalid JSON) |
| M-P1, M-P2 | Monitor stock position (compared only on the same basis) and "Needs attention next" |
| M-P3, M-P3b | Supplier trend across reports (owner only); reports from the same stock date count once (found on staging) |
| M-P4 | A business with no findings in either report still gets "Since your last report" with its stock position (found on staging) |
| M-E6, M-E7, M-E8 | A real Monitor refresh shows the stock position and the approved dead-stock section; demand trends stay owner-only and claim no change with the same months |
| P37b | Materials arrival risk on the real 2,500-item manufacturer build: owner only, no money figures |
| U6c | The free Health Check never carries the dead-stock section |

## Changed checks (the count stays the same)

**report M-C3**

- **Before:** "no findings either time adds no section".
- **Now:** says so plainly, with no findings table.
- **Why:** this is the corrected behaviour of the approved Monitor stock-position comparison. Staging showed a healthy business getting no comparison at all.
- **Still checked:** the "unchanged month" half is unchanged, and the absence of a findings table is checked positively.

**browser B18**

- **What changed:** before saving, the example's matching now accepts SCIE's offer to read the text dates (30/11/2026) day first. This is a step, not an assertion; the count stays 53.
- **Why:** under the approved stock-date correction, an unread stock date is no longer saved silently. Before the correction, saving completed with a stock date of 1 Jan 1970.

## Nothing weakened

- No check was removed and no approved count was lowered: a comparison of every check against tag 6 shows only additions, plus the change to M-C3.
- Every other suite passes at its approved count.
- CI evidence: run 52331992356 on 8bdace1, checked against tag 6.
