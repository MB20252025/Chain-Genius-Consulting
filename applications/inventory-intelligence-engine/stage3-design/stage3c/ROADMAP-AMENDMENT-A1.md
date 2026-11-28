# Roadmap amendment A1: how the Phase 2 criteria are measured

**Status:** approved by the owner on 28 Nov 2026 ("Revise the Phase 2 evaluation approach to measure actual demand served...
formally version any amendments", decision 4). This amendment version is `A1`.

**What it does and does not change.** `ROADMAP.md` stays frozen and unchanged (SHA-256 `d03cebbc…`); this document versions the
measurement only. The frozen criteria are kept as the **historical baseline**: every evaluation report also gives the ratio
computed exactly as frozen (`ratioFrozenTargetsOnly`, targets 90/95/98% only).

## Why it was needed

The verification found two problems with the frozen measurement, both on the held-out synthetic replay:

1. **Per-product interpolation could rarely be done.** The frozen method reads each product's own stock at exactly 95%
   availability. Only 51 of 463 products ever crossed 95% within the targets.
2. **The 95% setting is not demand served.** SCIE's 95% setting protects against running out within an order cycle. It is not
   the share of demand served from stock, and for occasional and variable products demand served fell 7–12 points short of 95% (approved method).

## Amended measurement (version A1)

| Item | Frozen (baseline) | A1 |
|---|---|---|
| Availability | not defined | **Share of demand served from stock** (fill rate): units served ÷ units demanded, measured day by day over the replayed months, with unserved demand lost. A blank demand month is never counted. |
| Targets | 90%, 95%, 98% | 90%, **95%, 98%, 99%, 99.5%**. Both methods use the same targets, ordering rule and lead times. |
| Stock at equal availability | each product's own curve | **Segment level:** the segment's totals of demand served and stock £ form one curve per method, read at 95% by linear interpolation, never by extrapolation.<br>**Product level, reported alongside:** how many products bracket 95% in both methods, their median ratio, and the share of products where the shadow method needs no more stock. At the 95% target, also the median share of demand served and how many products the shadow serves less or more. |
| Statistical test | ratio R with a 95% bootstrap interval; non-inferiority if the upper bound is ≤ 1.02 | Unchanged, applied to the segment-level ratio. |
| Not measurable | — | A segment whose curve does not reach 95% in either method is reported **"not measurable"**. It counts as **not met**, never as passed. |
| Segments assessed | ≥ 20 products | Unchanged. |

**What is unchanged:**

- every other Phase 2 criterion and fallback;
- the contingency rule and the Exceptions register;
- the requirement that every synthetic result is reported as relative only.

## Tooling

`tests/stage3c/inventory-eval.js` implements A1. Its output files are kept in `phase2/inventory-eval-*.json`.
