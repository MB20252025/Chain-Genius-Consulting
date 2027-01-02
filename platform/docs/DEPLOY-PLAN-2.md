# Production release 2: plan and review (prepared 1 Jan 2027; not deployed)

Production is at **19bf1ac** (deploy run #39, 29 Dec 2026). The candidate is `development/v0.7`. Nothing here is deployed until the owner
approves the deploy run in GitHub.

## What changes (19bf1ac → candidate: 127 commits, 187 files)

- **Customer results:** ten results areas, including Investigations, with a sticky results bar, package labels instead of padlocks,
  a dashboard results card, and an Excel download of every area.
- **SCIE investigations:** why urgent problems happen, how sure ordering decisions are (with materials for Manufacturing), and why
  figures changed since the last report. They run in the report build only, with no external service.
- **PDF:** fixed-weight fonts (no more Type 3 glyph errors such as "Afected"), table rows kept whole, and repeated table headers.
- **Reliability:**
  - files are read and written as hex, which fixes Cloudflare 503s on larger files;
  - long builds (Manufacturing) start on the scheduled run, because Cloudflare cuts off a build started after submission at 30 s;
  - Cloudflare's per-20-second browser limit is no longer taken for the daily limit;
  - every build records how long each stage took;
  - the scheduled run repairs a case left "analysing" with no build.
- **Rules approved on 30 Dec 2026:**
  - SCIE Monitor can be bought only after a Diagnostic;
  - Quarterly Stock Review is available by subscription and by quotation (a quoted one gives one review);
  - reports are kept for 12 months, the kept-until date is visible, and a reminder is sent 30 days before.
- **Guest demonstrations and vouchers:** staging only (see Security).

## Migrations

- **0016_demo** is the only new one. It adds six nullable columns (three to `orgs`, three to `users`) and two new tables
  (`vouchers`, `voucher_redemptions`). It drops nothing, rewrites nothing and changes no existing value. The order is 0001 to 0016
  with no gaps, and production has 0001 to 0015 applied.
- **Backward compatible:** existing users have `expires_at` NULL, so the new sign-in check does not affect them. Existing stored
  files stay as they are (still BLOB); the new hex read handles them, and staging has read files saved before the change.
- **Dependencies:** no new package, secret, variable, binding or cron. `deploy.yml` is unchanged since 19bf1ac.

## Security and customer data

- **Demonstrations cannot run on production:** `demoOn` needs `DEMO_MODE=on`, which only staging's configuration sets, AND no live
  Stripe key. Production has neither condition, so voucher and guest routes refuse there.
- **No customer data leaves the platform:** the investigations are in-browser SCIE code inside the build, with no AI service and
  no external call.
- **Restricted information:** restricted fields and calculated safety-stock / reorder-point figures stay out of the portal, the
  PDF and the Excel files. Each check below has its own evidence:
  - Excel files: checked locally, 1 Jan 2027;
  - portal and PDF: staging demo seed S10–S12;
  - Free Health Check previews: fictional only.

## Payments (stay closed)

- Checkout opens only when `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` are both present (`paymentsOn`). The webhook secret is
  stored only when the owner connects payments in the owner area. The 27 Dec record says no Stripe settings were stored.
- The production `STRIPE_SECRET_KEY` secret is a live key (set by deploy #35). `deploy.yml` therefore deploys only when the last
  line of `platform/DEPLOY-REQUEST.txt` is `Request: deploy chain genius with live payments`. **That line does not open checkout.** It
  only lets the deploy keep the live key. No webhook is created and no price is linked by a deploy.

## Risks to existing production accounts

- **Stuck-case repair:** a production case left "analysing" with no build since submission gets one on the first scheduled run.
  Its first report is held for the owner, as every first report is. Before deploying, look at Owner area › Queue for any case
  "analysing" that should not be built.
- **Retention reminders:** they start 11 months after a business's last service, so none are due before November 2027.
- **Monitor after a Diagnostic:** this affects only new Monitor purchases.

## Live pre-check (read-only run 53164790107, approved by the owner, 1 Jan 2027)

- **Production:** at 19bf1ac with migrations 0001 to 0015, health 200, all public pages 200.
- **Cases the new scheduled repair would build: none.** Builds still open: none.
- **Real cases** (test and showcase businesses excluded): 2, both report-ready.
- **Payments are closed:** 0 Stripe settings stored and 0 live price links. The catalogue shows the Free Health Check (free),
  Stock £39.99 and Manufacturing £59.99 as "ask", and Quarterly Stock Review as "ask".
- **Real orders:** 1, paid. Traced by the read-only run 53189937474: order `ord_f884…e4b8` is a Free Health Check, amount none,
  mode and provider "manual", belonging to the **showcase business**. It was created on 14 Dec 2026 at 09:57 UTC by the owner's
  "entitlement.granted health-check x1", when the showcase account was set up. Its one entitlement is active and unused. No Stripe
  event has ever reached production. No money was received. The owner area's revenue excludes showcase and test businesses, so it
  is not counted. Left unchanged.
- **Businesses marked test: 0.** The 2 "real" report-ready cases are in businesses that are neither test nor showcase. If they are
  the owner's December verification businesses, the owner may mark them as test before launch (owner decision; nothing changed).
- **Home page sharing tags:** `og:image` was missing. The candidate now has a sharing image on every public page.

## Reconciliation (1 Jan 2027, 22:15): 147 commits since 19bf1ac

The 127 reviewed commits are unchanged. The commits after the review include six that change what customers or the deploy see; each was
reviewed and checked when it was made:

| Commit | Change | Check |
|---|---|---|
| 5e8df6f | Investigations name both lead times when they differ (wording only) | Engine investigation tests 29/29; platform investigations 100/100 |
| 2f153c0 | Results menu class renamed (rs-bar to rs-nav), so bar charts draw correctly | Local results and browser suites 11 + 53 passed; pages looked at on phone and desktop |
| 33dcf0f | `deploy.yml` no longer lists R2 buckets (informational step only) | YAML valid; no other deploy step changed |
| d09eb5c | Sharing image and tags on 22 public pages | Site static 12 and links 18 passed |
| 768f939 | PDF: shaded note no longer covers text | Locally rebuilt Stock report checked |
| db583da | Test Centre opens only its own named test business (so businesses the owner marks as test never become the £1 test business) | Test Centre suite 44/44 locally |

The other 15 are documents, the read-only live check script and staging run requests. No migration was added after 0016.

## The two businesses neither test nor showcase (read-only run 53204820278, approved by the owner)

| Business | Created | Evidence | What it is | Customer? | Revenue? |
|---|---|---|---|---|---|
| `o_866b…d807` | 20 Dec 2026 11:43 | One member on a fictional `.internal` address; one Health Check of five files; submitted with the message "Live test with fictional data: please treat as a test"; its 5 emails were held as fictional (none sent); no orders, entitlements, subscriptions or quotes | The automated live journey check of 20 Dec (`scripts/live-journey.mjs`) | No | No (no orders) |
| `o_7127…436d` | 23 Dec 2026 15:07 | One member on the owner's `LIVE_TEST_EMAIL` address; the same five fictional files (identical sizes); report titled "(fictional live email test)"; submitted as "Live email test with fictional data"; its 4 emails were sent to the test address; no orders, entitlements, subscriptions or quotes | The owner-approved controlled email test of 22–23 Dec | No | No (no orders) |

**Effect today:** the owner area counts 2 customers and 2 real report-ready cases; both are these tests. Revenue is unaffected.

**To correct (owner decision, not done):** mark both businesses as test. This needs one approved, read-then-write production database
update, because the owner area has no "mark as test" button. After it:
- both are left out of customer counts, the funnel, the weekly summary and revenue;
- their users can no longer sign in directly, because test-business accounts open only through the owner's Test Centre;
- the live email test (`VERIFY.txt` "Request: email test") would then need the Test Centre business instead of `LIVE_TEST_EMAIL`;
- nothing is deleted, and their cases, files and reports stay until the normal retention period ends.

Closing a business does not remove it from the counts, and deleting one would be irreversible, so neither is recommended.

**Done, with the owner's approval of 1 Jan 2027 22:16 (run 53208301104, 2 Jan 00:06): all 12 checks passed.**
- Exactly two rows were changed: both businesses are now test, with their status unchanged.
- Each business's cases, reports, files, orders, entitlements, members and earlier audit entries are unchanged.
- Genuine customers went from 2 to 0, and report-ready cases counted as real from 2 to 0.
- Revenue totals are unchanged.
- Every other business is exactly as before (flags fingerprint), and no case, file or order was added or removed anywhere.
- One audit entry per business records the approval.
- The Test Centre opens only its own named business, a fix in this release, so neither becomes the business the £1 live test
  runs in.

## Release steps (production deploy approved by the owner, 1 Jan 2027 22:07)

1. **Staging evidence on the candidate:** the journey passes whole, including I6 (Investigations) and I7 (TrueType fonts), and the
   demo seed passes. Staging runs the candidate (0b926d6 or later, product code unchanged since). This runs after staging's browser
   allowance resets at 00:00 UTC. A product failure stops the release.
2. **Test approvals:** `platform-tests-approved-10` and `v0.7-tests-approved-23` show as pending, not failed, in both guards. They
   do not stop a deploy and can be published after it.
3. **Pre-deploy backup, the same night:** Claude starts Actions › Encrypted backup › "backup live now" on main. The run must be green,
   with "restore test matched". Its run id is recorded below before the deploy starts.
4. **Deploy:** Claude adds the line `Request: deploy chain genius with live payments` to `platform/DEPLOY-REQUEST.txt`. The workflow
   accepts only this exact line while the production `STRIPE_SECRET_KEY` holds a live key, and it keeps that key as it is. **It does
   not open checkout:** that also needs the webhook secret and linked prices, and neither is stored. The run then waits for the
   owner's approval of the `production` environment in GitHub, which GitHub does not let Claude give. The run applies migration 0016.
5. **After the deploy:**
   - the read-only site check (`platform/SITE-CHECK.txt`, no approval needed);
   - the read-only live check (`VERIFY.txt`, owner approval), which must show migrations 0001–0016, the new commit, health 200, the
     same 2 report-ready cases and the showcase, 0 Stripe settings and 0 price links;
   - the owner signs in with two-step verification and opens Owner area › Queue and a released report's results pages.
6. **Rollback if needed:** `Request: roll back chain genius` in `platform/ROLLBACK-REQUEST.txt` (owner approval) returns the Worker to
   the previous version. Migration 0016 is additive, so the previous version runs on the migrated database. If data were ever damaged,
   D1 Time Travel or the pre-deploy backup restores it, each only with the owner's separate approval.

## Evidence of this release

- Pre-deploy backup: run 53232002811 (2 Jan 2027 01:52 UTC), 29 tables, 374 rows, encrypted and kept 90 days; restore test: every table count and total matches, record fingerprints compared.
- Deploy run 53233477726 (owner-approved, 2 Jan 2027 02:17 UTC): commit 92dd570, Worker version 3a477cae-28e0-4368-b414-8516ad280ea2; migration 0016_demo applied (16 in sequence); scheduled triggers 17 3 * * * and */5; existing live key kept; pepper unchanged; email secrets unchanged.
- Post-deploy checks:
  - Site check run 53234873145: hosted smoke 29 passed, 0 failed (headers, separation, renderer refuses strangers, pages, approved prices £39.99/£59.99, Test Centre owner-only, test routes absent, robots, sitemap, sharing tags).
  - Read-only live check run 53234873167 (owner-approved): migrations 0001–0016; health 200 (db true, production); pages 200; Test Centre 401 signed out and present in the owner area; 2 test businesses, 0 test orders; 0 Stripe settings; 0 live price links; 0 Stripe events; 0 stuck or open builds; 0 genuine customers; the one paid order is still the 14 Dec showcase grant (no money); sitemap 21 URLs; og:image present.
  - Payments: still closed (no webhook secret, no price links). Not activated.
  - Owner sign-in with two-step and a released report's results: to be confirmed by the owner.
- Staging on the release candidate: journey 29/0; demo seed run 53227128774 33/0 (S0–S12).
