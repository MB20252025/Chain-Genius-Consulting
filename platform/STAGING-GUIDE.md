# The private staging trial: the owner's guide (revised 13 Dec 2026 for Workers Free)

**Cost: nothing.** Staging runs on your existing Cloudflare Free account and GitHub's free Actions for this public repository.
No paid plan, no card, no R2 bucket, no email subscription, no domain (owner decision, 13 Dec 2026: no spending on the website
or platform until Chain Genius Consulting has at least two paying customers). If something ever genuinely needs a paid plan,
it is listed at the end with the reason, and left until then.

Everything below happens in a web browser and works from your Android phone (Chrome). No command line. Nothing is created or
deployed until you press "Run workflow" and choose to. Staging holds **fictional test data only**: every page shows a red
"TEST ENVIRONMENT" banner, every email is marked "[TEST]", and every account must tick "I will use fictional test data only".

**Your part: about 15 minutes, four steps (1, 2, 3 and 5).** I do everything else.

## Step 1. Cloudflare: two things to copy (about 5 minutes)

You already have a Cloudflare Free account; nothing needs creating by hand. The deploy workflow finds the staging database
by name, or creates it if it is not there (D1 databases are included in Workers Free).

1. **Account ID.** dash.cloudflare.com **› Workers & Pages › Overview**: the right-hand side (on a phone, scroll down) shows
   **Account ID**. Copy it.
2. **Deployment key.** Your profile (top right) **› API Tokens › Create Token ›** template **Edit Cloudflare Workers ›
   Use template.** Under Permissions, **+ Add more**: Account · **D1** · **Edit**. Account Resources: your account.
   **Continue to summary › Create Token.** Copy the token now (it is shown once). Do **not** send it to anyone, including
   in this chat.

## Step 2. GitHub: four secrets (about 5 minutes)

In **MB20252025/Chain-Genius-Consulting › Settings › Secrets and variables › Actions › New repository secret**, add (name
exactly as written, value pasted):

| Name | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | the token from step 1 |
| `CLOUDFLARE_ACCOUNT_ID` | the Account ID from step 1 |
| `STAGING_ADMIN_EMAIL` | the email address where you want held reports, failures and messages |
| `STAGING_SETUP_TOKEN` | a code you make up, at least 20 letters and numbers; you type it once in step 5 |

Secrets are encrypted by GitHub, never shown again, and never stored in the (public) code. The password "pepper" (an extra
secret that protects stored passwords) is created automatically by the deploy and never shown.

## Step 3. Check your account (1 minute; changes nothing)

GitHub **› Actions › Deploy staging › Run workflow ›** branch **development/v0.7**, What to do: **check account only**, **Run**.
It lists what your Cloudflare account already has: databases, file storage, Workers and their scheduled triggers, and whether
the staging database exists. Tell me "account checked" and I read the log; you do not need to interpret it. If it shows
anything that blocks the free set-up (for example, Workers Free allows 5 scheduled triggers per account and staging needs 2),
I tell you exactly what to change.

## Step 4. Deploy (when you approve it)

Same place, What to do: **deploy staging**, and type `deploy staging` in the confirmation box. **Run.** It finds or creates
the staging database (EU), checks the configuration, builds, prepares the database and deploys (about 3 minutes). The log's
last lines show the address: `https://chain-genius-portal-staging.<your-name>.workers.dev`. If a check fails, it stops before
changing anything and says why. Re-running it is safe: nothing is created twice and nothing is overwritten.

## Step 5. Your consultant account (on your phone, 3 minutes)

Open that address followed by `/setup.html`. Enter the set-up code from step 2, your name, email and a password. Then sign in
and set up two-step sign-in with an authenticator app (for example Google Authenticator). The set-up page refuses to work
again once your account exists. Then delete the `STAGING_SETUP_TOKEN` secret in GitHub (it is no longer needed).

In Chrome, menu (⋮) **› Add to Home screen** gives you an app-like icon. The address is not linked from the website or listed
in search engines, and everything needs an account; it is not secret, which is why staging holds fictional data only.

## How we will know it works online

| What | How it is checked | Passes when |
| --- | --- | --- |
| Site, security headers, separation | GitHub **› Actions › Check staging** with the address (read-only; I read the result) | every check passes |
| Registration | register a test business on your phone | the red banner shows; the confirmation email waits in **Admin › Outbox** marked [TEST] (no email service connected: you open its link from there) |
| Uploads and matching | as the test business, start the **Hilltop Garden Centre** example and upload its files | files received and checked; matching complete |
| Processing and the report | the example's report is built by Cloudflare's browser | the PDF appears within about 10 minutes, opens on the phone, "Quality check: GREEN" |
| An assessment with thin data | start a Diagnostic with the **Little Lane Gifts** example's files (no purchase orders, 3 months of sales) | never released automatically: held **AMBER** (or returned **RED**) with the reasons; you review it in Admin |
| The website preview | open the address followed by `/site/` | the company website with a red "private preview" banner (staging only; see REVIEWER-GUIDE.md) |
| Scheduled tasks | **Admin › System** | "Report builds" ran within the last 5 minutes; "Retention and reminders" ran after 03:17 the next morning |
| Processing limits | I read Cloudflare's logs for the first report builds | no "exceeded CPU" errors (see "What Free cannot prove in advance") |

## What Free cannot prove in advance

Workers Free gives each request **10 ms of processing time** (waiting for the database or the report browser does not count).
I measured every step on a local copy of Cloudflare's runtime with the staging settings (an upper bound, because the local copy
is slower):

| Step | Measured | Within 10 ms |
| --- | --- | --- |
| Pages, sign-up, sign-in, account | 1.6 – 3.8 ms | yes (password rounds lowered to 20,000 with a secret pepper, same protection standard for staging) |
| Upload 1 MB / 5 MB | 4 ms / 10 ms | yes up to 3 MB, so staging caps uploads at **3 MB** (the example files are well under 1 MB) |
| Download a report | 2 – 2.5 ms | yes |
| Database queries per request | at most 28 (limit 50) | yes; report builds take one job per run (about 19 queries) |
| **Report build** (Cloudflare's browser) | **cannot be measured locally** | **unknown until the first build** |

If the first report build exceeds the limit, the system retries it twice, then marks it failed and tells you, and the
consultant can upload the PDF by hand (the report is built in SCIE either way). I would then optimise the build. Browser
Rendering on Free allows 10 browser-minutes a day: enough for roughly 10–20 builds, plenty for staging.

## If something fails

- **A failed deploy** leaves the previous version running (Cloudflare switches only when the new version is fully uploaded).
- **A deployed version that misbehaves:** GitHub **› Actions › Roll back staging**, type `roll back staging`. The previous
  version is back within a minute. Database changes are additive, so the earlier version keeps working with them.
- **Data:** fictional only. Simplest recovery is to start again (delete the staging database in Cloudflare, run step 4).
  Cloudflare also keeps 7 days of database history on Free for a restore.
- No customers are affected: there is no live portal, and the public website does not link to staging.

## What would genuinely need a paid plan (left until at least two paying customers)

| Item | Why it would be needed | Until then |
| --- | --- | --- |
| Workers Paid (about US$5 a month) | only if report builds exceed 10 ms of processing; and for production at scale (longer processing, 30 days of database history, more browser time) | manual PDF upload fallback; staging measures first |
| An email service | sending emails automatically. Resend's free allowance (100 a day) would cost nothing if wanted | emails wait in Admin › Outbox, sent by hand |
| A domain name | a branded address instead of workers.dev | the free workers.dev address |
| R2 file storage | larger files (over 3 MB) | files are kept in the database |
