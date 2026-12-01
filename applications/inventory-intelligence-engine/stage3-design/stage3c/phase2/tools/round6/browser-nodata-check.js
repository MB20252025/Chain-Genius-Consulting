// Round 6 (30 Nov 2026): headless-Chromium inspection of the missing-data review table (preview panel) and the blank-month question,
// at desktop (1280 x 800) and mobile emulation (Pixel 5 profile). SYNTHETIC workbook. NOT a registered test and NOT an Android
// device test: Chromium's device emulation only. Usage: node browser-nodata-check.js <output folder outside the repository>
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), XLSX = require('xlsx');
const APP = path.resolve(__dirname, '../../../../..'), OUT = path.resolve(process.argv[2] || '/tmp/r6-browser'); fs.mkdirSync(OUT, { recursive: true });
const W = require(path.join(APP, 'tests/stage3c/make-library-workbook.js')), rep = (v, n) => new Array(n).fill(v);
const series = [
  { id: 'NOD-STOP6', name: 'Rows stopped 6 months ago', pattern: 'missing', values: rep(25, 30).concat(rep(null, 6)) },
  { id: 'NOD-STOP2', name: 'Rows stopped 2 months ago', pattern: 'missing', values: rep(40, 34).concat(rep(null, 2)) },
  { id: 'NOD-GAP', name: 'Gap between recorded months', pattern: 'missing', values: rep(30, 26).concat(rep(null, 4), rep(30, 6)) },
].concat(Array.from({ length: 12 }, (_, i) => ({ id: 'OK-' + String(i + 1).padStart(2, '0'), name: 'Complete ' + (i + 1), pattern: 'full', values: rep(20 + i, 36) })));
const FX = path.join(OUT, 'r6-nodata-15x36.xlsx'); XLSX.writeFile(W.workbook(series, { title: 'Round 6 missing data' }), FX);
const ROOT = APP, BASE = '/app/', MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); if (!u.startsWith(BASE)) { s.writeHead(404); return s.end('nf'); }
  let f = path.join(ROOT, u.slice(BASE.length) || 'index.html'); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end('nf'); }
  s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
