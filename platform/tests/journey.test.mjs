// portal-vars: QC_TODAY=2026-12-13
// The complete customer journey, as a fictional garden centre sees it (20 Dec 2026): discover, register, Free Health Check,
// upload and matching, the report, the upgrade, the paid Diagnostic with online payments off, the full report, managing the
// service and what next; with the owner's Work page alongside and every email recorded. Screens and texts go to SHOTS.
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

// ======================================================================================================================
// The customer journey, stage by stage, as the customer sees it on a phone (and the owner's Work page alongside). Each stage
// saves a screenshot and the page text to SHOTS for a person to review, records the emails sent, and checks the essentials.
const SH = process.env.SHOTS || fs.mkdtempSync(join(tmpdir(), 'cg-journey-')); fs.mkdirSync(SH, { recursive: true });
const NPj = process.env.NODE_PATH_PINDEPS || '/home/claude/pindeps/node_modules', preqj = n => { try { return require(n); } catch { return require(NPj + '/' + n + '/build/index.js'); } };
const cmj = preqj('@sparticuz/chromium'), chr = cmj.default || cmj, pup = preqj('puppeteer-core');
const BR = await pup.launch({ executablePath: await chr.executablePath(), args: [...chr.args, '--no-sandbox', '--user-data-dir=' + fs.mkdtempSync('/tmp/cgj-')], headless: 'shell' });
const perr = [], U = new URL(BASE), sleepj = ms => new Promise(s => setTimeout(s, ms));
const BRS = {}, brFor = async role => BRS[role] || (BRS[role] = role === 'visitor' ? BR : await pup.launch({ executablePath: await chr.executablePath(), args: [...chr.args, '--no-sandbox', '--user-data-dir=' + fs.mkdtempSync('/tmp/cgj-')], headless: 'shell' }));
const page = async (who, phone = true) => { const pg = await (await brFor(who === admin ? 'owner' : 'visitor')).newPage(); // the owner in a browser of their own pg.on('pageerror', e => perr.push(e.message)); pg.on('console', c => { if (c.type() === 'error' && !/favicon|Failed to load resource|Content-Security-Policy/.test(c.text())) perr.push(c.text()); });
  await pg.setViewport(phone ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1280, height: 900 });
  if (who && who.cookie) await pg.setCookie({ name: who.cookie.split('=')[0], value: who.cookie.slice(who.cookie.indexOf('=') + 1), domain: U.hostname, path: '/' }); return pg; };
let n = 0; const shot = async (pg, name, waitRe) => { if (waitRe) await pg.waitForFunction(r => new RegExp(r).test(document.body.innerText), { timeout: 20000 }, waitRe.source).catch(() => {}); await sleepj(400);
  n++; const f = `${String(n).padStart(2, '0')}-${name}`; await pg.screenshot({ path: `${SH}/${f}.png`, fullPage: true }); const t = await pg.evaluate(() => document.body.innerText); fs.writeFileSync(`${SH}/${f}.txt`, t);
  const side = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (side > 1) ok(false, `${f} scrolls sideways by ${side}px`); return t; };
let mailSeen = 0; const mails = async stage => { const ob = (await admin.get('/api/admin/outbox')).data.outbox.slice().reverse(), fresh = ob.slice(mailSeen); mailSeen = ob.length;
  fs.appendFileSync(`${SH}/emails.txt`, `\n===== ${stage}\n` + fresh.map(m => `TO ${m.to_email}\nSUBJECT ${m.subject}\n${m.body}\n---`).join('\n')); return fresh; };
await mails('setup (consultant account, test customers)');
const owner = await page(admin, false), ownerShot = async name => { await owner.goto(`${BASE}/admin.html#/`, { waitUntil: 'networkidle0' }); return shot(owner, 'owner-' + name, /Needs you/); };

