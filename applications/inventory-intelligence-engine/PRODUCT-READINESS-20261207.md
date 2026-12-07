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

## 6. Second readiness pass (7 Dec 2026, branch `product/readiness-final`)

### 6.1 Findings prioritisation (presentation only; no engine calculation changed)

**Before.** There were 21 findings. Supply findings were grouped by supplier, so 14 of the 16 "Act now" items were separate supplier groups, and a long supplier list pushed everything else down.

**Now.** There are 9 findings for the demo business, in three tiers. The tier comes only from the engine's own act-by days:

| Tier | Rule |
|---|---|
| Act now | Act-by date today or already passed (MRP "ORDER NOW"); products at critical risk |
| Act this week | Act-by date in 1–7 days; serious data issues and the on-order mismatch (fix before relying on the results) |
| Monitor | Act-by date in 8–14 days; unreliable suppliers; excess stock; reorder-point review |

**Supply findings.** There is one supply finding per tier, for example "42 materials need ordering now (15 suppliers)". Its detail table lists every material with:
- supplier;
- the products that use it;
- action;
- suggested quantity;
- purchasing value;
- act-by date;
- the products' monthly sales;
- confidence.

The supplier → material → product link is kept for every material. No material is hidden: the summary names the three most important, and the table lists all of them.

**Ranking within a tier:**
1. High or Medium confidence before Low.
2. Then the larger money figure. For supply, this is the sales of products using the single most important material, so a long list of small problems cannot outrank one serious problem.
3. Then the most overdue.

Each finding states why it sits where it does ("Why this position").

**Overview.** Shows the first five findings. For the demo business these are:
1. 42 materials to order now.
2. 2 critical products.
3. 1 serious data issue.
4. Verify on-order quantities.
5. 14 materials to order this week.

### 6.2 The three headline figures, traced independently (fictional Northstar data)

Each figure was rebuilt from the **raw workbook rows** with separate code (`tests/test-findings.js`, Northstar section, and the working script used to trace it). All three match to the penny.

**1. £1,010,247 "Monthly sales of products affected"** (calculated; potential exposure)
- **Basis:** average monthly units sold over the 12 calendar months to the snapshot (Nov 2025 – Oct 2026), × Products.Selling_Price_GBP.
- **Products included:** every product that uses a material needing action within 2 weeks, plus products at critical risk. Each product is counted once.
- **Note:** this is **all 50 of 50 products, 100% of monthly sales**, because every product depends on at least one such material. The screen now says so.
- **Double counting avoided:** summing each finding separately would give £2,571,315.
- **Status:** sales at risk if supply runs short. Not a loss, and not a forecast.

**2. £1,988,107 "Suggested purchasing value"** (calculated)
- **Basis:** for the 62 materials needing a new order within 2 weeks, SCIE's suggested quantity × Inventory.Unit_Cost_GBP. That cost equals Materials.Standard_Cost_GBP in this workbook.
- **Quantities:** all are whole multiples of the minimum order quantity.
- **Status:** purchasing value. Not a loss, not a saving, and not money already committed.
- **Context:** it covers the planning horizon. Material consumption is about £1.17m a month, so this is roughly 1.7 months of materials.

**3. £106,934 "Potential excess stock value"** (calculated; upper bound)
- **Basis:** available stock above 90 days of 12-month average demand, × unit cost.
- **Split:** finished goods £99,796; raw materials £7,138.
- **Status:** an upper bound. Not a saving.

**Agreement across screens.** The Overview, the findings screen, the printed findings report and the Reports area all show the same figures from the same function. The Reports "contents" list no longer repeats the findings figures in rounded form (£1m and £2m).

**Corrections made.** Labels and descriptions only; no calculation changed:
- "New orders suggested" → "Suggested purchasing value";
- "Stock value above need" → "Potential excess stock value";
- the sales-share statement was added;
- the "standard cost" wording was corrected to "recorded unit cost".

### 6.3 Safety-stock labels (wording only)

- **Labels everywhere:** "Safety stock (customer-recorded)" and "Safety stock (SCIE-calculated)". This covers:
  - Inventory, Planning, the reorder policy and the policy comparison, in both the new screens and the classic tabs;
  - "Safety stock used (…)" in the MRP tables, which follows the policy setting.
- **Settings banner:** reads "Safety stock used: customer-recorded".
- **Blank values:** a blank customer value now reads "customer-recorded safety stock is blank (not treated as zero)", with status Not Assessed. Blanks are still never treated as zero.
- **Service-level panel:** keeps its owner-approved wording, "Calculated raw-material safety buffer…".

### 6.4 Column mapping: assessment and proposal (not implemented)

**What exists.** A complete, tested import pipeline in `js/import/`, about 2,300 lines:
- read, clean, mapping, validate, adapter, engine-workbook and result-gate;
- 12 canonical tables (items, locations, stock, demand, sales_lines, suppliers, supplier_items, po_headers, po_lines, bom, production_orders, dataset);
- an explicit JSON mapping format, `CG-IMPORT-MAPPING` v1;
- strict cleaning that never guesses;
- a currency rule that needs active confirmation;
- an adapter that builds the engine's eight-sheet workbook and a gate that withholds unsafe outputs;
- tests: test-import-mapping (981), test-import-adapter (346), test-import-engine-map (276) and others.

