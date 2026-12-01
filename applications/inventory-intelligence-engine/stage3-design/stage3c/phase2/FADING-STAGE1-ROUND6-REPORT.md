# Round 6: resolve the Round 5 issues and prepare real-world validation (30 Nov 2026)

**Owner instruction:** "Round 6 — Resolve Round 5 Issues and Prepare Real-World Validation".
**Governance:**
- Nothing committed, pushed, tagged, merged or deployed.
- `main` untouched; Tag-8 untouched.
- `tests/accepted-results.json`, `tests/checksums.txt` and every protected test are byte-identical to round 4/5.
- Historical results are kept.
- Stage 1 stays shadow-only and outside switch-over.

**Evidence:** synthetic only. **No genuine customer workbook was available; no real-world result is claimed.** **No Android
device test was done.** The browser check used headless Chromium at desktop size and with Pixel 5 emulation.

## 1. What is complete

**1. Blank-month conflict resolved** (`ROUND6-ENGINE.patch`: `js/forecasting.js` +7/−2, `js/engine/engine-api.js` +10/−7,
`js/ui/screens.js` +5/−4).
- **Months after a product's last recorded month are always unknown**, whatever the customer answers. This holds in the demand
  profiles and in forecast-history scoring.
- The "blanks mean zero" answer applies only to blank months **between** recorded months, and only where the customer chose it.
- **Missing data can no longer make a product Fading under any answer.**
- The blank-month question now says this in plain words. The warning wording explains it, including under the "zero" answer.
- Approved calculations are unchanged: T6 is 25/25 identical to Tag-7 in both modes, and the T1–T4 replays are byte-identical.
- **Tests:** `test-stage3c-missing-data.js` now has **163 checks**, passing in UTC, Europe/London, America/Los_Angeles and
  Pacific/Kiritimati. It covers:
  - trailing months under both answers;
  - interior blanks with and without the answer;
  - interior and trailing blanks together;
  - excluded duplicates;
  - never Fading, with a zero control;
  - recovery when data resumes: the warning clears, and only the deliberate answer turns the old gap into zeros;
  - history scoring: a stopped month is `missing`, and is scored 0 only after data resumes and only under the answer.

**2. Registration patch reviewed line by line** (`REGISTRATION-REVIEW.md`).
- The Round 5 patch is now **stale** (144 checks and an old hash) and must not be applied.
- It is replaced by `ROUND6-PROTECTED-PROPOSAL.patch` (§3). **Nothing has been applied.**

**3. T7 readiness check, v3.1: useful without labels** (`t7-evaluate.js --check`; `T7-VALIDATION-FRAMEWORK.md` §9). It reports:
- required and optional columns;
- data problems, including products whose rows stopped;
- a verdict for each signal (`Active_YN`, forecasts, allocations, open orders), with how many quiet and currently suspected
  products carry it;
- whether status history is available;
- a fixed list of what needs the customer.

Example on the Northstar **demo** fixture (synthetic): too short (12 months); `Active_YN` all Y (uninformative); every product
allocated (routine); every production order Complete (empty). The first-customer process is set out in §9.6.

**4. History V2 design** (`HISTORY-V2-DESIGN.md`; not implemented).
- An additive V2: per-snapshot signals, and an append-only log of customer status statements.
- Provenance from V1's fingerprints and hashes, plus who stated each status and when.
- It exports directly to T7's `--status-history` and `--truth` formats.

**5. Switching.** The three-month hold and the delayed entry remain unimplemented.

**6. Browser check** (`tools/round6/browser-nodata-check.js`; screenshots in `fading-stage1/round6/browser/`).
- **It found a real problem, now fixed.** Before the fix, the review note sat in a single non-wrapping cell: at mobile width the
  table was 2,179 px wide in a 369 px box, so only "No d…" was visible (`BEFORE-*.png`). The warning also sat about 1,050 px below
  the top of the preview panel.
- **Fix (presentation only):**
  - the explanation is now two wrapped paragraphs above a 3-column table (product, months missing, last data);
  - the block is the first item in the preview panel (81 px from its top on desktop, 141 px on mobile);
  - on mobile the table fits (369 px), with no sideways scrolling and no page overflow;
  - the full per-product note stays in each row's tooltip.
- **Is it understandable?** The text states the count, asks the customer to check whether rows are still being sent, says "not
  known, never zero", says it does not mark fading or change figures, says it clears when rows return, and (under the "zero"
  answer) that the answer covers only gaps between recorded months.
- **No page errors** at either size.
- **Still true:** on the Safety stock page the preview panel itself starts about 2.5 screens down on mobile, so the warning is
  visible only after scrolling there.

## 2. What remains unsafe or unverified

- **`test-stage3c-profile` (protected) reports 2 failed checks** in the working tree. They encode the superseded rule. They pass
  once `ROUND6-PROTECTED-PROPOSAL.patch` is approved; if not, the engine change should be reverted.
- **Two frozen documents describe the old rule:** `ROADMAP.md` line 53 and `FORECAST_HISTORY_SPEC.md` rule 6. Amendment wording
  is in `REGISTRATION-REVIEW.md` §3. I have not changed them.
- **T5 case M4** (non-protected tool) changed from Fading to Fast & steady, as the new rule requires. Its 2 trailing blanks are no
  longer zeros. I updated the expectation and added M4b (the same blanks between recorded months: Fading under the answer). The
  historical output is kept. The other 20 cases are identical.
- **T4 (a) still FAILs** (Option C). `check-control` still FAILs (Tag-9 not approved).
- **No real customer data:** T7, the commercial figures and the switching results are all synthetic.
- **No Android device test.** The new layout was checked only in headless Chromium.
- The edge case "excluded duplicate month at the end" follows the engine's rule. Blanks before it stay unknown; history scoring
  judges recorded months from the raw history.

