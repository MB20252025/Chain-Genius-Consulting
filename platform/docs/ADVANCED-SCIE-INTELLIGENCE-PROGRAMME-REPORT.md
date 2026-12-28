# Advanced SCIE Intelligence, Supplier Behaviour & Business Excellence Programme: report

28 December 2026. Branches: `development/v0.7` (tag-ready) and `development/v0.7-next` (work after the tag point). Production was not touched.

## 1. Executive summary

- **Dead stock still being bought is now in customer reports (Diagnostic and Monitor), with the safeguards you set:**
  - only High and Medium confidence findings are shown;
  - products that may be seasonal are never shown;
  - the value is stated as money already spent or committed, never as money that can be recovered.

  In the real pet-shop data it raises one product: PS-1023, with £117 of recent orders.
- **Supplier Behaviour Knowledge Library v1.0:** 50 behaviours, each with every field you asked for and an honest status:
  - 14 are already covered by customer-facing findings;
  - 14 are now detected internally (shadow);
  - 12 are restricted;
  - 10 are unavailable for lack of data.
- **New supplier detections (shadow, owner-only):** on-time deterioration, recovery, rising short deliveries, early deliveries, gradual or sudden price rises, price falls, and lateness on one product only. They include a safeguard for changes in your own ordering, and a link to products already at risk. 19 tests, all on fictional data.
- **Demand outrunning cover** stays internal. It now counts incoming stock on open orders, and has scenario tests for growth, incoming stock, one-month spikes, irregular demand and short history.
- **PR #3 (uptime check) is merged.** It ran once and passed against the live site.
- **Baseline tags are prepared but not yet created.** This session cannot push tags; every attempt was refused. Previous tags were created by you through GitHub Releases, and the switching commit is ready for that (section 16).
- **One defect found, not fixed (it needs your approval):** with no stock date, the engine falls back to 1 Jan 1970. See section 21.

## 2. Starting technical position

- **Production:** deploy #37 (298221f). Payments are not open, and the database check passed.
- **Development:** head 6545563. Both CI suites were green on 77b3b39.
- **Shadow checks:** four internal checks were already shown on the owner case page (IN-DEAD-BOUGHT, IN-OUTRUN, IN-PRICE-CHECK, IN-SPIKE). The supplier scorecard prototype and the Monitor comparison with 12-report history were also in place.
- **PENDING baseline items:** insights-shadow 25, static 47, and platform report, upgrade and test-centre.

## 3. Work completed across the five programmes

| Programme | Completed |
| --- | --- |
| 1. Stock and reorder | Dead-stock release. Demand-outrunning-cover now counts incoming stock, with 4 new scenarios. |
| 2. Supplier behaviour | Library of 50 behaviours. 8 new shadow detections plus 2 safeguards. Products-at-risk link. 19 tests. |
| 3. Historical monitoring | No new code. The existing 12-report history was reviewed. Gaps are recorded in section 10. |
| 4. Report reliability | Presentation changes verified. One CI-fragile check made diagnosable. One date defect found. The report-quality score was not built (section 11). |
| 5. Connected intelligence | Every supplier behaviour lists the critical-risk products it supplies (SB-040). |

## 4. Existing capabilities reused (not duplicated)

These are reused rather than rebuilt; the library points to them:

- RS-SUPPLIER-LATE, RS-SUPPLIER-SHORT, RS-LEADTIME-RISING, RS-LEADTIME-VARIABLE;
- RS-DEPENDENCY-RISK, RS-STOCKOUT-GAP, RS-ONORDER-RECON, RS-ORDER-INTO-EXCESS;
- DATA-NOTSUPPLIED;
- the resale supplier statistics and the supplier scorecard grades.

The new detector only covers behaviours no existing finding covers. Every new detection compares a supplier with its own earlier record, so no benchmark is assumed.

## 5. New capabilities implemented

- `platform/src/lib/dead-stock-section.js`: customer section, with `releasable()` as the single gate for what may be shown.
- `js/shadow/supplier-behaviour-shadow.js`: owner-only. It is not loaded by the app.
- `knowledge/supplier-behaviours.json`: the version-controlled library.
- `js/shadow/insights-shadow.js`: incoming stock for IN-OUTRUN. Items covered by stock on order are kept, but marked Low and "covered".

