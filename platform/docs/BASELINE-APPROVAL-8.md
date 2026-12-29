# Platform test baseline 8: proposed for the owner's approval (29 Dec 2026)

| | Suites | Checks |
| --- | --- | --- |
| Baseline 7 (tag `platform-tests-approved-7`) | 37 | 912 |
| report.test.mjs 71 → 74 (+3) | – | +3 |
| **Proposed baseline 8 (tag `platform-tests-approved-8`, on the commit that names it)** | **37** | **915** |

## The 3 added checks (customer results pages, owner decision 29 Dec 2026)

| Check | What it verifies |
| --- | --- |
| RS1 | Before the owner releases a report, the customer cannot open its results pages |
| RS2 | After release, a real build's results pages carry the overview, the findings in the report's order, a forecast with its range for each product, and what to reorder |
| RS3 | Another business cannot open them; a free Health Check is sent the Overview only, with the other four pages locked and none of their data |

## 1 changed expectation (same check, same strictness)

| Check | Change |
| --- | --- |
| SV3 (services) | The owner's price list now has 13 "what each includes" rows, not 12: "Results pages in the portal (charts and forecasts)" was added to the one catalogue definition (`src/lib/catalog.js` FEATURES), which also writes the Packages page comparison. The check still requires the exact number. |

No check was removed or weakened. No other suite's count changed. Full local run: 37 suites, 915 passed, 0 failed (services re-run after the SV3 change).
Until the owner creates the tag, the guard shows every suite as PENDING.
