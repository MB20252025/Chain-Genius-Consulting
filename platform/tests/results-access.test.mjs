// portal-vars: QC_TODAY=2026-12-13 AUTO_RELEASE=off
// Complete customer results by package (30 Dec 2026, owner approval of "SCIE customer portal: what to expose, and to whom").
// End to end on the real Workers runtime with SCIE in a local Chrome, fictional data only:
//   - each package receives exactly its areas, built from SCIE's own results, complete (every item, no display limit);
//   - locked areas (free Health Check) have no stored file, so their data can never reach the browser;
//   - a Stock package never receives manufacturing results, even when the data it was sent holds materials;
//   - another business cannot open any of it; owner-only information is never in what customers receive;
//   - the Excel download holds the complete authorised results; large businesses work;
//   - each report shows how long it is kept, and the reminder 30 days before deletion is sent once.
import crypto from 'node:crypto'; import vm from 'node:vm'; import fs from 'node:fs'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const require = createRequire(import.meta.url), BASE = process.env.PORTAL_URL, APP = new URL('../../', import.meta.url).pathname + 'applications/inventory-intelligence-engine';
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
class Client {
  constructor() { this.cookie = ''; }
  async req(method, path, body, { raw = false } = {}) {
    const h = { 'X-CG-Request': '1' }; if (this.cookie) h.Cookie = this.cookie; let b = body; if (body !== undefined && !raw) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
    const r = await fetch(BASE + path, { method, headers: h, body: b, redirect: 'manual' }), sc = r.headers.get('set-cookie'); if (sc) { const v = sc.split(';')[0]; this.cookie = v.endsWith('=') ? '' : v; }
    const ct = r.headers.get('content-type') || '', text = ct.includes('json') ? await r.text() : null;
    return { status: r.status, text, data: text != null ? JSON.parse(text || 'null') : Buffer.from(await r.arrayBuffer()) };
  }
  get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } put(p, b) { return this.req('PUT', p, b); }
}
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function totp(secret) { let bits = 0, val = 0; const out = []; for (const c of secret) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const step = Math.floor(Date.now() / 30000), msg = Buffer.alloc(8); msg.writeUInt32BE(Math.floor(step / 2 ** 32), 0); msg.writeUInt32BE(step >>> 0, 4);
  const h = crypto.createHmac('sha1', Buffer.from(out)).update(msg).digest(), o = h[19] & 15; return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); }
