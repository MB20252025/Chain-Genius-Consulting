# Fading Stage 1: corrected specification, executable tests and synthetic validation (29 Nov 2026)

**Status:** specification and analysis only. **Stage 1 is not implemented.** No production code, protected test, registry entry
or frozen document was changed, and nothing was committed. The Stage 1 policy exists only inside the analysis harness
(`tools/fading-stage1/`). **All evidence is synthetic.** Nothing has been validated on real customer data or tested on a phone.

> "The current Fading A1 results measure policy behaviour on false-positive intermittent/lumpy products, not genuine fading
> products. They are therefore not evidence of Fading performance and must be labelled invalid, rather than simply not met."

**Supersedes:** `FADING-STAGE1-SPEC.md` (the proposal of the last round), adding the owner's settled decisions 1–7 of 29 Nov 2026.

## Headline results (synthetic, measured; 3 seeds × lead times of 30 and 60 days)

| Test | Result |
|---|---|
| T1: floor on reorder point **and** safety stock, every suspected product-cut | **pass**: 4,157 product-cuts per lead time, 0 exceptions |
| T2: intermittent/lumpy never below their own policy or the approved one; everything unflagged identical to today's shadow | **pass**: 31 flagged cuts, 0 exceptions; 18,883 unflagged cuts, all identical |
| T3: demand served ≥ approved − 2 points, every group and seed | **pass**: worst −0.83 points (genuine fades, seed 20261205, 30 days) |
| T4 (a): genuine-fade excess ≤ 1.05 × approved | **FAIL**: library fades 1.16–1.23; long fades 1.44–1.64 |
| T4 (b): gap-return stock-outs ≤ approved | **pass**: 0.39–0.91 vs 1.91–2.85 per product-year |
| T5: both existing detection routes, boundaries, missing months, returning demand, precedence | **pass**: 21/21 hand-derived cases. One of my hand expectations was wrong and was corrected from the rule, not from the output (§5). |
| T6: approved outputs against Tag-7 | baseline only: 25/25 identical on today's code (no implementation exists to test) |
| T7: real customer data | defined; not executable |

**The T4 failure is real, and the floor is not its cause.**
- **Most of it is the Occasional policy itself.** Its bootstrap draws on the last 24 months, so pre-fade demand keeps the
  reorder point high long after demand has stopped.
- **The floor adds at most 0.2% to excess** in any group and seed (Stage 1 compared with the Occasional policy alone).
- **For library fades, 11–21 points of the 16–23% excess over approved already exist in today's shadow** before detection.
  Stage 1's own increment there is +0.9% to +4.2%.

Safeguard options were measured (§6). None makes T4 (a) pass. **This is a decision for you before implementation.**

---

## 1. Settled owner decisions (applied as given)

1. Existing Fading detection is kept unchanged. Products enter and leave the suspected state automatically. There is no
   confirmed state in Stage 1.
2. Suspected products use the Occasional policy.
3. Mandatory floor: suspected ROP = max(Occasional ROP, approved ROP). Safety stock never falls below the approved method's.
4. Normal reorder suggestions continue. There is no automatic "no reorder" decision.
5. Review flags are advisory only and recorded in forecast history. Six uploads and 12 or more months may add wording, never
   change policy.
6. No evidence-only confirmation. Z9, Z12, Z15 and K9 are rejected as confirmation rules. Z12 is advisory wording only.
7. The Fading A1 statement above.

---

## 2. The real implementation (investigated): what Stage 1 would touch

