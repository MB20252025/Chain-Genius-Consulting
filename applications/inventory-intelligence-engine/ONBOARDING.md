# SCIE customer onboarding: the repeatable process

**Who this is for.** The Chain Genius consultant running a Free Health Check or a paid SCIE analysis.

**Data handling.** SCIE runs in the browser. The customer's workbook is never uploaded anywhere. Never put customer files in this repository.

The process has eight steps:

| Step | What happens | Typical time |
|---|---|---|
| 1. Request data | Send the data request (below) | 10 min |
| 2. Receive and look | Open the files and note their layout | 15 min |
| 3. Prepare | Only what SCIE cannot do itself | 0–60 min |
| 4. Load and match | The matching screen in SCIE | 10–20 min |
| 5. Check | Read the checks and the Data quality screen | 15 min |
| 6. Analyse and review | Overview and Priority findings | 30–60 min |
| 7. Deliver | Health Check or Diagnostic report, by email (PDF) | 15 min (optional Findings Review: 45 min) |
| 8. Hand over | Files, notes and next steps | 15 min |

---

## 1. Request data

If the customer would rather fill in a form than export their own layouts, send the data template (welcome screen ›
What data do I need? › "Download the data template (with instructions)"). It explains every column and what each
analysis needs, and a completed template loads without matching.

Use the sector page from `DATA-REQUEST-PACK.md` (manufacturer, retailer, or wholesaler and distributor) when one fits; the
general wording below covers the rest.

Send the following, adapted to the business.

> To prepare your SCIE analysis we need a spreadsheet export of the following. Your own column names are fine, and so is one sheet per item. Please send whole months.
>
> 1. **Products** you sell: code, name, cost price, selling price.
> 2. **Sales history** for at least 12 months, ideally 24. Either units sold per product per month, or every sale or order line with its date and quantity.
> 3. **Stock on hand** for every product (and material, if you make things) on one date. Include allocated or reserved stock, stock on order, and your reorder point and safety stock if you set them. One row per location is fine.
> 4. **Suppliers**: code and name.
> 5. **Purchase orders** for the last 12 months: supplier, item, order date, promised date, received date, quantity ordered and received. Include open orders.
>
> If you make products, please also send:
>
> 6. **Materials** you buy: code, name, cost, main supplier, lead time.
> 7. **Bill of materials**: how much of each material goes into each product.
> 8. **Production or works orders**, if you have them.

**What SCIE needs at minimum.** Products, sales history and stock. Without purchase orders, SCIE cannot measure supplier reliability, and lead times come from the materials list.

**Retailers and wholesalers** do not need items 6 to 8. In the matching screen, tick "We buy and sell finished products only".

**Lead times: what SCIE uses today (11 Dec 2026).**
- Material lead times (Materials sheet) and supplier standard lead times (Suppliers sheet) are used, adjusted for supplier
  lateness measured from purchase orders.
- Products that are made get their lead time from production-order history.
- **Bought-in products** (retail and wholesale) get the assumed default (7 days), labelled "Assumed" wherever it is used. A
  per-product lead-time column is requested now. Today it feeds only the buy-by shadow run (SHADOW-FG-BUYBY.md), not the
  customer's results. Say so if the customer asks why their supplied product lead times aren't shown yet.
- No safety stock recorded means no ordering advice for those items. The findings say so ("No ordering advice for N
  materials"), and calculated safety stock stays in shadow (SHADOW-SAFETY-STOCK.md).

## 2. Receive and look

**Open a case first.** In SCIE, open **Customer cases** › **New case**, then add the customer's files to that case (Excel or CSV only). If a
file is password-protected, SCIE refuses it: open it in Excel on this laptop, save an unprotected copy, add that copy, and
delete the unprotected copy once it is loaded. Tick the email box when the email that carried the data is deleted and the Gmail Bin emptied. Use
**Analyse** on the case page so the work stays inside that case.

Open each file and note:
- where each item from the list is;
- whether sales are monthly totals or individual lines;
- whether stock is split across sheets or locations;
- how dates are typed.

Ask the customer about anything unclear before going further.

## 3. Prepare: only what SCIE cannot do itself

**The matching screen now handles these (no preparation needed):**
- different sheet and column names;
- one sheet per site or month: add it as a "further sheet with the same columns";
- stock listed once per location: tick "Add up stock held at several locations";
- sales as individual lines: tick "one row per sale or order line";
- text dates written day-first (UK) or year-first;
- number text such as "1,200" or "£12.50";
- no materials or bill of materials: tick "finished products only".

**Still needs preparing in Excel:**
- **Everything in one workbook.** If the data came as separate files, copy each into one workbook as its own sheet.
- **Item codes must agree everywhere.** Sales, stock and purchase orders must use the same product code. If the systems use different codes, add a column with the common code.
- **Pounds sterling.** If any prices or costs are in another currency, convert them to GBP first. SCIE does not convert currencies.
- **Scrap allowance in the bill of materials** is a fraction: 0.02, not 2.
- **Sales lines** must hold every sale. A month with no lines counts as zero sales.
- **Odd date text** such as "Nov-25": convert it to real Excel dates.

## 4. Load and match

1. Open SCIE, choose **Load your own workbook**, and pick the file.
2. Under **About your data**, set three things:
   - tick the GBP confirmation (if it is left unticked, the check reminds you that all money is treated as GBP);
   - tick "finished products only" if it applies;
   - choose how text dates are written.
3. Press **Use all suggestions**, then go through every sheet. Same-name matches are marked "same name"; everything else is your choice.
4. Press **Check my data**. Fix everything under "Please fix before continuing". Read "Worth knowing" and note anything the customer should hear about.
5. Leave "Remember these matches in this browser" ticked. The same layout next time is one click.

## 5. Check

Open **Data Management → Data quality** and record:
- **High issues:** each one limits a result, and the findings list them under "Act this week".
- **Blank safety stock:** those items get no ordering advice. Ask the customer for the figure, or agree that SCIE's calculated value can be discussed (the approved policy is still the customer's own figure).
- **Duplicates and gaps:** resolve them with the customer.
- **On-order mismatch:** if the stock file's "on order" figure does not match the open purchase orders, ask which is right.

