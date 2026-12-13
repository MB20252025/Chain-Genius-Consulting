# Guide for the two reviewers (13 Dec 2026)

Send this to each reviewer once staging is deployed (STAGING-GUIDE.md). Replace `ADDRESS` with the staging address, for
example `https://chain-genius-portal-staging.NAME.workers.dev`. Everything is fictional: please do not upload real business
data. Time needed: about 30 minutes, on a phone or a computer.

---

**Thank you for reviewing Chain Genius Consulting before it opens to customers.** This is a private test version. Every page
carries a red banner; nothing you do here reaches a real business.

## 1. The website (10 minutes)

Open `ADDRESS/site/`. Read it as a small UK business owner who carries stock (a shop, a wholesaler or a small manufacturer).

- After the home page, could you say in one sentence what Chain Genius does and for whom?
- Is anything unclear, over-claimed or off-putting? Would you trust it?
- Pages worth a look: Home, How it works, Packages, Examples, FAQ, Data protection.
- Prices are not shown yet: that is deliberate.

## 2. The customer portal (15 minutes)

1. Open `ADDRESS` and **Register** a made-up business (any name; an email address you can read; tick "I will use fictional
   test data only"). Your confirmation email will not arrive by itself in this test: tell me and I will send you the link.
2. Signed in, choose an **example business**, for example **Hilltop Garden Centre**. It opens as its own assessment with
   fictional files already prepared.
3. Follow the steps: check the column matching, then **prepare the report**. SCIE analyses the data automatically. It can take
   up to about 10 minutes, because reports are built by a browser in the cloud.
4. Open the report (PDF). Look at the first page and the "what next" section.
5. Optional: try a second example, such as **Little Lane Gifts** (thin data). Its report is not released automatically: it waits
   for the consultant's review, or asks for more data, with the reasons shown. That is intended.

## 3. Your feedback (5 minutes)

Reply with short answers; bullet points are fine:

1. In one sentence, what does Chain Genius do?
2. The three things that most need changing, in order.
3. Anything that confused you, with the page or step.
4. The report: useful, believable, too long or too technical?
5. Would a business like yours pay for this? What would you expect it to cost?
6. Anything broken (and, if you can, a screenshot).

---

## For Benn: what the reviewers can and cannot see

- They see the website preview (`/site/`, staging only, not indexed by search engines) and the customer portal as a customer.
- They cannot see SCIE itself, the admin area or anyone else's assessments (tested: customer separation).
- Their registration emails wait in **Admin › Outbox** (no email service on Free): open each one there and send the reviewer
  the link, or copy it into a message.
- A report that exceeds Workers Free's processing limit is retried, then shown as failed to you; you can upload the PDF by
  hand (STAGING-GUIDE.md, "What Free cannot prove in advance"). Check Admin after the first build, before inviting both.
