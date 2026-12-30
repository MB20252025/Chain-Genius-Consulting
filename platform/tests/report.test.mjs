// portal-vars: QC_TODAY=2026-12-13
// Automatic PDF reports and the consultant's work queue (owner brief 13 Dec 2026, sections 1, 2 and 4), end to end on the real
// Workers runtime with Browser Rendering in local mode (a local Chrome; see tests/local-chrome.mjs). A customer sends the pet
// shop example's files with a complete matching; the platform analyses them in SCIE and builds the draft PDF on its own; the
// consultant reviews, adds commentary, rebuilds, approves and releases; the customer downloads the finished PDF. The PDF text
// is read back with pdftotext. Demonstration data only.
import crypto from 'node:crypto'; import vm from 'node:vm'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
import { compareFindings, withHistory, sinceLastHtml, stockPosition, attentionNext } from '../src/lib/monitor-compare.js'; import { deadStockHtml, releasable } from '../src/lib/dead-stock-section.js'; import { supplierTrends } from '../src/lib/supplier-history.js'; import { reportQuality } from '../src/lib/report-quality.js'; import { fitSummary } from '../src/lib/summary-fit.js'; import { createRequire } from 'node:module'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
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

// --- the customer: a Stock Diagnostic with the pet shop's five files
let r = await cust.post('/api/cases', { package: 'diagnostic-stock', title: 'Stock Diagnostic' }); const cid = r.data.id;
for (const f of files) { r = await cust.req('POST', `/api/cases/${cid}/files?name=${encodeURIComponent(f.name)}`, f.buf, { raw: true }); if (r.status !== 201) ok(false, 'upload ' + f.name, r.data); }
// the matching, as the portal's matching screen prepares it: the customer accepts SCIE's proposals and answers the open questions
const { wb } = IN.combine(files.map(f => ({ name: f.name, buf: f.buf.buffer.slice(f.buf.byteOffset, f.buf.byteOffset + f.buf.byteLength) })));
const P = IN.plan(wb, null, null, 'diagnostic-stock').plan, o = Object.assign({}, { gbp: true, dates: 'dmy', productOnly: true, salesLines: false, sumLocations: false, itemPolicy: true, caseFold: false, wide: [] });
P.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
const res = IN.check(wb, P, o);
ok(res.ok && res.toConfirm === 0 && P.find(p => p.sheet === 'Purchase Orders').src && P.find(p => p.sheet === 'Purchase Orders').src !== L.SKIP, 'P1 the pet shop matching is complete, with its purchase orders kept for the reseller analysis', res.errors);
ok(res.readiness.items.find(i => i.id === 'supplier').status === 'ready', 'P2 readiness: supplier delivery is measured from the purchase orders of products bought in');
r = await cust.put(`/api/cases/${cid}/mapping`, { plan: IN.forSave ? IN.forSave(P) : P, result: res, signatures: IN.signatures(wb, P) }); ok(r.status === 200 && r.data.status === 'complete', 'P3 matching saved: complete', r.data);
{ const oc = (await cust.get(`/api/cases/${cid}`)).data.case.orgId; await admin.post(`/api/admin/orgs/${oc}/entitlements`, { product: 'diagnostic-stock', uses: 2 }); await admin.post(`/api/admin/orgs/${oc}/entitlements`, { product: 'diagnostic-manufacturing', uses: 1 }); } // Stripe only (22 Dec 2026): purchases in place, granted by the owner here (online purchase: automation.test.mjs)
r = await cust.post(`/api/cases/${cid}/submit`, { message: 'Here is our data.' });
ok(r.status === 200 && r.data.status === 'analysing', 'P4 sent with a complete matching: the assessment goes straight to analysis (no manual step)', r.data);
let ov = (await admin.get('/api/admin/overview')).data;
ok(ov.reports === 'automatic' && ov.queue.some(q => ['building', 'review'].includes(q.kind) && q.caseId === cid), 'P5 the consultant\'s queue shows the build (started at once on sending); reports are automatic in this set-up', ov.queue);
ok((await admin.get('/api/admin/outbox')).data.outbox.some(m => /Data received/.test(m.subject) && /SCIE is preparing the report now/.test(m.body)), 'P6 the consultant is told the report is being prepared automatically');

