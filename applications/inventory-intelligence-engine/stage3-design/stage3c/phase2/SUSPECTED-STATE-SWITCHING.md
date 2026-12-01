# Suspected-state switching: investigation and smoothing trade-offs (Round 5, 29 Nov 2026)

**Status:** ANALYSIS ONLY. SYNTHETIC DATA. **No smoothing has been implemented**; detection and Stage 1 are unchanged. This document
presents the safety trade-offs, as the owner asked, before any smoothing is proposed for implementation.

**Tool:** `tools/fading-stage1/run-switching.js` (new). It loads the unchanged engine (the real `js/` files) and applies each
smoothing option to the sequence of detection results, outside the engine. **Outputs:** `fading-stage1/round5/switching-lt30.json`,
`switching-lt60.json`. **Data:** the Fading Stage 1 synthetic groups, 3 seeds; 36-month groups at monthly cuts 24–35, `repeat4` at
cuts 20–47. The replay is `common-v3.js replay` with the same opening stock for every policy (owner decision 2, Round 5).

## 1. How much switching is there today?

Changes = additions to plus removals from the suspected state (the review list). "Flip" = a product that enters the suspected state
more than once. Totals over 3 seeds, 30-day lead time.

| Group | Products ever suspected | Changes | Flip products | What it is |
|---|---|---|---|---|
| long fades | 235 | 374 | 8 | mostly one entry and stays; 8 products whose residual sales take them in and out |
| gap and return | 240 | 480 | 0 | exactly one entry and one exit each: the pause is detected, then demand returns. **Not churn**: the intended behaviour |
| repeated gaps (4 cycles) | 240 | 962 | **240** | every product flips at every cycle, by construction |
| genuine fades | 120 | 120 | 0 | one entry each, never leaves |
| intermittent | 10 | 19 | 0 | rare |
| lumpy | 6 | 12 | 0 | rare |

- **Switching is concentrated in repeatedly interrupted products.** Elsewhere it is one entry, and one exit if demand returns.
- **At each change the reorder point moves by a median 6–17%** (by group and seed), consistent with the 6–20% in v3 §7.

## 2. Smoothing options tested

| Option | Rule |
|---|---|
| `exit2` | leave the suspected state only after 2 consecutive non-suspected cuts |
| `exit3` | leave only after 3 consecutive non-suspected cuts |
| `enter2` | enter only after 2 consecutive suspected cuts. Until then a detected product keeps the policy of the segment its demand pattern gives it (Fast & steady, Variable or Occasional), or the approved policy |

While held in the suspected state, a product gets the Stage 1 policy calculated for that month (always at least the approved policy).

## 3. Results (synthetic; 3 seeds)

**30-day lead time:**

| Group | Measure | none | exit2 | exit3 | enter2 |
|---|---|---|---|---|---|
| repeated gaps | changes / flip products | 962 / 240 | 960 / 240 | **710 / 115** | **480 / 0** |
| repeated gaps | cuts with a lower ROP than today | – | 1 | 1 | **298** |
| gap and return | units not served | 11,455 | 11,315 | **11,005 (−3.9%)** | 11,623 (+1.5%) |
| gap and return | average stock (sum over seeds) | £9.34m | £9.37m | £9.45m (+1.2%) | £9.26m (−0.8%) |
| gap and return | cuts with a lower ROP than today | – | 0 | 0 | 125 |
| long fades | changes / flip products | 374 / 8 | 324 / 5 | 303 / 5 | 355 / 3 |
| long fades | cuts with a lower ROP than today | – | 8 | 16 | 167 |
| long fades | units not served | 0 | 0 | 0 | 0 |
| genuine fades | cuts with a lower ROP than today | – | 0 | 0 | 87 |

**60-day lead time:**

| Group | Measure | none | exit2 | exit3 | enter2 |
|---|---|---|---|---|---|
| repeated gaps | changes / flip products | 962 / 240 | 960 / 240 | 710 / 115 | 480 / 0 |
| gap and return | units not served | 10,082 | 9,982 | **9,669 (−4.1%)** | 9,850 (−2.3%) |
| gap and return | average stock | £14.10m | £14.16m | £14.23m (+0.9%) | £13.40m (−5.0%) |
| gap and return | cuts with a lower ROP than today | – | 0 | 0 | 90 |
| long fades | cuts with a lower ROP than today | – | 24 | 51 | 144 |
| repeated gaps, long fades, genuine | units not served | unchanged by every option | | | |

**In every option, no product in the suspected state was ever below the approved reorder point** (0 cuts in every group, both lead
times). This follows from the Stage 1 floors.

Notes:
- "Lower ROP than today" compares the option with the implementation as it is, cut by cut. For `exit2`/`exit3` it happens when a
  product is held in the suspected state after its demand has picked up, so the policy it would have moved to is higher than its
  Stage 1 policy.
- 39 held cuts (long fades, `exit2`/`exit3`) could not be priced as Stage 1 (the product had no demand-pattern label at that cut).
  They kept today's policy, so the effect of holding is slightly understated there.
- At 60 days, `enter2` gave fewer units not served for gap-and-return products despite 90 lower-ROP cuts. I have not traced why,
  product by product. Treat it as an observation, not an explanation.

## 4. Safety trade-offs

| Option | What it improves | What it risks | Safety direction **today** (Stage 1) |
|---|---|---|---|
| **Hold on exit (`exit2`, `exit3`)** | fewer flips for repeatedly interrupted products (`exit3`: 240 → 115); more demand served on returning products (`exit3`: about 4% fewer units not served at both lead times) | more stock (+0.9–1.2% for gap-and-return; about +£7–96k across long fades); products stay on the review list longer after demand returns; a few held cuts below the policy the product would have moved to (long fades: 16 of 2,304 suspected cuts at 30 days, 51 at 60 days) | **mostly protective**, because Stage 1 never goes below approved. The few lower cuts are the exception. |
| **Delay on entry (`enter2`)** | removes all flips for repeated gaps; fewer review-list entries | **removes Stage 1 protection for the first detected month**: 59–298 lower-ROP cuts per group (both lead times); at 30 days, 1.5% more units not served for gap-and-return | **reduces protection exactly when a pause starts**: the wrong direction for paused products |

**The trade-off reverses if Stage 1 changes.** Holding is safe today only because the suspected state *adds* protection. If a later
rule ever *reduced* protection while suspected (for example the status-based rule analysed in T7, or a Stage 2 run-down), holding
would keep the reduced protection running after demand had returned. Any smoothing must then be re-assessed.

## 5. Recommendation (for your decision; nothing implemented)

1. **Do not adopt `enter2`.** It cuts churn the most but removes protection at the start of a pause.
2. **`exit3` is the only option worth considering**, and only as a review-list and stability measure. It halves the flipping on
   repeatedly interrupted products, and on synthetic data it serves slightly more demand for a little more stock.
3. **Before any implementation:**
   - measure switching on real data in T7. The `--status-history` support added this round reports classification switching;
     detection switching is in the T7 detection sequence;
   - decide whether the hold applies only while Stage 1 adds protection, i.e. switch it off automatically if suspected products ever
     receive less protection than approved;
   - add a test that a held product never goes below the approved reorder point (the invariant measured here).
4. **A cheaper alternative with no safety effect:** smooth only the *review list wording* (for example "returned to normal demand
   last month; still under review"). The policy would follow detection exactly. This changes wording, not calculations.
