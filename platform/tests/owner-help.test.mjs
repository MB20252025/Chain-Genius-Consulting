// portal-vars: HELP_NOW=2027-01-20T12:00:00Z
// The consultant's work list shows customers who may need help (20 Dec 2026): unsure or unanswered old open orders, an export
// with many matches to confirm, problems in the files, files uploaded but not sent, more data asked for and not received, and the
// customer's own questions. Never shown to the customer. Unit checks of the rules, then the portal end to end (fictional data;
// the portal's clock for these rules is set to 20 Jan 2027 so the assessments look idle).
import crypto from 'node:crypto';
import { helpSignals } from '../src/lib/help.js';
const BASE = process.env.PORTAL_URL;
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };

// --- the rules
{ const NOW = '2027-01-20T12:00:00Z', c = (o) => Object.assign({ id: 'C1', status: 'draft', updated_at: '2027-01-10T09:00:00Z' }, o), codes = s => s.map(x => x.code).join(',');
  const oldMsg = 'Purchase Orders: 3 old open order lines (over 60 days past due) need your answer: still coming, not coming or unsure.';
  ok(codes(helpSignals({ c: c(), dataFiles: 0, now: NOW })) === '', 'H1 a new draft without files: nothing');
  ok(codes(helpSignals({ c: c(), dataFiles: 2, lastUpload: '2027-01-10T09:00:00Z', now: NOW })) === 'stalled', 'H2 files uploaded 10 days ago, not sent: stalled');
  ok(codes(helpSignals({ c: c(), dataFiles: 2, lastUpload: '2027-01-19T09:00:00Z', mupdated: '2027-01-19T10:00:00Z', now: NOW })) === '', 'H3 still working on it yesterday: nothing yet');
  const s4 = helpSignals({ c: c({ status: 'submitted', updated_at: '2027-01-19T09:00:00Z' }), mstatus: 'needs-confirmation', mupdated: '2027-01-15T09:00:00Z', result: { toConfirm: 1, waiting: [oldMsg], opts: { oldLines: { unsure: ['a', 'b'], coming: ['c'], notComing: [], total: 6 } } }, now: NOW });
  ok(codes(s4) === 'old-unsure,old-waiting' && /unsure whether 2 old open order lines are still coming/.test(s4[0].text) && /3 old open order lines .* still need the customer's answer, 5 days/.test(s4[1].text), 'H4 two unsure answers and three unanswered old lines (matching saved 5 days ago)', s4);
  ok(codes(helpSignals({ c: c({ status: 'submitted' }), mstatus: 'needs-confirmation', mupdated: '2027-01-20T09:00:00Z', result: { toConfirm: 1, waiting: [oldMsg] }, now: NOW })) === '', 'H5 unanswered old lines saved this morning: not yet');
  const s6 = helpSignals({ c: c({ status: 'submitted' }), mstatus: 'needs-confirmation', mupdated: '2027-01-20T09:00:00Z', result: { toConfirm: 19, waiting: [oldMsg] }, now: NOW });
  ok(codes(s6) === 'many-to-confirm' && /18 column matches wait/.test(s6[0].text), 'H6 18 column matches to confirm (the old-orders line is not counted as a column): an unfamiliar export', s6);
  ok(codes(helpSignals({ c: c({ status: 'submitted' }), mstatus: 'complete', result: { toConfirm: 0, errors: [] }, now: NOW })) === '', 'H7 a complete matching: nothing');
  const s8 = helpSignals({ c: c({ status: 'submitted' }), mstatus: 'incomplete', result: { toConfirm: 0, errors: ['Inventory: 12 rows have no product code'] }, now: NOW });
  ok(codes(s8) === 'file-problems' && /12 rows have no product code/.test(s8[0].text), 'H8 problems the customer has to fix in the file');
  ok(codes(helpSignals({ c: c({ status: 'more-data', updated_at: '2027-01-12T09:00:00Z' }), now: NOW })) === 'stalled', 'H9 more data asked for 8 days ago: follow up');
  const s10 = helpSignals({ c: c({ status: 'analysing' }), requests: [{ status: 'open', type: 'question', message: 'Which export should I use from Sage?', created_at: '2027-01-18T09:00:00Z' }, { status: 'answered', type: 'question', message: 'x', created_at: NOW }], now: NOW });
  ok(codes(s10) === 'asked' && /Sage/.test(s10[0].text) && /2 days ago/.test(s10[0].text), 'H10 an open question from the customer (answered ones are not repeated)', s10);
  ok(codes(helpSignals({ c: c({ status: 'closed' }), dataFiles: 2, requests: [{ status: 'open', type: 'question', message: 'x' }], now: NOW })) === '', 'H11 closed assessments: nothing');
  ok(codes(helpSignals({ c: c({ example: 'pet-shop' }), dataFiles: 2, lastUpload: '2026-01-01T00:00:00Z', now: NOW })) === '', 'H12 the built-in examples: nothing'); }

// --- the portal
class Client {
  constructor() { this.cookie = ''; }
  async req(method, path, body, { raw = false } = {}) {
    const h = { 'X-CG-Request': '1' }; if (this.cookie) h.Cookie = this.cookie; let b = body; if (body !== undefined && !raw) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
    const r = await fetch(BASE + path, { method, headers: h, body: b, redirect: 'manual' }), sc = r.headers.get('set-cookie'); if (sc) { const v = sc.split(';')[0]; this.cookie = v.endsWith('=') ? '' : v; }
    const ct = r.headers.get('content-type') || ''; return { status: r.status, data: ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) };
  }
  get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } put(p, b) { return this.req('PUT', p, b); }
}
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function totp(secret) { let bits = 0, val = 0; const out = []; for (const ch of secret) { val = (val << 5) | B32.indexOf(ch); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const step = Math.floor(Date.now() / 30000), msg = Buffer.alloc(8); msg.writeUInt32BE(Math.floor(step / 2 ** 32), 0); msg.writeUInt32BE(step >>> 0, 4);
  const h = crypto.createHmac('sha1', Buffer.from(out)).update(msg).digest(), o = h[19] & 15; return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); }
