# Fading Stage 1: specification v3, further investigation and recommendation (29 Nov 2026)

**Status:** specification and analysis only. **Stage 1 is not implemented.** No production code, protected test, registry entry
or frozen document was changed, and nothing was committed, pushed, tagged, merged or deployed. **All evidence in this document is
synthetic** (the Stage 3C demand library and series built from it, with the Northstar demonstration unit costs). Nothing here has
been validated on real customer data or tested on a phone.

**Supersedes:** `FADING-STAGE1-SPEC-v2.md`, which is kept unchanged. §10 lists every material change from v2 and why.

> "The current Fading A1 results measure policy behaviour on false-positive intermittent/lumpy products, not genuine fading
> products. They are therefore not evidence of Fading performance and must be labelled invalid, rather than simply not met."

---

## 0. Answer first

| Question | Answer |
|---|---|
| Do I still recommend Option C? | **Yes.** |
| Does the evidence actively support it, or merely fail to overturn it? | **Both, on different points.** It *actively supports* C as the only tested option that keeps every safety protection: no lookback window, no cap and no approved-ROP option passes T4 (a), and the shorter windows break T2 (§4). It *only fails to overturn* C as a commercial judgement: whether the extra stock on genuine fades is worth the gap-return safety gain depends on how many real "fades" are discontinuations and how many are pauses. That ratio is unknown. |
| Should Fading remain excluded from switch-over? | **Yes.** T4 (a) fails in every group, seed, lead time and window, and the realism of the long-fade data is unknown (§3). |
| What evidence is needed before implementation? | §9: a real dataset with a discontinued / paused / active list (T7), the £ comparison rerun on it, and your decision on the shorter-window question. |

**Headline measurements** (synthetic; the approved consistent formula with the 24-month window, "Stage 1" below):

- **Genuine library fades:** Stage 1 holds a median **£0** more excess per product than today's shadow (mean £404 at 30 days,
  £736 at 60). Against the approved policy the median is **+£833** (30 days) and **+£1,891** (60 days), almost all of it already
  present in today's shadow.
- **Long fades:** a median **+£4,063** (30 days) and **+£8,544** (60 days) per product against today's shadow, and **+£4,165**
  and **+£8,103** against approved. The range runs from −£30,733 to +£277,097, so a few products dominate the mean.
- **Gap-return products** (demand comes back): stock-outs fall from 1.85–3.01 per product-year (approved) to **0.30–0.93**, and
  demand served rises **5.0–11.3 points**. The cost is a median £1,016 (30 days) and £2,557 (60 days) more excess per product than
  today's shadow.
- **Shorter lookback windows** reduce long-fade excess (6 months: 1.22–1.36 × approved, against 1.46–1.66 at 24). No window
  passes T4 (a). Every window shorter than 24 months **breaks T2**: false-positive intermittent and lumpy products get less
  protection than their own Occasional policy in 12–31 of 31 flagged cuts.
- **The four-cycle repeated gap does not stay suspected.** Under the unchanged rules it is Fading only through the first cycle and
  one month of the second. It is then Occasional, and later Too little history. The collapse route needs regular demand in the 18
  months before, and the cycles themselves remove it (84 of 84 cuts agree with an independent re-implementation of the rule text).

---

## 1. Owner decisions applied (29 Nov 2026)

1. **T4 (a): Option C, provisionally.** The excess-inventory failure is accepted, the gap-return safety benefit is kept, and Fading
   stays excluded from switch-over. **Option D is rejected:** changing the benchmark changes the criterion, not the design. T4 (a)
   is therefore still measured against the approved policy and is reported as **FAIL**.
2. **Consistent formula, approved:** `SS = max(occ.ss, ssR, ropR − occ.ltDemand)`, `ROP = occ.ltDemand + SS`.
3. **Floors use the engine-calculated `ropR` / `ssR`**, not the workbook's `ropU` / `ssU`.
4. **T7, provisional:** at least 90% of genuine discontinuations detected within six months, and no more than 2% false suspicion.
   Both are calibrated on the first real dataset, which must separate discontinued from temporarily paused products (§8).
5. **Implementation is approved in principle only**, subject to the outstanding evidence. Nothing is implemented.

Unchanged from v2: detection (decision 1 of the earlier round), the Occasional policy for suspected products, normal reorder
suggestions, advisory-only flags, and no evidence-only confirmation.

---

## 2. Absolute excess inventory in £ per product

### 2.1 Calculation method

- **Replay.** Months 24–35 of every 36-month series, day by day, as in v2 (T3/T4). Each month uses the decision made with months
  0…m−1 known, through the unchanged engine. The order quantity is the mean of the last 12 known months, the same for every policy.
  The daily demand generator is fixed per product.
- **Excess £ per product.** This is the **average value of stock held in excess**: over the replayed days, the mean of
  max(0, on hand − demand of the next 90 days) × unit cost. It is a stock value in £, not £ per day. It is the v2 T4 hindsight-excess
  quantity, now kept per product; v2 reported only the group total.
