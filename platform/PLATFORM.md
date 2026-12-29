# Chain Genius customer platform

> **13 Dec 2026:** deployment, costs and limits: GO-LIVE.md (Workers Free, one site). Owner control centre: Payments, Prices,
> Showcase and People pages in the admin area. Email: the owner's Gmail through SMTP (lib/smtp.js) or Resend.

The customer portal and the consultant's admin area: registration and secure sign-in, a dashboard per customer, secure
upload of Excel and CSV files (several per assessment), files shared from OneDrive, SharePoint or Google Drive, automatic
checking, profiling and column matching, separate assessments with their own files, history and reports, follow-up
requests, retention and deletion, and an admin area to run every customer and assessment.

**Status (12 Dec 2026)**

| Stage | State |
| --- | --- |
| Built | Yes: everything in this document |
| Tested locally | Yes, on Cloudflare's own runtime (workerd, through `wrangler dev`) with local D1 and R2, and Browser Rendering in local mode: see the test counts below |
| Tested against the hosted runtime | **No**: needs deployment (an owner decision) |
| Ready for launch | **No**: the decisions at the end, then one hosted test run |
| Live | **No** |

Pushing this folder to GitHub deploys nothing.

## Architecture

```
Customer's browser ──HTTPS──► Cloudflare Worker (portal + API) ──► D1 (accounts, cases, records; EU)
  checks, profiles and matches                │                  └► R2 (customer files and reports; EU jurisdiction)
  files locally before upload                 └── daily schedule: retention sweep
Consultant's browser ──► admin area ──► "Analyse in SCIE": files read into browser memory, SCIE opens with them
```

| Part | Choice | Why |
| --- | --- | --- |
| Hosting | One Cloudflare Worker (`src/worker.js`) serving the static portal (`public/`) and a JSON API | Already the company's host; no servers to patch; scales far beyond 1-2 customers a month |
| Database | Cloudflare D1 (SQLite), schema in `schema/` | Relational, simple, point-in-time recovery (30 days on Workers Paid, 7 on Free), room to grow |
| File storage | Cloudflare R2, EU jurisdiction, keys `org/<org>/case/<case>/<kind>/<file>` | Encrypted at rest, no egress fees, data kept in the EU |
| Checking and matching | In the browser, with SCIE's own matching code (`vendor/customer-matching.js`, copied at build) | Instant feedback for the customer; one source of truth with SCIE; no server CPU |
| Analysis | SCIE, unchanged, served to the consultant at `/scie/` and fed the case files in memory | Protected calculations untouched; no copies on disk |
| Email | Every email goes to an outbox; sent by a provider only if one is configured | Works with no provider today (consultant sends by hand); one setting to automate |

Growth path, without redesign: more customers need nothing; more consultants need a `role` per admin user (the model
already separates admin and customer); larger files can move to direct-to-storage uploads; new file sources plug into
`src/lib/links.js` (one function per provider); heavier automatic analysis can move to a queue and worker later.

## Security and customer separation

