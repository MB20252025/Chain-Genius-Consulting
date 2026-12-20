// portal-vars: STRIPE_SECRET_KEY=sk_test_local STRIPE_API_BASE=http://127.0.0.1:8693 APP_URL=https://chain.example.test
// Payments set up from the admin area (13 Dec 2026): with only the Stripe secret key given, the owner connects payment
// notifications with one button and sets prices. Changed 20 Dec 2026 by owner decision (no duplicate Stripe products or prices):
// the platform no longer creates Stripe products or prices; the owner links each price created in Stripe, and the link is
// checked (SC5-SC7, SC9 rewritten for this; same count). Against a local stand-in for api.stripe.com: test mode only.
import http from 'node:http'; import crypto from 'node:crypto';
const BASE = process.env.PORTAL_URL; let pass = 0, fail = 0; const ok = (c, s, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + s + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 400))); };
const S = { products: [], prices: [], hooks: [], sessions: [] }; let n = 0;
const srv = http.createServer((req, res) => { let body = ''; req.on('data', d => body += d); req.on('end', () => { const f = Object.fromEntries(new URLSearchParams(body)), u = new URL(req.url, 'http://x');
  const send = j => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
  const OWNER = { price_owner_diag: { type: 'one_time', unit_amount: 49500, recurring: null }, price_owner_monthly: { type: 'recurring', unit_amount: 49500, recurring: { interval: 'month', interval_count: 1, usage_type: 'licensed' } }, price_owner_399: { type: 'one_time', unit_amount: 39900, recurring: null } };
  const m = u.pathname.match(/^\/v1\/prices\/(price_\w+)$/); if (m && req.method === 'GET') { const o = OWNER[m[1]]; if (!o) { res.writeHead(404); return res.end('{"error":{"message":"No such price"}}'); }
    return send({ id: m[1], object: 'price', active: true, livemode: false, currency: 'gbp', ...o, product: { id: 'prod_owner_diag', name: 'SCIE Stock Diagnostic', active: true } }); }
  if (u.pathname === '/v1/products') { const p = { id: 'prod_' + (++n), name: f.name, idem: req.headers['idempotency-key'] }; S.products.push(p); return send(p); }
  if (u.pathname === '/v1/prices') { const p = { id: 'price_' + (++n), product: f.product, unit_amount: +f.unit_amount, currency: f.currency, recurring: f['recurring[interval]'] ? f['recurring[interval_count]'] + ' ' + f['recurring[interval]'] : null }; S.prices.push(p); return send(p); }
  if (u.pathname === '/v1/webhook_endpoints') { const h = { id: 'we_' + (++n), url: f.url, secret: 'whsec_from_stand_in', events: Object.keys(f).filter(k => k.startsWith('enabled_events')).length }; S.hooks.push(h); return send(h); }
  if (u.pathname === '/v1/checkout/sessions') { const s = { id: 'cs_' + (++n), url: 'https://checkout.stripe.test/' + n, price: f['line_items[0][price]'] }; S.sessions.push(s); return send(s); }
  res.writeHead(404); res.end('{}'); }); });
