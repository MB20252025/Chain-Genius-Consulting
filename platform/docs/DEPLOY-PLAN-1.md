# First live deployment: payments disabled (prepared 23 December 2026, NOT executed)

This needs the owner's explicit approval. Approving it does not approve live payments, Stripe activation or terms publication.

## What is deployed

- **The build:** development/v0.7 at the commit named in the approval request. Live today runs 65325d9.
- **Customer-facing changes:**
  - Paid assessments need a purchase made online before sending. The invoice route and invoice wording are removed from the portal, emails, FAQ and help. While payments are off, paid packages say "online payment is not open yet", and the Free Health Check works as now.
  - Quoted work: the "Ask us" enquiry route stays. The owner can send a quote, which the customer agrees to and pays through Stripe once payments are on. Until then a quote shows "online payment is not open yet".
  - The full offering stays listed, including both Quarterly Stock Reviews and every consultancy service.
  - SCIE Monitor screens appear only once Monitor prices are linked, which they are not. They are therefore hidden.
  - Password reset: other open reset links stop working after a reset, and a "password changed" email is sent.
  - Billing on phones: the comparison table shows that it scrolls sideways.
- **Owner-facing changes:**
  - The header reads "Owner area".
  - The database-size line on the System page, and an email at 70% and 90% of the 500 MB limit.
  - "Grant uses free of charge" (recorded at £0, never revenue).
  - The quote form, and a refund-and-end action for Monitor (unused while payments are off).
- **Not deployed:** nothing from the terms work. The terms pages, data-protection page and terms version (`2026-12-draft`) are unchanged.

## Database migrations (both additive, no existing row changes)

| File | What it does | Risk on live |
|---|---|---|
| `0013_monitor.sql` | 8 new nullable columns on `subscriptions`; a unique index on `entitlements` covering Monitor rows only | None: live has no Monitor entitlements, so the index cannot conflict |
| `0014_quotes.sql` | New `quotes` table; one new nullable column on `orders` | None |

They are applied by `wrangler d1 migrations apply` before the new code goes live. The old code ignores the new columns, so a code rollback stays compatible.

## Payments stay disabled: how this is guaranteed

1. **No Stripe key on live.** Online payment switches on only when `STRIPE_SECRET_KEY` is set.
2. **The deploy refuses any Stripe key, test or live.** If a key were present, the deploy stops before deploying anything. Changing that rule is a separate step that needs the owner's approval.
3. **After deployment:** the catalogue reports `payments: 'not open'`, and checkout answers "Online payment is not open yet".

## Safeguards and rollback

- **Before:** a fresh encrypted backup of live, restore-tested ("backup live now" from main), and Cloudflare Time Travel, which restores any minute of the last 7 days.
- **The deploy itself:** it waits for the owner's approval in the GitHub `production` environment.
- **Code rollback:** `rollback.yml`, run from the GitHub app with the typed confirmation "roll back chain genius". It restores the previous Worker version within a minute. The new columns and table stay and are harmless.
- **Data rollback, only if ever needed:** Time Travel to the minute before the deploy, or the pre-deploy backup. Either needs the owner's separate approval.
- **The held case:** the live test case sent under the earlier invoice terms (CG-20261220-DB5W) stays held until a payment is recorded. Nothing releases it.

## Evidence reported after deployment

1. The deploy log: the commit deployed, the migrations applied, the Worker version.
2. Read-only checks of live:
   - the main website pages and portal sign-in load;
   - the catalogue says payments are off, and checkout refuses;
   - the terms version is unchanged;
   - the held case is still held;
   - the System page shows the database size.
3. The account check, and a backup run after deployment, restore-tested.
4. Rollback readiness: `wrangler deployments list` showing the previous version to return to.

## Update 23 Dec 2026, 16:00

- **Candidate:** development/v0.7 at 3b81d16. Platform baseline 4 passes on it: 0 failed, 0 pending.
- **New since the plan was written:** the confirmation email now states that it only confirms the address and is not the analysis or report. All other changes since then are staging, test or workflow files, none of which reach the live Worker.
- **Migrations:** unchanged (0013, 0014; both additive).
- **Pre-deploy backup:** 51355098859, restore-tested. A new one is taken immediately before the deploy if the gap grows beyond a day.
- **Payments:** still OFF. No live Stripe key is set, and the deploy refuses one.
- **Live price links:** made in the owner area only after you approve live payments. £39.99 → SCIE Diagnostic: Stock (live product "SCIE Standard"); £59.99 → SCIE Diagnostic: Manufacturing ("SCIE Premium"); Monitor monthly and annual. The link check refuses any amount or interval mismatch.