- **Accounts.** Passwords hashed with PBKDF2-SHA-256 (100,000 iterations, the runtime's maximum), at least 12 characters;
  5 failed attempts lock the account for 15 minutes; rate limits on sign-in, registration, reset, uploads and messages;
  registration and password reset never reveal whether an email has an account.
- **Two-step sign-in.** Authenticator-app codes (TOTP), optional for customers, **compulsory for the consultant**; a used
  code cannot be reused.
- **Sessions.** Random token in an HttpOnly, Secure, SameSite=Strict cookie; only its hash is stored; 7 days for customers,
  12 hours for the consultant; all other sessions end on password change or reset.
- **Request protection.** Every state-changing call needs a custom header and a same-origin Origin; strict Content Security
  Policy (no inline or outside scripts), no framing, HSTS, no-referrer, nosniff.
- **Separation.** Every customer request reaches data only through `src/lib/access.js`: an assessment or file outside the
  user's businesses is answered "not found". Consultant notes never reach customer routes. Unreleased reports are invisible.
- **Files.** Accepted by content, not name: Excel (.xlsx, .xls) and CSV only, up to 50 MB; password-protected Excel refused
  with instructions; names cleaned; downloads always as attachments. Shared links are fetched only from Google, Microsoft
  OneDrive and SharePoint hosts, over HTTPS, following redirects only within those hosts, with a size limit.
- **Audit.** Sign-ins (including failures), uploads, downloads, status changes, releases, deletions and requests are logged
  with time, user and address.
- **No AI services.** Customer data is never sent to AI services.

## Retention and deletion (the approved Stage 2 rules, now automatic)

- Data files: deleted automatically **30 days** after a report is released or the customer does not proceed (daily at
  03:17 UTC), or at once by the consultant on request. A hold needs a written reason and is logged.
- A deletion is recorded only after storage confirms every object has gone. The record lists the files, any downloads
  (so copies on a computer can be deleted), and what may remain: file *records* (names and sizes, not contents) in the
  database's point-in-time recovery (30 days on Workers Paid, 7 days on the free plan). No other copies are held: there is no separate file backup.
- Reports and records: listed for the consultant 12 months after a customer's last service; "Delete all records" removes
  every file and report and closes the account.
- The laptop case store (Stage 2) stays available for offline work; the platform is now the main system.

## Running and testing locally

```
cd platform
npm install                  # wrangler, pinned
npm run dev                  # http://localhost:8787 with a local database and storage
node tests/run.mjs           # static, links, API and browser tests, each on a fresh local portal
```

Create the first consultant locally by posting to `/api/setup` with the `SETUP_TOKEN` (see `tests/api.test.mjs`).

Also in the default run: `integrations.test.mjs` (email retries, connection checks, receipts, refunds and renewals against
local stand-ins for Resend and Stripe) and `stripe-setup.test.mjs` (the Stripe set-up script, no portal). On demand, about
10 minutes: `node tests/run.mjs tests/qc-evidence.test.mjs` (planted-problem scenarios through the real pipeline; writes the
evidence in `applications/inventory-intelligence-engine/tests/QC-EVIDENCE.md` when `QC_EVIDENCE_OUT` is set).

Tests (13 Dec 2026): see the latest counts in `CHANGELOG.md` and `tests/V07-TEST-RECORD.md`; report.test.mjs (automatic PDF, automation, reminders) runs Browser Rendering in local mode. Each file runs on a fresh local portal. The
browser test runs the whole journey in headless Chrome on a phone-sized screen and a desktop one: registration, email
confirmation, terms, multi-file upload with profiling, matching with Certain/Likely/Unsure, accepting, "not sent" sheets,
readiness, sending, a damaged file and Replace, the remembered matching on the next assessment, an example business's report
prepared by the automated pipeline, the consultant's two-step set-up, opening Northstar in SCIE, report draft, commentary, approval and
release, and the customer reading the report and the commentary.

## Customer data: from upload to analysis

1. **Upload**: several Excel and CSV files per assessment (50 MB each), or a OneDrive / SharePoint / Google Drive link. Each file
   is profiled in the browser (sheets, rows, columns, kinds, blanks, repeats, odd values, date formats, what each sheet probably
   is) and its status shown: checked, worth a look, or could not be read (with what to do). Replace swaps a file and deletes the
   old one at once. Password-protected Excel is refused with instructions. CSV dates are kept as written (no US-order guess).
2. **Matching**: SCIE proposes which sheet holds each kind of information and which column holds each field, with Certain /
   Likely / Unsure, the reason and a preview. Certain is accepted; everything else waits for the customer or the consultant.
   Shopify's one-column-per-location export can be converted, on request, to one row per location.
3. **Checks**: SCIE's own matching checks, relationships between files, validation, and readiness by analysis (Ready / Ready with
   limitations / More information required / Not supported), in plain language. A complete matching is remembered for the
   customer's next assessment; changed headings must be confirmed again. Examples never mix with real matchings.
