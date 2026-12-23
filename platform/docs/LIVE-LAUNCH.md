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

## Status at 23 Dec 2026, 15:00

- **Tags:** 15 and 16 are verified. The full tier on tag 16 (run 51347546385) gave 108 passed, 0 failed, 0 errors, with Playwright paging at 59/59. **Tag 17** was published on `main` by mistake and is left unused. **Tag 18** replaces it, for the summary-script fix only; switching commit 3b81d16.
- **Staging** is in its own Cloudflare account at https://chain-genius-staging.mckinlaybenn.workers.dev, and its token cannot see the live database.
  - The staging journey passed 22/22 (run 51354823101), and Stripe test mode passed 23/23 (run 51356740556).
  - Staging workflows no longer fall back to the live token.
- **Pre-deploy backup:** 51355098859, restore-tested (28 tables, 269 rows).
- **Email test:** confirmation email received and the link clicked by the owner (23 Dec, about 15:20); resend run #47 cancelled before it ran. Stage 2 (run #48: Health Check with fictional data, then the data received email) waits for approval.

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
