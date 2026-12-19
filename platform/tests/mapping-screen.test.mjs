// The matching screen (19 Dec 2026), in headless Chrome on a phone-sized screen: attention first, which side is whose, what
// SCIE still needs, unused headings explained, "use it as" search, "changed by you", help requests. Fictional data modelled on
// the owner's own upload of 17 Dec 2026.
import { createRequire } from 'node:module'; import fs from 'node:fs';
const require = createRequire(import.meta.url), NP = process.env.NODE_PATH_PINDEPS || '/home/claude/pindeps/node_modules';
const req = n => { try { return require(n); } catch { return require(NP + '/' + n); } }, m = req('@sparticuz/chromium'), chromium = m.default || m, puppeteer = req('puppeteer-core');
const BASE = process.env.PORTAL_URL; let pass = 0, fail = 0; const ok = (c, s, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + s + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
const br = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox', '--user-data-dir=' + fs.mkdtempSync('/tmp/cgp-')], headless: 'shell' });
const p = await br.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await p.goto(BASE + '/render.html', { waitUntil: 'networkidle0' });
await p.evaluate(() => { const X = window.XLSX, wb = X.utils.book_new(), R = n => Array.from({ length: 12 }, (_, i) => n(i));
  X.utils.book_append_sheet(wb, X.utils.json_to_sheet(R(i => ({ Product_ID: 'FP' + i, Product_Name: 'Fictional ' + i, Unit_Cost_GBP: 2 + i, Selling_Price_GBP: 5 + i, ABC_Reference: 'A' }))), 'Products');
  X.utils.book_append_sheet(wb, X.utils.json_to_sheet(R(i => ({ Product_ID: 'FP' + i, On_Hand_Units: 10 + i, Allocated_Units: i % 3, Stock_Value_GBP: 20, Zorbo_Flux: 'X' + i }))), 'Inventory');
  window.__help = []; const plan = window.CGMap.logic.initialPlan(wb); window.CGIntel.propose(wb, plan);
  const el = document.createElement('div'); el.id = 'm'; document.body.appendChild(el);
  window.__m = window.CGIntake.matcher(el, wb, plan, { productOnly: true }, { help: h => window.__help.push(h) }); });
const txt = () => p.evaluate(() => document.getElementById('m').innerText);
let t = await txt();
ok(/What SCIE still needs/.test(t) && /Your heading/.test(t) && /SCIE field/.test(t), 'MS1 the screen says which is the customer\'s heading and which is the SCIE field, and lists what SCIE still needs', t.slice(0, 400));
const inv = await p.evaluate(() => { const fs = [...document.querySelectorAll('#m fieldset')].find(f => /Inventory/.test(f.querySelector('legend').textContent)); return { text: fs.innerText, rows: fs.querySelectorAll('tbody tr').length }; });
ok(/2 of your headings recognised automatically/.test(inv.text) && !/Quantity on hand/i.test(inv.text), 'MS2 headings recognised automatically are counted and hidden by default ("On_Hand_Units", "Allocated_Units")', inv);
await p.evaluate(() => [...document.querySelectorAll('#m [data-expand]')].find(b => b.closest('fieldset').querySelector('legend').textContent.includes('Inventory')).click());
const shown = await p.evaluate(() => { const fs = [...document.querySelectorAll('#m fieldset')].find(f => /Inventory/.test(f.querySelector('legend').textContent)); return fs.innerText; });
ok(/Quantity on hand/.test(shown) && /On_Hand_Units/.test(shown) && /Hide them/.test(shown), 'MS3 "Show them" reveals the recognised matches');
const tail = shown.slice(shown.lastIndexOf('not used'));
ok(/Stock_Value_GBP: Not needed by SCIE/.test(tail) && /Zorbo_Flux: Not recognised/.test(tail) && /kept in your file/i.test(tail), 'MS4 unused headings are explained: not needed (kept in the file) or not recognised', shown.slice(-600));
const opts = await p.evaluate(() => { const i = [...document.querySelectorAll('#m input[data-dest]')].find(x => x.dataset.h === 'Zorbo_Flux'); return [...document.getElementById(i.getAttribute('list')).options].map(o => o.value); });
ok(opts.some(o => /^Location or warehouse \(text\)/.test(o)) && opts.every(o => !/^Quantity on hand/.test(o)), 'MS5 "Use it as" searches only SCIE fields still open on that sheet, with format and units', opts);
await p.evaluate(v => { const i = [...document.querySelectorAll('#m input[data-dest]')].find(x => x.dataset.h === 'Zorbo_Flux'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, opts.find(o => /^Location or warehouse/.test(o)));
const after = await p.evaluate(() => { const c = window.__m.plan.find(q => q.sheet === 'Inventory').cols.find(c => c.name === 'Location'); return { src: c.src, how: c.how, accepted: c.accepted, text: document.getElementById('m').innerText }; });
ok(after.src === 'Zorbo_Flux' && after.how === 'chosen' && after.accepted && /Changed by you/.test(after.text), 'MS6 choosing a SCIE field for an unrecognised heading matches it, marked "Changed by you"', { src: after.src, how: after.how });
await p.evaluate(() => { const b = [...document.querySelectorAll('#m [data-help]')].find(x => x.dataset.h === 'ABC_Reference'); b.click(); });
const help = await p.evaluate(() => window.__help);
ok(help.length === 1 && help[0].heading === 'ABC_Reference' && help[0].scie === 'Products', 'MS7 "Ask for help with this heading" sends the heading and sheet to the consultant', help);
if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT, fullPage: true });
const wide = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
ok(wide && !errors.length, 'MS8 fits a phone screen; no script errors', errors);
// goods received in a separate sheet (19 Dec 2026): offered, linked with one tap, the two fields then wait for the person
await p.evaluate(() => { const X = window.XLSX, wb = X.utils.book_new(), D = d => new Date(Date.UTC(2026, 9, d)), o = [], r = [];
  for (let i = 1; i <= 8; i++) { o.push({ Purchase_Order_ID: 'PO-' + i, Supplier_ID: 'S1', SKU: 'FP' + i, Order_Date: D(i), Promised_Delivery_Date: D(i + 10), Ordered_Units: 50, PO_Status: 'Closed' });
    if (i <= 6) r.push({ Purchase_Order_ID: 'PO-' + i, SKU: 'FP' + i, Received_Date: D(i + 12), Received_Units: 50 }); }
  X.utils.book_append_sheet(wb, X.utils.json_to_sheet(o, { cellDates: true }), 'Purchase Orders'); X.utils.book_append_sheet(wb, X.utils.json_to_sheet(r, { cellDates: true }), 'PO Receipts');
  const plan = window.CGMap.logic.initialPlan(wb); window.CGIntel.propose(wb, plan); const el = document.getElementById('m'); el.innerHTML = '';
  window.__r = window.CGIntake.matcher(el, wb, plan, { productOnly: true }, {}); window.__rp = plan; });
t = await txt();
ok(/Goods received are in a separate sheet/.test(t) && /"PO Receipts" has 6 receipts/.test(t), 'MS9 a separate goods-received sheet is found and explained', t.slice(0, 600));
await p.evaluate(() => document.querySelector('#m [data-receipts]').click()); t = await txt();
const lk = await p.evaluate(() => { const po = window.__rp.find(q => q.sheet === 'Purchase Orders'); return ['Received_Qty', 'Received_Date'].map(n => { const c = po.cols.find(x => x.name === n); return [c.src, c.conf, c.accepted]; }); });
ok(lk.every(([src, conf, acc]) => / \(from PO Receipts\)$/.test(src) && conf === 'Likely' && acc === false) && /Receipts from "PO Receipts" are linked/.test(t) && /6 order lines received/.test(t) && !/Goods received are in a separate sheet/.test(t), 'MS10 one tap links the receipts; received quantity and date then wait for the person to confirm', [lk, t.slice(0, 500)]);
ok(!errors.length, 'MS11 no script errors after linking', errors);
// old open purchase orders (19 Dec 2026): asked on the screen, answered once, recorded, changeable
await p.evaluate(() => { const X = window.XLSX, wb = X.utils.book_new(), D = s => new Date(s + 'T00:00:00');
  X.utils.book_append_sheet(wb, X.utils.json_to_sheet([{ SKU: 'A', Stock_On_Hand_Units: 50, Snapshot_Date: D('2026-11-30') }], { cellDates: true }), 'Inventory');
  X.utils.book_append_sheet(wb, X.utils.json_to_sheet([
    { Purchase_Order_ID: 'PO-1', SKU: 'A', Supplier_ID: 'S1', Order_Date: D('2025-01-02'), Promised_Delivery_Date: D('2025-01-20'), Ordered_Units: 100, PO_Status: 'Open' },
    { Purchase_Order_ID: 'PO-2', SKU: 'A', Supplier_ID: 'S1', Order_Date: D('2026-08-01'), Promised_Delivery_Date: D('2026-09-01'), Ordered_Units: 60, PO_Status: 'Open' },
    { Purchase_Order_ID: 'PO-3', SKU: 'A', Supplier_ID: 'S1', Order_Date: D('2026-10-20'), Promised_Delivery_Date: D('2026-11-10'), Ordered_Units: 30, PO_Status: 'Open' }], { cellDates: true }), 'Purchase Orders');
  const plan = window.CGMap.logic.initialPlan(wb); window.CGIntel.propose(wb, plan); plan.forEach(q => q.cols.forEach(c => { if (c.src) c.accepted = true; })); const el = document.getElementById('m'); el.innerHTML = '';
  window.__r = window.CGIntake.matcher(el, wb, plan, { productOnly: true }, {}); });
t = await txt();
ok(/2 open order lines are more than 60 days past due/.test(t) && /up to 679 days/.test(t) && /Please answer before sending/.test(t) && !/PO-3/.test(t), 'MS12 old open orders are explained and the customer is asked to answer before sending (the 20-day-late line is not included)', t.slice(0, 700));
let w0 = await p.evaluate(() => window.__r.result().waiting); ok(w0.some(x => /2 old open order lines .* need your answer: still coming, not coming or unsure/.test(x)) && (await p.evaluate(() => window.__r.result().toConfirm)) >= 1, 'MS12b until answered, the matching waits for the customer (it cannot be sent)', w0);
await p.evaluate(() => [...document.querySelectorAll('#m [data-old]')].find(b => b.dataset.old === 'review').click());
await p.evaluate(() => { const s = document.querySelector('#m [data-oldans]'); s.value = 'unsure'; s.dispatchEvent(new Event('change', { bubbles: true })); });
let oo = await p.evaluate(() => window.__r.opts.oldLines); t = await txt();
ok(oo && oo.unsure.length === 1 && /^PO-1\|A\|2025-01-20$/.test(oo.unsure[0]) && !oo.decided && /1 of 2 answered/.test(t), 'MS13 line by line: an answer is recorded at once (order, product, due date); the other line still needs one', [oo, t.slice(0, 300)]);
await p.evaluate(() => [...document.querySelectorAll('#m [data-old]')].find(b => b.dataset.old === 'coming').click());
oo = await p.evaluate(() => window.__r.opts.oldLines); t = await txt(); w0 = await p.evaluate(() => window.__r.result().waiting);
ok(oo.decided && oo.unsure.length === 1 && oo.coming.length === 1 && /Old open orders answered: 1 still coming, 1 unsure/.test(t) && !w0.some(x => /old open order/.test(x)), '"Still coming: the rest" answers only the unanswered line; nothing waits any more', [oo, t.slice(0, 300)]);
await p.evaluate(() => [...document.querySelectorAll('#m [data-old]')].find(b => b.dataset.old === 'review').click());
await p.evaluate(() => [...document.querySelectorAll('#m [data-old]')].find(b => b.dataset.old === 'not').click());
oo = await p.evaluate(() => window.__r.opts.oldLines);
ok(oo.notComing.length === 2 && !oo.unsure.length && !errors.length, 'MS14 once all are answered, a one-tap answer changes them all ("Not coming: all of them")', [oo, errors]);
await br.close(); console.log(`mapping-screen: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