const anon = new Client(), admin = new Client(), cust = new Client(), PW = 'correct horse battery staple', ADMIN = { email: 'consultant@chain.test', password: 'river lantern orchard 2026', name: 'Benn' };
await anon.post('/api/setup', { token: 'test-setup-token-123456', ...ADMIN });
await admin.post('/api/auth/login', { email: ADMIN.email, password: ADMIN.password }); const secret = (await admin.post('/api/auth/mfa/setup')).data.secret; await admin.post('/api/auth/mfa/enable', { code: totp(secret) });
await anon.post('/api/auth/register', { name: 'Robin', business: 'Fictional Hardware Ltd', email: 'robin@hardware.test', password: PW });
{ const o = (await admin.get('/api/admin/outbox')).data.outbox.find(m => m.to_email === 'robin@hardware.test' && m.body.includes('/verify.html#')); await anon.post('/api/auth/verify', { token: o.body.match(/verify\.html#([\w-]+)/)[1] });
  await cust.post('/api/auth/login', { email: 'robin@hardware.test', password: PW }); const me = (await cust.get('/api/auth/me')).data; await cust.post('/api/auth/terms', { accept: true, version: me.user.termsVersion }); }
const file = Buffer.from('SKU,Units\nA,1\n'), mk = async t => { const r = await cust.post('/api/cases', { package: 'diagnostic-stock', title: t }); await cust.req('POST', `/api/cases/${r.data.id}/files?name=stock.csv`, file, { raw: true }); return r.data.id; };
const A = await mk('Uploaded, not sent'), B = await mk('Old orders unsure'), C = await mk('Has a question');
let r = await cust.put(`/api/cases/${B}/mapping`, { plan: [], result: { ok: false, toConfirm: 1, waiting: ['Purchase Orders: 4 old open order lines (over 60 days past due) need your answer: still coming, not coming or unsure.'], errors: [], opts: { oldLines: { unsure: ['k1', 'k2', 'k3'], coming: [], notComing: [], total: 7 } } } });
ok(r.status === 200 && r.data.status === 'needs-confirmation', 'P1 the customer saved a matching with 3 unsure and 4 unanswered old order lines', r.data);
r = await cust.post('/api/requests', { caseId: C, type: 'question', message: 'Our system exports purchase orders in two files: which one do you need?' }); ok(r.status === 201 || r.status === 200, 'P2 the customer asked a question about one assessment', r.data);
const ov = (await admin.get('/api/admin/overview')).data, help = ov.queue.filter(q => q.kind === 'help');
ok(ov.helpCases === 3 && help.length === 3 && ov.queue[0].kind === 'help', 'P3 the work list counts 3 customers who may need help and lists them first', { helpCases: ov.helpCases, first: ov.queue[0] && ov.queue[0].kind });
ok(help.some(q => q.caseId === A && /not been sent/.test(q.text)) && help.some(q => q.caseId === B && /unsure whether 3 old open order lines/.test(q.text)) && help.some(q => q.caseId === B && (q.points || []).some(g => /4 old open order lines/.test(g.text))) && help.some(q => q.caseId === C && /two files/.test(q.text)),
  'P4 each says what was seen: files not sent; unsure old orders; unanswered old orders; the customer\'s question', help.map(q => [q.caseId === A ? 'A' : q.caseId === B ? 'B' : 'C', q.text.slice(0, 70)]));
const cp = (await admin.get(`/api/admin/cases/${B}`)).data;
ok(cp.help && cp.help.map(x => x.code).join() === 'old-unsure,old-waiting,stalled' && cp.mapping && cp.mapping.result && cp.mapping.result.opts.oldLines.unsure.length === 3, 'P5 the case page carries the same signals (unsure, unanswered, and not sent yet) beside the customer\'s old-order answers', cp.help);
const own = (await cust.get(`/api/cases/${B}`)).data;
ok(own && !('help' in own) && !JSON.stringify(own).includes('may need help'), 'P6 the customer never sees these signals');
console.log(`owner-help: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
