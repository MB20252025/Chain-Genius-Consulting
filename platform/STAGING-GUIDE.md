# The private staging trial: the owner's guide (13 Dec 2026)

Everything below happens in a web browser (Cloudflare's dashboard and GitHub) and works from an Android phone; a laptop is
easier for steps 1 to 6. No command line. Nothing is deployed until you press "Run workflow" in step 8 and type the
confirmation. Staging holds **fictional test data only**: every page shows a red "TEST ENVIRONMENT" banner, every email is
marked "[TEST]", and every account must tick "I will use fictional test data only" to register.

Exact names matter: copy them as written.

## Part 1. Cloudflare (about 20 minutes)

1. **Account and plan.** Go to dash.cloudflare.com and sign up (free). Then **Workers & Pages › Plans › Workers Paid**
   (about US$5 a month; a card is needed). Paid is needed even for staging: signing in takes more processing than the
   free plan allows, and the report builder (Browser Rendering) needs it.
2. **Database.** **Storage & Databases › D1 SQL Database › Create database.** Name: `chain-genius-portal-staging`.
   Location: **Western Europe**. Create. On its page, copy the **Database ID** (a long code with dashes).
3. **File storage.** **R2 Object Storage** (accept R2's terms if asked) **› Create bucket.** Name:
   `chain-genius-portal-staging-files`. Location: choose **Specify jurisdiction › European Union (EU)**. Create.
4. **Account ID.** On **Workers & Pages › Overview**, the right-hand side shows **Account ID**. Copy it.
5. **Deployment key.** Your profile (top right) **› API Tokens › Create Token ›** template **Edit Cloudflare Workers ›
   Use template.** Under Permissions, **+ Add more**: Account · **D1** · **Edit**. Account Resources: your account.
   **Continue to summary › Create Token.** Copy the token now (it is shown once). Do **not** send it to anyone, including
   in this chat.

## Part 2. GitHub (about 5 minutes)

6. In the repository **MB20252025/Chain-Genius-Consulting › Settings › Secrets and variables › Actions › New repository
   secret**, add four secrets (name exactly as written, value pasted):

   | Name | Value |
   | --- | --- |
   | `CLOUDFLARE_API_TOKEN` | the token from step 5 |
   | `CLOUDFLARE_ACCOUNT_ID` | the Account ID from step 4 |
   | `STAGING_ADMIN_EMAIL` | the email address where you want held reports, failures and messages |
   | `STAGING_SETUP_TOKEN` | a code you make up, at least 20 characters (letters and numbers); you type it once in step 9 |

   Secrets are encrypted by GitHub, never shown again, and never stored in the (public) code.

## Part 3. What you send me

7. **Only the Database ID from step 2** (it is not secret). I put it in the configuration and push it to
   development/v0.7. Nothing else is needed from you: never send the token or the set-up code.

## Part 4. Deploy, when you approve it

8. GitHub **› Actions › Deploy staging › Run workflow ›** branch **development/v0.7**, type `deploy staging`, **Run**.
   It checks the configuration, builds, prepares the database and deploys (about 3 minutes). The log's last lines show the
   address: `https://chain-genius-portal-staging.<your-name>.workers.dev`. If any check fails, it stops before changing
   anything and says why.
9. **On your phone**, open that address followed by `/setup.html`. Enter the set-up code from step 6, your name, email and
   a password. Then sign in at the address and set up two-step sign-in with an authenticator app (for example Google
   Authenticator or Microsoft Authenticator). The set-up page refuses to work again once your account exists.
10. Tidy up: delete the `STAGING_SETUP_TOKEN` secret in GitHub, and in Cloudflare **Workers & Pages ›
    chain-genius-portal-staging › Settings › Variables and Secrets** delete `SETUP_TOKEN`.

## Your Android phone

Open the address in **Chrome**. Chrome menu (⋮) **› Add to Home screen** gives you an icon like an app. It is private in the
sense that it is not linked from the website, not listed in search engines, and everything needs a signed-in account; the
address itself is not a secret, which is why staging holds fictional data only. Customers' view: sign out, register a test
business (tick the fictional-data box). Your view: sign in as the consultant (Admin, two-step code from your phone).

## How we will know it all works online

| What | How it is checked | Passes when |
| --- | --- | --- |
| The site, security and separation | GitHub **› Actions › Check staging › Run workflow** with the address (read-only; I can read the result) | every check passes |
| Registration | register a test business on your phone | the red banner shows; the confirmation email appears in **Admin › Outbox** marked [TEST] (no email provider yet: you open its link from there) |
| Uploads and matching | as the test business, start the **Hilltop Garden Centre** example and upload its files | the files show as received and checked; matching is complete |
| Processing and the report | the example's report is built by Cloudflare's own browser | the PDF appears within a few minutes, opens on the phone, and shows "Quality check: GREEN" |
| A real-style assessment | as the test business, start a Diagnostic and upload the **pet shop** example's files, send | held AMBER with reasons; you approve it in Admin; the test business downloads it |
| Scheduled tasks | **Admin › System** | "Report builds (every 5 minutes)" shows a run within the last 5 minutes; "Retention and reminders" shows a run after 03:17 the next morning |
| Connections | **Admin › System › Check connections now** | email and payments show "Not connected" (correct until those accounts exist) |
| Monitoring | **Admin › System** | no unexpected server errors; deployed version matches the GitHub run |

I will also run the hosted test with a test consultant account if you want it automated (it needs a separate test login
you create for me; not your own).

## If the hosted test fails

- **A deploy that fails** stops before or during the switch: Cloudflare only replaces the running version when the new one
  is fully uploaded, so a failed deploy leaves the previous version (or nothing, on the first deploy) running.
- **A deployed version that misbehaves:** GitHub **› Actions › Roll back staging › Run workflow**, type
  `roll back staging`. The previous version is restored in under a minute. Database changes are additive (new tables and
  columns), so the earlier version keeps working with them.
- **Data:** staging holds fictional data only, so the simplest recovery is to start again: delete the database and bucket
  and repeat steps 2, 3, 7 and 8. Cloudflare also keeps any minute of the last 30 days (Workers Paid) for a database
  restore, which I can walk you through.
- **Nothing affects customers:** there is no production portal yet, and the public website does not link to staging.
- I fix the cause on development/v0.7, the tests run, and you approve the next deploy.

## What this costs

Workers Paid about US$5 a month covers staging (and later production): requests, the database, Browser Rendering's included
hours. R2 storage for fictional test files is within its free allowance. GitHub Actions is free for this public repository.
