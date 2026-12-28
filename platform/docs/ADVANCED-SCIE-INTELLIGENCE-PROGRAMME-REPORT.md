# Advanced SCIE Intelligence, Supplier Behaviour & Business Excellence Programme: report

Updated 28 December 2026 (second phase). Production was not touched.

- **Branches:** `development/v0.7` is at the tag-ready switching commit 4a0a387. `development/v0.7-next` holds everything after it.
- **Status words used throughout:**
  - **customer-facing:** shown in reports customers receive;
  - **internal:** owner case page only;
  - **designed only:** not built;
  - **unavailable:** the data is not collected.

## Latest update: baselines 22 and 7 approved and verified (28 Dec 2026, 19:10)

### Tags

Both published by the owner as pre-releases (verified with `git ls-remote` and the GitHub releases API).

| Tag | Points to | Target | Contents |
| --- | --- | --- | --- |
| `v0.7-tests-approved-22` | `9f77612` | `development/v0.7` | Names itself; 118 registry entries |
| `platform-tests-approved-7` | `9f77612` | `development/v0.7` | 37 suites, 912 checks |

### Final CI on `9f77612`

The runs were re-run after the tags were published.

| Workflow | Run | Result |
| --- | --- | --- |
| SCIE | 52340577896 | Guard 12/12 against tag 22, "no weakening"; fast tier PASS 85, FAIL 0, ERROR 0, BLOCKED 0, REDUCED 0; nothing pending |
| Platform | 52340577712 | Baseline 7; 37 suites, 912 checks, every one at its approved count; 0 failed, 0 pending |

- **Warnings, none from the tests:** GitHub's Node 20 → 24 notice for its own actions; Node deprecation notices from third-party test libraries.
- **Not run in development CI:** the SCIE full tier, which runs only on schedule from `main`. Its registry records 0 BLOCKED and 0 REDUCED.

**Branches:** `development/v0.7` = `development/v0.7-next` = `9f77612`, plus this record. `main` = `e9c4acb`. Production: deploy #37, unchanged.

## Latest update: baselines proposed for approval (28 Dec 2026, 16:40)

### Final verified evidence

| | Run | Result |
| --- | --- | --- |
| SCIE CI on `8bdace1` | 52331992419 | Guard 12/12 against tag 21 ("no weakening against the approved baseline"); fast tier 85 passed, 0 failed, 0 errors |
| Platform CI on `8bdace1` | 52331992356 | Checked against baseline 6: 35 suites at their approved counts, report and upgrade pending, 0 failed |
| Staging journey, final code | 52330335197 | 27/27 |
| Branches | – | `development/v0.7` = `development/v0.7-next`; working tree clean; byte-guarded files unchanged since tag 21 |

### Proposed baselines

The exact tag names, commit and counts are in the owner's approval request.

- **SCIE, Tag-22:**
  - new: stock-date 20, arrival-risk 21, supplier-behaviour 21, connected 6, demand-trend 17;
  - raised: insights 25 → 29, static 47 → 50;
  - registry: 113 → 118 entries.
  - Details: `tests/V07-TEST-RECORD.md`, "Tag-22 contents".
- **Platform baseline 7:** 898 → 912 checks.
  - report +13, upgrade +1;
  - one changed check (M-C3) and one added browser step (B18).
  - Details: `BASELINE-APPROVAL-7.md`.
- **Nothing removed or lowered.** Every check was compared against tags 21 and 6.

## Latest update: integration and staging complete (28 Dec 2026, 15:00–16:30)

### Baselines

| Tag | Commit | Notes |
| --- | --- | --- |
| `v0.7-tests-approved-21` | `2bc92b5` | Its own files name it, so it is self-consistent. This is the SCIE baseline. |
| `platform-tests-approved-6` | `4a0a387` | Platform baseline. |
| 19, 5 | `main` | Superseded and unused. |
| 20 | `4a0a387` | Superseded and unused. |

The only remaining references to tags 19, 5 and 20 are in the written records.

### CI and integration

