// Stage 3C Phase 1 D (28 Nov 2026) real-browser test: the blank-month question on Data Management > Duplicates & gaps.
// Headless Chrome, desktop 1280x800 and Pixel 5 EMULATION (not a physical Android device). SYNTHETIC DATA ONLY: a workbook of
// 60 library series with 10% of their months blank (tests/stage3c/make-library-workbook.js; written to a temporary folder).
// Workflow per mode: upload -> the question shows the engine's counts -> answer "zero" -> profiles count blanks as zero while
// every approved result is unchanged -> a per-product "not known" -> reload and upload again (answers kept) -> clear -> the
// Northstar workbook (no blank months) shows no question. Expected values are this test's own (counted from the workbook).
// Run: NODE_PATH=<node_modules with puppeteer-core, @sparticuz/chromium, xlsx> node browser-stage3c-chrome.js [screenshotDir]
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os'), XLSX = require('xlsx');
const ROOT = path.resolve(__dirname, '..'), BASE = '/chain-genius/applications/inventory-intelligence-engine/';
const NS = path.join(__dirname, 'fixtures', 'northstar', 'Chain_Genius_Project_001_Northstar_Dataset_1.xlsx');
const SHOTS = process.argv.filter(a => !a.startsWith('--'))[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'stage3c-browser-'));
fs.mkdirSync(SHOTS, { recursive: true });
const L = require('./stage3c/demand-library.js'), W = require('./stage3c/make-library-workbook.js');
const series = L.build(L.SEEDS.evaluate).series.filter(s => s.set === 'library' && s.variant === 'miss10').filter((s, i) => i % 8 === 0).slice(0, 60);
const FX = path.join(SHOTS, 'stage3c-blank-months-60.xlsx'); XLSX.writeFile(W.workbook(series, { title: '60 x 36 with blank months' }), FX);
const FX2 = path.join(SHOTS, 'stage3c-blank-months-59.xlsx'); XLSX.writeFile(W.workbook(series.slice(1), { title: '59 x 36 (one product removed)' }), FX2);
/* this test's own count: blank months after each product's first recorded month (the question's scope) */
const want = (() => { let p = 0, m = 0, z = 0; series.forEach(s => { const f = s.values.findIndex(v => v !== null); const k = f < 0 ? 0 : s.values.slice(f).filter(v => v === null).length; if (k) { p++; m += k; }
  /* profiles use the answer only after the first SALE (months before it are outside the profile window): products with a blank after it */
  const g = s.values.findIndex(v => v !== null && v > 0); if (g >= 0 && s.values.slice(g + 1).some(v => v === null)) z++; }); return { p, m, z }; })();
