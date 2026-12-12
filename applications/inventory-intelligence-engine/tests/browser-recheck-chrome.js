// Real-browser quarterly re-check (owner approval 11 Dec 2026): headless Chrome, desktop and Pixel 5 EMULATION (not a physical
// Android device). The fictional Northstar workbook is analysed, then a fictional copy three months later (stock received for
// five at-risk products, five healthy products run down). Reports offers the earlier analysis; the comparison shows the
// headline changes, what improved, new risks and findings resolved and new; the counts equal an independent count from the two
// engine runs; the report becomes a Quarterly Stock Review that opens with the changes; the record can be saved as a file and
// loaded back; a file that is not a record is refused. Browser storage is the test page's own and is cleared before and after. No files are written to the
// repository.
// Run: NODE_PATH=<node_modules with puppeteer-core, @sparticuz/chromium and xlsx> node browser-recheck-chrome.js
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os'), X = require('xlsx');
const ROOT = path.resolve(__dirname, '..'), NS = path.join(__dirname, 'fixtures', 'northstar', 'Chain_Genius_Project_001_Northstar_Dataset_1.xlsx');
let ok = 0, bad = 0; const chk = (n, c, d) => { c ? ok++ : bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  >> ' + (d === undefined ? '' : typeof d === 'string' ? d : JSON.stringify(d)))); };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
const server = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(ROOT, u === '/' ? 'index.html' : u); if (!f.startsWith(ROOT)) { s.writeHead(403); return s.end(); } fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(b); }); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scie-recheck-')), LATER = path.join(tmp, 'Northstar three months later (fictional).xlsx'), NOTREC = path.join(tmp, 'not-a-record.json');
{ const wb = X.readFile(NS, { cellDates: true }), up = new Set(['FG003', 'FG027', 'FG048', 'FG040', 'FG023']), down = new Set(['FG010', 'FG011', 'FG012', 'FG013', 'FG014']);
  const head = X.utils.sheet_to_json(wb.Sheets.Inventory, { header: 1 })[0], snap = new Date(Date.UTC(2027, 0, 31));
  const rows = X.utils.sheet_to_json(wb.Sheets.Inventory, { defval: null, raw: true }).map(r => Object.assign({}, r, { Snapshot_Date: snap }, up.has(r.Item_ID) ? { On_Hand_Qty: 3000, Allocated_Qty: 0 } : down.has(r.Item_ID) ? { On_Hand_Qty: 0, Allocated_Qty: 0, On_Order_Qty: 0 } : {}));
  wb.Sheets.Inventory = X.utils.json_to_sheet(rows, { header: head, cellDates: true }); X.writeFile(wb, LATER); fs.writeFileSync(NOTREC, '{"hello": 1}'); }

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const URL = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const m = require('@sparticuz/chromium'), chromium = m.default || m, puppeteer = require('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell' });
  console.log('Browser:', await browser.version());
  const text = page => page.$eval('#scie-view', e => e.innerText).catch(() => '');
  const go = async (page, g) => { await page.evaluate(g => { const b = document.querySelector(`[data-go="${g}"]`); b && b.click(); }, g); await sleep(450); return text(page); };
  const act = async (page, a, sel) => { await page.evaluate((a, sel) => { const b = document.querySelector(sel || `[data-act="${a}"]`); b && b.click(); }, a, sel); await sleep(500); };
  const analyse = async (page, file) => { await page.evaluate(() => document.body.classList.remove('scie-on')); await (await page.$('#f')).uploadFile(file);
    await page.waitForFunction(() => document.body.classList.contains('scie-on') && /What needs attention first/.test((document.getElementById('scie-view') || {}).innerText || ''), { timeout: 90000 }).catch(() => {}); await sleep(300);
    return page.evaluate(() => { const r = CGEngine.current().result; return { fg: r.fg.map(x => [x.id, x.sev]), rm: r.rm.map(x => [x.id, x.sev]), snap: r.snap.toISOString().slice(0, 10) }; }); };
  try {
    for (const mode of ['desktop', 'mobile']) {
      console.log('\n===== ' + mode.toUpperCase() + (mode === 'mobile' ? ' (Pixel 5 EMULATION)' : ' (1280x800)') + ' =====');
      const page = await browser.newPage(), errs = [], dl = fs.mkdtempSync(path.join(tmp, 'dl-'));
      page.on('pageerror', e => errs.push('pageerror: ' + String(e.message).slice(0, 140))); page.on('console', x => { if (x.type() === 'error') errs.push('console: ' + x.text().slice(0, 140)); });
      if (mode === 'mobile') await page.emulate(puppeteer.KnownDevices['Pixel 5']); else await page.setViewport({ width: 1280, height: 800 });
      const cdp = await page.createCDPSession(); await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
      await page.goto(URL, { waitUntil: 'networkidle0' }); await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'networkidle0' });
      const A = await analyse(page, NS);
      let rep = await go(page, 'reports/report');
      chk(mode + ': with one analysis there is nothing to compare yet', /Quarterly re-check/.test(rep) && /No earlier analysis is stored in this browser yet/.test(rep));
      await act(page, 'recheck-demo'); await sleep(500); const dm = await text(page);
      chk(mode + ': the demonstration offers a fictional earlier analysis: the products then at risk are improved, the ones now critical are new risks', /analysis three months earlier \(fictional\)/.test(dm) && /stock date 2026-07-31/.test(dm) && /FG010/.test(dm.split('What has improved')[1].split('New risks')[0]) && /FG003/.test(dm.split('New risks')[1].split('Findings resolved')[0]), dm.slice(0, 400));
      await act(page, 'doc-close');
      // agreed actions at the first review meeting
      await go(page, 'reports/report');
      const ids = await page.$$eval('input[data-agree][data-field="action"]', a => a.map(e => e.dataset.agree));
      const type = async (id, field, v) => { const el = await page.$(`input[data-agree="${id}"][data-field="${field}"]`); if (field === 'due') await el.evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, v); else await el.type(v); };
      await type(ids[0], 'action', 'Place the urgent purchase orders today'); await type(ids[0], 'owner', 'Purchasing'); await type(ids[0], 'due', '2026-11-07');
      await type(ids[1], 'action', 'Expedite the two critical products'); await sleep(800);
      chk(mode + ': every finding can have an agreed action, who and by when', ids.length === 8 /* 9 until 12 Dec 2026: the on-order duplicate was removed */ && /Saved with this analysis/.test(await text(page)), ids.length);
      await act(page, 'doc-diagnostic'); const dA = await text(page);
      chk(mode + ': the report lists the agreed actions as its last section', /6\. Agreed actions/.test(dA) && /Place the urgent purchase orders today/.test(dA.split('6. Agreed actions')[1] || '') && /Purchasing/.test(dA) && /2026-11-07/.test(dA), dA.slice(-500));
      await act(page, 'doc-close');
      // the same workbook analysed again keeps the actions already agreed for it
      await analyse(page, NS); await go(page, 'reports/report');
      const kept = await page.$eval(`input[data-agree="${ids[0]}"][data-field="action"]`, e => e.value).catch(() => '');
      const keptDue = await page.$eval(`input[data-agree="${ids[0]}"][data-field="due"]`, e => e.value).catch(() => '');
      chk(mode + ': analysing the same workbook again keeps the agreed actions (not wiped)', kept === 'Place the urgent purchase orders today' && keptDue === '2026-11-07', [kept, keptDue]);
      const B = await analyse(page, LATER);
      rep = await go(page, 'reports/report');
      chk(mode + ': after the second analysis Reports offers the earlier one, labelled', /Compare with Chain_Genius_Project_001_Northstar_Dataset_1\.xlsx \(stock date 2026-10-31\) · demonstration data/.test(rep), rep.slice(0, 600));
      await act(page, null, '[data-act="recheck"]'); const c = await text(page);
      const sb = new Map(A.fg.concat(A.rm)), all = B.fg.concat(B.rm), both = all.filter(([id]) => sb.has(id));
      const resolved = both.filter(([id, s]) => s != null && s < 2 && sb.get(id) != null && sb.get(id) >= 2).length, fresh = all.filter(([id, s]) => s != null && s >= 2 && !(sb.get(id) != null && sb.get(id) >= 2)).length;
      const sum = (c.match(/(\d+) items no longer at high or critical risk · (\d+) new items at high or critical risk · (\d+) findings resolved · (\d+) new findings/) || []).slice(1).map(Number);
      chk(mode + ': the next review shows progress on the actions agreed last time, with what this analysis shows', /Progress on the actions agreed last time/.test(c) && /Place the urgent purchase orders today/.test(c) && /Expedite the two critical products/.test(c) && /Still raised|Finding no longer raised/.test(c), c.slice(0, 900));
      chk(mode + ': the comparison opens with what changed', /Re-check: what has changed since the last analysis/.test(c) && sum.length === 4, c.slice(0, 400));
      chk(mode + ': improved and new-risk counts equal an independent count from the two analyses', sum[0] === resolved && sum[1] === fresh && resolved >= 3 && fresh >= 5, { shown: sum, resolved, fresh });
      chk(mode + ': the products that received stock are listed as improved, the products that ran down as new risks', /FG003/.test(c.split('What has improved')[1].split('New risks')[0]) && /FG010/.test(c.split('New risks')[1].split('Findings resolved')[0]));
      chk(mode + ': headline figures show earlier, now and change, with better or worse', /Items at high or critical risk/.test(c) && /\b(Better|Worse|No change)\b/.test(c) && /Earlier\tNow\tChange|Earlier\nNow\nChange|Measure/.test(c));
      chk(mode + ': money changes are not called savings', /A change is a difference between two analyses, not a saving/.test(c));
      chk(mode + ': the comparison fits the screen width', !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)));
      await act(page, null, '[data-act="doc-diagnostic"][data-keep="1"]'); const d = await text(page);
      chk(mode + ': with an earlier analysis the report becomes a Quarterly Stock Review that opens with the changes', /Quarterly Stock Review/.test(d) && /Since the last review:/.test(d) && d.indexOf('1. Changes since the last review') < d.indexOf('2. Headline figures') && /6\. Scope and method/.test(d), d.slice(0, 300));
      await act(page, 'doc-close'); await act(page, null, '.scie-panel [data-act="doc-diagnostic"]'); const dPlain = await text(page);
      chk(mode + ': after a comparison, "Open the diagnostic report" opens the plain Diagnostic report (no stale comparison)', /Supply Chain Diagnostic/.test(dPlain) && !/Quarterly Stock Review\n/.test(dPlain.split('1. Headline figures')[0]) && /1\. Headline figures/.test(dPlain));
      await act(page, 'doc-close');
      if (mode === 'desktop') {
        await act(page, 'record-save'); for (let i = 0; i < 40 && !fs.readdirSync(dl).some(f => /\.json$/.test(f)); i++) await sleep(150);
        const rf = fs.readdirSync(dl).find(f => /^scie-analysis-record-.*\.json$/.test(f)), rj = rf && JSON.parse(fs.readFileSync(path.join(dl, rf), 'utf8'));
        chk('desktop: the analysis saves as a record file holding figures, findings and risk classes only', !!rj && rj.format === 'scie-analysis-record' && rj.snapshot === '2027-01-31' && rj.items.length === all.length && !/On_Hand_Qty|Unit_Cost/.test(JSON.stringify(rj)) && Array.isArray(rj.actions), rf);
        await page.evaluate(() => localStorage.clear()); await go(page, 'overview/dashboard'); rep = await go(page, 'reports/report');
        chk('desktop: with browser storage cleared, the list is empty', /No earlier analysis is stored/.test(rep));
        const inp = await page.$('input[data-record-load]'); await inp.uploadFile(NOTREC); await sleep(600);
        chk('desktop: a file that is not a record is refused with a reason', /not a SCIE analysis record/.test(await text(page)));
        await (await page.$('input[data-record-load]')).uploadFile(path.join(dl, rf)); await sleep(700); const c2 = await text(page);
        chk('desktop: a record file loads and opens the comparison (same stock date is warned about)', /Re-check: what has changed/.test(c2) && /same stock date/.test(c2));
      }
      chk(mode + ': no browser errors', errs.length === 0, errs); await page.evaluate(() => localStorage.clear()); await page.close();
    }
  } catch (e) { chk('checks ran to the end', false, String(e && e.stack || e).slice(0, 300)); }
  finally { await browser.close(); server.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log(`\nbrowser-recheck: ${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