| Step | Commit | Result |
| --- | --- | --- |
| SCIE CI before integration | `2bc92b5` (run 52312833498, re-run) | Guard 12/12 against tag 21; fast tier 80 passed, 0 failed, 0 errors |
| Platform CI before integration | `2bc92b5` (run 52312833485) | Baseline 6; 0 failed, 0 pending |
| Integration | `development/v0.7` `2bc92b5` → `9b9b1a7` | Plain fast-forward push, 19 commits, nothing rewritten or force-pushed |
| CI after integration | `9b9b1a7` | SCIE 85 passed (7 PENDING); platform 0 failed, 2 pending |
| CI on final code | `da5997f` (runs 52328250989 and 52328251063); also green on `402e039` (staging request files only) | Details below |

**CI on the final code:**

- **SCIE:** guard 12/12 against tag 21; PASS 85, FAIL 0, ERROR 0.
- **SCIE PENDING:**
  - new: arrival-risk 21, connected 6, demand-trend 17, stock-date 20, supplier-behaviour 21;
  - raised: insights 25 → 29, static 47 → 50.
- **Platform:** checked against baseline 6; 0 failed. Pending: report 71 (approved 58) and upgrade 38 (approved 37).

### Staging

Recorded in full in `STAGING-EXERCISE-AND-LAUNCH-ASSESSMENT.md`.

- **Journey run 12**, on the final code (deploy 2a9bbdf, version 754be60c), passed 27/27 (run 52330335197). Run 11, before the last fix, also passed 27/27. It covers the customer journey J1–J19, plus I1–I5 for deployed code, dead stock, owner-only separation and Monitor.
- **Defects found by staging, all fixed:**
  1. A Monitor refresh for a business with no findings showed no comparison (customer-facing; M-C3 changed, M-P4 added).
  2. Seasonal dips were counted as "declining" (internal; DT17).
  3. Repeated reports of the same data were counted as repeated evidence in supplier trends (internal; M-P3b).

### Customer-facing versus internal: unchanged

- **Customer-facing:**
  - stock-date correction;
  - Monitor stock position, including businesses with no findings;
  - "Needs attention next";
  - dead stock (Diagnostic and Monitor only).
- **Internal:** everything else.

### First customer

Ready for a first customer on consultant review. The remaining gates are yours: next baselines, production deployment, live payments. See the assessment document.

## Latest update: baseline tags (28 Dec 2026, 14:15–14:45)

### Tags verified

Checked with `git ls-remote` and the GitHub releases API.

| Tag | Points to | Release target | Pre-release |
| --- | --- | --- | --- |
| `v0.7-tests-approved-20` | `4a0a387` | `development/v0.7` | yes |
| `platform-tests-approved-6` | `4a0a387` | `development/v0.7` | yes |

Tags 19 and 5 remain on `e9c4acb` (`main`), unused. GitHub would not let them be deleted.

### Platform: done

- `platform/tests/accepted-results.json` now names `platform-tests-approved-6`.
- Platform CI on `2bc92b5` (run 52312833485) passed: "Approved baseline: tag platform-tests-approved-6", 0 failed, 0 pending.

### SCIE: one more tag needed

- The SCIE guard (`check-control.js`) requires its own files and `v07-tests.yml` to be byte-identical to the approved tag's copies. Inside tag 20 those files still name tag 19, so tag 20 cannot be the SCIE baseline whichever name the guard uses.
- **Switching commit `2bc92b5`** on `development/v0.7` names `v0.7-tests-approved-21`. It changes no test, count or checksum.
- SCIE CI on `2bc92b5` (run 52312833498) stopped at the guard: "couldn't find remote ref refs/tags/v0.7-tests-approved-21". This is expected until the tag exists.

### Integration prepared, not done

- `development/v0.7-next` has merged `2bc92b5` (merge `ae6a1ec`). Every earlier commit is kept and nothing was force-pushed.
- The one conflict was in the test record, where both sections were kept.
- The byte-guarded files at `ae6a1ec` are identical to `2bc92b5`.
- Once tag 21 exists on `2bc92b5`, `development/v0.7` can fast-forward to `ae6a1ec`.

**Owner step:** publish `v0.7-tests-approved-21` with the target set to `development/v0.7` (head `2bc92b5`).