- **Differences** are computed per product (policy minus approved, policy minus today's shadow), then summarised as median,
  minimum, maximum and mean.
- **"Today's shadow"** is the v2 replay definition: the shadow's own ROP each month, which is the forecast × lead time with no
  safety stock while a product is suspected, and **it still reorders**. The literal shadow, which never reorders while a product is
  suspected (`currentRunDown`), was also replayed. Its excess is identical for genuine fades and within ±£7,052 per product for long
  fades; its stock-outs are much worse (§4).
- **Unit costs** are the Northstar demonstration costs copied by `tests/stage3c/make-library-workbook.js`, £18.62–£143.32 per unit
  (median £80–£86). **The £ figures are illustrative, not customer values.**
- **Sample sizes:** 120 genuine products (40 × 3 seeds) and 240 long-fade products (80 × 3 seeds), for each lead time. No product
  was excluded for a missing cost.
- **Month lengths.** v3 uses calendar month lengths. The v2 harness used a list shifted by one month (31 days for November).
  Rerun with the v2 lengths, the v3 harness reproduces v2 exactly: **54 of 54** group results identical
  (`v3-summary.json` → `v2Reproduction`). The effect of the correction is at most 0.03 on any ratio.

### 2.2 Results

**Lead time 30 days** (3 seeds pooled)

| Group (n products) | Policy | Excess £ per product: median (min – max) | Minus approved: median (min – max); mean | Minus today's shadow: median (min – max); mean |
|---|---|---|---|---|
| genuine (120) | approved | £7,805 (£866 – £102,435) | — | −£672 (−£44,626 – £24,781); −£3,141 |
| genuine (120) | today's shadow | £8,548 (£867 – £144,649) | £672 (−£24,781 – £44,626); £3,141 | — |
| genuine (120) | **Stage 1** | £8,548 (£867 – £144,649) | **£833** (−£17,072 – £44,626); £3,545 | **£0** (£0 – £15,426); £404 |
| genuine (120) | Stage 1, 6-month window | £8,548 (£867 – £144,649) | £672 (−£22,100 – £44,626); £3,189 | £0 (£0 – £2,681); £48 |
| longFade (240) | approved | £14,986 (£496 – £363,183) | — | £2,353 (−£277,097 – £198,446); £2,903 |
| longFade (240) | today's shadow | £10,565 (£317 – £424,765) | −£2,353 (−£198,446 – £277,097); −£2,903 | — |
| longFade (240) | **Stage 1** | £21,240 (£760 – £487,763) | **£4,165** (−£30,733 – £277,097); £16,281 | **£4,063** (£0 – £323,026); £19,184 |
| longFade (240) | Stage 1, 6-month window | £18,140 (£672 – £424,765) | £2,292 (−£30,733 – £277,097); £8,321 | £2,861 (£0 – £243,998); £11,224 |

**Lead time 60 days** (3 seeds pooled)

| Group (n products) | Policy | Excess £ per product: median (min – max) | Minus approved: median (min – max); mean | Minus today's shadow: median (min – max); mean |
|---|---|---|---|---|
| genuine (120) | approved | £12,858 (£1,337 – £167,596) | — | −£1,799 (−£39,097 – £24,969); −£4,236 |
| genuine (120) | today's shadow | £14,442 (£1,322 – £193,163) | £1,799 (−£24,969 – £39,097); £4,236 | — |
| genuine (120) | **Stage 1** | £14,742 (£1,322 – £205,032) | **£1,891** (−£20,200 – £50,971); £4,972 | **£0** (£0 – £17,325); £736 |
| genuine (120) | Stage 1, 6-month window | £14,442 (£1,322 – £193,163) | £1,799 (−£24,969 – £39,097); £4,252 | £0 (£0 – £1,492); £16 |
| longFade (240) | approved | £22,491 (£827 – £523,431) | — | £2,824 (−£229,968 – £253,961); £5,458 |
| longFade (240) | today's shadow | £15,912 (£178 – £447,561) | −£2,824 (−£253,961 – £229,968); −£5,458 | — |
| longFade (240) | **Stage 1** | £35,578 (£1,162 – £689,640) | **£8,103** (−£27,538 – £266,790); £25,478 | **£8,544** (£0 – £420,169); £30,936 |
| longFade (240) | Stage 1, 6-month window | £28,505 (£1,050 – £614,536) | £4,471 (−£27,538 – £229,968); £11,787 | £4,358 (£0 – £345,065); £17,244 |

### 2.3 What the £ figures show

- **Genuine library fades.** Stage 1 adds almost nothing to today's shadow: the median per product is £0, and only a few products
  carry any increase. The excess over approved is inherited: on the days before detection, today's unchanged shadow already holds
  more stock than the approved policy, and that stock is carried into the fade.
- **Long fades are where Stage 1 costs money.** About **£4,000–£8,500 per product (median)** more excess than today's shadow, with
  a long upper tail. The means (£19,184 and £30,936) are 4–5 times the medians.
- **Not all of the excess over approved is Stage 1's.** Splitting each product's excess by whether it was suspected on that day:
  for long fades under Stage 1, **25–46%** of the excess over approved arises on days the product is *not* suspected. On those days
  it is Variable or Fast & steady under today's unchanged shadow, or holds stock carried over. With the 6-month window that share
  is 28–63%.
- **T4 (a) is out of reach of any change to the suspected policy alone** while the approved floor is kept. v2's Option A (ROP
  equal to approved while suspected) still gave 1.16–1.31 × approved for long fades. The 6-month window, at which the floor binds in
  99.9% of suspected long-fade cuts, still gives 1.22–1.36.

---

## 3. Realism and limitations of the long-fade data

**How the long fades were built** (`common.js` `groups()`; unchanged since v2):
- each of the 80 library smooth or erratic series per seed is taken as it is up to its fade month, which is **14, 18 or 22**
  (in rotation);
