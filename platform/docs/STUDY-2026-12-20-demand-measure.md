# Study: a more responsive demand measure for excess stock (20 Dec 2026)

**Question.** SCIE classes stock as excess when it would last more than 90 days at the 12-month average daily sales. For a
product whose sales have risen, the 12-month average is stale, so cover and the excess value may be overstated. Would a more
responsive measure judge excess better?

**Method.** The class is only as good as the demand rate behind it, so each measure was judged on how well it predicts the next
3 months' sales (rolling cut-offs over each product's own history, 4 cut-offs per product). Candidates, all one-sided (they can
only raise the rate, so they can only take products out of excess, never add new excess claims):
- the last 3 months' average when each of them beat the 12-month average and the average is at least 1.2x, and the same months
  last year did not rise as much (not seasonal);
- half-way between that and the 12-month average;
- the higher of the 6-month and 12-month averages;
- the first rule, only where 2 full years before the cut-off allow the season check.

Script: `platform/scripts/study-demand-measure.mjs` (prints figures only, no codes or names).

**Results** (average error against the next 3 months' actual sales, where the candidate would change the rate):

| Data | Cases | 12-month average | 3-month rule | Half-way | 6-month |
|---|---|---|---|---|---|
| Owner's 17 Dec workbook (real) | 16 | 19% | 54% | 32% | 26% |
| Builders' merchant (example) | 165 | 13% | 27% | 16% | 20% |
| Garden centre (example) | 55 | 18% | 41% | 25% | 31% |
| Manufacturer (example) | 2 | 4% | 15% | 5% | 2% |

Across all products the measures were equal or the responsive ones slightly worse. The season-checked rule never applied, because
these histories are 24 months long (a cut-off with a full prior year needs 27 months or more). On the owner's latest data, no
product would leave excess under any candidate.

**Conclusion.** Keep the approved 12-month calculation. Short rises mostly faded or were seasonal, so reacting to them made the
demand rate, and therefore the excess class, less accurate. Instead, the "Sales are rising" finding now shows, for a rising
product classed as excess, how many days of stock it holds at the recent rate, and says why the class is kept.

**Revisit** when customers supply 3 or more years of sales: the season-checked rule can then be tested properly.
