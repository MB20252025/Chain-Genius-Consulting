# Chain Genius videos: editable source

Six website films, each 1080p, 30 fps, narration (Kokoro, open model, Apache-2.0, offline), captions burnt in, original music composed
in code (`music.py`). Web versions (under 25 MB) are in `resources/video/`. The LinkedIn advert (`linkedin-advert/`) is separate and
not on the website.

| Film | Folder | Length | Web file |
|---|---|---|---|
| Chain Genius introduction (includes the customer portal and results) | `films/intro` | 1:53.2 | `resources/video/chain-genius-introduction.mp4` (10.4 MB) |
| Free Health Check journey | `films/hc` | 2:18.9 | `resources/video/free-health-check-journey.mp4` (16.4 MB) |
| SCIE Diagnostic: Stock journey | `films/stock` | 2:58.3 | `resources/video/stock-diagnostic.mp4` (17.3 MB) |
| SCIE Diagnostic: Manufacturing journey | `films/mfg` | 2:46.9 | `resources/video/manufacturing-diagnostic.mp4` (16.6 MB) |
| SCIE Monitor | `films/monitor` | 1:30.3 | `resources/video/scie-monitor.mp4` (7.2 MB) |
| Consultancy and Quarterly Stock Review | `films/consult` | 1:01.9 | `resources/video/consultancy.mp4` (2.7 MB) |
| LinkedIn advert (separate) | `linkedin-advert` | 1:02.7 | not on the website |

## Update, 2 Jan 2027
Stock, Manufacturing, Free Health Check, Monitor and the introduction were re-filmed from the release candidate running locally with
fictional data: the Investigations section (why each urgent problem is happening), the ordering-decision checks, the Monitor's
"why it changed" and the fixed results bar charts. The Manufacturing film now uses the Northstar dataset from sign-up to report,
which resolves the mixed-dataset point below. The introduction gained a customer-portal scene, so it is the portal film (no seventh
film). The advert gained the Investigations scene and ends on the production address. Consultancy is unchanged.

The high-quality originals (CRF 17) and the full project with screenshots and audio were handed to the owner on 29 Dec 2026; they are
not kept in this repository (large binaries would slow every CI checkout).

## Update, 30 Dec 2026 (evening)
The introduction, Free Health Check, Stock, Manufacturing and SCIE Monitor films were re-cut for the nine-area customer results: new
narration and footage for every results scene (item tables with search and filters, Money in stock, Your data, Excel download,
Changes over time, Materials & production, the 12-month kept-until date, SCIE Monitor following a Diagnostic). The new results
footage was filmed from the portal running the staging commit locally, with the same fictional businesses (staging's browser
allowance was used up until 00:00 UTC). The consultancy film was reviewed and is unchanged. The LinkedIn advert is separate and is
not part of the website.

**Resolved 2 Jan 2027:** the Manufacturing film mixes two fictional datasets. Its sign-up, upload and matching screens
show the small Northstar workbook (50 products, 100 materials); its results screens show the larger demonstration manufacturer
(2,500 items). The narration states no counts, so nothing said is wrong, but the journey should be re-filmed with one dataset.

## What is genuine
- Portal screens: filmed on staging with fictional businesses by `platform/scripts/video-capture.mjs` (Free Health Check) and
  `platform/scripts/video-capture-diagnostic.mjs` (paid Diagnostics; Stripe TEST checkout, payment notification signed with staging's
  own webhook secret as in staging journey J9b). Run them by adding `Run: video capture` or `Run: video capture diagnostic` to
  `platform/STAGING-RUN.txt` on development/v0.7; the images come back base64 in the job log (CAPCHUNK lines).
- Report pages: the Diagnostics SCIE built and released on staging during the capture, and the published samples.
- Website pages: `tools/web-capture.mjs` films the built site (platform/dist) with the approved prices.
- Charts: `platform/scripts/site-demo.mjs` from `resources/demo/*.json`, extracted from SCIE's own view models by `tools/extract.mjs`.
- Presentation edits only: the staging banner and staging-only fictional-data checkbox hidden; throwaway fictional emails blurred.

## Rebuild
1. Words: edit `films/<film>/narration.json` (write "S C I E" in spoken text; captions keep "SCIE"), then `python3 tts.py <film>`.
2. Pictures and timing: `films/<film>/timeline.js`; look at a moment with `node film.mjs <film> --stills 3:6.5`.
3. Film: `node film.mjs <film>`; sound and final file: `python3 music.py 125 films/<film>/audio/music.wav` then `node build.mjs <film>`.
4. Web copy: `ffmpeg -i out/<name>.mp4 -c:v libx264 -preset slow -crf 26 -maxrate 1600k -bufsize 3200k -movflags +faststart -c:a aac -b:a 128k <name>-web.mp4`.
5. Check: `tools/asr.py` transcribes the narration offline (Whisper base.en via sherpa-onnx) and compares it with the script. That is a
   machine check, not listening: a person should still listen before publishing.
Needs: Chrome, puppeteer-core, ffmpeg, Python with kokoro-onnx and soundfile. No paid services, no recurring cost.
