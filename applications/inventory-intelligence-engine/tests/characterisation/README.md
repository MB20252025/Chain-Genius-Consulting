# Characterisation tests

Tests in this folder record what the engine **currently does**, including known defects. A passing characterisation test means the recorded behaviour **has not changed**. It does **not** mean the behaviour is correct or approved. Approved future behaviour is set by the owner's decisions (see `../../M1-DESIGN.md`, "Decisions") and changes only through separately authorised commits.

Each recorded defect carries a `TODO(<id>, <commit or stage>)` comment naming the commit or stage intended to change it. A commit that changes the behaviour must, in the same commit, change the matching assertion and its line in `../checksums.txt`, so the diff shows the behaviour change next to the code change.

## characterisation-lead-time-fallbacks.js (added in M1 pre-tag Commit 3, 12 Nov 2026)

Run from `tests/`: `NODE_PATH=<pinned test packages> node characterisation/characterisation-lead-time-fallbacks.js`. The last line is `characterisation-lead-time: N passed, M failed` (28 assertions). The test is registered in `../accepted-results.json` (fast and full tiers; the full tier runs it in five time zones) with a `note` marking it as CHARACTERISATION. The test file is protected by `../checksums.txt`; this README is not.

It builds a small synthetic workbook in memory (fixed values, no random numbers, UTC dates), runs `CGEngine.runEngine()` with default settings and records lead-time results for six purchased materials:

| Case | Situation | Recorded current result | Status |
| --- | --- | --- | --- |
| H1 | Purchase-order history only: 6 POs promised 20 d, received 26 d | 26 d = purchase-order history only; the supplier's 6 d average lateness is still reported on the supplier but no longer added; label "Calculated (supplier PO history)" | **Corrected in Commit 4** (`893e9a9`; it was 32 d, the lateness counted twice). `CORRECTED(H1, Commit 4)` |
| H2 | Supplier standard 20 d, same 6 late POs | 26 d = 20 d + 6 d lateness | Control case: not a double count; Commit 4 must not change it |
| H3 | Purchase-order history: one PO, 40 d | 40 d, labelled "Calculated", spread 0, `enough` false | **Known defect** (small sample). `TODO(small samples, Stage 4)` |
| H4 | Purchase-order history: two POs, 10 d and 50 d | 30 d, labelled "Calculated", spread 20, `enough` false | **Known defect** (small sample). `TODO(small samples, Stage 4)` |
| H5 | Purchase-order history: 6 POs delivered 5 d early | 25 d; lateness floored at 0 | Current behaviour; no change planned (lateness rule open, decision A4) |
| F7 | No stated lead time, no supplier standard, no POs | 7 d production default, "Assumed (default setting)" | **Known limitation** (7-day fallback). `TODO(7-day fallback, decision A1)` |

H1 was recorded as a defect (32 d) in Commit 3 and corrected in Commit 4 (`893e9a9`). The TODO was deliberate: it recorded the defect state for exactly one commit, so the fix's diff shows the change. The committed assertions now expect H1 = 26 d and pass. The other lead-time limitations remain open: small samples (H3, H4), the 7-day fallback (F7) and decisions A1–A4 in `../../M1-DESIGN.md`.

**Case numbering.** The numbering follows the evidence from the H1 assessment (synthetic workbook `h-cases`, cases H1–H5). The original Commit 3 brief referred to "H5 small-sample variance"; that does not match the evidence: the small-sample cases are H3 and H4, while H5 is the early-delivery case. F7 is the seven-day fallback case.

## Known risks

- No baseline tag may be moved between Commit 3 and Commit 4. The guard would then treat Commit 3's checksum line as approved, and Commit 4's corrected checksum line would fail it.
- The runner (`run-all.sh`) shows this test as an ordinary `PASS`. Its characterisation status is carried by its name, its `note` in `accepted-results.json`, its output, this README and `V07-TEST-RECORD.md`.
- This test loads engine files via indirect eval; if a future refactor adds browser-only globals at load time, the test's loader must be revised.


## LT-1 (owner approval 6 Dec 2026; integration approved 7 Dec 2026)

H1, H2 and H5 each have 6 deliveries in the 12 months before the snapshot, so with LT-1 on (setting `ltMat` = 1, the default) the material's own mean order-to-receipt time is used. The lead-time values are unchanged (26 d, 26 d, 25 d); only the label changes to "Calculated (material delivery history)". The three label assertions are marked `CHANGED(LT-1)` with the previous label kept in a comment. With `ltMat` = 0 the previous labels return (tested in `tests/test-lt1-leadtime.js`).
