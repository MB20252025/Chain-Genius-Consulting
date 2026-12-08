// Real-browser customer journey (first customer release, 8 Dec 2026): headless Chrome, desktop and Pixel 5 EMULATION.
// Emulation is NOT a physical Android device.
// A customer-style copy of the fictional Northstar workbook (renamed sheets and columns, an extra column) is uploaded through the
// real file input; the matching screen opens; checking before matching lists what is missing; the customer accepts the suggestions;
// the data passes the checks; the analysis runs; the Overview shows the top findings with urgency and data confidence; the
// findings screen shows the same figures as the original workbook; the findings report prints to PDF; the workbook export
// downloads; the welcome screen's demonstration button and template download work. No files are written to the repository.
// Run: NODE_PATH=<node_modules with puppeteer-core, @sparticuz/chromium and xlsx> node browser-journey-chrome.js
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os'), X = require('xlsx');
const ROOT = path.resolve(__dirname, '..'), NS = path.join(__dirname, 'fixtures', 'northstar', 'Chain_Genius_Project_001_Northstar_Dataset_1.xlsx');
let ok = 0, bad = 0; const chk = (n, c, d) => { c ? ok++ : bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  >> ' + (d === undefined ? '' : typeof d === 'string' ? d : JSON.stringify(d)))); };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
const server = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(ROOT, u === '/' ? 'index.html' : u); if (!f.startsWith(ROOT)) { s.writeHead(403); return s.end(); } fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(b); }); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
// the same customer-style renaming as test-mapping.js
const src = fs.readFileSync(path.join(__dirname, 'test-mapping.js'), 'utf8'), REN = eval('(' + src.slice(src.indexOf('const REN = {') + 12, src.indexOf('\n};', src.indexOf('const REN = {')) + 2) + ')');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scie-journey-')), CUST = path.join(tmp, 'Acme stock export.xlsx');
{ const wb = X.readFile(NS, { cellDates: true }), out = X.utils.book_new();
  for (const [sn, [nn, ren]] of Object.entries(REN)) X.utils.book_append_sheet(out, X.utils.json_to_sheet(X.utils.sheet_to_json(wb.Sheets[sn], { defval: null, raw: true }).map(r => { const o = { Notes: '' }; for (const k of Object.keys(r).reverse()) o[ren[k] || k] = r[k]; return o; })), nn);
  X.writeFile(out, CUST); }
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const URL = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const m = require('@sparticuz/chromium'), chromium = m.default || m, puppeteer = require('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell' });
  console.log('Browser:', await browser.version());
  try {
    for (const mode of ['desktop', 'mobile']) {
      console.log('\n===== ' + mode.toUpperCase() + (mode === 'mobile' ? ' (Pixel 5 EMULATION)' : ' (1280x800)') + ' =====');
      const page = await browser.newPage(), errs = [], dl = fs.mkdtempSync(path.join(tmp, 'dl-'));
      page.on('pageerror', e => errs.push('pageerror: ' + String(e.message).slice(0, 140))); page.on('console', x => { if (x.type() === 'error') errs.push('console: ' + x.text().slice(0, 140)); });
      if (mode === 'mobile') await page.emulate(puppeteer.KnownDevices['Pixel 5']); else await page.setViewport({ width: 1280, height: 800 });
      const cdp = await page.createCDPSession(); await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
      await page.goto(URL, { waitUntil: 'networkidle0' });
      // welcome: template download
      await page.evaluate(() => { document.querySelector('.scie-guide').open = true; document.getElementById('tpl').click(); });
      for (let i = 0; i < 40 && !fs.readdirSync(dl).some(f => /\.xlsx$/.test(f)); i++) await sleep(150);
      const tf = fs.readdirSync(dl).find(f => /\.xlsx$/.test(f)); const tw = tf && X.readFile(path.join(dl, tf));
      chk(mode + ': blank template downloads with the eight sheets', !!tw && tw.SheetNames.length === 8 && tw.SheetNames.includes('Purchase Orders'), tf);
      // customer upload -> matching
      const inp = await page.$('#f'); await inp.uploadFile(CUST);
      await page.waitForSelector('#scie-map', { timeout: 30000 }).catch(() => {});
      chk(mode + ': a workbook with its own names opens the matching screen', !!(await page.$('#scie-map')));
      chk(mode + ': Analyse is disabled until the data has been checked', await page.$eval('[data-m="go"]', b => b.disabled));
      await page.$eval('[data-m="check"]', b => b.click()); await sleep(200);
      chk(mode + ': checking before matching lists what is missing, in plain words', /Please fix before continuing/.test(await page.$eval('.scie-mresult', e => e.innerText)) && /choose which of your sheets holds this information/.test(await page.$eval('.scie-mresult', e => e.innerText)));
      const pre = await page.$$eval('#scie-map select[data-sheet]', a => a.filter(s => s.value).length);
      chk(mode + ': no sheet with a different name is selected automatically', pre === 0, pre);
      await page.$eval('[data-m="suggest"]', b => b.click()); await sleep(200); await page.$eval('[data-m="check"]', b => b.click()); await sleep(300);
      chk(mode + ': after accepting the suggestions the data passes the checks', /Ready to analyse/.test(await page.$eval('.scie-mresult', e => e.innerText)));
      await page.$eval('[data-m="go"]', b => b.click());
      await page.waitForFunction(() => document.body.classList.contains('scie-on') && /What needs attention first/.test((document.getElementById('scie-view') || {}).innerText || ''), { timeout: 90000 }).catch(() => {});
      const ov = await page.$eval('#scie-view', e => e.innerText).catch(() => '');
      chk(mode + ': analysis opens the Overview with the top findings, urgency and data confidence', /What needs attention first/.test(ov) && /Act now/.test(ov) && /Data confidence: (Low|Medium|High)/.test(ov));
      await page.evaluate(() => { const b = document.querySelector('[data-go="scenarios/recommendations"]'); b && b.click(); }); await sleep(500);
      const fi = await page.$eval('#scie-view', e => e.innerText);
      chk(mode + ': findings and money figures match the original workbook', /42 materials need ordering now \(15 suppliers\)/.test(fi) && /£1,010,247/.test(fi) && /£1,988,107/.test(fi) && /£106,934/.test(fi));
      chk(mode + ': the findings screen explains urgency versus data confidence and says it does not place orders', /Two separate labels on every finding/.test(fi) && /it suggests, you decide/.test(fi));
      const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      chk(mode + ': the findings page fits the screen width (tables scroll inside their own box)', !wide);
      await page.evaluate(() => { window.print = () => {}; }); await page.$eval('[data-act="print-findings"]', b => b.click()); await sleep(200);
      const pdf = await page.pdf({ format: 'A4' }); await page.evaluate(() => document.body.classList.remove('scie-print-findings'));
      chk(mode + ': the findings report prints to PDF', pdf.length > 20000, pdf.length);
      await page.evaluate(() => { const b = document.createElement('button'); b.dataset.go = 'reports/workbook'; document.getElementById('scie-view').appendChild(b); b.click(); }); await sleep(500);
      const before = fs.readdirSync(dl).length; await page.$eval('[data-act="export"]', b => b.click());
      for (let i = 0; i < 60 && fs.readdirSync(dl).filter(f => /\.xlsx$/.test(f)).length <= before; i++) await sleep(200);
      const ef = fs.readdirSync(dl).find(f => /Engine_Output.*\.xlsx$/.test(f)); const ew = ef && X.readFile(path.join(dl, ef));
      chk(mode + ': the workbook export downloads with SCIE\'s result sheets', !!ew && ew.SheetNames.includes('ENG_RM') && ew.SheetNames.includes('ENG_FG'), ef);
      chk(mode + ': no browser errors', errs.length === 0, errs);
      await page.close();
    }
    // demonstration button on a fresh page
    const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 800 }); await page.goto(URL, { waitUntil: 'networkidle0' });
    await page.$eval('#demo', b => b.click()); await page.waitForFunction(() => document.body.classList.contains('scie-on'), { timeout: 60000 }).catch(() => {});
    chk('demonstration button loads the fictional business and labels it as demonstration data', await page.evaluate(() => document.body.classList.contains('scie-on') && /Demonstration data/i.test(document.body.innerText)));
  } finally { await browser.close(); server.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log(`\n${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) {} process.exit(2); });