4. **Analysis**: the consultant (or a customer exploring an example) opens SCIE with the files read into browser memory and
   matched. Unconfirmed matches are never analysed.
5. **Report**: built automatically (`src/lib/render-jobs.js`, `src/lib/report-render.js`): a headless browser (Cloudflare
   Browser Rendering) opens SCIE with the matched files, SCIE's engine analyses them, and SCIE's own Diagnostic report is printed
   to PDF with the consultant's commentary on its own page and, for resellers, the reseller section. The renderer reads the case
   only through a 15-minute token stored as a hash. The draft is reviewed (findings summary in the admin area), rebuilt after any
   commentary change, approved (frozen by SHA-256) and released, which re-checks the fingerprint, emails the customer and starts
   the 30-day deletion clock. A PDF can still be uploaded by hand.

## Automation and the consultant's queue (13 Dec 2026)

| Step | Who | Automatic? |
| --- | --- | --- |
| File checks, profiling, what each sheet holds | Customer's browser | Yes |
| Matching suggestions; Certain accepted | Customer's browser | Yes; Likely and Unsure wait for a person |
| Checks, relationships, readiness | Customer's browser | Yes |
| Sending with a complete matching | Platform | Goes straight to analysis; the draft is built within the hour |
| Matching to confirm; "more information required" | Consultant | No: listed under "Needs you" |
| Draft PDF and findings summary | Platform | Yes; the consultant is emailed |
| Review findings, commentary, approval | Consultant | No: human approval |
| Release and customer email | Consultant presses Release; email automatic (or by hand from the outbox until a provider is chosen) | Partly |
| Reminders for unfinished steps | Platform, daily | Yes, one per step |
| Data deletion 30 days after release | Platform, daily | Yes |

## Example businesses

Four fictional businesses, generated at build time from `applications/inventory-intelligence-engine/examples/generate.js`
(fixed seeds): Paws & Claws Pet Supplies (25 products), Ridgeway Building Supplies (250 products, two branches), Calder
Precision Engineering (2,500 items with bills of materials and works orders), Whiskers Corner (25 products, deliberately untidy).
Customers choose one in the dashboard; its files go through the real upload, matching, checks and SCIE. Every "SCIE should
find" statement is checked against the real engine by `tests/test-examples.js` (39 checks).

## Costs (Cloudflare list prices, checked 12 Dec 2026)

- **Now: nothing.** Workers Free (owner decision 13 Dec 2026: no platform spending until at least two paying customers). The
  platform was adjusted to fit: 20,000 password rounds plus a secret pepper, 3 MB uploads, files in D1 (no R2), one report
  build per scheduled run. See STAGING-GUIDE.md, "What Free cannot prove in advance".
- Later, if needed: Workers Paid plan, **US$5 a month** minimum per account (longer processing, 30 days of database history).
- D1: first 5 GB included. R2: 10 GB a month free, then about US$0.015 per GB-month; no download charges.
- At 1-2 customers a month the expected total is **US$5 a month**. Optional email provider (for example Resend): a free tier
  exists; it would be a new data processor for customer email addresses.

## Owner decisions before going live

