// portal-vars: ENVIRONMENT=staging
// The private staging environment (owner brief 13 Dec 2026): fictional data only. Every account confirms it at sign-up,
// every email is marked [TEST], and every page shows a red banner (common.js reads /api/health).
import crypto from 'node:crypto';
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function totp(sec) { let bits = 0, val = 0; const out = []; for (const c of sec) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const st = Math.floor(Date.now() / 30000), m = Buffer.alloc(8); m.writeUInt32BE(Math.floor(st / 2 ** 32), 0); m.writeUInt32BE(st >>> 0, 4); const h = crypto.createHmac('sha1', Buffer.from(out)).update(m).digest(), o = h[19] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); }
const BASE = process.env.PORTAL_URL; let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 300))); };
const post = async (p, b, cookie) => { const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CG-Request': '1', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(b) }); return { status: r.status, data: await r.json().catch(() => ({})), cookie: (r.headers.get('set-cookie') || '').split(';')[0] }; };
const h = await (await fetch(BASE + '/api/health')).json(); ok(h.environment === 'staging', 'ST1 the portal reports it is the staging environment', h);
const reg = { name: 'Tess', business: 'Test Shop (fictional)', email: 'tess@test.example', password: 'correct horse battery staple' };
let r = await post('/api/auth/register', reg); ok(r.status === 400 && r.data.code === 'test_only' && /fictional test data only/.test(r.data.error), 'ST2 sign-up without confirming fictional data only is refused, with the reason', r.data);
r = await post('/api/auth/register', { ...reg, fictionalOnly: 'on' }); ok(r.status === 200 || r.status === 201, 'ST3 with the box ticked, the account is created', r);
await post('/api/setup', { token: 'test-setup-token-123456', email: 'c@chain.test', password: 'river lantern orchard 2026', name: 'Benn' });
const lg = await post('/api/auth/login', { email: 'c@chain.test', password: 'river lantern orchard 2026' });
const su = await post('/api/auth/mfa/setup', {}, lg.cookie); const en = await post('/api/auth/mfa/enable', { code: totp(su.data.secret) }, lg.cookie); if (en.cookie) lg.cookie = en.cookie;
const ob = await (await fetch(BASE + '/api/admin/outbox', { headers: { Cookie: lg.cookie, 'X-CG-Request': '1' } })).json().catch(() => null);
const m = ob && ob.outbox ? ob.outbox.find(x => x.to_email === 'tess@test.example') : null;
ok(!!(m && /^\[TEST\] /.test(m.subject) && /TEST environment/.test(m.body)), 'ST4 emails are marked [TEST] (subject and first line)', m || ob);
const js = await (await fetch(BASE + '/js/common.js')).text(); ok(/TEST ENVIRONMENT: use fictional data only/.test(js) && /fictionalOnly/.test(js), 'ST5 every portal page shows the red banner and the sign-up confirmation box (common.js)');
console.log(`staging: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
