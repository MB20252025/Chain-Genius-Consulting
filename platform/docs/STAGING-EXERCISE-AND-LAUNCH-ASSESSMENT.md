# Staging exercise and first-customer launch assessment

Prepared 28 December 2026.

**Runs after** `development/v0.7` is integrated with `development/v0.7-next` and CI is green.

**Uses the existing staging environment:**

- the separate Cloudflare account, Worker `chain-genius-staging` and its own database;
- Stripe test keys only (`sk_test_`);
- no email leaves staging;
- fictional data only.

Production is not touched, and live payments stay off.

## How it is started

1. Append `Request: deploy staging` as the last line of `platform/STAGING-REQUEST.txt` on `development/v0.7`. This triggers `deploy-staging.yml`.
2. For the full customer journey with Stripe test checkout, append `Request: test centre` to `platform/STAGING-STRIPE.txt`. This runs `scripts/test-centre-staging.mjs`.

## What is checked, and how

| # | Check | How | Pass means |
| --- | --- | --- | --- |
| 1 | Stock date: asked for when missing | Upload the builders-merchant example (no stock date column) and press Check | Check stops with "a stock date is required"; entering 30 Nov 2026 lets it pass, and the report says the date came from the customer |
| 2 | Stock date: text dates | Pet-shop example, no date setting chosen | Check names the "Count date" text dates. "Read them day first" fixes it, and no report says 1970 |
| 3 | Matching journey on a phone | Same steps at 390 px width (Android Chrome) | Stock date field and banner usable; nothing cut off |
| 4 | Monitor: stock position | Diagnostic, released, then a Monitor refresh | "Since your last report" shows "Your stock position" and "Needs attention next" |
| 5 | Dead stock | Diagnostic and Monitor PDFs, then a Health Check | Section with PS-1023 in the Diagnostic and Monitor; none in the Health Check |
| 6 | Owner-only intelligence | Owner case page, then the customer's case and PDF | Owner page: supplier intelligence, demand trends, materials, report quality. Customer case data and PDF contain none of them |
| 7 | Demand trends | Owner page for the Monitor refresh | "Not compared with the previous report: same months" (same files); no trend changes claimed |
| 8 | Manufacturer | Manufacturer example as a Diagnostic | Materials section on the owner page only; no money figures; PDF unchanged in kind |
| 9 | Presentation | Read the PDFs | No broken tables, no zero-value materials section for retailers |

Checks 1–8 are already covered by automated tests on the side branch (stock-date, browser B18, report M-E6/M-E7/M-E8, SI1, RQ2, P37b, upgrade U6c). Staging adds the real Cloudflare and Workers runtime, the deployed portal, and a person's eye on mobile layout.

## First-customer launch assessment

### Ready

- **The free Health Check, Diagnostic and Monitor journeys** work end to end in tests and on the Product Test Centre.
- **Stock-date handling** no longer produces a 1970 report.
- **The dead-stock finding** is approved with safeguards.
- **Monitor** explains movement between reports.
- **Safeguards against misleading output:**
  - no invented dates, sales, costs or prices;
  - no recoverable-cash or savings claims;
  - owner-only checks stay out of customer reports.

### Not yet ready, or depending on you

- **Live payments are inactive.** Activation is your separate decision.
- **Production still runs deploy #37.** The work since then needs a production deployment you approve.
- **No real-customer validation yet.** Every score and test here uses fictional data. The first real dataset should be reviewed by you before release (consultant review mode).

### Recommendation

Once integration and staging pass, the product is ready for a first customer on consultant review: you approve each report before it is released. The live-payment and production decisions remain yours.

## Staging results (28 Dec 2026)

**Environment:** staging only (Worker `chain-genius-staging`, separate Cloudflare account, Stripe test mode, fictional data). Production was not touched and live payments remain inactive.

**How it was run:** `deploy-staging.yml`, then `staging-run.yml`, which runs `scripts/staging-journey.mjs`. The journey was extended with checks I1–I5.

### Runs

| Run | Deployed | Journey result |
| --- | --- | --- |
| 9 | f4bf63d (version 6ead474e) | 24 of 26 passed: I1 and I4 failed; I3 showed 16 "declining" products |
| 10 | 8cc3096 (version d74e917f) | I1 failed (`/js/admin.js`); I4 failed with detail |
| 11 | 1828a35 (version 9b560fb0) | 27 passed, 0 failed (run 52326932148) |
| **12 (final code)** | **2a9bbdf (version 754be60c)** | **27 passed, 0 failed** (run 52330335197); report quality 100/100; demand: 16 seasonal, 24 steady |

