# Roadmap amendment A2: missing months after the last recorded row

**Status:** approved by the owner on 30 Nov 2026 (Round 8, item 1: "Finalise A2 and H1 as separate amendments. Preserve
original historical documents."). This amendment version is `A2`. It follows the precedent of `ROADMAP-AMENDMENT-A1.md`:
- `ROADMAP.md` stays frozen and **unchanged** (SHA-256 `d03cebbc…`, as in `CHECKSUMS.sha256`);
- the frozen wording is kept as the historical record.

The draft this was finalised from is kept at `phase2/proposals/ROADMAP-AMENDMENT-A2-DRAFT.md`. The changes from the draft are
this status paragraph, the approval date in the source and reading lines, and the closing section.

**Source of the change:** the owner's Round 6 instruction of 30 Nov 2026, "Resolve the blank-month conflict", item 1. The corrected
rule was "approved in principle" in Round 7, decision 1, and approved in Round 8.

## The three cases (definitions used everywhere in SCIE)

| Case | What the workbook shows | Meaning | Where it can count as zero |
|---|---|---|---|
| **1. Genuine zero demand** | a row for the product and month, with `Units_Sold` = 0 | zero sales | always: it is recorded data |
| **2. Missing between recorded rows** | no usable value for a month after the product's first recorded month and **before its last recorded month** | **unknown** | only where the customer has deliberately answered "blanks mean zero" (in general or for that product). Until Phase 4 this applies only to the shadow demand profiles and forecast-history scoring; approved calculations keep it unknown. |
| **3. Missing after the last recorded row** | no usable value for any month after the product's last recorded month, up to the workbook's last month | **unknown, under every answer** | **never**. It is not zero demand, cannot mark a product Fading, is not scored in forecast history, and is shown in the missing-data review with the number of consecutive months. When rows arrive again, those months become case 2. |

Months before a product's first recorded month are outside its profile window, as frozen. An excluded duplicate month is data that
arrived and was excluded: it is never zero (as frozen), and it ends a case-3 run.

## Amended readings of the frozen text

Each row quotes the frozen text exactly. The frozen text stays in `ROADMAP.md`; the A2 reading applies from 30 Nov 2026.

| Frozen `ROADMAP.md` | Frozen text (historical baseline) | A2 reading |
|---|---|---|
| line 15, principles | "**Missing data never silently becomes zero.** A blank month is unknown unless the customer says blanks mean zero (rule in section 2, Phase 1 D); even then, approved calculations keep treating it as unknown until Phase 4." | "**Missing data never silently becomes zero.** A blank month is unknown. A blank month between a product's recorded months may be treated as zero only where the customer has deliberately said blanks mean zero (section 2, Phase 1 D); months after a product's last recorded month are always unknown, whatever the answer. Approved calculations keep treating every blank month as unknown until Phase 4." |
| line 44, Phase 1 D | "D. Blank months: detect, ask the customer whether blanks mean zero sales, apply the answer per customer with per-product overrides, record it. In Phase 1–3 the answer affects demand profiles (shadow) only." | "D. Blank months: detect, ask the customer whether blanks **between recorded months** mean zero sales, apply the answer per customer with per-product overrides, record it. In Phase 1–3 the answer affects demand profiles (shadow) and forecast-history scoring only. Months after a product's last recorded month are not covered by the answer: they stay unknown and are reported in the missing-data review (Stage 3C Phase 2, owner decision 4 of Round 5)." |
| line 53, profile formulas | "…under a "blanks mean zero" answer a blank in the window counts as 0 for profiles only)." | "…under a "blanks mean zero" answer a blank in the window **before the product's last recorded month** counts as 0 for profiles only; a blank after it never does)." |
| line 213, decision 5 | "Blank months: ask the customer; apply per customer with per-product overrides; never converted automatically." | unchanged, with the note "(A2: the answer covers blank months between recorded months only)". |

## What A2 does not change

- No approved calculation and no approved result. The approved engine treated every blank month as unknown before A2 and still does.
- The Phase 2 criteria, A1, and every historical evaluation output (they are kept).
- The blank-month question, overrides and storage format.

## Historical results affected (kept, not rewritten)

**`fading-stage1/impl-t5-detection.json`, case M4.** This synthetic case was recorded under the earlier reading: 2 trailing blanks
counted as zero gave a Fading result. It is kept unchanged. The Round 6 rerun (`fading-stage1/round6/impl-t5-detection-round6.json`)
records the A2 result (Fast & steady), and adds case M4b (the same blanks between recorded months: Fading under the answer).

**No approved output, golden snapshot or Tag-8 baseline depended on the earlier reading.** T6: 25/25 identical to Tag-7.

## Companion amendment

`FORECAST_HISTORY_SPEC-AMENDMENT-H1.md` (the same date), for forecast-history scoring.