## Latest update: third phase (28 Dec 2026, afternoon)

### Baseline tags: published on the wrong commit; not integrated

Both tags point to `e9c4acb`, the head of `main` (the PR #3 merge), not the switching commit `4a0a387`:

- `v0.7-tests-approved-19` → `e9c4acb`
- `platform-tests-approved-5` → `e9c4acb`

Checked with `git ls-remote --tags origin` at 13:20 and again at 13:55.

- `main` does not contain the SCIE test framework. The fast tier's check-control confirms it: "path 'applications/…' does not exist in v0.7-tests-approved-19".
- As instructed, I have not integrated, moved or recreated the tags.
- I sent you the fix: delete both releases and both tags, then recreate each with the target set to branch `development/v0.7`, whose head is still exactly `4a0a387`.
- `development/v0.7` remains at `4a0a387`.

### Implemented this phase

All on `development/v0.7-next`, all internal (owner case page only) unless marked otherwise.

| Commit | What | Status | Tests |
| --- | --- | --- | --- |
| fae684e | Per-product demand trends (details below) | internal | demand-trend 16; report M-E8 |
| fae684e | Build summary trimmed safely instead of cut (details below) | fix | report SF1 |
| cee33f8 | Arrival risk uses the recent daily rate where demand clearly rose or fell (High or Medium confidence); the basis is stated | internal | AR17 |
| 4173cb2 (2nd phase) | Demand outrunning cover no longer counts an order as cover when arrival risk finds it unlikely, overdue or uncertain | internal | AR16 |
| 6f279c3 | Materials arrival risk for manufacturers (details below) | internal | AR18; report P37b |
| 6f279c3 | Negative test: a consistently poor supplier is not called deteriorating | test | SB5b |

**Per-product demand trends (fae684e):**

- Compares the latest 3 complete months with the 3 before. A month still incomplete at the stock date is left out.
- Spikes, irregular sales, short histories and small products are never called trends. Possibly seasonal changes are marked.
- Between Monitor reports, trends are compared only when the months are newer and the same length.

**Build summary fix (fae684e):** the summary was stored with a 60,000-character cut. That cut could store invalid JSON and silently drop a report from Monitor history. It is now trimmed safely: owner-only lists are shortened first, and the stored summary is always valid JSON.

**Materials arrival risk (6f279c3):**

- Judges each material's run-out date, at its usage rate, against its first open order and the supplier's recent deliveries.
- Names the products whose production could stop, from the bill of materials.
- Gives no money figures.

### Evidence on real example builds (fictional data)

- **Pet shop:** demand trends 24 steady, 1 not selling, nothing raised.
- **Monitor refresh on the same files:** "not compared: same months", so no invented changes.
- **2,500-item manufacturer:** of the 60 materials judged, 47 orders are likely in time, 10 are overdue (check they are still coming), and 3 materials have none in stock and nothing on order.
- **Summary sizes:** pet shop 11.5k characters, manufacturer 12k (limit 60k).

### False positives found and corrected this phase

- **Arrival-risk wording:** "lasts about 0 days" now reads "none in stock at the stock date", and small usage rates are no longer shown as 0.
- **Demand trends:** no false positives on a healthy 60-product business with ±15% noise (DT11). Customer release waits for evidence on real data.

### Exact test results, side-branch head 6f279c3 (throwaway copy)

| Run | Command | Result |
| --- | --- | --- |
| SCIE fast tier | `bash tests/run-all.sh --fast` | PASS 84, FAIL 0, BLOCKED 0, REDUCED 0, ERROR 1. The error is check-control: the tag is on `main`. |
| Platform, combined | `node tests/run.mjs` (36 suites; test-centre is not in the combined list) | 36 suites, 866 checks, 0 failed |
| Platform, test-centre | `node tests/run.mjs tests/test-centre.test.mjs` | 44/44 |

**PENDING for the next tags (new or changed since tag 19's contents):**

- SCIE:
  - insights-shadow 29;
  - supplier-behaviour-shadow 21;
  - arrival-risk-shadow 21;
  - connected-shadow 6;
  - demand-trend-shadow 16;
  - stock-date 20;
  - test-a1-static 50.
- Platform:
  - report 69;
  - upgrade 38;
  - browser 53 (step added, count unchanged).

### Customer-facing versus internal: unchanged by this phase

- **Customer-facing (approved):** stock-date correction, Monitor stock position, "Needs attention next", and dead stock (Diagnostic and Monitor, never the Health Check).
- **Internal:** demand trends, materials arrival, arrival risk, supplier behaviours, supplier trends, margin link, report-quality score.

### Maturity (technical; real-world validation still none or low)

| Area | Score | Change |
| --- | --- | --- |
| Stock and reorder | 88% | unchanged |
| Supplier intelligence | 72% | unchanged |
| Historical monitoring | 80% | from 76%: product trends added, internal |
| Report reliability | 80% | from 76%: summary trimming fix; quality score on real builds |
| Connected intelligence | 72% | from 64%: demand → arrival → cover, and manufacturing materials |

### Staging and launch

Prepared in `platform/docs/STAGING-EXERCISE-AND-LAUNCH-ASSESSMENT.md`. It runs after integration and green CI.

## 1. Executive summary

- **Stock-date defect fixed (approved).**
  - SCIE never uses 1 Jan 1970 as a stock date again. If there is no readable stock date, the analysis is refused, and the matching screen says why: no date column, an empty column, or dates written as text that need a date setting.
  - The customer can enter "Stock figures dated" instead. That date is recorded as theirs, and no other date is substituted.
  - Three of the six example businesses and the pet-shop browser journey had been silently analysed "as at 1970". All are corrected.
- **Supplier lateness is now connected to incoming stock (internal).** For each open order, the arrival-risk check asks how many of the supplier's last 10 deliveries would have arrived before the stock runs out:
  - a supplier that has started slipping is judged on its latest 5;
  - an overdue order is judged against comparably late deliveries;
  - stock plus reliable incoming orders that already give enough cover are marked "covered", so no further order is suggested.
- **Owner case page: Supplier intelligence beside the scorecard.** It shows:
  - what to investigate first;
  - each behaviour with its evidence and confidence;
  - products affected and products at critical risk;
  - incoming-order verdicts and sales at risk (once per product, only where a selling price exists);
  - suppliers with too little history;
  - on-time delivery across the business's last 12 reports.
- **Monitor (customer-facing, stock only).** "Since your last report" now shows the stock position against the last report:
  - stock value, excess, products at critical risk, and units sold;
  - figures are compared only on the same basis, never estimated;
  - it adds one "Needs attention next" line.
- **Internal report-quality score**, separate from business health and from the release gate. The real pet-shop build scores 95/100 ("strong"); its weakest part is the confidence of its findings.
- **Connected-chain test.** A fictional wholesaler is analysed at three monthly stock dates while one supplier deteriorates. Result: no false positives, all 5 expected products found, and the two checks name the same products.
- **The approved dead-stock release is now tested on all three report types:** in the Diagnostic, in the Monitor refresh, and never in the Health Check.
- **Waiting for you:** the two baseline tags on 4a0a387. Nothing has been merged into `development/v0.7` since, as the tag procedure requires.

## 2. Starting technical position (this phase)

- **Production:** deploy #37 (298221f). Payments are not active.
- **Branches:** `development/v0.7` at 4a0a387 (switching commit, awaiting tags); `development/v0.7-next` at 07b0c55, with supplier behaviour, the library, incoming stock for demand-outrunning-cover, and the first report.

## 3. Work completed across all five programmes

| Programme | This phase | Status |
| --- | --- | --- |
| 1. Stock and reorder | Stock-date correction. Arrival risk for incoming orders. "Covered" status. Overdue orders. | Correction: customer-facing. Arrival risk: internal. |
| 2. Supplier intelligence | Owner page integration. Price rise → margin. "One product usually late" safeguard. Library v1.1. | internal |
| 3. Historical monitoring | Stock position and "Needs attention next" in Monitor. Supplier on-time trend across 12 reports. | Monitor: customer-facing. Supplier trend: internal. |
| 4. Report reliability | Report-quality score. Stock-date refusals. Dead-stock release covered on all three report types. | internal score; tests |
| 5. Connected intelligence | Behaviour ↔ arrival risk ↔ products at risk ↔ exposure ↔ trend. Connected-chain test. | internal |

## 4. Existing capabilities reused

- **Arrival risk** complements the customer finding RS-STOCKOUT-GAP rather than replacing it. That finding still expects an order at the promised date plus the supplier's 182-day median slip.
- **The report-quality score** reads the same facts as the existing automatic quality check (`qc.js`). It does not change release decisions.
- **Monitor stock position** uses totals the engine already calculates: stock value, excess value, valuation coverage, and the findings' products.
- **Supplier trends** read the scorecard each build already stores.

## 5. New capabilities implemented

| Capability | Where | Status | Tests |
| --- | --- | --- | --- |
| Stock-date correction | `js/calculations.js`, `js/import/customer-matching.js`, `platform/public/js/intake.js`, examples | customer-facing | stock-date 20 |
| Arrival risk | `js/shadow/arrival-risk-shadow.js` | internal | arrival-risk 18 |
| Supplier intelligence on the owner page | `platform/public/js/admin.js`, `src/routes/admin.js` | internal | report SI1 |
| Price rise → margin | `js/shadow/supplier-behaviour-shadow.js` | internal | SB11b |
| Supplier trend across reports | `platform/src/lib/supplier-history.js` | internal | M-P3 |
| Monitor stock position, Needs attention next | `platform/src/lib/monitor-compare.js` | customer-facing (Monitor) | M-P1, M-P2, M-E6 |
| Report-quality score | `platform/src/lib/report-quality.js` | internal | RQ1, RQ2 |
| Connected-chain test | `tests/test-connected-shadow.js` | test | 6 |

## 6. Supplier Behaviour Knowledge Library

- **Version 1.1.** The classification is unchanged: 14 existing customer-facing, 14 internal, 12 restricted, 10 unavailable.
- **Version-history entries added:**
  - SB-002: owner page and trend;
  - SB-006: stricter rule;
  - SB-024 and SB-025: margin link;
  - SB-040 and SB-041: arrival risk.

## 7. Behaviours implemented and tested

- Library: 28 behaviours detectable (14 customer-facing, 14 internal).
- New tests this phase:
  - supplier behaviour: 19 → 20;
  - arrival risk: 18;
  - connected chain: 6.

## 8. Supplier profiles

Per supplier, the owner page now shows:

- scorecard grade;
- behaviours with "why" and confidence;
- products at risk;
- incoming-order verdicts;
- on-time delivery across reports (getting worse, recovering, repeated problem).

Suppliers with too little history are listed rather than judged.

**Real pet shop:** two items to investigate first.

- PS-1010: an order from Brightpaw is already 23 days late. None of Brightpaw's last 10 deliveries were ever that late, so the advice is to check it is still coming.
- PS-1003: about 6 days of stock, inside the 7-day lead time, with nothing on order.

No supplier behaviour is raised. Brightpaw is consistently poor, not deteriorating, and the existing late-supplier finding already covers it.

## 9. Stock and reorder

- **Stock date:** see section 1.
- **Incoming orders:** see the arrival-risk notes in section 1. The "covered" verdict applies only when the cover is beyond the lead time plus a month and the first order is likely in time.
- **Demand outrunning cover** (internal) counts open orders since the first phase. A sensible next step is to combine it with arrival risk.

## 10. Historical monitoring

- **Monitor (customer-facing, stock only):** stock position table and "Needs attention next". Priority order:
  1. a risk that came back;
  2. a new Act-now risk;
  3. one that has become more urgent;
  4. the longest open.
- **Owner:** supplier on-time trend across the last 12 reports. Each report covers the year before it, so trends move slowly; the page says so.
- **Not built:** demand trend per product across reports, and "improvement following a recommendation" beyond "no longer found".

## 11. Report reliability

- **Report-quality score** (0–100):
  - completeness 20; history and dates 15; valuation 10; lead times 10; confidence 20; data problems 15; calculations 10;
  - parts without data are left out and named;
  - safeguard-held findings are counted but not scored.
- **No fabricated values:** no 1970 date, no £0 totals when a cost is missing, and no sales figures without a selling price.

## 12. Connected intelligence

The chain is now implemented internally:

supplier behaviour → delivery reliability → incoming stock → stock availability → exposure → history

- Supplier behaviours list the products at risk that the arrival check found.
- Exposure is counted once per product.
- Price rises link to margin where a selling price exists.

The connected-chain test proves the links on fictional data.

## 13. Synthetic businesses and scenarios

- Six example businesses (retail, wholesale, manufacturing); three now enter their stock date.
- Stock-date cases:
  - missing, blank, 1970, invalid, conflicting, and text dates;
  - engine and matching routes.
- Arrival-risk scenarios:
  - reliable, deteriorating, recovering, mixed and new suppliers;
  - overdue orders, nothing on order, a healthy 30-product retailer.
- The connected wholesaler at three dates.
- Supplier-behaviour scenarios from the first phase.

## 14. False-positive and negative results

| Test | True positives | False positives | Correctly suppressed |
| --- | --- | --- | --- |
| Arrival risk, fictional wholesaler | 2/2 | 0 | 2 (new supplier; one late delivery) |
| Arrival risk, healthy retailer, 30 products | – | 0 | 30 covered |
| Connected chain, 3 dates | 5/5 | 0 (after the fix below) | reliable suppliers quiet at every date |
| Supplier behaviour, fictional wholesaler | 2/2 | 0 | 3 |

**False positive found and fixed.** "One product usually late" fired on two 1-day slips for one product at each of three reliable suppliers. It now needs at least 3 late deliveries.

**Confidence calibration** still cannot be measured without real outcomes.

## 15. CI and test results

**CI:** does not run on `development/v0.7-next`. It runs after integration (section 16).

**Local, on the side-branch head:**

| Suite | Result |
| --- | --- |
| SCIE fast tier (throwaway copy) | PASS 83, FAIL 0, ERROR 1. The error is check-control: tag 19 does not exist yet. |
| Platform: combined run | 36 suites, 863 checks, 0 failed |
| Platform: test-centre (run separately) | 44/44 |
| stock-date | 20/20 |
| arrival-risk | 18/18 |
| supplier-behaviour | 20/20 |
| connected | 6/6 |
| insights | 29/29 |
| static | 49/49 |
| examples | 53/53 |
| report | 66/66 |
| upgrade | 38/38 |
| browser | 53/53 |

**New PENDING counts (for the next tag, not yet approved):**

- SCIE:
  - insights-shadow 29;
  - supplier-behaviour-shadow 20;
  - arrival-risk-shadow 18;
  - connected-shadow 6;
  - stock-date 20;
  - test-a1-static 49.
- Platform:
  - report 66;
  - upgrade 38;
  - browser 53 (unchanged count; one step added).

## 16. Baseline tags

**Not yet present** at the time of writing.

- When you publish `v0.7-tests-approved-19` and `platform-tests-approved-5` on 4a0a387, I will:
  1. verify the targets;
  2. re-run CI on 4a0a387;
  3. fast-forward `development/v0.7` to `development/v0.7-next`, with no force-push and every commit kept;
  4. run CI again.
- The side-branch work shows as PENDING for a later tag.

## 17. PR #3

Merged earlier (e9c4acb). The uptime check passed.

## 18. Customer-facing versus internal

| Capability | Status |
| --- | --- |
| Dead stock still being bought (High/Medium, not seasonal; Diagnostic and Monitor, never the Health Check) | customer-facing, approved |
| Stock-date correction | customer-facing behaviour fix, approved |
| Monitor stock position and "Needs attention next" | customer-facing (Monitor, stock only) |
| Demand outrunning cover, price far from cost, one-month spikes | internal |
| Supplier behaviours, arrival risk, supplier trends, margin link | internal (experimental) |
| Report-quality score | internal |
| Demand trend per product across reports | designed only |
| MOQs, revised promise dates, returns, invoices | unavailable |

## 19. Commercial value

- **The stock-date fix removes a credibility failure.** A report "from 1 Jan 1970" would have undermined a first paying customer instantly.
- **Monitor now explains movement** (stock position, what needs attention next), which supports recurring value.
- **Arrival risk and supplier intelligence** are the basis for a future customer-facing supplier section. They are kept internal until reviewed on real data.

## 20. Technical maturity

Scored as in the first phase: five criteria, each 0–5. Real-world validation is scored separately.

| Area | Coverage | Safeguards | Tests | Explanation | Integration | Technical (was) | Real-world validation |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Stock and reorder | 4 | 5 | 5 | 4 | 4 | **88%** (80%) | low |
| Supplier intelligence | 4 | 4 | 4 | 4 | 2 | **72%** (60%) | none |
| Historical monitoring | 4 | 4 | 4 | 4 | 3 | **76%** (60%) | none |
| Report reliability | 4 | 4 | 4 | 4 | 3 | **76%** (64%) | low |
| Connected intelligence | 4 | 4 | 3 | 3 | 2 | **64%** (40%) | none |

**Why these scores:**

- Integration stays low wherever the work is internal by design.
- 95% is not reached anywhere. The remaining gap is mostly customer integration, which waits on your decisions and on real data, plus real-world validation, which only real customers can provide.

## 21. Remaining gaps and limitations

- Thresholds are set by judgement, not calibrated on outcomes.
- Arrival risk only covers businesses that buy products in. Manufacturers' materials use the engine's own lead-time and slip logic, without the recent-window refinement.
- Demand-outrunning-cover is not yet combined with arrival risk.
- Demand trend per product across Monitor reports is not built.
- Supplier trends lag because each scorecard covers a year.
- Stock-date wording on the matching screen is unreviewed by a real customer.

## 22. Owner decisions genuinely required

1. Publish the two tags on 4a0a387. This is already your stated plan.
2. **Later, not now:** whether any internal supplier intelligence should become a customer-facing section, once it has been reviewed on real customer data.

## 23. Commits and branch status

**`development/v0.7-next` this phase:**

| Commit | Change |
| --- | --- |
| 2a51e0c | stock date |
| 13436fa | arrival risk |
| 61db3da | owner page, overdue orders |
| 9c265c2 | Monitor history, supplier trend |
| 3ddc754 | report-quality score |
| d24cfd9 | margin link, library v1.1 |
| 83ad957 | connected test, product-late safeguard |
| 71dafca | dead-stock coverage |
| (this commit) | this report |

**Other branches:** `development/v0.7` at 4a0a387; `main` at e9c4acb.

## 24. Staging readiness

After integration and green CI, a staging deploy would exercise the stock-date question, the Monitor stock position and the owner page on a real build. No customer-facing change needs anything beyond what is approved.

## 25. Production

- Production is unchanged (deploy #37). Live payments are inactive. No secrets changed. No paid services.
- Everything here reaches customers only through a production deployment you approve.

## 26. Recommended next priorities

- **High:**
  1. integrate after your tags, then CI;
  2. a staging run to see the stock-date question and the Monitor section on a real build;
  3. combine demand-outrunning-cover with arrival risk.
- **Medium:**
  4. demand trend per product in Monitor;
  5. arrival risk for manufacturers' materials (internal);
  6. review the internal supplier intelligence on the first real customer's data.
- **Future:** a customer-facing supplier section once it is validated.

## Proactive Engineering Findings

1. **The 1970 fallback had two customer routes**, not one: a missing date column, and text dates with no date setting.
   - Evidence: test-stock-date SD2/SD6/SD16 and browser B18.
   - Status: confirmed and fixed.
   - Priority: HIGH (credibility).
2. **Cross-realm date checks in the engine** (`isD` uses `instanceof Date`).
   - Status: confirmed behaviour in tests that read workbooks outside the engine's sandbox. Not seen in the browser.
   - Priority: LOW.
   - Recommendation: when the engine is next changed, use the realm-safe check, with golden comparisons as protection.
3. **The resale module's old "no stock date" fallback** (end of the latest sales month) can no longer be reached, because the engine refuses first.
   - Priority: LOW.
   - Recommendation: remove it in a later clean-up, with RS8 retired through the normal test approval.
