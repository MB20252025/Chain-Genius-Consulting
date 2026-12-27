# Go-live runbook (23 December 2026)

This is everything left before the first paying customer, in dependency order. **(You)** marks steps only the owner can do, usually because they need your sign-in to GitHub, Cloudflare or Stripe. Everything else is done by Claude once the step before it is complete. All steps work from Android Chrome.

Nothing here charges a customer, publishes terms or deploys to production without your explicit approval at that step.

## 1. Tags

Done 23 Dec 2026: `platform-tests-approved-4` (155e741) and `v0.7-tests-approved-15` (46d7a74), both verified in CI. One more SCIE tag is needed: **`v0.7-tests-approved-16` on `4e572ed…`**. It records main's new commit after the approved backup work: https://github.com/MB20252025/Chain-Genius-Consulting/releases/new?tag=v0.7-tests-approved-16&target=4e572ed51c76a9ed148bd5cd362f5b46094a3735&title=v0.7-tests-approved-16&prerelease=1

### Original instructions (kept for the record)

Open each link, check the target commit, tick "Set as a pre-release" and publish:

- SCIE `v0.7-tests-approved-15` on `46d7a74…`: https://github.com/MB20252025/Chain-Genius-Consulting/releases/new?tag=v0.7-tests-approved-15&target=46d7a7439443bf49f5be4ba2a159f4c03a18f736&title=v0.7-tests-approved-15&prerelease=1
- Platform `platform-tests-approved-4` on `155e741…`: https://github.com/MB20252025/Chain-Genius-Consulting/releases/new?tag=platform-tests-approved-4&target=155e741849407ad2376f1e3656a1993839618d03&title=platform-tests-approved-4&prerelease=1

Then Claude runs the SCIE full tier in CI, which is the Playwright evidence, and confirms both baselines.

## Launch-readiness record (single source; updated 27 Dec 2026, 04:30)

### Completed and evidenced
- **Deploy #36 (52044187659, owner-approved 27 Dec 02:39):** commit c3a9a3f, version 5421849a, migration 0015 applied (15 in sequence). Public read-only check (check-site run on SITE-CHECK.txt): 27/27, including Test Centre owner-only, approved prices only, robots/sitemap/sharing tags, online payments "not open". Database-side read-only check (verify run 52046395945) waits for owner approval.
- **Overnight 27 Dec (development, not deployed):** Monitor test can never renew (resume/switch refused, Stripe manage pages hidden, webhook re-stops); renewal records of the test business marked test; owner emails for each real sale and first failed renewal; home page contrast fix, products-and-prices section, concrete next steps, Health Check closing CTA; SCIE hides material tiles when no materials supplied. Local: test-centre 42/42 and all affected suites; CI green; staging Stripe run 52049720503 28/29 (one checkout-page automation timeout on Monitor annual, which passed in 52043324812). Uptime check prepared as PR #3 to main.
- **Deploy run #35 (52017898960, owner-approved 26 Dec):** commit **af70c02**, uploaded as version f5f61ea8. Log: "Live payments requested: the live Stripe key will be set." and "STRIPE_SECRET_KEY set." No migrations.
- **Live check run #51 (52028260640, read-only):**
  - live version **80d053ad** (af70c02 plus the live key: setting a secret creates a new version); commit af70c02; health HTTP 200 (db true, production); all 14 migrations; 7 public pages 200;
  - catalogue: Stock £39.99 and Manufacturing £59.99 shown with "ask"; **no Stripe settings stored**, so checkout stays **closed** (it needs the webhook secret from Payments → Connect, plus linked prices).
