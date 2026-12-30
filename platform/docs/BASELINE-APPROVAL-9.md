# Platform test baseline 9: proposed for the owner's approval (30 Dec 2026)

Baseline 9 covers two pieces of approved work: the guest demonstrations and vouchers, and the complete customer results
("SCIE customer portal: what to expose, and to whom", approved 30 Dec 2026).

| | Suites | Checks |
| --- | --- | --- |
| Baseline 8 (tag `platform-tests-approved-8`) | 37 | 917 |
| demo.test.mjs (new suite) | +1 | +24 |
| results-access.test.mjs (new suite) | +1 | +11 |
| monitor-billing.test.mjs: M4b added | | +1 (33 → 34) |
| quotes.test.mjs: QT18 added | | +1 (17 → 18) |
| report.test.mjs: RS3 updated to the approved access model | | 0 (74) |
| **Proposed baseline 9 (tag `platform-tests-approved-9`)** | **39** | **954** |

## What the new and changed checks verify

**demo.test.mjs (24):** guest accounts and vouchers exist only on staging and are created by the owner. Passwords and codes are
shown once. Payment is still required without a voucher, and wrong, expired, withdrawn and used-up vouchers are refused. A voucher
pays £0 as a test order that never counts as revenue. Reset, expiry, revocation and isolation work. D5b: a SCIE Monitor voucher is
refused before a Diagnostic and is not used up.

**results-access.test.mjs (11)**, end to end with SCIE on fictional data:

| Check | What it verifies |
| --- | --- |
| RA0 | Four assessments build |
| RA1–RA2 | Each package gets exactly its areas |
| RA3 | Results are complete: every item, no display limit |
| RA4 | The Excel results hold the complete engine workbook for the package |
| RA5 | A Stock package never receives manufacturing results or material codes, even from manufacturing data with "products only" unticked: not in its results pages, its Excel file or its PDF report, which says the materials were set aside. The same data as a Manufacturing Diagnostic keeps its materials and production section |
| RA6 | The free Health Check is refused every paid area and gets counts only |
| RA7 | Another business, or nobody signed in, gets nothing |
| RA8 | No owner-only information is sent |
| RA9 | A 1,500-product business works end to end |
| RA10 | The retention date is shown, and a single reminder is sent 30 days before deletion |

**monitor-billing.test.mjs, M4b:** SCIE Monitor cannot be bought before a SCIE Diagnostic.

**quotes.test.mjs, QT18:** a Quarterly Stock Review is quoted, agreed and paid through Stripe, and the payment gives one review.

**report.test.mjs, RS3:** the Health Check's locked areas now include "Your data", as approved. The check is otherwise unchanged,
including that none of the locked areas' data is sent.

No check was removed or weakened. Every other suite's count is unchanged. Until the owner creates the tag, the guard shows every
suite as PENDING.
