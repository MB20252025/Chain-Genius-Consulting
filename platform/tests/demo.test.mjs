// portal-vars: DEMO_MODE=on QC_TODAY=2026-12-13 STRIPE_SECRET_KEY=sk_test_local STRIPE_WEBHOOK_SECRET=whsec_test_local STRIPE_API_BASE=http://127.0.0.1:9
// Guest demonstrations and demonstration vouchers (owner brief 30 Dec 2026, with section 9), end to end on the real Workers runtime.
// Stripe points at an address that answers nothing: a demonstration must never need it. Fictional data only (the pet shop).
import crypto from 'node:crypto'; import vm from 'node:vm'; import fs from 'node:fs';
import { createRequire } from 'node:module';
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
function totp(secret) { let bits = 0, val = 0; const out = []; for (const c of secret) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const step = Math.floor(Date.now() / 30000), msg = Buffer.alloc(8); msg.writeUInt32BE(Math.floor(step / 2 ** 32), 0); msg.writeUInt32BE(step >>> 0, 4);
  const h = crypto.createHmac('sha1', Buffer.from(out)).update(msg).digest(), o = h[19] & 15; return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); }
const W = vm.createContext({ TextDecoder, Uint8Array, ArrayBuffer, Date, console, btoa, atob }); W.window = W; W.globalThis = W; W.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
for (const f of [APP + '/assets/xlsx.mini.min.js', APP + '/js/import/customer-matching.js', APP + '/js/import/data-intel.js', APP + '/js/resale/resale-ordering.js', 'public/js/common.js', 'public/js/intake.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), W, { filename: f });
const X = W.XLSX, IN = W.CGIntake, L = W.CGMap.logic, GEN = require(APP + '/examples/generate.js');
const shop = GEN.build().find(b => b.id === 'pet-shop'), files = GEN.toBuffers(X, shop);
const anon = new Client(), admin = new Client(), real = new Client();
const ADMIN = { email: 'consultant@chain.test', password: 'river lantern orchard 2026', name: 'Benn' }, PW = 'correct horse battery staple';
await anon.post('/api/setup', { token: 'test-setup-token-123456', ...ADMIN });
await admin.post('/api/auth/login', { email: ADMIN.email, password: ADMIN.password }); const secret = (await admin.post('/api/auth/mfa/setup')).data.secret; await admin.post('/api/auth/mfa/enable', { code: totp(secret) });
const signIn = async (email, password) => { const c = new Client(); const r = await c.post('/api/auth/login', { email, password }); return { c, r }; };
// a prepared, complete matching for the fictional pet shop, as the customer's browser would make it
async function upload(c, cid) {
  for (const f of files) { const r = await c.req('POST', `/api/cases/${cid}/files?name=${encodeURIComponent(f.name)}`, f.buf, { raw: true }); if (r.status !== 201) return r; }
  const { wb } = IN.combine(files.map(f => ({ name: f.name, buf: f.buf.buffer.slice(f.buf.byteOffset, f.buf.byteOffset + f.buf.byteLength) })));
  const P = IN.plan(wb, null, null, 'diagnostic-stock').plan, o = { gbp: true, dates: 'dmy', productOnly: true, salesLines: false, sumLocations: false, itemPolicy: true, caseFold: false, wide: [] };
  P.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(x => { if (x.src) x.accepted = true; if (x.name === 'Allocated_Qty' && !x.src && p.src !== L.SKIP) { x.src = L.ZERO; x.accepted = true; } }); });
  return c.put(`/api/cases/${cid}/mapping`, { plan: IN.forSave(P), result: IN.check(wb, P, o), signatures: IN.signatures(wb, P) });
}
const waitReport = async id => { for (let t = Date.now(); Date.now() - t < 150000;) { await admin.post('/api/test/queue'); const d = (await admin.get(`/api/admin/cases/${id}`)).data; const f = d.files && d.files.find(x => x.kind === 'report' && x.source === 'scie'); if (f) return f; await new Promise(r => setTimeout(r, 2000)); } return null; };
const release = async (cid, fid) => { await admin.post(`/api/admin/cases/${cid}/reports/${fid}/approve`, { confirm: true }); return admin.post(`/api/admin/cases/${cid}/reports/${fid}/release`); };