1. **Spend:** none until at least two paying customers (owner decision 13 Dec 2026); Workers Free meanwhile.
2. **Privacy:** customer data stored by Cloudflare (EU) instead of only on the laptop. Update the data-handling statement and
   engagement terms (the portal's `terms.html` is a draft marked as awaiting approval); record Cloudflare as a processor.
3. **Address:** the portal needs a web address. Options: a free `*.workers.dev` address (set `workers_dev = true`), or a
   subdomain of a company domain (needs a domain and DNS change, which are owner decisions). The website's "Customer login"
   page (`portal.html`) then links to it.
4. **Email:** send from the outbox by hand, or add an email provider.
5. **Deploy:** create the database and EU bucket, set `ADMIN_EMAIL` (and `APP_URL` for production) and the one-time
   `SETUP_TOKEN`, then `node scripts/deploy.mjs --env staging` (DEPLOY-RUNBOOK.md); create the consultant account, then remove
   the token. Staging records its own address on first visit.

## Self-service, automatic release and payments (13 Dec 2026)

**Two offerings** (`src/lib/catalog.js`): the **standard** automated SCIE service (Free Health Check, Diagnostics, Quarterly
Stock Reviews) and **premium** consultant services (consultant review and commentary added to an assessment, Findings Review,
Problem Investigation, Bespoke Analysis, Improvement Support). Prices are never in the code: each product bought online has a
price created in Stripe and named in the environment (`STRIPE_PRICE_<KEY>`); without one it is "ask us".

**Green, Amber and Red release rules** (`src/lib/qc.js`). Every automatically built report is checked against rules about the
data behind it, not just whether the software ran:

| Level | Meaning | What happens |
| --- | --- | --- |
| RED | It did not build cleanly, the matching is incomplete, fewer than 6 months of sales, nothing analysed, or the data cannot support the main analyses | Never released. If the customer can fix it, they are told exactly what to add; otherwise the consultant |
| AMBER | Analyses limited by the data; an "Act now" finding on low-confidence data; records that disagree ("Verify first"); high-severity data issues; over 20% of stock with no cost; over half the ordering advice on assumed lead times; safeguards withholding figures; over 20% of bought-in products not assessed; consultant review bought; (optionally) a customer's first report | Held for the consultant with the rules that held it; the customer is told it is being checked |
| GREEN | Every rule passed | Released automatically when `AUTO_RELEASE = "green"` and the package is automated; otherwise it waits for approval |

Results on the six example businesses (13 Dec 2026): the garden centre (clean, complete data) is GREEN; the pet shop, builders
merchant, manufacturer and messy pet shop are AMBER, each for a reason planted in its data; the new gift shop (3 months of
sales) is RED and the business is told what to add. Customers trying an example see the same report and decision
(tests/automation.test.mjs E1-E3). Automatic release stays OFF until the consultant's decisions (admin › Business,
"Validating the release rules") show the rules agree with a person.

**Processing** (`src/lib/render-jobs.js`): builds are jobs in D1, claimed atomically, so scheduled runs and the immediate run
after sending never build one case twice; at most `BROWSER_CONCURRENCY` (default 2) at once; transient failures retried after
5, 20 and 60 minutes, permanent ones recorded with the reason; every 5 minutes on a schedule. The consultant's "Needs you"
list holds only exceptions.

**Payments** (`src/lib/stripe.js`, `src/routes/billing.js`): Stripe Checkout (one-off and subscriptions), the Stripe customer
portal (cards, invoices, receipts, cancellation) and signed webhooks, each event handled once. Card details never reach the
platform; invoices and receipts come from Stripe. A paid package is used when the assessment is sent (one use, taken
atomically); each paid quarter of a subscription adds one; refunds cancel unused purchases; the consultant can record a
purchase paid by invoice. Without Stripe keys, everything works as before (prices agreed in writing).

**Operations** (admin › System): when each scheduled task last ran and what it did, builds waiting or failed (with Retry),
and recent unexpected server errors (route and message only). Customers: a Reports page listing every report, their own team
(invite and remove colleagues), a confirmation email when data is received. Payments: a second click within 30 minutes returns
the same payment page; an add-on cannot be bought twice for one assessment. SCIE's own screens are for the consultant only;
customers receive reports.