- **Webhook handling (reviewed 27 Dec, already proven in test mode 26/26):** HMAC-SHA256 with constant-time comparison; 5-minute replay window; each Stripe event ID recorded once (duplicates acknowledged, not reprocessed).
- **Product Test Centre (27 Dec, owner-approved design; built, not deployed):** owner-only £1 live tests of Stock, Manufacturing, Monitor monthly and Monitor annual, plus the Free Health Check, through the real customer journey; refund from the owner area; Monitor tests set not to renew at once; test payments marked and left out of statistics; migration 0015 (additive). Local evidence: new suite `test-centre` 35/35; api 163, monitor-billing 33, monitor-refunds 10, showcase 26, automation 56, browser 53, journey 33 and the other affected suites all passing. Staging evidence (Stripe test mode, real Checkout pages paid with the test card, real signed webhooks, real refunds): run **52043324812** (30/31): Stock, Monitor monthly and Monitor annual each passed checkout at £1.00 GBP under "Chain Genius internal test: …", payment and entitlement or first refresh via webhook, one-test-at-a-time block, refund confirmed by Stripe; both Monitor subscriptions confirmed in Stripe as cancel_at_period_end, then cancelled after "refund and end"; Free Health Check sent; test payments marked and excluded from totals; audit test.*. The one failure was the browser automation timing out on the Manufacturing page; Manufacturing passed the same full chain in run **52041709927**. Customers still saw the real prices throughout. Platform CI on b3983f7: all suites passed (test-centre 35, PENDING approval, as designed).
- **SEO bundled (owner decision 27 Dec):** the search and sharing changes ship in the same deploy as the Test Centre.
- **Search and sharing (27 Dec, development, ships with the next deploy):**
  - robots.txt (portal and owner pages excluded) and sitemap.xml (18 public pages);
  - canonical and social-preview tags on every public page; clearer home and pricing titles;
  - the Insights title no longer promises case studies. Tests: static 11/11, browser 53/53.
- **Rollback usable from a phone (27 Dec):** the rollback can now be started by `Request: roll back chain genius` in `platform/ROLLBACK-REQUEST.txt`, still behind the production approval. Before this it needed "Run workflow", which GitHub only shows for files on main. Checked on five cases; the run created by adding the file was cancelled unused.
- **Owner operations guide:** `platform/docs/OPERATIONS.md` covers the daily routine, submissions and report release, payments, refunds, subscriptions, quotes, complaints, UK GDPR data requests, incidents (including the ICO 72-hour rule) and recovery.
- **Token rotation, part 1 (26 Dec):**
  - Every job that uses Cloudflare declares its environment at job level: deploy, rollback, the live check (`live`) and the account check use `production`; `backup` uses `backup`.
  - **Backup with restore test, PASS:** run 51991566243, started by Claude from main. 29 tables, 365 rows, 13.56 MB encrypted; decrypted, the SHA-256 matches the manifest; restore test: every table count and total matches.
  - **Production on the new token, PASS:** token check 51991628432. Repository-level (old) token ID `2b057629…fa96`; production-environment token ID **`5568ab082872f3eb855fef2df8c0b309`**, active; Workers read success (chain-genius, chain-genius-staging); D1 read success (chain-genius, chain-genius-staging); live health HTTP 200.
  - **Old repository-level `CLOUDFLARE_API_TOKEN` deleted by the owner (26 Dec ~18:59).** Confirmed by re-running only the `repo-level` job: "none (the repository-level secret does not exist)".
  - **Backup environment independently, PASS:** run 51993618312 (main, workflow_dispatch), with no repository-level token available. 29 tables, 365 rows; SHA-256 matches; record fingerprints compared; restore test: every table count and total matches (file bytes 6,623,482). Kept 90 days.
  - **Old token "Chain Genius deploy" revoked by the owner in Cloudflare (26 Dec ~19:10).** "Chain Genius deploy replacement" stays active. **Token rotation: COMPLETE.**
  - **Old staging clean-up, account check 51995177625 (26 Dec), success, new token `5568ab…b309`:**
    - **Database `chain-genius-staging` (66173cf4…) REMOVED.** It was refused unless its ID differed from the live binding (98b4415e…), which it did.
    - **Worker `chain-genius-staging` NOT removed.** The existence check used a text search that missed it ("No old staging Worker"), while the final listing still shows it. Fixed in d5ad1d0 (exact-name check on the parsed list). Removing it needs one more account-check run, with the owner's approval.
    - After the run: Workers chain-genius and chain-genius-staging; D1 chain-genius only; live health HTTP 200.
    - The leftover Worker holds no data. With its database gone, its scheduled jobs fail harmlessly; it does not affect the live service.
  - **Worker-only removal, account check 52004278682 (26 Dec), reported "failure", but the delete was accepted.** Cloudflare's reply to the DELETE was `"success": true` with the script ID `dd1be923…`, formatted with a space after the colon. The step's text match expected `"success":true` without one, so it exited before listing what remains. The live binding `98b4415e…` was read first; the database step was not requested.
  - **Root cause fixed in all three workflows (account check, staging deploy, token check):** every Cloudflare reply is now parsed as JSON and requires `success === true`. Checked against compact, spaced, failure, garbage and empty replies.
  - **Verified, account check 52008910062 (26 Dec, success, token `5568ab…b309`):** "No old staging Worker on the live account"; Workers now: **chain-genius** only; D1 databases now: **chain-genius** only (the live binding, 98b4415e…); live health HTTP 200. Nothing was deleted in this run.
  - **TOKEN ROTATION AND STAGING CLEAN-UP: COMPLETE.**
