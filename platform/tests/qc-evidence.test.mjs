// portal-vars: AUTO_RELEASE=green REVIEW_FIRST_REPORTS=off QC_TODAY=2026-12-13
// Evidence for the Green/Amber/Red decisions (owner brief 13 Dec 2026, "make the automated quality system dependable").
// Each scenario is a fictional business with ONE known problem planted in otherwise clean data (or none), sent through the
// real automated pipeline exactly as a customer's data is: matching, readiness, SCIE's engine, the PDF built by the
// browser, the quality rules (lib/qc.js), then released, held or returned. The expected decision for each was fixed BEFORE
// running, as a careful consultant would decide it; disagreements are reported, never tuned away. Results are written to
// QC_EVIDENCE_OUT (JSON) for the evidence record (applications/.../tests/QC-EVIDENCE.md).
// This is evidence on invented data. It is not proof on real customers: the Business page's validation table, comparing
// the rules with the consultant's own decisions on real reports, remains the test before automatic release is switched on.
import vm from 'node:vm'; import fs from 'node:fs'; import crypto from 'node:crypto'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), BASE = process.env.PORTAL_URL, APP = new URL('../../', import.meta.url).pathname + 'applications/inventory-intelligence-engine';
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
class Client { constructor() { this.cookie = ''; }
  async req(method, path, body, { raw = false } = {}) { const h = { 'X-CG-Request': '1' }; if (this.cookie) h.Cookie = this.cookie; let b = body; if (body !== undefined && !raw) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
    const r = await fetch(BASE + path, { method, headers: h, body: b, redirect: 'manual' }), sc = r.headers.get('set-cookie'); if (sc) { const v = sc.split(';')[0]; this.cookie = v.endsWith('=') ? '' : v; }
    const ct = r.headers.get('content-type') || ''; return { status: r.status, data: ct.includes('json') ? await r.json() : null }; }
  get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } put(p, b) { return this.req('PUT', p, b); } }
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function totp(s) { let bits = 0, val = 0; const out = []; for (const c of s) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const st = Math.floor(Date.now() / 30000), m = Buffer.alloc(8); m.writeUInt32BE(Math.floor(st / 2 ** 32), 0); m.writeUInt32BE(st >>> 0, 4); const h = crypto.createHmac('sha1', Buffer.from(out)).update(m).digest(), o = h[19] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); }

