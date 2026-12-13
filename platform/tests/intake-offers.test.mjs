// The matching screen's offers for sales-history exports (13 Dec 2026), in headless Chrome on a phone-sized screen:
// text-date order read from the dates themselves, Odoo related order lines, Xero invoice lists. Fictional data written here,
// in the layouts of genuine Shopify, Odoo and Xero exports (tests/public-data/run-exports.js reads the genuine files).
import { createRequire } from 'node:module'; import fs from 'node:fs';
const require = createRequire(import.meta.url), NP = process.env.NODE_PATH_PINDEPS || '/home/claude/pindeps/node_modules';
const req = n => { try { return require(n); } catch { return require(NP + '/' + n); } }, m = req('@sparticuz/chromium'), chromium = m.default || m, puppeteer = req('puppeteer-core');
const BASE = process.env.PORTAL_URL; let pass = 0, fail = 0; const ok = (c, s, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + s + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 400))); };
const br = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox', '--user-data-dir=' + fs.mkdtempSync('/tmp/cgp-')], headless: 'shell' });
const p = await br.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await p.goto(BASE + '/render.html', { waitUntil: 'networkidle0' });
// Opens the matching screen on one CSV; optionally clicks a button; returns the screen's text and the monthly sales SCIE would read.
const screen = (csv, click) => p.evaluate(async (csv, click) => {
  const I = window.CGIntel, L = window.CGMap.logic, X = window.XLSX, w = I.readCsv(csv), wb = X.utils.book_new(); X.utils.book_append_sheet(wb, w.Sheets[w.SheetNames[0]], 'Sales');
  const plan = L.initialPlan(wb); I.propose(wb, plan); const el = document.createElement('div'); document.body.appendChild(el);
  const mt = window.CGIntake.matcher(el, wb, plan, { productOnly: true });
  if (click) { const b = el.querySelector(click); if (!b) return { text: el.innerText, clicked: false }; b.click(); }
  const dh = plan.find(q => q.sheet === 'Demand History'); dh.srcAccepted = true; dh.cols.forEach(c => { if (c.src) c.accepted = true; });
  const rows = L.prepare(wb, [dh], { salesLines: true, dates: mt.opts.dates }).sheets['Demand History'].rows.filter(r => r.Units_Sold != null);
  const out = { text: el.innerText, clicked: !!click, opts: { dates: mt.opts.dates, related: mt.opts.related, invoices: mt.opts.invoices, salesLines: mt.opts.salesLines },
    months: rows.map(r => [r.Month_Start.getFullYear() + '-' + (r.Month_Start.getMonth() + 1), r.SKU, r.Units_Sold]), wide: document.documentElement.scrollWidth <= window.innerWidth + 1 };
  el.remove(); return out; }, csv, click);

const shopify = 'Name,Created at,Lineitem quantity,Lineitem name,Lineitem sku,Financial Status\n#1001,2026-03-14 10:02:11 +0000,2,Oak shelf,FICT-OAK-1,paid\n#1002,2026-03-29 16:40:00 +0000,1,Pine stool,FICT-PIN-2,paid\n#1003,2026-04-02 09:15:30 +0100,3,Oak shelf,FICT-OAK-1,paid\n';
let r = await screen(shopify);
ok(/written as text, year first/.test(r.text) && /3 dates checked/.test(r.text) && r.months.length === 0, 'IO1 Shopify-style text dates: the screen says they are year first and offers that; nothing is read until the person chooses', r);
r = await screen(shopify, '[data-dord="ymd"]');
ok(r.opts.dates === "ymd" && r.months.filter(x => x[2]).length === 3 && r.months.reduce((a, x) => a + x[2], 0) === 6 && !/written as text, year first/.test(r.text), 'IO2 choosing it reads 6 units by month, and the offer goes away', r);
const odoo = 'Order Reference,Order Date,Customer,Order Lines/Product,Order Lines/Quantity\nS00001,2026-02-03 10:00:00,Fictional Interiors Ltd,FICT-CHAIR,4\n,,,FICT-DESK,1\n,,,FICT-LAMP,2\nS00002,2026-03-09 11:30:00,Example Retail Ltd,FICT-CHAIR,5\n';
r = await screen(odoo);
ok(/lists order lines under their order/.test(r.text) && /2 of 4 rows/.test(r.text), 'IO3 Odoo-style related lines: the screen explains that lines after the first have no date, and offers to copy the order details down', r.text.slice(0, 600));
r = await screen(odoo, '[data-related]');
ok(r.opts.related.includes('Sales') && r.opts.salesLines, 'IO4 copying is recorded in the options (so the server-side report build repeats it) and sales are added up by line', r.opts);
const xero = 'ContactName,InvoiceNumber,InvoiceDate,InventoryItemCode,Quantity,Type,Status\nFictional Cafe Ltd,INV-1,14/01/2026,FICT-BEAN,10,Sales invoice,Paid\nFictional Cafe Ltd,INV-2,20/01/2026,FICT-BEAN,4,Sales invoice,Draft\nExample Deli Ltd,INV-3,22/01/2026,FICT-BEAN,6,Sales invoice,Voided\nExample Deli Ltd,CN-1,28/01/2026,FICT-BEAN,3,Sales credit note,Paid\n';
r = await screen(xero);
ok(/is an invoice list, not only sales/.test(r.text) && /2 of 4 rows are invoices never issued \(Draft, Voided\)/.test(r.text) && /1 row is a credit note/.test(r.text) && /day first/.test(r.text), 'IO5 Xero-style invoice list: drafts, voided invoices and the credit note are named, the conversion offered; day-first dates recognised (a day over 12)', r.text.slice(0, 700));
r = await screen(xero, '[data-invoice]');
ok(r.opts.invoices.includes('Sales'), 'IO6 the invoice conversion is recorded in the options', r.opts);
const both = await p.evaluate(xero => { const I = window.CGIntel, X = window.XLSX, w = I.readCsv(xero), wb = X.utils.book_new(); X.utils.book_append_sheet(wb, w.Sheets[w.SheetNames[0]], 'Sales');
  window.CGIntake.applyWide(wb, { invoices: ['Sales'] }); return X.utils.sheet_to_json(wb.Sheets.Sales).map(x => +x.Quantity); }, xero);
ok(JSON.stringify(both) === '[10,-3]', 'IO7 replayed from the saved options (as the report build does): the paid invoice kept, draft and voided removed, the credit note counted as a return of 3', both);
const us = 'Date,SKU,Qty\n03/14/2026,FICT-1,2\n03/29/2026,FICT-2,1\n';
r = await screen(us);
ok(/written month first/.test(r.text) && r.months.length === 0, 'IO8 month-first (US) dates: explained and refused, never read the wrong way round', r.text.slice(0, 500));
const unclear = 'Date,SKU,Qty\n03/04/2026,FICT-1,2\n05/06/2026,FICT-2,1\n';
r = await screen(unclear);
ok(!/written as text,|month first/.test(r.text), 'IO9 dates that could be either order (every number 12 or under): no order offered; the person still chooses', r.text.slice(0, 300));
ok(r.wide && !errors.length, 'IO10 fits a phone screen, no script errors', errors);
await br.close(); console.log(`intake-offers: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
