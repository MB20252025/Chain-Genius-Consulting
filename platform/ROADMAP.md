# Chain Genius platform: the original commercial roadmap

The owner's twelve items, in his order. Kept intact; only the status column changes as work progresses.
Statuses: **Done** (built, tested and live), **Built** (built and tested, not yet live), **Partly**, **Next**, **Not started**.

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | Customer accounts, login and access permissions | Done | Registration, email verification, terms, two-step sign-in for the owner, forced password change for issued accounts. |
| 2 | Free Health Check versus paid customer access | Done (19 Dec 2026, pending deploy) | The Health Check is now a genuinely short report (SCIE's own overview: headline figures, top findings, highest-risk products, confidence) ending with what the Diagnostic adds. Paid assessments print the full Diagnostic. One free Health Check per business. |
| 3 | Subscription-based permissions and locked/unlocked functionality | Partly | Entitlements decide what can be sent (payment, subscription periods, showcase). The portal shows what the Diagnostic adds over a Health Check. Subscription-specific locked screens are not built. |
| 4 | Secure separation of customer data | Done | Every customer route checks membership; cross-business access is tested (404). |
| 5 | Upgrading a Free Health Check to a paid assessment | Done (19 Dec 2026, pending deploy) | From the released Health Check: comparison, owner price, one tap. A Diagnostic is started with copies of the files and the complete matching (nothing uploaded or matched again); payment at send; release email explains the upgrade; data kept 30 days. |
| 6 | Standard and Premium service structures and feature differences | Partly | Catalog has Standard (automated) and consultant-reviewed services; the feature comparison for Premium is not yet written. |
| 7 | The full customer journey | Partly | Sign-up → upload → matching → send → report → upgrade is complete and tested end to end. Remaining: renewal and subscription journeys. |
| 8 | Pricing and commercial model | Partly | Prices are owner-managed. The model itself is the owner's decision. |
| 9 | Genuine Stripe payment integration (history, failures, refunds, cancellations) | Partly | Built against Stripe test mode; live payments wait for the owner's approval. |
| 10 | Showcase account and realistic demonstration experience | Done (19 Dec 2026) | End-to-end check (tests/showcase.test.mjs): created by the owner, forced password, paid services without payment, first report held for the owner, release and download, Health Check and upgrade, fictional examples, never counted as revenue. |
| 11 | Remaining owner dashboard and customer functionality | Partly | Headings page (19 Dec). |
| 12 | Commercial readiness: privacy, terms, retention, backups, recovery | Partly | Retention (30 days data / 365 days records) and recovery are built. Terms wording on Stripe invoices awaits the owner's approval. |

Planned future capability, not started by the owner's decision (19 Dec 2026): AI-assisted heading matching. First measure what the
improved matching engine achieves without AI. Any design must not send customer data externally or incur charges without an agreed
privacy and cost approach.
