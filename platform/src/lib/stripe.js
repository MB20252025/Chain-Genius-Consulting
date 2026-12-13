// Payments through Stripe (owner brief 13 Dec 2026, section 7): hosted Checkout for one-off purchases and subscriptions, the
// Stripe customer portal for cards, invoices and cancellations, and signed webhooks as the only source of truth for what was
// paid. Card details never reach this platform. Invoices and receipts are issued by Stripe. Plain REST calls (no SDK), so it
// runs on the Workers runtime as it is. STRIPE_API_BASE exists for tests only (a local stand-in for api.stripe.com).
import { HttpError, hex } from './util.js';

const base = env => (env.STRIPE_API_BASE || 'https://api.stripe.com').replace(/\/$/, '');
function form(obj, prefix = '', out = []) { // Stripe's form encoding: a[b][0][c]=v
  for (const [k, v] of Object.entries(obj)) { if (v === undefined || v === null) continue; const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') form(v, key, out); else out.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(v))); }
  return out.join('&');
}
export async function stripe(env, method, path, params, idem) {
  const h = { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY, 'Stripe-Version': '2024-06-20' };
  if (params) h['Content-Type'] = 'application/x-www-form-urlencoded'; if (idem) h['Idempotency-Key'] = idem;
  const r = await fetch(base(env) + path, { method, headers: h, body: params ? form(params) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new HttpError(502, 'The payment provider refused the request: ' + ((j.error && j.error.message) || r.status), 'payment_provider');
  return j;
}
// Verifies a webhook: the Stripe-Signature header holds t=<time> and v1=<HMAC-SHA256 of "t.body" with the endpoint secret>.
// Older than 5 minutes, or no matching signature: refused.
export async function verifyWebhook(env, body, header, nowSec = Math.floor(Date.now() / 1000)) {
  const parts = Object.fromEntries(String(header || '').split(',').map(p => p.split('=')).filter(p => p.length === 2).map(([k, v]) => [k.trim(), v]));
  const sigs = String(header || '').split(',').filter(p => p.trim().startsWith('v1=')).map(p => p.trim().slice(3));
  const t = +parts.t; if (!t || !sigs.length || Math.abs(nowSec - t) > 300) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.STRIPE_WEBHOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const want = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${body}`)));
  return sigs.some(s => s.length === want.length && [...s].reduce((a, c, i) => a | (c.charCodeAt(0) ^ want.charCodeAt(i)), 0) === 0);
}