const W = vm.createContext({ TextDecoder, Uint8Array, ArrayBuffer, Date, console, btoa, atob }); W.window = W; W.globalThis = W; W.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
for (const f of [APP + '/assets/xlsx.mini.min.js', APP + '/js/import/customer-matching.js', APP + '/js/import/data-intel.js', APP + '/js/resale/resale-ordering.js', 'public/js/common.js', 'public/js/intake.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), W, { filename: f });
const X = W.XLSX, IN = W.CGIntake, L = W.CGMap.logic, GEN = require(APP + '/examples/generate.js'), BUS = GEN.build();
const shop = BUS.find(b => b.id === 'pet-shop'), maker = BUS.find(b => b.id === 'manufacturer');
// a large fictional business: the pet shop's 25 products copied 60 times under new codes (1,500 products), across every file
function scaled(b, k) { const c = structuredClone(b), code = /^PS-\d{4}$/, po = /^PO\d+$/;
  const grow = rows => [rows[0], ...rows.slice(1).flatMap(r => Array.from({ length: k }, (_, i) => r.map(v => (typeof v === 'string' && code.test(v) ? `${v}-${String(i).padStart(2, '0')}` : typeof v === 'string' && po.test(v) ? `${v}-${i}` : v))))];
  for (const f of c.files) { if (f.rows) { if (f.rows.slice(1).some(r => r.some(v => code.test(v)))) f.rows = grow(f.rows); } else for (const n of Object.keys(f.sheets)) if (f.sheets[n].slice(1).some(r => r.some(v => code.test(v)))) f.sheets[n] = grow(f.sheets[n]); }
  // the long histories as CSV exports (day-first dates), as a business this size would send them: the platform takes files up to 3 MB
  const dmy = d => `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
  for (const f of c.files) if (f.sheets && Object.keys(f.sheets).length === 1 && Object.values(f.sheets)[0].length > 2000) { f.rows = Object.values(f.sheets)[0].map(r => r.map(v => (v instanceof Date ? dmy(v) : v))); delete f.sheets; f.name = f.name.replace(/\.xlsx$/, '.csv'); }
  return c; }

const anon = new Client(), admin = new Client();
const ADMIN = { email: 'consultant@chain.test', password: 'river lantern orchard 2026', name: 'Benn' }, PW = 'correct horse battery staple';
await anon.post('/api/setup', { token: 'test-setup-token-123456', ...ADMIN });
await admin.post('/api/auth/login', { email: ADMIN.email, password: ADMIN.password }); const secret = (await admin.post('/api/auth/mfa/setup')).data.secret; await admin.post('/api/auth/mfa/enable', { code: totp(secret) });
async function customer(name, business) { const c = new Client(), email = name.toLowerCase() + '@' + business.toLowerCase().replace(/\W+/g, '') + '.test';
  const rg = await anon.post('/api/auth/register', { name, business, email, password: PW }); if (rg.status >= 300) console.log('register', email, rg.status, rg.text);
  const o = (await admin.get('/api/admin/outbox')).data.outbox.find(m => m.to_email === email && m.body.includes('/verify.html#')); await anon.post('/api/auth/verify', { token: o.body.match(/verify\.html#([\w-]+)/)[1] });
  await c.post('/api/auth/login', { email, password: PW }); const me = (await c.get('/api/auth/me')).data; await c.post('/api/auth/terms', { accept: true, version: me.user.termsVersion });
  c.org = (await c.get('/api/auth/me')).data.orgs[0].id; c.email = email; return c; }
// one assessment, as the customer's browser sends it; paid packages through the owner's grant (Stripe is covered elsewhere); the owner releases
async function assess(c, pkg, bus, opts = {}) {
  const cid = (await c.post('/api/cases', { package: pkg, title: `${pkg} (${bus.name})` })).data.id, files = GEN.toBuffers(X, bus);
  const up = []; for (const f of files) { const u = await c.req('POST', `/api/cases/${cid}/files?name=${encodeURIComponent(f.name)}`, f.buf, { raw: true }); up.push(u.status === 201 ? 201 : `${f.name}: ${u.status} ${(u.text || '').slice(0, 160)}`); }
  const { wb } = IN.combine(files.map(f => ({ name: f.name, buf: f.buf.buffer.slice(f.buf.byteOffset, f.buf.byteOffset + f.buf.byteLength) })));
  const P = IN.plan(wb, null, null, pkg).plan, o = Object.assign({ gbp: true, dates: 'dmy', productOnly: false, salesLines: false, sumLocations: false, itemPolicy: true, caseFold: false, wide: [] }, bus.matching || {}, opts);
  P.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(x => { if (x.src) x.accepted = true; if (x.name === 'Allocated_Qty' && !x.src && p.src !== L.SKIP) { x.src = L.ZERO; x.accepted = true; } }); });
  if (bus.snapshot && o.stockDate == null) o.stockDate = bus.snapshot;
  const m = await c.put(`/api/cases/${cid}/mapping`, { plan: IN.forSave(P), result: IN.check(wb, P, o), signatures: IN.signatures(wb, P) });
  if (pkg !== 'health-check') await admin.post(`/api/admin/orgs/${c.org}/entitlements`, { product: pkg, uses: 1 });
  const s = await c.post(`/api/cases/${cid}/submit`, {}); let rep = null;
  for (let t = Date.now(); Date.now() - t < 600000 && !rep;) { await admin.post('/api/test/queue'); rep = ((await admin.get(`/api/admin/cases/${cid}`)).data.files || []).find(f => f.kind === 'report' && f.source === 'scie'); if (!rep) await new Promise(r => setTimeout(r, 1500)); }
  if (rep) { await admin.post(`/api/admin/cases/${cid}/reports/${rep.id}/approve`, { confirm: true }); await admin.post(`/api/admin/cases/${cid}/reports/${rep.id}/release`); }
  return { cid, fid: rep && rep.id, mapping: m.data && m.data.status, sent: s.status, uploads: up.every(x => x === 201) ? 'all stored' : up };
}
const base = a => `/api/cases/${a.cid}/files/${a.fid}/results`;
const AREAS = ['stock', 'money', 'forecast', 'buy', 'suppliers', 'make', 'data', 'excel'];
async function all(c, a) { const main = await c.get(base(a)), out = { main }; for (const x of AREAS) out[x] = await c.get(`${base(a)}/${x}`); return out; }
const pdfText = buf => { const f = join(tmpdir(), 'cg-ra-' + process.pid + '.pdf'); fs.writeFileSync(f, buf); try { return execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8', maxBuffer: 64 << 20 }); } finally { fs.rmSync(f, { force: true }); } };
const keysDeep = (o, acc = new Set()) => { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (!Array.isArray(o)) acc.add(k); keysDeep(v, acc); } return acc; };

// --- the businesses and their assessments
// (five sign-ups per address: the large business is a second assessment of the pet shop, and the manufacturer's data is also sent by
// the manufacturer itself as a Stock Diagnostic, which checks that one business's two packages stay apart)
const S = await customer('Pat', 'Paws Claws fictional'), M = await customer('Sam', 'Northstar fictional'), H = await customer('Hal', 'Health check fictional'), O = await customer('Olly', 'Other fictional'), MS = M, BIG = S;
const aS = await assess(S, 'diagnostic-stock', shop), aM = await assess(M, 'diagnostic-manufacturing', maker), aMS = await assess(MS, 'diagnostic-stock', maker, { productOnly: false }), aH = await assess(H, 'health-check', shop);
ok([aS, aM, aMS, aH].every(a => a.fid && a.mapping === 'complete' && a.sent === 200), 'RA0 four fictional assessments are built by SCIE and released: Stock, Manufacturing, the same manufacturer\'s data as a Stock Diagnostic, and a Free Health Check', [aS, aM, aMS, aH]);
const rS = await all(S, aS), rM = await all(M, aM), rMS = await all(MS, aMS), rH = await all(H, aH);
const got = r => AREAS.filter(x => r[x].status === 200);

// 1. each package receives exactly its areas
ok(got(rS).join() === 'stock,money,forecast,buy,suppliers,data,excel' && rS.main.data.areas.join() === got(rS).join() && rS.make.status === 403 && rS.main.data.kind === 'stock',
  'RA1 Stock Diagnostic: Stock health, Money, Forecasts, What to buy, Suppliers, Your data and the Excel results; Materials & production is refused', { got: got(rS), make: rS.make.status });
ok(got(rM).join() === AREAS.join() && rM.main.data.kind === 'manufacturing' && rM.make.data.materials.rows.length === rM.make.data.materials.total && rM.make.data.reconciliation && rM.make.data.attainment && rM.make.data.feasibility,
  'RA2 Manufacturing Diagnostic: every area, Materials & production with materials, MRP, production orders, schedule attainment and on-order reconciliation', { got: got(rM) });
// 2. complete results: every item SCIE has, nothing cut for display
{ const st = rS.stock.data, fc = rS.forecast.data, xs = rS.excel.data.sheets, prod = xs.find(s => s.name === 'Products');
  ok(st.products.rows.length === st.products.total && st.products.total === 25 && fc.rows.rows.length === fc.rows.total && fc.products.length === fc.rows.total && rS.buy.data.policy.rows.length === 25 && rS.data.data.assumptions.length > 10,
    'RA3 complete item-level results: all 25 products, every forecast with its series, every reorder point with SCIE\'s verdict, and the assumptions used', { products: st.products.total, forecasts: fc.rows.total }); }
// 3. the Excel results: the engine workbook's sheets, complete, cut to the package
{ const xm = rM.excel.data.sheets, xs = rS.excel.data.sheets, n = s => s.map(x => x.name).join();
  ok(n(xm).includes('Materials') && n(xm).includes('On-order reconciliation') && xm.find(s => s.name === 'Products').rows.length === rM.stock.data.products.total && xm.find(s => s.name === 'Materials').rows.length === rM.make.data.materials.total
    && !n(xs).includes('Materials') && xs.find(s => s.name === 'Products').rows.length === 25 && rS.excel.data.assumptions.length > 10,
    'RA4 the Excel results hold the complete engine workbook for the package: every product (and, for Manufacturing, every material and the on-order reconciliation) plus the assumptions', { mfg: n(xm), stock: n(xs) }); }
// 4. a Stock package never receives manufacturing results, even when its data holds materials
{ const mats = rM.make.data.materials.rows.map(r => String(r[0])), text = AREAS.filter(x => rMS[x].status === 200).map(x => rMS[x].text).join('') + rMS.main.text;
  const leaked = mats.filter(id => new RegExp(`"${id}( |")`).test(text));
  // the PDF too (30 Dec 2026, owner): a Stock package is analysed as products only, so its report cannot name a material
  const pS = pdfText((await MS.get(`/api/cases/${aMS.cid}/files/${aMS.fid}/download`)).data), pM = pdfText((await M.get(`/api/cases/${aM.cid}/files/${aM.fid}/download`)).data);
  const inPdf = mats.filter(id => pS.includes(id)), note = /SCIE analysed products only/.test(pS.replace(/\s+/g, ' ')), mfgPdf = /Materials and production/.test(pM) && mats.some(id => pM.includes(id));
  ok(got(rMS).join() === 'stock,money,forecast,buy,suppliers,data,excel' && rMS.main.data.kind === 'stock' && !rMS.main.data.production && !(rMS.main.data.buy || {}).mrp && !rMS.stock.data.materials && !rMS.main.data.stock.rmCoverLt
    && rMS.main.data.counts.materials == null && !rMS.excel.data.sheets.some(s => /Material|reconciliation|attainment/i.test(s.name)) && !rMS.suppliers.data.scorecard.columns.some(c => /material/i.test(c)) && leaked.length === 0
    && inPdf.length === 0 && !/Materials and production/.test(pS) && /SCIE analysed products only/.test(pS.replace(/\s+/g, ' ')) && mfgPdf,
    'RA5 the manufacturer\'s data sent as a Stock Diagnostic ("products only" unticked): no materials, MRP, production or reconciliation and none of its material codes in its results, Excel or PDF report, which says the materials were set aside; the same data as a Manufacturing Diagnostic keeps its materials and production section', { got: got(rMS), leaked: leaked.slice(0, 5), inPdf: inPdf.slice(0, 5), note, mfgPdf }); }
// 5. locked areas: nothing of them is stored or sent
{ const h = rH.main.data;
  ok(got(rH).length === 0 && AREAS.every(x => rH[x].status === 403) && h.locked.join() === 'stock,money,forecast,buy,suppliers,data' && h.areas.length === 0 && !keysDeep(h).has('detail') && !('stock' in h) && !('forecast' in h) && !('buy' in h)
    && h.counts && h.counts.products === 25 && Number.isFinite(h.counts.suppliers) && h.overview.findings.length <= 5,
    'RA6 Free Health Check: every paid area is refused and none of its data is sent; locked areas show counts from the customer\'s data only (25 products, suppliers scored)', { got: got(rH), locked: h.locked, counts: h.counts }); }
// 6. isolation: another business, and nobody signed in, get nothing
{ const tries = [base(aS), `${base(aS)}/stock`, `${base(aS)}/excel`, `${base(aM)}/make`, `${base(aMS)}/data`]; const o = await Promise.all(tries.map(p => O.get(p))), a = await Promise.all(tries.map(p => anon.get(p)));
  ok(o.every(r => r.status === 404) && a.every(r => r.status === 401 || r.status === 403), 'RA7 another business cannot open any results area or the Excel results of another; signed out, nothing opens', [o.map(r => r.status), a.map(r => r.status)]); }
// 7. owner-only information never reaches a customer
{ const owner = /^(qc|qc_json|qcLevel|reportQuality|commentary|built_commentary|supplierBehaviour|supplierTrends|summary_json|alternatives|probe|shadowInsights|settings)$/;
  const bad = [rS, rM, rMS, rH].flatMap(r => AREAS.concat(['main']).filter(x => r[x].status === 200).flatMap(x => [...keysDeep(r[x].data)].filter(k => owner.test(k))));
  const txt = [rS, rM, rMS].map(r => AREAS.concat(['main']).filter(x => r[x].status === 200).map(x => r[x].text).join('')).join('');
  // the same rule for every other way a customer receives results: both PDFs and the report history
  const pdfs = pdfText((await S.get(`/api/cases/${aS.cid}/files/${aS.fid}/download`)).data) + pdfText((await M.get(`/api/cases/${aM.cid}/files/${aM.fid}/download`)).data), hist = JSON.stringify((await S.get('/api/history')).data);
  ok(bad.length === 0 && !/SCIE-calculated|ROP \((?:recommended|calculated)\)|SafetyRecalc|ROPRecalc|[Cc]alculated ROP is|"Difference"|"(?:ssR|ropR|ropGap)"/.test(txt + hist) && !/SCIE-calculated|ROP \((?:recommended|calculated)\)|calculated ROP is/i.test(pdfs) && !/SCIE-calculated \(none recorded\)/.test(txt) && !/Risk if SCIE-calculated safety stock were used/.test(txt),
    'RA8 nothing owner-only is sent: no quality checks, consultant commentary, supplier trends, shadow analyses, unapproved calculated safety stock or policy comparison', [...new Set(bad)]); }
// 8. a large business: 1,500 products, complete and served in parts
{ const aB = await assess(BIG, 'diagnostic-stock', scaled(shop, 60)), rB = await all(BIG, aB), st = rB.stock.data || {}, xp = ((rB.excel.data || {}).sheets || []).find(s => s.name === 'Products');
  const fr = (rB.forecast.data || {}).rows;
  ok(aB.fid && st.products && st.products.total === 1500 && st.products.rows.length === 1500 && xp && xp.rows.length === 1500 && fr && fr.total === 1500 && rB.main.text.length < 250000,
    'RA9 a large fictional business (1,500 products): every product in the results, the forecasts and the Excel workbook; the page summary stays small and each area is fetched on its own',
    { aB, statuses: AREAS.map(x => rB[x].status), forecasts: fr && fr.total, forecastErr: rB.forecast.text && rB.forecast.text.slice(0, 120), products: st.products && st.products.total, excel: xp && xp.rows.length, mainKB: Math.round((rB.main.text || '').length / 1024), stockKB: Math.round((rB.stock.text || '').length / 1024) }); }
// 9. retention: shown on the report, one reminder 30 days before
{ const kept = rS.main.data.keptUntil, ls = new Date(Date.parse(kept) - 365 * 864e5);
  const early = (await admin.post(`/api/test/retention-remind?at=${new Date(ls.getTime() + 300 * 864e5).toISOString()}`)).data.sent, due = (await admin.post(`/api/test/retention-remind?at=${new Date(ls.getTime() + 340 * 864e5).toISOString()}`)).data.sent;
  const again = (await admin.post(`/api/test/retention-remind?at=${new Date(ls.getTime() + 345 * 864e5).toISOString()}`)).data.sent, mail = (await admin.get('/api/admin/outbox')).data.outbox.filter(m => m.to_email === S.email && /kept until/i.test(m.subject));
  ok(kept && Math.abs(Date.parse(kept) - Date.now() - 365 * 864e5) < 864e5 && !early.includes(S.org) && due.includes(S.org) && !again.includes(S.org) && mail.length === 1 && /download/i.test(mail[0].body),
    'RA10 each report shows it is kept 12 months after the last service; one reminder is emailed 30 days before deletion (not earlier, never twice), saying how to download everything', { kept, early: early.length, due: due.length, again: again.length, mails: mail.length }); }
console.log(`results-access: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
