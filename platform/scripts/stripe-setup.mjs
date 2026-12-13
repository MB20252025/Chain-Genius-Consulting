// Connects a Stripe account to the portal (owner brief 13 Dec 2026, section 3). Run by the owner, on their own computer, once
// per environment, after choosing prices. It creates or updates in Stripe, and never deletes anything:
//   - one product and one price per product sold online, in pounds (quarterly subscriptions: every 3 months), found again
//     on later runs by the lookup key cg_<product>, so running it twice changes nothing;
//   - the webhook that tells the portal about payments, refunds and cancellations;
//   - the customer self-service settings (cards, invoices, receipts, cancelling a subscription at the end of its period),
//     without which Stripe refuses to open "Cards, invoices and receipts" in live mode.
// Prices come only from your prices file: a product left at null stays "Ask us" (agreed in writing). Nothing is invented.
//
// Usage (test keys first; live keys only after the test purchase in DEPLOY-RUNBOOK.md 6b succeeds):
//   cp scripts/prices.example.json scripts/prices.json      # then fill in amounts in pence, for example 12345 for £123.45
//   STRIPE_SECRET_KEY=sk_test_... node scripts/stripe-setup.mjs --prices scripts/prices.json --url https://<portal address> --env staging --write
// --write puts the price IDs into wrangler.toml for that environment (they are not secret); without it they are printed.
// The webhook signing secret is printed once, with the command to store it as a Cloudflare secret. Keep it out of files.
import { readFileSync, writeFileSync } from 'node:fs'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
import { CATALOG } from '../src/lib/catalog.js';

const here = join(dirname(fileURLToPath(import.meta.url)), '..'), arg = n => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null; };
const KEY = process.env.STRIPE_SECRET_KEY, BASE = (process.env.STRIPE_API_BASE || 'https://api.stripe.com').replace(/\/$/, '');
const envName = arg('env'), url = (arg('url') || '').replace(/\/$/, ''), pricesFile = arg('prices'), write = process.argv.includes('--write');
export const EVENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed', 'checkout.session.expired',
  'invoice.paid', 'charge.succeeded', 'charge.refunded', 'customer.subscription.updated', 'customer.subscription.deleted'];
const die = m => { console.error('Stopped: ' + m); process.exit(1); };
if (!KEY || !/^(sk|rk)_(test|live)_/.test(KEY)) die('set STRIPE_SECRET_KEY to your Stripe secret key (sk_test_... first).');
if (!/^https:\/\/|^http:\/\/127\.0\.0\.1/.test(url)) die('give the portal address with --url https://...');
if (!pricesFile) die('give your prices with --prices scripts/prices.json (copy prices.example.json and fill it in).');
const live = /_live_/.test(KEY); if (live && envName === 'staging') die('live keys must not be used for staging: use test keys (sk_test_...).');

function form(obj, prefix = '', out = []) { for (const [k, v] of Object.entries(obj)) { if (v == null) continue; const key = prefix ? `${prefix}[${k}]` : k;
  if (Array.isArray(v)) v.forEach((x, i) => typeof x === 'object' ? form(x, `${key}[${i}]`, out) : out.push(encodeURIComponent(`${key}[${i}]`) + '=' + encodeURIComponent(String(x))));
  else if (typeof v === 'object') form(v, key, out); else out.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(v))); } return out.join('&'); }
async function api(method, path, params) {
  const r = await fetch(BASE + path, { method, headers: { Authorization: 'Bearer ' + KEY, 'Stripe-Version': '2024-06-20', ...(params ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) }, body: params ? form(params) : undefined });
  const j = await r.json().catch(() => ({})); if (r.status === 404) return null; if (!r.ok) die(`Stripe refused ${method} ${path}: ${(j.error && j.error.message) || r.status}`); return j;
}