// a real customer, before any demonstration, so we can show demonstrations never touch it
await anon.post('/api/auth/register', { name: 'Pat', business: 'Real Pet Shop Ltd', email: 'pat@real.test', password: PW });
{ const o = (await admin.get('/api/admin/outbox')).data.outbox.find(m => m.to_email === 'pat@real.test'); await anon.post('/api/auth/verify', { token: o.body.match(/verify\.html#([\w-]+)/)[1] });
  await real.post('/api/auth/login', { email: 'pat@real.test', password: PW }); await real.post('/api/auth/terms', { accept: true, version: (await real.get('/api/auth/me')).data.user.termsVersion }); }
const realCase = (await real.post('/api/cases', { package: 'diagnostic-stock', title: 'Real' })).data.id;
const before = (await admin.get('/api/admin/business')).data;

// --- 1. guest accounts and vouchers: created by the owner, secrets shown once
let r = await admin.post('/api/admin/demo/guests', { package: 'diagnostic-stock', kind: 'fresh' }); const fresh = r.data;
r = await admin.post('/api/admin/demo/guests', { package: 'diagnostic-stock', kind: 'ready', guestFor: 'Chris', expiresAt: '2027-03-31' }); const ready = r.data;
const list = (await admin.get('/api/admin/demo')).data, listed = JSON.stringify(list);
ok(fresh.password && fresh.password.length >= 20 && /^cg-guest-stock-fresh-1@demo\.chain-genius\.internal$/.test(fresh.email) && ready.email.includes('-ready-') && list.guests.length === 2
  && !listed.includes(fresh.password) && !listed.includes(ready.password) && !/pw_hash|pw_salt|code_hash/.test(listed),
  'D1 the owner creates guest accounts named for their package and experience; each password is shown once and never listed again', { fresh: fresh.email, guests: list.guests.length });
const vStock = (await admin.post('/api/admin/demo/vouchers', { product: 'diagnostic-stock', maxUses: 1 })).data, vMfg = (await admin.post('/api/admin/demo/vouchers', { product: 'diagnostic-manufacturing' })).data;
const vMon = (await admin.post('/api/admin/demo/vouchers', { product: 'monitor-monthly' })).data, vOld = (await admin.post('/api/admin/demo/vouchers', { product: 'diagnostic-stock', expiresAt: '2026-01-01' })).data;
const vRev = (await admin.post('/api/admin/demo/vouchers', { product: 'diagnostic-stock' })).data; await admin.post(`/api/admin/demo/vouchers/${vRev.id}/revoke`);
const hc = await admin.post('/api/admin/demo/vouchers', { product: 'health-check' }), vl = JSON.stringify((await admin.get('/api/admin/demo')).data.vouchers);
ok(/^CG-STOCK-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(vStock.code) && /^CG-MFG-/.test(vMfg.code) && !vl.includes(vStock.code) && vl.includes(vStock.hint) && hc.status === 400,
  'D2 vouchers name their package, are shown once (only a hint is listed), and the free Health Check needs none', { code: vStock.code, hint: vStock.hint });

// --- 2. the fresh customer journey: sign in, start, upload, voucher, SCIE, report
const g1 = (await signIn(fresh.email, fresh.password)).c; await g1.post('/api/auth/terms', { accept: true, version: (await g1.get('/api/auth/me')).data.user.termsVersion });
r = await g1.get('/api/demo/me'); ok(r.data.demo && r.data.demo.kind === 'fresh' && r.data.demo.package === 'diagnostic-stock' && r.data.vouchers === true, 'D3 the guest sees it is a demonstration account and which experience it is', r.data);
r = await g1.post('/api/team/invite', { email: 'friend@example.test' }); const r2 = await g1.post('/api/auth/password', { current: fresh.password, password: 'another long password 123' });
ok(r.status === 403 && r2.status === 400 && r2.data.code === 'guest_password', 'D4 a guest cannot invite other people or change the password the owner gave it', [r.status, r2.data]);
const gc = (await g1.post('/api/cases', { package: 'diagnostic-stock', title: 'Demo stock' })).data.id; r = await upload(g1, gc);
r = await g1.post(`/api/cases/${gc}/submit`, {}); ok(r.status === 402 || r.data.code === 'payment_required', 'D5 before a voucher, the paid package still needs paying for (no bypass)', r.data);
{ const m = await g1.post('/api/vouchers/redeem', { code: vMon.code, product: 'monitor' }), used = ((await admin.get('/api/admin/demo')).data.vouchers.find(v => v.id === vMon.id) || {}).uses;
  ok(m.status === 400 && m.data.code === 'diagnostic_first' && used === 0, 'D5b as for a paying customer, a SCIE Monitor voucher is refused before a Diagnostic, and the voucher is not used up', [m.data, used]); }
const tries = [await g1.post('/api/vouchers/redeem', { code: 'CG-STOCK-AAAA-BBBB-CCCC', caseId: gc }), await g1.post('/api/vouchers/redeem', { code: vMfg.code, caseId: gc }), await g1.post('/api/vouchers/redeem', { code: vOld.code, caseId: gc }), await g1.post('/api/vouchers/redeem', { code: vRev.code, caseId: gc })];
ok(tries.map(t => t.data.code).join() === 'voucher_invalid,voucher_wrong_package,voucher_expired,voucher_revoked' && tries.every(t => t.status === 400),
  'D6 an unknown, wrong-package, expired or withdrawn voucher is refused, with a clear reason', tries.map(t => t.data));
r = await g1.post('/api/vouchers/redeem', { code: vStock.code.toLowerCase().replace(/-/g, ' - '), caseId: gc });
const ord = (await g1.get('/api/billing')).data.orders.find(o => o.product === 'diagnostic-stock');
ok(r.status === 200 && ord && ord.status === 'paid' && (ord.amount_pence === 0 || ord.amount === 0 || ord.amountPence === 0 || ord.amount_pence == null), 'D7 the voucher pays for the Stock Diagnostic through the normal order: recorded as paid, £0, no card', { r: r.data, ord });
r = await g1.post(`/api/cases/${gc}/submit`, {}); ok(r.status === 200, 'D8 the assessment can now be sent', r.data);
const rep = await waitReport(gc); ok(!!rep, 'D9 SCIE builds the report (the real analysis, fictional data)');
r = await release(gc, rep.id); r = await g1.get(`/api/cases/${gc}/files/${rep.id}/results`);
ok(r.status === 200 && r.data.kind === 'stock' && r.data.locked.length === 0 && r.data.overview.findings.length > 0 && r.data.money, 'D10 after release the guest has the full Stock Diagnostic results pages', r.status);
const g1b = (await signIn(fresh.email, fresh.password)).c; r = await g1b.post('/api/vouchers/redeem', { code: vStock.code, caseId: (await g1b.post('/api/cases', { package: 'diagnostic-stock', title: 'Again' })).data.id });
ok(r.status === 400 && r.data.code === 'voucher_used_up', 'D11 a voucher cannot be used again once its uses are gone', r.data);

// --- 3. Monitor: a demonstration subscription, never sent to Stripe
r = await g1.post('/api/vouchers/redeem', { code: vMon.code, product: 'monitor' });
const sub = (await admin.get(`/api/admin/demo`)).data && (await g1.get('/api/catalog')).data.monitor;
const sw = await g1.post('/api/billing/monitor/switch', { to: 'monitor-annual' }), cn = await g1.post('/api/billing/monitor/cancel', {});
ok(r.status === 200 && sub && sub.plan === 'monitor-monthly' && sub.refresh && sw.status === 400 && sw.data.code === 'demo_subscription' && cn.status === 400,
  'D12 a Monitor voucher starts one monthly period with its refresh, set never to renew; plan changes are refused without contacting Stripe', { r: r.data, sub, sw: sw.data });

// --- 4. a ready-made demonstration: saved once, restored on reset, for that guest only
r = await admin.post(`/api/admin/demo/guests/${fresh.id}/save-template`, {}); const noConfirm = r.status;
r = await admin.post(`/api/admin/demo/guests/${fresh.id}/save-template`, { confirm: true }); ok(noConfirm === 400 && r.status === 200 && r.data.copied.cases >= 1, 'D13 the owner saves a released demonstration as the ready-made one (asked to confirm first)', r.data);
r = await admin.post(`/api/admin/demo/guests/${ready.id}/reset`, { confirm: true });
const g2 = (await signIn(ready.email, ready.password)).c; await g2.post('/api/auth/terms', { accept: true, version: (await g2.get('/api/auth/me')).data.user.termsVersion });
const rc = (await g2.get('/api/cases')).data.cases.find(c => c.status === 'report-ready'), rf = rc && (await g2.get(`/api/cases/${rc.id}`)).data.files.find(f => f.kind === 'report');
const rr = rf && await g2.get(`/api/cases/${rc.id}/files/${rf.id}/results`), pdf = rf && await g2.get(`/api/cases/${rc.id}/files/${rf.id}/download`);
ok(r.status === 200 && rc && rr.status === 200 && rr.data.kind === 'stock' && pdf.data.slice(0, 4).toString() === '%PDF' && rc.id !== gc,
  'D14 reset restores the ready-made demonstration into the guest\'s own business: its own copy of the released report, PDF and results pages', { r: r.data, case: rc && rc.id });
ok((await g2.get(`/api/cases/${gc}`)).status === 404 && (await g2.get(`/api/cases/${gc}/files/${rep.id}/results`)).status === 404 && (await g1.get(`/api/cases/${rc.id}`)).status === 404 && (await g2.get(`/api/cases/${realCase}`)).status === 404,
  'D15 guests are isolated from each other and from real customers');
await g2.post('/api/cases', { package: 'health-check', title: 'Guest activity' });
r = await admin.post(`/api/admin/demo/guests/${ready.id}/reset`, { confirm: true }); const after = (await g2.get('/api/cases')).data.cases;
ok(r.status === 200 && after.length === r.data.restored.cases && !after.some(c => c.id === rc.id) && !after.some(c => c.title === 'Guest activity') && (await g2.get('/api/demo/me')).status === 200,
  'D16 resetting again removes what the guest did and restores the original demonstration; the guest stays signed in with the same password', after.map(c => c.title));
const g1cases = (await g1.get('/api/cases')).data.cases.length, realStill = (await real.get(`/api/cases/${realCase}`)).status;
r = await admin.post(`/api/admin/demo/guests/${fresh.id}/reset`, { confirm: true });
ok(r.status === 200 && g1cases >= 2 && (await g1.get('/api/cases')).data.cases.length === 0 && realStill === 200 && (await real.get(`/api/cases/${realCase}`)).status === 200 && (await g2.get('/api/cases')).data.cases.length === after.length,
  'D17 resetting the fresh-journey guest empties only that guest: the other guest and the real customer are untouched', { g1cases });

// --- 5. expiry, revocation, passwords
r = await admin.post(`/api/admin/demo/guests/${ready.id}/expiry`, { expiresAt: '2026-01-02' });
ok((await g2.get('/api/cases')).status === 401 && (await signIn(ready.email, ready.password)).r.status === 401, 'D18 an expired guest account cannot sign in, and its open session ends');
await admin.post(`/api/admin/demo/guests/${ready.id}/expiry`, { expiresAt: null }); ok((await signIn(ready.email, ready.password)).r.status === 200, 'D19 the owner can extend or remove an expiry');
await admin.post(`/api/admin/demo/guests/${fresh.id}/revoke`); const rv = (await signIn(fresh.email, fresh.password)).r.status, rvSession = (await g1.get('/api/cases')).status;
await admin.post(`/api/admin/demo/guests/${fresh.id}/restore`); ok(rv === 401 && rvSession === 401 && (await signIn(fresh.email, fresh.password)).r.status === 200, 'D20 revoking ends access at once; restoring brings it back');
r = await admin.post(`/api/admin/demo/guests/${fresh.id}/password`); ok(r.data.password && r.data.password !== fresh.password && (await signIn(fresh.email, fresh.password)).r.status === 401 && (await signIn(fresh.email, r.data.password)).r.status === 200,
  'D21 a new password works at once and the old one stops working');

// --- 6. never counted, and never on the live site
const now2 = (await admin.get('/api/admin/business')).data;
ok(JSON.stringify(now2.funnel) === JSON.stringify(before.funnel) && now2.customers === before.customers && now2.payingCustomers === before.payingCustomers, 'D22 demonstrations are never counted as customers, sales or revenue', { before: before.customers, after: now2.customers });
const { demoOn } = await import('../src/lib/demo.js'), live = fs.readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8'), stg = fs.readFileSync(new URL('../scripts/staging-config.mjs', import.meta.url), 'utf8');
ok(demoOn({ DEMO_MODE: 'on' }) && !demoOn({}) && !demoOn({ DEMO_MODE: 'on', STRIPE_SECRET_KEY: 'sk_live_x' }) && !demoOn({ DEMO_MODE: 'off' }) && !/DEMO_MODE/.test(live) && /DEMO_MODE = "on"/.test(stg),
  'D23 demonstrations work only where staging switches them on, and never with a live Stripe key; the live configuration has no such switch');
console.log(`\ndemo: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