### Defects that staging found, all fixed

1. **Monitor with no findings (customer-facing).**
   - A healthy business with no findings in either report got no "Since your last report" section and no stock position.
   - Now it says "No findings in this report or in your report of …: nothing new needs your attention", with the stock position.
   - Approved check M-C3 was changed to match; the count is unchanged.
   - New tests: M-P4, and staging I4.
2. **Seasonal dips counted as declines (internal).**
   - A garden centre's autumn dip, which also happened a year earlier, showed as 16 "declining" products.
   - Seasonal moves are now their own class, never counted as a rise or decline.
   - Tests: DT17, and staging I3 ("seasonal 16").
3. **Repeated evidence (internal).**
   - Reports built from the same stock date (Health Check, Diagnostic and Monitor of the same files) counted as three points in the owner's supplier trend, and could create a "repeated problem".
   - Each stock date now counts once (M-P3b). This fix is in commit da5997f: CI is green and it was deployed in run 12.

### Not defects

- **I1, first failure:** `/scie/` correctly requires the owner's two-step sign-in. The check now reads it as the owner, and confirms that visitors and customers are redirected.
- **I1, second failure:** the build rewrites portal script links (`index.html` → `signin.html`), and the check now applies the same rewrite.

### What staging verified (run 11)

- **Customer journey:**
  - registration and email confirmation;
  - upload, matching, Free Health Check and owner release;
  - question and answer;
  - upgrade to the Diagnostic without re-uploading;
  - Stripe test payment, build, approval and release;
  - billing, audit trail and emails;
  - another business cannot see this one's data;
  - every customer page fits a phone and a desktop with no script errors (J1–J19).
- **Deployed code (I1):** staging serves exactly the tested engine, matching, internal checks, portal and owner pages. The engine is closed to visitors and customers.
- **Dead stock (I2):** shown in the Diagnostic only when the build found qualifying products (none for this garden centre); never in the Health Check.
- **Internal checks (I3):** demand trends, arrival risk, supplier behaviour and report quality (100/100) ran on the staging build. None appear in the customer's case data or PDF.
- **Monitor (I4, I5):** the refresh is built and compared with the released Diagnostic, including the stock position. Demand trends with the same files claim no change.

### Not exercised on staging

- **The stock-date question on the matching screen.** It runs in the customer's browser. Staging confirms the deployed matching code is the tested code (I1), and the behaviour is covered by stock-date tests SD6–SD16 and browser test B18.
- **Manufacturer materials.** The staging journey uses a retailer. They are covered by local test P37b on the 2,500-item manufacturer.

**Synthetic, not real-world:** all of the above used fictional businesses. It shows that the software behaves as designed. It does not show that the findings are right for real customers.

## First-customer assessment (final, 28 Dec 2026)

### Is SCIE reliable enough for a first customer whose every report you review before release?

**Yes.** The evidence:

- Integrated CI is green: SCIE fast tier 85/85 against tag 21; platform against baseline 6.
- The staging journey passes 27/27 on the real Workers runtime.
- The stock-date defect is fixed.
- Owner-only and customer content are verified as separate.
- Consultant review mode means no report reaches a customer without your approval, which covers the remaining risk of unvalidated findings.

### Genuine blockers to accepting payment (all yours to decide)

