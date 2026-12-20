// portal-vars: QC_TODAY=2026-12-13
// What each service includes, what extra support costs, and how the owner manages it (19 Dec 2026, roadmap items 3 and 6).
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

const anon = new Client(), admin = new Client(), cust = new Client(), other = new Client();
const ADMIN = { email: 'consultant@chain.test', password: 'river lantern orchard 2026', name: 'Benn' }, PW = 'correct horse battery staple';
await anon.post('/api/setup', { token: 'test-setup-token-123456', ...ADMIN });
await admin.post('/api/auth/login', { email: ADMIN.email, password: ADMIN.password }); const secret = (await admin.post('/api/auth/mfa/setup')).data.secret; await admin.post('/api/auth/mfa/enable', { code: totp(secret) });
const verify = async (who, email) => { const o = (await admin.get('/api/admin/outbox')).data.outbox.find(m => m.to_email === email && m.body.includes('/verify.html#')); await anon.post('/api/auth/verify', { token: o.body.match(/verify\.html#([\w-]+)/)[1] });
  await who.post('/api/auth/login', { email, password: PW }); const me = (await who.get('/api/auth/me')).data; await who.post('/api/auth/terms', { accept: true, version: me.user.termsVersion }); };
await anon.post('/api/auth/register', { name: 'Pat', business: 'Paws & Claws Pet Supplies (fictional)', email: 'pat@paws.test', password: PW }); await verify(cust, 'pat@paws.test');
await anon.post('/api/auth/register', { name: 'Olly', business: 'Other Ltd', email: 'olly@other.test', password: PW }); await verify(other, 'olly@other.test');
const NP = process.env.NODE_PATH_PINDEPS || '/home/claude/pindeps/node_modules', preq = n => { try { return require(n); } catch { return require(NP + '/' + n + '/build/index.js'); } };
const cm = preq('@sparticuz/chromium'), chromium = cm.default || cm, puppeteer = preq('puppeteer-core');
let r = await cust.get('/api/catalog');
const hc = r.data.products.find(p => p.key === 'health-check'), ds = r.data.products.find(p => p.key === 'diagnostic-stock');
ok(r.data.features && r.data.features.length >= 10 && hc.includes.forecast === false && ds.includes.forecast === true && ds.includes.call === 'addon', 'SV1 the catalogue says what each service includes, from one definition', { hc: hc.includes, ds: ds.includes });
await admin.put('/api/admin/prices/diagnostic-stock', { price: '495', note: 'excluding VAT', available: true });
await admin.put('/api/admin/prices/findings-review', { price: '180', note: '', available: true });
await admin.put('/api/admin/prices/quarterly-stock', { price: '', available: false }); await admin.put('/api/admin/prices/quarterly-manufacturing', { price: '', available: false });
r = await cust.get('/api/catalog'); ok(!r.data.products.some(p => p.key === 'quarterly-stock') && r.data.products.find(p => p.key === 'diagnostic-stock').price === 495, 'SV2 the owner\'s price is shown and a service switched off is hidden from customers');
r = await admin.get('/api/admin/prices'); ok(r.data.features.length === 12 && r.data.products.find(p => p.key === 'quarterly-stock').available === 0 && r.data.products.find(p => p.key === 'diagnostic-manufacturing').includes.manufacturing === true, 'SV3 the owner sees every service, including those switched off, with what each includes');
const br = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox', '--user-data-dir=' + fs.mkdtempSync('/tmp/cgp-')], headless: 'shell' });
const page = async (who, path) => { const pg = await br.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message)); await pg.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const u = new URL(BASE); await pg.setCookie({ name: who.cookie.split('=')[0], value: who.cookie.slice(who.cookie.indexOf('=') + 1), domain: u.hostname, path: '/' }); await pg.goto(BASE + path, { waitUntil: 'networkidle0' }); return { pg, errs }; };
try {
  const { pg, errs } = await page(cust, '/dashboard.html#/billing');
  const seen = await pg.waitForFunction(() => /Compare services/.test(document.body.innerText), { timeout: 15000 }).then(() => true).catch(() => false), t = await pg.evaluate(() => document.body.innerText);
  ok(seen && /Forecasts and when to reorder/.test(t) && /Free Health Check/.test(t) && !/Quarterly Review\n/.test(t) && /nothing renews automatically/.test(t), 'SV4 the customer compares the services on one screen; with the quarterly service off, nothing renews', t.slice(0, 900));
  ok(/Extra support from your consultant/.test(t) && /Findings Review: £180\.00/.test(t) && /Problem Investigation: Quoted for each job/.test(t), 'SV5 what extra support costs: a price where set, "quoted" where it is quoted per job', t.match(/Extra support[\s\S]{0,500}/));
  if (process.env.SHOT) { await pg.evaluate(() => document.getElementById('compare').scrollIntoView()); await pg.screenshot({ path: process.env.SHOT }); }
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1) && !errs.length, 'SV6 it fits a phone screen; no script errors', errs);
  const a = await page(admin, '/admin.html#/prices');
  const s2 = await a.pg.waitForFunction(() => /What each service includes/.test(document.body.innerText), { timeout: 15000 }).then(() => true).catch(() => false), t2 = await a.pg.evaluate(() => document.body.innerText);
  ok(s2 && /Quarterly Stock Review: Stock\s*\n?\s*Off/.test(t2) && /Materials, bills of materials and production/.test(t2) && !a.errs.length, 'SV7 the owner\'s Prices page shows what each service includes and which are switched off', t2.slice(0, 900));
} finally { await br.close(); }
console.log(`\nservices: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