- from that month on, demand is **0** (every other series) or the series multiplied by a **constant fraction of 3%–12%**;
- the change is an **instant step** that then holds for the rest of the series (to month 35);
- the replay covers months 24–35, so it starts **2–10 months after** the fade.

**What that leaves out:**
- **No gradual decline.** Real products may taper over months. A taper delays detection and changes how much pre-fade demand is
  still in the 24-month window.
- **No residual spikes or one-off clearance orders** after the fade.
- **No seasonality**, no promotions, and no stock write-downs or returns.
- **A fixed mix:** half go to exactly zero and half to a constant fraction. The zero half become "Too little history" once 21
  zero months have passed (approved figures then stand), so the replay mixes products in three states.
- **The fade-start grid** (14/18/22) and the replay months are fixed, not drawn from any observed distribution.
- **Unit costs and demand levels** are Northstar demonstration values.

**Relevance to real-world fades is unknown.** No real dataset has been examined, and I have no measured evidence about how real
products in a customer's range fade (speed, depth, how often demand comes back). I have not tried to fill that gap with
assumptions. The long-fade results are therefore a stress test of the policy mechanics. They are not an estimate of a customer's
cost. The genuine library fades (fading 8–11 months before the end of the series, 60% to zero, 40% to 3%–12%) have the same
status: constructed, with real-world relevance unknown.

---

## 4. Lookback windows for suspected products (6, 12, 18 and 24 months)

### 4.1 How the window is kept separate from genuine Occasional products

- **What the window changes.** In today's Occasional branch (`js/forecasting.js`, the `boot(v.slice(-24),K,x.id,1000)` call, line
  307 of the current file), the window decides only **which recent months the Willemain bootstrap draws from**. The approved
  forecast, the mean, the 12-window eligibility rule and the floors are unchanged.
- **How the prototype changes it, in memory only.** `tools/fading-stage1/common-v3.js` reads `forecasting.js` and alters that
  single expression in memory to `boot(v.slice(-((o&&o.lookback)||24)),K,x.id,1000)`. The file on disk is never written. The
  script stops if the expression does not occur exactly once.
- **Who receives the window.** The `lookback` option is passed **only** in the call made for a product whose unchanged profile
  says `segment === 'Fading'`, with its profile copied as `segment: 'Occasional'` (decision 2). Every other product, **including
  every genuine Occasional product**, goes through the ordinary call with no option. That call evaluates to `v.slice(-24)`,
  exactly as today, so the A1 baselines and today's shadow are unaffected.
- **Proof** (`check-lookback-patch.js` → `v3-lookback-patch-check.json`):
  - The patched engine called without a lookback was compared, field for field, with the unpatched engine. This covered every
    product's policy and segment, for 2 lead times × 3 seeds × 3 cuts (18 runs, 760 products each, all segments). There were
    **0 differences**.
  - For every suspected product in those runs, the Occasional policy with `lookback: 24` was identical to the policy with no
    option.
- **In a production implementation** the window would be a parameter of the Fading branch only, passed to the Occasional
  computation. The Occasional branch's own default would stay at 24.

### 4.2 Full trade-off (all four windows; synthetic; ranges are across the 3 seeds)

"Gated" rows are an extra analysis variant, not an owner decision. They apply the shorter window only when the suspected product's
existing pattern label is smooth or erratic; a suspected product labelled intermittent or lumpy keeps 24 months. I added them to
test whether T2 could be kept. "v2 separate floors" is v2's Stage 1, kept for continuity.

**Lead time 30 days**

| Window | longFade excess ÷ approved | longFade ÷ today's shadow | longFade £/product (median) vs approved; vs shadow | genuine ÷ approved | genuine ÷ shadow | genuine £/product (median) vs approved; vs shadow | gapReturn stock-outs per product-year (approved; shadow) | gapReturn demand served, points vs approved; vs shadow | gapReturn excess ÷ approved | T2 exceptions |
|---|---|---|---|---|---|---|---|---|---|---|
| 6 months | 1.22–1.36 | 1.33–1.53 | £2,292; £2,861 | 1.15–1.24 | 1.00 | £672; £0 | 0.42–0.57 (1.85–2.33; 2.00–2.17) | +3.8 to +6.2; +7.3 to +9.1 | 1.29–1.46 | **28 of 31** |
| 12 months | 1.30–1.44 | 1.41–1.65 | £2,957; £3,449 | 1.15–1.24 | 1.00–1.01 | £739; £0 | 0.41–0.50 | +4.6 to +6.2; +8.0 to +9.2 | 1.41–1.67 | **23 of 31** |
| 18 months | 1.41–1.54 | 1.51–1.73 | £3,545; £3,852 | 1.15–1.24 | 1.00–1.03 | £796; £0 | 0.35–0.46 | +4.7 to +6.9; +8.2 to +10.2 | 1.45–1.84 | **12 of 31** |
| **24 months (control)** | 1.46–1.61 | 1.57–1.94 | £4,165; £4,063 | 1.16–1.25 | 1.01–1.04 | £833; £0 | 0.30–0.40 | +5.0 to +7.7; +8.4 to +11.1 | 1.57–1.86 | 0 of 31 |
| v2 separate floors, 24 | 1.45–1.60 | 1.57–1.92 | £3,398; £3,820 | 1.16–1.25 | 1.01–1.04 | £833; £0 | 0.35–0.49 | +5.0 to +7.7; +8.4 to +11.0 | 1.56–1.85 | 0 of 31 |
| gated 6 | 1.37–1.51 | 1.44–1.84 | £3,013; £2,946 | 1.15–1.24 | 1.00 | £672; £0 | 0.35–0.41 | +4.9 to +7.5; +8.4 to +10.8 | 1.51–1.69 | 0 of 31 |
| gated 12 | 1.40–1.54 | 1.47–1.86 | £3,298; £3,536 | 1.15–1.24 | 1.00–1.01 | £739; £0 | 0.34–0.40 | +4.9 to +7.5; +8.4 to +10.8 | 1.56–1.77 | 0 of 31 |
| gated 18 | 1.43–1.58 | 1.51–1.91 | £3,643; £3,881 | 1.15–1.24 | 1.00–1.03 | £796; £0 | 0.29–0.40 | +4.9 to +7.7; +8.4 to +11.0 | 1.57–1.86 | 0 of 31 |

