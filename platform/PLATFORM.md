# Chain Genius customer platform

The customer portal and the consultant's admin area: registration and secure sign-in, a dashboard per customer, secure
upload of Excel and CSV files (several per assessment), files shared from OneDrive, SharePoint or Google Drive, automatic
checking, profiling and column matching, separate assessments with their own files, history and reports, follow-up
requests, retention and deletion, and an admin area to run every customer and assessment.

**Status (12 Dec 2026):** built and tested on the real Cloudflare runtime locally. **Not deployed.** Deployment needs the
owner's decisions listed at the end. Pushing this folder to GitHub deploys nothing.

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
| Database | Cloudflare D1 (SQLite), schema in `schema/` | Relational, simple, point-in-time recovery for 30 days, room to grow |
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
  database's 30-day point-in-time recovery. No other copies are held: there is no separate file backup.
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

Tests (12 Dec 2026): static 9, links 18, API 102, browser 30: **159 passed, 0 failed**. The browser test runs the whole
journey in headless Chrome on a phone-sized screen and a desktop one, including the consultant opening a Northstar case in
SCIE straight from the portal.

## Costs (Cloudflare list prices, checked 12 Dec 2026)

- Workers Paid plan: **US$5 a month** minimum per account. Needed: password hashing uses more processing per request than
  the free plan allows.
- D1: first 5 GB included. R2: 10 GB a month free, then about US$0.015 per GB-month; no download charges.
- At 1-2 customers a month the expected total is **US$5 a month**. Optional email provider (for example Resend): a free tier
  exists; it would be a new data processor for customer email addresses.

## Owner decisions before going live

1. **Spend:** the Cloudflare Workers Paid plan (US$5 a month).
2. **Privacy:** customer data stored by Cloudflare (EU) instead of only on the laptop. Update the data-handling statement and
   engagement terms (the portal's `terms.html` is a draft marked as awaiting approval); record Cloudflare as a processor.
3. **Address:** the portal's web address (for example `portal.` on the company domain).
4. **Email:** send from the outbox by hand, or add an email provider.
5. **Deploy:** create the database and EU bucket, set `APP_URL`, `ADMIN_EMAIL` and the one-time `SETUP_TOKEN`, run
   `wrangler d1 migrations apply --remote` and `wrangler deploy`, create the consultant account, then remove the token.

## Not yet built

- Customer self-service OneDrive/Google Drive *pickers* (needs registered Microsoft and Google apps, an owner decision);
  sharing links work now.
- Stage 3 matching improvements (real export layouts, made-or-bought-in column) land in SCIE's matching code and reach
  the portal automatically through the build.