## 6. Supplier Behaviour Knowledge Library contents

Categories:

- Delivery timing: 11 behaviours.
- Quantity and fulfilment: 7.
- Lead time: 6.
- Price and cost: 8.
- Ordering relationship: 7.
- Dependency: 5.
- Data and evidence: 6.

Every entry has the following fields:

- id, name, category, status, implementedBy;
- explanation, meaning, why it matters;
- required data, detection method, calculation, minimum evidence;
- confidence, false-positive safeguards, false-negative considerations;
- impact, recommended action, synthetic tests, limitations, version history.

The file states that it is general knowledge, that customer evidence comes only from the customer's own order lines, and that no benchmarks are used.

## 7. Behaviours implemented and tested

| Status | Count | Meaning |
| --- | --- | --- |
| Existing finding | 14 | already customer-facing (incl. SB-033 dead stock, released today) |
| Shadow | 14 | detected internally, with tests |
| Restricted | 12 | detectable in principle, but not built: evidence is too weak or the false-positive risk is too high |
| Unavailable | 10 | needs data SCIE does not collect (revised promise dates, MOQs, returns, invoices, external credit data) |

## 8. Supplier behavioural profile improvements

Per supplier, the shadow output now gives:

- behaviours, with "why" text and confidence;
- the products affected that are already at critical risk;
- a list of suppliers with too little evidence to judge (fewer than 8 dated deliveries). These are listed, not judged.

The scorecard prototype is unchanged. Merging the two on the owner case page is a next step (section 26).

## 9. Stock and reorder improvements

- **Dead stock:** released to customers with safeguards. Regression evidence:
  - the 9 fictional scenarios;
  - the pet-shop example;
  - report tests DS1 (PDF content, "not recoverable" wording, no "saving" language) and DS2 (Low and seasonal excluded; no £0 total when a cost is missing).
- **Demand outrunning cover:** incoming stock now counts towards cover. Negative cases are covered:
  - a one-month spike;
  - irregular on-off demand;
  - fewer than 6 months of history.

  Still not covered: supplier delays on the incoming order. A late supplier makes incoming stock less certain, and combining it with SB-002 is the next improvement.

## 10. Historical monitoring improvements

No new code in this programme. The existing Monitor history already covers:

- up to 12 released reports;
- findings that come back again;
- how long a finding has stayed open.

Gaps:

- supplier behaviour is not yet tracked across reports, so a supplier getting worse over successive Monitor reports is not shown;
- a changed product code still appears as one code dropped and one added (this is stated in the report).

## 11. Report reliability improvements

- **Presentation changes verified:**
  - the retail Diagnostic has no materials section or tile, only "not supplied" notes;
  - the 2,500-item manufacturer report keeps its materials content (2,180 materials, material ordering findings and tables);
  - table rows are set not to split across pages;
  - the report is still 11 pages, and no section was lost.
- **CI robustness:** DS1 failed once in CI with no detail, because CI lays the PDF out differently from local runs. It now names the failing part, and has passed in CI.
- **Report-quality score (distinct from business health): designed, not built.**
  - Proposed inputs: share of findings at High confidence; data parts supplied; date coverage; suppressed findings; data-quality checks raised.
  - It should be internal first.

## 12. Connected intelligence improvements

- SB-040 links supplier behaviour to stock risk: every supplier behaviour carries `productsAtRisk`.
- SB-021 stops apparent supplier deterioration from being blamed on the supplier when the business's own order sizes changed.
- Not yet connected: supplier price rises against product margin. This needs selling prices, which are not always supplied.

## 13. Synthetic businesses and scenarios created

All fictional:

- **Supplier tests:** 19 checks. They include a fictional 6-supplier wholesaler with known answers:
  - W2 deteriorating;
  - W3 price rise;
  - W5 caused by its own ordering;
  - W4 too little evidence;
  - W1 and W6 reliable, each with one-off noise.
- **Demand-outrunning-cover scenarios:** 4 checks.
- **Earlier scenarios:** 9 business scenarios and a healthy 50-product business.

