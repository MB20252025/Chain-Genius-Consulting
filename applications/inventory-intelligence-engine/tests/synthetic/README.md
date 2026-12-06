# Track S synthetic generator (GS2-1 to GS2-5)

Approved by the owner on 5 Dec 2026 (GS1 catalogue, decisions D-G1 to D-G7; GS2-1 to GS2-5).
**Simulated data only.** Nothing here is evidence about real businesses. Results on development or dummy data are never synthetic
validation (SV). The existing Stage 3C library generator (`tests/stage3c/`) is not used or changed.

## What each part does

| Part | File | Purpose |
|---|---|---|
| Seeded random numbers | `lib/rng.js` | Named, independent streams: the same seed always gives the same numbers, whatever order things are built in |
| Catalogue | `lib/catalogue.js` | Wave 1 families, approved ranges, New / Variant status after the GS1 audit |
| Validator | `lib/validate.js` | Refuses unknown fields and families, Wave 2 families and every out-of-range value; lists the SV-eligible families of a held-out definition |
| Business simulator | `lib/simulate.js` | Runs a simulated manufacturer day by day for 48 months (closed loop): demand, sales and lost sales, production with true scrap and material blocking, purchasing with true supplier behaviour |
| Order-by oracle | `lib/oracle.js` | True order-by date T95 from 1,000 joint futures (catalogue section 8, D-G4), realised run-out, lost-sales value |
| Writers | `lib/write.js` | Workbook in the existing upload format, truth file, manifest |
| Generator | `generate.js` | Definition in, three files out; byte-identical for identical inputs |
| Held-out register and loader | `lib/heldout.js`, `heldout-cli.js`, `heldout/register.json` | Lodge, freeze, open, use, retire; refuses mismatched hashes, reused batches and early freezes |
| Phone hash page | `tools/hash.html` | Works offline, sends nothing; shows a file's SHA-256 |
| Author pack | `template/definition-template.json`, `template/ranges.json`, `template/README-for-authors.md` | What ChatGPT (or the owner) uses to write held-out batches |
| Dry run | `dryrun.js`, `dryrun/DRYRUN-DUMMY-record.json` | A DUMMY batch through the whole procedure; never evidence |
| Oracle checks | `ORACLE-CHECKS.md` | Ten items, fast method against an independent brute force |
| Quality tests | `tests/*.test.js`, `run.js` | GS2-5 criteria 1-7 and 9 |
| Large-sample and DM4 drift tests | `tests/largesample.test.js`, `tests/dm4drift.test.js`, `tests/stats.js` | GS2-5 corrections (stage 1 self-review, 5 Dec 2026): exact expected values, New/Variant roles, three outcomes, shared error budget |
| Revised fidelity test (FID-1R) | `tests/fidelity.test.js`, `tests/fidelity-lib.js`, `tests/exact.js`, `template/example-fidelity-suppliers.json` | GS2-5 criterion 3 with exact item rules, group tests and a calculated family-wide bound (5 Dec 2026) |
| FID-1R evidence tools | `tools/check-exact.js`, `tools/fid-sweep.js`, `tools/mutation.js`, `tools/mutate-preload.js`, `tools/fidelity-original.test.js` | Independent checks of the statistics, false-failure sweeps, mutation tests; the original fidelity test kept for comparison only |
| False-failure sweep | `tools/seed-sweep.js` | Runs the statistical tests at many other seeds to estimate false failures; never changes an acceptance result |
| Test definitions | `template/example-*.json` | Used by the tests only, in memory or temporary folders. Not Wave 1 development data (GS2-6 is not approved) |

## Commands

```
NODE_PATH=<pinned test packages> node tests/synthetic/run.js            # all quality tests (about 10 minutes)
NODE_PATH=<pinned test packages> node tests/synthetic/run.js --quick    # without the 5-minute scale test
node tests/synthetic/generate.js <definition.json> <output folder>
node tests/synthetic/heldout-cli.js <register.json> status|lodge|freeze|open|use|retire ...
NODE_PATH=<pinned test packages> node tests/synthetic/tools/seed-sweep.js <output folder outside the repository>
```

## Implementation choices where the catalogue left a value open (IMPL)

- **DM2 noise** CV 0.05-0.25; damping factor 0.80-0.95 per month.
- **DM3 noise** CV 0.05-0.15, and CV at most 0.75 x amplitude, so the seasonal pattern is identifiable.
- **DM4 probabilities:** 0.125-0.76 per month = average gap 1.32-8 months; size CV 0.32-1.22 = squared variability 0.1-1.5. The future continues at the end probability.
- **DM10:** the business keeps finished-goods reorder points at 20-60% of need.
- **DM11:** a common lognormal driver (CV 0.2-0.4) replaces the product's own noise.
- **Group and material fields:** production lead 2-15 days; reorder factor 0.6-1.5; 1-6 materials per product; material cost 0.5-50 GBP.
- **The business's settings:** written safety stock never exceeds the reorder point. Materials are in kg, so fractional BOM quantities are normal.
- **Oracle for products:** a new "order" is a production order released today (lead = 1 day + production duration). Materials are assumed not to block the product's own futures; material problems are scored on the materials.
- **Oracle for materials:** requirement = the parents' production starts (the business's own finished-goods policy continued in each future, materials not limiting) x quantity x (1 + true scrap).

## Known limits