- **Live-payments deploy safeguard (7b18e7c, owner authorisation 26 Dec naming the change):**
  - `deploy.yml` accepts a live Stripe key (`sk_live_` or `rk_live_`) **only** when the last request line is exactly `Request: deploy chain genius with live payments`.
  - Every other deploy refuses a live key, and nothing is deployed. Test keys are always refused. Manual starts can never set a live key. The production approval gate is unchanged.
  - Checked by running the step's actual shell code across 20 request/key combinations; all behaved as specified.
  - **Note:** once the live key is in the production environment, every deploy must use the live-payments request line (a plain deploy then stops with "Nothing was deployed").
- **Cookies and storage (26 Dec):**
  - One strictly necessary cookie: the sign-in session `__Host-cg_s` (HttpOnly, SameSite=Strict, Secure).
  - Device-only browser storage in the analysis screens: the business name for reports; the column-mapping memory, only when the customer ticks "remember" (sheet and column names, no data); a technical reading switch.
  - No analytics, advertising or third-party scripts.
  - **No consent banner is required** under PECR's strictly-necessary exemption. The data-protection page now describes all of this (development; ships with the next deployment).
- **No outside AI services:** no AI service endpoints in the platform, the engine or the website code (searched 26 Dec).
- **Owner alerts already present:** new submissions, reports held for review, failed report builds, purchases (ADMIN_EMAIL); backup failures (GitHub issue, emailed to the owner).
- **Owner-reported, 24 Dec:** the four prices are saved on the owner Prices screen. Case **CG-20261223-ADQK** has been released to the customer; the report-ready email was received in the owner's inbox and its portal link opened.
  - **The controlled live email journey is complete:** confirmation, data received and report ready, all received.