let ok = 0, bad = 0; const chk = (n, c, d) => { c ? ok++ : bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  >> ' + JSON.stringify(d === undefined ? '' : d).slice(0, 300))); };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); if (!u.startsWith(BASE)) { s.writeHead(404); return s.end('nf'); }
  let f = path.join(ROOT, u.slice(BASE.length) || 'index.html'); if (f.endsWith(path.sep)) f += 'index.html';
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end('nf'); }
  s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const URL = `http://127.0.0.1:${server.address().port}${BASE}index.html`;
  const m = require('@sparticuz/chromium'), chromium = m.default || m, puppeteer = require('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell' });
  try {
    for (const mode of ['desktop', 'mobile']) {
      const page = await browser.newPage(), errs = [], T = s => `${mode}: ${s}`;
      if (mode === 'mobile') await page.emulate(puppeteer.KnownDevices['Pixel 5']); else await page.setViewport({ width: 1280, height: 800 });
      page.on('pageerror', e => errs.push(e.message)); page.on('console', q => { if (q.type() === 'error') errs.push(q.text()); });
      const load = async file => { await page.goto(URL, { waitUntil: 'load' }); await page.waitForFunction(() => window.CGShell, { timeout: 15000 }); const inp = await page.$('#f'); await inp.uploadFile(file); await page.waitForSelector('body.scie-on #scie-view .scie-kpi', { timeout: 60000 }); await sleep(200); };
      const goDup = async () => { await page.evaluate(() => CGShell.go('data', 'duplicates')); await sleep(200); };
      const press = async sel => { const el = await page.$(sel); if (!el) return false; mode === 'mobile' ? await el.tap() : await el.click(); await sleep(300); return true; };
      const state = () => page.evaluate(() => { const B = CGEngine.blanks.status(), P = CGEngine.profiles(), R = CGEngine.currentResult(), panel = document.querySelector('[data-blank-panel]');
        return { answer: B.answer, overrides: B.overrides.length, products: B.products, months: B.blankMonths, zeroProfiles: Object.values(P.products).filter(p => p.blankAsZero > 0).length,
          approved: JSON.stringify({ hc: R.fg.map(x => x.hc), m: R.fg.map(x => x.m), ss: R.fg.map(x => x.ssR), f: Object.values(CGEngine.current().forecasts).map(f => f.f || null) }),
          panel: panel ? panel.innerText : null, store: localStorage.getItem('scie.blankMonthPolicy.v1'), first: (document.querySelector('[data-blank-override]') || {}).dataset ? document.querySelector('[data-blank-override]').dataset.blankOverride : null,
          overflow: document.documentElement.scrollWidth - window.innerWidth }; });
      await page.goto(URL, { waitUntil: 'load' }); await page.evaluate(() => localStorage.clear());
      await load(FX); await goDup();
      let s = await state(); const base = s.approved;
      chk(T('the question is shown with the engine counts'), s.panel && s.panel.includes('What does a blank month mean?') && s.products === want.p && s.months === want.m && s.panel.includes(`${want.p} product(s) have ${want.m.toLocaleString('en-GB')} blank month(s)`), { want, products: s.products, months: s.months, panel: s.panel && s.panel.slice(0, 200) });
      chk(T('not answered: blank months unknown; no profile counts a blank as zero'), s.answer === null && s.zeroProfiles === 0 && s.panel.includes('Not answered yet'), s);
      chk(T('the panel says it is a preview and changes no figure'), /preview/i.test(s.panel) && s.panel.includes('still treats a blank month as unknown'));
      await page.screenshot({ path: path.join(SHOTS, `${mode}-blank-question.png`), fullPage: false });
      chk(T('answer "zero" pressed'), await press('[data-blank-answer="zero"]'));
      s = await state();
      chk(T('answer recorded and saved'), s.answer === 'zero' && s.store && s.store.includes('"c":"zero"') && s.panel.includes('Answer recorded'), { answer: s.answer, store: s.store && s.store.slice(0, 120) });
      chk(T('profiles now count blanks after the first sale as zero'), s.zeroProfiles === want.z && want.z > 0, { zero: s.zeroProfiles, want: want.z });
      chk(T('every approved result is unchanged by the answer'), s.approved === base);
      const one = s.first;
      chk(T('per-product "not known" pressed'), await press(`[data-blank-override="${one}"][data-choice="unknown"]`));
      s = await state();
      chk(T('override recorded; that product no longer counts blanks as zero'), s.overrides === 1 && s.zeroProfiles === want.z - 1 && s.panel.includes('(this product only)'), { o: s.overrides, z: s.zeroProfiles });
      await load(FX); await goDup(); s = await state();
      chk(T('after reload and the same upload, the answer and override are kept'), s.answer === 'zero' && s.overrides === 1 && s.approved === base, { a: s.answer, o: s.overrides });
      chk(T('the screen fits the width (no sideways scrolling)'), s.overflow <= 1, s.overflow);
      { const el = await page.$('[data-blank-panel]'); if (el) await el.screenshot({ path: path.join(SHOTS, `${mode}-blank-answered.png`) }); }
      chk(T('"Use general answer" pressed'), await press(`[data-blank-override="${one}"][data-choice="follow"]`));
      chk(T('"Clear my answer" pressed'), await press('[data-blank-answer="clear"]'));
      s = await state();
      chk(T('cleared: no answer, no override, nothing counted as zero'), s.answer === null && s.overrides === 0 && s.zeroProfiles === 0, s);
      /* the product list changes (one product removed): earlier answers are offered and used only when the customer chooses */
      chk(T('answer "zero" again'), await press('[data-blank-answer="zero"]'));
      await load(FX2); await goDup(); s = await state();
      chk(T('changed product list: earlier answers offered, not applied'), s.answer === null && /Earlier answers/.test(s.panel) && !!(await page.$('[data-blank-adopt]')), s.panel && s.panel.slice(0, 300));
      chk(T('"Use these answers" pressed'), await press('[data-blank-adopt]'));
      s = await state(); chk(T('earlier answer now used for this workbook'), s.answer === 'zero' && s.panel.includes('Earlier answers used'), s.answer);
      chk(T('clear on the new workbook'), await press('[data-blank-answer="clear"]'));
      /* background reading (Web Worker), cancellation and the on-page fallback give the same analysis */
      const LIB = path.join(__dirname, 'fixtures', 'stage3c', 'stage3c-library-480x36.xlsx'), snapR = () => page.evaluate(() => JSON.stringify({ fg: R.fg.map(x => [x.id, x.ssR, x.ropR, x.exQty, x.hc]), dq: R.dq, alt: R.alt.fg.map(x => x.ropR), altS: R.altS.fg.map(x => x.ropR) }));
      await page.evaluate(() => localStorage.setItem('scie.readOnPage', '0')); await load(FX);
      const pathW = await page.evaluate(() => document.body.dataset.readPath), rW = await snapR();
      chk(T('the workbook is read in a background thread'), pathW === 'worker', pathW);
      await page.evaluate(() => localStorage.setItem('scie.readOnPage', '1')); await load(FX);
      chk(T('on-page fallback: same analysis as the background read'), (await page.evaluate(() => document.body.dataset.readPath)) === 'page' && (await snapR()) === rW);
      await page.evaluate(() => localStorage.setItem('scie.readOnPage', '0'));
      { const inp = await page.$('#f'); await inp.uploadFile(LIB); await page.waitForSelector('#stCancel', { timeout: 20000 }); await page.evaluate(() => document.querySelector('#stCancel').click()); await page.waitForFunction(() => /cancelled/i.test(document.querySelector('#st').textContent), { timeout: 60000 }); await sleep(300);
        const after = await page.evaluate(() => ({ st: document.querySelector('#st').textContent, n: R.fg.length }));
        chk(T('cancel: reading stops and the previous analysis is unchanged'), /previous analysis/.test(after.st) && after.n === series.length && (await snapR()) === rW, after); }
      /* Stage 3C preview (hidden by default): shadow recommendations, what-if, evidence, forecast history download and upload */
      await page.evaluate(() => localStorage.removeItem('scie.preview3c')); await load(FX); await page.evaluate(() => CGShell.go('planning', 'policy')); await sleep(300);
      chk(T('preview hidden unless switched on'), (await page.$('[data-p3c-panel]')) === null);
      await page.evaluate(() => localStorage.setItem('scie.preview3c', '1')); await page.evaluate(() => CGShell.go('planning', 'policy')); await sleep(300);
      const pv = await page.evaluate(() => { const p = document.querySelector('[data-p3c-panel]'); return p ? { t: p.innerText, d: p.querySelectorAll('details').length, base: JSON.stringify(R.fg.map(x => [x.ssR, x.ropR])) } : null; });
      chk(T('preview panel: labelled not approved, cash view, ranked evidence'), pv && /not approved/.test(pv.t) && /Cash and working capital/.test(pv.t) && pv.d >= 10, pv && pv.t.slice(0, 200));
      chk(T('what-if 98% pressed'), await press('[data-set="p3cSvc=0.98"]'));
      const pv2 = await page.evaluate(() => { const p = document.querySelector('[data-p3c-panel]'); return { t: p.innerText, base: JSON.stringify(R.fg.map(x => [x.ssR, x.ropR])) }; });
      chk(T('what-if changes the shadow figures only'), pv2.t !== pv.t && pv2.base === pv.base);
      const DL = path.join(SHOTS, `downloads-${mode}`); fs.mkdirSync(DL, { recursive: true }); const dl = await page.target().createCDPSession(); await dl.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
      chk(T('"Add this analysis to the history" pressed'), await press('[data-p3c-capture]'));
      chk(T('history summary shown'), /1 snapshot\(s\)/.test(await page.evaluate(() => document.querySelector('[data-p3c-panel]').innerText)));
      const before = new Set(fs.readdirSync(DL)); chk(T('"Download history" pressed'), await press('[data-p3c-download]'));
      let gz = null; for (let i = 0; i < 40 && !gz; i++) { await sleep(250); gz = fs.readdirSync(DL).find(n => !before.has(n) && /\.gz$/.test(n)); }
      const bytes = gz ? fs.readFileSync(path.join(DL, gz)) : null;
      chk(T('the history downloads compressed (gzip bytes 1f 8b) and decompresses to the history format'), bytes && bytes[0] === 0x1f && bytes[1] === 0x8b && JSON.parse(require('zlib').gunzipSync(bytes).toString()).format === 'scie-forecast-history', gz);
      if (bytes) { const inp = await page.$('input[data-p3c-load]'); await inp.uploadFile(path.join(DL, gz)); await sleep(800); }
      chk(T('loading the downloaded history verifies every record'), /History loaded: 1 record\(s\) verified/.test(await page.evaluate(() => document.querySelector('[data-p3c-panel]').innerText)));
      await page.evaluate(() => localStorage.removeItem('scie.preview3c'));
      await load(NS); await goDup(); s = await state();
      chk(T('Northstar (no blank months): no question shown'), s.panel === null && s.products === 0);
      chk(T('no page errors'), errs.length === 0, errs);
      await page.close();
    }
  } finally { await browser.close(); server.close(); }
  console.log(`browser-stage3c-chrome: ${ok} passed, ${bad} failed (screenshots and the synthetic workbook: ${SHOTS})`);
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('browser-stage3c-chrome FAILED', e); process.exit(1); });
