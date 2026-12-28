# Staging exercise and first-customer launch assessment

Prepared 28 December 2026.

**Runs after** `development/v0.7` is integrated with `development/v0.7-next` and CI is green.

**Uses the existing staging environment:**

- the separate Cloudflare account, Worker `chain-genius-staging` and its own database;
- Stripe test keys only (`sk_test_`);
- no email leaves staging;
- fictional data only.

Production is not touched, and live payments stay off.

## How it is started

1. Append `Request: deploy staging` as the last line of `platform/STAGING-REQUEST.txt` on `development/v0.7`. This triggers `deploy-staging.yml`.
2. For the full customer journey with Stripe test checkout, append `Request: test centre` to `platform/STAGING-STRIPE.txt`. This runs `scripts/test-centre-staging.mjs`.

## What is checked, and how

| # | Check | How | Pass means |
| --- | --- | --- | --- |
| 1 | Stock date: asked for when missing | Upload the builders-merchant example (no stock date column) and press Check | Check stops with "a stock date is required"; entering 30 Nov 2026 lets it pass, and the report says the date came from the customer |
| 2 | Stock date: text dates | Pet-shop example, no date setting chosen | Check names the "Count date" text dates. "Read them day first" fixes it, and no report says 1970 |
| 3 | Matching journey on a phone | Same steps at 390 px width (Android Chrome) | Stock date field and banner usable; nothing cut off |
| 4 | Monitor: stock position | Diagnostic, released, then a Monitor refresh | "Since your last report" shows "Your stock position" and "Needs attention next" |
| 5 | Dead stock | Diagnostic and Monitor PDFs, then a Health Check | Section with PS-1023 in the Diagnostic and Monitor; none in the Health Check |
| 6 | Owner-only intelligence | Owner case page, then the customer's case and PDF | Owner page: supplier intelligence, demand trends, materials, report quality. Customer case data and PDF contain none of them |
| 7 | Demand trends | Owner page for the Monitor refresh | "Not compared with the previous report: same months" (same files); no trend changes claimed |
| 8 | Manufacturer | Manufacturer example as a Diagnostic | Materials section on the owner page only; no money figures; PDF unchanged in kind |
| 9 | Presentation | Read the PDFs | No broken tables, no zero-value materials section for retailers |

Checks 1–8 are already covered by automated tests on the side branch (stock-date, browser B18, report M-E6/M-E7/M-E8, SI1, RQ2, P37b, upgrade U6c). Staging adds the real Cloudflare and Workers runtime, the deployed portal, and a person's eye on mobile layout.

## First-customer launch assessment

### Ready

- **The free Health Check, Diagnostic and Monitor journeys** work end to end in tests and on the Product Test Centre.
- **Stock-date handling** no longer produces a 1970 report.
- **The dead-stock finding** is approved with safeguards.
- **Monitor** explains movement between reports.
- **Safeguards against misleading output:**
  - no invented dates, sales, costs or prices;
  - no recoverable-cash or savings claims;
  - owner-only checks stay out of customer reports.

### Not yet ready, or depending on you

- **Live payments are inactive.** Activation is your separate decision.
- **Production still runs deploy #37.** The work since then needs a production deployment you approve.
- **No real-customer validation yet.** Every score and test here uses fictional data. The first real dataset should be reviewed by you before release (consultant review mode).

### Recommendation

Once integration and staging pass, the product is ready for a first customer on consultant review: you approve each report before it is released. The live-payment and production decisions remain yours.