**Customer results pages** (29 Dec 2026, `#/results/<case>/<file>`, `public/js/results.js`): alongside each released PDF,
five pages that explain it in the portal: Overview, Stock & risk, Forecasts (history, forecast and 80% range per product),
What to buy, and Suppliers (Materials & suppliers for a manufacturer). They are SCIE's own figures, collected from the same
build as the PDF (`src/lib/results.js`) and stored beside it as `<report key>.results.json`, so they are released, kept and
deleted with the report and no database change is needed. `GET /api/cases/:id/files/:fid/results` uses the same access rules
as the download (nothing before release, the customer's own business only). A free Health Check is sent the Overview only;
the other four pages are shown locked with a picture from the fictional demonstration business and an upgrade link.
Reports built before this change have no results pages; the button is shown only when the results exist.

**Report-building capacity (Workers Free, checked 30 Dec 2026).** Cloudflare Browser Rendering on Workers Free allows 10
browser-minutes a day per Cloudflare account, back at 00:00 UTC; past that, new browsers are refused with a 429. Staging and
production are separate accounts, so testing never uses production's allowance. Staging's 55 recorded builds took 9–23
seconds each (average 15, start to finish, so browser time is at most that): about 40 reports a day, comfortably above
first-customer volumes. A build refused for the daily limit waits for 00:05 UTC without using one of its three attempts
(`src/lib/build-limits.js`). Submitting a case writes its "analysing" status and its build together (one D1 transaction), and
the five-minute scheduled run gives a build to any case left "analysing" without one (`healStuck`), so a customer closing the
tab straight after Send cannot leave a paid case waiting unseen.

**Business reporting** (admin › Business): customers, assessments, automatic and consultant releases, Green/Amber/Red counts,
reports held by rule, turnaround, failed builds, revenue by month, subscriptions and unused purchases.

**Scale: designed, not demonstrated.** Customer separation is enforced in every query (`lib/access.js`), processing is in
background jobs with a concurrency limit, files are deleted 30 days after release, and nothing depends on one browser session or
one person. Capacity has not been measured on Cloudflare: only single-customer runs have been tested (local runtime). Limits to
know: Browser Rendering (free plan 10 browser-minutes a day, reports per day measured at the first staging builds; Workers Paid 10 hours a month included), D1 10 GB
per database on Workers Paid, uploads 50 MB per file, a report build reads all of a case's files into one browser page.

## Integrations ready for live accounts (13 Dec 2026)

- **Connections, verified not assumed.** Admin › System shows the portal address, the deployed version, email and payments.
  A service with keys set shows "Keys set, not verified" until **Check connections now** succeeds: a real test email accepted
  by the provider, and every online price found at Stripe, active, in pounds and matching its product (one-off or every 3
  months). The last check and its result are kept. A test purchase is still needed to prove the webhook reaches the portal.
- **Email.** Every email goes to the outbox first. With Resend connected it is sent at once with the outbox id as the
  idempotency key; a failure is retried by the 5-minute task after 5 min, 20 min, 1 h and 4 h (never twice delivered); an
  address the provider calls invalid is not retried. Customers are emailed on: account verification, password reset, data
  received, more information needed, report being checked, report delayed, report ready, payment received, refunds,
  subscription renewal and end, replies to messages, and an acknowledgement (with a reference) of each message they send.
- **Stripe.** `scripts/stripe-setup.mjs` creates the products, prices (quarterly = every 3 months), webhook and customer
  self-service settings from the owner's prices file (`scripts/prices.json`, never committed); running it again changes
  nothing. The portal records the invoice and receipt for every payment (fetched from Stripe when first asked for), refunds
  in part or in full, each subscription renewal as its own payment record, and cancellations.
- **The portal's address.** `APP_URL` when set; otherwise the address of the first request, recorded once (staging only:
  production must set `APP_URL`, and the deploy script refuses otherwise).

## Not yet built

- Customer self-service OneDrive/Google Drive *pickers* (needs registered Microsoft and Google apps, an owner decision);
  sharing links work now.
- Stage 3 matching improvements (real export layouts, made-or-bought-in column) land in SCIE's matching code and reach
  the portal automatically through the build.
