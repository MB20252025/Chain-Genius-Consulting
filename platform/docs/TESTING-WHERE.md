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
  - whether builds are blocked: a build has met Cloudflare's daily limit and is queued for 00:05 UTC, or a build has been open for
    more than 20 minutes (the scheduled run picks builds up every 15 minutes on staging and reclaims a stuck one after 15);
  - the builds still open, and how long each has been open.
- **Two different 429 answers.** Cloudflare answers 429 both when the day's 10 minutes are used ("Browser time limit exceeded for
  today") and when a new browser is asked for within 20 seconds of the last ("Rate limit exceeded"). Only the first waits for the next
  day. On the second, a build that can wait (an owner rebuild, the scheduled run) tries again after 21 seconds; one started straight
  after submission is queued again for a minute later. Neither uses one of the build's three attempts. Before 1 Jan 2027 both were
  treated as the daily limit, which queued two staging builds until the next day.
- **Stage timings.** Every build records how long each stage took (prepare, analyse, summary, investigations, PDF) with its results,
  so a slow build shows where its browser time went.
- **Long builds go to the scheduled run.** A build started straight after submission has to finish within the 30 seconds Cloudflare
  allows after the response; one that runs longer is cut off silently, holds its place for 15 minutes and costs browser time for
  nothing. On 1 Jan 2027 that happened to every staging Manufacturing Diagnostic (about 10 s locally, about 35 s on staging). Packages
  with materials, and any package whose recent builds took more than 22 seconds or was cut off, now start on the next scheduled run
  instead (production every 5 minutes, staging every 15), which has no such limit. Short builds still start at once.
- **Preflight.** The staging checks read the budget before building anything:
  - **Journey:** it builds three reports and is the most important check, so it runs whole or is deferred whole, before anything is
    created.
  - **Demo seed:** everything that needs no build always runs (sign-ins, package pages, isolation, vouchers, expiry, the
    restricted-information scan). Each build runs only if today's budget covers it, most important first: requested rebuilds, then
    the fresh journeys for the Health Check, Stock Diagnostic, Manufacturing Diagnostic, Quarterly Stock Review and, last, the
    two-build Monitor.
- **Deferred, not failed.** A check that cannot build today is reported as `DEFERRED` (neither a pass nor a failure) and runs after
  the reset. If builds become blocked mid-run, the wait stops within a minute or two instead of holding the run for up to two hours;
  the journey stops whole as `DEFERRED` and the demo seed carries on with everything that needs no build.
- **No overlapping runs.** Staging runs and deploys each queue behind one another (GitHub concurrency groups), so two runs never
  compete for the same allowance.
- **Early handover.** The demo seed hands over the guests' new passwords (after S1) and vouchers (after S5) at once, encrypted, so a
  stopped run never leaves credentials nobody holds.
- **Nothing is weakened.** Every check still runs; only the timing of build-dependent staging checks changes.
