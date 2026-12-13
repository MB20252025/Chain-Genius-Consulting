# Going live: the owner's guide (13 Dec 2026)

One site: the company website and the customer platform together, on your existing **Cloudflare Free** account, at the free
address `https://chain-genius.<your-name>.workers.dev`. Cost: **nothing** (no paid plan, card, domain, storage or email
service). Stripe charges its normal fee only on genuine sales, and only once you switch to live payments.

Everything below works in Chrome on your Android phone. Nothing is created or deployed until you run the workflow.

## Step 1. Cloudflare: Account ID and a narrow deployment key (5 minutes)

1. dash.cloudflare.com **› Workers & Pages › Overview**: copy the **Account ID** (right-hand side; on a phone, scroll down).
   If Cloudflare asks you to choose a workers.dev subdomain, choose one (free): it becomes part of the site address.
2. Profile (top right) **› API Tokens › Create Token › Create Custom Token**. Name: `Chain Genius deploy`. Three permissions,
   all **Account** level, nothing else:
   - Workers Scripts · **Edit**
   - D1 · **Edit**
   - Account Settings · **Read**

   Account Resources: **Include · your account**. **Continue to summary › Create Token**, copy it (shown once). Never send it
   to anyone, including in a chat. Browser Run is not needed: the deploy never calls it, and the site builds PDF reports through its own built-in browser
   connection, which uses no token. If a deploy ever stops saying a permission is missing, add only that one permission.

## Step 2. GitHub: secrets (5 minutes)

**MB20252025/Chain-Genius-Consulting › Settings › Secrets and variables › Actions › New repository secret**:

| Name | Value | Needed |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | the token from step 1 | yes |
| `CLOUDFLARE_ACCOUNT_ID` | the Account ID from step 1 | yes |
| `OWNER_EMAIL` | your email: held reports, failures and messages go there | yes |
| `OWNER_SETUP_CODE` | a code you make up, 20+ letters and numbers; typed once in step 4 | yes |
| `GMAIL_ADDRESS` | the Gmail address the platform sends from | for automatic email |
| `GMAIL_APP_PASSWORD` | a Google app password for that address (below) | for automatic email |
| `STRIPE_SECRET_KEY` | your Stripe **test** secret key (`sk_test_...`) | for online payments |

**Gmail app password:** myaccount.google.com **› Security › 2-Step Verification** (turn it on if it is off) **› App passwords**,
name it `Chain Genius`, copy the 16 letters. Gmail sends up to about 500 emails a day: plenty for five customers. Without it,
every email waits in Admin › Outbox for you to send.

**Stripe test key:** dashboard.stripe.com (free account) **› Developers › API keys**, with **Test mode** on: the Secret key.
The deploy refuses a live key: live payments are a separate decision of yours.

## Step 3. Check, then deploy (2 minutes, then about 3 minutes waiting)

1. **Account check (read-only):** on GitHub, switch to branch **development/v0.7**, open `platform/ACCOUNT-CHECK.txt`, tap
   the pencil, change the "Last requested" line to today's date, **Commit changes**. That starts "Check Cloudflare account
   (read-only)" under Actions; it lists what your account has and changes nothing. Tell me "account checked": I read the log.
   (GitHub shows "Run workflow" buttons only for workflows on main, which is not being changed.)
2. The deploy itself (later, when you approve) needs the "Deploy Chain Genius" workflow to be runnable: see the note at the
   end of this step.
Deploy note: GitHub only offers "Run workflow" for workflows that are on main. Before the first deploy you decide between
adding just the workflow file `.github/workflows/deploy.yml` to main (it changes nothing on the live website), or a
file-started deploy like the account check. Then: What to do: **deploy**, type `deploy chain genius` › Run.

## Step 4. Your owner account (phone, 3 minutes)

Open the site address followed by `/setup.html`. Enter your set-up code (step 2), name, email and a password you choose. Sign
in, and set up two-step sign-in with an authenticator app (required for the owner). The page refuses to run again.

Why you choose this password yourself: GitHub logs of this public repository are public, so no password can be created and
sent to you through them, and none is ever written in the code.

## Step 5. In your owner area (5 minutes)

- **Showcase › Create the showcase account** (for example `you+showcase@gmail.com`). Its initial password is shown to you
  once on screen; at first sign-in it must choose its own. It has every package without payment, no admin access, and is never
  counted as a customer or revenue.
- **Prices**: enter your price for each product (empty = "price on request"). These show on the website's Packages page and
  in the portal.
- If you added a Stripe test key: **Payments › Connect payment notifications** (one button), then save each price again: the
  Stripe products and prices are created for you. Pay with Stripe's test card 4242 4242 4242 4242 to see the whole journey.

## How we know it works online

GitHub **› Actions › Check Chain Genius › Run workflow** with the site address: read-only checks of HTTPS, security headers,
customer separation, every page, prices. Then, with the showcase account on your phone: start the **Hilltop Garden Centre**
example, prepare its report, and check the PDF arrives (the first report build is the one thing that cannot be measured
before it runs on Cloudflare: see below).

## Limits on Workers Free (measured, not guessed)

| What | Limit | Effect |
| --- | --- | --- |
| Processing per request | 10 ms | every request measured 1.6-10 ms locally with these settings; uploads capped at 3 MB |
| Report builds | 10 browser-minutes a day | roughly 10-20 reports a day, one at a time, every 5 minutes |
| Report-build processing on Cloudflare | unknown until the first build | if over the limit: retried twice, then shown to you as failed; you upload the PDF by hand |
| Database | 500 MB; 100,000 rows written a day | dozens of customers' files (3 MB each) before it matters; data files are deleted 30 days after a report |
| Email | Gmail about 500 a day | far above five customers' needs |

Five customers at once: each has a separate account and business; every customer route goes through the separation checks
(tested); reports queue and are built one at a time. Two reviewers and the showcase account are ordinary accounts and do not
limit anything.

## If something goes wrong

- A failed deploy leaves the previous version running.
- **Actions › Roll back Chain Genius**, type `roll back chain genius`: the previous version is back within a minute.
- Cloudflare keeps 7 days of database history (Free) for a restore.

## Later, only after at least two paying customers (your rule)

Workers Paid (about US$5 a month) if report builds exceed Free's processing limit or volumes grow; a domain name; R2 storage
for files over 3 MB.
