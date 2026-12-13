# Deploying the customer portal: runbook

> **13 Dec 2026: for deploying, follow GO-LIVE.md.** One site (website and platform) on Workers Free, deployed by the
> "Deploy Chain Genius" workflow; the separate staging environment and its workflows were retired. Older sections below
> are kept for reference where they differ.

**For the staging trial, follow `STAGING-GUIDE.md` instead: the same steps by clicking, deployed from GitHub.** **Nothing here has been done.** Every step that deploys, publishes, changes DNS, spends money or accepts real data is the
owner's decision. This runbook makes those steps short and checkable. Order: staging first (test accounts and fictional data
only), then production once staging has passed.

## 0. Decisions before starting

| Decision | Options | Recommendation |
| --- | --- | --- |
| Cloudflare plan | Workers Free; Workers Paid (about US$5 a month) | **Free** (owner decision 13 Dec 2026: no platform spending until at least two paying customers). Made to fit: password rounds 20,000 plus a secret pepper, uploads capped at 3 MB, files in D1 instead of R2, one report build per scheduled run; every request measured within 10 ms locally. Report-build processing on Cloudflare is measured at the first staging build; fallback is a manual PDF upload. Previous recommendation, kept for reference: **Paid, for staging too.** Free allows 10 ms of processing per request; signing in (password hashing at 100,000 rounds) takes several times that, so sign-ins would fail at random on Free. Paid also gives 30 days of database recovery instead of 7 and 10 browser-hours a month for reports |
| Portal address | `*.workers.dev` (free, no DNS) or a subdomain of the company domain (DNS change) | workers.dev for staging; a company subdomain for customers |
| Email | Send by hand from the outbox; or an email provider (Resend: a further processor) | By hand for the first customers; decide after |
| Real data | Only after the privacy pack's checklist is complete (legal review, Cloudflare DPA, ICO fee question) | Staging never holds real data |

## 1. Check the configuration (no network, nothing deployed)

```
cd platform && npm install && node build.mjs && node scripts/preflight.mjs --env staging
```

It lists what is ready and what still needs the owner (database ID, ADMIN_EMAIL; APP_URL for production). `npx wrangler deploy --dry-run
--env staging` bundles the Worker without uploading anything (checked 13 Dec 2026: 978 KiB, 202 KiB compressed).

## 2. Create the staging resources (owner)

```
npx wrangler login
npx wrangler d1 create chain-genius-portal-staging --location weur
npx wrangler r2 bucket create chain-genius-portal-staging-files --jurisdiction eu
```

Paste the database ID into `[env.staging]` in `wrangler.toml`. Browser Rendering needs no set-up beyond the `[browser]`
binding, which is already there.

## 3. Secrets

```
npx wrangler secret put SETUP_TOKEN --env staging          # a long random value, used once
```

Set `ADMIN_EMAIL` under `[env.staging.vars]` (where you are told about new data, held reports and failures).

## 4. Deploy staging (owner, after approving it)

```
node scripts/deploy.mjs --env staging --dry-run   # optional: every check and a full bundle, nothing leaves your computer
node scripts/deploy.mjs --env staging
```

It runs the configuration check, builds, applies the database changes, deploys, and prints the next steps. It stops before
changing anything if the configuration is not ready. Staging does not need `APP_URL`: it records its own address the first
time you open it (shown on the admin System page). Production must have `APP_URL` set; the script refuses otherwise.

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

Also by hand, on an Android phone in Chrome: register, confirm the email from the outbox, start the garden centre example
(GREEN), match it and see its report built by Cloudflare; then, as a test business, upload the pet shop example's files,
match, send, receive the draft in the admin area, add commentary, rebuild, approve, release, download as the customer.

## 6b. Payments, email and automatic release (owner)

**Payments (Stripe).** Test keys first; live keys only after a test purchase works end to end.

1. Create a Stripe account (business details, bank account). Turn on Stripe Tax if you are registered for VAT and add
   `STRIPE_TAX = "on"` under the environment's vars.
2. Copy `scripts/prices.example.json` to `scripts/prices.json` and fill in your approved prices in pence. Leave a product at
   `null` to keep it "Ask us". This file is never committed (the repository is public).
3. Run, with the **test** secret key from the Stripe Dashboard (Developers › API keys):
   ```
   STRIPE_SECRET_KEY=sk_test_... node scripts/stripe-setup.mjs --prices scripts/prices.json --url https://<staging address> --env staging --write
   ```
   It creates the products and prices (quarterly subscriptions charge every 3 months), the webhook and the customer
   self-service settings (cards, invoices, receipts, cancelling at the end of the paid period), and writes the price IDs into
   `wrangler.toml`. Running it again changes nothing; a changed price replaces the old one.
4. Store the two secrets it prints: `npx wrangler secret put STRIPE_SECRET_KEY --env staging` and
   `npx wrangler secret put STRIPE_WEBHOOK_SECRET --env staging`. Deploy again (`node scripts/deploy.mjs --env staging`).
5. Admin › System › **Check connections now**: every price is checked with Stripe. Then buy a Diagnostic as a test customer
   with Stripe's test card 4242 4242 4242 4242: the order must show as Paid, with a receipt and invoice under Billing, and
   System must show a "last payment notification". Refund it in part and in full from the Stripe Dashboard and check the
   portal shows both. Only then repeat steps 3 and 4 with **live** keys for production.

**Email (Resend).** Until this is done, every email waits in Admin › Outbox and you send it by hand.

1. Create a Resend account; add your sending domain (for example `mail.yourcompany.co.uk`) and add the DNS records it shows
   (SPF and DKIM) at your domain registrar. Wait until Resend shows the domain as verified.
2. Create an API key with "sending access" only. `npx wrangler secret put RESEND_API_KEY --env staging`.
3. Under the environment's vars: `MAIL_FROM = "Chain Genius <reports@mail.yourcompany.co.uk>"` and, if replies should go
   elsewhere, `MAIL_REPLY_TO = "you@yourcompany.co.uk"`. Deploy again.
4. Admin › System › **Check connections now** sends you a test email. Check it arrives, not in spam. A send that fails is
   retried automatically for about five hours; System shows any email that could not be delivered.

**Automatic release.** `AUTO_RELEASE = "green"` releases GREEN reports of automated packages without you. It is on for
staging (fictional data only) and must stay off in production until the validation table (Admin › Business) shows the rules
agree with your decisions; `REVIEW_FIRST_REPORTS = "on"` holds every customer's first report for you.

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
- Admin › System: when each scheduled task last ran (report builds every 5 minutes, retention daily), builds waiting or
  failed (with Retry), emails not delivered, unexpected server errors, the deployed version and the connection checks.
- Security: two-step for the consultant; customer sessions 7 days, consultant 12 hours; 5 failed sign-ins lock an account.
- Rollback: `npx wrangler deployments list` then `npx wrangler rollback <id>`.