**Lead time 60 days**

| Window | longFade excess ÷ approved | longFade ÷ today's shadow | longFade £/product (median) vs approved; vs shadow | genuine ÷ approved | genuine ÷ shadow | genuine £/product (median) vs approved; vs shadow | gapReturn stock-outs per product-year (approved; shadow) | gapReturn demand served, points vs approved; vs shadow | gapReturn excess ÷ approved | T2 exceptions |
|---|---|---|---|---|---|---|---|---|---|---|
| 6 months | 1.25–1.32 | 1.38–1.51 | £4,471; £4,358 | 1.11–1.17 | 1.00 | £1,799; £0 | 0.64–0.94 (2.41–3.01; 1.75–2.21) | +6.7 to +10.5; +7.2 to +8.8 | 1.30–1.44 | **31 of 31** |
| 12 months | 1.34–1.38 | 1.48–1.62 | £6,515; £6,420 | 1.11–1.17 | 1.00 | £1,826; £0 | 0.51–0.90 | +7.6 to +10.5; +7.3 to +9.8 | 1.43–1.71 | **28 of 31** |
| 18 months | 1.45–1.54 | 1.66–1.76 | £7,725; £7,447 | 1.13–1.18 | 1.00–1.02 | £1,887; £0 | 0.51–0.97 | +8.0 to +11.2; +8.0 to +10.4 | 1.49–1.98 | **18 of 31** |
| **24 months (control)** | 1.51–1.66 | 1.76–1.89 | £8,103; £8,544 | 1.15–1.19 | 1.01–1.04 | £1,891; £0 | 0.51–0.93 | +8.3 to +11.3; +8.0 to +10.8 | 1.57–1.98 | 0 of 31 |
| v2 separate floors, 24 | 1.50–1.65 | 1.75–1.88 | £7,776; £8,404 | 1.15–1.19 | 1.01–1.04 | £1,891; £0 | 0.54–0.94 | +8.2 to +11.2; +7.9 to +10.7 | 1.57–1.98 | 0 of 31 |
| gated 6 | 1.32–1.48 | 1.46–1.69 | £5,820; £4,577 | 1.11–1.17 | 1.00 | £1,799; £0 | 0.55–0.94 | +7.6 to +11.3; +8.0 to +10.0 | 1.42–1.60 | 0 of 31 |
| gated 12 | 1.40–1.53 | 1.54–1.76 | £7,269; £6,461 | 1.11–1.17 | 1.00 | £1,826; £0 | 0.51–0.91 | +7.8 to +11.4; +8.0 to +10.8 | 1.52–1.73 | 0 of 31 |
| gated 18 | 1.47–1.62 | 1.69–1.85 | £8,015; £7,447 | 1.13–1.18 | 1.00–1.02 | £1,887; £0 | 0.53–0.94 | +8.2 to +11.4; +8.0 to +10.9 | 1.55–1.97 | 0 of 31 |

**Today's shadow, literal (no reorder while suspected), for reference:**
- gap-return stock-outs: 2.66–2.81 per product-year at 30 days and 2.76–3.64 at 60 days; demand served 4.1–10.2 points below
  approved;
- long fades: 8.6–16.1 points below approved, with 1.98–2.75 stock-outs per product-year.

**Per-product gap-return cost** (Stage 1 minus today's shadow, median): £1,016 at 30 days and £2,557 at 60 days; with the 6-month
window, £602 and £1,155.

### 4.3 What the windows show

1. **No window passes T4 (a).** The best result is 1.22 × approved, against a limit of 1.05.
2. **Shorter windows break T2, a protection that must be kept.** Of the 31 flagged intermittent and lumpy cuts per lead time, 12–31
   receive less reorder point or safety stock than their own Occasional (24-month) policy. A false-positive intermittent product
   cannot be told apart from a genuine fade by its demand pattern alone. The practical effect in this data is small (intermittent
   excess and stock-outs barely move), but it is still a violation of a stated protection, and I do not recommend accepting it.
3. **The gated variant keeps T2 but gives up most of the gain.** 61% of suspected long-fade cuts already carry an intermittent or
   lumpy label, so they keep 24 months. Long fades fall only from 1.46–1.61 to 1.37–1.51 (30 days, 6 months gated).
4. **Gap-return safety survives every window.** Stock-outs stay far below approved and demand served stays 3.8–11.4 points above
   it. Shorter windows give up 1–2 points of that gain.
5. **Genuine library fades barely respond to the window,** because their excess is inherited (§2.3).
6. **The commercial picture does not change enough to switch option.** With the 6-month window, the median long-fade excess over
   today's shadow falls from £4,063 to £2,861 per product (30 days) and from £8,544 to £4,358 (60 days). It would still fail
   T4 (a), and it would break T2.

---

## 5. Repeated-gap scenarios (T3, T4, T5)

### 5.1 Construction (`common-v3.js` `repeatGroups()`, 80 per seed)

- **repeat4:** the first 20 months of each library smooth or erratic series, then **4 cycles** of 6 zero months followed by 1
  month at the product's historical average monthly rate (the rounded mean of those 20 months; for example, 100 if its normal
  rate is 100). 48 months in all.
