# Review of the protected-file proposals (Round 6, 30 Nov 2026)

**Nothing here has been applied.** `tests/accepted-results.json`, `tests/checksums.txt` and every protected test are unchanged in
the working tree. Both proposals were tried only in throwaway copies.

## 1. `ROUND5-REGISTRATION-PROPOSAL.patch`: line-by-line review

It changes **2 protected registry files**, with **5 changed lines** in total.

| # | File | Line | Change | Why it is needed | Risk |
|---|---|---|---|---|---|
| 1 | `tests/accepted-results.json` | the `check-protection` entry | `accepted` 492 → 493, and a note prefix "493 = 492 + 1 (… tests/test-stage3c-missing-data.js)" | `check-protection` runs one check per file listed in `checksums.txt`. Adding a file without raising the count makes the runner report **"COUNT ABOVE ACCEPTED" (a FAIL)** (`run-all.sh` line 49). | none beyond the purpose; the note keeps the arithmetic history |
| 2 | `tests/accepted-results.json` | a new entry after `stage3c-fading-safety` | `stage3c-missing-data`: node test, zones `two` (UTC and Europe/London), tiers fast and full, `accepted: 144`, a note | without it the runner never runs the test, so it gives no protection | **stale**: the test now has **163** checks (Round 6 added 19). With 144 the runner would report "COUNT ABOVE ACCEPTED" (FAIL). |
| 3 | `tests/checksums.txt` | appended comment | "# Round 5 … the missing-data warning test" | traceability, as for earlier additions | none |
| 4 | `tests/checksums.txt` | appended `file 82ad9b57… tests/test-stage3c-missing-data.js` | puts the test under the guard, so any later edit to it is detected | **stale**: the file's hash is now `6a524219…`. With the old hash `check-protection` would FAIL ("file changed"). |

Other effects of the Round 5 patch:
- **The guard (`check-control`).** It compares `checksums.txt` with Tag-8. New lines show as PENDING, not FAIL, so this patch adds
  no new FAIL. They would be accepted at Tag-9.
- **Runtime.** The test takes about 3 seconds per zone.
- **Not touched:** no protected test file and no approved baseline. `test-stage3c-missing-data.js` itself is new.

**Verdict: do not apply the Round 5 patch.** It is superseded by the Round 6 proposal below. Applied today, it would fail on both
the count (144 against 163) and the hash.

## 2. `ROUND6-PROTECTED-PROPOSAL.patch` (replaces the Round 5 patch)

It changes **3 protected files**: one protected test (2 checks) and the two registry files, with **16 changed lines** in total.

| # | File | Change | Why it is needed | Risk |
|---|---|---|---|---|
| 1 | `tests/test-stage3c-profile.js` (protected; in Tag-8) | the independent re-implementation (`indep`, line 35) applies the "zero" answer only up to the last recorded month, not to the end | this check compares the engine with its own independent calculation on 14,400 series. It encodes the **old** rule, so it now fails on 1,064 of them. Your Round 6 instruction changed the rule; the test must express the new one independently. | it is a change to a protected test. I wrote the new line from your rule, not copied from the engine. The coverage (14,400 series, both answers) is unchanged. |
| 2 | same file, line 85 | the hand check now expects U 23, D 21, blankAsZero 2, trailingMissing 1, ADI 23/21 (was U 24, blankAsZero 3, ADI 24/21) | the hand series has 2 blanks between recorded months and 1 after the last. Under the new rule only the 2 become zero. | expected values change by your instruction, not to make a test pass. The check is **stricter** (it now also checks `trailingMissing`). |
| 3 | `tests/accepted-results.json`, `stage3c-profile` entry | note prefix only; `accepted` stays **54** | traceability | none |
| 4 | `tests/accepted-results.json`, `check-protection` entry | 492 → 493 | as Round 5 line 1 | none |
| 5 | `tests/accepted-results.json`, new `stage3c-missing-data` entry | `accepted: 163`, zones two, fast and full | as Round 5 line 2, with the correct count | none known |
| 6 | `tests/checksums.txt` | `test-stage3c-profile.js` re-hashed (`a860e7f0…` → `45c60c66…`) with a dated comment | the guard must accept the changed test | **this changes a line that is in Tag-8.** `check-control` would then report **5** changed approved lines instead of 4 (still one FAIL row) until Tag-9. |
| 7 | `tests/checksums.txt` | comment plus `file 6a524219… tests/test-stage3c-missing-data.js` | as Round 5 lines 3–4, with the correct hash | none |

**Verified in a throwaway copy with the patch applied:**
- `test-stage3c-profile`: 54/54 in Europe/London and America/Los_Angeles;
- `check-protection`: 493/493;
- the full tier on that copy: see the Round 6 report §4.

**If you do not approve it:** the engine keeps the new rule, and `test-stage3c-profile` reports 2 failed checks (52/54). These are
the two checks that encode the superseded rule. They are reported, not hidden. The alternative is to revert the Round 6 engine
change (`ROUND6-ENGINE.patch`).

## 3. Frozen documents that describe the old rule (not changed; amendments for your approval)

| Document | Current wording | Proposed amendment |
|---|---|---|
| `stage3c/ROADMAP.md` line 53 (frozen 28 Nov 2026) | "under a 'blanks mean zero' answer a blank in the window counts as 0 for profiles only" | "…a blank **between recorded months** in the window counts as 0 for profiles only; a month after the last recorded month is always unknown (owner instruction 30 Nov 2026)" |
| `stage3c/FORECAST_HISTORY_SPEC.md` rule 6 (frozen 28 Nov 2026) | "A missing month is never scored as zero, unless the customer's blank-month answer for that product says blanks mean zero" | "…unless the month lies between recorded months **and** the customer's blank-month answer for that product says blanks mean zero. A month after the product's last recorded month is always `missing`; if later data makes it a month between recorded months, a new record supersedes." |

Your Round 6 instruction is the higher authority (CLAUDE.md §1), so the engine follows it now. The documents need your approval to
amend.