- DM1 "level-dependent noise" is not built; DM1's new part is negative-binomial noise only.
- Distributor (PM9) and mixed make-or-buy (PM10) businesses are Wave 2.
- SP8 makes promises shorter than the real lead time. Whether an open order is overdue at the snapshot depends on how many are open.
- Material lost-sales values re-run the whole simulation once per material: fine for small and medium scenarios, slow for large ones.
- The scale scenario's truth has no oracle (`oracle: false` is allowed only above 1,000 products).

## Statistical acceptance rules (stage 1 self-review, 5 Dec 2026)

- **Roles.** A large-sample check is an acceptance check only for a New family or the genuinely new part of a Narrowed family
  (status read from `lib/catalogue.js`). Checks on Variant families and on the existing part of Narrowed families are
  diagnostic: reported, investigated if flagged, never deciding acceptance.
- **Three outcomes.** PASS; FAIL (beyond 4 standard errors of the exact value a correct generator gives); INSUFFICIENT EVIDENCE
  (within 4 SE, but the check could not have detected an error of the size it targets). INSUFFICIENT is not a pass.
- **Error budget.** Each statistical acceptance check allows a false-failure chance of 6.3e-5 (4 SE, two-sided); the DM4
  failure-count rule allows 0.001. The suite asserts that the total, a Bonferroni bound for a correct generator, is at most 1%.
- **DM4 drift.** Strong drifts (0.125-0.20 to 0.70-0.76) are tested product by product (exact pass probability >= 0.99 each;
  >= 95% must pass; failures within the exact Poisson-binomial 0.1% bound; magnitude within 4 SE). Moderate and weak drifts are
  judged only in aggregate. The GS1 catalogue, the DM4 new-part threshold and the 95% rule are unchanged.
- **New-part test corrected.** The validator now requires every product a group can produce to be in a Narrowed family's new
  part; the GS2-3 version tested only the low ends of the ranges and could overstate SV eligibility.
- **Fixed seeds, no reruns.** The sweep exists only to measure the false-failure rate.

## FID-1R: revised fidelity test (5 Dec 2026)

The 95% rule of GS2-5 criterion 3 is unchanged; so are the catalogue and `template/example-fidelity.json`. What changed:

- **Supplier families** are measured in a separate scenario, `template/example-fidelity-suppliers.json`: 20 suppliers per family
  (SP4: 10 rising, 10 falling), 6-7 materials each, all inside the approved ranges. In the old scenario 20 suppliers per family
  would have left 40 suppliers with no materials.
- **Exact item rules.** Each item's acceptance region comes from the exact distribution of its statistic under a correct
  generator (`tests/exact.js`): DM1 months more than one CV from the level (binomial; the generator's negative binomial by a
  closed-form mixture plus a Simpson integral); DM2 likelihood-ratio statistic against the alternative path (no trend before
  the change; no change, or for piecewise trends no trend, after it), exactly normal apart from rounding, which is bounded, so
  the false-failure bound is rigorous; DM3 seasonal score (exact weighted sum); DM4 months with demand and months with large demand
  (Poisson-binomial); DM11 agreeing product pairs per group (quadrature over the common driver, then exact convolution);
  SP1/SP2/SP5 sum of the first 8 lead times of each material (exact convolution); SP6 short deliveries and SP8 late
  deliveries (binomial / Poisson-binomial). The first 8 orders of each material are a fixed index set, so their draws are
  independent whatever the simulation did.
- **Individual or group.** An item is tested individually only if, judged from its parameters before its data are looked at,
  its own data can tell the behaviour from its absence. Others are judged together. SP3 (late tail) and SP4 (drift) are
  always judged together, with Freedman's martingale inequality (valid under any dependence on the past). A group that cannot
  tell the behaviour from its absence leaves its items **unverified**.
- **Insufficient evidence** (no data, or unverified) is a separate outcome, never a pass. A family with more than 10% of its
  items in that state is INSUFFICIENT EVIDENCE.
- **Staggering defect fixed in the measurement.** A split order's one-week promise offset is no longer counted as lateness.
- **Family-wide guarantee.** Each family's false-failure probability is calculated: exactly (Poisson-binomial) where no item can
  lack data, otherwise by the union bound over its items, plus each group test's alpha. Families are combined by the union
  bound, which needs no independence. The test asserts the total is at most 1%.

## FID-1R final review (5 Dec 2026)

- **DM2 cut-off allowance.** A demand draw cut off at zero is now handled by a tighter rigorous bound: the limit widens by
  the largest single-month weight (about 0.2 SD) and the false-failure figure adds only P(two or more cut-offs) plus
  P(a cut-off draw more than one SD below zero), instead of the full cut-off probability. The worst calculated per-seed DM2
  figure fell from 0.62% to about 0.02%.
- **Supplier spread.** SP1, SP2 and SP5 items also check the spread of lead times: the number of leads outside the band
  holding at least 80% of one lead's exact distribution (exact binomial). This is a new element of these item rules, within
  the approved definitions (statedDays, spread), and is identified for the owner's review.
- **Decision rule in one place.** `decide()` in `tests/fidelity-lib.js`, unit-tested by `tests/fidelity-states.test.js`.
  Insufficient evidence never adds to a pass; a family with nothing verified is INSUFFICIENT EVIDENCE, not a vacuous pass.
- **Oracle check.** `tests/oracle.test.js` compares the 12-month future demand total with its exact expectation at 4
  standard errors (was: one month against a fixed 5%, about 1.2% false failures for high-CV products).
- **Comparison with the approved original.** The approved GS2-5 fidelity test is run byte-identical from the GS2-5 backup,
  outside the repository, with its seed injected by a preload; `tools/fidelity-original.test.js` is a comparison copy whose
  results match it family by family.