- **repeat2:** the first 34 months, then **2 cycles**. 48 months in all.
- **Replay:** over the cycle period: decisions at months 20–47 (repeat4) and 34–47 (repeat2).

### 5.2 Plausibility

**The four-cycle series is a worst-case construct, not a plausible real product as such.** Exactly periodic gaps, each return
selling exactly one normal month, repeated four times, is a deliberately regular pattern built to keep a product near the 25%
collapse threshold. Real products with gaps (a customer ordering twice a year, a seasonal pause) may exist. I have no evidence on
how common they are or how closely they follow this shape, so their relevance is **unknown**. The two-cycle variant was run for
comparison, as you asked.

### 5.3 T5: detection on repeated gaps

**Cases.** Constant-rate series at 10 and at 100 units, every cut from the first zero month to the end: 84 cuts.
- **Engine:** the unchanged `CGProfile.profile` (`run-t5-repeat.js`).
- **Expected values:** from an independent Python re-implementation of the rule text (`t5-repeat-oracle.py`). It neither calls
  nor copies the engine.
- **Result: 84 of 84 agree.**

**State sequence** (both rates identical). S = Fast & steady, F = Fading, O = Occasional, T = Too little history:

- four cycles: `SSSSFFFFFFOOFOOOOOOOOOOTTTTO`
- two cycles: `SSSSFFFFFFOOFO` (identical to the first two cycles of four)

**Worked by hand from the rule text** (20 months of 10, zeros in months 20–25, sale in 26, zeros in 27–32, sale in 33; months
counted from 0):

- **Months 0–24 known (5 zeros):** zero route; ADI before = 1, so the threshold is max(5, ⌈4⌉) = 5, and 5 ≥ 5 → **Fading**.
- **Months 0–26 known (the sale in month 26):** no trailing zeros, so the collapse route is tested.
  - The last 6 recorded months (21–26) are 0,0,0,0,0,10: mean 1.67.
  - The 18 before (3–20) are seventeen 10s and one 0: ADI 1.06 ≤ 1.32, median 10.
  - 1.67 ≤ 2.5 → **Fading**.
- **Months 0–30 known:**
  - Collapse route: the 18 before (7–24) are thirteen 10s and five 0s. ADI 18/13 = 1.38 > 1.32, so **the route does not apply**.
  - Zero route: 4 zeros, below 5.
  - Window (months 7–30): 24 months with 14 sales, ADI 1.71 → intermittent → **Occasional**.
- **Months 0–32 known (6 zeros):** zero route; the 24 months up to the sale in month 26 hold 18 sales, ADI 1.33, so the threshold
  is max(5, ⌈5.33⌉) = 6, and 6 ≥ 6 → **Fading**.
- **Months 0–33 known (the sale in month 33):**
  - Collapse route: the 18 before (10–27) have ADI 1.64 > 1.32, so it does not apply.
  - Window (months 10–33): ADI 2.00 → **Occasional**.
- **From the fourth cycle,** the 24-month window holds only 3 sales → **Too little history**, and the approved figures stand.

**Consequence.** The concern this scenario was built to test, a product that is selling again but stays suspected below the 25%
threshold cycle after cycle, **does not arise under the unchanged rules.** After the first cycle the 18 months before are no longer
regular (ADI > 1.32), so the collapse route stops applying. The zero route's threshold also rises with ADI. In the library-based
replay, repeat4 products were suspected at 19–20% of cuts and repeat2 at 39–40%. The rest was Occasional, Too little history,
Variable or Fast & steady (§7).

### 5.4 T3 and T4 on repeated gaps

| Group | Lead time | Stage 1 ÷ approved (excess) | Stage 1 ÷ today's shadow | Today's shadow ÷ approved | Stock-outs per product-year, every policy | Demand served, Stage 1 minus approved |
|---|---|---|---|---|---|---|
| repeat4 | 30 days | 1.65–1.71 | 1.03–1.04 | 1.58–1.65 | **0.000** | 0.00 points |
| repeat4 | 60 days | 1.85–1.94 | 1.08–1.09 | 1.71–1.80 | **0.000** | 0.00 points |
| repeat2 | 30 days | 1.43–1.48 | 1.04–1.06 | 1.35–1.41 | 0.000–0.011 | 0.00 points |
| repeat2 | 60 days | 1.44–1.52 | 1.08–1.12 | 1.32–1.40 | 0.000–0.011 | 0.00 points |

Stage 1 is the 24-month control. All windows are in `v3-summary.json`; Stage 1 ÷ shadow ranges from 1.00 (6 months, 60 days) to
1.12.

- **T3: pass** in every window (0.00 points).
- **T4 (b), stock-outs ≤ approved: pass.**

