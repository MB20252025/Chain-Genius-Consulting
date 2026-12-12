// Real-browser checks of the Diagnostic report and of incomplete manufacturer data (11 Dec 2026): headless Chrome, desktop
// and Pixel 5 EMULATION (not a physical Android device).
// 1. The Diagnostic report (Reports › Management report › Open the diagnostic report) on the fictional Northstar workbook:
//    cover, five numbered sections, every priority finding in full, the same headline figures and findings as the screens,
//    the older summary counts left out, prints to a multi-page PDF, fits a phone screen.
// 2. Fictional Northstar copies with parts missing, made in a temporary folder: no purchase or production orders, and no
//    unit costs. Each screen whose data is missing says so in plain words instead of empty charts and tables.
// No files are written to the repository.
// Run: NODE_PATH=<node_modules with puppeteer-core, @sparticuz/chromium and xlsx> node browser-report-partial-chrome.js
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os'), X = require('xlsx');
const ROOT = path.resolve(__dirname, '..'), NS = path.join(__dirname, 'fixtures', 'northstar', 'Chain_Genius_Project_001_Northstar_Dataset_1.xlsx');
let ok = 0, bad = 0; const chk = (n, c, d) => { c ? ok++ : bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  >> ' + (d === undefined ? '' : typeof d === 'string' ? d : JSON.stringify(d)))); };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
const server = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(ROOT, u === '/' ? 'index.html' : u); if (!f.startsWith(ROOT)) { s.writeHead(403); return s.end(); } fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(b); }); });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scie-partial-'));
const variant = (name, fn) => { const src = X.readFile(NS, { cellDates: true }), out = X.utils.book_new();
  for (const n of src.SheetNames) { const head = X.utils.sheet_to_json(src.Sheets[n], { header: 1 })[0], rows = fn(n, X.utils.sheet_to_json(src.Sheets[n], { defval: null, raw: true }));
    X.utils.book_append_sheet(out, rows.length ? X.utils.json_to_sheet(rows, { header: head, cellDates: true }) : X.utils.aoa_to_sheet([head]), n); }
  const f = path.join(tmp, name + '.xlsx'); X.writeFile(out, f); return f; };
