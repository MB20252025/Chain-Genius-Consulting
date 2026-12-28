// portal-vars: QC_TODAY=2026-12-13
// Free Health Check versus paid, and the upgrade journey (owner brief 19 Dec 2026, roadmap items 2 and 5), end to end on the real Workers
// runtime with Browser Rendering in local mode. Demonstration data only (the fictional pet shop).
import crypto from 'node:crypto'; import vm from 'node:vm'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const require = createRequire(import.meta.url), BASE = process.env.PORTAL_URL, APP = new URL('../../', import.meta.url).pathname + 'applications/inventory-intelligence-engine';
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
class Client {
  constructor() { this.cookie = ''; }
  async req(method, path, body, { raw = false } = {}) {
    const h = { 'X-CG-Request': '1' }; if (this.cookie) h.Cookie = this.cookie; let b = body; if (body !== undefined && !raw) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
    const r = await fetch(BASE + path, { method, headers: h, body: b, redirect: 'manual' }), sc = r.headers.get('set-cookie'); if (sc) { const v = sc.split(';')[0]; this.cookie = v.endsWith('=') ? '' : v; }
    const ct = r.headers.get('content-type') || ''; return { status: r.status, data: ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()), headers: r.headers };
  }
  get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } put(p, b) { return this.req('PUT', p, b); }
}
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function totp(secret, offset = 0) { let bits = 0, val = 0; const out = []; for (const c of secret) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const step = Math.floor(Date.now() / 30000) + offset, msg = Buffer.alloc(8); msg.writeUInt32BE(Math.floor(step / 2 ** 32), 0); msg.writeUInt32BE(step >>> 0, 4);
  const h = crypto.createHmac('sha1', Buffer.from(out)).update(msg).digest(), o = h[19] & 15; return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); }
