// portal: none
// The Stripe set-up script (scripts/stripe-setup.mjs) against a local stand-in for api.stripe.com: it creates only what your
// prices file asks for, in pounds, quarterly for subscriptions; a second run changes nothing; a changed price replaces the old
// one; the webhook and customer self-service settings are created once; live keys are refused for staging. No real account.
import http from 'node:http'; import { execFile } from 'node:child_process'; import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'; import { join } from 'node:path'; import { tmpdir } from 'node:os';
let pass = 0, fail = 0; const ok = (c, name) => { if (c) { pass++; console.log('PASS: ' + name); } else { fail++; console.log('FAIL: ' + name); } };

const S = { products: {}, prices: [], hooks: [], portal: [], calls: [] }; let n = 0;
const parse = body => { const o = {}; for (const [k, v] of new URLSearchParams(body)) o[k] = v; return o; };
const srv = http.createServer((req, res) => { let body = ''; req.on('data', d => body += d); req.on('end', () => {
  const u = new URL(req.url, 'http://x'), f = parse(body), send = (code, j) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
  S.calls.push(req.method + ' ' + u.pathname); let m;
  if (req.method === 'GET' && u.pathname === '/v1/prices') { const lk = u.searchParams.get('lookup_keys[]'); return send(200, { data: S.prices.filter(p => p.active && p.lookup_key === lk) }); }
  if (req.method === 'POST' && u.pathname === '/v1/prices') { for (const p of S.prices) if (p.lookup_key === f.lookup_key && f.transfer_lookup_key === 'true') p.lookup_key = null;
    const p = { id: 'price_' + (++n), active: true, product: f.product, currency: f.currency, unit_amount: +f.unit_amount, lookup_key: f.lookup_key, recurring: f['recurring[interval]'] ? { interval: f['recurring[interval]'], interval_count: +f['recurring[interval_count]'] } : null }; S.prices.push(p); return send(200, p); }
  if ((m = u.pathname.match(/^\/v1\/prices\/(.+)$/)) && req.method === 'POST') { const p = S.prices.find(x => x.id === m[1]); if (f.active === 'false') p.active = false; return send(200, p); }
  if ((m = u.pathname.match(/^\/v1\/products\/(.+)$/))) { if (req.method === 'GET') return S.products[m[1]] ? send(200, S.products[m[1]]) : send(404, { error: { message: 'No such product' } }); S.products[m[1]].name = f.name; return send(200, S.products[m[1]]); }
  if (u.pathname === '/v1/products') { S.products[f.id] = { id: f.id, name: f.name }; return send(200, S.products[f.id]); }
  if (u.pathname === '/v1/webhook_endpoints' && req.method === 'GET') return send(200, { data: S.hooks });
  if (u.pathname === '/v1/webhook_endpoints') { const h = { id: 'we_' + (++n), url: f.url, events: Object.keys(f).filter(k => k.startsWith('enabled_events')).map(k => f[k]), secret: 'whsec_shown_once' }; S.hooks.push(h); return send(200, h); }
  if ((m = u.pathname.match(/^\/v1\/webhook_endpoints\/(.+)$/))) { const h = S.hooks.find(x => x.id === m[1]); h.events = Object.keys(f).filter(k => k.startsWith('enabled_events')).map(k => f[k]); return send(200, h); }
  if (u.pathname === '/v1/billing_portal/configurations' && req.method === 'GET') return send(200, { data: S.portal });
  if (u.pathname === '/v1/billing_portal/configurations') { S.portal.push({ id: 'bpc_1', cancel: f['features[subscription_cancel][mode]'] }); return send(200, S.portal[0]); }
  send(404, { error: { message: 'not in stand-in: ' + u.pathname } }); }); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const BASE = 'http://127.0.0.1:' + srv.address().port;

const dir = mkdtempSync(join(tmpdir(), 'cg-stripe-')), toml = join(dir, 'wrangler.toml'), prices = join(dir, 'prices.json');
writeFileSync(toml, readFileSync('wrangler.toml', 'utf8') + '\n[env.staging]\nname = "chain-genius-staging"\n[env.staging.vars]\nENVIRONMENT = "staging"\n'); // the script still supports a separate environment
const run = (args, key = 'sk_test_local') => new Promise(res => execFile(process.execPath, ['scripts/stripe-setup.mjs', ...args], { env: { ...process.env, STRIPE_SECRET_KEY: key, STRIPE_API_BASE: BASE, CG_WRANGLER_TOML: toml }, encoding: 'utf8' }, (e, out, err) => res({ out: String(out) + String(err), code: e ? e.code : 0 })));
const args = ['--prices', prices, '--url', 'https://staging.example.test', '--env', 'staging', '--write'];

writeFileSync(prices, JSON.stringify({ 'diagnostic-stock': 12345, 'quarterly-stock': 11111, 'diagnostic-manufacturing': null }));
let r = await run(args);
ok(r.code === 0 && S.prices.length === 2, 'SS1 only the products with a price in the file are created (null stays "Ask us")');
const ds = S.prices.find(p => p.lookup_key === 'cg_diagnostic-stock'), qs = S.prices.find(p => p.lookup_key === 'cg_quarterly-stock');
ok(ds && ds.unit_amount === 12345 && ds.currency === 'gbp' && !ds.recurring, 'SS2 one-off diagnostic: £123.45 in pounds, not recurring');
ok(qs && qs.recurring && qs.recurring.interval === 'month' && qs.recurring.interval_count === 3, 'SS3 quarterly subscription: charged every 3 months');
ok(S.hooks.length === 1 && S.hooks[0].url === 'https://staging.example.test/api/payments/webhook' && ['checkout.session.completed', 'invoice.paid', 'charge.refunded', 'customer.subscription.deleted', 'charge.succeeded'].every(e => S.hooks[0].events.includes(e)), 'SS4 webhook created for the portal address with the events the portal handles');
ok(S.portal.length === 1 && S.portal[0].cancel === 'at_period_end', 'SS5 customer self-service created; cancelling takes effect at the end of the paid period');
const t1 = readFileSync(toml, 'utf8'), stg = t1.slice(t1.indexOf('[env.staging.vars]'));
ok(stg.includes(`STRIPE_PRICE_DIAGNOSTIC_STOCK = "${ds.id}"`) && stg.includes(`STRIPE_PRICE_QUARTERLY_STOCK = "${qs.id}"`) && !/^STRIPE_PRICE_/m.test(t1.slice(0, t1.indexOf('[env.staging'))), 'SS6 --write puts the price IDs in the staging section only');
ok(/whsec_shown_once/.test(r.out) && /wrangler secret put STRIPE_WEBHOOK_SECRET --env staging/.test(r.out) && !t1.includes('whsec_'), 'SS7 the webhook secret is printed once with the command to store it, never written to a file');

const before = S.calls.filter(c => c.startsWith('POST')).length; r = await run(args);
ok(r.code === 0 && S.prices.length === 2 && S.hooks.length === 1 && S.portal.length === 1 && S.calls.filter(c => c.startsWith('POST')).length - before === 1, 'SS8 a second run creates nothing new (only the webhook events are refreshed)');
ok(/already set up/.test(r.out) && /Roll secret/.test(r.out), 'SS9 the second run says what was already set up and how to recover a lost webhook secret');

writeFileSync(prices, JSON.stringify({ 'diagnostic-stock': 13579, 'quarterly-stock': 11111 })); r = await run(args);
const ds2 = S.prices.find(p => p.lookup_key === 'cg_diagnostic-stock');
ok(r.code === 0 && ds2.unit_amount === 13579 && ds2.id !== ds.id && !S.prices.find(p => p.id === ds.id).active && readFileSync(toml, 'utf8').includes(`STRIPE_PRICE_DIAGNOSTIC_STOCK = "${ds2.id}"`) && (readFileSync(toml, 'utf8').match(/^STRIPE_PRICE_DIAGNOSTIC_STOCK/gm) || []).length === 1, 'SS10 a changed price replaces the old one (old price deactivated, one line in the configuration)');

writeFileSync(prices, JSON.stringify({ 'diagnostic-stock': 123.455 })); r = await run(args);
ok(r.code === 1 && /whole pence/.test(r.out), 'SS11 a price that is not whole pence is refused');
r = await run(args, 'sk_live_xyz'); ok(r.code === 1 && /live keys must not be used for staging/.test(r.out), 'SS12 live keys are refused for staging');
r = await run(['--prices', prices, '--env', 'staging'], 'sk_test_local'); ok(r.code === 1 && /--url/.test(r.out), 'SS13 the portal address is required');
srv.close();
console.log(`stripe-setup: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