// --- the hourly step builds the draft
const t0 = Date.now(); await admin.post('/api/test/queue'); const ms = Date.now() - t0; const built = await waitReport(cid);
ok(built, `P7 the build runs (started when the customer sent the data; the scheduled run is the fallback): SCIE analyses the files and prints its Diagnostic report (${ms} ms)`);
let d = (await admin.get(`/api/admin/cases/${cid}`)).data, rep = d.files.find(f => f.kind === 'report');
ok(rep && rep.reportStatus === 'draft' && rep.source === 'scie' && rep.version === 1 && rep.summary && rep.summary.findings.length > 0 && rep.summary.qc && ['green', 'amber', 'red'].includes(rep.summary.qc.level), 'P8 a draft report (version 1) with a findings summary and the automatic quality decision for review', rep && { st: rep.reportStatus, src: rep.source, n: rep.summary && rep.summary.findings.length });
ok(rep.summary.findings.some(f => /Act now/.test(f.tier) && /dog food|PS-1003|reorder|running out|critical/i.test(f.title + f.impact)) && rep.summary.resale && rep.summary.resale.findings.some(f => f.id === 'RS-OVERDUE'), 'P9 the summary lists the urgent findings, including the reseller ones (overdue order)', rep.summary.resale);
ok(rep.summary.cover === 'Prepared for Paws & Claws Pet Supplies (fictional)' && !rep.summary.pageErrors.length, 'P10 the cover names the customer; SCIE ran without page errors', [rep.summary.cover, rep.summary.pageErrors]);
ok((await admin.get('/api/admin/outbox')).data.outbox.some(m => /Report held for review/.test(m.subject) && /Nothing has been sent to the customer/.test(m.body)), 'P11 automatic release is off here, so the consultant is told the report is held, with the quality rules; the customer is told nothing yet');
let pdf1 = (await admin.get(`/api/cases/${cid}/files/${rep.id}/download`)).data, txt = pdfText(pdf1); if (process.env.SAVE_PDF_FIRST) fs.writeFileSync(process.env.SAVE_PDF_FIRST, pdf1);
ok(pdf1.slice(0, 4).toString() === '%PDF' && /Supply Chain Diagnostic/.test(txt) && /Reordering products you buy in/.test(txt) && /Brightpaw/.test(txt) && /Page 1 of \d+/.test(txt), 'P12 the PDF is SCIE\'s Diagnostic report with the reseller section, supplier names and page numbers', txt.slice(0, 300));
ok(/uploaded to the Chain Genius customer portal/.test(txt) && !/did not leave the device/.test(txt), 'P13 the scope line is true for the hosted service');
ok(/analysed separately in section \d/.test(txt) && (txt.match(/Page 1 of/g) || []).length === 1, 'P13b where SCIE says purchase orders were not supplied, the report points to the reseller section; one footer per page (SCIE\'s own)');
ok(/SCIE suggests; the business decides|SCIE suggests; you decide/.test(txt) && !/NaN|undefined/.test(txt), 'P14 the report keeps SCIE\'s safeguard wording; no "NaN" or "undefined"');
r = await cust.get(`/api/cases/${cid}`); ok(!r.data.files.some(f => f.kind === 'report'), 'P15 the customer cannot see the draft');
r = await other.get(`/api/cases/${cid}`); ok(r.status === 404, 'P16 another customer cannot see the assessment');

// --- the render token: only for the job, only while it runs
r = await fetch(BASE + '/api/render/job', { headers: { 'X-CG-Render': 'x'.repeat(43) } }); ok(r.status === 401, 'P17 the renderer\'s API refuses an unknown token');
r = await fetch(BASE + '/scie/', { headers: { 'X-CG-Render': 'x'.repeat(43) }, redirect: 'manual' }); ok(r.status === 302, 'P18 SCIE is not opened by an unknown render token');

// --- the consultant: commentary, rebuild, approve, release
r = await admin.post(`/api/admin/cases/${cid}/reports/${rep.id}/commentary`, { commentary: 'Order the grain-free dog food today and chase Brightpaw for the training treats.\n\nThe raincoat order should be cancelled.' });
r = await admin.post(`/api/admin/cases/${cid}/reports/${rep.id}/approve`, { confirm: true });
ok(r.status === 400 && /Rebuild the PDF/.test(r.data.error), 'P19 approval is refused until the PDF includes the latest commentary', r.data);
ov = (await admin.get('/api/admin/overview')).data; ok(ov.queue.some(q => q.kind === 'review' && /rebuild the PDF/i.test(q.text)), 'P20 the queue says the PDF needs rebuilding');
{ const fs0 = ((await admin.get(`/api/admin/cases/${cid}`)).data.files || []).find(f => f.kind === 'report'), fnd = fs0 && fs0.summary && fs0.summary.findingsDetail;
  const si = fs0 && fs0.summary && fs0.summary.shadowInsights; if (process.env.SHADOW_REPORT) console.log('SHADOW pet shop: ' + JSON.stringify(si));
  { const cv = (await admin.get(`/api/admin/cases/${cid}`)).data, cu = (await cust.get(`/api/cases/${cid}`)).data; ok(cv.alternatives && cv.alternatives.shadow && cv.alternatives.shadow.dead.some(x => x.id === 'PS-1023') && !JSON.stringify(cu).includes('shadowInsights') && !JSON.stringify(cu).includes('PS-1023","name":"Hamster wheel deluxe","onHand'), 'P20d the owner\'s case view shows the shadow checks (PS-1023 still being bought); the customer\'s view of the case never includes them', cv.alternatives && cv.alternatives.shadow); }
  { const al = (await admin.get(`/api/admin/cases/${cid}`)).data.alternatives, cu = JSON.stringify((await cust.get(`/api/cases/${cid}`)).data), V = ['already out', 'unlikely in time', 'nothing on order', 'overdue, check', 'uncertain', 'insufficient history', 'likely in time'];
    if (process.env.SHADOW_REPORT) console.log('SUPPLIER INTEL ' + JSON.stringify({ behaviour: al.behaviour, arrival: al.arrival }).slice(0, 4000));
    ok(al.arrival && Array.isArray(al.arrival.items) && al.arrival.items.every(x => V.includes(x.verdict) && (x.salesAtRiskGBP == null || x.verdict === 'unlikely in time')) && al.behaviour && Array.isArray(al.behaviour.behaviours) && Array.isArray(al.behaviour.insufficient)
      && !/arrivalRisk|supplierBehaviour|Investigate first|unlikely in time/.test(cu) && !/Investigate first|unlikely in time|arrival risk|Supplier intelligence/i.test(txt),
      'SI1 supplier behaviour and arrival risk run on the real pet-shop build and reach the owner case page only: not in the customer\'s case data or PDF', { arrival: (al.arrival || {}).items && al.arrival.items.slice(0, 3), behaviour: al.behaviour && al.behaviour.behaviours.slice(0, 2) }); }
  { const files = (await admin.get(`/api/admin/cases/${cid}`)).data.files, rf = files.find(f => f.kind === 'report'), cu = JSON.stringify((await cust.get(`/api/cases/${cid}`)).data);
    const rq = rf && rf.summary ? rf.summary.reportQuality : (rf && rf.summary_json ? JSON.parse(rf.summary_json).reportQuality : undefined);
    if (process.env.SHADOW_REPORT) console.log('REPORT QUALITY ' + JSON.stringify(rq));
    if (process.env.SHADOW_REPORT) console.log('SUMMARY SIZE pet-shop ' + JSON.stringify(rf && rf.summary || null).length + ' DEMAND ' + JSON.stringify((await admin.get(`/api/admin/cases/${cid}`)).data.alternatives.demand).slice(0, 1500));
    ok(rq && typeof rq.score === 'number' && rq.score >= 0 && rq.score <= 100 && ['strong', 'good', 'limited', 'weak'].includes(rq.band) && rq.parts.length >= 5 && /not the health of the business/.test(rq.note) && !/reportQuality/.test(cu),
      'RQ2 the real pet-shop build carries an internal report-quality score (owner only, not in the customer\'s case data)', rq); }
  { const sc = (await admin.get(`/api/admin/cases/${cid}`)).data.alternatives.scorecard; if (process.env.SHADOW_REPORT) console.log('SCORECARD ' + JSON.stringify(sc)); ok(Array.isArray(sc) && sc.length >= 2 && sc.some(x => /Brightpaw/.test(x.name || '') && typeof x.onTimePct === 'number' && x.orders >= 3) && !JSON.stringify((await cust.get(`/api/cases/${cid}`)).data).includes('supplierScorecard'), 'P20e the supplier scorecard prototype is kept for the owner from the real build (named suppliers, on-time share); never shown to the customer', sc); }
  { const t1 = txt.replace(/\s+/g, ' '), sec = t1.split('Products still being bought')[1] || '';
    const parts = { shown: !!(fs0.summary.deadBoughtShown && fs0.summary.deadBoughtShown.join() === 'PS-1023'), title: /Products still being bought without recent sales/.test(t1), product: /PS-1023/.test(sec), value: /£117/.test(sec),
      notRecoverable: /not money that can be\s?recovered/.test(sec), noSaving: !/saving/i.test(sec.slice(0, 1500)) }, bad = Object.keys(parts).filter(k => !parts[k]);
    ok(!bad.length, 'DS1 approved release: the Diagnostic shows PS-1023 still being bought (£117 of recent orders, High confidence), stated as money spent or committed, not recoverable', { failed: bad, section: sec.slice(0, 900) }); }
  ok(si && Array.isArray(si.dead) && Array.isArray(si.outrun) && Array.isArray(si.price) && Array.isArray(si.spike) && !si.notes.length, 'P20c the shadow indicators run on the real pet-shop build (with its purchase orders) and are kept for the owner only', si);
  ok(Array.isArray(fnd) && fnd.some(f => f.id === 'FG-CRITICAL' && f.tier === 'Act now' && (f.products || []).includes('PS-1003')) && fnd.some(f => f.id === 'EXCESS' && typeof f.stake === 'number'), 'P20b each built report keeps SCIE\'s findings (type, urgency, amount, products) for next month\'s comparison', fnd); }
