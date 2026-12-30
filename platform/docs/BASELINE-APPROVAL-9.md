# Platform test baseline 9: proposed for the owner's approval (30 Dec 2026)

| | Suites | Checks |
| --- | --- | --- |
| Baseline 8 (tag `platform-tests-approved-8`) | 37 | 917 |
| demo.test.mjs (new suite) | +1 | +23 |
| **Proposed baseline 9 (tag `platform-tests-approved-9`, on the commit that names it)** | **38** | **940** |

## The new suite: guest demonstrations and demonstration vouchers (owner brief 30 Dec 2026)

| Checks | What they verify |
| --- | --- |
| D1–D3 | Guest accounts are created only by the owner, only where demonstrations are switched on (staging), and their passwords and voucher codes are shown once and never stored readably |
| D4–D5 | A guest sees which experience it is in (ready-made or fresh journey); guests cannot invite team members or change their own password |
| D6–D10 | Without a voucher, payment is still required; unknown, wrong-package, expired and withdrawn vouchers are refused |
| D11–D15 | A valid voucher pays £0 as a recorded test order (never revenue), the case is sent, SCIE builds, the owner releases, and the results are visible; a used-up voucher is refused |
| D16–D17 | A SCIE Monitor voucher starts a demonstration subscription with this month's refresh only; switching plan through Stripe is refused for it |
| D18–D21 | Saving a ready-made demonstration, resetting a guest (restores it, touches no other account), resetting a fresh-journey guest (empties it only) |
| D22 | Expiry, extension, revoke and restore of a guest; a new password ends existing sessions |
| D23 | Business statistics are unchanged by any demonstration; demonstrations switch off whenever a live Stripe key is present |

No existing check was removed, weakened or changed. Every other suite's count is unchanged (focused runs on 30 Dec 2026: api 163, report 74, upgrade 38, showcase 26, journey 33, monitor-billing 33, monitor-refunds 10, quotes 17, test-centre 44, static 11, links 18, site 8, services 7, staging 5, browser 53).
Until the owner creates the tag, the guard shows every suite as PENDING.