const sleep = ms => new Promise(r => setTimeout(r, ms)), report = [];
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const URL = `http://127.0.0.1:${server.address().port}${BASE}index.html`, m = require('@sparticuz/chromium'), chromium = m.default || m, puppeteer = require('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell' });
  try {
    for (const mode of ['desktop', 'mobile']) {
      const page = await browser.newPage(), errs = [];
      if (mode === 'mobile') await page.emulate(puppeteer.KnownDevices['Pixel 5']); else await page.setViewport({ width: 1280, height: 800 });
      page.on('pageerror', e => errs.push(e.message)); page.on('console', q => { if (q.type() === 'error') errs.push(q.text()); });
      await page.goto(URL, { waitUntil: 'load' }); await page.evaluate(() => { localStorage.clear(); localStorage.setItem('scie.preview3c', '1'); });
      await page.goto(URL, { waitUntil: 'load' }); await page.waitForFunction(() => window.CGShell, { timeout: 15000 });
      const inp = await page.$('#f'); await inp.uploadFile(FX); await page.waitForSelector('body.scie-on #scie-view .scie-kpi', { timeout: 60000 }); await sleep(300);
      const inspect = async (label) => { await page.evaluate(() => CGShell.go('planning', 'policy')); await sleep(500);
        /* Round 7: the notice at the top of the screen, and its link to the Data review block */
        await page.evaluate(() => window.scrollTo(0, 0)); await sleep(100);
        const top = await page.evaluate(() => { const n = document.querySelector('[data-p3c-nodata-notice]'); if (!n) return { notice: false }; const r = n.getBoundingClientRect(); return { notice: true, text: n.innerText, yOnPage: Math.round(r.top + scrollY), bottomOnPage: Math.round(r.bottom + scrollY), viewportH: innerHeight }; });
        await page.screenshot({ path: path.join(OUT, `${mode}-${label}-top.png`) });
        if (top.notice) { const a = await page.$('[data-p3c-nodata-notice] a'); mode === 'mobile' ? await a.tap() : await a.click(); await sleep(400);
          top.afterLink = await page.evaluate(() => { const b = document.querySelector('[data-p3c-nodata-block]').getBoundingClientRect(); return { blockTopInViewport: Math.round(b.top), visible: b.top >= -2 && b.top < innerHeight, view: document.querySelector('#scie-view') ? 'still on the screen' : 'left' }; });
          await page.screenshot({ path: path.join(OUT, `${mode}-${label}-after-link.png`) }); }
        report.push({ mode, label, top });
        const info = await page.evaluate(() => { const t = document.querySelector('[data-p3c-nodata]'), panel = document.querySelector('[data-p3c-panel]'); if (!t) return { table: false, panel: !!panel };
          const blk = t.closest('[data-p3c-nodata-block]'), h = blk ? blk.querySelector('h4') : null, note = blk ? [...blk.querySelectorAll('p')].map(x => x.innerText).join(' / ') : null, r = t.getBoundingClientRect(), pr = panel.getBoundingClientRect(), sc = window.scrollY, br = blk ? blk.getBoundingClientRect() : r;
          const cs = getComputedStyle(t.querySelector('td:last-child')), wrap = t.closest('.w'), wr = wrap ? wrap.getBoundingClientRect() : r;
          return { table: true, rows: t.querySelectorAll('tbody tr').length, heading: h ? h.innerText : null, note: note,
            cells: [...t.querySelectorAll('tbody tr')].map(tr => [...tr.children].map(td => td.innerText)),
            pageYOfTable: Math.round(r.top + sc), pageYOfPanel: Math.round(pr.top + sc), pageHeight: document.documentElement.scrollHeight, viewport: [innerWidth, innerHeight],
            tableWidth: Math.round(r.width), wrapperWidth: Math.round(wr.width), wrapperScrolls: wrap ? wrap.scrollWidth > wrap.clientWidth + 1 : null, pageOverflow: document.documentElement.scrollWidth - innerWidth,
            noteFontPx: parseFloat(cs.fontSize), blockText: blk ? blk.innerText : null, blockTopFromPanelTop: Math.round(br.top - pr.top), blockTopOnPage: Math.round(br.top + sc), blockHeight: Math.round(br.height), insideDetails: !!t.closest('details'), detailsOpen: t.closest('details') ? t.closest('details').open : null }; });
        if (info.table) { await page.evaluate(() => (document.querySelector('[data-p3c-nodata-block]') || document.querySelector('[data-p3c-nodata]')).scrollIntoView({ block: 'start' })); await sleep(200); }
        await page.screenshot({ path: path.join(OUT, `${mode}-${label}-table.png`) });
        report.push({ mode, label, info }); };
      await inspect('unknown');
      /* the blank-month question, then the "zero" answer: the table must still show the stopped products, with the explanation */
      await page.evaluate(() => CGShell.go('data', 'duplicates')); await sleep(400);
      const q = await page.evaluate(() => { const p = document.querySelector('[data-blank-panel]'); if (p) p.scrollIntoView({ block: 'start' }); return p ? p.innerText : null; }); await sleep(200);
      await page.screenshot({ path: path.join(OUT, `${mode}-blank-question.png`) });
      const b = await page.$('[data-blank-answer="zero"]'); if (b) { mode === 'mobile' ? await b.tap() : await b.click(); await sleep(400); }
      const prof = await page.evaluate(() => { const P = CGEngine.profiles().products; return Object.fromEntries(['NOD-STOP6', 'NOD-STOP2', 'NOD-GAP'].map(k => [k, { seg: P[k].segment, zero: P[k].blankAsZero }])); });
      report.push({ mode, label: 'blank question', questionText: q, profilesAfterZero: prof });
      await inspect('zero');
      /* Round 7: with the preview switched off, neither the notice nor the panel appears */
      await page.evaluate(() => localStorage.removeItem('scie.preview3c')); await page.evaluate(() => CGShell.go('planning', 'policy')); await sleep(400);
      report.push({ mode, label: 'preview off', noticeShown: !!(await page.$('[data-p3c-nodata-notice]')), panelShown: !!(await page.$('[data-p3c-panel]')) });
      report.push({ mode, errors: errs }); await page.close();
    }
  } finally { await browser.close(); server.close(); }
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1)); console.log('written ' + OUT);
})().catch(e => { console.error(e); process.exit(1); });