## 3. Exact proposed protected-file changes (`ROUND6-PROTECTED-PROPOSAL.patch`, not applied)

| File | Change |
|---|---|
| `tests/test-stage3c-profile.js` (in Tag-8) | line 35: the independent calculation fills only blanks between recorded months. Line 85: hand check now U 23, D 21, blankAsZero 2, trailingMissing 1, ADI 23/21. Count stays 54. |
| `tests/accepted-results.json` | `check-protection` 492 → 493; new entry `stage3c-missing-data` (163, zones two, fast and full); `stage3c-profile` note prefix (count unchanged) |
| `tests/checksums.txt` | `test-stage3c-profile.js` re-hashed (`a860e7f0…` → `45c60c66…`) with a comment; new line `6a524219… tests/test-stage3c-missing-data.js` with a comment |

**Consequence:** `check-control` would list **5** changed Tag-8 lines instead of 4. It is still one FAIL row, and it clears at
Tag-9. Reasons and risks for each line are in `REGISTRATION-REVIEW.md`.

## 4. Test results

| Run | Result |
|---|---|
| `test-stage3c-missing-data` | 163/163 in 4 time zones (not registered) |
| Targeted (working tree) | history 39/39, replay 17/17, shadow 27/27, shadow-phase2 26/26, fading-stage1 31/31, fading-safety 49/49; **profile 52/54** (the 2 checks above) |
| T1–T4 | `run-impl` 30 and 60 days, both opening methods: byte-identical to the recorded outputs |
| T5 | repeat output byte-identical, oracle 84/84; detection 20/21 identical plus M4 changed by the rule; Round 6 set 22/22 |
| T2 identity | `check-impl-vs-v4` byte-identical; `compare-impl-v3` pass |
| T6 | 25/25 identical to Tag-7, RUN=1 and emulation |
| T7 self-test v3.1 | 12/12 mechanics checks (synthetic) |
| **Full tier, working tree** (throwaway copy) | **72 tests passed (+ pre-flight) of 81**: FAIL 2 (check-control; stage3c-profile 52/54), BLOCKED 5, REDUCED 2, ERROR 0. `check-protection` 492/492. Both browser Stage 3C tests pass (42, 26). |
| **Full tier, with the proposal applied** (throwaway copy) | **74 tests passed (+ pre-flight) of 82**: FAIL 1 (check-control: 5 changed Tag-8 lines), BLOCKED 5, REDUCED 2, ERROR 0. `stage3c-profile` 54/54, `stage3c-missing-data` 163/163, `check-protection` 493/493. |

BLOCKED and REDUCED are environment gaps, not passes. The runs used throwaway copies, now removed. Nothing was written to the
repository's `tests/logs/`.

## 5. Decisions needing your approval

1. **`ROUND6-PROTECTED-PROPOSAL.patch`**: the profile-test update and the missing-data test registration. Without it, revert the
   Round 6 engine change instead, so the suite does not carry a known failure.
2. **Frozen-document amendments**: `ROADMAP.md` line 53 and `FORECAST_HISTORY_SPEC.md` rule 6 (wording in `REGISTRATION-REVIEW.md`
   §3).
3. **History V2**: approve the design (`HISTORY-V2-DESIGN.md` §8) before any implementation.
4. **First real workbook**: run `--check` and `--template` on it, following T7 framework §9.6.
5. **Tag-9**, when ready: it would now carry the 5 changed lines, the check-control message fix and the new registrations.

## 6. Changed files this round

**Engine:**
- `js/forecasting.js`, `js/engine/engine-api.js`, `js/ui/screens.js`.

**Tests:**
- `tests/test-stage3c-missing-data.js` (unregistered).

**Tools:**
- `t7/t7-evaluate.js` (v3.1);
- `tools/fading-stage1/run-t5-detection.js` (M4, M4b);
- new: `tools/round6/browser-nodata-check.js`.

**Outputs:**
- `t7/t7-selftest-output-v3.1.json`, `t7/readiness-example-northstar.json`;
- `fading-stage1/round6/`: T1–T6 log, T6 outputs, both full-tier summaries, `impl-t5-detection-round6.json`, `browser/`.

**Documents:**
- new: this report, `REGISTRATION-REVIEW.md`, `HISTORY-V2-DESIGN.md`, `ROUND6-ENGINE.patch`, `ROUND6-PROTECTED-PROPOSAL.patch`;
- updated: `t7/T7-VALIDATION-FRAMEWORK.md` (v3.1, §9), `FADING-STAGE1-STATUS.md`.

## Proactive Engineering Findings

1. **HIGH, confirmed and fixed:** the Round 5 warning's explanation was effectively unreadable on a phone, because a non-wrapping
   cell put it off-screen. Presentation-only fix, verified by screenshots at both sizes.
   - Remaining: a check on a real Android phone (Chrome), with a workbook whose rows stop.
2. **MEDIUM, confirmed:** two frozen documents now describe a superseded rule. Until they are amended, a future session reading
   them could reintroduce trailing zeros.
3. **MEDIUM, confirmed (demo data):** on the Northstar demo, allocations are on 100% of products and `Active_YN` is all Y. If real
   customers look like this, the status rule would have nothing to work with. That is a reason to run `--check` on a real workbook
   before investing more in the rule.
4. **LOW, confirmed:** the preview panel starts about 2.5 screens down the Safety stock page on mobile. If the warning becomes
   customer-facing, it belongs on a data-quality screen, not inside the preview.
