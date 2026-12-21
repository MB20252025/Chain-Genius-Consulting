// Database capacity warning (owner instruction 21 Dec 2026): unit checks of src/lib/capacity.js with a stand-in database that
// reports a chosen size the way D1 does (meta.size_after). PROPOSED extension suite: separate from the approved baseline until
// the owner approves it. CAP18-CAP20 run against the real Workers runtime (local D1) when PORTAL_URL is set by tests/run.mjs.
import crypto from 'node:crypto';
import { measure, checkCapacity, capacityText } from '../src/lib/capacity.js';
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d))); };
function fakeEnv(sizeMb, extra = {}) {
  const settings = new Map(), env = { ADMIN_EMAIL: 'owner@example.test', ...extra, _size: sizeMb, settings };
  env.DB = { prepare: sql => ({ bind: (...a) => ({ run: async () => { if (/INSERT INTO settings/.test(sql)) settings.set('capacity_warned', a[0]); return { meta: {} }; } }),
    run: async () => ({ meta: env._size === null ? {} : { size_after: Math.round(env._size * 1e6) } }),
    first: async () => /capacity_warned/.test(sql) ? (settings.has('capacity_warned') ? { value: settings.get('capacity_warned') } : null) : null }) };
  return env;
}
const sent = []; const send = (to, subject, body) => { sent.push({ to, subject, body }); return 'm' + sent.length; };
const T0 = Date.parse('2027-01-01T03:17:00Z'), D = 864e5;

let e = fakeEnv(100); let m = await measure(e);
ok(m.bytes === 100e6 && m.limit === 500e6 && m.level === 'ok', 'CAP1 100 MB of 500 MB: level ok', m);
ok(capacityText(m) === '100.0 MB of 500.0 MB (20%)', 'CAP2 text for the System page / heartbeat', capacityText(m));
let r = await checkCapacity(e, { at: T0, send }); ok(!r.emailed && sent.length === 0, 'CAP3 below 70%: no email');

e = fakeEnv(349.9); r = await checkCapacity(e, { at: T0, send }); ok(r.level === 'ok' && sent.length === 0, 'CAP4 349.9 MB (69.98%): no email', r.share);
e._size = 350; r = await checkCapacity(e, { at: T0, send });
ok(r.level === 'warning' && r.emailed && sent.length === 1 && sent[0].to === 'owner@example.test', 'CAP5 350 MB (70%): owner emailed once', sent);
ok(/Database at 70% of its limit/.test(sent[0].subject) && /350\.0 MB of its 500\.0 MB/.test(sent[0].body) && /paid Cloudflare plan, which is your decision/.test(sent[0].body), 'CAP6 email names the size, the limit and that paying is the owner\'s decision', sent[0]);
r = await checkCapacity(e, { at: T0 + D, send }); ok(!r.emailed && sent.length === 1, 'CAP7 next day, still 70%: no repeat');
e._size = 400; r = await checkCapacity(e, { at: T0 + 6 * D, send }); ok(!r.emailed && sent.length === 1, 'CAP8 6 days later at 80%: still no repeat');
r = await checkCapacity(e, { at: T0 + 7 * D, send }); ok(r.emailed && sent.length === 2, 'CAP9 7 days later, still above 70%: weekly repeat');
e._size = 455; r = await checkCapacity(e, { at: T0 + 8 * D, send }); ok(r.level === 'urgent' && r.emailed && sent.length === 3 && /^URGENT/.test(sent[2].subject), 'CAP10 reaching 90%: URGENT email at once', sent[2] && sent[2].subject);
r = await checkCapacity(e, { at: T0 + 9 * D, send }); ok(!r.emailed && sent.length === 3, 'CAP11 next day at 91%: no repeat');
e._size = 200; r = await checkCapacity(e, { at: T0 + 10 * D, send }); ok(r.level === 'ok' && !r.emailed && JSON.parse(e.settings.get('capacity_warned')).level === 'ok', 'CAP12 back below 70%: no email, state reset');
e._size = 360; r = await checkCapacity(e, { at: T0 + 11 * D, send }); ok(r.emailed && sent.length === 4, 'CAP13 above 70% again after a reset: emailed at once');
e = fakeEnv(50, { DB_LIMIT_MB: '60' }); m = await measure(e); ok(m.limit === 60e6 && m.level === 'warning', 'CAP14 DB_LIMIT_MB overrides the 500 MB limit (50 of 60 MB = warning)', m);
e = fakeEnv(null); m = await measure(e); ok(m.bytes === null && m.level === 'unknown' && capacityText(m) === 'size not reported', 'CAP15 size not reported: level unknown, never a false alarm', m);
r = await checkCapacity(e, { at: T0, send }); ok(!r.emailed && sent.length === 4, 'CAP16 unknown size: no email');
e = fakeEnv(400, { ADMIN_EMAIL: '' }); r = await checkCapacity(e, { at: T0, send }); ok(!r.emailed && sent.length === 4, 'CAP17 no owner address configured: nothing sent, nothing recorded');

// ---- the real runtime: does D1 report its size, and does the System page show it (owner only)? ----------------------------
if (process.env.PORTAL_URL) { const BASE = process.env.PORTAL_URL;
  class Client { constructor() { this.cookie = ''; }
    async req(method, path, body) { const h = { 'X-CG-Request': '1' }; if (this.cookie) h.Cookie = this.cookie; if (body !== undefined) h['Content-Type'] = 'application/json';
      const r = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' }), sc = r.headers.get('set-cookie'); if (sc) { const v = sc.split(';')[0]; this.cookie = v.endsWith('=') ? '' : v; }
      return { status: r.status, data: await r.json().catch(() => ({})) }; }
    get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } }
  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const totp = s => { let bits = 0, val = 0; const out = []; for (const c of s) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
    const st = Math.floor(Date.now() / 30000), m = Buffer.alloc(8); m.writeUInt32BE(Math.floor(st / 2 ** 32), 0); m.writeUInt32BE(st >>> 0, 4); const h = crypto.createHmac('sha1', Buffer.from(out)).update(m).digest(), o = h[19] & 15;
    return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); };
  const anon = new Client(), admin = new Client(), cust = new Client();
  await anon.post('/api/setup', { token: 'test-setup-token-123456', email: 'c@chain.test', password: 'river lantern orchard 2026', name: 'Benn' });
  await admin.post('/api/auth/login', { email: 'c@chain.test', password: 'river lantern orchard 2026' }); await admin.post('/api/auth/mfa/enable', { code: totp((await admin.post('/api/auth/mfa/setup')).data.secret) });
  const s = await admin.get('/api/admin/system'), c = s.data.capacity || {};
  ok(s.status === 200 && Number.isFinite(c.bytes) && c.bytes > 0 && c.limit === 500e6, 'CAP18 the runtime reports the database size (D1 size_after) on the owner\'s System page', c);
  ok(c.level === 'ok' && c.share < 0.7, 'CAP19 a fresh test database is far below 70%', c);
  await anon.post('/api/auth/register', { name: 'Cap Test', business: 'Capacity Test Ltd (fictional)', email: 'cap@cust.test', password: 'correct horse battery staple' });
  await cust.post('/api/auth/login', { email: 'cap@cust.test', password: 'correct horse battery staple' });
  ok((await cust.get('/api/admin/system')).status === 403, 'CAP20 a customer cannot see the System page or the database size');
}
console.log(`capacity: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
