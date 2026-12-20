// portal-vars: QC_TODAY=2026-12-13 STRIPE_SECRET_KEY=sk_test_showcase_check STRIPE_WEBHOOK_SECRET=whsec_showcase_check REVIEW_FIRST_REPORTS=on
// The showcase account and its demonstration experience, end to end (owner brief 19 Dec 2026). Payments are switched on with
// test placeholders (no call reaches Stripe in this test) so that 'no payment for the showcase' is checked against a customer who must pay.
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
const matchAll = (fs_, pkg) => { const { wb } = IN.combine(fs_.map(f => ({ name: f.name, buf: f.buf.buffer.slice(f.buf.byteOffset, f.buf.byteOffset + f.buf.byteLength) })));
  const P = IN.plan(wb, null, null, pkg).plan; P.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
  const res = IN.check(wb, P, { gbp: true, dates: 'dmy', productOnly: true, salesLines: false, sumLocations: false, itemPolicy: true, caseFold: false, wide: [] }); return { plan: IN.forSave(P), result: res, signatures: IN.signatures(wb, P) }; };
const upload = async (who, cid, fs_) => { for (const f of fs_) { const r = await who.req('POST', `/api/cases/${cid}/files?name=${encodeURIComponent(f.name)}`, f.buf, { raw: true }); if (r.status !== 201) ok(false, 'upload ' + f.name, r.data); } };

