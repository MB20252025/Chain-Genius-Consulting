// portal-vars: QC_TODAY=2026-12-13 RESEND_API_KEY=re_test_unreachable MAIL_FROM=reports@chain.test RESEND_API_BASE=http://127.0.0.1:9
// Notifications (owner brief 19 Dec 2026): the owner hears about uploads; the customer hears about a report only when it is released;
// failed emails are visible to the owner, retried, and can be sent again. The email provider here is unreachable on purpose.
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
const OWNER = 'consultant@example.test', box = async () => (await admin.get('/api/admin/outbox')).data;
const up = async (cid, f) => (await cust.req('POST', `/api/cases/${cid}/files?name=${encodeURIComponent(f.name)}`, f.buf, { raw: true })).status;
let r = await cust.post('/api/cases', { package: 'health-check', title: 'Notify check' }); const a = r.data.id;
ok(await up(a, files[0]) === 201 && await up(a, files[1]) === 201, 'N0 two files uploaded');
let o = await box(), ups = o.outbox.filter(m => m.to_email === OWNER && m.subject === `Files uploaded: ${a}`);
ok(ups.length === 1 && ups[0].body.includes(files[0].name) && ups[0].body.includes(`/admin.html#/case/${a}`), 'N1 the owner gets one prompt email for a batch of uploads, with a link to the case', ups.map(m => m.body));
r = await cust.post('/api/cases', { package: 'diagnostic-stock', title: 'Second' }); const b2 = r.data.id; await up(b2, files[0]);
ok((await box()).outbox.filter(m => m.to_email === OWNER && m.subject === `Files uploaded: ${b2}`).length === 1, 'N2 another assessment gives its own email');
r = await cust.post('/api/cases', { package: 'diagnostic-stock', example: 'pet-shop' }); const ex = r.data.id;
ok(!(await box()).outbox.some(m => m.subject === `Files uploaded: ${ex}`), 'N3 fictional examples do not email the owner');
// failures: visible, retried, and the owner can send again
r = await admin.get('/api/admin/overview'); ok(r.data.emailRetrying >= 1 && r.data.emailFailed === 0, 'N4 failed sends are counted as being retried', { f: r.data.emailFailed, rt: r.data.emailRetrying });
const id1 = ups[0].id; for (let i = 0; i < 5; i++) await admin.post(`/api/admin/outbox/${id1}/retry`);
o = await box(); const m1 = o.outbox.find(m => m.id === id1);
ok(m1.state === 'failed' && m1.attempts >= 5 && m1.error, 'N5 after repeated failures the email is marked Failed, with its error and attempts recorded', m1 && { s: m1.state, a: m1.attempts, e: m1.error });
r = await admin.get('/api/admin/overview'); ok(r.data.emailFailed >= 1, 'N6 the owner\'s Work page counts it as failed');
ok((await cust.post(`/api/admin/outbox/${id1}/retry`)).status === 403 || (await cust.post(`/api/admin/outbox/${id1}/retry`)).status === 401, 'N7 only the owner can send emails again');
// a report: no "ready" email for a draft; one on release
const { wb } = IN.combine(files.map(f => ({ name: f.name, buf: f.buf.buffer.slice(f.buf.byteOffset, f.buf.byteOffset + f.buf.byteLength) })));
const P = IN.plan(wb, null, null, 'health-check').plan; P.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
for (const f of files.slice(2)) await up(a, f);
r = await cust.put(`/api/cases/${a}/mapping`, { plan: IN.forSave(P), result: IN.check(wb, P, { gbp: true, dates: 'dmy', productOnly: true, salesLines: false, sumLocations: false, itemPolicy: true, caseFold: false, wide: [] }), signatures: IN.signatures(wb, P) });
await cust.post(`/api/cases/${a}/submit`, {}); await admin.post('/api/test/queue'); ok(await waitReport(a), 'N8 report built (a draft)');
const ready = async () => (await box()).outbox.filter(m => m.to_email === 'pat@paws.test' && /Your report is ready/.test(m.subject)).length;
ok(await ready() === 0, 'N9 no "report ready" email for a draft PDF');
const rep = (await admin.get(`/api/admin/cases/${a}`)).data.files.find(f => f.kind === 'report');
await admin.post(`/api/admin/cases/${a}/reports/${rep.id}/approve`, { confirm: true }); ok(await ready() === 0, 'N10 none on approval either');
await admin.post(`/api/admin/cases/${a}/reports/${rep.id}/release`); ok(await ready() === 1, 'N11 exactly one, when the report is formally released');
console.log(`\nnotifications: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