const prices = JSON.parse(readFileSync(pricesFile, 'utf8')), done = {}, report = [];
for (const [key, p] of Object.entries(CATALOG)) {
  if (p.free || p.quote) continue;
  const pence = prices[key]; if (pence == null) { report.push(`· ${p.name}: no price in your file, stays "Ask us"`); continue; }
  if (!Number.isInteger(pence) || pence < 100) die(`${key}: the price must be whole pence, at least 100 (for £123.45 write 12345).`);
  const sub = p.mode === 'subscription', lk = 'cg_' + key;
  const found = ((await api('GET', `/v1/prices?active=true&lookup_keys[]=${lk}&limit=1`)) || { data: [] }).data[0];
  if (found && found.unit_amount === pence && found.currency === 'gbp' && !!found.recurring === sub && (!sub || (found.recurring.interval === 'month' && found.recurring.interval_count === 3))) {
    done[key] = found.id; report.push(`✓ ${p.name}: £${(pence / 100).toFixed(2)}${sub ? ' every 3 months' : ''} (already set up, ${found.id})`); continue; }
  if (!await api('GET', '/v1/products/' + lk)) await api('POST', '/v1/products', { id: lk, name: p.name, description: p.what, metadata: { portal_product: key } });
  else await api('POST', '/v1/products/' + lk, { name: p.name, description: p.what });
  const np = await api('POST', '/v1/prices', { product: lk, currency: 'gbp', unit_amount: pence, lookup_key: lk, transfer_lookup_key: 'true', metadata: { portal_product: key },
    ...(sub ? { recurring: { interval: 'month', interval_count: 3 } } : {}) });
  if (found) await api('POST', '/v1/prices/' + found.id, { active: 'false' }); // the old price stops being offered; existing subscriptions keep it
  done[key] = np.id; report.push(`+ ${p.name}: £${(pence / 100).toFixed(2)}${sub ? ' every 3 months' : ''} (${np.id}${found ? ', replaces ' + found.id : ''})`);
}

// the webhook: one endpoint for this portal address, listening to exactly the events the portal handles
const hookUrl = url + '/api/payments/webhook', hooks = (await api('GET', '/v1/webhook_endpoints?limit=100')).data, hook = hooks.find(h => h.url === hookUrl);
let secret = null;
if (hook) { await api('POST', '/v1/webhook_endpoints/' + hook.id, { enabled_events: EVENTS, disabled: 'false' }); report.push(`✓ webhook ${hookUrl} (already set up, events updated)`); }
else { const h = await api('POST', '/v1/webhook_endpoints', { url: hookUrl, enabled_events: EVENTS, description: 'Chain Genius portal' + (envName ? ` (${envName})` : '') }); secret = h.secret; report.push(`+ webhook ${hookUrl}`); }

// customer self-service: cards, invoices and receipts, and cancelling at the end of the paid period (never immediately)
const cfg = ((await api('GET', '/v1/billing_portal/configurations?is_default=true&limit=1')) || { data: [] }).data[0];
if (cfg) report.push('✓ customer self-service settings (already set up; change them in the Stripe Dashboard if needed)');
else { await api('POST', '/v1/billing_portal/configurations', { business_profile: { headline: 'Chain Genius Consulting: payments' },
  features: { invoice_history: { enabled: 'true' }, payment_method_update: { enabled: 'true' }, customer_update: { enabled: 'true', allowed_updates: ['email', 'address', 'tax_id'] },
    subscription_cancel: { enabled: 'true', mode: 'at_period_end' } } }); report.push('+ customer self-service settings: invoices, cards, cancelling at the end of the paid period'); }

const lines = Object.entries(done).map(([k, v]) => `STRIPE_PRICE_${k.toUpperCase().replace(/-/g, '_')} = "${v}"`);
console.log(`Stripe ${live ? 'LIVE' : 'test'} account set up for ${url}${envName ? ' (' + envName + ')' : ''}:\n` + report.join('\n'));
if (write && lines.length) {
  const p = process.env.CG_WRANGLER_TOML || join(here, 'wrangler.toml'); let t = readFileSync(p, 'utf8');
  const head = envName ? `[env.${envName}.vars]` : '[vars]', at = t.indexOf(head); if (at < 0) die(`${head} not found in wrangler.toml.`);
  const end = (() => { const n = t.slice(at + head.length).search(/^\[/m); return n < 0 ? t.length : at + head.length + n; })();
  let sect = t.slice(at, end).replace(/^STRIPE_PRICE_[A-Z_]+\s*=.*\n?/gm, '');
  sect = sect.replace(/\n*$/, '\n') + lines.join('\n') + '\n' + (end < t.length ? '\n' : '');
  writeFileSync(p, t.slice(0, at) + sect + t.slice(end)); console.log(`\nPrice IDs written to wrangler.toml ${head}.`);
} else if (lines.length) console.log('\nAdd these to wrangler.toml ' + (envName ? `[env.${envName}.vars]` : '[vars]') + ':\n' + lines.join('\n'));
const e = envName ? ` --env ${envName}` : '';
console.log(`\nThen store the keys as Cloudflare secrets (never in files):\n  npx wrangler secret put STRIPE_SECRET_KEY${e}      (paste your ${live ? 'live' : 'test'} secret key)`);
if (secret) console.log(`  npx wrangler secret put STRIPE_WEBHOOK_SECRET${e}  (paste this signing secret, shown only now: ${secret})`);
else console.log(`  STRIPE_WEBHOOK_SECRET${e}: already stored when the webhook was first created. If it was lost, use "Roll secret" on the webhook in the Stripe Dashboard and store the new one.`);
console.log('\nFinally deploy, open the admin System page and press "Check connections now". Payments show as connected only after that check passes.');
