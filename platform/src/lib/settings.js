// Payment settings created from the admin area (13 Dec 2026), so the owner only gives the platform his Stripe secret key:
// the webhook signing secret (settings: stripe_webhook_secret) and one Stripe price per product (prices.stripe_price). Values
// in the Worker's own secrets and variables always win. Read at most every 30 seconds per running copy of the Worker.
let cache = null, at = 0;
export const forgetSettings = () => { cache = null; };
export async function withSettings(env) {
  if (!env.STRIPE_SECRET_KEY || !env.DB) return env;
  if (!cache || Date.now() - at > 30000) {
    const extra = {};
    try {
      const w = await env.DB.prepare("SELECT value FROM settings WHERE name='stripe_webhook_secret'").first(); if (w) extra.STRIPE_WEBHOOK_SECRET = w.value;
      for (const p of (await env.DB.prepare('SELECT product, stripe_price FROM prices WHERE stripe_price IS NOT NULL AND available=1').all()).results)
        extra['STRIPE_PRICE_' + p.product.toUpperCase().replace(/-/g, '_')] = p.stripe_price;
    } catch { /* before the first database migration */ }
    cache = extra; at = Date.now();
  }
  const out = { ...env }; for (const [k, v] of Object.entries(cache)) if (!env[k]) out[k] = v; return out;
}