- **Production deployment 2 (payments off), run #34, approved by the owner, 24 Dec 02:43:**
  - mode `deploy`, commit **ab9f2c6**, **Current Version ID bc5cb402-8a1e-4f5d-9211-57402f3a69dc**; no migrations needed;
  - live now: **terms Version B** (version `2026-12-24`; every account accepts again before sending data or paying), SCIE Monitor prices shown once set, and the outbox label for fictional addresses;
  - SCIE v0.7 tests pass on tag 18 (runs #318–#321).
- **Stripe products renamed by the owner (24 Dec, 10:50):** SCIE Diagnostic: Stock £39.99; SCIE Diagnostic: Manufacturing £59.99; SCIE Monitor £29.99 a month; SCIE Monitor £299.99 a year, with descriptions updated. **Not verified by Claude:** this session has no live Stripe access (no live key by design; no Stripe connector connected).
- **Production deployment, payments off (24 Dec 2026, ~01:20): run #33 (51476056799)**, approved by the owner. From the run log:
  - mode `deploy` (not a check), commit **76e27bf**;
  - migrations **0013_monitor ✅, 0014_quotes ✅** applied to the live database;
  - Worker `chain-genius` uploaded and published: **Current Version ID d7de7e79-9e44-4557-87a9-fda8b27b04af**, at https://chain-genius.mckinlay-benn.workers.dev;
  - no Stripe key set.
- **Live verification, run #50 (51483172091, read-only):**
  - `LIVE_VERSION d7de7e79-9e44-4557-87a9-fda8b27b04af`, `LIVE_COMMIT 76e27bf`.
  - All 14 migrations applied; the tables quotes, entitlements and subscriptions are present.
  - Health HTTP 200 `{"ok":true,"db":true,"environment":"production"}`; home page 200.
  - No Stripe settings stored.
- **Page routing (24 Dec):** not a defect.
  - The 307s are Cloudflare's standard static-page behaviour: `/x.html` → `/x` (200). This was reproduced locally on the same build: `/packages.html`, `/terms.html`, `/signin.html` and `/service-terms.html` → 307 → 200.
  - The portal's sign-in is `/signin.html` and its terms `/service-terms.html`. `/portal/login.html` was never a page: the check script's mistake, now corrected.
  - The built site has 0 broken internal links (absolute and relative).
- **Cloudflare error 10000:** appears only in the deploy's informational "list R2 buckets" step, which never fails the run. The live token has no R2 permission, and nothing needs it: files are kept in D1, `wrangler.toml` has no R2 binding (only a commented example), and the backup kit has no R2 references. No permission added.
- **Tags:**
  - Tag 18 → 3b81d16 (verified 23 Dec 23:15); tag 17 is on main and unused.
  - SCIE full tier on tag 16: 108 passed, 0 failed, Playwright paging 59/59. The SCIE engine is unchanged since then.
  - Platform baseline 4 (838 checks) green on the current platform code (e7fb253 onward; later commits change only scripts and documents).
- **Staging:** its own Cloudflare account; journey 22/22; Stripe test mode 23/23 (including refunds); no fallback to the live token.
- **Backups:** four live backups, each restore-tested with every count matching (ledger in BACKUPS.md). The latest, pre-deploy 51442576401 (23 Dec 21:30), has 28 tables and 349 rows; the earlier ones have 269, before the email test added its fictional data. Monthly schedule active; the 1 Jan check is scheduled.
- **Email:** the confirmation email and the data-received email arrived in the owner's inbox.
- **Terms:** final wording in the terms document, including the owner-approved quoted-work refund wording (23 Dec).

### Completed, awaiting owner action
- **Moved to Completed (below):** the deployment.
- **Stripe product names** (approved): rename in the Stripe dashboard; prices and price IDs unchanged.
- **Token rotation:** owner steps in section 2, after the deploy.

### In progress
- **Moved to Completed:** deploy run #34 (see below).
- **Version B facts, checked 24 Dec** (backups taken, tested and still to come, plus what the public repository exposes: see BACKUPS.md):
  - Point-in-time recovery is 7 days on Workers Free (Cloudflare D1 limits).
  - Backups: monthly schedule (`23 2 1 * *`) plus runs before major updates, AES-256-GCM, kept 90 days (`retention-days: 90`), stored as GitHub Actions artifacts. GitHub may store them outside the UK.
  - **Note:** the repository is public, so anyone signed in to GitHub can download the backup files in encrypted form. Their contents are protected by the encryption key, which is held only as a GitHub secret.
- **Post-deploy check (read-only), run #50 (51483172091):** waits for the owner's approval in the production environment. It records the live version, migrations, health, pages, prices and the email diagnosis.
- **Post-deploy check:** read-only, ready as `Request: post-deploy check` in VERIFY.txt. It records the deployed commit and Worker version, migrations, health, pages and catalogue, plus the email diagnosis below.

### Blocked
- **Stripe live mapping.**
  - The owner confirmed that the live monthly and annual SCIE Monitor prices are on two separate Stripe products, kept as they are. The owner approved allowing this (24 Dec).
  - The same-product link rule is removed in development (M33 updated; BASELINE-NOTE-5). Monitor plans are recognised by price ID everywhere.
  - Evidence: monitor-billing 33/33, monitor-refunds 10/10, stripe-connect 9/9, stripe-setup 13/13. Stripe test mode now matches live (annual price on its own test product), run 51570508887: **26/26 passed**. These include S1b (separate products), S12 (a monthly→annual switch taking effect at a real test-clock renewal, across products), S16 (annual: 1 refresh now, 12 periods), S16b/S16c (annual→monthly switch scheduled and withdrawn across products), S13/S14 (cancel and keep), S17/S18 (failed renewal and grace period) and S20/S21 (refunds). Platform baseline green on 5ad6aab.
  - **Not deployed to production:** it is needed only once live prices are linked, which requires the live key. It ships with the payments-activation deployment.
  - The live price IDs are not yet linked or verified: that needs the live key, which comes with payments activation.
- **Live payments path:** `deploy.yml` refuses any live Stripe key by design. Activation needs an owner-approved change to allow the live key, plus the live key as a GitHub secret.
- **Prices:** live shows none because none has been entered on the owner's Prices screen. This is by design: approved check B1 requires prices to be set by the owner, so no migration sets them. **Owner action:** enter £39.99, £59.99, £29.99 and £299.99 on the Prices screen.
  - SCIE Monitor's prices showing before online payment opens is fixed in development (20f12e0, not yet deployed). Tested: api 163/163, monitor-billing 33/33, integrations 33/33, automation 56/56, plus a one-off probe (P1–P7).
  - Until that fix is deployed, the website shows the Diagnostic prices but not Monitor.
- **Report-ready email for CG-20261223-ADQK:** resolved. The owner released the case and received the email (see Completed).
### Recorded for later
- **Website downtime is not monitored.** Free options: a scheduled GitHub Actions check (it must live on main, so it needs an approved change to main), or a free external uptime monitor (a new third-party service; owner's choice).
- **Payments-activation deploy change blocked (26 Dec).** Claude's edit to `deploy.yml`, which would accept a live Stripe key only with the explicit request "Request: deploy chain genius with live payments", was refused by an automatic safety check as weakening an oversight safeguard. Nothing was committed, and the deploy still refuses any live key. The owner can ask for it explicitly, naming that change.
- **Node.js 20 deprecation warning:** GitHub already runs `actions/checkout@v4` and `actions/setup-node@v4` on Node 24, and every run succeeds. The apps themselves use Node 22. Moving to the v5 actions is routine. It touches `backup.yml` on main, so it waits for the next approved main change. No risk now.

### Awaiting separate owner approval
- **Terms:** Version B approved by the owner on 24 Dec 2026 (settled). It goes live with deploy run #34 and corrects the inaccurate 30-day wording now live.
- Live payments activation: live key, the four price links, the live webhook.

## 2. Production and staging separation

The workflows already name three GitHub environments (`production`, `backup`, `staging`). GitHub created them when first used.

1. **(You) Protect production.** GitHub → repository Settings → Environments → **production**:
   - Required reviewers: add yourself.
   - Deployment branches: "Selected branches", `development/v0.7`.
   - Do **not** tick "Prevent self-review": deploys are started under your account, so you must be able to approve them.
   - **backup** environment: no reviewers (so the monthly schedule runs on its own); Deployment branches: "Selected branches", `main` only. Only main's reviewed backup code can then use the live credentials.

   From then on, a live deploy, rollback or live check waits until you tap **Approve** in the GitHub app.
2. **(You) Staging account.** Create a free Cloudflare account for staging, using a different email or a plus-address. In it, create an API token from the template "Edit Cloudflare Workers", and add D1 Edit. Add two repository secrets:
   - `STAGING_CLOUDFLARE_API_TOKEN`
   - `STAGING_CLOUDFLARE_ACCOUNT_ID`, the ID shown on the new account's Workers page
3. **Claude:** deploys staging into the new account, reruns the staging journey, and registers the staging Stripe test webhook at the new address. It then removes the old staging Worker and database from the live account. Only the fictional staging database is deleted.
4. **(You) Rotate the live token.** In the live Cloudflare account:
   - create a new token, from the same template plus D1 Edit;
   - add it as the environment secret `CLOUDFLARE_API_TOKEN` in **both** `production` and `backup`, and add `CLOUDFLARE_ACCOUNT_ID` there too;
   - delete the repository-level `CLOUDFLARE_API_TOKEN`;
   - revoke the old token in Cloudflare.
5. **Claude:** confirms a backup run and an account check work with the new token. The account check (`Request: remove old staging worker`) also removes the old staging Worker from the live account. Staging's separation is already shown: the staging token cannot see the live database.

After this, nothing on staging can touch live, and nothing reaches production without your tap.

## 3. Live email test (You, then Claude)

1. **(You)** Change `LIVE_TEST_EMAIL` to a separate address you control, for example `yourname+cglivetest@gmail.com`, and tell Claude.
2. **Claude:** creates the one fictional account and one fictional Free Health Check.
3. **(You)** Click the confirmation link in that inbox, then approve and release the Health Check report in the owner area.
4. **Claude:** reports all three emails and their links, then tidies up the fictional records, keeping the audit trail.

Do this before step 2.4. The test account's password is derived from the current token.

## 4. Deploy the current build to live (You approve, Claude runs)

Full plan, scope, migrations, rollback and evidence: `docs/DEPLOY-PLAN-1.md`.

Live runs commit 65325d9. These changes are waiting:
- Stripe-only payments;
- quoted work paid through Stripe;
- Quarterly Stock Review kept on offer;
- the 70% capacity warning;
- the password-changed email;
- the owner and portal fixes.

**(You)** start it: Actions, then **Deploy Chain Genius**, then **Run workflow**. Choose action `deploy`, type `deploy chain genius`, and approve the run when GitHub asks. Claude may not start a production deployment itself. Live payments stay off: there is no live key yet.

## 5. Stripe live (You, then Claude)

In the Stripe dashboard (live mode):

1. **(You) Products and prices.** Your prices; Claude does not set them.
   - SCIE Diagnostic: Stock, one-off (you set £39.99 in test mode)
   - SCIE Diagnostic: Manufacturing, one-off (£59.99)
   - SCIE Monitor: recurring monthly (£29.99) and recurring yearly (£299.99)
   - Quarterly Stock Review: no Stripe product is needed. Without a linked price it stays available by enquiry and quotation (Stripe payment of the quoted amount). Linking a price would sell it online as an existing quarterly subscription. That is a business decision, not needed for launch.
   - Optional fixed-price add-ons: Consultant review and commentary, Findings Review

   Quoted services need no product: each quote is charged at its own amount.
2. **(You) Settings → Customer emails:** turn on **Successful payments** and **Refunds**. These are the receipts the terms promise.
3. **(You) Settings → Payment methods:** cards and Link on, as in test mode. Optionally Apple Pay or Google Pay. Leave Stripe Tax off.
4. **(You) Payouts:** check that a bank account for payouts is set.
5. **(You)** Create a **restricted live key**, or a secret key, and add it as the environment secret `STRIPE_SECRET_KEY` in `production`.
6. **Approval to activate live payments.** The live deploy deliberately refuses any live Stripe key today. When you approve activation, Claude changes that one check in `deploy.yml` (an automatic safety check blocks the change until you ask for it explicitly), and you approve the deploy run in GitHub.
7. **Claude:** in the owner area, connects payments. This creates the live webhook, pinned to API version 2024-06-20, and the customer-portal settings. It then links each live price ID under Prices.
8. **(You) Verification with a real card.** One £39.99 Diagnostic purchase on your own fictional test business, then a refund from the owner area. This checks the Stripe receipt and refund emails, the order, Billing and revenue.

## 6. Terms (You approve wording, Claude publishes)

- **Version B was approved by the owner on 24 Dec 2026** (settled; the earlier plan to publish Version A until 1 Jan is withdrawn). The terms doc holds the final wording, with Version A kept only as a labelled archive.
- Claude has done the following (commit 0639bf8); it goes live with deploy run #34:
  - updates the portal terms, website terms, data-protection page and deletion message;
  - raises the terms version, so every account accepts at its next sign-in;
  - deploys, with your approval in GitHub (run #34).

## Already done (evidence in the repository)

- **Backups:**
  - monthly schedule active from main;
  - first live backup restored and verified on 23 Dec (run 51220844507, kept until 23 Mar 2027);
  - the failure notice worked in practice (issue #2);
  - details in `docs/BACKUPS.md`.
- **Staging customer journey:** 22/22 on the current build, including a Stripe test checkout and payment.
- **Platform tests:** 36 suites, 838 checks; SCIE full tier 106 passed (+ pre-flight) locally.
- **Quoted work:** agreed and paid through Stripe (quotes.test.mjs 17/17). No invoices or bank transfer anywhere.
