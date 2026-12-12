// End-to-end in headless Chrome: registration, sign-in, upload, checking and matching, sending, the consultant's two-step
// set-up, opening the case in SCIE, report release, and the customer reading the report. Also checks for script errors
// (including Content-Security-Policy refusals) and for sideways scrolling on a phone-sized screen.
import { createRequire } from 'node:module'; import crypto from 'node:crypto'; import fs from 'node:fs';
const require = createRequire(import.meta.url), NP = process.env.NODE_PATH_PINDEPS || '/home/claude/pindeps/node_modules';
const req = n => { try { return require(n); } catch { return require(NP + '/' + n); } }, m = req('@sparticuz/chromium'), chromium = m.default || m, puppeteer = req('puppeteer-core');
const BASE = process.env.PORTAL_URL || 'http://127.0.0.1:8790', SHOTS = process.env.SHOTS || '/tmp/portal-shots';
const NS = '/home/claude/scie/applications/inventory-intelligence-engine/tests/fixtures/northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function totp(secret, off = 0) { let bits = 0, val = 0; const out = []; for (const c of secret.replace(/\s/g, '')) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const st = Math.floor(Date.now() / 30000) + off, msg = Buffer.alloc(8); msg.writeUInt32BE(Math.floor(st / 2 ** 32), 0); msg.writeUInt32BE(st >>> 0, 4);
  const h = crypto.createHmac('sha1', Buffer.from(out)).update(msg).digest(), o = h[19] & 15; return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); }
const tmp = fs.mkdtempSync('/tmp/cgb-'), custXlsx = tmp + '/Our stock export.xlsx', custCsv = tmp + '/sales-2026.csv', pdf = tmp + '/Diagnostic.pdf';
{ const vm = await import('node:vm'); vm.runInThisContext(fs.readFileSync('/home/claude/scie/applications/inventory-intelligence-engine/assets/xlsx.mini.min.js', 'utf8'));
  const X = globalThis.XLSX, wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['Item code', 'Description', 'Qty on hand', 'Unit cost', 'Snapshot date'], ['A1', 'Widget', 10, 2.5, new Date('2026-10-31')], ['A2', 'Bolt', 5, 0.2, new Date('2026-10-31')]]), 'Stock list');
  fs.writeFileSync(custXlsx, X.write(wb, { type: 'buffer', bookType: 'xlsx' })); fs.writeFileSync(custCsv, 'Item code,Month,Quantity sold\nA1,2026-09-01,4\nA2,2026-09-01,9\nA1,2026-10-01,6\n'); fs.writeFileSync(pdf, '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF'); }