**Limitation: this scenario does not test availability.** No policy, including the literal shadow that never reorders while a
product is suspected, has a stock-out. Opening stock from the regular months covers each return month, which sells a single
normal month. A harder variant (for example, a return month larger than one normal month, or a lower opening stock) would be
needed to stress availability. I did not invent one here.

**The excess here is mostly today's Occasional policy, not Stage 1.** Today's shadow already holds 1.32–1.80 × approved, because
after the first cycle these products are genuine Occasional products under the 24-month bootstrap. Stage 1 adds 0–12%.

---

## 6. T3 re-verification (stated tolerance: no more than 2 points below approved)

- **Rule applied:** pass if and only if `served_policy ≥ served_approved − 0.02`, recomputed from the unrounded values and
  separately from the rounded points.
- **v2 labels:** 36 group × seed × lead-time labels in `t1-t4-lt30.json` and `t1-t4-lt60.json`. Each was recomputed from the
  stored demand served and from the stored points. **0 disagreements.** The closest to the tolerance is genuine, seed 20261205,
  30 days, at −0.83 points; the next are −0.02 and 0.00. The v2 document's T3 table matches the JSON.
- **v3 labels:** 336 policy × group × seed × lead-time labels. **0 disagreements** between the unrounded label and the
  rounded-points label.
- **v3 Stage 1 candidates** (all four windows, the v2 floors and the gated variant): **pass in every group, seed and lead time.**
  The worst is −0.61 points (genuine, seed 20261205, 30 days).
- **Today's shadow (reference only, not a Stage 1 candidate) fails the tolerance in 19 cases**, all of them long fades and gap
  returns. As replayed in v2 it is 1.5–6.6 points below approved for long fades, and 2.9–3.4 points below for gap returns at
  30 days. The literal shadow is 4.1–16.1 points below. This was not reported in v2, which tested only Stage 1. It supports
  replacing today's Fading policy, whatever is decided about switch-over.

---

## 7. Other items

- **State switching: an accepted consequence of unchanged detection.** Suspected products enter and leave automatically
  (decision 1).
  - Measured: half of the gap-return products switch twice or more in 12 months.
  - repeat4 products switch a median of 4 times (at most 6) in 28 months; repeat2 products 3 times in 14.
  - The median ROP change at a switch is 6–20%, against 1–4% between ordinary months (v2).
  - **Smoothing** (for example, leaving the suspected state only after two qualifying uploads) **is recorded as a possible later
    improvement.** It is not proposed for Stage 1, because it would change detection behaviour.
- **"Six consecutive uploads" wording needs the forecast history.** The count can be made only if the customer loads their
  forecast-history file. Without it, the **months-based wording is the fallback**: "*n* recorded months with no sales", and "12 or
  more months without sales" from 12 zero months. V1 history does not store the flag text, so it is regenerated from the stored
  segment and the data.
- **Exit lag (v2, unchanged).** For 6- and 9-month gaps, 70–85% of products are still suspected one month after demand returns,
  and none are four months after. Protection stays at or above approved throughout.

---

## 8. Corrected specification (v3)

### S: classification: unchanged from v2

- **S1.** Entry is exactly today's detection; the suspected state is `P.segment === 'Fading'`.
- **S2.** The state ends automatically when detection stops holding.
- **S3.** The 24-month no-demand case ends in "Too little history", and the approved figures stand.
- **S4.** There is no confirmed state.
- **New, documented:** under repeated gaps, a product leaves the suspected state for Occasional after its first cycle (§5.3).

### P: policy of a suspected product (x = `R.fg` row, F = approved forecast, P = profile)

1. `occ = CGShadow.policy(x, F, {…P, segment: 'Occasional'}, last, o)`: the unchanged Occasional policy, **24-month bootstrap**
   (no lookback parameter; §4.3).
2. **Safety stock (approved consistent formula):** `SS = max(occ.ss, x.ssR, x.ropR − occ.ltDemand)`.
3. **Reorder point:** `ROP = occ.ltDemand + SS`. This guarantees ROP ≥ `x.ropR`, SS ≥ `x.ssR`, ROP ≥ occ.rop, and
   ROP = lead-time demand + SS.
4. **Floors:** the engine-calculated `x.ropR` / `x.ssR` only, never `ropU` / `ssU`. If either is not finite, that term is dropped
   and the case is flagged (R9).
5. **Order suggestion:** the shadow's own formula (`fin()`) at that ROP, with `mon = occ.monthDemand`. MOQ and pack rules are
   unchanged; `policy = 'reorder point'`; **no `noOrder`**.
6. **Basis:** `'suspected fading (occasional policy, approved floor)'`, `estimated = false`.
7. **Excess and shortage indicators:** `exNeed = occ.monthDemand × CFG.excess / DPM + SS`; shortage risk = available <
   `occ.ltDemand`.

### R: review flag (advisory, never changes policy)

- **R1. Entry wording.**
  - Zero route: "Demand may be fading: {n} recorded months with no sales after regular demand".
  - Collapse route: "Demand may be fading: sales down to {x}% of the typical month".
  - Then, in both cases: "Stocked as an occasional seller, never below the approved reorder point; please review whether to keep
    stocking it."
- **R2. Timing:** at detection.
- **R3. Extra wording, no policy effect.**
  - From 12 recorded zero months: "12 or more months without sales" (the Z12 wording).
  - From 6 consecutive suspected uploads: "Long period without sales: consider confirming whether this product is discontinued".
    **This line appears only if forecast history is loaded; otherwise the months-based wording is the fallback.**