// --- 1. the owner creates the showcase account; first sign-in
let r = await admin.post('/api/admin/showcase', { email: 'showcase@chain.test', name: 'Benn (showcase)' }); const pw0 = r.data.password; ok(r.status === 200 && pw0, 'S1 the owner creates the showcase account (initial password shown once)');
const SC = new Client(); r = await SC.post('/api/auth/login', { email: 'showcase@chain.test', password: pw0 });
ok(r.status === 200 && (await SC.get('/api/cases')).data.code === 'password_change_required', 'S2 first sign-in: it must choose its own password before anything else');
r = await SC.post('/api/auth/password', { current: pw0, password: 'demo account own passphrase 2026' }); ok(r.status === 200, 'S2b it chooses its own password', r.data);
let me = (await SC.get('/api/auth/me')).data; if (me.user.termsVersion && !me.user.termsAccepted) await SC.post('/api/auth/terms', { accept: true, version: me.user.termsVersion });
ok((await SC.get('/api/cases')).status === 200, 'S3 after its own password (and the terms) the customer dashboard opens');
r = await SC.get('/api/billing'); ok(r.data.showcase === true && r.data.payments === true, 'S4 payments are on, and billing says every service is included for the showcase', r.data);
// --- 2. a paid service with no payment, through the real journey: upload, matching, send, automatic build
r = await SC.post('/api/cases', { package: 'diagnostic-stock', title: 'Showcase: Stock Diagnostic' }); const sd = r.data.id; ok(r.status === 201, 'S6 the showcase starts a full-price Stock Diagnostic');
await upload(SC, sd, files); r = await SC.put(`/api/cases/${sd}/mapping`, matchAll(files, 'diagnostic-stock')); ok(r.data.status === 'complete', 'S7 its upload and matching are the customer\'s own journey', r.data);
r = await SC.post(`/api/cases/${sd}/submit`, {}); ok(r.status === 200 && r.data.status === 'analysing', 'S8 sent without any payment (showcase entitlement)', r.data);
// the contrast: an ordinary customer is asked to pay for the same service
r = await cust.post('/api/cases', { package: 'diagnostic-stock', title: 'Paid' }); const pc = r.data.id; await upload(cust, pc, files); await cust.put(`/api/cases/${pc}/mapping`, matchAll(files, 'diagnostic-stock'));
r = await cust.post(`/api/cases/${pc}/submit`, {}); ok(r.status === 402 && r.data.code === 'payment_required', 'S9 an ordinary customer must buy the same Diagnostic before sending it', r.data);
await admin.post('/api/test/queue'); ok(await waitReport(sd), 'S10 the showcase report is built automatically');
let d = (await admin.get(`/api/admin/cases/${sd}`)).data, rep = d.files.find(f => f.kind === 'report');
ok(rep && rep.reportStatus === 'draft' && rep.summary.cover && !rep.summary.pageErrors.length, 'S11 a draft with no page errors', rep && rep.summary && [rep.summary.cover, rep.summary.pageErrors]);
r = await SC.get(`/api/cases/${sd}`); ok(!r.data.files.some(f => f.kind === 'report'), 'S12 the first report is held for the owner (the showcase is not exempt)');
const sdText = pdfText((await admin.get(`/api/cases/${sd}/files/${rep.id}/download`)).data);
ok(/Supply Chain Diagnostic/.test(sdText) && /Showcase business/.test(sdText), 'S13 the showcase report is the full Diagnostic, prepared for the showcase business', sdText.slice(0, 400));
r = await admin.post(`/api/admin/cases/${sd}/reports/${rep.id}/approve`, { confirm: true }); r = await admin.post(`/api/admin/cases/${sd}/reports/${rep.id}/release`); ok(r.status === 200, 'S14 the owner approves and releases it');
r = await SC.get(`/api/cases/${sd}`); const shown = r.data.files.find(f => f.kind === 'report');
const got = shown && (await SC.get(`/api/cases/${sd}/files/${shown.id}/download`)).data;
ok(r.data.case.status === 'report-ready' && got && crypto.createHash('sha256').update(got).digest('hex') === rep.sha256, 'S15 the showcase downloads exactly the approved PDF');
// --- 3. the Free Health Check and its upgrade, as a prospect would see it
r = await SC.post('/api/cases', { package: 'health-check', title: 'Showcase: Free Health Check' }); const sh = r.data.id; await upload(SC, sh, files); await SC.put(`/api/cases/${sh}/mapping`, matchAll(files, 'health-check'));
r = await SC.post(`/api/cases/${sh}/submit`, {}); await admin.post('/api/test/queue'); ok(r.status === 200 && await waitReport(sh), 'S16 the showcase Free Health Check is built');
rep = (await admin.get(`/api/admin/cases/${sh}`)).data.files.find(f => f.kind === 'report'); await admin.post(`/api/admin/cases/${sh}/reports/${rep.id}/approve`, { confirm: true });
r = await admin.post(`/api/admin/cases/${sh}/reports/${rep.id}/release`); ok(r.status === 200 && rep.summary.reportKind === 'health-check', 'S17 released as the short Health Check');
r = await SC.get(`/api/cases/${sh}`); ok(r.data.upgrade && r.data.upgrade.state === 'available', 'S18 the upgrade is offered');
r = await SC.post(`/api/cases/${sh}/upgrade`, { package: 'diagnostic-stock' }); const su = r.data.id; ok(r.status === 201, 'S19 upgraded', r.data);
r = await SC.post(`/api/cases/${su}/submit`, {}); ok(r.status === 200 && r.data.status === 'analysing', 'S20 the upgraded Diagnostic is sent without payment or re-upload', r.data);
// --- 4. the demonstration examples
r = await SC.post('/api/cases', { package: 'diagnostic-stock', example: 'pet-shop' }); const ex = r.data.id; ok(r.status === 201, 'S21 a fictional example can be started');
r = await SC.get(`/api/cases/${ex}`); ok(r.data.case.example === 'pet-shop' && !r.data.upgrade, 'S22 examples are marked as demonstrations and never offer an upgrade', r.data.case);
// --- 5. the owner's figures
r = await admin.get('/api/admin/business'); ok(r.data.payingCustomers === 0 && !r.data.revenue.length, 'S23 the showcase is never a paying customer and adds no revenue', { p: r.data.payingCustomers, rev: r.data.revenue });
ok(r.data.funnel && r.data.funnel.healthChecks === 0 && r.data.funnel.upgrades === 0 && r.data.funnel.paidAssessments === 0, 'S23b free-to-paid figures leave out the showcase (and an assessment still waiting for payment is not counted as sent)', r.data.funnel);
r = await admin.get('/api/admin/customers'); ok(r.data.customers.some(u => u.email === 'showcase@chain.test' && u.showcase), 'S24 the customer list marks it as the showcase');
r = await SC.post('/api/billing/checkout', { product: 'diagnostic-stock' }); ok(r.status === 400, 'S25 the showcase is never sent to payment');

console.log(`\nshowcase: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