const launch = async () => puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox', '--user-data-dir=' + fs.mkdtempSync('/tmp/cgp-')], headless: 'shell' });
const browser = await launch(), browser2 = await launch(); // separate cookie stores: consultant and customer
const errors = [];
async function newPage(ctxLabel, mobile, b = browser) {
  const p = await b.newPage(); p.on('pageerror', e => errors.push(ctxLabel + ': ' + e.message));
  p.on('console', c => { if (c.type() === 'error' && !/favicon|401|404|Failed to load resource/.test(c.text())) errors.push(ctxLabel + ': ' + c.text()); });
  await p.setViewport(mobile ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1280, height: 900 }); return p;
}
const api = async (p, method, path, body) => p.evaluate(async (m, u, b) => { const r = await fetch(u, { method: m, headers: { 'X-CG-Request': '1', 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, d: await r.json().catch(() => null) }; }, method, path, body);
const noSideways = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const text = p => p.evaluate(() => document.body.innerText);
const waitText = (p, re, t = 15000) => p.waitForFunction(r => new RegExp(r).test(document.body.innerText), { timeout: t }, re.source).then(() => true).catch(() => false);

// consultant account (setup token), then the consultant sets up two-step in the browser
const ad = await newPage('admin', false); await ad.goto(BASE + '/', { waitUntil: 'networkidle0' });
await api(ad, 'POST', '/api/setup', { token: 'test-setup-token-123456', email: 'benn@chain.test', password: 'river lantern orchard 2026', name: 'Benn' });
await ad.type('#login input[name=email]', 'benn@chain.test'); await ad.type('#login input[name=password]', 'river lantern orchard 2026'); await ad.click('#login button');
ok(await waitText(ad, /Required before you can use the admin area/), 'B1 consultant is sent to two-step set-up first');
const secret = await ad.$eval('#mfa-secret', e => e.textContent); await ad.type('#mfa-en input', totp(secret)); await ad.click('#mfa-en button');
ok(await waitText(ad, /Needs action/), 'B2 two-step on; the Work page opens');
await ad.screenshot({ path: SHOTS + '/admin-work.png' });

// customer registers and signs in on a phone
const cu = await newPage('customer', true, browser2); await cu.goto(BASE + '/', { waitUntil: 'networkidle0' });
ok(await noSideways(cu), 'B3 sign-in page fits a phone screen');
await cu.click('[data-tab=reg]'); await cu.type('#register [name=name]', 'Alice Smith'); await cu.type('#register [name=business]', 'Alpha Pet Supplies');
await cu.type('#register [name=email]', 'alice@alpha.test'); await cu.type('#register [name=password]', 'correct horse battery staple'); await cu.type('#register [name=password2]', 'correct horse battery staple');
await cu.click('#register button'); ok(await waitText(cu, /you can now sign in/), 'B4 registration confirmed');
await cu.click('[data-tab=in]'); await cu.type('#login [name=email]', 'alice@alpha.test'); await cu.type('#login [name=password]', 'correct horse battery staple'); await cu.click('#login button');
ok(await waitText(cu, /Your assessments/), 'B5 customer reaches the dashboard');
ok(/confirm your email/i.test(await text(cu)) && /accept the/i.test(await text(cu)), 'B6 email and terms reminders shown');
const ob = (await api(ad, 'GET', '/api/admin/outbox')).d.outbox.find(m => m.to_email === 'alice@alpha.test'); const vt = ob.body.match(/verify\.html#([\w-]+)/)[1];
await cu.goto(BASE + '/verify.html#' + vt, { waitUntil: 'networkidle0' }); ok(await waitText(cu, /email address is confirmed/), 'B7 email confirmed through the link page');
ok(!(await cu.url()).includes(vt), 'B8 the link token is removed from the address bar');
await cu.goto(BASE + '/dashboard.html', { waitUntil: 'networkidle0' }); await cu.waitForSelector('#terms');
await cu.click('#terms input[name=accept]'); await cu.click('#terms button'); ok(await cu.waitForFunction(() => !document.getElementById('terms'), { timeout: 10000 }).then(() => true).catch(() => false), 'B9 terms accepted; the reminder goes');
await cu.select('#new select[name=package]', 'diagnostic-stock'); await cu.click('#new button');
ok(await waitText(cu, /Send your files/), 'B10 assessment page opens with the upload step');
const inp = await cu.$('#pick'); await inp.uploadFile(custXlsx, custCsv);
ok(await waitText(cu, /Our stock export\.xlsx: received[\s\S]*sales-2026\.csv: received/, 30000), 'B11 two files checked in the browser and uploaded');
await sleep(1500); await cu.waitForSelector('#check');
ok(/Stock list: 2 rows, 5 columns/.test(await text(cu)), 'B12 file profile shown (rows and columns)');
await cu.click('#check'); await cu.waitForSelector('#match fieldset', { timeout: 20000 });
const fs1 = await cu.$$eval('#match fieldset legend', l => l.map(x => x.textContent)); ok(fs1.includes('Inventory') && fs1.includes('Demand History'), 'B13 matching screen lists SCIE\'s sheets');
const invSel = await cu.$$eval('#match select[data-s]:not([data-c])', s => s.map(x => [x.getAttribute('aria-label'), x.value]));
ok(invSel.some(([a]) => /Inventory/.test(a)), 'B14 each SCIE sheet has a choice of the customer\'s sheets');
await cu.click('#save'); ok(await waitText(cu, /Saved\. You can come back/), 'B15 matching checked and saved');
ok(/Some items need your attention|Everything SCIE needs/.test(await text(cu)), 'B16 check results shown in plain words');
ok(await noSideways(cu), 'B17 assessment page and matching fit a phone screen');
await cu.screenshot({ path: SHOTS + '/customer-case-mobile.png', fullPage: true });
await cu.type('#submit textarea', 'Our first export.'); await cu.click('#submit button'); ok(await waitText(cu, /Data sent/), 'B18 assessment sent');

// a second assessment with Northstar (SCIE layout), opened in SCIE by the consultant
const c2 = (await api(cu, 'POST', '/api/cases', { package: 'diagnostic-manufacturing', title: 'Northstar test' })).d.id;
await cu.goto(BASE + '/dashboard.html#/case/' + c2, { waitUntil: 'networkidle0' }); await (await cu.waitForSelector('#pick')).uploadFile(NS);
ok(await waitText(cu, /Chain_Genius_Project_001_Northstar_Dataset_1\.xlsx: received/, 40000), 'B19 Northstar workbook uploaded');
await sleep(1200); await api(cu, 'POST', `/api/cases/${c2}/submit`, {});
await ad.goto(BASE + '/admin.html#/case/' + c2, { waitUntil: 'networkidle0' }); await ad.waitForSelector('#scie');
const before = (await browser.pages()).length; await ad.click('#scie');
let sc = null; for (let i = 0; i < 40 && !sc; i++) { await sleep(500); const ps = await browser.pages(); if (ps.length > before) sc = ps[ps.length - 1]; }
ok(!!sc, 'B20 Analyse in SCIE opens SCIE in a new tab');
if (sc) { sc.on('pageerror', e => errors.push('scie: ' + e.message));
  const ran = await sc.waitForFunction(() => document.body.classList.contains('scie-on') && /What needs attention first/.test((document.getElementById('scie-view') || {}).innerText || ''), { timeout: 90000 }).then(() => true).catch(() => false);
  ok(ran, 'B21 SCIE analyses the case files straight from the portal (no download)');
  ok(/case=CG-/.test(sc.url()), 'B22 SCIE opens in the case\'s own settings scope'); await sc.screenshot({ path: SHOTS + '/scie-from-portal.png' }); await sc.close(); }

// consultant uploads and releases a report for the first assessment
const c1 = (await api(cu, 'GET', '/api/cases')).d.cases.find(c => c.title !== 'Northstar test').id;
await ad.goto(BASE + '/admin.html#/case/' + c1, { waitUntil: 'networkidle0' }); await ad.waitForSelector('#rep');
ok(/Customer matching/.test(await text(ad)), 'B23 consultant sees the customer\'s matching result');
await (await ad.$('#rep')).uploadFile(pdf); ok(await waitText(ad, /Release to customer/), 'B24 report uploaded');
ad.once('dialog', d => d.accept()); await ad.click('[data-rel]'); ok(await waitText(ad, /released/), 'B25 report released');
await ad.screenshot({ path: SHOTS + '/admin-case.png', fullPage: true });
await cu.goto(BASE + '/dashboard.html#/case/' + c1, { waitUntil: 'networkidle0' }); ok(await waitText(cu, /Your reports[\s\S]*Diagnostic\.pdf/) && /will be deleted on/.test(await text(cu)), 'B26 customer sees the report and the data-deletion date');
await cu.screenshot({ path: SHOTS + '/customer-report-mobile.png', fullPage: true });

// account page and messages on a phone
await cu.goto(BASE + '/dashboard.html#/account', { waitUntil: 'networkidle0' }); await cu.click('#mfa-on'); await cu.waitForSelector('.cg-key');
ok(await noSideways(cu), 'B27 account and two-step set-up fit a phone screen');
await cu.goto(BASE + '/dashboard.html#/messages', { waitUntil: 'networkidle0' }); await cu.type('#req textarea', 'Can we book a Findings Review?'); await cu.click('#req button');
ok(await waitText(cu, /Awaiting reply/), 'B28 customer sends a message');
await ad.goto(BASE + '/admin.html#/requests', { waitUntil: 'networkidle0' }); ok(await waitText(ad, /Findings Review/), 'B29 consultant sees it');
const cspOrErr = errors.filter(e => !/net::ERR|Failed to fetch/.test(e)); ok(cspOrErr.length === 0, 'B30 no script errors or policy refusals' + (cspOrErr.length ? ': ' + cspOrErr.slice(0, 3).join(' | ') : ''));
await browser.close(); await browser2.close(); fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\nplatform-browser: ${pass} passed, ${fail} failed`); if (fail) process.exit(1);
