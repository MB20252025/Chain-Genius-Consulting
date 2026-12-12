// Real-browser journey for a business that buys and sells finished products (11 Dec 2026): headless Chrome, desktop and
// Pixel 5 EMULATION (not a physical Android device).
// A retailer-style export is made, in a temporary folder, from the fictional Northstar workbook: own sheet and column names,
// one row per sale with UK text dates (two sales a month per product), stock split over two location sheets, no materials,
// bill of materials, purchase orders or production orders. Through the real file input and matching screen the consultant
// ticks GBP, "finished products only" and UK dates, chooses the sheets, adds the second stock sheet, and ticks "sales lines"
// and "add up locations". The analysis must then give the same findings as the same data prepared by hand in SCIE's layout,
// and every screen must explain what this business's workbook does not contain instead of showing empty charts and tables.
// No files are written to the repository.
// Run: NODE_PATH=<node_modules with puppeteer-core, @sparticuz/chromium and xlsx> node browser-retail-journey-chrome.js
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os'), X = require('xlsx');
const ROOT = path.resolve(__dirname, '..'), NS = path.join(__dirname, 'fixtures', 'northstar', 'Chain_Genius_Project_001_Northstar_Dataset_1.xlsx');
let ok = 0, bad = 0; const chk = (n, c, d) => { c ? ok++ : bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  >> ' + (d === undefined ? '' : typeof d === 'string' ? d : JSON.stringify(d)))); };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
const server = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(ROOT, u === '/' ? 'index.html' : u); if (!f.startsWith(ROOT)) { s.writeHead(403); return s.end(); } fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(b); }); });
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- the two workbooks: the retailer's own export, and the same data prepared by hand in SCIE's layout ----------------------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scie-retail-')), CUST = path.join(tmp, 'Shop export.xlsx'), HAND = path.join(tmp, 'Prepared by hand.xlsx');
{ const src = X.readFile(NS, { cellDates: true }), rows = n => X.utils.sheet_to_json(src.Sheets[n], { defval: null, raw: true });
  const pad = n => String(n).padStart(2, '0'), day = d => new Date(Math.round(d.getTime() / 864e5) * 864e5); // whole UTC day
  const out = X.utils.book_new(), add = (n, a) => X.utils.book_append_sheet(out, X.utils.json_to_sheet(a, { cellDates: true }), n);
  add('Product List', rows('Products').map(r => ({ 'Product Code': r.SKU, Description: r.Product_Name, Category: r.Product_Family, Cost: r.Standard_Cost_GBP, Price: r.Selling_Price_GBP })));
  const lines = []; rows('Demand History').forEach(r => { const d = day(r.Month_Start), u = r.Units_Sold, a = Math.floor(u / 2); [[5, a], [19, u - a]].forEach(([dd, q]) => lines.push({ 'Sale Date': `${pad(dd)}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`, 'Product Code': r.SKU, 'Qty Sold': q })); });
  add('Sales', lines);
  const inv = rows('Inventory').filter(r => r.Item_Type === 'Finished_Good');
  ['Shop', 'Warehouse'].forEach((site, k) => add('Stock ' + site, inv.map(r => { const h = f => (k ? r[f] - Math.floor(r[f] / 2) : Math.floor(r[f] / 2)); return { 'As At': r.Snapshot_Date, 'Item Code': r.Item_ID, 'On Hand': h('On_Hand_Qty'), Allocated: h('Allocated_Qty'), 'On Order': h('On_Order_Qty'), 'Reorder Level': h('Reorder_Point_Qty'), 'Safety Stock': h('Safety_Stock_Qty'), 'Unit Cost': r.Unit_Cost_GBP, Warehouse: site }; })));
  add('Vendors', rows('Suppliers').map(r => ({ 'Vendor Code': r.Supplier_ID, 'Vendor Name': r.Supplier_Name })));
  X.writeFile(out, CUST);
  // by hand: SCIE's eight sheets, the material and order sheets left with headings only, stock for finished products only
  const hand = X.utils.book_new();
  for (const n of src.SheetNames) {
    const all = rows(n), head = X.utils.sheet_to_json(src.Sheets[n], { header: 1 })[0];
    const keep = /^(Products|Demand History|Suppliers)$/.test(n) ? all : n === 'Inventory' ? all.filter(r => r.Item_Type === 'Finished_Good') : [];
    X.utils.book_append_sheet(hand, keep.length ? X.utils.json_to_sheet(keep, { header: head, cellDates: true }) : X.utils.aoa_to_sheet([head]), n);
  }
  X.writeFile(hand, HAND); }

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const URL = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const m = require('@sparticuz/chromium'), chromium = m.default || m, puppeteer = require('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell' });
  console.log('Browser:', await browser.version());
  const text = page => page.$eval('#scie-view', e => e.innerText).catch(() => '');
  const go = async (page, g) => { await page.evaluate(g => { const b = document.querySelector(`[data-go="${g}"]`); b && b.click(); }, g); await sleep(450); return text(page); };
  const findingTitles = t => [...t.matchAll(/^\d+\n(?:Act now|Act this week|Monitor)\n[^\n]*\n([^\n]+)/gm)].map(x => x[1]).filter(x => !/not supplied/.test(x)); // numbered finding cards; the not-supplied finding is checked on its own
  const analysed = page => page.waitForFunction(() => document.body.classList.contains('scie-on') && /What needs attention first/.test((document.getElementById('scie-view') || {}).innerText || ''), { timeout: 90000 }).catch(() => {});
  let reference = null;
  try {
    // reference: the hand-prepared workbook loads directly (desktop)
    { const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 800 });
      await page.goto(URL, { waitUntil: 'networkidle0' }); await (await page.$('#f')).uploadFile(HAND); await analysed(page);
      reference = findingTitles(await go(page, 'scenarios/recommendations')); await page.close(); }
    /* 12 Dec 2026 (owner approval): with no purchase orders the on-order check is no longer raised as a finding, so this retailer
       has two priority findings, not three; the check now also proves that bogus finding is gone. */
    chk('reference: the hand-prepared workbook gives priority findings, and no on-order discrepancy without purchase orders', reference.length >= 2 && !reference.some(t => /Verify on-order/.test(t)), reference);
    for (const mode of ['desktop', 'mobile']) {
      console.log('\n===== ' + mode.toUpperCase() + (mode === 'mobile' ? ' (Pixel 5 EMULATION)' : ' (1280x800)') + ' =====');
      const page = await browser.newPage(), errs = [];
      page.on('pageerror', e => errs.push('pageerror: ' + String(e.message).slice(0, 140))); page.on('console', x => { if (x.type() === 'error') errs.push('console: ' + x.text().slice(0, 140)); });
      if (mode === 'mobile') await page.emulate(puppeteer.KnownDevices['Pixel 5']); else await page.setViewport({ width: 1280, height: 800 });
      await page.goto(URL, { waitUntil: 'networkidle0' });
      await (await page.$('#f')).uploadFile(CUST);
      await page.waitForSelector('#scie-map', { timeout: 30000 }).catch(() => {});
      chk(mode + ': the retailer export opens the matching screen', !!(await page.$('#scie-map')));
      const set = async (sel, v) => { await page.select(sel, v); await sleep(120); };
      const tick = async sel => { await page.$eval(sel, b => { if (!b.checked) b.click(); }); await sleep(120); };
      await tick('[data-o="gbp"]'); await tick('[data-o="productOnly"]'); await set('[data-o="dates"]', 'dmy');
      await set('select[data-sheet="0"]', 'Product List'); await set('select[data-sheet="3"]', 'Sales'); await set('select[data-sheet="4"]', 'Stock Shop');
      await set('select[data-sheet="5"]', 'Vendors'); await set('select[data-sheet="6"]', '__skip__'); await set('select[data-sheet="7"]', '__skip__');
      await set('select[data-extra="4"]', 'Stock Warehouse'); await tick('[data-o="salesLines"]'); await tick('[data-o="sumLocations"]');
      await page.$eval('[data-m="suggest"]', b => b.click()); await sleep(200);
      chk(mode + ': a sale-date column is suggested for the month', await page.$eval('select[data-col="3:0"]', s => s.value) === 'Sale Date');
      await page.$eval('[data-m="check"]', b => b.click()); await sleep(300);
      const res = await page.$eval('.scie-mresult', e => e.innerText).catch(() => '');
      chk(mode + ': with the options chosen the data passes the checks', /Ready to analyse/.test(res), res.slice(0, 300));
      chk(mode + ': the check says sales lines become monthly sales and two stock sheets are combined', /sales lines will be added up into monthly sales \(600 product-months\)/.test(res) && /2 of your sheets combined \(Stock Shop, Stock Warehouse\)/.test(res) && /50 items held at several locations will be added up/.test(res));
      chk(mode + ': the check warns that the last month may be incomplete', /October 2026 may be incomplete/.test(res));
      await page.$eval('[data-m="go"]', b => b.click()); await analysed(page);
      const ov = await text(page), side = await page.$eval('#scie-side', e => e.innerText).catch(() => '');
      chk(mode + ': the Overview opens with the top findings', /What needs attention first/.test(ov) && /Act now/.test(ov));
      chk(mode + ': no material charts or tables on the Overview of a business without materials', !/Highest-risk materials|Value by material group|Stock cover: raw materials/.test(ov));
      chk(mode + ': the Overview does not count sheets not supplied as serious data issues', /\n0\nHigh-severity data issues/.test(ov), ov.slice(0, 400));
      chk(mode + ': Production is hidden for a business without production data', !/Production/.test(side));
      chk(mode + ': the Overview has no material counts for a business without materials', !/materials to order now|Materials needing action now/.test(ov));
      { const subs = await page.$$eval('#scie-side [data-go]', a => [...new Set(a.map(e => e.dataset.go))]), hits = [];
        for (const g of subs) { const t = await go(page, g); if (/finished goods?\b/i.test(t)) hits.push(g + ': ' + (t.match(/.{0,40}finished goods?.{0,20}/i) || [''])[0]); }
        await go(page, 'overview/dashboard');
        chk(mode + ': retail wording: no screen says "finished goods" (products instead)', subs.length >= 8 && !hits.length, hits.slice(0, 4)); }
      chk(mode + ': the Health Check print is offered', !!(await page.$('[data-act="print-overview"]')));
      const fi = await go(page, 'scenarios/recommendations'), titles = findingTitles(fi);
      chk(mode + ': the same priority findings as the hand-prepared workbook', JSON.stringify(titles) === JSON.stringify(reference), { titles, reference });
      chk(mode + ': missing sheets are one "not supplied" Monitor finding', /4 parts of the data not supplied: Materials, BOM, Purchase Orders, Production Orders/.test(fi));
      const buy = await go(page, 'procurement/buy');
      chk(mode + ': What to buy explains there are no materials instead of empty charts', /No materials in this workbook\./.test(buy) && !/Unavailable: the engine has no values|No values to show/.test(buy) && !/No rows\./.test(buy));
      const rc = await go(page, 'procurement/reconciliation');
      chk(mode + ': the reconciliation explains no purchase orders were supplied', /No purchase orders supplied\./.test(rc) && !/Unavailable: the engine has no values|No values to show/.test(rc));
      chk(mode + ': the comparison explains it covers materials', /No materials in this workbook\./.test(await go(page, 'scenarios/comparison')));
      const conf = await go(page, 'data/confidence');
      chk(mode + ': the full confidence list is unchanged (production and material areas still listed there)', /Production feasibility/.test(conf) && /Raw-material usage/.test(conf));
      await go(page, 'overview/dashboard');
      const ovc = await page.$eval('[data-vm="ov-confidence"]', e => e.innerText).catch(() => '');
      chk(mode + ': the Overview confidence list leaves out areas that do not apply', ovc && !/Production feasibility|Raw-material usage|Material requirements planning/.test(ovc), ovc.slice(0, 200));
      await page.evaluate(() => { window.print = () => {}; document.querySelector('[data-act="print-overview"]').click(); }); await sleep(250);
      await page.emulateMediaType('print');
      const shown = await page.evaluate(() => [...document.querySelectorAll('#scie-view .scie-panel')].filter(p => getComputedStyle(p).display !== 'none').map(p => p.dataset.vm));
      chk(mode + ': the Health Check prints the headline figures, top findings, highest-risk products and confidence only', JSON.stringify(shown) === JSON.stringify(['ov-findings', 'ov-top-fg', 'ov-confidence']), shown);
      await page.emulateMediaType('screen');
      const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      chk(mode + ': the screens fit the width', !wide);
      chk(mode + ': no browser errors', errs.length === 0, errs);
      await page.close();
    }
  } catch (e) { chk('journey ran to the end', false, String(e && e.stack || e).slice(0, 300)); }
  finally { await browser.close(); server.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log(`\nbrowser-retail-journey: ${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