r = await admin.post(`/api/admin/cases/${cid}/reports/build`); ok(r.status === 200 && r.data.file === rep.id, 'P21 rebuilt in place (the same draft version)', r.data);
d = (await admin.get(`/api/admin/cases/${cid}`)).data; rep = d.files.find(f => f.kind === 'report' && f.id === rep.id); txt = pdfText((await admin.get(`/api/cases/${cid}/files/${rep.id}/download`)).data);
ok(/Consultant's commentary/.test(txt) && /chase Brightpaw for the training treats/.test(txt) && d.files.filter(f => f.kind === 'report').length === 1, 'P22 the rebuilt PDF carries the commentary on its own page');
// the Northstar loop (16 Dec 2026): pressing Approve re-saves the commentary box; unchanged text must not make the PDF stale
{ const before = (await admin.get(`/api/admin/cases/${cid}`)).data.files.find(f => f.id === rep.id), same = before.commentary;
  r = await admin.post(`/api/admin/cases/${cid}/reports/${rep.id}/commentary`, { commentary: same + '\n' });
  const after = (await admin.get(`/api/admin/cases/${cid}`)).data.files.find(f => f.id === rep.id);
  ok(r.status === 200 && r.data.unchanged && !after.commentaryStale && after.commentaryAt === before.commentaryAt, 'P22b re-saving the same commentary (as the Approve button does) saves nothing and the PDF stays current', { r: r.data, stale: after.commentaryStale }); }
r = await admin.post(`/api/admin/cases/${cid}/reports/${rep.id}/approve`, { confirm: true }); ok(r.status === 200, 'P23 approved (frozen)');
r = await admin.post(`/api/admin/cases/${cid}/reports/build`); ok(r.status === 200 && r.data.file !== rep.id, 'P24 a later build makes a new draft version; the approved one is never overwritten', r.data);
d = (await admin.get(`/api/admin/cases/${cid}`)).data; ok(d.files.find(f => f.id === rep.id).sha256 === rep.sha256 && d.files.find(f => f.id === r.data.file).version === 2, 'P25 the approved version is unchanged; the new draft is version 2');
{ const v2 = r.data.file || d.files.find(f => f.version === 2).id;
  let x = await admin.post(`/api/admin/cases/${cid}/reports/${v2}/commentary`, { commentary: 'A genuinely new paragraph for version 2.' });
  const st = (await admin.get(`/api/admin/cases/${cid}`)).data.files.find(f => f.id === v2).commentaryStale;
  x = await admin.post(`/api/admin/cases/${cid}/reports/${v2}/approve`, { confirm: true });
  ok(st === true && x.status === 400 && /Rebuild the PDF/.test(x.data.error), 'P25b changed commentary still blocks approval until the PDF is rebuilt (the safeguard is kept)', { st, x: x.data }); }
await admin.post(`/api/admin/cases/${cid}/reports/${r.data.file}/withdraw`);
r = await cust.get(`/api/cases/${cid}/files/${rep.id}/results`); ok(r.status === 404, 'RS1 the customer\'s results pages are not available before the owner releases the report', r.status);
r = await admin.post(`/api/admin/cases/${cid}/reports/${rep.id}/release`); ok(r.status === 200, 'P26 released by the consultant (paid before sending: no payment step)', r.data);
r = await cust.get(`/api/cases/${cid}`); const shown = r.data.files.filter(f => f.kind === 'report');
ok(r.data.case.status === 'report-ready' && shown.length === 1 && shown[0].id === rep.id, 'P27 the customer sees only the released version');
// --- SCIE Monitor end to end (28 Dec 2026): the next refresh is built with "Since your last report" from the released report above.
// The refresh is issued by the owner's existing goodwill grant (the same entitlement a Monitor subscription issues); same files.
{ const oc = (await cust.get(`/api/cases/${cid}`)).data.case.orgId;
  let g = await admin.post(`/api/admin/orgs/${oc}/entitlements`, { product: 'monitor', uses: 1, until: new Date(Date.now() + 30 * 864e5).toISOString() });
  const mr = await cust.post('/api/cases', { package: 'monitor', title: 'Monitor refresh' }), mc = mr.data.id;
  for (const f of files) await cust.req('POST', `/api/cases/${mc}/files?name=${encodeURIComponent(f.name)}`, f.buf, { raw: true });
  await cust.put(`/api/cases/${mc}/mapping`, { plan: IN.forSave ? IN.forSave(P) : P, result: res, signatures: IN.signatures(wb, P) });
  const sm = await cust.post(`/api/cases/${mc}/submit`, { message: 'Monthly refresh.' }); await admin.post('/api/test/queue'); const mb = await waitReport(mc);
  const md = (await admin.get(`/api/admin/cases/${mc}`)).data, mrep = (md.files || []).find(f => f.kind === 'report'), msum = mrep && mrep.summary;
  const mpdf = mrep ? (await admin.get(`/api/cases/${mc}/files/${mrep.id}/download`)).data : null, mtxt = mpdf ? pdfText(mpdf).replace(/\s+/g, ' ') : '';
  if (process.env.SAVE_MONITOR_PDF && mpdf) fs.writeFileSync(process.env.SAVE_MONITOR_PDF, mpdf);
  ok(g.status === 201 && mr.status === 201 && sm.status === 200 && mb, 'M-E1 a Monitor refresh for the same business is sent and built (refresh issued by the owner grant)', { g: g.data, mr: mr.data, sm: sm.data });
  ok(msum && msum.sinceLast && msum.sinceLast.from === cid && msum.sinceLast.unchanged === true && msum.sinceLast.new === 0 && msum.sinceLast.gone === 0, 'M-E2 the build compared it with the released Diagnostic: same files, so the same findings, said as unchanged (nothing invented)', msum && msum.sinceLast);
  { const al = (await admin.get(`/api/admin/cases/${mc}`)).data.alternatives || {}, cuM = JSON.stringify((await cust.get(`/api/cases/${mc}`)).data);
    ok(al.demand && al.demand.counts && al.demandChanges && al.demandChanges.comparable === false && /same months/.test(al.demandChanges.reason) && !/demandTrend|Demand trends/.test(cuM) && !/Demand trends|no trend claimed/.test(mtxt),
      'M-E8 demand trends run on the real Monitor refresh and are compared with the Diagnostic: same months, so no trend changes are claimed; owner only, not in the customer\'s data or PDF', { demand: al.demand && al.demand.counts, changes: al.demandChanges }); }
  ok(/Products still being bought without recent sales/.test(mtxt.replace(/\s+/g, ' ')) && /not money that can be\s?recovered/.test(mtxt.replace(/\s+/g, ' ')) && (msum.deadBoughtShown || []).join() === 'PS-1023', 'M-E7 the Monitor refresh carries the approved dead-stock section too (PS-1023), with the same not-recoverable wording', msum && msum.deadBoughtShown);
  ok(/Your stock position/.test(mtxt) && /Excess stock value/.test(mtxt) && /Products at critical risk of running out/.test(mtxt) && /steady/.test(mtxt) && msum.metrics && typeof msum.metrics.stockValue === 'number',
    'M-E6 the Monitor PDF shows the stock position against the last report (same files: steady), from figures SCIE already calculates', msum && msum.metrics);
  ok(/Since your last report/.test(mtxt) && /The same \d+ findings? as in your report of/.test(mtxt) && /never savings/.test(mtxt), 'M-E3 the Monitor PDF carries the "Since your last report" section after the executive summary', mtxt.slice(0, 1200));
  await admin.post(`/api/admin/cases/${mc}/reports/${mrep.id}/approve`, { confirm: true }); const rel = await admin.post(`/api/admin/cases/${mc}/reports/${mrep.id}/release`); if (rel.status !== 200) console.log("release:", JSON.stringify(rel.data));
  { const h = (await cust.get('/api/history')).data, oh = (await other.get('/api/history')).data, top = h.reports[0];
    ok(h.reports.length === 2 && top.caseId === mc && top.change && top.change.unchanged === true && top.actNow === 1 && h.reports[1].caseId === cid && h.reports[1].change === null && oh.reports.length === 0,
      'M-E5 the customer\'s history lists both released reports with counts and the Monitor change; another business sees none of it', [h, oh]); }
  const dpdf = pdfText((await admin.get(`/api/cases/${cid}/files/${rep.id}/download`)).data); ok(!/Since your last report/.test(dpdf), 'M-E4 the Diagnostic itself has no comparison section (Monitor only)'); }
const got = (await cust.get(`/api/cases/${cid}/files/${rep.id}/download`)).data; if (process.env.SAVE_PDF) fs.writeFileSync(process.env.SAVE_PDF, got); ok(crypto.createHash('sha256').update(got).digest('hex') === rep.sha256, 'P28 the customer downloads exactly the approved PDF');
// customer results pages (29 Dec 2026): saved from the same build as the PDF, released with it, the customer's own business only
{ const rs = await cust.get(`/api/cases/${cid}/files/${rep.id}/results`), R = rs.data || {}, fc = (R.forecast && R.forecast.products) || [], sm = rep.summary || {};
  ok(rs.status === 200 && R.kind === 'stock' && Array.isArray(R.locked) && R.locked.length === 0 && R.overview && Number.isFinite(R.overview.health) && R.overview.findings.length > 0
    && (!sm.findings || R.overview.findings[0].title === sm.findings[0].title) && fc.length > 0 && fc.every(p => p.hist.length >= 3 && p.f.length === p.hi.length && p.f.length === p.lo.length) && R.buy && Array.isArray(R.buy.reorder),
    'RS2 after release the customer opens the results pages: overview, findings in the report\'s order, a forecast with its range per product, and what to reorder', { status: rs.status, kind: R.kind, n: fc.length, f0: R.overview && R.overview.findings[0] });
  const { forCustomer } = await import('../src/lib/results.js'), hc = forCustomer(R, 'health-check'), up = forCustomer({ ...R, health: true }, 'diagnostic-stock'), x = await other.get(`/api/cases/${cid}/files/${rep.id}/results`);
  ok(x.status === 404 && hc.locked.join() === 'stock,money,forecast,buy,suppliers,data' && !('forecast' in hc) && !('money' in hc) && !('production' in hc) && !('stock' in hc) && !('buy' in hc) && !('suppliers' in hc) && hc.overview.findings.length <= 5 && up.locked.length === 6 && !('forecast' in up) && !hc.overview.findings.some(f => f.diagnostic) && !hc.overview.family && (hc.overview.exposure || []).every(e => !('value' in e)),
    'RS3 another business cannot open them; a free Health Check is sent what its own report shows (SCIE\'s findings, exposure areas without amounts), with every other area locked, Your data included (30 Dec 2026; none of their data), and it stays so after an upgrade', { other: x.status, hc: Object.keys(hc) }); }
ok((await admin.get('/api/admin/outbox')).data.outbox.some(m => m.to_email === 'pat@paws.test' && /Your report is ready/.test(m.subject)), 'P29 the customer is emailed when the report is released');
ov = (await admin.get('/api/admin/overview')).data; ok(!ov.queue.some(q => q.caseId === cid), 'P30 nothing left in the consultant\'s queue for this assessment', ov.queue.filter(q => q.caseId === cid));

// --- exceptions go to the consultant, not to automation
r = await cust.post('/api/cases', { package: 'diagnostic-stock', title: 'Second' }); const c2 = r.data.id;
await cust.req('POST', `/api/cases/${c2}/files?name=stock.csv`, Buffer.from('Code,Qty\nA,1\n'), { raw: true });
r = await cust.put(`/api/cases/${c2}/mapping`, { plan: [], result: { ok: true, toConfirm: 3 } }); r = await cust.post(`/api/cases/${c2}/submit`, {});
ok(r.data.status === 'checking', 'P31 matches waiting for confirmation: the assessment waits for the consultant (no automatic analysis)', r.data);
ov = (await admin.get('/api/admin/overview')).data; ok(ov.queue.some(q => q.caseId === c2 && q.kind === 'matching'), 'P32 the queue asks the consultant to review the matching');
r = await admin.post(`/api/admin/cases/${c2}/reports/build`); ok(r.status === 422 && /confirmation/.test(r.data.error), 'P33 a build is refused while matches wait for confirmation (unconfirmed matches are never analysed)', r.data);
ov = (await admin.get('/api/admin/overview')).data; ok(ov.queue.some(q => q.caseId === c2 && q.kind === 'build-failed'), 'P34 the failed build is listed with its reason');

// --- an assessment sent unpaid under the earlier invoice terms (before Stripe only, 22 Dec 2026): still held until paid
await admin.post(`/api/test/legacy-unpaid?case=${encodeURIComponent(c2)}`);
r = await cust.get(`/api/cases/${c2}`); ok(r.data.payment && r.data.payment.awaiting && !r.data.case.purchased, 'L1 the customer sees that payment is awaited for an assessment sent under the earlier terms', r.data.payment);
ov = (await admin.get('/api/admin/overview')).data; ok(ov.queue.some(q => q.caseId === c2 && q.kind === 'payment' && /earlier invoice terms/.test(q.text)), 'L2 the owner\'s queue lists the payment to record, naming the earlier terms', ov.queue.filter(q => q.caseId === c2));
r = await admin.post(`/api/admin/cases/${c2}/payment-received`, {}); ov = (await admin.get('/api/admin/overview')).data;
ok(r.status === 200 && r.data.order && !ov.queue.some(q => q.caseId === c2 && q.kind === 'payment') && (await admin.post(`/api/admin/cases/${c2}/payment-received`, {})).status === 400, 'L3 recording the payment clears the hold once (a second record is refused)', r.data);

// --- reminders
r = await admin.post(`/api/test/remind?at=${encodeURIComponent(new Date(Date.now() + 6 * 864e5).toISOString())}`); const rem = r.data;
await cust.post('/api/cases', { package: 'health-check', title: 'Later' });
r = await admin.post(`/api/test/remind?at=${encodeURIComponent(new Date(Date.now() + 7 * 864e5).toISOString())}`);
ok(Array.isArray(rem) && r.data.some(x => x.step === 'upload') && !r.data.some(x => x.case === cid || x.case === c2), 'P35 reminders: a customer who started but uploaded nothing is reminded once; sent assessments are not', [rem, r.data]);
r = await admin.post(`/api/test/remind?at=${encodeURIComponent(new Date(Date.now() + 8 * 864e5).toISOString())}`); ok(r.data.length === 0, 'P36 no second reminder for the same step');

// --- the largest example: the 2,500-item manufacturer, through the same automatic build
{ const mf = GEN.build().find(b => b.id === 'manufacturer'), mfiles = GEN.toBuffers(X, mf);
  const c3 = (await cust.post('/api/cases', { package: 'diagnostic-manufacturing', title: 'Manufacturing Diagnostic' })).data.id;
  for (const f of mfiles) await cust.req('POST', `/api/cases/${c3}/files?name=${encodeURIComponent(f.name)}`, f.buf, { raw: true });
  const w3 = IN.combine(mfiles.map(f => ({ name: f.name, buf: f.buf.buffer.slice(f.buf.byteOffset, f.buf.byteOffset + f.buf.byteLength) }))).wb, P3 = IN.plan(w3, null, null, 'diagnostic-manufacturing').plan;
  P3.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; }); });
  const o3 = Object.assign({ gbp: true, dates: '', productOnly: false, salesLines: false, sumLocations: false, itemPolicy: true, caseFold: false, wide: [] }, mf.matching), r3 = IN.check(w3, P3, o3);
  await cust.put(`/api/cases/${c3}/mapping`, { plan: IN.forSave(P3), result: r3, signatures: IN.signatures(w3, P3) });
  r = await cust.post(`/api/cases/${c3}/submit`, {}); const t1 = Date.now(); await admin.post('/api/test/queue'); const q = { data: [{ ok: await waitReport(c3) }] }; const ms3 = Date.now() - t1;
  const f3 = (await admin.get(`/api/admin/cases/${c3}`)).data.files.find(f => f.kind === 'report'), t3 = f3 ? pdfText((await admin.get(`/api/cases/${c3}/files/${f3.id}/download`)).data) : '';
  if (process.env.SHADOW_REPORT) { const sm = f3 && (await admin.get(`/api/admin/cases/${c3}`)).data.files.find(f => f.kind === 'report'); console.log('SUMMARY SIZE manufacturer ' + JSON.stringify(sm && sm.summary || null).length + ' parsed=' + !!(sm && sm.summary)); }
  { const al = (await admin.get(`/api/admin/cases/${c3}`)).data.alternatives || {}, M = al.material, V = ['already out', 'unlikely in time', 'nothing on order', 'overdue, check', 'uncertain', 'insufficient history', 'likely in time'];
    if (process.env.SHADOW_REPORT) console.log('MATERIALS ' + JSON.stringify(M && { n: M.items.length, verdicts: M.items.reduce((a, x) => (a[x.verdict] = (a[x.verdict] || 0) + 1, a), {}), sample: M.items.slice(0, 2) }).slice(0, 1500));
    ok(M && Array.isArray(M.items) && M.items.length > 0 && M.items.every(x => V.includes(x.verdict) && !('salesAtRiskGBP' in x) && Array.isArray(x.usedIn)) && !/production using it could stop|Materials: will deliveries/.test(t3),
      'P37b materials arrival risk runs on the real 2,500-item manufacturer build: verdicts per material with the products using it, no money figure, owner only (not in the PDF)', M && M.items.slice(0, 2)); }
  ok(r.data.status === 'analysing' && q.data[0] && q.data[0].ok && /Supply Chain Diagnostic/.test(t3) && /Kestrel Electronics/.test(t3) && !/Reordering products you buy in/.test(t3), `P37 the 2,500-item manufacturer builds automatically (${ms3} ms); material findings present; no reseller section for a manufacturer`, [r.data, q.data, t3.slice(0, 200)]); }

