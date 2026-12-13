# Deploying the customer portal: runbook

**Nothing here has been done.** Every step that deploys, publishes, changes DNS, spends money or accepts real data is the
owner's decision. This runbook makes those steps short and checkable. Order: staging first (test accounts and fictional data
only), then production once staging has passed.

## 0. Decisions before starting

| Decision | Options | Recommendation |
| --- | --- | --- |
| Cloudflare plan | Workers Free; Workers Paid (about US$5 a month) | **Paid** before real customers: 30 days of database recovery instead of 7, higher limits, 10 browser-hours a month for reports. Free is enough for staging |
| Portal address | `*.workers.dev` (free, no DNS) or a subdomain of the company domain (DNS change) | workers.dev for staging; a company subdomain for customers |
| Email | Send by hand from the outbox; or an email provider (Resend: a further processor) | By hand for the first customers; decide after |
| Real data | Only after the privacy pack's checklist is complete (legal review, Cloudflare DPA, ICO fee question) | Staging never holds real data |

## 1. Check the configuration (no network, nothing deployed)

```
cd platform && npm install && node build.mjs && node scripts/preflight.mjs --env staging
```

It lists what is ready and what still needs the owner (database ID, APP_URL, ADMIN_EMAIL). `npx wrangler deploy --dry-run
--env staging` bundles the Worker without uploading anything (checked 13 Dec 2026: 930 KiB, 190 KiB compressed).

## 2. Create the staging resources (owner)

```
npx wrangler login
npx wrangler d1 create chain-genius-portal-staging --location weur
npx wrangler r2 bucket create chain-genius-portal-staging-files --jurisdiction eu
```

Paste the database ID into `[env.staging]` in `wrangler.toml`. Browser Rendering needs no set-up beyond the `[browser]`
binding, which is already there.

## 3. Database and secrets

```
npx wrangler d1 migrations apply chain-genius-portal-staging --remote --env staging
npx wrangler secret put SETUP_TOKEN --env staging          # a long random value, used once
```

## 4. Deploy staging (owner)

```
npx wrangler deploy --env staging
```

Then set `APP_URL` (the address wrangler prints) and `ADMIN_EMAIL` under `[env.staging.vars]`, and deploy again.

## 5. First consultant account

```
PORTAL_URL=https://<staging address> SETUP_TOKEN=<the token> node scripts/first-admin.mjs "Benn ..." you@company.co.uk
```

It asks for a password (not shown). Sign in at the portal and set up two-step sign-in with an authenticator app (compulsory
for the consultant). Then remove the token:
`npx wrangler secret delete SETUP_TOKEN --env staging`.

## 6. Test staging

```
PORTAL_URL=https://<staging address> node tests/hosted-smoke.mjs
```

Read-only: HTTPS and security headers, separation, the render API refusing strangers, every page and resource served.
Then, as a test customer, start the **pet shop example**, complete its matching, and run again with
`SMOKE_WRITE=1 SMOKE_ADMIN_EMAIL=… SMOKE_ADMIN_PASSWORD=… SMOKE_TOTP_SECRET=…`: this builds the PDF with Cloudflare's own
browser (the one thing the local tests cannot prove), and checks the secure cookie on the real domain.

Also by hand, on an Android phone in Chrome: register, confirm the email from the outbox, upload the pet shop files, match,
send (examples cannot be sent: use a test business with the example's files), receive the draft in the admin area, add
commentary, rebuild, approve, release, download as the customer.

## 6b. Payments and automatic release (owner)

1. Create a Stripe account (business details, bank account). In test mode first.
2. Create a Product and Price for each product sold online, at the approved prices (one-off for Diagnostics, Findings Review
   and Consultant review; recurring every 3 months for Quarterly Stock Reviews). Turn on Stripe Tax if registered for VAT.
3. Set `STRIPE_PRICE_DIAGNOSTIC_STOCK`, `STRIPE_PRICE_DIAGNOSTIC_MANUFACTURING`, `STRIPE_PRICE_QUARTERLY_STOCK`,
   `STRIPE_PRICE_QUARTERLY_MANUFACTURING`, `STRIPE_PRICE_CONSULTANT_REVIEW`, `STRIPE_PRICE_FINDINGS_REVIEW` under `[vars]`
   (price IDs are not secret) and `STRIPE_TAX = "on"` if used.
4. Add a webhook endpoint `https://<portal>/api/payments/webhook` for: `checkout.session.completed`,
   `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`,
   `invoice.paid`, `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded`.
5. `npx wrangler secret put STRIPE_SECRET_KEY` and `npx wrangler secret put STRIPE_WEBHOOK_SECRET` (the endpoint's signing secret).
6. Turn on the customer portal in Stripe (Settings › Billing › Customer portal): invoices, payment methods, cancellation.
7. Automatic release: `AUTO_RELEASE = "green"` under `[vars]` releases GREEN reports of automated packages without you.
   Leave it unset (off) until you have reviewed enough reports to trust the rules; `REVIEW_FIRST_REPORTS = "on"` holds every
   customer's first report for you.
8. Email: `RESEND_API_KEY` and `MAIL_FROM` (secrets/vars) so verification links, progress and receipts go automatically.

## 7. Production

The same steps without `--env staging` (database `chain-genius-portal`, bucket `chain-genius-portal-files`, both EU). Do not
reuse staging accounts or data. Publish the website's portal link only after this.

## Backup and recovery

| What | How it is protected | How to recover |
| --- | --- | --- |
| Database (accounts, cases, matchings, audit) | D1 Time Travel: any minute in the last **30 days on Workers Paid, 7 days on Free** | `npx wrangler d1 time-travel info chain-genius-portal --timestamp=<ISO time>` then `npx wrangler d1 time-travel restore chain-genius-portal --timestamp=<unix time>`. The restore prints a bookmark to undo it |
| Database, kept copy | `npx wrangler d1 export chain-genius-portal --remote --output backup.sql` (monthly, stored encrypted, deleted after 3 months) | `wrangler d1 execute ... --file backup.sql` into a new database |
| Customer files (R2) | Not backed up, by design: they are deleted 30 days after the report. A lost file can be uploaded again by the customer | Ask the customer to upload again |
| Reports (R2) | Released PDFs are re-buildable from the same files while they exist; their SHA-256 is in the database | Rebuild, or restore from the consultant's copy |
| Code | GitHub, tagged releases | `npx wrangler rollback` to the previous deployment |

Restore drill (staging, before production): delete a test case's notes, restore the database to five minutes earlier, check
they are back, then undo with the bookmark.

## Operating checks

- `npx wrangler tail --env staging` shows live errors (no customer data is logged).
- The hourly report build and the daily retention sweep appear in the audit log (`report.built`, `retention`).
- Security: two-step for the consultant; customer sessions 7 days, consultant 12 hours; 5 failed sign-ins lock an account.
- Rollback: `npx wrangler deployments list` then `npx wrangler rollback <id>`.
