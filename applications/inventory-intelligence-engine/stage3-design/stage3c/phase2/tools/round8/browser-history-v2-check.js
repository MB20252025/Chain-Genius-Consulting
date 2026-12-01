// Round 8 (30 Nov 2026): headless-Chromium check of History V2 in the preview panel, at desktop (1280 x 800) and with Pixel 5
// emulation: capture records signals; the panel shows format 2; "Download a copy for older SCIE versions" gives a version-1 file;
// the normal download is version 2; loading the version-2 file back verifies it. SYNTHETIC workbook. NOT a registered test and NOT an
// Android device test. Usage: node browser-history-v2-check.js <output folder outside the repository>
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), zlib = require('zlib'), XLSX = require('xlsx');
const APP = path.resolve(__dirname, '../../../../..'), OUT = path.resolve(process.argv[2] || '/tmp/r8-browser'); fs.mkdirSync(OUT, { recursive: true });
const W = require(path.join(APP, 'tests/stage3c/make-library-workbook.js')), rep = (v, n) => new Array(n).fill(v);
const FX = path.join(OUT, 'r8-history-15x36.xlsx'); XLSX.writeFile(W.workbook(Array.from({ length: 15 }, (_, i) => ({ id: 'HV-' + (i + 1), name: 'P' + i, pattern: 'x', values: rep(20 + i, 36) })), { title: 'Round 8 history v2' }), FX);
const BASE = '/app/', MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); if (!u.startsWith(BASE)) { s.writeHead(404); return s.end('nf'); }
  const f = path.join(APP, u.slice(BASE.length) || 'index.html'); if (!f.startsWith(APP) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end('nf'); }
  s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
const sleep = ms => new Promise(r => setTimeout(r, ms)), report = []; let ok = 0, bad = 0; const chk = (n, c, d) => { c ? ok++ : bad++; report.push({ check: n, pass: !!c, detail: c ? undefined : d }); };
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const URL = `http://127.0.0.1:${server.address().port}${BASE}index.html`, m = require('@sparticuz/chromium'), chromium = m.default || m, puppeteer = require('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell' });
  try { for (const mode of ['desktop', 'mobile']) {
    const page = await browser.newPage(), errs = [], T = s => mode + ': ' + s; if (mode === 'mobile') await page.emulate(puppeteer.KnownDevices['Pixel 5']); else await page.setViewport({ width: 1280, height: 800 });
    page.on('pageerror', e => errs.push(e.message)); page.on('console', q => { if (q.type() === 'error') errs.push(q.text()); });
    await page.goto(URL, { waitUntil: 'load' }); await page.evaluate(() => { localStorage.clear(); localStorage.setItem('scie.preview3c', '1'); }); await page.goto(URL, { waitUntil: 'load' }); await page.waitForFunction(() => window.CGShell, { timeout: 15000 });
    await (await page.$('#f')).uploadFile(FX); await page.waitForSelector('body.scie-on #scie-view .scie-kpi', { timeout: 60000 }); await page.evaluate(() => CGShell.go('planning', 'policy')); await sleep(400);
    const press = async sel => { const el = await page.$(sel); if (!el) return false; mode === 'mobile' ? await el.tap() : await el.click(); await sleep(500); return true; };
    const text = () => page.evaluate(() => document.querySelector('[data-p3c-panel]').innerText);
    chk(T('no "copy for older versions" button before a history exists'), (await page.$('[data-p3c-download-v1]')) === null);
    chk(T('capture pressed'), await press('[data-p3c-capture]')); const t1 = await text();
    chk(T('capture message says the status signals were recorded'), /status signals recorded/.test(t1), t1.slice(0, 300));
    chk(T('the panel shows history format 2 with 1 signal snapshot'), /History format 2: 1 signal snapshot\(s\), 0 customer status statement\(s\)/.test(t1));
    const DL = path.join(OUT, 'downloads-' + mode); fs.mkdirSync(DL, { recursive: true }); await (await page.target().createCDPSession()).send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
    const grab = async sel => { const before = new Set(fs.readdirSync(DL)); if (!(await press(sel))) return null; let n = null; for (let i = 0; i < 40 && !n; i++) { await sleep(250); n = fs.readdirSync(DL).find(x => !before.has(x) && !/crdownload$/.test(x)); } return n; };
    const nV1 = await grab('[data-p3c-download-v1]'), tV1 = await text(), nV2 = await grab('[data-p3c-download]'), rd = n => { const b = fs.readFileSync(path.join(DL, n)); return JSON.parse((b[0] === 0x1f ? zlib.gunzipSync(b) : b).toString()); };
    const f1 = nV1 ? rd(nV1) : null, f2 = nV2 ? rd(nV2) : null;
    chk(T('"Download a copy for older SCIE versions" gives a version-1 file with no V2 blocks'), f1 && f1.version === 1 && !f1.compat && Object.values(f1.datasets).every(d => !d.v2) && /for-older-versions/.test(nV1), nV1);
    chk(T('the normal download is version 2 with its signal snapshot'), f2 && f2.version === 2 && Object.values(f2.datasets)[0].v2.signals.length === 1, nV2);
    chk(T('the message after the older-version copy says it holds the forecast history only'), /Copy for older SCIE versions: .*forecast history only/.test(tV1), tV1.slice(0, 300));
    if (nV2) { await (await page.$('input[data-p3c-load]')).uploadFile(path.join(DL, nV2)); await sleep(900); }
    const t3 = await text(); chk(T('loading the version-2 file verifies it, V1 and V2 parts'), /History loaded: 1 record\(s\) verified\. Format 2: 1 signal snapshot\(s\) and 0 status statement\(s\) verified\./.test(t3), t3.slice(0, 400));
    await page.evaluate(() => document.querySelector('[data-p3c-download-v1]') && document.querySelector('[data-p3c-download-v1]').scrollIntoView({ block: 'center' })); await sleep(200); await page.screenshot({ path: path.join(OUT, mode + '-history-v2.png') });
    chk(T('no page errors'), errs.length === 0, errs); await page.close(); } }
  finally { await browser.close(); server.close(); }
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1)); console.log(`browser-history-v2-check: ${ok} passed, ${bad} failed`); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