1. **Production deployment** of the integrated `development/v0.7` (production runs deploy #37). Needs your explicit approval.
2. **Live Stripe activation.** Your separate decision. Until then a first customer can still use the Free Health Check.
3. **Approval of the pending test counts.** The proposal is prepared: `v0.7-tests-approved-22` and `platform-tests-approved-7` (see `BASELINE-APPROVAL-7.md` and V07-TEST-RECORD "Tag-22 contents"). The pending items are:
   - SCIE: 7 items;
   - platform: report 71, upgrade 38.

   Not strictly a launch blocker, but it keeps the guard meaningful.

### Essential work remaining

There is no essential engineering work left before a reviewed first customer. In priority order:

1. Approve the next baselines.
2. Deploy to production (your gate).
3. Activate live payments (your gate).
4. Review the first real customer's report, including the owner-only sections, and decide whether any internal check (for example demand trends) should become customer-facing.

## Final verification (28 Dec 2026, 16:40)

- **CI on `8bdace1`:** SCIE 85/85 against tag 21; platform green against baseline 6. Pending only the items proposed for the next baselines.
- **Staging:** 27/27 on the final code.
- **Branches:** `development/v0.7` and `development/v0.7-next` are identical.
- **Production:** unchanged (deploy #37). Live payments inactive.

## Baselines approved (28 Dec 2026, 19:10)

`v0.7-tests-approved-22` and `platform-tests-approved-7` are on `9f77612`. Final CI is green with nothing pending: SCIE 85/85 with guard 12/12; platform 37 suites, 912 checks. The test-baseline gate is closed.

**Remaining before the first paying customer:**

1. Approve and run the production deployment of `development/v0.7`.
2. Approve live Stripe activation.

## Premium website redesign (29 Dec 2026), awaiting owner visual approval

- Code: redesign commit 6d1382a; deployed to staging as 906b5f8 (website, portal, report CSS, fonts, images). Later commits change only the staging journey script and the request/run files, so the deployed files equal the final commit's build.
- What changed: design system v2 (self-hosted Inter, navy/sage tokens, one shared header with Start free); homepage rebuilt around SCIE with a product window of real figures from the fictional sample report, real report page images, live prices and trust points already in published policy (inline animation script removed); SCIE page "What you receive"; pricing price lines; portal typography, cards, file control and one-row mobile nav, with the consultant-review offer moved after the customer's own steps; report print styling (cover band, headings, tables); retail sample PDF rebuilt from current code.
- Not changed: calculations, findings, logic, safeguards, prices, entitlements, terms, tests or baselines.
- Evidence: local platform suites 37/37 (879 checks, Test Centre separately in CI), SCIE fast tier green at accepted counts; CI on the final commit green (SCIE guard + 84 tests; platform check-baseline 0 failed, 0 pending); staging journey 27/27, with J19 now also capturing the homepage, SCIE and pricing pages on phone and desktop after scrolling, and failing on any image that does not load.
- Production: not deployed. Requires the owner's explicit approval after reviewing staging. Live Stripe stays off and needs separate approval.

## Website demonstrations, charts and videos (29 Dec 2026, staging release for owner review)

- Production: 19bf1ac deployed 29 Dec 2026 (owner approval, option A: same live-payments request as #37). Verified read-only:
  post-deploy check (health 200, production database, pages 200, catalogue prices unchanged, no Stripe settings stored so checkout stays
  closed) and the public site check 29/29, including the redesign's font and report image (the live site serves that release).
- Homepage: the faint "Start free" button (1.3:1 contrast) rebuilt as a primary button (5.1:1); a measured contrast audit of every
  control and every text element on all 23 pages, desktop and phone, now reports none below WCAG AA (fixed: that button, a demo grey,
  a dark-panel paragraph, and an older faint link on How it works). Introduction video; "See SCIE at work" cards; the Free Health Check
  journey video beside How it works, labelled as a Health Check (not a paid Diagnostic; sample Diagnostic pages; analysis time shortened).
- New pages: stock-diagnostic.html and manufacturing-diagnostic.html. Each: the fictional business and its data, the journey video,
  six charts drawn from SCIE's own results (resources/demo/*.json, extracted from SCIE's view models; each names its SCIE view), ranked
  findings from the sample report, a preview of that report with the PDF, what you provide and receive, the price and the next step.
  Charts are labelled as SCIE's analysis screens; the report presents the same results as figures, findings and tables (it has no charts).
- Manufacturing sample report rebuilt from current code (same figures as 12 Dec; newer sections added). The staging-built Diagnostics
  for both fictional businesses match the published samples figure for figure.
- Quarterly Stock Review: "Quoted individually: consultancy work priced for your business. You receive a written quotation and accept it
  before paying; nothing is charged until then." Marked data-quoted so a price entered later cannot turn it into a fixed-price claim.
- Videos: four films with narration and captions (see media/video-project/README.md). Narration checked by offline machine transcription
  against the script; not yet listened to by a person.
- Tests: static 11/11, links 18/18, site 8/8, browser 53/53 locally; no engine, portal or Worker code changed; no test counts changed.
- Defect found and fixed: Cloudflare's static assets (staging confirmed: 200, no Content-Range) answer video requests with the whole
  file, which Safari on iPhone and iPad will not play. src/lib/media-range.js (used only for /resources/video/*.mp4) answers single
  byte ranges with 206 and impossible ones with 416; everything else is unchanged. Full platform suite 37/37 (879 checks) afterwards.
