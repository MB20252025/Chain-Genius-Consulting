# Fading, stage 1 (the suspected state): proposed specification and acceptance tests (29 Nov 2026)

**Status: proposal for approval. Nothing is implemented.** The design direction was approved by the owner on 29 Nov 2026
(item 4); implementation needs this specification and its tests to be approved first.

All evidence is synthetic, from analysis tools that change no production code. Not tested on real data or on a phone.

**The required statement for the current Fading A1 results:**

> "The current Fading A1 results measure policy behaviour on false-positive intermittent/lumpy products, not genuine fading
> products. They are therefore not evidence of Fading performance and must be labelled invalid, rather than simply not met."

## 1. Classification rules (stage 1)

| Rule | Proposal |
|---|---|
| **S1. Entering "suspected fading"** | Exactly today's detection, unchanged (`CGProfile.profile`, `js/forecasting.js` lines 161–167). Either the trailing recorded zeros are at least max(5, 4 × the ADI before the run) after at least 4 demand months in the window, or the last 6 recorded months average at most 25% of the median month in the 18 before. The profile segment stays "Fading" for reporting, but **every policy decision uses the suspected state below.** |
| **S2. Leaving "suspected"** | Automatic, as soon as the detection no longer holds: for example, demand returns. No owner action is needed. |
| **S3. No confirmed state in stage 1** | Deferred, as instructed. Nothing in stage 1 can conclude that a product has faded. No customer input and no new data column are used. |

## 2. Policy behaviour of a suspected product

| Rule | Proposal |
|---|---|
| **P1. Policy** | The **Occasional policy** (the bootstrap, empirical and demand-served rules), with the product's own history and the approved forecast as its rate. |
| **P2. Never a zero buffer** | The reorder point is the larger of the Occasional-policy reorder point and the approved method's reorder point. So a suspected product never gets less protection than the business has today. If both are 0 (no demand at all in the last 24 months), the product is reported as "no recent demand", never "faded". |
| **P3. Reorder suggestions** | Normal suggestions continue, at the P2 reorder point. **No "no reorder" suggestion in stage 1.** |
| **P4. Intermittent and lumpy products** | By P1 and P2, a suspected intermittent or lumpy product gets exactly what it would get without the flag (the Occasional policy), and never less than the approved method. |

## 3. Review flag and cadence

| Rule | Proposal |
|---|---|
| **R1. Flag** | "Demand may be fading: *n* months with no sales after regular demand (or: sales down to *x*% of the typical month). Still stocked as an occasional seller; please review whether to keep stocking it." This is shown on the product's evidence card and in a review list. It is **advisory only.** |
| **R2. When it appears** | At detection. The study shows detection happens **5–6 months into a genuine fade** (85–90% at 5 months, 100% from 6). It is never shown after only 3 months. |
| **R3. Repeat** | The flag stays while the product is suspected, with the count of months updated at each upload. After 6 consecutive suspected uploads, the text adds: "Long period without sales: consider confirming whether this product is discontinued." This is still advisory, with no change of policy. |
| **R4. History** | The flag is recorded in forecast-history snapshots as part of the profile (rule 10 of the history specification: evaluations are grouped by the segment recorded in the snapshot). |

## 4. Evidence so far

Measured, 3 seeds: `tools/fading-detection-study.js`, `tools/fading-confirmation-study.js` →
`fading-confirmation-study-output.json`. Counts are product-cuts (each product classified at months 24–35).

| Group (per seed) | Product-cuts | Suspected | Occasional reorder point **lower** than own-segment | Occasional reorder point higher than today's Fading reorder point | Occasional reorder point = 0 |
|---|---|---|---|---|---|
| Genuine fades (library, 40) | 480 | 218–223 | 46–57 | **all 218–223** | 0 |
| Long genuine fades (built, 80) | 960 | 670–689 | 95–121 | 659–687 | 0 |
| Intermittent (40) | 480 | 5–11 | **0** | **all** | 0 |
| Lumpy (40) | 480 | 1–2 | **0** | **all** | 0 |
| Long gap then returning demand (built, 80) | 560 | 425–427 | 32–33 | 421–427 | 0 |

**Reading:**
- **Intermittent and lumpy products are never less protected** (P4): the Occasional reorder point equals their own-segment
  reorder point in every case. **Today's zero-buffer harm on them is removed**: every suspected intermittent or lumpy
  product-cut gets a higher reorder point than today's Fading policy.
- **For regular products that go quiet** (genuine fades and gap-return series), the Occasional policy is lower than their
  own-segment policy in about 10–25% of suspected cases. **That is why P2 adds the approved-method floor.** The floor's effect
  on stock and excess is not yet measured (test T4).

## 5. Evidence-only confirmation (investigated, not accepted)

Candidates were tested against genuine fades, long genuine fades, intermittent products, lumpy products, and gaps followed by
returning demand. Product-cuts confirmed, per seed:

| Candidate | Genuine fades (8–11 months long) | Long fades, at 12+ months of fade (564 cuts) | Intermittent (480) | Lumpy (480) | **Gap-return non-fades (560): false confirmations** |
|---|---|---|---|---|---|
| Z9: trailing zeros ≥ max(9, 3 × longest earlier zero run) | 33–43 | 374 (from 9 months) | 2–4 | 0 | **240** |
| Z12: the same with 12 | 0 | 280 | 0–2 | 0 | **100** |
| Z15: the same with 15 | 0 | 160 | 0–2 | 0 | **20** |
| K9: collapse sustained for 9+ uploads | 0 | 164–174 | 0 | 0 | **63–64** |

**Finding.** Every evidence-only rule falsely confirms gaps at least as long as its threshold. A 12- or 15-month gap followed
by returning demand looks exactly like a fade until the demand returns. Raising the threshold cuts false confirmations, but
confirms real fades later, or never: no library fade is long enough for Z12 or Z15.

**Recommendation:** do **not** adopt any evidence-only rule as confirmation. Show Z12 only as an extra sentence in the review
flag ("12+ months without sales"), with no policy effect. Confirmation stays a human decision, which is deferred.

## 6. Acceptance tests before implementation (proposed; none run under the new design)

| # | Test | Pass condition (proposed) |
|---|---|---|
| T1 | Suspected products on all five groups above, at every cut | no suspected product gets a reorder point or safety stock of 0 while it had demand in the last 24 months; none gets a "no reorder" suggestion |
| T2 | Intermittent and lumpy, flagged or not | reorder point under the suspected state ≥ the reorder point without the flag, and ≥ the approved method's, at every cut (0 exceptions) |
| T3 | A rolling replay that re-profiles every month through months 25–36, including the built long-fade and gap-return series | suspected products serve at least as much demand as the approved method (−2 points at most), per group |
| T4 | The same replay: stock £ and excess £ | genuine fades: excess £ no more than 5% above the approved method's (the suspected state must not add material excess); gap-return: stock-outs no higher than the approved method's |
| T5 | Detection timing | the review flag never appears before 5 recorded zero months (or a 6-month collapse); it appears for at least 95% of genuine fades by 6 months |
| T6 | Approved outputs | Tag-7 against the code: all comparison workbooks identical (shadow only) |
| T7 | Real data, before any switch-over | a customer-supplied list of discontinued products as ground truth; false-suspicion rate per segment reported |

## 7. What needs your approval

1. The stage-1 rules S1–S3, P1–P4 and R1–R4, **in particular P2** (the approved-method floor).
2. The acceptance targets in T3–T5 (the numbers are my proposals).
3. That no evidence-only confirmation rule is adopted (§5), and that Z12 appears only as flag text.