- **R4. History:** the existing segment, ss and rop columns, plus a new `CGShadow.VER`. There is no V1 layout change.

---

## 9. Executable tests (v3) and what is still needed

| # | Calculation | Pass | Result (synthetic) |
|---|---|---|---|
| **T1** | every suspected cut with demand in the last 24 months, per window | ROP > 0; ROP ≥ `ropR`; SS ≥ `ssR`; SS ≥ occ.ss; ROP ≥ occ.rop; ROP = ltd + SS; 'reorder point' | **pass**: 4,157 cuts (+ 2,640 repeated-gap cuts) per lead time, 0 exceptions in every window |
| **T2** | (a) flagged intermittent and lumpy cuts against their own Occasional (24-month) policy and approved; (b) unflagged cuts identical to today's shadow | 0 exceptions | **24 months: pass** (31 cuts, 0 exceptions); **6/12/18 months: FAIL** (12–31 exceptions); gated: pass; (b) by construction, plus the patch check (0 differences) |
| **T3** | replay demand served, every group (now including repeat4 and repeat2), seed and lead time | ≥ approved − 2 points | **pass** in every window; labels re-verified, 0 disagreements |
| **T4 (a)** | genuine and long-fade excess | ≤ 1.05 × approved | **FAIL** in every group, seed, lead time and window. **Accepted provisionally under Option C**; Fading stays excluded from switch-over |
| **T4 (b)** | stock-outs per product-year: gapReturn, repeat4, repeat2 | ≤ approved | **pass** in every window |
| **T5** | 21 v2 hand cases, plus 84 repeated-gap cuts against the independent oracle | every case matches | **pass**: 21/21 and 84/84 |
| **T6** | Tag-7 equivalence on the implementation | 25/25 | baseline only (25/25 on today's code); to be rerun on any implementation |
| **T7** | real data (below) | below | **not executable without your data** |

**T7 (provisional, to be calibrated on the first real dataset).**

- **Inputs:** per customer, at least 50 products and at least 24 months, with a ground-truth list in three classes:
  - **discontinued:** no further sales intended;
  - **temporarily paused:** expected to return, for example a seasonal break, a supply interruption or a customer's periodic
    ordering;
  - **active.**
- **Recall:** at least 90% of discontinued products suspected within 6 months of their last sale.
- **False suspicion:** no more than 2% of active product-months.
- **Paused products are reported separately.** Suspecting them is where Stage 1's safety benefit lies. Measure their exit lag,
  stock-outs and excess against approved and against today's shadow.
- **The 2% limit is tighter than the synthetic rate.** It is below the synthetic intermittent false-suspicion rate of 1.0–2.3%
  of product-months ("now 1.0–2.3% for intermittent", `PHASE2-REVIEW-RESPONSE-2.md`, line 130). In this run, 1.5–2.3% of
  intermittent cuts were suspected. If the real rate exceeds 2%, that is a reported finding. It does not trigger a change to
  detection, which stays fixed under decision 1.
- **Rerun on the real data:** the £ comparison of §2 and the window table of §4.
- **Real data stays local** and never enters the repository.

**Evidence required before implementation:**

1. **T7 on at least one real dataset** with the discontinued / paused / active list. Without it, the commercial balance between
   long-fade excess and gap-return safety cannot be judged.
2. **The £ comparison (§2) rerun on that data**, with the customer's own costs.
3. **Your decision that the 24-month window stays** (my recommendation, §4.3), or an explicit acceptance of the T2 violation if a
   shorter window is preferred.
4. **Before release:** T6 on the implementation, and T1–T5 rerun against the implementation rather than the prototype.

---

## 10. Material changes from v2, and why

| # | Change | Why |
|---|---|---|
| 1 | P2–P4 replaced by the consistent formula (`SS = max(occ.ss, ssR, ropR − ltd)`, `ROP = ltd + SS`) | Owner decision 2. Removes v2's ROP ≠ ltd + SS inconsistency (R2) in about 40% of cuts. Cost measured: long-fade excess ÷ approved 1.46–1.61 against 1.45–1.60 for v2 (30 days). |
| 2 | Floors fixed to `ropR` / `ssR` | Owner decision 3 (R5 closed) |
| 3 | T4 (a) status: "FAIL, accepted provisionally (Option C); excluded from switch-over"; Option D removed | Owner decision 1. The benchmark is unchanged and the failure stays visible. |
| 4 | New §2: £ per product (median, range, mean, n) against approved and today's shadow | Requested. v2 had only group ratios. |
| 5 | New §3: realism and limitations of the long-fade data | Requested. Relevance stated as unknown. |
| 6 | New §4: lookback windows 6/12/18/24 with the full trade-off, the separation mechanism and its proof; recommendation to keep 24 months | Requested. The shorter windows break T2. |
| 7 | New groups repeat4 and repeat2 in T3, T4 and T5; T5 extended by 84 cuts with an independent oracle | Requested. This found that the repeated-gap product does not stay suspected. |
| 8 | T3 labels re-verified (0 disagreements); today's shadow is shown to fail T3 for long fades and gap returns | Requested. The second point is new information. |
| 9 | Replay month lengths corrected to the calendar; v2 reproduced exactly with the old lengths | Found while building v3: the v2 list was shifted by one month. Effect ≤ 0.03 on any ratio. |
| 10 | T7 redefined: three ground-truth classes, paused products reported separately, the 2% limit noted as tighter than the synthetic rate, calibration on the first dataset | Owner decision 4 |
| 11 | State switching recorded as an accepted consequence; smoothing recorded as a later improvement | Requested (v2 R3) |
| 12 | R3 wording: the six-upload line needs forecast history, with months-based wording as the fallback | Requested (v2 R6) |
| 13 | New risks R11–R14 (below) | Findings of this round |

**Risks added to v2's R1–R10** (R2 and R5 are now closed by decisions 2 and 3):

| # | Risk | Evidence | Handling |
|---|---|---|---|
| R11 | A shorter lookback lowers protection for false-positive intermittent and lumpy products | T2: 12–31 of 31 exceptions | Keep 24 months |
| R12 | T4 (a) cannot be met by the suspected policy alone while the approved floor is kept | Even ROP = approved gives 1.16–1.31; 25–63% of the long-fade gap arises on non-suspected days | Accept under Option C; revisit only with real data |
| R13 | The repeated-gap replay does not test availability (0 stock-outs for every policy) | §5.4 | A harder variant is needed if availability under repeated gaps matters |
| R14 | Today's Occasional policy holds 1.3–1.8 × approved excess on periodically returning products, with no stock-out benefit in this scenario | §5.4 | Outside Fading scope. Reported in Proactive Engineering Findings. |

---

## 11. Recommendation

1. **Keep Option C.** On this evidence no tested design meets T4 (a) while keeping every protection. Stage 1's increment over
   today's shadow is near zero for library fades and material for long fades (median £4,063–£8,544 per product, synthetic costs).
   In return there is a large gap-return safety gain.
2. **The evidence actively supports C over the alternatives** (A, B, every lookback window, the gated variant). It **does not
   prove C is commercially worthwhile.** That depends on the real proportion of discontinuations to pauses, which only T7 can
   measure.
3. **Keep the 24-month window.** Shorter windows fail T2, and none passes T4 (a). If real data later shows long fades are common
   and costly, "gated 6" is the only variant measured here that keeps T2. It removes 14–45% of the long-fade excess over approved.
4. **Fading stays excluded from switch-over.**
5. **Implementation should wait for T7 on one real dataset,** with the three-class ground-truth list. When you approve it, the
   implementation itself is small (§12).

---

## 12. Future implementation map (not done; updated for v3)

| File | Change |
|---|---|
| `js/forecasting.js` | `CGShadow.policy`: replace the Fading branch with P1–P7. Recursive Occasional call with `{…P, segment: 'Occasional'}` and **no lookback parameter**; the consistent formula against `x.ropR` / `x.ssR`; `fin()` without `noOrder`; R1–R3 text in `why`. Bump `CGShadow.VER`. `CGProfile` unchanged. |
| `js/engine/engine-api.js`, `js/ui/screens.js` | No change expected (as v2) |
| Tests (new files only) | A P1–P7 / R1–R3 unit test (including R9); T5 including the 84 repeated-gap cuts; each with its own registry entry and protected line, approved individually |

---

## 13. Reproduction and artefacts (all under `stage3-design/stage3c/phase2/`)

Run from `stage3-design/stage3c/phase2`, with `NODE_PATH` holding `xlsx`. All runs are deterministic (fixed seeds, no clock).

```
node tools/fading-stage1/check-lookback-patch.js > fading-stage1/v3-lookback-patch-check.json   # ~1.5 min; exit 1 on a difference
node tools/fading-stage1/run-v3-replay.js 30 > fading-stage1/v3-replay-lt30.json                # ~5 min each
node tools/fading-stage1/run-v3-replay.js 60 > fading-stage1/v3-replay-lt60.json
V2DAYS=1 node tools/fading-stage1/run-v3-replay.js 30 > fading-stage1/v3-replay-lt30-v2days.json  # v2 reproduction
node tools/fading-stage1/run-t5-repeat.js > fading-stage1/v3-t5-repeat-engine.json
python3 tools/fading-stage1/t5-repeat-oracle.py > fading-stage1/v3-t5-repeat.json              # exit 1 on a difference
python3 tools/fading-stage1/summarise-v3.py > fading-stage1/v3-summary.json
```

**Script dependencies.**

| Script | Needs |
|---|---|
| `common-v3.js` | `common.js` (v2, unchanged) |
| `run-v3-replay.js`, `check-lookback-patch.js` | `common-v3.js` |
| `t5-repeat-oracle.py` | the output of `run-t5-repeat.js` |
| `summarise-v3.py` | both `v3-replay-lt*.json` files and v2's `t1-t4-lt30.json` / `t1-t4-lt60.json`; it uses `v3-replay-lt30-v2days.json` if present |

All scripts read `js/` and `tests/stage3c/` and write only to stdout. **Nothing under `tests/` or `js/` is modified**; the
forecasting change exists in memory only. The v2 scripts and outputs are unchanged.

**New this round (uncommitted):**
- **Tools:** `tools/fading-stage1/common-v3.js`, `run-v3-replay.js`, `check-lookback-patch.js`, `run-t5-repeat.js`,
  `t5-repeat-oracle.py`, `summarise-v3.py`.
- **Outputs:** `fading-stage1/v3-lookback-patch-check.json`, `v3-replay-lt30.json`, `v3-replay-lt60.json`,
  `v3-replay-lt30-v2days.json`, `v3-t5-repeat-engine.json`, `v3-t5-repeat.json`, `v3-summary.json`.
- **This document.**
