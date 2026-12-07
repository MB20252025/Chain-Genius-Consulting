# SCIE product readiness, 7 Dec 2026

This record supports the owner's "Complete Product Development and Demonstration Readiness Programme". The work is on branch `product/demo-readiness`. Nothing in this record is approved until the owner says so. Synthetic and fictional data only: no real-customer validation has taken place.

## 1. Tag-12 proposal (not created, awaiting approval)

**Proposed commit:** the tip of `development/v0.7` after this branch is pushed. Re-run the guard on that commit before any tag is made.

**Guard result** (`tests/check-control.js` against `v0.7-tests-approved-11` = b1eabe9): 10 passed, 2 failed. Both failures are the approved changes the tag would accept:
- `accepted-results.json`, "WEAKENED: confidence snapshot v0.7: snapshot changed". The new snapshot `v0.7-confidence-20261207T003016Z.json` covers LT-1 and ordering v1.
- `checksums.txt`, 4 approved lines re-hashed:
  - `compare-snapshots.js` now applies every `permitted-differences*.json`;
  - `snapshots/README.md` has a new snapshot row;
  - `characterisation-lead-time-fallbacks.js` has the LT-1 labels;
  - `test-same-results.js` has the registry update.

**Every difference from Tag-11** (`git diff v0.7-tests-approved-11`):

| Area | Change | Approval |
|---|---|---|
| Engine | LT-1 material lead times: setting toggle, fixed limits of 4 deliveries and 365 days | Owner, 6–7 Dec |
| Engine | Ordering v1: act-by dates from safety stock; action wording (new order, bring forward, review) | Owner, 7 Dec |
| Engine/UI | Service-level panel (raw materials) | Owner, 7 Dec |
| Engine/UI | Priority findings (`CGShared.findingsModel`): display only, no calculation change | Programme instruction, 7 Dec |
| UI | Welcome screen, demo loader, data guide, template; findings screens, Overview panel, findings print | Programme instruction |
| Wording | The supply-source setting and the summary recommendation now say that order timing always uses dated PO lines | Programme instruction (Workstream C, wording only) |
| Tests, new | test-lt1-leadtime (57), test-service-level-panel (12), test-mrp-action (10), test-findings (138) | PENDING |
| Tests, counts | check-protection 497 → 503; test-view-contract 762 → 771 (new section checks; no existing check changed) | PENDING |
| Golden | 120 Northstar MRP cells in `permitted-differences-ordering-v1.json` | Owner, 7 Dec |
| Records | V07-TEST-RECORD, KNOWN-LIMITATIONS (20, 24, 25), PROACTIVE-IMPROVEMENT-BACKLOG (P-010 to P-012), this file | n/a |
| Asset | `assets/demo/northstar-demonstration-fictional.xlsx`: byte-identical copy of the fictional Northstar fixture | n/a |

**Not passing, historical and unchanged:**
- BLOCKED: test-fglt-note, phase2-comparison, test-paging-chrome.
- REDUCED: test-phase1, test-uom.

## 2. Safety-stock policy (Workstream B): design only, Option A kept

Under the current rule (Option A, the default `pol=0`), SCIE uses the customer's `Safety_Stock_Qty`. The calculated value (`ssR = z·√(LT·σ² + (d·σLT)²)`) is shown alongside it for comparison only.

1. **What the customer's value means.** It is taken as units of the item's stock unit, held at all times. SCIE does not rescale it.
2. **Blank vs zero.**
   - A blank value means "Not Assessed": no order timing is given for that item, and it is listed under Data quality.
   - A zero means "order when stock reaches zero". The data guide on the welcome screen now says this.
3. **Interaction with the calculated value.** The two are never mixed. Option B (`pol=1`) would replace the customer value with the calculated one for every item. A per-item override is not built.
4. **Service level.** It is used only by the calculated value. The service-level panel shows what the calculated buffer would be; it does not change ordering.
5. **Overrides.** None today. If wanted, the design would be an `SS_Override` column, explicitly marked, winning over both values, and shown as "customer override" in the evidence.
6. **Missing data.**
   - With no demand history, the calculated value is NaN, so the item is Not Assessed under Option B.
   - With no lead-time variability, the calculated value uses the demand term only.
7. **Shelf life, MOQ and pack sizes.**
   - Shelf life is not modelled; there are no columns for it. It is a known limitation.
   - MOQ rounds suggested quantities up to multiples of `Minimum_Order_Qty`.
   - Pack size is not separate from MOQ.
8. **Different buffer figures on different screens.** Health, MRP and Reorder policy show the policy buffer (`ssU`). The Reorder policy and service-level panel also show the calculated buffer (`ssR`), labelled as such. Recommendation: label every buffer column either "your safety stock" or "SCIE calculated", so that two figures never appear unexplained. Wording only, no approval needed; scheduled as a follow-up.

**Decision needed only if Option B is wanted.** The shadow comparison evidence is in the earlier design proposal doc.

## 3. Supply-source setting (Workstream C)

**How it behaves now:**
- The setting changes which on-order figure feeds position cover, risk classes, suggested order quantities and feasibility.
- MRP order timing (act-by dates) always uses the dated purchase-order lines, whichever source is chosen.
- On the 16 fixtures, there are no status changes between sources.

**Interim wording.** The setting description and the "Verify on-order quantities" recommendation now say exactly this. The behaviour itself is unchanged.

**Design option for later (needs approval):**
- Make order timing follow the same source; or
- remove "inventory on-order" as a timing source and keep it only as a reconciliation check.

Recommendation: the second option. It is simpler, and the dated PO lines are the evidence.

## 4. Unfinished backlog items (Workstream H)

| Item | Recommendation |
|---|---|
| P-010 Confidence shown per decision | **Revise.** The findings now carry the lowest confidence among their items. Keep P-010 for per-material confidence on the Buy screen. |
| P-011 Clearer MRP action labels | **Complete** (action wording, 7 Dec). Close. |
| P-012 | **Defer.** Not needed for a demonstration. |
| Intelligence Network Stage 1 (local branch, based on Tag-10) | **Abandon as a branch.** Its intent is delivered by the findings model. Its golden was never accepted. |
| Column-mapping screen (`js/import/*` engine exists, no UI) | **Defer.** The engine is built and tested, but the screen is a real piece of work. The data guide and template cover demonstrations. Needed before self-serve customer use. |

## 5. Honest readiness

**Ready for a guided demonstration** with the fictional data:
- welcome screen;
- one-click demonstration;
- Overview with "what needs attention first";
- a ranked findings list with evidence and limitations, which can be printed;
- every classic analysis still available.

**Not ready for:**
- **Self-serve customer use.** Column names must match exactly; there is no mapping screen.
- **Claims of accuracy on real data.** There has been no real-customer validation.
- **Android claims.** Only browser emulation at 390 px has been tested; no physical device has been tested.
- **Forecasting claims beyond statistical baselines.**

**Commercial position.** A credible diagnostic tool for a consultant-led engagement: the consultant loads the client's data, reviews the findings and presents them. It is not yet a product a business would buy and run alone.