**What stops a customer using it today:**
1. `index.html` does not load these scripts.
2. A mapping must be written by hand as JSON.
3. There is no screen to choose columns, confirm currency, see the validation report or reuse a saved mapping.

**Smallest useful improvement: a "Match my columns" screen.**
- **When it appears:** only when a chosen workbook does not have the exact sheet and column names.
- **For each required field:** a drop-down of the file's own headings. It is pre-selected only when a heading matches after ignoring case, spaces and underscores; nothing else is guessed. The customer confirms every choice, and confirms the currency.
- **Processing:** the screen builds the mapping JSON and runs the existing pipeline.
- **Results:** shown in plain English.
- **Saving:** the mapping can be downloaded as a file to load next time. Nothing is stored online.

**Effort:** about 3–5 working days, including tests and browser checks at desktop and phone width.

**Risks:**
- The canonical model differs from the eight engine sheets, for example sales lines and locations, so the first version should cover the eight-sheet layout only.
- Error wording needs care.
- It changes import behaviour, which needs your approval.

**Recommendation:** essential before customers use SCIE alone. Not needed for a consultant-led demonstration, where the data guide and template are enough. The exact-name requirement stays stated in the data guide.

### 6.5 Customer walk-through (browser emulation at 1280 px and 390 px; not a physical device)

**What was checked.** All 22 screens of the new navigation were opened with the demo data, at desktop and phone width. On every screen:
- no page errors;
- no clipped money figures;
- no page wider than the screen;
- no "Unavailable" placeholders;
- no development or internal terms (X1, WP, candidate, Stage, D-numbers, "golden", "owner") visible on screen.

**Fixed:**
- **Clipped figures:** long figures such as £1,988,107 overlapped the tile icon at desktop width. They are now sized to fit.
- **"Development build" labels:** "development build · X1 candidate · not a release" became "v0.7 pre-release".
- **Policy wording:** "Risk policy: workbook" became "Safety stock used: customer-recorded", and the comparison column now says which safety stock it uses.
- **Missing icon:** the missing favicon caused a 404 console error.

The Production area appears because Northstar has production data.

## 7. Tag-12 proposal, final (replaces section 1; not created)

**Proposed commit.** The commit that adds this section, which is the tip of `development/v0.7` after the second pass. The exact SHA is given in the owner report.

**What the guard reports.** Running the guard against Tag-11 (b1eabe9) gives 10 passed and 2 failed. Both failures are the approved changes awaiting Tag-12:
- the new confidence snapshot (LT-1 and ordering v1, with 120 permitted golden differences);
- 4 re-hashed protected lines: `compare-snapshots.js`, `snapshots/README.md`, `characterisation-lead-time-fallbacks.js` and `test-same-results.js`.

**Calculation or business-rule changes since Tag-11.** Only the changes already approved:
- LT-1;
- ordering v1;
- the service-level panel.

No calculation has changed since then. These were wording and presentation only:
- the findings;
- the welcome screen;
- the labels;
- the not-assessed reason text.

**Tests added:**

| Test | Checks |
|---|---|
| test-lt1-leadtime | 57 |
| test-service-level-panel | 12 |
| test-mrp-action | 10 |
| test-findings | 261 |

**Tests changed:**
- test-view-contract: 762 → 771 (new section checks; no existing check removed);
- check-protection: 497 → 503;
- characterisation-lead-time-fallbacks: LT-1 labels;
- test-same-results: registry.

**Full tier on the proposed code:** 83 tests passed (+ pre-flight) of 89.
- FAIL: only the Tag-11 guard.
- BLOCKED: test-fglt-note, phase2-comparison, test-paging-chrome. These are historical sources that are not available here.
- REDUCED: test-phase1 (57 of 101) and test-uom (110 of 164).

**What Tag-12 would do.** Tag-12 becomes the approved baseline the guard compares against. On the next GitHub run the guard should pass, so the fast functional tier runs on GitHub for the first time since Tag-11. Today the guard stops at step 1 and GitHub skips the functional tests.

## 8. Demo publication proposal (not published)

**What is published today.** The live demo page (artifact `e6f27b12…`) is the earlier "SCIE order recommendations" page. It was built from the candidate branch before ordering v1 was integrated. It still calls the ordering timing "experimental … not yet released", which is no longer true. It also has none of the following:
- the welcome screen;
- the findings;
- the new labels.

**It does not match the proposed commit.** It should be replaced, not refreshed.

**Recommendation.** Publish the application itself at the proposed commit as the demo: 31 files, about 1.5 MB. It loads the bundled fictional Northstar workbook with one click and runs entirely in the browser.

**Checked locally with a headless browser** (not a physical phone):
- it loads with no errors;
- the demo data is labelled "Demonstration data" on every screen and on the welcome card ("simulated data, not a real client");
- the findings say "it suggests, you decide";
- money figures are labelled as exposure, purchasing value or upper bound, never as losses or savings;
- nothing places orders or sends data anywhere.

**Wording to review before it goes out.** The header says "v0.7 pre-release". Republishing needs your approval.
