# SCIE first customer release: completion record (8 Dec 2026)

Branch `development/v0.7`. Baseline: Tag-12 (`v0.7-tests-approved-12` = 0326a6a, created by the owner 7 Dec). All data used is fictional or synthetic; there has been no real-customer validation.

## What was completed
- **Data confidence on finding cards.** Every collapsed card shows its urgency ("Act now", "Act this week" or "Monitor") and, beside it, its data confidence ("High", "Medium" or "Low").
  - The confidence label is styled neutrally, so a Low rating never looks less urgent.
  - The findings screen explains the difference between the two labels.
- **Customer upload and column matching** (`js/import/customer-matching.js`, loaded by the shell).
  - A workbook that already uses SCIE's eight sheet names takes the established import route unchanged.
  - Any other real Excel file opens a matching screen:
    1. sheets and columns with the same names are matched automatically;
    2. common alternative names are only suggested ("Use all suggestions" is an explicit choice);
    3. required, recommended and optional fields are marked;
    4. "Check my data" lists what must be fixed and what is worth knowing;
    5. "Analyse my data" is enabled only after a clean check;
    6. matches can be remembered in this browser.
  - Blank cells are never treated as zero.
  - Number text such as "1,200" becomes a number.
  - Scrap entered as a whole-number percentage (2 for 2%) is refused.
  - "None allocated (0)" and "I don't have this" for production or purchase orders happen only when the customer chooses them.
  - Text files and corrupted files keep their original error messages.
- **Hosted demonstration.** The artifact viewer blocks printing and downloads, so in the hosted copy those buttons are hidden and a note explains why.
- **Demonstration workbook.** The internal "QA NOTES" sheet has been dropped. The workbook itself says that sheet must not appear in client-facing work, and the app used to show it under "Workbook notes". The data sheets and all results are unchanged.

## What was fixed
- **Blank material names stopped the analysis.** A blank or numeric `Material_Name`, or a Materials sheet with no name column, made the analysis stop with an error. This was found by deliberately removing each column and blanking cells. It is now fixed and reported under Data quality.
- **Three regressions from the first version of matching, found by the full tier and fixed before release:**
  - domtest: corrupted file;
  - test-failed-import: wrong file;
  - browser-x1-chrome: a SCIE-named workbook with a missing column.

## Robustness and performance (local, headless Chromium)
- **Column removal:** each of the 61 Northstar columns was removed one at a time. None stops the analysis now. Columns SCIE needs are reported as High data issues, never filled in.
- **Bad cell values:** five bad values (blank, text, negative, spaces, a future date) were put in every column, 300 cases in all. There were no crashes. Three intentional refusals were seen (invalid scrap values).
- **Customer-style workbook:** the matching screen opens in about 0.15 s. Upload, matching and analysis together take about 2.3 s.
- **Ten times the demo size** (500 products, 1,000 materials, 3.9 MB): about 3.7 s.
- **Forty times the demo size** (2,000 products, 4,000 materials, 16 MB): about 8.4 s on a desktop. Phones will be slower; this has not been measured on a device.

## Calculations reviewed (no business-rule change)
These parts were checked to work together on the demo and in the journey tests:
- forecasting;
- inventory health;
- excess stock;
- shortage risk;
- safety stock (Option A);
- reorder points;
- MOQ rounding;
- lead times (LT-1);
- open purchase orders;
- ordering v1;
- the service-level panel;
- confidence;
- the three findings totals, rebuilt from raw rows.

Limitations are recorded in KNOWN-LIMITATIONS 26–29:
- no EOQ and no pack-size rounding for materials;
- for finished goods, a blank safety stock skips the "below safety stock" check;
- the matching screen covers SCIE's eight-sheet layout only;
- the hosted demo cannot print or download.

## Hosted demonstration build
- **Script:** the build script is kept outside the repository. It copies the app files at the commit and adds two lines to `index.html`: the hosted-demo flag and the artifact search description.
- **Libraries:** SheetJS 0.18.5 (`xlsx.mini.min.js`) and Chart.js 4.6.1 load from jsDelivr instead of being shipped.
  - Both were verified against the published npm packages. SheetJS is byte-identical; Chart.js differs only by its source-map comment.
  - SheetJS also carries a subresource-integrity hash.
- **Demo workbook:** shipped base64-encoded as text, because the host does not serve .xlsx files, and decoded in the browser.
