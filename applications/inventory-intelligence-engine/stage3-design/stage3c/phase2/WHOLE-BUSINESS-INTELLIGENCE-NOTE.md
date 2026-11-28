# Research note: whole-business intelligence

**Date:** 28 Nov 2026.
**Status:** research only, as instructed. Nothing in this note is implemented or approved.

## What the data already supports

SCIE's workbook already connects:

- products to materials, through the bill of materials (BOM);
- materials to suppliers, through the default supplier and purchase orders;
- stock to money, through unit costs.

The engine already has:

- a material requirements calculation (MRP and feasibility);
- supplier scores;
- a forecast for each product.

Most "whole-business" questions can therefore be answered by joining existing results, rather than by collecting new data.

## Recommended shortlist (strongest first)

1. **Spend plan under a purchasing budget.**
   - **What it does:** when suggested orders cost more than the cash available, rank them by the shortage risk avoided per £ spent.
   - **Evidence:** the budget-constrained multi-item ordering literature finds that a simple greedy rule works well: buy items in
     order of their marginal effect on cost until the budget is spent (Boonstra et al., robust knapsack newsvendor).
   - **Why it suits SCIE:** cash constraints are a leading cause of small-business failure, and most UK SMEs report cash-flow
     problems (as cited by Chen & Archibald, EJOR 2026).
   - **What it needs:** the shadow ranking (already built), an optional budget figure, and the order values (already
     calculated).
   - **Benefit:** a direct, explainable answer to "what should I buy this month with £X?".
   - **Cost:** low.
2. **Supplier exposure map.**
   - **What it does:** for each supplier, the products and revenue that depend on it, its lead-time reliability (the blended
     spread), and the stock £ at risk if it slips.
   - **What it needs:** BOM × supplier × cost, all present already.
   - **Benefit:** shared supplier risks become visible ("three of your top ten products depend on SUP004, which is late 40% of
     the time").
   - **Cost:** low to medium.
3. **Root cause of shortages across the BOM.**
   - **What it does:** when a product is at risk, trace whether the cause is its own demand, a component material, or that
     material's supplier.
   - **What it needs:** MRP links plus the shadow shortage flags.
   - **Benefit:** the consultant can say why, not just what.
   - **Cost:** medium.
4. **Financial consequences of alternative purchasing decisions.**
   - **What it does:** compare two or three purchasing scenarios on four measures: cash tied up, expected shortages, excess at
     the end of the period, and order count.
   - **What it needs:** the replay simulator (already built), run on the customer's own history.
   - **Benefit:** scenario evidence rather than opinion.
   - **Cost:** medium.
   - **Limitation:** the replay uses the customer's past, so it is only as good as the history.
5. **Warehouse capacity check.**
   - **What it does:** add the planned stock of the suggested orders against an optional capacity figure (units, pallets or £)
     and flag the months that exceed it.
   - **What it needs:** one optional input.
   - **Benefit:** prevents recommendations that physically cannot be stored.
   - **Cost:** low.

## Ideas not to pursue yet, and why

- **Full multi-echelon optimisation.** Optimising buffers at every level of the BOM jointly is heavy and hard to explain, and
  SMEs rarely have the data quality it needs. Item-level policies with BOM-aware root cause (shortlist item 3) give most of the
  value.
- **Demand Driven MRP (DDMRP) decoupling-point placement.** DDMRP places buffers at chosen decoupling points so that variability
  is not passed down the chain. Research notes, however, that how to choose buffer locations is not clearly defined. It is a
  methodology change for the customer's planning, not an analysis add-on, so it should be considered after real-data validation.
- **Cash-flow models with financing (overdrafts, trade credit).** These exist in the academic literature, but they need
  payment-term and banking data that SCIE does not collect. The commercial value is unclear before shortlist item 1 is proven.
- **Machine-learning or "global" forecasting models across the business.** There is no evidence of benefit at SME data sizes,
  they are opaque, and they would conflict with the explainability principle.
- **Automatic purchasing or ERP write-back.** This conflicts with "the customer remains in control" and with the approval
  governance.

## Recommendation

After Phase 2, build **items 1 and 2** (low cost, high commercial value, data already present) as shadow previews. Item 3
follows naturally from item 2. Real-data validation (Phase 4) should precede any customer-facing use.

**Decision for the owner:** whether to add an optional **purchasing budget** input and an optional **warehouse capacity** input.
Both change the customer data format.

## Sources

- [Boonstra et al., Robust knapsack ordering for a partially-informed newsvendor with budget constraint](https://arxiv.org/pdf/2301.02662)
- [Chen & Archibald, multi-product cash-flow inventory problem (EJOR 2026, open access)](https://bura.brunel.ac.uk/bitstream/2438/33155/3/FullText.pdf)
- [Microsoft: Demand Driven MRP overview](https://Learn.microsoft.com/en-us/dynamics365/supply-chain/master-planning/planning-optimization/ddmrp-overview)
- [Bayard, Grimaud & Delorme, Study of buffer placement impacts on DDMRP performance](https://hal-emse.ccsd.cnrs.fr/emse-03485280/document)