These are checks of the rules, not real-world validation.

## 14. False-positive and negative-test results

On the fictional wholesaler:

| Measure | Result |
| --- | --- |
| True positives | 2 of 2 |
| False positives | 0 |
| False negatives | 0 |
| Correctly suppressed | 3: W1, W4 and W6 |
| Correctly re-attributed | 1: W5, flagged as possibly its own ordering, Low |

Negative tests, all passing:

- a single late delivery (SB3);
- an order-size change (SB6);
- a one-off price (SB13);
- a price change over too short a period (SB14);
- 5 deliveries only (SB16);
- cancelled lines (SB17);
- missing data (SB18);
- a reliable supplier (SB2);
- a one-month spike, irregular demand and short history (SC13).

Confidence calibration cannot be measured without real outcomes. The confidence levels are rule-based, not calibrated.

## 15. CI results

| Commit | Platform | SCIE |
| --- | --- | --- |
| 371501e | failed: DS1, no detail | passed |
| 543cf8e | **passed** (run 52283005528). PENDING only report 58, test-centre 44, upgrade 37. | Fast tier 79 passed. The 1 FAIL was check-protection, because PR #3 moved main (run 52283005553). |
| 1488929 (main pin) | passed | The guard stopped on the changed pin line, as designed. It needs Tag-19. |
| 4a0a387 (switching) | Fails until the tags exist ("couldn't find remote ref"). This is expected. | Same. |

Local runs on `development/v0.7-next`:

- supplier-behaviour-shadow 19/19;
- insights-shadow 29/29;
- test-a1-static 48/48;
- report 58/58.

CI does not run on the next branch.

## 16. Baseline tags

**Not created.** Tag pushes from this session were refused three times. Branch pushes work. I did not try another route.

Prepared:

- **Switching commit:** `4a0a3875fa4483b1e04214cd93f9c6da4f8874d2` on `development/v0.7`. Five references changed, nothing else.
- **`v0.7-tests-approved-19`:**
  - insights-shadow 25 (new);
  - test-a1-static 47;
  - main pin e9c4acb.
  - Recorded in `tests/V07-TEST-RECORD.md`.
- **`platform-tests-approved-5`:**
  - 37 suites, 898 checks: report +15, upgrade +1, test-centre new at 44.
  - Recorded in `platform/docs/BASELINE-APPROVAL-5.md`.

The later supplier work (supplier tests 19, insights-shadow 29, static 48) is on the next branch. It is deliberately **not** in these tags.

**To create the tags:** in GitHub Releases, draft a new release, enter the tag name, set the target to commit 4a0a387, and publish. Do this once for each tag. Existing tags are untouched.

After that, I will re-run CI on 4a0a387 as post-tag evidence, then fast-forward `development/v0.7` to the next branch.

## 17. PR #3 status

- **Merged** (squash, e9c4acb on main), as approved.
- Before merging: state clean, no conflict, its check passed. It adds only `uptime.yml`, with no secrets and no paid services.
- Manual run 52281234665 passed: health 200 (database ok), home 200, no issue opened.

## 18. Customer-facing findings: approved or still internal

| Finding | Status |
| --- | --- |
| Dead stock still being bought (High/Medium, not seasonal) | **Customer-facing from this release** (development only; not yet in production) |
| Dead stock, Low or possibly seasonal | internal |
| Demand outrunning cover | internal |
| Price far from cost | internal data-quality check, never presented as supplier misconduct |
| One-month spikes | internal |
| All new supplier behaviours | internal |

## 19. Commercial value

- **Dead stock:** gives customers a concrete, checkable spending point, worded carefully so the figure cannot be misread as a promised saving.
- **Supplier behaviour:** is the basis for a credible "supplier review" in Monitor. Only stock is in Monitor's scope, so any change to what Monitor offers needs your decision.
- **The library:** documents expertise and makes each finding's reasoning reviewable.

Value to customers has not been tested with customers.

## 20. Technical maturity scores

Each area is scored out of 5 on each of these criteria: coverage of the important behaviours; safeguards against false positives; tests (including negative tests); explanation and evidence shown; integration into what the customer receives. The percentage is the total as a share of the maximum. Real-world validation is scored separately, because none of these figures reflects it.