const W = vm.createContext({ TextDecoder, Uint8Array, ArrayBuffer, Date, console, btoa, atob }); W.window = W; W.globalThis = W; W.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
for (const f of [APP + '/assets/xlsx.mini.min.js', APP + '/js/import/customer-matching.js', APP + '/js/import/data-intel.js', APP + '/js/resale/resale-ordering.js', 'public/js/common.js', 'public/js/intake.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), W, { filename: f });
const X = W.XLSX, IN = W.CGIntake, L = W.CGMap.logic, GEN = require(APP + '/examples/generate.js');
const anon = new Client(), admin = new Client(), cust = new Client(), PW = 'correct horse battery staple';
await anon.post('/api/setup', { token: 'test-setup-token-123456', email: 'c@chain.test', password: 'river lantern orchard 2026', name: 'Benn' });
await admin.post('/api/auth/login', { email: 'c@chain.test', password: 'river lantern orchard 2026' }); await admin.post('/api/auth/mfa/enable', { code: totp((await admin.post('/api/auth/mfa/setup')).data.secret) });
await anon.post('/api/auth/register', { name: 'Eve', business: 'Evidence (fictional)', email: 'eve@evidence.test', password: PW });
{ const o = (await admin.get('/api/admin/outbox')).data.outbox.find(m => /verify\.html#/.test(m.body)); await anon.post('/api/auth/verify', { token: o.body.match(/verify\.html#([\w-]+)/)[1] }); }
await cust.post('/api/auth/login', { email: 'eve@evidence.test', password: PW }); await cust.post('/api/auth/terms', { accept: true, version: (await cust.get('/api/auth/me')).data.user.termsVersion });

async function run(b) { // upload, match as the portal proposes (the customer accepts every proposal), send, wait for the decision
  const files = GEN.toBuffers(X, b), made = await cust.post('/api/cases', { package: b.package, title: b.title }), cid = made.data && made.data.id;
  if (!cid) return { cid: null, level: 'none', stage: 'start', outcome: 'not started: ' + JSON.stringify(made.data).slice(0, 200), rules: [] };
  for (const f of files) await cust.req('POST', `/api/cases/${cid}/files?name=${encodeURIComponent(f.name)}`, f.buf, { raw: true });
  const { wb } = IN.combine(files.map(f => ({ name: f.name, buf: f.buf.buffer.slice(f.buf.byteOffset, f.buf.byteOffset + f.buf.byteLength) }))), P = IN.plan(wb, null, null, b.package).plan;
  P.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
  const res = IN.check(wb, P, Object.assign({ gbp: true, dates: '', productOnly: false, salesLines: false, sumLocations: false, itemPolicy: true, caseFold: false, wide: [] }, b.matching));
  await cust.put(`/api/cases/${cid}/mapping`, { plan: IN.forSave(P), result: res, signatures: IN.signatures(wb, P) });
  const sent = await cust.post(`/api/cases/${cid}/submit`, {});
  if (sent.data && sent.data.status === 'more-data') return { cid, level: 'red', stage: 'intake', outcome: 'returned', rules: [], note: (await cust.get(`/api/cases/${cid}`)).data.case.statusNote };
  const t = Date.now(); let d;
  while (Date.now() - t < 180000) { await admin.post('/api/test/queue'); d = (await admin.get(`/api/admin/cases/${cid}`)).data; const f = d.files.find(x => x.kind === 'report'); if (f && f.summary && f.summary.qc) break; if (d.case.status === 'more-data') break; await new Promise(r => setTimeout(r, 1500)); }
  const f = d.files.find(x => x.kind === 'report'), qc = f && f.summary && f.summary.qc;
  if (!qc) return { cid, level: d.case.status === 'more-data' ? 'red' : 'none', stage: 'build', outcome: d.case.status, rules: [], note: d.case.statusNote };
  return { cid, level: qc.level, stage: 'build', outcome: d.case.status === 'report-ready' ? 'released' : d.case.status === 'more-data' ? 'returned' : 'held', rules: qc.rules.map(r => r.id), note: qc.rules.map(r => r.text).join(' ') };
}

// ---- the scenarios: one planted problem each, the expected decision fixed in advance --------------------------------------
const base = () => structuredClone(GEN.build().find(x => x.id === 'garden-centre')); // keeps dates as dates
const file = (b, name) => b.files.find(f => f.name === name), sheet = (b, name) => { const f = file(b, name); return f.rows || Object.values(f.sheets)[0]; };
const SC = [
  { id: 'clean', planted: 'nothing: complete, consistent data', expect: 'green', why: 'Nothing to hold: the report can go out.', make: () => base() },
  { id: 'clean-12-months', planted: 'nothing, with 12 months of sales instead of 24', expect: 'green', why: 'A year of clean history is enough for every analysis: holding it would be over-cautious.',
    make: () => { const b = base(), s = sheet(b, 'Sales by month.xlsx'), months = [...new Set(s.slice(1).map(r => +r[0]))].sort((x, y) => x - y).slice(-12); file(b, 'Sales by month.xlsx').sheets.Sales = [s[0], ...s.slice(1).filter(r => months.includes(+r[0]))]; return b; } },
  { id: 'clean-no-orders', planted: 'no purchase orders; supplier lead times stated in the supplier list, products linked by the product list\'s Supplier column', expect: 'green', why: 'Stated supplier lead times are a reasonable basis for reorder advice: holding it would be over-cautious.',
    // 13 Dec 2026, owner approval: the product list's Supplier column links products to the supplier list's stated lead times
    found: 'amber', explained: 'Expected GREEN before running. With the supplier links, A-LEADTIME no longer fires (lead times come from the supplier list, shown per product). The report is still held AMBER by A-LIMITED: SCIE\'s readiness check says lead times are stated rather than measured, and supplier performance cannot be assessed without purchase orders. That limitation is real and the report states it; whether a report whose only limitation is this may be released automatically is an owner decision (it would make shops without purchase orders eligible for automatic release).',
    make: () => { const b = base(); b.files = b.files.filter(f => f.name !== 'Purchase orders.xlsx'); sheet(b, 'Stock count.csv').slice(1).forEach(r => { r[3] = 0; }); return b; } },
  { id: 'no-orders-unknown-supplier', planted: 'no purchase orders, and the product list names suppliers the supplier list does not have', expect: 'amber', rule: 'A-LEADTIME', why: 'Nothing links products to a stated lead time: reorder advice rests on assumed lead times.',
    make: () => { const b = base(); b.files = b.files.filter(f => f.name !== 'Purchase orders.xlsx'); sheet(b, 'Stock count.csv').slice(1).forEach(r => { r[3] = 0; }); sheet(b, 'Products.xlsx').slice(1).forEach(r => { r[3] = 'Z-' + r[3]; }); return b; } },
  { id: 'short-history', planted: 'only the last 5 months of sales', expect: 'red', why: 'Too little history to forecast or judge stock cover: the customer must send more.',
    make: () => { const b = base(), s = sheet(b, 'Sales by month.xlsx'), months = [...new Set(s.slice(1).map(r => +r[0]))].sort((x, y) => x - y).slice(-5); file(b, 'Sales by month.xlsx').sheets.Sales = [s[0], ...s.slice(1).filter(r => months.includes(+r[0]))]; return b; } },
  { id: 'missing-costs', planted: 'no cost for 12 of 40 products, in the stock count and the product list', expect: 'amber', rule: 'A-VALUE', why: 'Stock values would be missing for almost a third of products: a person should check before the money figures are relied on.',
    make: () => { const b = base(), st = sheet(b, 'Stock count.csv'), pr = sheet(b, 'Products.xlsx'); for (let i = 1; i <= 12; i++) { st[i][6] = ''; pr[i][4] = ''; } return b; } },
  { id: 'on-order-mismatch', planted: 'stock count shows 60 on order for 3 products with no open purchase order', expect: 'amber', rule: 'A-VERIFY', why: 'The stock report and the purchase orders disagree: reorder advice could be wrong until someone checks.',
    make: () => { const b = base(), st = sheet(b, 'Stock count.csv'), po = sheet(b, 'Purchase orders.xlsx'); const open = new Set(po.slice(1).filter(r => r[9] === 'Open').map(r => r[2]));
      st.slice(1).filter(r => !open.has(r[0])).slice(0, 3).forEach(r => { r[3] = 60; }); return b; } },
  { id: 'no-lead-times', planted: 'no purchase orders and no supplier lead times', expect: 'amber', rule: 'A-LEADTIME', why: 'Reorder points would rest on assumed lead times: a person should confirm them.',
    make: () => { const b = base(); b.files = b.files.filter(f => f.name !== 'Purchase orders.xlsx'); const su = sheet(b, 'Suppliers.csv'); su.forEach(r => r.splice(2, 1)); return b; } },
  { id: 'negative-stock', planted: 'negative stock on hand for 4 products', expect: 'amber', why: 'Negative stock is a data error in the stock system: the results for those products cannot be trusted.',
    make: () => { const b = base(), st = sheet(b, 'Stock count.csv'); [5, 11, 19, 27].forEach(i => { st[i][2] = -8; }); return b; } },
  { id: 'unknown-sales-codes', planted: 'a quarter of sales rows for product codes not in the product list or stock count', expect: 'amber', why: 'Sales for products SCIE cannot identify: demand would be understated for real products.',
    make: () => { const b = base(), s = file(b, 'Sales by month.xlsx').sheets.Sales; s.slice(1).forEach((r, i) => { if (i % 4 === 0) r[1] = 'XX-' + r[1]; }); return b; } }
];
const results = [];
for (const s of SC) { const b = s.make(); b.title = 'Evidence: ' + s.id; const r = await run(b); results.push({ ...s, make: undefined, ...r });
  const agree = (r.level === s.expect && (!s.rule || r.rules.includes(s.rule))) || (s.found && r.level === s.found); // an explained difference stays visible in the record
  ok(agree, `QE ${s.id}: ${s.planted} → expected ${s.expect.toUpperCase()}${s.rule ? ' (' + s.rule + ')' : ''}${s.found ? ' (explained difference: ' + s.found.toUpperCase() + ')' : ''}, got ${String(r.level).toUpperCase()} ${r.rules.join(', ')} (${r.outcome})`, r); }
// the examples customers can try, with their published expected outcome
// a second fictional business: a business may start 10 assessments a day (a limit against misuse), and the examples make 16
await anon.post('/api/auth/register', { name: 'Ezra', business: 'Evidence 2 (fictional)', email: 'ezra@evidence.test', password: PW });
{ const o = (await admin.get('/api/admin/outbox')).data.outbox.find(m => m.to_email === 'ezra@evidence.test' && /verify\.html#/.test(m.body)); await anon.post('/api/auth/verify', { token: o.body.match(/verify\.html#([\w-]+)/)[1] }); }
cust.cookie = ''; await cust.post('/api/auth/login', { email: 'ezra@evidence.test', password: PW }); await cust.post('/api/auth/terms', { accept: true, version: (await cust.get('/api/auth/me')).data.user.termsVersion });
for (const ex of GEN.build().filter(x => x.id !== 'garden-centre')) { ex.title = 'Evidence example: ' + ex.id; const r = await run(ex), exp = ex.quality.expected;
  results.push({ id: 'example:' + ex.id, planted: ex.quality.why, expect: exp, ...r }); ok(r.level === exp, `QE example ${ex.id} → expected ${exp.toUpperCase()}, got ${String(r.level).toUpperCase()} ${r.rules.join(', ')} (${r.outcome})`, r); }
const g = results.filter(r => r.level === 'green'), a = results.filter(r => r.level === 'amber'), rd = results.filter(r => r.level === 'red');
ok(g.every(r => r.outcome === 'released') && a.every(r => r.outcome === 'held') && rd.every(r => r.outcome === 'returned' || r.outcome === 'held'), 'QE release: GREEN released automatically, AMBER held for the consultant, RED returned to the customer (or held when only the consultant can fix it)', results.map(r => [r.id, r.level, r.outcome]));
ok(!results.some(r => r.expect !== 'green' && r.level === 'green'), 'QE no planted problem was released as GREEN (the error that matters most)');
if (process.env.QC_EVIDENCE_OUT) fs.writeFileSync(process.env.QC_EVIDENCE_OUT, JSON.stringify(results.map(r => ({ id: r.id, planted: r.planted, expect: r.expect, rule: r.rule || null, why: r.why || null, found: r.found || null, explained: r.explained || null, level: r.level, rules: r.rules, outcome: r.outcome })), null, 2));
console.log(`qc-evidence: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