| Area | Where (today's code) | Behaviour today | Relevance |
|---|---|---|---|
| Fading detection | `js/forecasting.js` `CGProfile.profile`, lifecycle block lines 161–167; precedence lines 168–172 | Zero route: trailing recorded zeros z ≥ max(5, ⌈4 × ADI_before⌉), with ≥ 4 demand months among the last 24 recorded months up to the last sale. Collapse route: the mean of the last 6 recorded months ≤ 25% of the median of the 18 recorded before, with ≥ 8 of them and ADI ≤ 1.32. Blanks are skipped; the "zero" blank-month answer fills them. **Precedence: New > Too little history (fewer than 12 usable or fewer than 4 demand months in the 24-month window) > Fading > pattern segment.** | Unchanged (decision 1). The precedence creates the 24-month exit (§3, S3). |
| Today's Fading policy | `CGShadow.policy`, line 276–278 | `fin(F.f[0] × L, 0, {noOrder: true})`: no safety stock, `order = 0`, `policy = 'run down'` | **Replaced** by Stage 1 |
| Occasional policy | `CGShadow.policy`, lines 303–312 | rate = the approved forecast (selection is off for Occasional since v4); lead-time demand = the approved month-by-month forecast summed over the lead time; with ≥ 12 windows: ROP = max(mean, demand-served point on 1,000 bootstrap totals of the **last 24 months**, the service percentile of those totals); SS = ROP − mean | Reused unchanged as the suspected policy (decision 2) |
| Approved method | `js/calculations.js` line 222 | `ssR = z·√(lt·(sg/√DPM)² + (d·ltS)²)`, `ropR = d·lt + ssR` (calculated policy, `CFG.z`). `ropU`/`ssU` (line 223) = the workbook policy unless `CFG.pol` = 1 | The floor uses **`ropR` / `ssR`**, the same baseline the shadow already reports against (`forResult`: `tot.ssApproved += x.ssR`) |
| Order suggestion | `CGShadow.policy` `fin()`, lines 261–265 | when position ≤ ROP: `ceil(ROP + max(mon, mon·rev/DPM) − pos)`, then MOQ and pack rounding; `noOrder` suppresses it | Stage 1 passes no `noOrder` (decision 4) |
| Shadow totals and ranking | `CGShadow.forResult`, line 353 | sums `p.ss`, `p.exVal`, `p.orderValue`; cash release = (`ssR` − `p.ss`) × cost | Picks up Stage 1 values automatically |
| Forecast history | `js/engine/engine-api.js` `hSnapshot` (line 197) | records `profile.segment` ('Fading'), `profile.flags`, `inventory.shadow.ss/rop`, `methodSets.shadow` = `CGShadow.VER` | The suspected state is recorded through the existing segment column; Stage 1 values through ss/rop; a version bump marks the change (spec rule 5). **No V1 layout change is needed** (§3, R4). |
| Preview screens | `js/ui/screens.js` `preview3c` (line 187), evidence cards from `p.why` | shows `why` text | the flag wording (R1–R3) goes into `why` |

---

## 3. Corrected Stage 1 specification

### S: classification

- **S1. Entry:** exactly today's detection (§2). The suspected state is `P.segment === 'Fading'`. Its route and evidence are
  taken from `P.why` (zero route: "the last *n* recorded months are all zero, after regular demand"; collapse route: "demand in
  the last 6 months averages *x*% of the typical month before").
- **S2. Automatic exit:** the state ends at the first upload at which detection no longer holds. Measured (T5 and the exit-lag
  run):
  - **Zero route:** one sale ends it, unless the collapse route then holds.
  - **Collapse route:** it ends only when the 6-month mean is back above 25% of the typical month. **One sale after 5 zero
    months is not enough** (mean 1.67 ≤ 2.5); two are.
  - **Gap-return series** (synthetic): one month after demand returns, 70–85% of products with 6- or 9-month gaps are still
    suspected, and none by 4 months after. Products with 12- or 15-month gaps exit at once.
- **S3. The 24-month no-demand case:** by precedence, once fewer than 4 demand months remain in the 24-month window, the
  product becomes **"Too little history"**, not Fading. Its shadow policy is then "none" and **the approved figures stand**
  (`forecasting.js` line 275). T5 cases P2–P4 confirm the exit at exactly 21 trailing zero months for a regular product. So
  Stage 1 never meets a product with no demand at all in its window. The analysis counted 0 suspected product-cuts without
  demand in the last 24 months.
- **S4. No confirmed state** (decision 1).

### P: policy of a suspected product (x = the engine's `R.fg` row, F = the approved forecast, P = the profile)

1. `occ = CGShadow.policy(x, F, {…P, segment: 'Occasional'}, last, o)`: the unchanged Occasional policy.
2. **Safety stock:** `SS = max(occ.ss, x.ssR)`. `x.ssR` is ignored only if it is not finite; analysis found 0 such cases.
3. **Reorder point:** `ROP = max(occ.rop, x.ropR)` (decision 3).
4. **Lead-time demand shown:** `occ.ltDemand`. *Note:* under P2 and P3 together, ROP ≠ lead-time demand + SS in **about 40% of
   suspected product-cuts** (measured, §6 R2). A consistent alternative is in §6.
5. **Order suggestion:** the shadow's own formula (`fin()`) at that ROP, with `mon = occ.monthDemand`; MOQ and pack rules
   unchanged; `policy = 'reorder point'`; **no `noOrder`** (decision 4).
6. **Basis label:** `basis = 'suspected fading (occasional policy, approved floor)'`, `estimated = false`.
7. **Excess and shortage indicators:** `exNeed = occ.monthDemand × CFG.excess / DPM + SS`; shortage risk = available <
   lead-time demand (as for Occasional).

### R: review flag (advisory; never changes policy)

- **R1. Wording at entry**, appended to `why`:
  - "Demand may be fading: {n} recorded months with no sales after regular demand" (zero route), or "sales down to {x}% of the
    typical month" (collapse route);
  - then "Stocked as an occasional seller, never below the approved reorder point; please review whether to keep stocking it."
- **R2. Timing:** at detection only. Measured: 0% of genuine fades in the first 3 months, 2.5–12.5% at 4 months, 85–90% at 5,
  100% from 6.
- **R3. Extra wording** (no policy effect):
  - when the zero run has reached 12 or more recorded months: "12 or more months without sales" (the Z12 wording);
  - when the product has been suspected at 6 or more consecutive uploads: "Long period without sales: consider confirming
    whether this product is discontinued".

  The upload count needs the customer's forecast-history file. **Without it, the upload count is not available**, so only the
  months wording can appear (risk R6).
- **R4. History:** the suspected state is recorded by the existing `profile.segment` = 'Fading' column, and the Stage 1 values
  by `inventory.shadow.ss/rop`. `methodSets.shadow` gets a new `CGShadow.VER`, so v4 and Stage 1 snapshots are different method
  sets (spec rule 5). The flag text itself is **not** stored: V1 has no field for it, and adding one would change the frozen
  layout. It is regenerated from the stored segment and the data.

---

## 4. Executable acceptance tests

**Datasets and seeds.** These are defined exactly in `tools/fading-stage1/common.js` `groups()`; seeds 20261205, 20261212,
20261128.

| Group | Size | Construction |
|---|---|---|
| genuine | 40 | library `fading`, variant full |
| longFade | 80 | each library smooth or erratic series set to 0 (alternate series: cut to 3–12%) from month 14, 18 or 22 |
| intermittent | 40 | library |
| lumpy | 40 | library |
| gapReturn | 80 | each library smooth or erratic series with 6, 9, 12 or 15 zero months ending at month 30; demand returns from month 31 |
| other | 360 | every other library pattern |

**Lead times:** 30 and 60 days. **Decision points:** months 24–35, each made with months 0…m−1 known, through the unchanged
engine (`analyse()`, `CGEngine.profiles()`, `fcAll()`, `CGShadow.policy`).

| # | Exact calculation | Pass | Fail | Executed? |
|---|---|---|---|---|
| **T1** | Every suspected product-cut with demand in the last 24 recorded months | ROP_s > 0; ROP_s ≥ `x.ropR`; ROP_s ≥ occ.rop; SS_s ≥ `x.ssR`; SS_s ≥ occ.ss; `policy` = 'reorder point' | any one exception | **yes**: 0 exceptions in 4,157 cuts per lead time |
| **T2** | (a) suspected intermittent and lumpy cuts; (b) every unflagged cut of every group | (a) ROP_s and SS_s ≥ occ (= own segment) and ≥ approved; (b) Stage 1 output identical, field for field, to today's shadow | any exception | **yes**: (a) 31 cuts per lead time, 0 exceptions; (b) 18,883 cuts per lead time, all identical |
| **T3** | Rolling replay of months 24–35 day by day. The ROP is updated monthly from that month's decision. Order quantity = mean of the last 12 known months, the same for every policy. The daily demand generator is fixed per product. Demand served = Σ served / Σ demanded, per group, seed and lead time | Stage 1 ≥ approved − 0.02, in **every** group and seed | any group or seed below | **yes**: all pass |
| **T4** | The same replay: average stock £ (on hand × cost), hindsight excess £ (stock not needed in the next 90 days), stock-out events and stock-out days per product-year | (a) genuine and longFade: excess_s ≤ 1.05 × excess_approved; (b) gapReturn: stock-outs_s ≤ stock-outs_approved | (a) or (b) violated in any seed or lead time | **yes**: (a) **fails** in all 12 group-seed-lead-time cases; (b) passes in all 6 |
| **T5** | 21 hand-built series through `CGProfile.profile` (`run-t5-detection.js`): zero-route boundaries (4/5 zeros regular; 7/8 intermittent); blanks inside and after the run; the "zero" blank answer; returning demand (1 and 2 sales); collapse at exactly 25% and at 25.5%; irregular demand before; fewer than 8 months before; New precedence; the 24-month no-demand case; exit to too little history at 21 zeros | every case gives the hand-derived segment and reason | any difference | **yes**: 21/21 |
| **T6** | `stage3-design/stage3c/phase1/equivalence.js` Tag-7 against the implementation, emulation and `RUN=1` modes, the 25 workbooks (23 fixtures, 5,000 × 36, optional-columns library) | 25/25 identical in both modes | any difference | **baseline only**: 25/25 identical (RUN mode) on today's code, `fading-stage1/t6-baseline-equivalence.txt`. To be rerun on the implementation. |
| **T7** | Real data, before any switch-over: per customer dataset (≥ 50 products, ≥ 24 months), the customer's list of discontinued and paused products as ground truth; rerun T1–T5 on the customer's own history; report per segment where n ≥ 10. **Real data stays local** (data protection rules). | suspected-state recall of discontinued products ≥ 90% within 6 months; false suspicion of still-active products ≤ 2% of product-months; T3 and T4 criteria met on the replay | any criterion missed, or no ground-truth list | **no**: needs your data and approval |

**Reproduction** (from `stage3-design/stage3c/phase2`, with `NODE_PATH` holding `xlsx`):

```
node tools/fading-stage1/run-t1-t4.js 30 > fading-stage1/t1-t4-lt30.json     # T1-T4, about 1 minute
node tools/fading-stage1/run-t1-t4.js 60 > fading-stage1/t1-t4-lt60.json
node tools/fading-stage1/run-t5-detection.js > fading-stage1/t5-detection.json   # exit 1 if any case differs
node tools/fading-stage1/run-exit-lag.js > fading-stage1/exit-lag.json
python3 tools/fading-stage1/summarise.py > fading-stage1/summary.json
```

T6 baseline: `RUN=1 NEWREAD='{"cellText":false,"cellHTML":false,"dense":true}' node stage3-design/stage3c/phase1/equivalence.js <tag-7 app> <app> tests/fixtures <5000x36.xlsx> <optional-columns workbook>`.
The last two workbooks are regenerated by `tests/stage3c/perf-phase1.js` and `tools/make-optional-columns-workbook.js`.
All runs are deterministic (fixed seeds, no clock).

---

## 5. Results (synthetic, measured)

**Demand served, Stage 1 minus approved, in points** (T3; seeds 20261128 / 20261205 / 20261212):

| Group | 30 days | 60 days |
|---|---|---|
| genuine | +0.38 / −0.83 / +0.01 | +0.03 / −0.02 / 0.00 |
| longFade | 0 / 0 / +0.45 | 0 / 0 / +0.04 |
| intermittent | +1.45 / +1.30 / +1.54 | +2.18 / +1.70 / +2.34 |
| lumpy | +10.7 / +10.6 / +10.6 | +10.0 / +11.0 / +8.9 |
| gapReturn | +4.8 / +6.8 / +7.7 | +8.0 / +11.0 / +11.2 |
| other | +0.7 / +0.9 / +0.7 | +0.9 / +1.2 / +1.1 |

**Excess £: Stage 1 ÷ approved (T4 a), and Stage 1 ÷ today's shadow (the Stage 1 increment alone):**

| Group | 30 days ÷ approved | 30 days ÷ today's shadow | 60 days ÷ approved | 60 days ÷ today's shadow |
|---|---|---|---|---|
| genuine | **1.16 / 1.23 / 1.20 (fail)** | 1.009 / 1.016 / 1.038 | **1.18 / 1.18 / 1.16 (fail)** | 1.012 / 1.016 / 1.042 |
| longFade | **1.60 / 1.44 / 1.58 (fail)** | 1.57 / 1.77 / 1.92 | **1.59 / 1.50 / 1.64 (fail)** | 1.76 / 1.79 / 1.88 |

**Gap-return stock-outs per product-year (T4 b), approved → Stage 1:**
- 30 days: 2.16 → 0.39; 2.35 → 0.51; 1.91 → 0.41 (pass);
- 60 days: 2.85 → 0.61; 2.70 → 0.91; 2.54 → 0.58 (pass).
- Gap-return stock costs +44% to +76% against approved.

**The floor in practice** (per seed, about 1,390 suspected cuts):
- the ROP floor binds in 3–7% of cuts;
- the SS floor binds in 39–45%;
- the floor raises the ROP over the Occasional ROP by 2.7–7.3 units on average;
- its effect on excess is at most +0.2%.

**Switching between states.**
- Every gap-return product is suspected at some point, and half of them switch state twice or more in 12 months (entry, then
  exit).
- Genuine library fades never switch back.
- Median ROP change at a switch is 6–20%, against 1–4% between ordinary months.

**T5: one correction.** My first hand expectation for "5 zeros then one sale" was "Fast & steady". The rule actually keeps it
Fading through the collapse route (last 6 = 0,0,0,0,0,10, mean 1.67 ≤ 25% of 10). The expectation was corrected from the rule
text, and two exit cases were added.

---

## 6. Design challenge: risks and proposed safeguards (none applied; decisions unchanged)

| # | Risk | Evidence | Proposed safeguard (needs your decision) |
|---|---|---|---|
| R1 | **Excess on genuine fades.** T4 (a) fails because the Occasional bootstrap uses the last 24 months, so pre-fade demand keeps the ROP high for up to about 2 years after a fade. | longFade +44% to +64% vs approved, +57% to +92% vs today's shadow; the floor contributes ≤ 0.2% | **Option A:** a suspected product uses the approved ROP (floor and cap at once). Measured: longFade 1.16–1.31 × approved (still > 1.05); gap-return stock-outs 0.83–1.28 (still ≤ approved); gap-return demand served 2–6 points lower than Stage 1. **Option B:** cap at the approved ROP after 6 consecutive suspected decisions. Measured: almost no effect (1.44–1.64). **Option C:** accept T4 (a) as failed for Stage 1 and keep Fading excluded from switch-over (already the case). **Option D:** redefine T4 (a) against today's shadow (genuine library passes at +0.9% to +4.2%, long fades fail). Whether to change the definition is your decision. |
| R2 | ROP ≠ lead-time demand + SS in about 40% of suspected cuts (P2 and P3 floored separately) | measured | **Consistent variant** (measured as `stage1c`): SS = max(occ.ss, ssR, ropR − occ.ltd), ROP = occ.ltd + SS. ROP ≥ both floors still holds; excess +0% to +1.4% over Stage 1. |
| R3 | Policy switching on returning demand: ROP jumps at entry and exit | 50% of gap-return products switch twice or more; median jump 6–20% (1–4% between ordinary months) | Optional smoothing (for example, exit only after 2 uploads above the threshold). Not proposed now, because it would change detection behaviour (decision 1). |
| R4 | Exit lag after returning demand (collapse route) | 70–85% of 6- and 9-month gaps still suspected 1 month after return, 0% by 4 months | None needed. During the lag, Stage 1 protection is ≥ approved, and stock-outs fall. |
| R5 | "Approved method" ambiguity: `ropR` (calculated policy) or `ropU` (the policy driving risk classes; the workbook's ROP by default) | The shadow's own totals use `ssR`; the analysis used `ropR` / `ssR` | **Confirm `ropR` / `ssR`.** If the workbook policy were meant, the floor would follow the customer's own ROP, which may be blank or 0 (then no floor). |
| R6 | Lost flag continuity: the "6 consecutive uploads" wording needs the forecast-history file; V1 stores no flag text | design | Wording falls back to months-of-zeros when no history is loaded. Storing flag details would need V2. |
| R7 | Unintended effects on non-Fading products | T2 (b): 18,883 unflagged cuts per lead time identical; the `other` group (360 products) is rarely suspected (0–1 products per seed) | None needed. T2 (b) is kept as a required test. |
| R8 | Missing months: blanks never count as zeros unless the customer answers "zero", which can move entry earlier | T5 M1–M5 | None needed. Documented. |
| R9 | Approved policy not calculable (`ropR` not finite) | 0 suspected cuts in the analysis | Specified: the floor is then skipped and the case flagged. To be covered by a unit test in the implementation. |
| R10 | Shortage-risk indicator: for a suspected product the Occasional lead-time demand is often 0, so "available < lead-time demand" rarely flags | design reading of `fin()` | Informational. The review flag carries the warning instead. |

---

## 7. Future production implementation map (for when implementation is approved; none of it done)

| File | Change |
|---|---|
| `js/forecasting.js` | `CGShadow.policy`: replace the Fading branch (lines 276–278) with P1–P7: call the Occasional branch by recursion with `{…P, segment: 'Occasional'}`, apply the floors against `x.ropR` / `x.ssR`, call `fin()` without `noOrder`, and append the R1–R3 text to `why`. Bump `CGShadow.VER`. `CGProfile` is **unchanged**. |
| `js/engine/engine-api.js` | **No change expected.** `hSnapshot` already stores the segment, ss and rop; `methodSets.shadow` follows `VER`. The R3 upload count would read existing snapshots if a history is loaded. |
| `js/ui/screens.js` | **No arithmetic** (view contract). The preview already renders `why`; the review list could filter `basis` = 'suspected fading'. |
| Tests (new files only; no protected file changed) | (1) a unit test of P1–P7 and R1–R3 on hand-built products (T1/T2 shape, plus R9); (2) T5 as a registered test; (3) the replay tools kept as analysis evidence. Each new test needs a registry entry and protected line, approved individually. |
| Evidence | T6 equivalence (25/25) on the implementation; T1–T5 rerun with the harness pointed at the implementation; the manual reproduction set extended with 2 suspected-fading items |

---

## 8. Status of this round

- **Files changed:** none outside the new analysis area. New, uncommitted:
  - `phase2/tools/fading-stage1/`: `common.js`, `run-t1-t4.js`, `run-t5-detection.js`, `run-exit-lag.js`, `summarise.py`;
  - `phase2/fading-stage1/`: `t1-t4-lt30.json`, `t1-t4-lt60.json`, `t5-detection.json`, `exit-lag.json`, `summary.json`,
    `t6-baseline-equivalence.txt`;
  - this specification.
- **Not touched:** production `js/` (unchanged since `deff1c5`), `tests/`, the registry, frozen documents.
- **Earlier uncommitted work is still pending your decision:** the reduced Tag-9 variant and the round-3 documents.
- **Git:** no commit, push, merge or tag. Local `deff1c5` is still unpushed; the remote is `d7ed18a`.

## 9. Decisions requiring your approval before implementation

1. **R1 / T4 (a):** choose Option A, B, C or D, or another approach.
2. **R2:** the literal P2/P3 floors or the consistent variant.
3. **R5:** confirm the floor uses the approved calculated policy (`ropR` / `ssR`).
4. **T7:** the thresholds (recall ≥ 90% within 6 months; false suspicion ≤ 2% of product-months) and the ground-truth
   requirement.
5. **Implementation itself:** a separate approval, as you stated.
