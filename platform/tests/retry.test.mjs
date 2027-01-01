// portal-vars: AUTO_RELEASE=green RENDER_BASE=http://127.0.0.1:9
// Failed processing is recorded and retried safely (owner brief 13 Dec 2026, section 3): the report renderer is pointed at an
// address where nothing answers, so every build fails as a transient fault. Fictional example data only.
import crypto from 'node:crypto'; import vm from 'node:vm'; import fs from 'node:fs'; import http from 'node:http'; import { createRequire } from 'node:module';
import { assess, autoRelease, RULES } from '../src/lib/qc.js'; import { verifyWebhook } from '../src/lib/stripe.js';
const require = createRequire(import.meta.url), BASE = process.env.PORTAL_URL, APP = new URL('../../', import.meta.url).pathname + 'applications/inventory-intelligence-engine', WHSEC = 'whsec_test_local';
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
class Client { constructor() { this.cookie = ''; }
  async req(method, path, body, { raw = false, headers = {} } = {}) { const h = { 'X-CG-Request': '1', ...headers }; if (this.cookie) h.Cookie = this.cookie; let b = body; if (body !== undefined && !raw) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
    const r = await fetch(BASE + path, { method, headers: h, body: b, redirect: 'manual' }), sc = r.headers.get('set-cookie'); if (sc) { const v = sc.split(';')[0]; this.cookie = v.endsWith('=') ? '' : v; }
    const ct = r.headers.get('content-type') || ''; return { status: r.status, data: ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) }; }
  get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } put(p, b) { return this.req('PUT', p, b); } }
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function totp(s) { let bits = 0, val = 0; const out = []; for (const c of s) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const st = Math.floor(Date.now() / 30000), m = Buffer.alloc(8); m.writeUInt32BE(Math.floor(st / 2 ** 32), 0); m.writeUInt32BE(st >>> 0, 4); const h = crypto.createHmac('sha1', Buffer.from(out)).update(m).digest(), o = h[19] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); }
const sign = (body, t = Math.floor(Date.now() / 1000), secret = WHSEC) => `t=${t},v1=${crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
const hook = async (ev, sig) => { const body = JSON.stringify(ev); const r = await fetch(BASE + '/api/payments/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Stripe-Signature': sig || sign(body) }, body }); return { status: r.status, data: await r.json() }; };


const W = vm.createContext({ TextDecoder, Uint8Array, ArrayBuffer, Date, console, btoa, atob }); W.window = W; W.globalThis = W; W.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
for (const f of [APP + '/assets/xlsx.mini.min.js', APP + '/js/import/customer-matching.js', APP + '/js/import/data-intel.js', APP + '/js/resale/resale-ordering.js', 'public/js/common.js', 'public/js/intake.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), W, { filename: f });
const X = W.XLSX, IN = W.CGIntake, L = W.CGMap.logic, GEN = require(APP + '/examples/generate.js');
const anon = new Client(), admin = new Client(), cust = new Client(), PW = 'correct horse battery staple';
await anon.post('/api/setup', { token: 'test-setup-token-123456', email: 'c@chain.test', password: 'river lantern orchard 2026', name: 'Benn' });
await admin.post('/api/auth/login', { email: 'c@chain.test', password: 'river lantern orchard 2026' }); await admin.post('/api/auth/mfa/enable', { code: totp((await admin.post('/api/auth/mfa/setup')).data.secret) });
await anon.post('/api/auth/register', { name: 'Pat', business: 'Paws (fictional)', email: 'pat@paws.test', password: PW });
{ const o = (await admin.get('/api/admin/outbox')).data.outbox.find(m => /verify\.html#/.test(m.body)); await anon.post('/api/auth/verify', { token: o.body.match(/verify\.html#([\w-]+)/)[1] }); }
await cust.post('/api/auth/login', { email: 'pat@paws.test', password: PW }); await cust.post('/api/auth/terms', { accept: true, version: (await cust.get('/api/auth/me')).data.user.termsVersion });
const waitReport = async (id, ms = 120000) => { const t = Date.now(); while (Date.now() - t < ms) { await admin.post('/api/test/queue'); const d = (await admin.get(`/api/admin/cases/${id}`)).data; const f = d.files.find(x => x.kind === 'report'); if (f && (d.case.status !== 'submitted')) return d; await new Promise(r => setTimeout(r, 1500)); } return (await admin.get(`/api/admin/cases/${id}`)).data; };
async function send(pkg, files, matching, title) { // upload, match as the portal does (the customer accepts SCIE's proposals), send
  const cid = (await cust.post('/api/cases', { package: pkg, title })).data.id; for (const f of files) await cust.req('POST', `/api/cases/${cid}/files?name=${encodeURIComponent(f.name)}`, f.buf, { raw: true });
  const { wb } = IN.combine(files.map(f => ({ name: f.name, buf: f.buf.buffer.slice(f.buf.byteOffset, f.buf.byteOffset + f.buf.byteLength) }))), P = IN.plan(wb, null, null, pkg).plan;
  P.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
  const res = IN.check(wb, P, Object.assign({ gbp: true, dates: '', productOnly: false, salesLines: false, sumLocations: false, itemPolicy: true, caseFold: false, wide: [] }, matching));
  await cust.put(`/api/cases/${cid}/mapping`, { plan: IN.forSave(P), result: res, signatures: IN.signatures(wb, P) }); return { cid, res, submit: async () => { const oc = (await cust.get(`/api/cases/${cid}`)).data.case.orgId; await admin.post(`/api/admin/orgs/${oc}/entitlements`, { product: pkg, uses: 1 }); return cust.post(`/api/cases/${cid}/submit`, {}); } }; // Stripe only (22 Dec 2026): purchase granted by the owner here
}

const shop = GEN.build().find(b => b.id === 'pet-shop'), files = GEN.toBuffers(X, shop);
const g = await send('diagnostic-stock', files, shop.matching, 'Retry'); let r = await g.submit();
ok(r.status === 200 && r.data.status === 'analysing', 'T1 sent with a complete matching (with its purchase in place, granted by the owner here)', r.data);
let d; for (let i = 0; i < 40; i++) { await new Promise(x => setTimeout(x, 1500)); d = (await admin.get(`/api/admin/cases/${g.cid}`)).data; if (d.timeline.some(e => e.action === 'report.build_retry')) break; }
ok(d.timeline.some(e => e.action === 'report.build_retry' && /could not be built/.test(e.detail || '')), 'T2 the failed build is recorded with its reason, as a fault to retry', d.timeline.slice(-3));
r = await admin.post('/api/test/queue'); ok(Array.isArray(r.data) && r.data.length === 0, 'T3 it is not retried at once: the next attempt waits (back-off of 5, 20 then 60 minutes)', r.data);
const ov = (await admin.get('/api/admin/overview')).data; ok(ov.queue.some(q => q.caseId === g.cid && q.kind === 'building'), 'T4 the consultant sees it waiting to be prepared, not lost');
ok(!(await cust.get(`/api/cases/${g.cid}`)).data.files.some(f => f.kind === 'report') && (await cust.get(`/api/cases/${g.cid}`)).data.case.status === 'analysing', 'T5 the customer sees no report and no error: their assessment is still being analysed');
for (let i = 0; i < 3; i++) { await admin.post('/api/test/jobs-due'); await admin.post('/api/test/queue'); }
{ const d = (await admin.get(`/api/admin/cases/${g.cid}`)).data, ob = (await admin.get('/api/admin/outbox')).data.outbox, cs = (await cust.get(`/api/cases/${g.cid}`)).data.case;
  ok(d.timeline.some(e => e.action === 'report.build_failed') && ob.some(m => /^Report could not be prepared/.test(m.subject)), 'T6 after the last attempt the build is recorded as failed and the consultant is emailed', d.timeline.slice(-3));
  ok(ob.filter(m => /^Your report is delayed/.test(m.subject) && /nothing you sent has been lost/.test(m.body)).length >= 1 && /taking longer than usual/.test(cs.statusNote || ''), 'T7 the customer is told once, plainly, that the report is delayed and nothing is needed from them', cs); }
// a submission cut off after its status was saved (the customer closed the tab straight after Send, 29 Dec 2026 on staging)
{ const g2 = await send('diagnostic-stock', files, shop.matching, 'Cut off'); await g2.submit(); await admin.post(`/api/test/cut-submission?case=${g2.cid}`);
  const h = await admin.post('/api/test/heal'), d2 = (await admin.get(`/api/admin/cases/${g2.cid}`)).data, again = (await admin.post('/api/test/heal')).data;
  ok(h.data.healed >= 1 && d2.timeline.some(e => e.action === 'report.build_requeued') && (await admin.get('/api/admin/overview')).data.queue.some(q => q.caseId === g2.cid && q.kind === 'building') && again.healed === 0,
    'T8 a case left "analysing" with no build (request cut off) is given its build by the scheduled run, once', { h: h.data, again, t: d2.timeline.slice(-2) }); }
{ const { DAILY_LIMIT, RATE_LIMIT, nextUtcDay } = await import('../src/lib/build-limits.js');
  ok(DAILY_LIMIT.test('Unable to create new browser: code: 429: message: Browser time limit exceeded for today') && !DAILY_LIMIT.test('The report could not be built: connection refused') && !DAILY_LIMIT.test('Unable to create new browser: code: 429: message: Rate limit exceeded') && RATE_LIMIT.test('Unable to create new browser: code: 429: message: Rate limit exceeded') && !RATE_LIMIT.test('The report could not be built: connection refused') && nextUtcDay(new Date('2026-12-29T23:59:00Z')) === '2026-12-30T00:05:00.000Z',
    'T9 Cloudflare\'s daily browser-time answer is recognised (and ordinary failures and its one-browser-per-20-seconds limit are not): such a build waits for 00:05 UTC without using an attempt'); }
console.log(`\nretry: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