await new Promise(r => srv.listen(8693, '127.0.0.1', r));
class C { constructor() { this.cookie = ''; } async req(m, p, b) { const h = { 'X-CG-Request': '1', 'Content-Type': 'application/json' }; if (this.cookie) h.Cookie = this.cookie;
  const r = await fetch(BASE + p, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }); const sc = r.headers.get('set-cookie'); if (sc) this.cookie = sc.split(';')[0];
  return { status: r.status, data: await r.json().catch(() => ({})) }; } get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } put(p, b) { return this.req('PUT', p, b); } }
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', totp = s => { let bits = 0, val = 0; const out = []; for (const c of s) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const st = Math.floor(Date.now() / 30000), m = Buffer.alloc(8); m.writeUInt32BE(Math.floor(st / 2 ** 32), 0); m.writeUInt32BE(st >>> 0, 4); const h = crypto.createHmac('sha1', Buffer.from(out)).update(m).digest(), o = h[19] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); };
const owner = new C(), cust = new C(), anon = new C();
await anon.post('/api/setup', { token: 'test-setup-token-123456', email: 'owner@chain.test', password: 'river lantern orchard 2026', name: 'Owner' });
await owner.post('/api/auth/login', { email: 'owner@chain.test', password: 'river lantern orchard 2026' }); const sec = (await owner.post('/api/auth/mfa/setup')).data.secret; await owner.post('/api/auth/mfa/enable', { code: totp(sec) });
let r = await owner.get('/api/admin/payments'); ok(r.status === 200 && r.data.keySet && !r.data.online, 'SC1 with only the Stripe key, the payments page offers to connect notifications');
r = await owner.post('/api/admin/payments/connect'); ok(r.status === 200 && r.data.mode === 'test' && S.hooks.length === 1 && S.hooks[0].url === 'https://chain.example.test/api/payments/webhook' && S.hooks[0].events === 11, 'SC2 one button creates the payment-notification endpoint for this site (test mode), with every event the platform handles', S.hooks);
r = await owner.post('/api/admin/payments/connect'); ok(r.data.already && S.hooks.length === 1, 'SC3 pressing it again changes nothing');
r = await owner.get('/api/admin/payments'); ok(r.data.online, 'SC4 payments are now online (the signing secret is kept by the platform, not in the code)');
r = await owner.put('/api/admin/prices/diagnostic-stock', { price: '495', available: true }); const cat0 = (await owner.get('/api/catalog')).data.products.find(p => p.key === 'diagnostic-stock');
ok(r.status === 200 && r.data.checkout === 'not linked' && S.products.length === 0 && S.prices.length === 0 && cat0.buy === 'ask', 'SC5 setting a price creates nothing in Stripe, and checkout stays off until a Stripe price is linked', { r: r.data, S, cat0 });
const l1 = await owner.post('/api/admin/prices/diagnostic-stock/stripe', { priceId: 'price_owner_monthly' }), l2 = await owner.post('/api/admin/prices/diagnostic-stock/stripe', { priceId: 'price_owner_399' });
ok(l1.status === 400 && /recurring price/.test(l1.data.error) && l2.status === 400 && /£399\.00.*£495\.00/.test(l2.data.error), 'SC6 a Stripe price that renews, or charges a different amount, is refused with the reason', [l1.data, l2.data]);
r = await owner.post('/api/admin/prices/diagnostic-stock/stripe', { priceId: 'price_owner_diag' }); const r2 = await owner.put('/api/admin/prices/diagnostic-stock', { price: '495', available: true });
ok(r.status === 200 && r.data.linked && r.data.mode === 'test' && r2.data.checkout === 'linked' && S.prices.length === 0, 'SC7 the matching one-off £495 test price is linked; saving the same amount keeps it linked and creates nothing', [r.data, r2.data]); const pr = { id: 'price_owner_diag' };
await anon.post('/api/auth/register', { name: 'Fiona Fictional', business: 'Fictional Buyer Ltd', email: 'fiona@fictional.test', password: 'customer long passphrase 1' });
const u = (await owner.get('/api/admin/customers')).data.customers.find(x => x.email === 'fiona@fictional.test'); await owner.post(`/api/admin/users/${u.id}/verify`);
await cust.post('/api/auth/login', { email: 'fiona@fictional.test', password: 'customer long passphrase 1' }); await cust.post('/api/auth/terms', { accept: true, version: (await cust.get('/api/auth/me')).data.user.termsVersion });
r = await cust.get('/api/catalog'); const ds = r.data.products.find(p => p.key === 'diagnostic-stock');
ok(r.data.payments === 'online' && ds.buy === 'online' && ds.price === 495, 'SC8 the customer sees the Diagnostic at £495 with a Buy button', ds);
r = await cust.post('/api/billing/checkout', { product: 'diagnostic-stock' }); ok(r.status === 200 && /checkout\.stripe\.test/.test(r.data.url || '') && S.sessions.at(-1).price === pr.id, 'SC9 checkout opens Stripe\'s payment page with the linked Stripe price', r.data);
srv.close(); console.log(`stripe-connect: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