const NO_ORDERS = variant('no-orders', (n, r) => (/^(Purchase|Production) Orders$/.test(n) ? [] : r));
const NO_COSTS = variant('no-costs', (n, r) => (n === 'Inventory' ? r.map(x => Object.assign({}, x, { Unit_Cost_GBP: null })) : r));

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const URL = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const m = require('@sparticuz/chromium'), chromium = m.default || m, puppeteer = require('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell' });
  console.log('Browser:', await browser.version());
  const text = page => page.$eval('#scie-view', e => e.innerText).catch(() => '');
  const go = async (page, g) => { await page.evaluate(g => { const b = document.querySelector(`[data-go="${g}"]`); b && b.click(); }, g); await sleep(450); return text(page); };
  const act = async (page, a) => { await page.evaluate(a => { const b = document.querySelector(`[data-act="${a}"]`); b && b.click(); }, a); await sleep(500); };
  const open = async (mode, file) => { const page = await browser.newPage(), errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + String(e.message).slice(0, 140))); page.on('console', x => { if (x.type() === 'error') errs.push('console: ' + x.text().slice(0, 140)); });
    if (mode === 'mobile') await page.emulate(puppeteer.KnownDevices['Pixel 5']); else await page.setViewport({ width: 1280, height: 800 });
    await page.goto(URL, { waitUntil: 'networkidle0' }); await (await page.$('#f')).uploadFile(file);
    await page.waitForFunction(() => document.body.classList.contains('scie-on') && /What needs attention first/.test((document.getElementById('scie-view') || {}).innerText || ''), { timeout: 90000 }).catch(() => {});
    return { page, errs }; };
  const titles = t => [...t.matchAll(/^\d+\n(?:Act now|Act this week|Monitor)\n[^\n]*\n([^\n]+)/gm)].map(x => x[1]);
  try {
    for (const mode of ['desktop', 'mobile']) {
      console.log('\n===== ' + mode.toUpperCase() + (mode === 'mobile' ? ' (Pixel 5 EMULATION)' : ' (1280x800)') + ' =====');
      // 1. Diagnostic report on Northstar
      { const { page, errs } = await open(mode, NS);
        const ov = await text(page), fi = titles(await go(page, 'scenarios/recommendations'));
        const rep = await go(page, 'reports/report');
        chk(mode + ': the Management report screen offers the diagnostic report', /Open the diagnostic report/.test(rep));
        chk(mode + ': the Diagnostic report is the customer document; the older summary is marked internal', /Diagnostic report \(for the customer\)/.test(rep) && /Internal: older management summary/.test(rep) && /For internal use, not for customers/.test(rep) && rep.indexOf('Diagnostic report (for the customer)') < rep.indexOf('Internal: older management summary'));
        chk(mode + ': the older management summary can still be printed', !!(await page.$('[data-act="print"]')));
        await act(page, 'doc-diagnostic'); const d = await text(page);
        chk(mode + ': the report has a cover and five numbered sections', /Supply Chain Diagnostic/.test(d) && ['1. Headline figures', '2. Priority findings', '3. How far to rely on the results', '4. Questions for the business', '5. Scope and method'].every(h => d.includes(h)), d.slice(0, 300));
        chk(mode + ': the cover names the workbook and says it is demonstration data', /Chain_Genius_Project_001_Northstar_Dataset_1/.test(d) && /demonstration data: simulated, not a real client/.test(d));
        if (mode === 'desktop') { await page.type('input[data-report-for]', 'Northstar Components Ltd'); await sleep(300); const cv = await text(page); await page.evaluate(() => { const i = document.querySelector('input[data-report-for]'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); });
          chk(mode + ': the cover names the customer typed by the consultant and shows the issue date', /Prepared for Northstar Components Ltd/.test(cv) && /Issued: \d{1,2} \w+ \d{4}/.test(cv), cv.slice(0, 400)); }
        chk(mode + ': the report opens with an executive summary: the five most important findings, status, next steps and how to read it', /Executive summary/.test(d) && /What needs doing first/.test(d) && /All findings by status/.test(d) && /Verify first/.test(d) && /Recommended next steps/.test(d) && /What SCIE knows/.test(d) && /What SCIE works out/.test(d) && /What needs checking/.test(d) && /Key terms/.test(d) && d.indexOf('Executive summary') < d.indexOf('1. Headline figures'));
        chk(mode + ': the report lists the same priority findings as the findings screen', JSON.stringify(titles(d)) === JSON.stringify(fi) && fi.length === 8 /* 9 until 12 Dec 2026: the on-order duplicate was removed */, { report: titles(d), screen: fi });
        const kv = t => (t.match(/£[\d,.]+[mk]?\nInventory value/) || [''])[0];
        chk(mode + ': the headline figures match the Overview', kv(d) && kv(d) === kv(ov), [kv(d), kv(ov)]);
        chk(mode + ': the older summary counts are not in the report (one set of figures)', !/Management summary counts/.test(d));
        chk(mode + ': the report says all eight parts of the data were supplied', /All eight parts of the data were supplied/.test(d));
        const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
        chk(mode + ': the report fits the screen width', !wide);
        await page.evaluate(() => { window.print = () => {}; }); await act(page, 'print-diagnostic');
        const opened = await page.$$eval('.scie-report .scie-finding details', a => a.length > 0 && a.every(e => e.open));
        chk(mode + ': printing opens every finding in full', opened);
        const pdf = await page.pdf({ format: 'A4' }), pages = Math.max(0, ...[...Buffer.from(pdf).toString('latin1').matchAll(/\/Count (\d+)/g)].map(x => +x[1]));
        chk(mode + ': the report prints to a multi-page PDF', pages >= 5, pages);
        /* first-customer readiness (12 Dec 2026): in print, the headline tiles still show, the customer-name input and screen-only
           hints do not, and tables are not cut off at the page edge */
        const pr = await page.evaluate(() => { const vis = el => !!el && getComputedStyle(el).display !== 'none'; const ws = [...document.querySelectorAll('.scie-report .w')];
          return { tiles: [...document.querySelectorAll('.scie-report-sec')].find(e => /Headline figures/.test(e.querySelector('h2') ? e.querySelector('h2').textContent : '')).innerText.includes('Inventory value'), input: vis(document.querySelector('.scie-report-for-input')), hint: [...document.querySelectorAll('.scie-report .scie-q')].some(vis), clip: ws.some(w => getComputedStyle(w).overflowX !== 'visible') }; });
        await page.evaluate(() => document.body.classList.add('scie-print-findings', 'scie-print-diagnostic')); // as the print button sets them (printing above has already finished)
        await page.emulateMediaType('print'); const prm = await page.evaluate(() => { const vis = el => !!el && getComputedStyle(el).display !== 'none'; return { tilesShown: [...document.querySelectorAll('.scie-report-sec')].find(e => /Headline figures/.test(e.querySelector('h2') ? e.querySelector('h2').textContent : '')).querySelectorAll('.scie-kpi, [class*="kpi"]').length > 0 && [...[...document.querySelectorAll('.scie-report-sec')].find(e => /Headline figures/.test(e.querySelector('h2') ? e.querySelector('h2').textContent : '')).querySelectorAll('.scie-kpi, [class*="kpi"]')].some(vis), input: vis(document.querySelector('.scie-report-for-input')), hint: [...document.querySelectorAll('.scie-report .scie-q')].some(vis), clip: [...document.querySelectorAll('.scie-report .w')].some(w => getComputedStyle(w).overflowX !== 'visible') }; }); await page.emulateMediaType('screen');
        chk(mode + ': in print the headline figures show, and the cover input, screen hints and table clipping do not', pr.tiles && prm.tilesShown && !prm.input && !prm.hint && !prm.clip, prm);
        await page.evaluate(() => document.body.classList.remove('scie-print-findings', 'scie-print-diagnostic'));
        await act(page, 'doc-close'); chk(mode + ': "Back to reports" returns to the Management report screen', /Open the diagnostic report/.test(await text(page)));
        chk(mode + ': no browser errors (report)', errs.length === 0, errs); await page.close(); }
      if (mode === 'mobile') continue; // the partial-data screens are the same at both widths; checked on desktop
      // 2. no purchase or production orders
      { const { page, errs } = await open(mode, NO_ORDERS);
        const ov = await text(page);
        chk('no orders: the Overview says suppliers cannot be scored without purchase orders', /No purchase orders supplied\. Supplier delivery performance/.test(ov));
        chk('no orders: supplier performance explains why every supplier is Not Assessed', /No purchase orders supplied\. Delivery performance, lead times and fill rates/.test(await go(page, 'procurement/suppliers')));
        chk('no orders: the reconciliation says no purchase orders were supplied', /No purchase orders supplied\. The on-order quantities/.test(await go(page, 'procurement/reconciliation')));
        const at = await go(page, 'production/attainment');
        chk('no orders: schedule attainment says no production orders were supplied, with no empty chart or table', /No production orders supplied\./.test(at) && !/No values to show|No rows\./.test(at));
        await go(page, 'reports/report'); await act(page, 'doc-diagnostic');
        chk('no orders: the report states what was not supplied', /Not supplied: purchase orders, production orders\./.test(await text(page)));
        chk('no orders: no browser errors', errs.length === 0, errs); await page.close(); }
      // 3. no unit costs
      { const { page, errs } = await open(mode, NO_COSTS);
        const ov = await text(page);
        chk('no costs: empty money charts explain that unit costs are missing', /No values to show\. Unit costs or prices needed for these values are missing/.test(ov) && !/the engine has no values/.test(ov));
        chk('no costs: unknown money figures read "Value not available", never £0 or a bare dash', /Value not available\nInventory value/.test(ov) && !/£0\nInventory value/.test(ov));
        const fi = await go(page, 'scenarios/recommendations');
        chk('no costs: the suggested purchasing value is "Value not available", not £0', /Value not available\nSuggested purchasing value/.test(fi) && !/£0\nSuggested purchasing value/.test(fi));
        chk('no costs: findings say the order value is not available instead of £0', /(Suggested new orders|Indicative new orders, to verify first): value not available \(no unit cost recorded for these materials\)/.test(fi) && !/(Suggested new orders|Indicative new orders, to verify first): £0/.test(fi) /* 'Indicative …' since 12 Dec 2026 where on-order figures disagree */);
        chk('no costs: no browser errors', errs.length === 0, errs); await page.close(); }
    }
  } catch (e) { chk('checks ran to the end', false, String(e && e.stack || e).slice(0, 300)); }
  finally { await browser.close(); server.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log(`\nbrowser-report-partial: ${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
