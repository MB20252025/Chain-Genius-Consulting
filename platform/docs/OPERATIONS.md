# Running Chain Genius day to day (owner guide)

For one person, on a phone. The owner area's menu: **Work · Business · Payments · Prices · System · Customers · Showcase · Headings · Requests · Retention · Outbox · Audit · Account**. You sign in with your password and a two-step code.

## Every day (5 minutes)

1. **Your inbox.** The platform emails you (ADMIN_EMAIL) for:
   - a new submission;
   - a report held for your review;
   - a report build that failed;
   - a purchase.

   GitHub emails you if a backup fails (it opens an issue). Stripe emails you about payments, disputes and webhook problems.
2. **Owner area → Work.** New cases, reports waiting for review, anything stuck.
3. **Owner area → Outbox.** Any email shown as failing (it retries by itself; **Retry** sends it again). "Not sent: fictional address" is normal for test accounts.
4. **Owner area → System.** A status line for email, payments, report building and the database. Anything not green says what to do.

## A new customer submission

1. **The email arrives.** Open the case in **Work**.
2. **Free Health Check or paid Diagnostic:** SCIE builds the report automatically. If it passes the quality rules, and the package has no consultant review, it can be released directly. Otherwise it is **held** for you.
3. **Held report:** read it, then **Approve** and **Release**. The customer is emailed that the report is ready. To correct something first, **Withdraw** and rebuild.
4. **A report build failed:** the case shows why. **Retry** it from Work or System. If it fails again, the case keeps the customer's files, so nothing is lost; reply to the customer that it is being looked at.

## Payments, refunds and subscriptions

- **Where to look:**
  - **Payments** shows every payment, real-customer totals (free £0 grants and fictional accounts are excluded) and whether Stripe is "Connected and verified".
  - Stripe's own dashboard has the full record and the receipts it sent.
- **Refund a Diagnostic or quoted work** (terms: not normally refunded once delivered; yes for a genuine service failure, or where you agree in writing):
  - **Payments** → the payment → **Refund**.
  - The money returns to the original card, and Stripe emails the customer.
- **Refund a SCIE Monitor payment:**
  - **Payments → Subscriptions** → **Refund in full and end**: the subscription ends, and refreshes already issued stay usable for their own period.
  - Or **Partial refund**: the subscription carries on.
- **Cancellations:** customers cancel themselves under **Billing**; it ends at the end of the paid period. Nothing for you to do.
- **Failed renewal:**
  - Stripe retries for 14 days and the customer is emailed.
  - During that time no new refresh is issued; if it never succeeds, the subscription ends.
  - Visible in **Payments → Subscriptions**.
- **Never** take payment by bank transfer or invoice: Stripe only (terms).

## Test Centre (testing a package yourself)
Owner area > **Test Centre**. Only you can open it (password and two-step code). Customers never see it or its prices.
- First time: **Create the test business** (no password; its emails go to your address with +cgtest).
- **Open the customer journey**: you are now the test business on the customer pages (a band says so). Buy a package: it costs **£1** (Monitor: £1 a month or a year). Pay on Stripe's page with your own card. **Return to owner area** brings you back without signing in.
- Each package shows its steps from the records: payment confirmed, entitlement or refresh, assessment sent, report released, refund confirmed, and for Monitor "set not to renew" and "ended". A step is ticked only when its record exists.
- Refund each test with its button (Monitor: **Refund in full and end**). A new test of the same package waits until the last one is refunded.
- Test payments are marked **Test** under Payments, kept in the records, and left out of revenue and customer figures. Stripe keeps about 21p per £1 test.
- **Allow another Free Health Check** starts the test business's free allowance again (customers are not affected).

## Quoted work (consultancy, Quarterly Stock Review by quotation)

1. **The enquiry:** the customer enquires (contact page or portal). It appears in **Requests**.
2. **The quote:** **Customers** → the business → **Quotes** → enter the work, the amount and how long the quote is valid.
3. **Payment:** the customer accepts it in the portal and pays the exact amount through Stripe. The quote is marked paid, and you are emailed.
4. **A change of mind:** a quote can be withdrawn until it is paid.

## Prices

- **Prices** holds what customers see. Change a price only by deciding to; the website and portal follow at once.
- **The live Stripe price links:** each service has its live Stripe price linked there. A link is refused if the Stripe price's amount, currency, interval or status does not match.

## Customer questions and complaints

- **Replies:** reply from your own email, within two working days.
- **Investigating:** for a report problem, check the case's audit trail (**Audit**) before answering.
- **Refunds:** follow the refund rules above. Statutory rights are always preserved.

## Data requests (UK GDPR)

- **"What do you hold about me?":** answer within one month. **Customers** → the business shows the account, its cases and files; **Audit** shows every access.
- **"Delete my data":**
  - **Retention** → the case → delete the data files. The customer sees a deletion record.
  - Tell them in writing when it was done, and that recovery copies may hold it for up to **7 days** (point-in-time recovery) and **90 days** (encrypted backups), as the terms say.
  - Reports and work records are kept 12 months after the last service; payment records as UK law requires.
- **Automatic deletion:** data files are deleted 30 days after release automatically (**Retention** shows what is due).

## If something goes wrong

- **The site is down or a new release is broken:** ask Claude to start a rollback, then approve the run. The rollback is started by the line `Request: roll back chain genius` in `platform/ROLLBACK-REQUEST.txt`. It returns the live Worker to its previous version; the database is not changed.
- **Payments look wrong** (paid but no access, or charged twice): don't refund in a hurry.
  - Check **Payments** and Stripe's dashboard first: Stripe events are recorded once each, so a repeated notice cannot double-grant.
  - Then refund through **Payments** if a customer really paid twice.
- **Data lost or damaged:**
  - The database can be restored to any point in the last **7 days** (Cloudflare point-in-time recovery). Monthly encrypted backups go back **90 days**.
  - A live restore is done by hand and needs a technical session (Claude): see `BACKUPS.md`.
  - Every backup is restore-tested automatically, so the copies are known to work.
- **Suspected security incident** (a lost phone, a strange sign-in, a leaked password or key):
  1. **Secure your accounts:** change the owner password, and check two-step sign-in on GitHub, Cloudflare, Stripe and Google.
  2. **Rotate the credentials involved:** Cloudflare token, Stripe key, Gmail app password (the same steps as the 26 Dec token rotation).
  3. **Look at Audit** for unexpected access.
  4. **If customer personal data may have been exposed:** UK GDPR requires reporting a personal-data breach to the **ICO within 72 hours** of becoming aware of it, unless it is unlikely to put people at risk, and telling affected customers without delay when the risk is high. Take professional advice if unsure.

## Monthly

- **Backup:** it runs on the 1st at 02:23 UTC. A failure emails you through a GitHub issue. Nothing to do when it succeeds.
- **Spot-check:** glance at **Payments** totals against Stripe's dashboard.
