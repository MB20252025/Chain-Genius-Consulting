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

## Release steps

1. **Staging evidence complete:** the journey passes whole (I6 and I7 included) and the demo seed passes, on the candidate commit.
2. **Test approvals:** `platform-tests-approved-10` and `v0.7-tests-approved-23` are published; both guards show 0 pending.
3. **Pre-deploy backup:** taken the same day as the deploy (Actions › Encrypted backup › Run workflow › "backup live now"),
   restore-tested by the run itself.
4. **Deploy:** add the request line above, then approve the run in GitHub (the production environment needs the owner). Migration
   0016 is applied by the run.
5. **After the deploy:**
   - the read-only site check (`platform/SITE-CHECK.txt`);
   - the read-only database check (`verify.yml`, owner approval);
   - Owner area › Payments still shows "not connected".
6. **Rollback if needed:** `platform/ROLLBACK-REQUEST.txt` returns the Worker to the previous version. Migration 0016 is additive,
   so the previous version runs on the migrated database unchanged.
