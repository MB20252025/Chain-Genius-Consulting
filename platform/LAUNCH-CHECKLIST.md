# Launch checklist: what the owner does, in order (13 Dec 2026)

> **13 Dec 2026: for deploying, follow GO-LIVE.md.** One site (website and platform) on Workers Free, deployed by the
> "Deploy Chain Genius" workflow; the separate staging environment and its workflows were retired. Older sections below
> are kept for reference where they differ.

Everything not listed here is built and tested locally. Technical steps are scripted (`scripts/deploy.mjs`,
`scripts/stripe-setup.mjs`, `scripts/first-admin.mjs`); the runbook is DEPLOY-RUNBOOK.md. "Claude can do it" means: once you
give access or approval in a session, Claude can run it for you.

## Essential before a private hosted trial (test data only)

| # | What | Why | Cost | Claude can do it? |
|---|---|---|---|---|
| 1 | Copy your Cloudflare **Account ID** and create a deployment key (your existing **Free** account; no paid plan) | GitHub deploys with it. Workers Free is enough for staging: every request measured within its 10 ms limit, files kept in the database (no R2) | free | No: the key is yours to create |
| 2 | Add four GitHub secrets, then run **Deploy staging › check account only** (STAGING-GUIDE.md, steps 2-3) | How GitHub deploys; shows what your account already has before anything is created | free | No clicks needed from me; the workflow creates the free staging database itself |
| 3 | Choose a consultant email address for notifications (`ADMIN_EMAIL`) | Where held reports, failures and messages are sent | free | Yes, once you give the address |
| 4 | Approve the staging deployment; press "Run workflow" on **Deploy staging** in GitHub (works from your phone) | Puts the platform online at a private workers.dev address | included | You press the button; I prepare everything before |
| 5 | Create the consultant account on `/setup.html`, set up two-step sign-in on your phone | Your admin access | free | Partly: the password and phone app are yours |
| 6 | Run the hosted test (`tests/hosted-smoke.mjs`), try the examples on your Android phone | Proves the parts local tests cannot: Cloudflare's report builder, scheduled tasks, secure cookies | free | Yes, except using your phone |

## Essential before taking paying customers

| # | What | Why | Cost | Claude can do it? |
|---|---|---|---|---|
| 7 | **Decide prices** and fill `scripts/prices.json` (never committed) | Nothing can be sold online without them | free | No: a commercial decision |
| 8 | Create a **Stripe** account (business details, bank account, VAT registration if any) | Card payments, subscriptions, receipts, refunds | 1.5% + 20p per UK card payment (Stripe's standard UK rate; check at sign-up) | No: identity and bank checks are yours |
| 9 | Run `scripts/stripe-setup.mjs` with **test** keys, store the two secrets, deploy, press "Check connections", make a test purchase and a refund | Connects payments and proves the webhook works | free in test mode | Yes, with the test key |
| 10 | Register a **domain** (if not already) and choose the portal address, e.g. `portal.yourdomain.co.uk` | A trustworthy address for customers and email | about £10-15 a year | Partly: buying it is yours; DNS records Claude can list exactly |
| 11 | Create a **Resend** account, add the sending domain, add its DNS records, create a sending-only API key | Automatic emails (verification, receipts, report ready). Without it you send every email by hand | free up to 3,000 emails a month but at most 100 a day; Pro is US$20 a month for 50,000 (checked 13 Dec 2026) | Partly: DNS and key creation are yours |
| 12 | Set a public **support email address** on the website (contact page) | The site's only contact today is LinkedIn | free with most domains | Yes, once you choose it |
| 13 | **Legal review** of the engagement terms, privacy notice and data-handling statement (drafts in `terms.html` and the private packs) | You will hold customers' commercial data and take payments | a solicitor's fee | No |
| 14 | Accept Cloudflare's and Stripe's **data processing agreements**; check whether you must pay the **ICO data protection fee** | UK GDPR obligations as a business processing personal data | ICO fee £52 a year for a micro business (turnover under £632,000 or no more than 10 staff; checked 13 Dec 2026) | No |
| 15 | Approve the **reseller reorder rule** (and its extension: supplier lead times from the product list when a shop has no purchase orders) | Reorder advice for shops; today it is unapproved and a known gap | free | Yes, the extension can be built once approved |
| 16 | Create the **production** database and bucket, set `APP_URL` and `ADMIN_EMAIL`, repeat steps 9 and 11 with **live** keys, deploy production (`--env production`) | The real service | included | Yes, after approval |
| 17 | Approve **merging to main** to publish the website, and point "Customer login" to the portal address | Customers can find and use it | free | Yes, after approval |

## Can wait until you have customers

| # | What | Why |
|---|---|---|
| 18 | Switch on automatic release (`AUTO_RELEASE = "green"`) when QC-EVIDENCE.md's conditions are met | Removes routine report approval from your day |
| 19 | Hosted load test before claiming capacity | Capacity for many customers is designed for, not proven |
| 20 | Monthly database export, and a restore drill on staging (DEPLOY-RUNBOOK, "Backup and recovery") | Recovery you have tried, not assumed |
| 21 | OneDrive / Google Drive pickers (needs registered Microsoft and Google apps) | Convenience; sharing links already work |
