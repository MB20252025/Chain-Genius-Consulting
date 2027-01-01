# Which tests run where (1 January 2027)

**Only one thing uses Cloudflare's browser allowance: building a report PDF on staging.** Workers Free gives 10 browser-minutes a
day, reset at 00:00 UTC. Every automated test runs its browser (Chrome) on the GitHub Actions machine or locally, never on
Cloudflare. A staging check uses the allowance only when it asks staging to build a report.

| Tests | Where they run | Cloudflare browser used |
| --- | --- | --- |
| Engine tests (v0.7: 85 tests, the static rules, calculations, golden results) | GitHub Actions ("v0.7 tests"), and locally with `tests/run-all.sh` | No |
| Platform suites (40 suites, 1,055 checks: security, permissions, package rules, payments in test mode, results and PDF contents, browser journeys and responsive screens) | GitHub Actions ("Platform tests"), against a local copy of the portal (Miniflare) with local Chrome; reports are built by local Chrome | No |
| The three investigation capabilities (100 checks) | Inside the platform suites (`tests/investigations.test.mjs`) | No |
| Portal script syntax (G10) | Platform static suite | No |
| Baseline guards (platform and engine) | GitHub Actions, with the test runs | No |
| Local rehearsals of the staging checks (`seed-local`, full demo seed from clean) | This workspace, local portal and local Chrome | No |
| Website check, deployed files, emails, payments (Stripe test mode), screenshots of staging pages | Staging checks on GitHub Actions; Chrome runs on the GitHub machine | No |
| **Report builds on staging**: the staging journey (3 builds), the demo seed's fresh journeys (up to 6) and requested demonstration rebuilds (1 to 2 each) | Staging Worker | **Yes**: about 30 to 60 s per build |

## The browser budget

- **Today's usage.** The portal works out today's usage from its own build records. Each build opens one browser and closes it when
  it ends, including after a failure. The owner-only route `/api/admin/browser-budget` returns:
  - the time used and left;
  - the number of builds and the average length of a build;
  - whether the allowance is used up (a build has met Cloudflare's daily limit and is queued for 00:05 UTC).
- **Preflight.** The staging checks read the budget before building anything:
  - **Journey:** it builds three reports and is the most important check, so it runs whole or is deferred whole, before anything is
    created.
  - **Demo seed:** everything that needs no build always runs (sign-ins, package pages, isolation, vouchers, expiry, the
    restricted-information scan). Each build runs only if today's budget covers it, most important first: requested rebuilds, then
    the fresh journeys for the Health Check, Stock Diagnostic, Manufacturing Diagnostic, Quarterly Stock Review and, last, the
    two-build Monitor.
- **Deferred, not failed.** A check that cannot build today is reported as `DEFERRED` (neither a pass nor a failure) and runs after
  the reset. If the limit is met mid-run, the wait stops within a minute instead of holding the run for up to two hours.
- **No overlapping runs.** Staging runs and deploys each queue behind one another (GitHub concurrency groups), so two runs never
  compete for the same allowance.
- **Early handover.** The demo seed hands over the guests' new passwords (after S1) and vouchers (after S5) at once, encrypted, so a
  stopped run never leaves credentials nobody holds.
- **Nothing is weakened.** Every check still runs; only the timing of build-dependent staging checks changes.
