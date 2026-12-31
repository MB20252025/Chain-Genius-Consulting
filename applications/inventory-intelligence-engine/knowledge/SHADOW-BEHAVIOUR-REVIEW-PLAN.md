# Review plan: the 14 shadow supplier behaviours

Prepared 31 December 2026 at the owner's request (brief of 31 Dec, 13:06). **This is a plan only.** It releases nothing, changes
no behaviour's status and makes no shadow or restricted behaviour visible to customers. Any release later needs the owner's
approval through the existing process.

## Why a review is needed

The 14 behaviours with status `shadow` in `supplier-behaviours.json` are detected today but shown only on the owner's case page.
Each has synthetic tests, but none has been checked against a real business's purchase orders. Synthetic tests show that the rules
do what they say. They do not show that what the rules flag is true, useful or worth telling a customer. A review with genuine
evidence answers that, one behaviour at a time.

## When to start

Start only when suitable customer data is available. That means purchase-order lines from at least three real businesses (more is
better). Each needs 12 months or more of history, with order, promised and received dates, quantities and unit costs, and at least
one supplier per business with 16 or more received lines. Fictional demonstration data does not count as evidence.

Customer data stays in the portal. It is never copied into the repository and never sent to an external AI service.

## The behaviours, and what the review must establish for each

| Id | Behaviour | Minimum evidence (rule) | What the review must confirm with real data |
| --- | --- | --- | --- |
| SB-002 | Deteriorating on-time performance | 8+ received lines with promised dates | The drop is real when the customer is asked, not a change in how promised dates are recorded |
| SB-003 | Recovery after a poor spell | 8+ received lines | Worth telling a customer (informational); does not hide a remaining problem |
| SB-004 | Isolated late delivery | safeguard only | The safeguard stops one late delivery being reported as a trend (count the cases it suppressed) |
| SB-005 | Early deliveries | 6+ received lines | Early arrival really ties up cash or space for the customer; not a promised-date recording habit |
| SB-006 | Late deliveries concentrated on one product | 10+ lines in total | The product really is the cause, not one large order or one bad month |
| SB-012 | Rising short deliveries | 8+ received lines | The received quantities are recorded reliably (blank or partial receipts are a known false cause) |
| SB-021 | Deterioration caused by the business's own ordering | 8+ lines | The safeguard catches real cases; the wording does not blame the customer without evidence |
| SB-024 | Gradual price increase | 6+ priced lines over 120+ days | Unit costs mean the same over time (pack sizes, currency, discounts) |
| SB-025 | Sudden price increase that holds | as SB-024 | As SB-024, and the step matches a real price change the customer recognises |
| SB-026 | Price decrease | as SB-024 | Informational value to customers; check against negotiated discounts |
| SB-027 | One-off price difference | safeguard only | Medians of three suppress one-off prices without hiding real rises |
| SB-028 | Order cost far from recorded cost | 2+ lines | Which of the two figures is wrong in practice; how the customer should fix it |
| SB-040 | Deteriorating supplier serving at-risk products | as the underlying behaviour | The connection to at-risk products is correct and adds to the existing findings |
| SB-043 | New supplier with no track record | none (insufficient list) | Customers find it useful, and it is not read as a warning about the supplier |

## Method for each behaviour

1. Run the shadow detection on each business's data, as the owner case page does today. It must not be visible to the customer.
2. For each detection, the consultant checks the purchase-order lines behind it and, where possible, asks the customer whether it
   matches what happened. Record the outcome as one of: confirmed, explained by data recording, or wrong.
3. Record the cases the rule did not flag but the customer reports (missed cases), where the customer volunteers them.
4. Record in the behaviour's `versionHistory`: the number of businesses, the number of detections, how many were confirmed, and
   the main false causes found.
5. Recommend one of: keep as shadow, change the rule (with new synthetic tests), propose release (to the owner), or withdraw.

## Suggested bar for proposing release

These are proposals for the owner to set, not decisions:

- At least 10 detections across at least 3 businesses.
- At least 80% confirmed.
- No detection that blamed the customer or a supplier unfairly.
- The wording reviewed by the owner.

## Safeguards that stay in place during the review

- Shadow and restricted behaviours stay off customer reports, results pages, Excel and PDF. They appear only on the owner case page,
  as now.
- Owner-only supplier history is never shown to customers.
- No calculated safety stock or reorder point is involved.
- No external AI service is used. The review is rule-based plus the consultant's judgement.
- Restricted behaviours (for example SB-008, SB-010, SB-013) are not part of this review. They need separate owner approval before
  any detection is built.

## What is outstanding

The review cannot start until suitable real customer data exists. No release can be proposed until the review evidence is
recorded.