| Area | Coverage | Safeguards | Tests | Explanation | Integration | Technical | Real-world validation |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Stock and reorder | 4 | 4 | 4 | 4 | 4 | **80%** | low: one real dataset |
| Supplier behaviour | 3 | 4 | 4 | 3 | 1 | **60%** | none |
| Historical monitoring | 3 | 3 | 3 | 3 | 3 | **60%** | none (no Monitor customer yet) |
| Report reliability | 3 | 3 | 4 | 3 | 3 | **64%** | low |
| Connected intelligence | 2 | 3 | 2 | 2 | 1 | **40%** | none |

None reaches the 95% target. The biggest gaps are integration (supplier behaviour is all internal) and connected intelligence. Real-world validation needs real customer data over time. No amount of synthetic testing replaces it.

## 21. Remaining gaps and limitations

- **Engine falls back to 1 Jan 1970 when no stock date exists** (`js/calculations.js` line 135, `new Date(0)`).
  - The 2,500-item test manufacturer's report says "stock figures from 1 Jan 1970", and act-by dates count from that date.
  - Real uploads probably always have a date, because the import treats it as required. This is unverified for every path.
  - Fixing it is a production calculation change, so it needs your approval.
- The report-quality score is not built.
- Supplier behaviour is not yet tracked across Monitor reports.
- Demand outrunning cover ignores supplier lateness on incoming orders.
- Rule thresholds are set from judgement, not from real outcomes.
- Exec summary wording for retailers still says "products or materials" and "stock or materials". This is minor.

## 22. Owner decisions genuinely required

1. **Create the two tags** in GitHub Releases on 4a0a387 (section 16).
2. **Approve or decline fixing the 1970 date fallback.** My recommendation: if no stock date exists, use the latest order or receipt date in the data, say so in the report, and mark confidence down. Otherwise stop and show "stock date needed".

## 23. Exact commits and branch status

- `development/v0.7`: 371501e (dead-stock release) → 543cf8e (DS1 diagnosable) → 1488929 (main pin and records) → **4a0a387 (switching, head)**.
- `development/v0.7-next`: 4a0a387 → a90d2d6 (supplier detections and library) → 57f9248 (incoming stock and scenarios) → this report.
- `main`: e9c4acb (PR #3).

## 24. Staging readiness

The dead-stock release can go to staging once the tags exist and CI is green. A staging deploy would then show it on a real build. Nothing else on the next branch affects customer output.

## 25. Production status and deployment restrictions

- Production is still deploy #37 (298221f). It was not changed.
- Payments not activated. No secrets changed. No paid services added.
- The dead-stock release reaches customers only through a separate production deployment, which needs your approval.

## 26. Recommended next priorities

- **High:**
  - create the tags;
  - fix the stock-date fallback (with approval);
  - show supplier behaviours beside the scorecard on the owner case page.
- **Medium:**
  - internal report-quality score;
  - supplier behaviour across Monitor history;
  - combine supplier lateness with incoming stock in demand-outrunning-cover.
- **Future:**
  - a customer-facing supplier review, once 2–3 real datasets have been reviewed by you;
  - a margin link for price rises.

## Proactive Engineering Findings

1. **Stock-date fallback to 1970** (`js/calculations.js:135`).
   - Evidence: the 2,500-item manufacturer test PDF.
   - Status: confirmed behaviour; real-customer reach is unverified.
   - Priority: **HIGH**. Act-by dates and the report's stated date would be wrong.
   - Commercial impact: an obviously wrong date damages credibility.
   - Action: see decision 2. Test with an upload that has no stock date.
   - Dependency: owner approval (production calculation).
2. **Tag creation is blocked from this session.**
   - Status: confirmed.
   - Priority: MEDIUM. It delays CI on new work, because nothing can be committed on top of the switching commit until the tags exist.
   - Action: you create the tags. Alternatively, record tag creation as an owner step in `tests/README.md`, which already matches practice.
3. **CI PDF text differs from local.**
   - Status: confirmed once.
   - Priority: LOW.
   - Action: keep failing checks self-describing (done for DS1). Consider the same for other PDF checks.
