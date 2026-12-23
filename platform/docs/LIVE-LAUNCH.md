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

## Launch-readiness record (single source; updated 23 Dec 2026, 21:45)

### 1. Completed and evidenced
- **Tags:** tag 16 points to 4e572ed.
  - Full tier: 108 passed, 0 failed, 0 errors; Playwright paging 59/59 (run 51347546385).
  - Fast tier: 79 passed. Platform: baseline 4 (838 checks), green on 3b81d16.
  - The SCIE engine is unchanged since that run: only test tooling has changed.
- **Staging:**
  - Runs in its own Cloudflare account; the staging token cannot see the live database.
  - Staging workflows use staging secrets only. The old Stripe test webhook is disabled.
  - Journey 22/22 (51354823101). Stripe test mode 23/23, including refunds S20/S21 (51356740556 and run 13).
- **Backups:** monthly backups scheduled from main. Restore-tested backups:
  - 51355098859 (28 tables, 269 rows);
  - **51442576401, 23 Dec 21:30 (28 tables, 349 rows, all counts match)**: the pre-deploy backup.
  - The 1 Jan check is scheduled.
- **Live email test:** the confirmation email and the data-received email arrived in the owner's inbox (case CG-20261223-ADQK).
- **Stripe live safety guards in code:** no tax unless `STRIPE_TAX=on`; a test price is refused on a live key (and the reverse); amount and interval must match; the live webhook is registered from the owner area.

### 2. Implemented, not yet verified live
- Everything on development/v0.7 since 65325d9: Stripe-only payments, quotes, Monitor billing, capacity, and the clearer confirmation-email wording. It is verified on staging and in CI, not live.

### 3. Outstanding technical work
- After the deploy: verify the live commit, migrations 0013/0014, health, customer portal, owner portal and essential workflows.
- After the token rotation: a backup run and an account check with the new token, then removal of the old staging Worker (`Request: remove old staging worker`).
- After tag 18: one fast SCIE CI run.

### 4. Waiting for the owner
- **Production deploy (payments off):** authorised by the owner on 23 Dec 21:29, but an automatic safety check blocks Claude from starting it. The owner starts it from Actions (below).
- **Tag 18** on 3b81d16 (tag 17 is on main and unused).
- **Token rotation** (section 2, step 4). Afterwards the test account's derived password changes; the account stays and can be reset from the owner's inbox.
- **Product names in Stripe:** "SCIE Standard" → "SCIE Diagnostic: Stock"; "SCIE Premium" → "SCIE Diagnostic: Manufacturing" (name and description only; prices unchanged).
- **Terms:** final wording, plus the refund decision for quoted work. Version A stays until the 1 Jan backup is verified.
- **Live payments activation:** a separate approval.

### 5. Deferred
- **Report-ready email and release state for CG-20261223-ADQK: UNVERIFIED / DEFERRED** (owner decision 23 Dec).
  - Run #49 found one verified member (LIVE_TEST_EMAIL), no report-ready email, and the case recorded as "analysing", not released. It changed nothing.
  - The email journey is therefore not fully verified.

### 6. Launch blockers
- Production deploy; live Stripe key and price links (after activation approval); terms approval and publication; report-ready email path verified live (deferred, but a first paying customer needs it).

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

- Candidate 2 is in the terms doc. **Version A** (the 7-day recovery only) is used until a *scheduled* monthly live backup has run and been verified; the first is on 1 Jan 2027.
- On your approval of the final wording, Claude:
  - updates the portal terms, website terms, data-protection page and deletion message;
  - raises the terms version, so every account accepts at its next sign-in;
  - deploys, with your approval in GitHub.

## Already done (evidence in the repository)

- **Backups:**
  - monthly schedule active from main;
  - first live backup restored and verified on 23 Dec (run 51220844507, kept until 23 Mar 2027);
  - the failure notice worked in practice (issue #2);
  - details in `docs/BACKUPS.md`.
- **Staging customer journey:** 22/22 on the current build, including a Stripe test checkout and payment.
- **Platform tests:** 36 suites, 838 checks; SCIE full tier 106 passed (+ pre-flight) locally.
- **Quoted work:** agreed and paid through Stripe (quotes.test.mjs 17/17). No invoices or bank transfer anywhere.