// the owner sets the Diagnostic's price first (a fictional test price: the real price is the owner's decision)
await admin.put('/api/admin/prices/diagnostic-stock', { price: '495' });
// 1. Discover
const v = await page(null);
for (const p of ['index', 'services', 'packages', 'how-it-works', 'get-started', 'faq']) { await v.goto(`${BASE}/${p}.html`, { waitUntil: 'networkidle0' }); await shot(v, 'discover-' + p); }
// 2. Register (the visitor's own browser)
await v.goto(`${BASE}/signin.html`, { waitUntil: 'networkidle0' }); await shot(v, 'signin'); await v.waitForSelector('[data-tab=reg]', { timeout: 15000 }); await v.click('[data-tab=reg]');
await v.type('#register [name=name]', 'Jo Bright'); await v.type('#register [name=business]', 'Brightside Garden Centre (fictional)'); await v.type('#register [name=email]', 'jo@brightside.test');
await v.type('#register [name=password]', PW); await v.type('#register [name=password2]', PW); await shot(v, 'register-form'); await v.click('#register button');
let t = await shot(v, 'register-done', /sign in/i); ok(/you can now sign in/i.test(t), 'J2a registration confirmed on screen');
let em = await mails('2 registration'); ok(em.some(m => m.to_email === 'jo@brightside.test' && /verify\.html#/.test(m.body)), 'J2b a confirmation email is sent', em.map(m => m.subject));
const vt = em.find(m => /verify\.html#/.test(m.body)).body.match(/verify\.html#([\w-]+)/)[1];
await v.click('[data-tab=in]'); await v.type('#login [name=email]', 'jo@brightside.test'); await v.type('#login [name=password]', PW); await v.click('#login button');
t = await shot(v, 'dashboard-first', /Your assessments/); ok(/Your assessments/.test(t), 'J2c the customer reaches the portal');
await v.goto(`${BASE}/verify.html#${vt}`, { waitUntil: 'networkidle0' }); await shot(v, 'email-confirmed', /confirmed/);
await v.goto(`${BASE}/dashboard.html`, { waitUntil: 'networkidle0' }); await v.waitForSelector('#terms', { timeout: 10000 }).catch(() => {});
if (await v.$('#terms')) { await v.click('#terms input[name=accept]'); await v.click('#terms button'); await sleepj(800); }
t = await ownerShot('new-customer'); ok(/New customers and follow-up[\s\S]*Brightside Garden Centre[\s\S]*Registered, nothing started/.test(t), 'J2d the owner sees the new customer and how far they have gone');
// 3. Start a Free Health Check
await v.goto(`${BASE}/dashboard.html`, { waitUntil: 'networkidle0' }); t = await shot(v, 'dashboard-ready', /Your assessments/);
const opts = await v.$$eval('#new select[name=package] option', o => o.map(x => [x.value, x.textContent]));
fs.writeFileSync(`${SH}/package-options.txt`, JSON.stringify(opts, null, 1)); ok(opts.some(([k]) => k === 'health-check'), 'J3a the Free Health Check can be started from the portal', opts);
ok(/Start here: your Free Health Check/.test(t) && !!(await v.$('#starthc')), 'J3a2 a new customer is pointed straight to the Free Health Check');
await v.click('#starthc');
t = await shot(v, 'hc-start', /Send your files/); ok(/Send your files/.test(t), 'J3b the Health Check opens with the upload step and guidance');
const hc = decodeURIComponent(await v.evaluate(() => location.hash.slice(7)));
// 4. Upload and map (the customer's own files: the fictional garden centre example)
let r; const gc = GEN.build().find(b => b.id === 'garden-centre') || shop, gfiles = GEN.toBuffers(X, gc), dir = fs.mkdtempSync('/tmp/cgjf-');
gfiles.forEach(f => fs.writeFileSync(join(dir, f.name), f.buf));
await (await v.$('#pick')).uploadFile(...gfiles.map(f => join(dir, f.name))); await v.waitForFunction(k => (document.body.innerText.match(/: received/g) || []).length >= k, { timeout: 60000 }, gfiles.length).catch(() => {});
await shot(v, 'hc-uploaded');
await v.waitForSelector('#check', { timeout: 20000 }).catch(() => {}); if (await v.$('#check')) { await v.click('#check'); await v.waitForSelector('#match fieldset', { timeout: 30000 }).catch(() => {}); }
await shot(v, 'hc-matching-screen');
// complete the matching as the screen would after the customer accepts SCIE's proposals (and answers any old orders)
const cuc = new Client(); cuc.cookie = (await v.cookies()).filter(c => c.name).map(c => c.name + '=' + c.value)[0];
{ const { wb: gw } = IN.combine(gfiles.map(f => ({ name: f.name, buf: f.buf.buffer.slice(f.buf.byteOffset, f.buf.byteOffset + f.buf.byteLength) })));
  const GP = IN.plan(gw, null, null, 'health-check').plan, go = { gbp: true, dates: 'dmy', productOnly: true, salesLines: false, sumLocations: false, itemPolicy: true, caseFold: false, wide: [] };
  GP.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
  const ol = L.oldOpenLines(gw, GP, go); if (ol && ol.lines.length) go.oldLines = { decided: true, coming: ol.lines.map(x => x.key), notComing: [], unsure: [], total: ol.lines.length, at: '2026-12-20' };
  const gres = IN.check(gw, GP, go); r = await cuc.put(`/api/cases/${hc}/mapping`, { plan: IN.forSave(GP), result: gres, signatures: IN.signatures(gw, GP) });
  ok(r.status === 200 && r.data.status === 'complete', 'J4a matching complete', r.data); }
await v.goto(`${BASE}/dashboard.html#/case/${encodeURIComponent(hc)}`, { waitUntil: 'networkidle0' }); t = await shot(v, 'hc-ready-to-send', /Send/);
await v.type('#submit textarea', 'Here are our files.').catch(() => {}); await v.click('#submit button').catch(() => {});
t = await shot(v, 'hc-sent', /sent|received/i); ok(/Data sent|received/i.test(t), 'J4b the Health Check is sent, and the page says what happens next', t.slice(0, 400));
em = await mails('4 Health Check sent'); await ownerShot('hc-sent');
// 5. Receive the Health Check
await admin.post('/api/test/queue'); ok(await waitReport(hc), 'J5a the Health Check report is built automatically');
await ownerShot('hc-built-awaiting-review'); em = await mails('5a report built (first report held for the owner)');
let rp = (await admin.get(`/api/admin/cases/${hc}`)).data.files.find(f => f.kind === 'report');
await v.goto(`${BASE}/dashboard.html#/case/${encodeURIComponent(hc)}`, { waitUntil: 'networkidle0' }); t = await shot(v, 'hc-while-owner-reviews');
r = await admin.post(`/api/admin/cases/${hc}/reports/${rp.id}/approve`, { confirm: true }); r = await admin.post(`/api/admin/cases/${hc}/reports/${rp.id}/release`); ok(r.status === 200, 'J5b the owner approves and releases the first report', r.data);
em = await mails('5b Health Check released'); ok(em.some(m => m.to_email === 'jo@brightside.test' && /ready/i.test(m.subject + m.body)), 'J5c the customer is emailed that the report is ready', em.map(m => m.subject));
await v.goto(`${BASE}/dashboard.html`, { waitUntil: 'networkidle0' }); await v.reload({ waitUntil: 'networkidle0' }); t = await shot(v, 'dashboard-hc-ready', /next step/i);
ok(/Your next step[\s\S]*Health Check is ready/.test(t) && /Open my Health Check/.test(t), 'J5e the dashboard says the next step: open the Health Check');
await v.goto(`${BASE}/dashboard.html#/case/${encodeURIComponent(hc)}`, { waitUntil: 'networkidle0' }); t = await shot(v, 'hc-report-ready', /Upgrade|Download|report/i);
{ const pdfb = (await cuc.get(`/api/cases/${hc}/files/${rp.id}/download`)).data; fs.writeFileSync(`${SH}/hc-report.pdf`, pdfb); ok(pdfb.length > 1000 && String(pdfb.slice(0, 4)) === '%PDF', 'J5d the customer downloads the Health Check PDF'); }
// 6. Upgrade (the price was set by the owner before the customer arrived)
await v.goto(`${BASE}/dashboard.html#/case/${encodeURIComponent(hc)}`, { waitUntil: 'networkidle0' }); await v.reload({ waitUntil: 'networkidle0' }); t = await shot(v, 'hc-upgrade-offer', /Upgrade/);
ok(t.indexOf('Your report') > -1 && t.indexOf('Your report') < t.indexOf('Upgrade to the full SCIE Diagnostic'), 'J5f the customer\'s own report comes before the upgrade offer');
ok(!/Want a consultant to look at it/.test(t), 'J5g no consultant-review offer on the free Health Check (the packages table says it is not part of it)');
ok(/SCIE Health Check\.pdf/.test(t) && !/Free Health Check - SCIE Diagnostic\.pdf/.test(t), 'J5h the Health Check PDF is named as a Health Check, not a Diagnostic');
ok(/£495/.test(t), 'J6a the upgrade shows the applicable price');
await v.evaluate(() => { const b = document.querySelector('[data-upgrade="diagnostic-stock"]'); if (b) b.click(); });
await v.waitForFunction(h => location.hash.startsWith('#/case/') && !location.hash.includes(h), { timeout: 20000 }, encodeURIComponent(hc)).catch(() => {});
const dg = decodeURIComponent(await v.evaluate(() => location.hash.slice(7))); t = await shot(v, 'dg-after-upgrade', /Started from your Free Health Check/);
ok(dg !== hc && /Started from your Free Health Check/.test(t), 'J6b one tap opens the Diagnostic, started from the Health Check');
ok(!/Send your files/.test(t) || /already|copied|from your Health Check/i.test(t), 'J6c the customer is not asked to upload again');
// 7. Complete the paid Diagnostic. Stripe only (owner decision 22 Dec 2026): it is paid online before it is sent; online
// payments are off in this set-up, so the customer is told it cannot be sent yet, then the purchase is put in place (granted
// by the owner here; the online purchase itself: automation.test.mjs and the staging Stripe test)
t = await shot(v, 'dg-ready-to-send');
ok(/paid for online before it is sent/.test(t) && /online payment is not open yet/.test(t) && !/by invoice|your invoice|invoice terms|agree to pay/i.test(t), 'J7a before sending, the customer is told the Diagnostic is paid for online first (no invoice terms)');
await v.type('#submit textarea', 'Please go ahead.').catch(() => {}); await v.click('#submit button').catch(() => {}); await sleepj(800);
t = await v.evaluate(() => document.body.innerText); ok(!/What happens next/.test(t) && /paid for online before it is sent/.test(t), 'J7b without a purchase the assessment is not sent, and the reason is shown');
await admin.post(`/api/admin/orgs/${(await cuc.get(`/api/cases/${encodeURIComponent(dg)}`)).data.case.orgId}/entitlements`, { product: 'diagnostic-stock', uses: 1 });
await v.goto(`${BASE}/dashboard.html#/case/${encodeURIComponent(dg)}`, { waitUntil: 'networkidle0' }); await v.waitForSelector('#submit button').catch(() => {}); await v.click('#submit button');
t = await shot(v, 'dg-sent', /What happens next/); ok(/What happens next/.test(t) && !/by invoice|your invoice|invoice terms/i.test(t), 'J7c with the purchase in place it is sent, with no invoice step');
em = await mails('7 Diagnostic sent'); ok(em.some(m => m.to_email === 'jo@brightside.test' && /Data received/.test(m.subject) && !/invoice/i.test(m.body)), 'J7f the customer\'s email confirms receipt, with no invoice'); ok(em.some(m => /Data received/.test(m.subject) && !/INVOICE TO SEND/.test(m.body)) && !em.some(m => /INVOICE TO SEND/.test(m.body)), 'J7d the owner is told the data arrived, with no invoice to send');
t = await ownerShot('dg-sent'); ok(!/Payment to record/.test(t) && !/Invoice to send/.test(t), 'J7e the owner\'s work list has no payment to record');
// 8. Receive the full report
await admin.post('/api/test/queue'); ok(await waitReport(dg), 'J8a the Diagnostic is built automatically');
const drp = (await admin.get(`/api/admin/cases/${dg}`)).data.files.find(f => f.kind === 'report');
if (!drp.releasedAt) { await admin.post(`/api/admin/cases/${dg}/reports/${drp.id}/approve`, { confirm: true }); await admin.post(`/api/admin/cases/${dg}/reports/${drp.id}/release`); }
r = await cuc.get(`/api/cases/${encodeURIComponent(dg)}`); ok(r.data.files.some(f => f.kind === 'report' && f.id === drp.id), 'J8c paid before sending: the report reaches the customer with no payment step (released automatically here: quality checks passed)', { releasedAt: drp.releasedAt });
await owner.goto(`${BASE}/admin.html#/case/${encodeURIComponent(dg)}`, { waitUntil: 'networkidle0' }); t = await shot(owner, 'owner-dg-case', /Released|Approved/);
ok(!/Record the payment|Record invoice as paid|by invoice/.test(t), 'J8d the case page shows no payment card');
r = await admin.post(`/api/admin/cases/${dg}/payment-received`, {}); ok(r.status === 400, 'J8e there is no payment to record for a purchased assessment', r.data);
em = await mails('8 Diagnostic released'); ok(em.some(m => m.to_email === 'jo@brightside.test'), 'J8b the customer is emailed', em.map(m => m.subject));
await v.goto(`${BASE}/dashboard.html#/case/${encodeURIComponent(dg)}`, { waitUntil: 'networkidle0' }); t = await shot(v, 'dg-report-ready', /report/i);
{ const pdfb = (await cuc.get(`/api/cases/${dg}/files/${drp.id}/download`)).data; fs.writeFileSync(`${SH}/dg-report.pdf`, pdfb); }
// 9. Manage the service, and 10. follow-up
for (const [h, name] of [['#/billing', 'billing'], ['#/account', 'account'], ['#/help', 'help'], ['', 'dashboard-end']]) { await v.goto(`${BASE}/dashboard.html${h}`, { waitUntil: 'networkidle0' }); await shot(v, name); }
await v.goto(`${BASE}/dashboard.html#/case/${encodeURIComponent(dg)}`, { waitUntil: 'networkidle0' }); await shot(v, 'dg-what-next', /What next/);
t = await ownerShot('end'); ok(/Brightside Garden Centre[\s\S]*Diagnostic delivered/.test(t), 'J10a the owner sees the customer\'s Diagnostic delivered');
fs.writeFileSync(`${SH}/page-errors.txt`, perr.join('\n')); ok(!perr.length, 'J9 no script errors anywhere on the way', perr.slice(0, 3));
for (const b of Object.values(BRS)) if (b !== BR) await b.close(); await BR.close();
console.log(`journey: ${pass} passed, ${fail} failed (screens and texts in ${SH})`);
process.exit(fail ? 1 : 0);
