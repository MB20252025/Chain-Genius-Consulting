# Stage 1 replay v4: missing months as unknown, against v3 (Round 8, 30 Nov 2026)

**Status:** SYNTHETIC. Analysis only.
- No engine behaviour changed for this.
- **No recorded output was overwritten.** v3 (`common-v3.js`) and every recorded v3 output stay as they were. The default
  `run-impl.js` output is still byte-identical to `round4/impl-replay-opening-approved-lt*.json`.

**Tools:**
- `tools/fading-stage1/common-v4.js` (the v4 replay);
- `run-impl.js` with `REPLAY=v4`;
- `compare-replay-v3-v4.js`;
- `run-missing-stress.js`.

**Outputs:** `fading-stage1/round8/`:
- `impl-replay-v4-lt30.json`, `impl-replay-v4-lt60.json`;
- `compare-replay-v3-v4-lt30.json`, `compare-replay-v3-v4-lt60.json`;
- `missing-stress-lt30.json`, `missing-stress-lt60.json`.

## 1. What v4 changes (amendment A2)

| | v3 (old) | v4 (new) |
|---|---|---|
| a replayed month with no recorded value | **zero demand** | **unknown demand.** Its days consume nothing, and are left out of demand served, units wanted and stock-out counting. Stock is carried through unchanged. |
| hindsight excess on a day whose next 90 days include unknown demand | counted (unknown months as zero need) | **left out** (cannot be known); `excessDays` counts the days measured |
| everything else (decisions, policies, opening stock, order quantity, random daily spreading and seeds) | — | identical |

**Both replays use the common approved opening stock** (the governing method, owner decision 2 of Round 5).

## 2. The recorded Stage 1 groups: old against new

**Result: identical at 30 and 60 days.**

| Check | Result |
|---|---|
| Classification, Fading detection and every T1/T2 check | **identical** (decisions do not depend on the replay) |
| Reorder points and safety stock | **identical** (the same decisions) |
| Products with any unknown demand day in v4 | **0 of 2,400** product-seed combinations |
| Products whose v4 numbers differ from v3 | **0** |
| T3, T4 (a), T4 (b) verdicts | **unchanged**: T3 pass; T4 (a) **FAIL** (long fades 1.523× approved excess at 30 days, 1.504× at 60, as before); T4 (b) pass |

Totals, Stage 1, all groups, 30 days (identical in v3 and v4):
- demand served 96.31%;
- 0.723 stock-out events per product-year;
- average stock £65.4m;
- average excess £45.0m.

These are sums over 3 seeds and 2,400 synthetic products: inventory values, not money.

**Why there is no difference.** The only missing months in these groups are **before a product launches** (the "new" pattern in
the "other" group: 8–23 series per seed). The engine makes no decision for a product before its first row, so those months were
never replayed by v3 either.

**Conclusion: the old treatment did not affect any recorded Stage 1 conclusion.**

## 3. Stress test: missing months inside the replay window (new; not a recorded group)

**Set-up:** the "other" group's complete series (352, 343 and 337 products for the 3 seeds), in four shapes:
- unchanged;
- a 3-month gap between recorded rows (months 29–31);
- rows stopping 3 months before the end;
- rows stopping 6 months before the end.

The engine makes the decisions (missing months unknown there, A2). The same decisions are replayed by v3 and v4. All figures are
summed over the 3 seeds, for the **approved** policy, at 30 days.

| Shape | Demand served | Units wanted | Stock-out events / product-year | Average stock | Average excess |
|---|---|---|---|---|---|
| unchanged (control) | 95.20% = 95.20% | 2,125,602 = | 1.712 = 1.712 | £17.09m = | £2.75m = |
| gap of 3 (interior) | 94.85% = 94.85% | 1,605,252 = | **1.368 → 1.829** | £20.58m = | **£6.28m → £4.35m** |
| stopped 3 months | 95.46% = 95.46% | 1,562,725 = | **1.117 → 1.494** | £19.97m = | **£9.57m → £1.92m** |
| stopped 6 months | 96.53% = 96.53% | 1,025,061 = | **0.482 → 0.971** | £23.21m = | **£16.27m → £2.49m** |

At 60 days the pattern is the same: stopped 6 months, stock-outs 0.687 → 1.385, excess £25.04m → £6.90m.

**What this shows.** Reading missing months as zero would **not** have changed demand served: zero-demand days add nothing to served
or wanted. But it would have **understated the stock-out rate** (unknown days diluted the year) and **overstated hindsight excess**
(stock held against "zero" future need), by up to 6.5× for products whose rows stopped. It also changes comparisons between
policies:

| Shadow v4 / Stage 1 excess against approved | v3 | v4 |
|---|---|---|
| stopped 3 months, 30 days | 1.25× | 2.01× |
| gap of 3, 30 days | 1.39× | 1.53× |

**Fading:** missing months triggered Fading in **none** of the 3 seeds × 12 cuts for the gap and stopped shapes. The only Fading
cut in the set is one unchanged series. This is further evidence of the A2 rule ("missing data never independently triggers
Fading").

## 4. Decision

**v4 is the replay to use for every future Stage 1, T3/T4 and T7 consequence measure.** T7 has used the same treatment since v3.2.
- On the recorded groups it changes nothing, so **no recorded conclusion is revised and no historical result is replaced**.
- On real workbooks, where rows stop and gaps occur, v3 would have been biased.

The v3 outputs stay as the historical record. `REPLAY=v4` is opt-in in `run-impl.js`, so the recorded v3 outputs remain
reproducible byte for byte.