// SCIE Monitor "Since your last report" (28 Dec 2026): matched by finding type; nothing invented
{ const prev = [{ id: 'FG-CRITICAL', tier: 'Act now', title: '2 finished products at critical risk', stake: 1500, kind: 'sales', products: ['A', 'B'] }, { id: 'EXCESS', tier: 'Monitor', title: '£900 above 90 days', stake: 900, kind: 'excess', products: ['X'] }, { id: 'SUP-RELIABILITY', tier: 'Monitor', title: 'Late supplier', products: [] }, { id: 'DATA-NOTSUPPLIED', tier: 'Monitor', title: 'not supplied' }];
  const cur = [{ id: 'FG-CRITICAL', tier: 'Act now', title: '1 finished product at critical risk', stake: 800, kind: 'sales', products: ['B', 'C'] }, { id: 'EXCESS', tier: 'Act this week', title: '£1,200 above 90 days', stake: 1200, kind: 'excess', products: ['X'] }, { id: 'POLICY-ROP', tier: 'Monitor', title: 'Reorder points', products: [] }, { id: 'DATA-NOTSUPPLIED', tier: 'Monitor', title: 'not supplied' }];
  const d = compareFindings(prev, cur), R = id => d.rows.find(r => r.id === id), h = sinceLastHtml(d, '2026-11-28T10:00:00Z');
  ok(d.newCount === 1 && d.continuingCount === 2 && d.goneCount === 1 && R('POLICY-ROP').change === 'new' && R('SUP-RELIABILITY').change === 'gone' && !R('DATA-NOTSUPPLIED')
    && R('EXCESS').urgency === 'more urgent' && R('FG-CRITICAL').productsAdded.join() === 'C' && R('FG-CRITICAL').productsGone.join() === 'A' && R('FG-CRITICAL').wasStake === 1500 && !d.unchanged,
    'M-C1 Monitor comparison: new, still open and no longer found, matched by finding type; urgency, amount and product changes; data-scope note ignored', d.rows);
  { const P0 = { items: 10, valued: 10, stockValue: 10000, excessValue: 3000, criticalProducts: 2, demandLast3: 500 }, P1 = { items: 10, valued: 10, stockValue: 9000, excessValue: 2000, criticalProducts: 3, demandLast3: 505 };
    const P = stockPosition(P0, P1), by = l => P.find(r => r.label === l).direction, part = stockPosition(Object.assign({}, P0, { valued: 8 }), P1);
    ok(by('Stock value') === 'lower' && by('Excess stock value') === 'improving' && by('Products at critical risk of running out') === 'getting worse' && by('Units sold in the last 3 months') === 'steady'
      && part.find(r => r.label === 'Stock value').direction === 'not comparable' && part.find(r => r.label === 'Excess stock value').change === null && stockPosition(null, P1) === null && stockPosition(P0, Object.assign({}, P1, { excessValue: null })).find(r => r.label === 'Excess stock value').direction === 'not comparable',
      'M-P1 stock position: excess down is improving, more products at risk is getting worse, stock value only higher or lower, a 1% change steady; not comparable when items were valued differently or a figure is missing', P); }
  { const rep = (date, list) => ({ date, scorecard: list.map(([id, on, orders]) => ({ id, name: id + ' Ltd', onTimePct: on, orders })) });
    const T = supplierTrends([rep('2026-08', [['W', 90, 20], ['R', 50, 20], ['F', 60, 2], ['P', 65, 20], ['S', 80, 20]]), rep('2026-09', [['W', 82, 21], ['R', 62, 21], ['F', 50, 2], ['P', 60, 20], ['S', 76, 20]]), rep('2026-10', [['W', 71, 22], ['R', 75, 22], ['F', 40, 3], ['P', 68, 20], ['S', 84, 20]])]), t = id => T.find(x => x.id === id);
    ok(t('W').trend === 'getting worse' && t('R').trend === 'recovering' && t('S').trend === 'steady' && t('P').repeatedProblem && t('P').trend === 'steady' && t('F').trend === 'not enough reports' && t('F').series.length === 1 && supplierTrends([]).length === 0,
      'M-P3 supplier across reports (owner only): 90→82→71% getting worse, 50→62→75% recovering, ups and downs steady, below 70% in 3 reports a repeated problem, too few orders not judged', T.map(x => x.id + ':' + x.trend)); }
  { const good = reportQuality({ months: 30, snapshot: '2026-11-30', lastMonth: '2026-11-01', unknownCostShare: 0, ltAssumedShare: 0.1, findings: [{ confidence: 'High' }, { confidence: 'High' }, { confidence: 'Medium' }], dqHigh: [], readiness: { items: [{ status: 'ready' }, { status: 'ready' }, { status: 'not-supported' }] } });
    const weak = reportQuality({ months: 3, unknownCostShare: 0.6, findings: [{ confidence: 'Low', status: 'Verify first' }], dqHigh: [{ sheet: 'Inventory', msg: 'x' }, { sheet: 'Products', msg: 'y' }], readiness: { items: [{ status: 'more-info' }, { status: 'limited' }] }, notes: ['a build note'] });
    const sparse = reportQuality({ months: 12, findings: [] }), shop = reportQuality({ months: 24, productOnly: true, dqHigh: [{ sheet: 'BOM', msg: 'Sheet is empty' }, { sheet: 'Materials', msg: 'Sheet is empty' }] });
    ok(good.band === 'strong' && good.score >= 85 && weak.band === 'weak' && weak.score < 50 && weak.weakest && sparse.leftOut.includes('Confidence of findings') && sparse.leftOut.includes('Valuation') && sparse.parts.length === 2
      && shop.parts.find(p => p.id === 'dataProblems').score === 100 && reportQuality({}).parts.length === 1 && /not the health of the business/.test(good.note),
      'RQ1 report-quality score: strong evidence scores 85+, thin evidence under 50; parts without data are left out and named; empty material sheets of a shop are not data problems', { good: good.score, weak: weak.score, sparse: sparse.score }); }
  { const big = { reportKind: 'diagnostic', metrics: { stockValue: 1 }, findingsDetail: Array.from({ length: 60 }, (_, i) => ({ id: 'F' + i, tier: 'Act now', title: 'x'.repeat(150), products: Array.from({ length: 200 }, (_, k) => 'SKU-' + i + '-' + k) })),
      demandTrends: { items: Array.from({ length: 80 }, (_, i) => ({ id: 'P' + i, why: 'y'.repeat(200) })) }, arrivalRisk: { items: Array.from({ length: 80 }, (_, i) => ({ id: 'A' + i, why: 'z'.repeat(300) })) } };
    const out = fitSummary(big, 60000), o = JSON.parse(out), small = fitSummary({ a: 1 }, 60000);
    ok(out.length <= 60000 && Array.isArray(o.trimmed) && o.trimmed.length && o.metrics && o.findingsDetail.length > 0 && o.reportKind === 'diagnostic' && small === '{"a":1}' && JSON.parse(fitSummary({ s: 'q'.repeat(70000) }, 60000)).trimmed,
      'SF1 an oversized build summary is trimmed (owner-only lists first) and stays valid JSON with Monitor\'s fields; a normal one is unchanged', { len: out.length, trimmed: o.trimmed }); }
  { const m = { items: 5, valued: 5, stockValue: 1000, excessValue: 0, criticalProducts: 0, demandLast3: 90 }, h = sinceLastHtml(Object.assign({ rows: [], newCount: 0, backCount: 0, continuingCount: 0, goneCount: 0 }), '2026-11-28', m, Object.assign({}, m, { stockValue: 1200 }));
    ok(/Since your last report/.test(h) && /No findings in this report or in your report of 28 Nov 2026: nothing new needs your attention/.test(h) && /Your stock position/.test(h) && /higher/.test(h) && !/Needs attention next/.test(h),
      'M-P4 (found on staging) a healthy business with no findings in either report still gets "Since your last report" with its stock position, and no "Needs attention next"', h.slice(0, 300)); }
  { const rep = (date, snap, on) => ({ date, snap, scorecard: [{ id: 'H', name: 'Harlow', onTimePct: on, orders: 20 }] });
    const T = supplierTrends([rep('a', '2026-11-30', 66), rep('b', '2026-11-30', 66), rep('c', '2026-11-30', 66)]), U = supplierTrends([rep('a', '2026-09-30', 60), rep('b', '2026-10-31', 65), rep('c', '2026-11-30', 66)]);
    ok(T[0].series.length === 1 && !T[0].repeatedProblem && T[0].trend === 'not enough reports' && U[0].series.length === 3 && U[0].repeatedProblem,
      'M-P3b (found on staging) three reports built from the same stock date count once: no "repeated problem" from repeating one dataset; three different stock dates do count', { T: T[0], U: U[0] }); }
  { const D = { rows: [{ change: 'continuing', id: 'A', title: 'Old risk', tier: 'Act now', streak: 4, urgency: 'same', productsAdded: [], productsGone: [] }, { change: 'new', id: 'B', title: 'New risk', tier: 'Act now' }, { change: 'back', id: 'C', title: 'Returned risk', tier: 'Act now' }] };
    const a1 = attentionNext(D), a2 = attentionNext({ rows: [D.rows[0]] }), h1 = sinceLastHtml(Object.assign({ newCount: 1, backCount: 1, continuingCount: 1, goneCount: 0 }, D), '2026-11-28', { items: 1, valued: 1, stockValue: 1, excessValue: 1, criticalProducts: 1, demandLast3: 1 }, { items: 1, valued: 1, stockValue: 1, excessValue: 1, criticalProducts: 1, demandLast3: 1 });
    ok(a1.id === 'C' && /come back/.test(a1.why) && a2.id === 'A' && /after 4 reports in a row/.test(a2.why) && attentionNext({ rows: [{ change: 'gone', id: 'Z', title: 'x' }] }) === null && /Needs attention next:<\/strong> Returned risk/.test(h1) && /Your stock position/.test(h1)
      && !/Your stock position/.test(sinceLastHtml(Object.assign({ newCount: 1, backCount: 1, continuingCount: 1, goneCount: 0 }, D), '2026-11-28')),
      'M-P2 needs attention next: a risk that came back first, then a new Act-now risk, then more urgent, then the longest open; nothing when nothing is open; no stock-position table without figures for both reports'); }
  ok(/28 Nov 2026/.test(h) && /1 new finding, 2 still open, 1 no longer found/.test(h) && /No longer found in this month/.test(h) && /£1,500 → £800/.test(h) && /never savings/.test(h) && /code changed between your files/.test(h) && !/saved|saving of/i.test(h), 'M-C2 the section states counts, the earlier date and amounts as recorded, and never claims savings', h.slice(0, 400));
  { const older = [{ id: 'POLICY-ROP', tier: 'Monitor', title: 'x' }, { id: 'EXCESS', tier: 'Monitor', title: 'x' }, { id: 'FG-CRITICAL', tier: 'Act now', title: 'x' }];
    const hd = withHistory(compareFindings(prev, cur), [{ findings: prev, date: '2026-11-28' }, { findings: older, date: '2026-10-28' }, { findings: [{ id: 'FG-CRITICAL' }], date: '2026-09-28' }]), H = id => hd.rows.find(r => r.id === id), hh = sinceLastHtml(hd, '2026-11-28');
    ok(H('POLICY-ROP').change === 'back' && H('POLICY-ROP').lastSeen === '2026-10-28' && hd.backCount === 1 && hd.newCount === 0 && H('FG-CRITICAL').streak === 4 && H('FG-CRITICAL').since === '2026-09-28' && H('EXCESS').streak === 3 && H('EXCESS').since === '2026-10-28'
      && /1 back again/.test(hh) && /Back again \(last seen 28 Oct 2026/.test(hh) && /open in 4 reports in a row, since 28 Sept? 2026/.test(hh), 'M-C4 history: a finding missing last time but seen before is "back again"; open findings show how many reports in a row and since when', [hd.rows, hh.slice(0, 900)]); }
  { const items = [{ id: 'A', onHand: 5, orders: 2, orderedQty: 4, valueGBP: 20, lastOrder: '2026-11-01', confidence: 'High' }, { id: 'B', onHand: 5, orders: 1, orderedQty: 4, valueGBP: null, lastOrder: '2026-11-01', confidence: 'Medium' },
      { id: 'C', confidence: 'Low' }, { id: 'D', confidence: 'High', possiblySeasonal: true }], h = deadStockHtml(items);
    ok(releasable(items).map(x => x.id).join() === 'A,B' && /No cost recorded/.test(h) && !/C<\/td>|>D</.test(h) && !/in total/.test(h) && deadStockHtml([{ id: 'C', confidence: 'Low' }]) === '' && deadStockHtml([]) === '',
      'DS2 only High and Medium, never possibly seasonal; no total when a cost is missing (never £0); nothing shown when nothing qualifies'); }
  const same = compareFindings(prev, prev); ok(same.unchanged && /The same 3 findings/.test(sinceLastHtml(same, '2026-11-28')) && /No findings in this report or in your last report: nothing new needs your attention/.test(sinceLastHtml(compareFindings([], []), null)) && !/<table/.test(sinceLastHtml(compareFindings([], []), null)), 'M-C3 an unchanged month says so; no findings either time says that plainly, with no findings table (changed 28 Dec 2026: the section used to be left out, so a healthy business got no comparison)'); }
console.log(`\nreport: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