**A note on confidence.** Low confidence comes from data gaps: material usage estimated from the bill of materials, short supplier histories, or on-order mismatches. It is not a sign the analysis is wrong. Fixing those data gaps is often the first paid follow-up.

## 6. Analyse and review

Before showing the customer, check four things:

1. **Overview.** Do the headline figures look plausible? Check inventory value against the customer's own figure.
2. **Priority findings.** For the top five, open each one. Check the affected items with the customer's buyer if possible.
3. **Money figures.**
   - "Monthly sales of products affected" is exposure, not a loss.
   - "Suggested purchasing value" is spend, not a saving.
   - "Potential excess stock value" is an upper bound.

   Say this every time.
4. **Anything surprising.** Trace it from the finding's "See the detail" link before the report goes out.

**Businesses that buy and sell finished products** (retailers, wholesalers, pet shops): there are no materials, so What to
buy, the on-order check and the policy comparison each say so instead of showing results. The stock-risk list (Inventory ›
Stock health & ABC) and the priority findings are what to present. SCIE does not yet give buy-by dates for finished
products; say so if asked.

## 7. Present

**Free Health Check.**
- Overview → **Print Health Check (PDF)**.
- Send it by email with a short covering note: what SCIE found, what it is based on, and what a paid analysis would add. No
  meeting is needed.

**Paid SCIE analysis.**
- Reports → Management report → **Open the diagnostic report**, then **Print or save as PDF**. This is **the** customer document: cover, headline figures, every finding in full, how far to rely on the results, questions for the business, and scope and method.
- Priority findings → **Print or save as PDF** gives the findings alone, for a working session.
- The older management summary on the same screen is for internal use only. Its counts are worded differently from the findings, so don't give it to customers.
- Reports → **Excel export** gives the detailed tables.
- Walk through the findings in the order Act now, Act this week, Monitor.
- For each finding cover what, why, money, action and confidence.
- Send the PDF by email. The standard service is written: the report must make sense on its own, so read it once as the
  customer would before sending.
- **Findings Review** is an optional, separately priced call or meeting to walk through the report and agree actions. Offer
  it; never make it a condition.

**Always say:**
- SCIE suggests and the business decides. SCIE never places orders.
- Figures depend on the data supplied. Name the data gaps.

## 8. Hand over

**Record the agreed actions** before printing: Reports › Agreed actions (what, who, by when, per finding).

**Keep the analysis record.** Reports › Quarterly re-check › **Save this analysis as a record file**, and keep it with the
customer's papers. At the next engagement, load the new workbook, then **Load a record file** to show what improved, what was
resolved and what is new. Then open the **Quarterly Stock Review report**, which opens with those changes, and print it. The service is described in
`QUARTERLY-STOCK-REVIEW.md`.

Send the customer:
- the findings report (PDF);
- the Excel export;
- a short note listing the data gaps that limited the analysis;
- the agreed next steps.

Offer optional one-off Custom Support where relevant:
- Findings Review;
- Problem Investigation;
- Bespoke Analysis;
- Improvement Support.

Keep the matched workbook only as long as the engagement letter allows.

**Close the case.** Mark **Report sent today** (or **Customer not proceeding**). The case page then shows when the data files are due for
deletion (30 days). When due, use **Delete data files now**, then mark every listed backup as destroyed (or "cannot destroy", with
the reason). The deletion record is complete only when every backup is accounted for. Check the case board for reminders
weekly.

**After each engagement, record for the product backlog:**
- What had to be prepared by hand in step 3, and how long it took.
- Which matching suggestions were wrong or missing.
- Anything in the findings the customer found unclear or wrong.
