# Forecast history: what happens at the practical V1 limit before V2 exists (29 Nov 2026)

**Status: proposal for approval. Nothing is implemented, and `FORECAST_HISTORY_SPEC.md` (V1) is unchanged.** The route is
approved: `FORECAST_HISTORY_SPEC-V2.md` as a new document, with V1 kept frozen. V2 itself is not started.

## 1. Facts this proposal relies on

| Fact | Evidence |
|---|---|
| V1 limits (verbatim, rule 13): "5,000 × 12, import ≤ 15 s with no crash or out-of-memory on the phone. If the phone test fails, the history is split into one file per year (same fields)." | the frozen V1 specification |
| 5,000 × 12 = **168.7 MB uncompressed** (12.7 MB gzip); import **13.4 s** with Chrome's CPU slowed 4× | **measured on desktop** (proxy) |
| Largest text the JavaScript engine can hold: 536,870,888 characters | **measured in Node's V8.** Chrome uses the same engine; **not tested in a browser or on the phone** |
| Growth: about 33.7 KB uncompressed per product at 12 uploads, then about 5.8 KB per product per upload | **estimate** from the measured file |
| Phone behaviour (memory, time) | **untested** (checklist P-3, "likely to fail") |

**Where the size can be known.**
- **On loading:** the length of the decompressed text is known before parsing (`js/ui/shell.js`, the history load handler).
- **After a capture:** the size of the file in memory is known when it is exported. A cheaper projection is the previous size
  plus the measured growth per upload.

## 2. Proposed thresholds (uncompressed size of the history text)

| Level | Threshold | Why |
|---|---|---|
| **W1: early warning** | **120 MB** | About 70% of the 5,000 × 12 design point. Import about 9.5 s on the desktop proxy. Gives several uploads' notice. |
| **W2: limit close** | **170 MB** | The size rule 13 was designed and tested for (168.7 MB). Beyond it, import time on the proxy exceeds the measured 13.4 s and approaches 15 s. |
| **B: block new additions** | **200 MB**, provisional | About 15–16 s on the proxy, so past the 15 s limit. Far below the engine's text limit (about 37% of it), leaving room for decompression, parsing and the export copy. **To be replaced by the P-3 phone measurement:** B = 80% of the largest file the phone imported within 15 s without a crash, if that is lower. |

At 3,000 products these thresholds fall at about 13, 16 and 18 monthly uploads; at 5,000 products, at about 11, 12 and 13
(**estimates** from the measured file's growth).

## 3. Behaviour

**At W1 (warning, nothing blocked).** After a capture or load, the history panel shows:

> "Forecast history is 1xx MB (uncompressed). It is approaching the size this version can safely handle. About *n* more
> monthly additions remain before new additions are stopped. Download the history after each addition."

Here *n* is projected from the growth measured between the last two snapshots.

**At W2 (strong warning, nothing blocked).** The same panel, highlighted, adds:

> "Plan to start a new history file for the next year (the specification's own fallback). Your existing file is kept unchanged."

**At B (block).**
1. **"Add this analysis to the history" is refused before anything changes.** The size check runs on the projected size, before
   `capture` modifies the in-memory file. The in-memory history, and every file already downloaded, stay exactly as they were.
2. The message explains the reason and the options:

   > "This history has reached the safe size limit for this version (2xx MB uncompressed). The new analysis has not been added.
   > Your history is unchanged. You can: (a) download the current history; (b) start a new history file for the next year, which
   > leaves the current file untouched. The current file can still be loaded to view its reports."
3. **Download stays available.** Export at this size is below the engine's text limit. Downloads always use a new, dated file
   name and never replace an existing file.
4. **Loading an oversized file is refused safely.** If the decompressed text is above B, or decompression or parsing fails, the
   file is **not loaded**. Nothing already loaded is replaced. The message names the size and suggests a desktop browser, or a
   newer version when V2 exists.
5. **Analyses are never blocked.** Workbook uploads and every approved figure are unaffected. Only *adding to the history* is
   stopped.

**Never:** silent pruning, overwriting, partial writes, or automatic deletion of snapshots or evaluations. Archiving under rule
14 stays the customer-initiated, download-first process the specification defines.

## 4. Limitation of the "new file per year" option

A new yearly file starts empty. Forecasts made in the old file for months after the split **cannot be evaluated** in the new
file, because their snapshots are not in it. The old file's own reports remain viewable. This is a known loss of continuity,
which is why V2 should be ready before customers reach W2.

## 5. Tests needed if approved (proposed)

1. **Threshold tests on built files of known sizes** (100, 120, 170, 200 and 250 MB): the correct level is shown, a capture at B
   is refused, and the in-memory history and its hashes are unchanged afterwards.
2. **Refused load:** an oversized file is refused, and the previously loaded file is unchanged.
3. **Interrupted export or capture:** no partial file, and the in-memory file is unchanged.
4. **Phone (P-3, owner):** the largest file the phone loads within 15 s without a crash. This sets B.

## 6. What needs your approval

1. The thresholds W1 = 120 MB, W2 = 170 MB, and B = 200 MB (provisional, to be lowered by the phone measurement).
2. The blocking behaviour in §3, including that analyses are never blocked.
3. Accepting the §4 continuity limitation of the yearly-file fallback until V2.