const waitReport = async (id, ms = 120000) => { const t = Date.now(); while (Date.now() - t < ms) { const d = (await admin.get(`/api/admin/cases/${id}`)).data; if (d.files && d.files.some(f => f.kind === 'report' && f.source === 'scie')) return true; await new Promise(r => setTimeout(r, 1500)); } return false; };
const pdfText = buf => { const f = join(tmpdir(), 'cg-report-' + process.pid + '.pdf'); fs.writeFileSync(f, buf); try { return execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' }); } finally { fs.rmSync(f, { force: true }); } };

// the portal's own browser code (intake.js and the SCIE files it uses), run in Node to prepare the matching as the customer's browser would
const W = vm.createContext({ TextDecoder, Uint8Array, ArrayBuffer, Date, console, btoa, atob }); W.window = W; W.globalThis = W; W.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
for (const f of [APP + '/assets/xlsx.mini.min.js', APP + '/js/import/customer-matching.js', APP + '/js/import/data-intel.js', APP + '/js/resale/resale-ordering.js', 'public/js/common.js', 'public/js/intake.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), W, { filename: f });
const X = W.XLSX, IN = W.CGIntake, L = W.CGMap.logic, GEN = require(APP + '/examples/generate.js');
const shop = GEN.build().find(b => b.id === 'pet-shop'), files = GEN.toBuffers(X, shop);

const anon = new Client(), admin = new Client(), cust = new Client(), other = new Client();
const ADMIN = { email: 'consultant@chain.test', password: 'river lantern orchard 2026', name: 'Benn' }, PW = 'correct horse battery staple';
await anon.post('/api/setup', { token: 'test-setup-token-123456', ...ADMIN });
await admin.post('/api/auth/login', { email: ADMIN.email, password: ADMIN.password }); const secret = (await admin.post('/api/auth/mfa/setup')).data.secret; await admin.post('/api/auth/mfa/enable', { code: totp(secret) });
const verify = async (who, email) => { const o = (await admin.get('/api/admin/outbox')).data.outbox.find(m => m.to_email === email && m.body.includes('/verify.html#')); await anon.post('/api/auth/verify', { token: o.body.match(/verify\.html#([\w-]+)/)[1] });
  await who.post('/api/auth/login', { email, password: PW }); const me = (await who.get('/api/auth/me')).data; await who.post('/api/auth/terms', { accept: true, version: me.user.termsVersion }); };
await anon.post('/api/auth/register', { name: 'Pat', business: 'Paws & Claws Pet Supplies (fictional)', email: 'pat@paws.test', password: PW }); await verify(cust, 'pat@paws.test');
await anon.post('/api/auth/register', { name: 'Olly', business: 'Other Ltd', email: 'olly@other.test', password: PW }); await verify(other, 'olly@other.test');

// --- 1. the Free Health Check: same upload and matching as any assessment
let r = await cust.post('/api/cases', { package: 'health-check', title: 'Free Health Check' }); const hc = r.data.id;
for (const f of files) { r = await cust.req('POST', `/api/cases/${hc}/files?name=${encodeURIComponent(f.name)}`, f.buf, { raw: true }); if (r.status !== 201) ok(false, 'upload ' + f.name, r.data); }
const { wb } = IN.combine(files.map(f => ({ name: f.name, buf: f.buf.buffer.slice(f.buf.byteOffset, f.buf.byteOffset + f.buf.byteLength) })));
const P = IN.plan(wb, null, null, 'health-check').plan, o = { gbp: true, dates: 'dmy', productOnly: true, salesLines: false, sumLocations: false, itemPolicy: true, caseFold: false, wide: [] };
P.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
const res = IN.check(wb, P, o);
r = await cust.put(`/api/cases/${hc}/mapping`, { plan: IN.forSave(P), result: res, signatures: IN.signatures(wb, P) }); ok(r.status === 200 && r.data.status === 'complete', 'U1 Health Check matching saved: complete', r.data);
r = await cust.get(`/api/cases/${hc}`); ok(r.data.upgrade && r.data.upgrade.state === 'not-yet', 'U2 before the report, the customer is told the upgrade comes after the Health Check', r.data.upgrade);
r = await cust.post(`/api/cases/${hc}/upgrade`, { package: 'diagnostic-stock' }); ok(r.status === 400 && /not finished yet/.test(r.data.error), 'U3 an upgrade before the Health Check is finished is refused', r.data);
r = await cust.post(`/api/cases/${hc}/submit`, {}); ok(r.status === 200, 'U4 Health Check sent (free: no payment)', r.data);
await admin.post('/api/test/queue'); ok(await waitReport(hc), 'U5 the Health Check report is built');
let rep = (await admin.get(`/api/admin/cases/${hc}`)).data.files.find(f => f.kind === 'report');
const hcText = pdfText((await admin.get(`/api/cases/${hc}/files/${rep.id}/download`)).data);
if (process.env.SAVE_PDF) fs.writeFileSync(process.env.SAVE_PDF, (await admin.get(`/api/cases/${hc}/files/${rep.id}/download`)).data);
ok(/For your business: this Health Check found \d+ areas? of exposure/.test(hcText.replace(/\s+/g, ' ')) && /What happens if you upgrade/.test(hcText) && !/£\s?\d/.test((hcText.split('What the full SCIE Diagnostic adds')[1] || '')), 'U6b the closing page names how many areas this Health Check found and what happens on upgrade, with no money figure', hcText.slice(-1500));
ok(/What the full SCIE Diagnostic adds/.test(hcText) && /without uploading again/.test(hcText), 'U6 the Health Check PDF ends with what the full Diagnostic adds and how to upgrade', hcText.slice(-600));
ok(!/Products still being bought/.test(hcText.replace(/\s+/g, ' ')) && !/not money that can be recovered/.test(hcText.replace(/\s+/g, ' ')), 'U6c the free Health Check never carries the dead-stock-still-being-bought section (approved for Diagnostic and Monitor only)', hcText.slice(0, 400));
ok(/Paws & Claws/.test(hcText) && !/did not leave the device/.test(hcText), 'U7 the Health Check names the customer and describes the portal, not the laptop app', hcText.slice(0, 800));
ok(!/Reordering products you buy in/.test(hcText) && !/Supply Chain Diagnostic/.test(hcText), 'U8 the Health Check is the short overview, not the full Diagnostic report', hcText.slice(0, 1500));
ok(rep.summary && rep.summary.reportKind === 'health-check' && rep.summary.qc && rep.summary.findings.length > 0, 'U9 the quality decision and findings summary are still made from the full analysis', rep.summary && { k: rep.summary.reportKind, q: rep.summary.qc && rep.summary.qc.level });
ok(!/never leaves this device|calculated in your browser/i.test(hcText), 'U7b no laptop-app privacy lines in a portal report', hcText.match(/.{0,80}(never leaves|in your browser).{0,40}/i));
ok(/purchase orders for products bought in were supplied/.test(hcText.replace(/\s+/g, ' ')), 'U8b the pet shop supplied purchase orders: the Health Check does not say they were missing without explaining', hcText.match(/.{0,120}not supplied.{0,200}/s));
ok(!/\b0\.\d{4,}\b/.test(hcText), 'U10 no unformatted numbers in the Health Check');
{ const hx = rep.summary.hcExposure, flat = hcText.replace(/\s+/g, ' '), sec = (flat.match(/Where the business is exposed(.*?)(What needs attention first|$)/) || [])[1] || '';
  ok(hx && hx.rows > 0 && /Where the business is exposed/.test(flat) && /What it could mean/.test(flat), 'U10b the Health Check has the short exposure summary: areas, priorities, products and what each could mean', hx);
  ok(sec && !/£/.test(sec) && !/\bR\d+\b|\bD\d+\b/.test(sec) && !/Basis|Recorded|Estimate/.test(sec.replace(/recorded, calculated or estimated/, '')) && /gives the value of each exposure/.test(sec), 'U10c the short summary gives no amounts, finding references or basis; it says the Diagnostic gives them', sec.slice(0, 500)); }
fs.writeFileSync(join(tmpdir(), 'cg-hc-text.txt'), hcText);
r = await admin.post(`/api/admin/cases/${hc}/reports/${rep.id}/approve`, { confirm: true }); r = await admin.post(`/api/admin/cases/${hc}/reports/${rep.id}/release`); ok(r.status === 200, 'U11 Health Check approved and released (first report checked by the owner)', r.data);
const mail = (await admin.get('/api/admin/outbox')).data.outbox.find(m => m.to_email === 'pat@paws.test' && /Your report is ready/.test(m.subject));
ok(mail && /upgrade it to the SCIE Diagnostic/.test(mail.body) && /nothing to upload again/.test(mail.body), 'U12 the release email explains the upgrade', mail && mail.body);

// --- 2. the upgrade
r = await cust.get(`/api/cases/${hc}`); ok(r.data.upgrade && r.data.upgrade.state === 'available' && r.data.upgrade.keepUntil, 'U13 the released Health Check offers the upgrade, with the date its data is kept until', r.data.upgrade);
// --- the customer's own screen (Android-sized phone): the comparison, the price and the upgrade button
const NP = process.env.NODE_PATH_PINDEPS || '/home/claude/pindeps/node_modules', preq = n => { try { return require(n); } catch { return require(NP + '/' + n + '/build/index.js'); } };
const cm = preq('@sparticuz/chromium'), chromium = cm.default || cm, puppeteer = preq('puppeteer-core');
const br = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox', '--user-data-dir=' + fs.mkdtempSync('/tmp/cgp-')], headless: 'shell' });
await admin.put('/api/admin/prices/diagnostic-stock', { price: '495' });
let viaUi = null;
try { const pg = await br.newPage(), perr = []; pg.on('pageerror', e => perr.push(e.message));
  await pg.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const u = new URL(BASE); await pg.setCookie({ name: cust.cookie.split('=')[0], value: cust.cookie.slice(cust.cookie.indexOf('=') + 1), domain: u.hostname, path: '/' });
  await pg.goto(`${BASE}/dashboard.html#/case/${hc}`, { waitUntil: 'networkidle0' });
  const seen = await pg.waitForFunction(() => /Upgrade to the full SCIE Diagnostic/.test(document.body.innerText), { timeout: 15000 }).then(() => true).catch(() => false);
  const t = await pg.evaluate(() => document.body.innerText);
  ok(seen && /Forecasts and when to reorder/.test(t) && /No uploading or matching again/.test(t) && /You pay online before you send the Diagnostic/.test(t) && /£495/.test(t) && (await pg.$$eval('[data-upgrade]', b => b.length)) >= 1, 'U13b the customer sees what the Diagnostic adds, the price, that nothing is uploaded again and when payment is taken', t.slice(0, 1500));
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'U13c the upgrade panel fits a phone screen');
  if (process.env.SHOT) { await pg.evaluate(() => document.querySelector('.cg-upsell').scrollIntoView()); await pg.screenshot({ path: process.env.SHOT, fullPage: false }); }
  await pg.evaluate(() => document.querySelector('[data-upgrade="diagnostic-stock"]').click());
  const moved = await pg.waitForFunction(h => location.hash.startsWith('#/case/') && !location.hash.includes(h) && /Started from your Free Health Check/.test(document.body.innerText), { timeout: 20000 }, hc).then(() => true).catch(() => false);
  viaUi = moved ? decodeURIComponent(await pg.evaluate(() => location.hash.slice(7))) : null;
  ok(moved && !perr.length, 'U13d one tap upgrades and opens the new Diagnostic, which says it was started from the Health Check', perr);
} finally { await br.close(); }
r = await other.post(`/api/cases/${hc}/upgrade`, { package: 'diagnostic-stock' }); ok(r.status === 404, 'U14 another customer cannot upgrade it');
r = await cust.post(`/api/cases/${hc}/upgrade`, { package: 'consultant-review' }); ok(r.status === 400, 'U15 only a Diagnostic can be chosen');
const dg = viaUi; r = await cust.get(`/api/cases/${dg}`);
ok(dg && r.status === 200 && r.data.files.filter(f => f.kind === 'data').length === files.length && r.data.mapping && r.data.mapping.status === 'complete', 'U16 upgraded on screen: a Stock Diagnostic with copies of the files and the complete matching', r.data && r.data.case);
r = await cust.post(`/api/cases/${hc}/upgrade`, { package: 'diagnostic-stock' }); ok(r.status === 409, 'U17 a second upgrade is refused');
r = await cust.get(`/api/cases/${hc}`); ok(r.data.upgrade.state === 'upgraded' && r.data.upgrade.caseId === dg && r.data.case.status === 'report-ready', 'U18 the Health Check links to the Diagnostic and is unchanged');
r = await cust.get(`/api/cases/${dg}`); const nf = r.data.files.filter(f => f.kind === 'data'), of = (await cust.get(`/api/cases/${hc}`)).data.files.filter(f => f.kind === 'data');
ok(r.data.case.package === 'diagnostic-stock' && r.data.case.status === 'draft' && r.data.upgradedFrom && r.data.upgradedFrom.id === hc && r.data.mapping && r.data.mapping.status === 'complete', 'U19 the Diagnostic says where it came from and starts as a draft with the matching done', r.data.case);
let same = nf.length === of.length; for (const f of nf) { const g = of.find(x => x.name === f.name); const a = (await cust.get(`/api/cases/${dg}/files/${f.id}/download`)).data;
  const b = g && (await cust.get(`/api/cases/${hc}/files/${g.id}/download`)).data, src = files.find(x => x.name === f.name);
  same = same && g && f.id !== g.id && a.length > 0 && Buffer.compare(a, b) === 0 && src && Buffer.compare(a, Buffer.from(src.buf)) === 0; }
ok(same, 'U20 every copied file downloads byte for byte the same as the original, under its own record');
r = await admin.get(`/api/admin/cases/${dg}`); ok(r.data.case.upgradedFrom === hc, 'U20b the owner\'s case record says it was upgraded from the Health Check', r.data.case);
r = await admin.get('/api/admin/cases'); ok(r.data.cases.find(c => c.id === dg).upgradedFrom === hc && !r.data.cases.find(c => c.id === hc).upgradedFrom, 'U20c the owner\'s case list marks only the upgraded assessment');
r = await admin.get('/api/admin/business'); ok(r.data.funnel.healthChecksReleased === 1 && r.data.funnel.upgrades === 1 && r.data.funnel.upgradesSent === 0, 'U20e the owner\'s Business page counts the delivered Health Check and the upgrade', r.data.funnel);
{ const br2 = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox', '--user-data-dir=' + fs.mkdtempSync('/tmp/cgp-')], headless: 'shell' });
  try { const pg = await br2.newPage(); await pg.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); const u = new URL(BASE);
    await pg.setCookie({ name: admin.cookie.split('=')[0], value: admin.cookie.slice(admin.cookie.indexOf('=') + 1), domain: u.hostname, path: '/' });
    await pg.goto(`${BASE}/admin.html#/case/${dg}`, { waitUntil: 'networkidle0' });
    const a1 = await pg.waitForFunction(() => /Upgraded from Free Health Check/.test(document.body.innerText), { timeout: 15000 }).then(() => true).catch(() => false);
    await pg.goto(`${BASE}/admin.html#/case/${hc}`, { waitUntil: 'networkidle0' });
    const a2 = await pg.waitForFunction(h => new RegExp('upgraded this Health Check to ' + h).test(document.body.innerText), { timeout: 15000 }, dg).then(() => true).catch(() => false);
    ok(a1 && a2, 'U20d the owner sees the "Upgraded from Free Health Check" label on the Diagnostic, and the link back on the Health Check', [a1, a2]);
  } finally { await br2.close(); } }
// --- 3. the Diagnostic: sent, built as the full report
{ const oc = (await cust.get(`/api/cases/${dg}`)).data.case.orgId; await admin.post(`/api/admin/orgs/${oc}/entitlements`, { product: 'diagnostic-stock', uses: 1 }); } // Stripe only (22 Dec 2026): the purchase in place, granted by the owner here (online purchase: automation.test.mjs)
r = await cust.post(`/api/cases/${dg}/submit`, {}); ok(r.status === 200 && r.data.status === 'analysing', 'U21 the Diagnostic is sent with no re-upload and no re-matching (with its purchase in place)', r.data);
await admin.post('/api/test/queue'); ok(await waitReport(dg), 'U22 the Diagnostic report is built');
const drep = (await admin.get(`/api/admin/cases/${dg}`)).data.files.find(f => f.kind === 'report'), dText = pdfText((await admin.get(`/api/cases/${dg}/files/${drep.id}/download`)).data);
ok(/Supply Chain Diagnostic/.test(dText) && !/What the full SCIE Diagnostic adds/.test(dText) && dText.length > hcText.length * 1.5, 'U23 the paid assessment prints the full Diagnostic, longer than the Health Check', [dText.length, hcText.length]);

await admin.post(`/api/admin/cases/${dg}/reports/${drep.id}/approve`, { confirm: true }); r = await admin.post(`/api/admin/cases/${dg}/reports/${drep.id}/release`); ok(r.status === 200, 'U24 the Diagnostic is released', r.data);
{ const br3 = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox', '--user-data-dir=' + fs.mkdtempSync('/tmp/cgp-')], headless: 'shell' });
  try { const pg = await br3.newPage(); await pg.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); const u = new URL(BASE);
    await pg.setCookie({ name: cust.cookie.split('=')[0], value: cust.cookie.slice(cust.cookie.indexOf('=') + 1), domain: u.hostname, path: '/' });
    await pg.goto(`${BASE}/dashboard.html#/case/${dg}`, { waitUntil: 'networkidle0' });
    const s1 = await pg.waitForFunction(() => /What this assessment includes/.test(document.body.innerText), { timeout: 15000 }).then(() => true).catch(() => false), t = await pg.evaluate(() => document.body.innerText);
    ok(s1 && /Forecasts and when to reorder/.test(t) && /Available to add/.test(t) && /Findings Review/.test(t) && !/Upgrade to the full SCIE Diagnostic/.test(t), 'U25 the finished Diagnostic says what it included and what can still be added', t.match(/What this assessment includes[\s\S]{0,600}/));
  } finally { await br3.close(); } }

console.log(`\nupgrade: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
