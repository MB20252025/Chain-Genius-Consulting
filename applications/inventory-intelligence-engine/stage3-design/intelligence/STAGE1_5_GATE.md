# Intelligence Network — Stage 1.5 real-data validation gate

Criteria approved by the owner on 5 Dec 2026. The gate runs after Stage 1 and blocks Stage 3 (any Overview panel). It has
**not** been run: running it needs a consented real workbook on the owner's machine.

## Data handling

- The workbook stays on the owner's machine, outside the repository folder. It is never uploaded, committed, emailed or sent.
- `tests/intelligence/gate-counts.js` refuses a workbook or review file inside the repository. Its printed output contains
  counts and pass/fail only, no names or £ values; only that output goes in the gate record.
- The optional review CSV (`--review <file>`) holds real values for the consultant. Keep it off the repository.

## Running it

```
NODE_PATH=<pinned test packages> node tests/intelligence/gate-counts.js <workbook.xlsx> --review <outside-folder>/review.csv
```

Then the consultant fills in the review columns for the top 20.

## Criteria

| # | Criterion | Pass |
|---|---|---|
| G1 | Runs locally, no network use | 0 network requests (browser network tab) |
| G2 | Every finding complete | 100% pass the structure check; missing inputs show "Not assessed", never blank or High |
| G3 | Figures trace | top 20: every date, £ and quantity equals the engine screen it names; 0 mismatches |
| G4 | No double counting | 0 totals adding exposure, PO value or stock value |
| G5 | Accuracy | ≥18 of 20 correct; 0 materially wrong in the top 5 |
| G6 | Clarity | ≥16 of 20 understood without explanation |
| G7 | Usefulness | ≥14 of 20 worth acting on; ≤3 "technically correct but unhelpful", each with a reason code |
| G8 | Actions | ≥17 of 20 sensible |
| G9 | Honesty | 0 findings claiming more than the evidence supports |
| G10 | Repeatable | identical ids and order on two runs |
| G11 | Timing flag rate (information) | % of top 20 flagged; above 5% triggers the MRP option B review |

## Results are PASS, FAIL, BLOCKED or REDUCED

- **REDUCED**: for example only one workbook, or no open production orders (the engine then simulates orders and
  production-order behaviour is not tested). REDUCED is not PASS.
- **BLOCKED**: no consented workbook available.
- **On failure**: no Overview panel. Each failure is labelled *finder rule*, *wording*, *engine figure* (a separate engine change
  request, never patched in the findings layer) or *data*. After two failed rounds the owner decides whether to re-scope.
