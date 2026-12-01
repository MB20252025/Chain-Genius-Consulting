# T7 real-data validation framework (version t7-framework-v3.3, 30 Nov 2026; supersedes v3.1 and v3.2 of the same day)

**Purpose.** T7 is the gate before any customer use of Fading Stage 1, or any Fading switch-over. It is measured on a customer's own
data against the customer's own product status list.

**Status:**
- **T7 has not been run: no real customer data is available.**
- Everything reported below is a **mechanics check on synthetic, constructed labels**, stamped "SELF-TEST: SYNTHETIC LABELS, NOT T7
  EVIDENCE". It is not evidence of real performance.
- **All thresholds are PROVISIONAL** (owner decision 4). They are not approved requirements.
- **`Active_YN` is not approved for automatic policy changes** (owner decision 5, Round 5). The classification rule below is analysed
  inside T7 only; the engine does not use it.

## 0. What changed in v3 (Round 5)

| Change | Why |
|---|---|
| **`--check`**: a readiness report on a customer workbook, before any T7 run. It lists the signals present and how complete they are (`Active_YN` values and coverage, forecasts, allocations, production orders, families, unit costs), stale-looking flags, truth-file coverage, and which measures will be measurable (for example fewer than 10 observable discontinuations). | the first step of a genuine customer validation: find out in minutes whether the data can answer the questions |
| **`--template`**: a truth-file template listing every finished good, with the workbook's `Active_YN` and last month with demand as **reference columns only**. `class` and `source` are blank. | the customer fills in the statuses; the tool never pre-fills a class, so a copied flag cannot become "ground truth" |
| **`--status-history`**: monthly snapshots of `Active_YN`, forecast, allocation and open production orders (a stand-in for History V2, §8). The rule is then applied **at every cut** with that month's signals. | without it, only the latest upload's signals exist (W5): classification delay and switching cannot be measured, and the replay is optimistic |
| **High-value products**: A/B/C by consumption value (last 12 months' units × unit cost). Errors and consequences by A/B/C; every misclassified A product listed with its value, units not served and excess under Stage 1 and the rule. | an error on an A product can matter more than many on C products |
| **Signal quality**: `Active_YN` = N precision and coverage against the truth; costly N flags (on paused or active products); stale-looking flags (N with demand in the last 3 months; Y with no demand for 12 months); for each forward signal, how often it appears on paused against discontinued products, marked "does not separate" above 10% on discontinued | stale flags, conflicting labels and routine signals (W6) |
| **Units served first**: every consequence row now leads with demand served, units not served and units wanted. Stock-out events are kept as a secondary column. | W2: event counts can rise while service improves |
| `shadowV4` in the A/B/C table | so the Stage 1 effect (Stage 1 − v4) is separated from the whole shadow's effect (Stage 1 − approved) |

## 1. What changed from v1

| Change | Why |
|---|---|
| A fourth ground-truth class, **`unknown`** | customers often do not know a product's status. Unknown products are reported, excluded from accuracy, and always treated as uncertain (Stage 1). |
| Optional columns **`previous_class`** and **`status_changed_month`** | to record changing customer statuses (for example paused, later discontinued) and to report how they were classified |
| **Status signals read from the workbook:** `Active_YN` (Products), `Forecast_Units` in the latest month (Demand History), `Allocated_Qty` (Inventory), open production orders (Production Orders: status not complete, closed or cancelled, and due no earlier than the latest month) | to test the customer-supplied and forward-looking information (round 4, item 1) |
| **Classification analysis** of the proposed rule (`PAUSED-VS-DISCONTINUED-INVESTIGATION.md` §3): discontinued only if `Active_YN` = N **and** there is no forward signal; a forward signal → likely paused; `Active_YN` = N with a forward signal → conflict; nothing → uncertain. Conflict, likely paused and uncertain all mean **Stage 1**. | **Demand history alone never makes a product discontinued.** Uncertain products default to Stage 1. This is an analysis inside T7 only; **the engine does not use these signals**. |
| **Classification results:** a confusion matrix (truth × classification) for all products and for products suspected at the last cut; error counts (e = paused or active products called discontinued, the costly error; f = discontinued products not called discontinued, which costs stock only); a signal audit (how often each signal is present, by truth class); a list of changed statuses | to measure false classifications |
| **A replay policy `subState`:** while a product is suspected, it gets the approved policy if classified discontinued, otherwise Stage 1 | to measure the stock and stock-out consequences of the proposed rule against Stage 1, approved and v4 |
| **Common opening stock** (`--opening approved`, the new default): every policy starts the replay with the same stock (approved ROP + recent average month). `--opening own` gives the v1 method. | Round 4's T4 (a) root-cause work: giving each policy its own opening stock credits it with stock it never decided to buy. This is a minor effect (0.02–0.09 on the long-fade excess ratio), but it is a measurement flaw. |

## 2. Inputs

- **The workbook:** the customer's standard SCIE workbook, as uploaded. At least 36 months is recommended for 12 cuts.
- **The ground truth:** a CSV supplied **by the customer**, one row per product.

| Column | Required | Meaning |
|---|---|---|
| `sku` | yes | the product |
| `class` | yes | `active`, `paused`, `discontinued` or `unknown` |
| `last_intended_sale_month` | for discontinued | YYYY-MM |
| `pause_start_month` | for paused | YYYY-MM |
| `return_month` | for paused, if returned | YYYY-MM |
| `reason` | recommended | for example seasonal, supply interruption, replaced by SKU X, end of life |
| `source` | **yes** | who or what system says so |
| `recorded_on` | recommended | when |
| `previous_class`, `status_changed_month` | optional | an earlier status and when it changed |

**Refusals:** synthetic, self-test or constructed sources are refused outside `--self-test`. A missing source, an invalid class or
missing dates are refused with the row number.

**Data protection:** real files and results stay outside the repository. `--out` must point outside it.

## 3. What it measures

**Detection:**
- recall of discontinued products within 6 months of the last intended sale;
- detection delay;
- discontinuations before the window (reported, not counted);
- false suspicion among active products (suspected product-months ÷ product-months);
- suspicion of paused products during the pause (not an error in itself: Stage 1 is meant to protect them);
- the exit lag after demand returns;
- everything by demand pattern and `Product_Family`.

**Classification (from the latest upload's statuses):** the confusion matrices, errors e and f, the signal audit and the changed
statuses described in §1. Without `--status-history`, the snapshot fields are only known for the latest upload, so the
classification is made once, at the last cut, and applying it to every cut in the replay is **optimistic**. With `--status-history`
(v3), it is made at every cut with that month's signals, and the delay and switching of the classification are reported (`perCut`).

**Consequences:** a day-by-day replay of the months after each cut (real monthly units over calendar days, seeded, the same for every
policy; each product's engine lead time; lost sales; common opening stock). It covers approved, v4 shadow (reorders), v4 literal
(run down), Stage 1 and `subState`. It reports, in this order (v3):
- **demand served and units not served (the primary service measures)**;
- average stock value;
- hindsight excess (stock not needed in the next 90 days);
- stock-out events per product-year (secondary: W2);
- the same by A/B/C value class (§0).

These are inventory values, not money.

## 4. Provisional thresholds and decision table (review triggers only; nothing changes policy automatically)

| Observation | Provisional value | Review action |
|---|---|---|
| Discontinuation recall within 6 months | ≥ 90% | below: report and hold. No detection change without approval. |
| False suspicion, active products | ≤ 2% | 2–5%: report and hold the design. Above 5%: prepare a detection redesign proposal before any switch-over. |
| Stage 1 ÷ approved excess on discontinued products | — | ≥ 1.46: investigate Gated-6. 1.30–1.46: consistent with synthetic. Below 1.30: assess whether the synthetic T4 (a) failure was unrealistic. |
| Share of the range discontinued | — | below 2%: small exposure. 2–10%: assess the aggregate value. Above 10%: material exposure; investigate Gated-6. |
| **New: paused products called discontinued (e)** | proposed ≤ 5% (for you to set) | above: the status-based rule is not safe on this customer's data. Report it; do not adopt the rule. |
| **New: `Active_YN` coverage** | — | the share of discontinued products with `Active_YN` = N. Below about 90% coverage, the rule cannot close T4 (a): synthetic replay, §6. |
| **New: forward-signal audit** | — | per signal, presence by class. A signal present on many active products (for example routine allocations) carries no information. |

## 5. Running it

```
node t7-evaluate.js --check --workbook <customer.xlsx> [--truth <truth.csv>] --out <outside the repo>.json   # readiness, reads only
node t7-evaluate.js --template --workbook <customer.xlsx> --out <outside the repo>.csv                      # truth-file template
node t7-evaluate.js --workbook <customer.xlsx> --truth <truth.csv> --out <outside the repo>.json [--cuts 12] [--lead <days>]
                    [--opening approved|own] [--status-history <signals.csv>]
node t7-evaluate.js --self-test --out <file>         # mechanics check only (synthetic labels); exits 1 if a mechanics check fails
```

**Status-history file** (`--status-history`): one row per product and month: `sku, month (YYYY-MM), active_yn, forecast_units,
allocated_qty, open_po_qty`. Months must be YYYY-MM and quantities numbers of 0 or more; anything else is refused with the row number.
A cut whose month has no row for a product is classified uncertain (Stage 1).

**Suggested sequence for the first customer:** `--check` on the workbook → `--template` → the customer fills in `class`, the dates
and `source` → `--check` again with the truth file → the full run (with `--status-history` if the customer can supply past statuses).

## 6. Mechanics check v2 (SYNTHETIC; NOT T7 EVIDENCE): `t7-selftest-output-v2.json` (kept; v3 is in §7)

**Set-up.** 100 constructed products: 45 active, 5 unknown, 30 discontinued, 20 paused.
- `Active_YN` = N on 18 of the 30 discontinued products (a customer who keeps the flag for 3 in 5).
- Forward signals on 15 of the 20 paused products.
- Two stale `Active_YN` = N flags on paused products, one with and one without a forward signal.
- One discontinued product recorded as previously paused.

**Results.** The tool reported exactly the constructed cases:

| Measure | Result |
|---|---|
| Confusion | discontinued: 18 called discontinued, 12 uncertain. Paused: 14 likely paused, 4 uncertain, **1 conflict (kept on Stage 1)**, **1 called discontinued (the stale flag with no forward signal: error e)**. Active and unknown: all uncertain. |
| Signal audit | `Active_YN` = N on 18/30 discontinued and 2/20 paused; forward signals on 15/20 paused and 0 elsewhere |
| Changed statuses | 1 (paused → discontinued), classified discontinued |
| Detection | 10 discontinuations in the window, all detected in 5–6 months; 20 before the window; 0 of 45 active products suspected (v1 run: 1 of 50); paused products suspected in 77% of pause months; exit lags 0–1 month |
| Replay | the misclassified paused product shows up as extra stock-outs under `subState` (intermittent paused: 2.8 against 2.6 stock-outs per product-year under Stage 1). The rule is visible in the consequences, as intended. |
| Opening stock | discontinued-product excess, Stage 1 ÷ approved: 1.03 with common opening stock, 1.07 with own opening stock |

**Real-data caution found while building it.** The synthetic library copies Northstar's non-zero `Allocated_Qty` onto every product.
On a real file, routine allocations could make every product look "wanted". That is why the signal audit reports presence on
*active* products too.

## 7. Mechanics check v3 (SYNTHETIC; NOT T7 EVIDENCE): `t7-selftest-output-v3.json`

**Set-up** (the same 100 constructed products as v2, with constructed monthly status snapshots):
- `Active_YN` = N on 3 of every 5 discontinued products, set **three months after** the last intended sale (a customer who updates
  the flag late);
- one discontinued product keeps a routine allocation (a forward signal that hides it);
- forward signals on half the paused products (forecast) and every fourth (allocation) during the pause;
- two stale N flags on paused products from two months into the pause (one with a forward signal);
- one premature N on the **highest-value active product** in its last two months, while it is still selling.

**The tool checks itself** (12 mechanics checks, all PASS): every check is a statement about the constructed signals, so it tests the
tool, not the engine or the rule.

| Measure | Result (synthetic) |
|---|---|
| Confusion | active: 44 uncertain, **1 called discontinued** (the premature flag). Paused: 14 likely paused, 4 uncertain, 1 conflict, **1 called discontinued** (e). Discontinued: 17 called discontinued, 1 conflict (the routine allocation), 12 uncertain (f = 13). |
| `Active_YN` = N | 21 flags: precision 0.857, coverage of discontinued 0.60; **3 costly flags** (2 paused, 1 active) |
| Stale-looking | N with recent demand: 11 (9 discontinued products still selling residual stock, 2 paused): **a prompt for the customer, not an error count** |
| Forward signals | forecast: 50% of paused, 0% of discontinued (separates). Allocation: 25% of paused, 3.3% of discontinued (separates on this data). Production orders: none. |
| With status history | the rule calls 17 discontinued products discontinued **3 to 10 months after** the last intended sale (the late flag shows as delay); 32 classification changes over 26 products. Without the history: 0 changes (not measurable). |
| High value | A = 27, B = 23, C = 50 products. The premature N on the top active product is listed as an A error, with **0 units not served**: it was never suspected, so the rule never acted on it. |
| Units not served (A products) | approved 0, v4 512, Stage 1 74, rule 74. On paused intermittent products the misclassified paused product costs 5 units under the rule (37 against 32 under Stage 1). |

## 8. History V2: what T7 needs stored (for the History V2 task, already approved as future work)

History V1 stores forecasts, profiles and shadow results per upload, but **not the status signals** (W5). For T7 to measure delay,
switching and stale flags on real data, each History V2 snapshot needs, per finished good:

| Field | Source | Why T7 needs it |
|---|---|---|
| `Active_YN` as uploaded (raw text, not cleaned) | Products | classification at each upload; when the flag changed; stale flags |
| `Forecast_Units` for the upload's last month (and the next 3 if supplied) | Demand History | forward signal at each upload |
| `Allocated_Qty` | Inventory | forward signal; whether allocation is routine (share of products with one) |
| open production order quantity and due month | Production Orders | forward signal |
| months without data at the end (the Round 5 warning count) | engine | separates "rows stopped" from "demand stopped" |
| profile segment and Fading reason | engine (already stored) | suspected state at each upload, for switching |
| unit cost | Products | A/B/C at each upload |

The status-history CSV in §5 has exactly the shape these fields would export to, so a History V2 file could feed T7 directly.
**Nothing here changes the History V1 format**; changing the format needs your approval.

## 9. Real-world readiness, before the customer supplies labels (v3.1, Round 6)

**No genuine customer workbook is available.** Nothing below is a real-world result. This section is the process, and the check
that runs it.

`node t7-evaluate.js --check --workbook <customer.xlsx> --out <outside the repo>.json [--status-history <signals.csv>]`
reads the workbook only. It runs the unchanged engine once on the whole workbook, to count the products today's detection suspects,
and reports the following.

### 9.1 Columns

| Need | Sheet | Columns | If missing |
|---|---|---|---|
| **Required** | Demand History | `Month_Start`, `SKU`, `Units_Sold` | T7 cannot run |
| **Required** | Products | `SKU` | T7 cannot run |
| Required for the replay and value measures | Products | `Standard_Cost_GBP` or `Unit_Cost_GBP` | products without a cost are left out of value and A/B/C measures |
| Required for the replay | Inventory | `Item_ID`, `On_Hand_Qty` | engine rules apply (as for any upload) |
| Optional signal | Products | `Active_YN` | the customer-stated rule cannot be analysed |
| Optional | Products | `Product_Family` | no results by family |
| Optional signal | Demand History | `Forecast_Units` | no forecast signal |
| Optional signal | Inventory | `Allocated_Qty` (and `Item_Type`) | no allocation signal |
| Optional signal | Production Orders | `SKU`, `Planned_Qty`, `Order_Status`, `Planned_Finish_Date` | no open-order signal |

### 9.2 Data problems reported

- the number of months; calendar gaps between workbook months;
- rows without a date or SKU, and negative or non-numeric units;
- duplicate product-months;
- demand products missing from Products, and the reverse;
- products without a unit cost;
- **products whose rows stopped before the last month**, by number of months. These are unknown, not zero (Round 6 rule), and
  are the first products to ask the customer about.

### 9.3 A verdict for each signal

| Signal | Possible verdicts |
|---|---|
| `Active_YN` | MISSING; INCOMPLETE (< 95% filled); UNRELIABLE (values other than Y/N); PRESENT BUT UNINFORMATIVE (no N); USABLE FOR COMPARISON (never for policy: decision 5) |
| `Forecast_Units` | MISSING; NOT AVAILABLE FOR THE LAST MONTH; UNRELIABLE (more than 80% equal the same month's sales: looks copied from actuals); USABLE (forward-looking content still to confirm) |
| `Allocated_Qty` | MISSING; UNRELIABLE AS A SIGNAL (more than 50% of products allocated: routine, W6); USABLE |
| Open production orders | MISSING; UNRELIABLE (no SKU or status column); PRESENT BUT EMPTY (nothing open and due); USABLE (status meanings to confirm) |

Each signal also shows how many **quiet products** (no demand for 6 months) and how many **currently suspected products** carry
it. Those are the products where the signal would matter.

**Status history:** NOT AVAILABLE from a workbook alone. It is a single snapshot, so delay and switching cannot be measured (W5).
With `--status-history` it reports the months, coverage and usability (12 or more months: usable).

### 9.4 What cannot be validated without the customer

The report lists these every time (`needsCustomerInput`):
1. each product's status, with dates and a named source;
2. whether `Active_YN` is maintained, by whom, and how quickly;
3. what each Production Orders status means;
4. whether `Forecast_Units` is a plan or a copy of history;
5. whether allocations are routine;
6. any past exports of the signals;
7. for products whose rows stopped, whether they are still sold.

### 9.5 Example: the Northstar demo workbook (SYNTHETIC; a fixture, not customer data)

`readiness-example-northstar.json`:
- **TOO SHORT** (12 months; 24 needed);
- `Active_YN` all Y (**uninformative**);
- every product allocated (**unreliable as a signal**);
- every production order Complete (**present but empty**);
- forecasts present for the last month, 5.8% equal to the same month's sales (**usable, to confirm**);
- no status history.

This is what the check is for: it would have told a consultant in seconds that this workbook cannot support T7.

### 9.6 Process for the first customer

1. Run `--check` on their workbook and send them the column list, the stopped-rows list and the `needsCustomerInput` questions.
2. Run `--template` and ask them to fill in `class`, the dates and `source`, starting with:
   - the suspected products;
   - the products whose rows stopped;
   - the high-value products.
3. Ask for past exports of `Active_YN`, allocations and open orders (to make `--status-history`).
4. Run `--check` again with the truth file, then the full T7 run.
5. Report T7 results as REAL only if every label has a real source. Otherwise they stay labelled synthetic or partial.

**Missing evidence today:** a genuine customer workbook, customer status labels, and any status history.

## 10. v3.2 and v3.3 (Rounds 7 and 8, 30 Nov 2026)

| Version | Change | Why |
|---|---|---|
| v3.2 | A month with no row is **unknown** in the replay. It is left out of demand served and units wanted, and from the excess measure when it falls in the next 90 days. `unknownDemandDays` is reported. Stale checks separate "recorded zero" from "no rows" (`Y_noRows12Months`). | amendment A2: on a real workbook with stopped rows, v3.1 would have read missing data as zero demand |
| v3.3 | **`--history <file>`**: a SCIE History V2 file (`.json` or `.json.gz`), read and verified by the engine's own V2 code. See below. | genuine customer data can arrive as a SCIE history file, with no CSV preparation |
| v3.3 | **High-value exposure, without labels** (`--check`): the A products (first 80% of recorded consumption value) that carry a signal making a classification error possible. These are: suspected now; rows stopped; N with recent demand; N with a forward signal; blank `Active_YN`; Y with no rows for 12 months; quiet for 6 months but not N. Each is listed with its value. | to ask the customer about the products where a wrong status costs most, before any labels exist |
| v3.3 | **Per-cut classification uses the latest snapshot at or before each month**, not only an exact-month snapshot. | uploads are not always monthly. With exact months only, every month between uploads read as "no information", which created false switching. |

What `--history` provides:
- **status history:** its verified signal snapshots;
- **labels:** its customer statements, used when no `--truth` is given. Each product takes its latest effective statement; products
  with conflicting statements are left out and listed. The source is recorded as `customer statement (<role>)`.
- **safety:** unverified signal snapshots are not used. A log that does not verify gives no labels.

**Integration check (SYNTHETIC):** `tools/round8/t7-history-integration.js`, with outputs in `fading-stage1/round8/t7-history-integration/`.
- **Set-up:** 90 constructed products; 4 uploads, each captured with signals; 91 constructed statements in roles only, including
  one deliberate conflict.
- **`--check --history`:**
  - READY FOR T7, with 2 limitations;
  - status history: 4 snapshot months (SHORT: under 12);
  - labels: 29 discontinued, 20 paused, 40 active;
  - the conflicting product left out and listed.
- **The full T7 run with `--history`:**
  - classified at every cut from the snapshots;
  - 0 costly classification-months;
  - 29 discontinued products not called discontinued: their constructed `Active_YN` stayed Y, so the rule cannot see them. This is
    the expected mechanics result.
- **These are constructed statements**, so this demonstrates the mechanics only. **It is not T7 evidence.**

**Self-test v3.3:** 15/15 mechanics checks. The consequences are identical to v3.2: the self-test's snapshots are monthly.

**Still missing for genuine validation:** a real customer workbook and real statements (or a real History V2 file built from
uploads over time).
