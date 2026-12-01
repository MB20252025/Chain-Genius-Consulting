# T4 (a) excess-stock failure: reproduction, root cause and resolution (round 4, 29 Nov 2026)

**Status:**
- All evidence is **synthetic**.
- **T4 (a) still FAILS.** No criterion, benchmark or protection was changed. No production code was changed.
- Tools: `tools/fading-stage1/run-t4-rootcause.js`, `flag-coverage.py`. Outputs are in `fading-stage1/round4/`.

## 1. Reproduction

On the implemented engine, with the replay method used since v2 (each policy starts with its own reorder point + order quantity),
the failure reproduces exactly:

| Group | Stage 1 ÷ approved excess, 30 days | 60 days | T4 (a) limit |
|---|---|---|---|
| Library fades | 1.156–1.253 | 1.153–1.186 | ≤ 1.05: **FAIL** |
| Long fades | 1.462–1.607 | 1.513–1.655 | ≤ 1.05: **FAIL** |

These are identical to v3 and to the implementation runs. The default `run-impl.js` output is still byte-identical.

## 2. Exact root cause

**The mechanism, measured on every suspected decision:**
1. **The Occasional reorder point is built from a window that is mostly pre-fade demand.** Stage 1 uses the unchanged Occasional
   policy: a 95% fill quantile of lead-time demand, bootstrapped from the **last 24 months**. For a product that has just faded,
   most of that window is the old, higher demand. The median pre-fade share of the window is **54%** for long fades, **71%** for
   library fades and **63%** for paused products.
2. **So the Occasional ROP sits well above the approved ROP.** The median ratio is:

   | Group | 30 days | 60 days |
   |---|---|---|
   | Long fades | 1.43–1.48 × | 1.61–1.66 × |
   | Library fades | 1.21–1.27 × | 1.34–1.39 × |
   | Paused products | 1.40–1.44 × | 1.48–1.52 × |

   The approved floor binds in only 34–44% of suspected long-fade cuts. In the rest, the Occasional ROP is higher.
3. **Normal reorder suggestions continue (decision 4), so Stage 1 orders up to that higher ROP.** For a discontinued product with no
   demand, that stock never sells: it is pure excess for the rest of the year. Measured with every policy starting from the same
   stock, the excess on zero-demand long fades is £1.82M–£2.24M under Stage 1 against £1.22M–£1.63M under approved (30 days, per
   seed).

**Secondary causes:**
- **Library fades inherit their excess:** most of it is stock bought under today's unchanged shadow before detection (v3 §2.3).
  Stage 1 ÷ today's shadow is only 1.01–1.04.
- **For long fades, 25–46% of the excess over approved arises on days the product is no longer suspected** (v3 §2.3).

## 3. Calculation, assumptions or test expectation?

| Candidate | Finding |
|---|---|
| **The calculation** | **No defect.** The implementation is bit-identical to the specified formula on every suspected cut (round 2, `impl-vs-v3-reproduction.json`). The excess measure (stock not needed in the next 90 days, at unit cost) is computed the same way for every policy. |
| **The test assumption: opening stock** | **A genuine measurement flaw, but a minor one.** Since v2, each policy started the replay with its own ROP + order quantity, so it was credited with stock bought before the window. Opening stock is a fact of the past, not a decision of the policy being tested. **Corrected** in the analysis tools: `common-v3.js` `replay(…, opening)`; `run-impl.js` with `OPENING=approved`; T7's default. Every policy now starts from the approved ROP + order quantity. The default still gives byte-identical old outputs. Effect: long fades 1.462–1.607 → **1.440–1.571** (30 days) and 1.513–1.655 → **1.444–1.564** (60 days); library fades change by at most 0.028. **T4 (a) still fails.** T3 and T4 (b) still pass in every group, seed and lead time. |
| **The test expectation** | **The real conflict.** T4 (a) allows 5% over approved. Stage 1 can never go below approved (the floor), and its Occasional component is a median 1.4–1.7 × approved for fades. So T4 (a) can only pass if the Occasional uplift is removed for discontinued products. Every way of doing that **from the demand history** removes it for paused products too, because the two are indistinguishable until demand returns (21 of 21 identical pairs, round 3). The criterion is not wrong. It measures a real cost, and the design deliberately pays that cost to protect paused products. |

**Every alternative measured so far fails T4 (a):**

| Alternative | Result |
|---|---|
| ROP = approved while suspected (v2 option A) | long fades 1.16–1.31, and gap-return stock-outs roughly triple (0.83–1.28 against 0.30–0.40) |
| Six-month cap (v2 option B) | barely changes anything |
| Shorter bootstrap windows: 6 / 12 / 18 months (v3) | still fail, and break T2 for false-positive intermittent products |
| Gated 6-month window (v3) | 1.37–1.51 |
| Customer status (`Active_YN` = N → approved policy; synthetic, `round4/flag-coverage.json`) | library fades pass from about **80%** flag coverage; long fades pass in all three seeds **only at 100% coverage** (90%: 1.004–1.116 at 30 days). A few large unflagged products dominate. |

## 4. Interactions

- **Paused products:** the excess Stage 1 holds on discontinued products is the same mechanism that protects paused products.
  - Gap-return stock-outs are 0.30–0.94 per product-year under Stage 1, against 1.85–3.01 under approved.
  - Demand served is 5–11 points higher.
  - All of this holds with common opening stock too.
- **Returning demand:** after a return, products are typically Occasional for several months (the 24-month window still holds the
  zeros), so they keep a buffer. The exit lag from Fading is 0–4 months.
- **Repeated gaps:** these products are suspected only in the first cycle. Their excess is today's Occasional policy, not Stage 1
  (v3 §5).
- **Discontinued products with residual sales:** Stage 1 avoids the stock-outs that running them down would cause (548 a year in the
  synthetic set). They are not pure waste.

## 5. Resolution

1. **No genuine defect in the implementation.** No production change is justified by T4 (a).
2. **One measurement flaw (opening stock) is corrected in the non-protected analysis tooling.** Both results are kept and labelled.
   The correction is small, does not change any pass/fail, and **does not resolve T4 (a)**.
3. **The remaining failure is a design trade-off, not a bug:** history-only protection of paused products necessarily stocks
   discontinued ones.
   - **The only measured path to passing T4 (a) without harming paused products is customer status information**, and it needs
     near-complete coverage for long fades.
   - That rule is not approved and is not implemented. It must first be measured on real data (T7 v2: confusion matrix, the e/f
     errors, `Active_YN` coverage).
4. **Recommendation:**
   - keep Option C and keep Fading excluded from switch-over;
   - adopt the common-opening replay as the governing T3/T4 measurement method from now on (it is the fairer comparison), with the
     old method kept for continuity;
   - decide on the `Active_YN` rule only after T7.
