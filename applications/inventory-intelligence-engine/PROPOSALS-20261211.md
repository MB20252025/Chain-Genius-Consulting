# Proposals needing the owner's approval (11 Dec 2026)

These change an approved calculation, business rule or customer-facing money figure. Each was written so it could be
approved, changed or declined on its own.

**Owner decisions, 11 Dec 2026:**
- **P1:** approved for a shadow run only (see SHADOW-FG-BUYBY.md). It is not customer-facing until separately reviewed and approved.
- **P2:** approved and applied.
- **P3:** approved and applied. The Diagnostic report is the customer report; the older management summary stays, for internal use.

## P1. Buy-by dates for finished products (retailers, wholesalers, distributors)

- **Today:** materials get an act-by date, an order quantity and an urgency tier from MRP. Finished products only get a
  risk class (Critical, High, Medium, Low). A retailer learns *what* is short, but not *when to reorder* or *how much*.
- **Proposal:** for finished products that are bought rather than made (no bill of materials), apply the same act-by logic
  materials already use. The act-by date is the date projected stock reaches safety stock, minus the product's lead time.
  The suggested quantity would cover lead time plus the review period. These would appear in What to buy and in the
  priority findings, with the same urgency tiers and confidence labels.
- **Why:** it turns the retail diagnostic from "what's short" into "what to order and when", which is the question a
  retailer pays to have answered. It would also be most of SCIE's value for half of the target sectors.
- **Risks:** finished-product lead times are often missing from retail data, so they would fall back to supplier or default
  lead times, and confidence would be lower. It is a new customer-facing purchasing figure.
- **Tests:** a shadow run first, not shown to customers. Then: hand-worked examples (act-by passed, today, 1–7 and 8–14 days,
  no lead time, no demand), identical results for manufacturers (who have bills of materials), the retailer browser journey
  extended, and the act-by date checked against the material rule on the same numbers.
- **Effort:** about one batch, plus the shadow comparison.

## P2. Suggested order value when unit costs are missing

- **Today:** when the materials needing a new order have no recorded unit cost, the finding reads "Suggested new orders:
  £0 at recorded unit cost", and the Suggested purchasing value card shows £0. Missing costs are added as £0.
- **Proposal:** follow the existing partial-aware rule for totals (X1: unknown values are left out of totals, and totals say
  how many items they cover).
  - When no material has a cost, show "value not available (no unit cost recorded)" and leave the card empty instead of £0.
  - When some have a cost, show "£X at recorded unit cost for N of M materials".
  - Values where every cost is present are unchanged.
- **Why:** "£0" to order reads as "nothing to spend" and contradicts "42 materials need ordering now". A customer who
  spots it stops trusting the other money figures.
- **Risks:** it changes how a customer-facing money figure is shown, which is why it needs approval. No figure changes when
  costs are present.
- **Tests:** a new check with no costs, a partial-costs check (N of M), and the existing findings tests unchanged (261).
- **Effort:** small. An automatic safety check stopped the change during development, so it is waiting for an explicit
  instruction.

## P3. One management summary, not two

- **Today:** the printed Management report (the older Summary tab) and the priority findings describe the same situation in
  different terms. For example, "Secure supply for the 16 critical items" in the older report, against "42 materials need
  ordering now" in the findings. The new Diagnostic report uses only the priority findings.
- **Proposal:** make the Diagnostic report the customer document. Keep the older Management report as an internal print
  only, labelled as such.
- **Why:** two summaries with different numbers in one engagement is the quickest way to lose a customer's confidence.
- **Risks:** none to calculations. It changes which document is presented.
- **Tests:** a wording change and the Reports screen check.
