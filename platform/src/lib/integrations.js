// Whether the outside services are really connected (owner brief 13 Dec 2026: never shown as connected until verified).
// "configured" means the keys are present; "verified" means a check from the admin System page succeeded: a real email was
// accepted by the provider, and every price set for online sale exists at the payment provider, is active, is in pounds and
// matches the product (one-off or subscription). The last check is kept, with its time, as a heartbeat.
import { CATALOG, priceId, paymentsOn } from './catalog.js';
import { stripe } from './stripe.js';
import { sendMail, mailOn, mailStatus } from './mail.js';
import { siteUrl } from './site.js';

const beat = (env, name, detail) => env.DB.prepare('INSERT INTO heartbeats (name,at,detail) VALUES (?,?,?) ON CONFLICT(name) DO UPDATE SET at=excluded.at, detail=excluded.detail').bind(name, new Date().toISOString(), String(detail).slice(0, 500)).run();
export const sellable = () => Object.entries(CATALOG).filter(([, p]) => !p.free && !p.quote).map(([k]) => k);
const keyMode = env => /^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY || '') ? 'live' : /^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY || '') ? 'test' : env.STRIPE_SECRET_KEY ? 'unknown' : null;

export async function integrationStatus(env) {
  const hb = Object.fromEntries((await env.DB.prepare("SELECT * FROM heartbeats WHERE name IN ('check-email','check-payments')").all()).results.map(h => [h.name, h]));
  const lastHook = await env.DB.prepare('SELECT MAX(received_at) t FROM payment_events').first();
  return { site: await siteUrl(env), fixedAddress: !!env.APP_URL, autoRelease: env.AUTO_RELEASE === 'green',
    email: { ...(await mailStatus(env)), lastCheck: hb['check-email'] || null },
    payments: { configured: paymentsOn(env), mode: keyMode(env), pricesSet: sellable().filter(k => priceId(env, k)).length, sellable: sellable().length,
      lastWebhook: lastHook && lastHook.t, lastCheck: hb['check-payments'] || null } };
}

export async function checkIntegrations(env, { to }) {
  const out = {};
  if (!mailOn(env)) out.email = { ok: false, detail: 'Not connected: no mailbox (SMTP_USER and SMTP_PASS) or Resend key is set. Emails wait in the outbox to be sent by hand.' };
  else { const mid = await sendMail(env, to, 'Chain Genius: email check', 'This message confirms the portal can send email through the configured provider. No action is needed.');
    const m = await env.DB.prepare('SELECT sent_at, error FROM outbox WHERE id=?').bind(mid).first();
    out.email = m.sent_at ? { ok: true, detail: `Verified: the provider accepted a test email to ${to} from ${env.MAIL_FROM || env.SMTP_USER}. Check it arrived (and not in spam).` } : { ok: false, detail: 'The provider refused the test email: ' + (m.error || 'no reply') + (/SMTP 535/.test(m.error || '') ? ' Gmail did not accept the sign-in: SMTP_USER must be the full Gmail address, and SMTP_PASS an app password created in that same Google account.' : '') }; }
  if (!paymentsOn(env)) out.payments = { ok: false, detail: 'Not connected: STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET are not set. Paid Diagnostics and SCIE Monitor cannot be bought until online payment is connected.' };
  else { const problems = [], okk = [];
    for (const k of sellable()) { const id = priceId(env, k), p = CATALOG[k]; if (!id) { problems.push(`${p.name}: no price set (sold by request)`); continue; }
      try { const pr = await stripe(env, 'GET', '/v1/prices/' + encodeURIComponent(id));
        const why = !pr.active ? 'not active' : pr.currency !== 'gbp' ? `in ${String(pr.currency).toUpperCase()}, not GBP` : (p.mode === 'subscription') !== !!pr.recurring ? (p.mode === 'subscription' ? 'is one-off but the product is a subscription' : 'is a subscription but the product is one-off') : null;
        if (why) problems.push(`${p.name}: price ${why}`); else okk.push(`${p.name} £${(pr.unit_amount / 100).toFixed(2)}${pr.recurring ? ` every ${pr.recurring.interval_count > 1 ? pr.recurring.interval_count + ' ' : ''}${pr.recurring.interval}${pr.recurring.interval_count > 1 ? 's' : ''}` : ''}`);
      } catch (e) { problems.push(`${p.name}: ${e.message}`); } }
    const mode = keyMode(env), hook = (await env.DB.prepare('SELECT MAX(received_at) t FROM payment_events').first() || {}).t;
    out.payments = { ok: !problems.some(x => !/no price set/.test(x)) && okk.length > 0, mode,
      detail: `${mode === 'live' ? 'LIVE keys: real money.' : mode === 'test' ? 'Test keys: no real money.' : 'Key type not recognised.'} ${okk.length ? 'Prices verified: ' + okk.join('; ') + '.' : 'No price verified.'}${problems.length ? ' Problems: ' + problems.join('; ') + '.' : ''} ${hook ? 'Last payment notification received ' + hook + '.' : 'No payment notification received yet: make a test purchase to confirm the webhook reaches the portal.'}` }; }
  await beat(env, 'check-email', (out.email.ok ? 'OK: ' : 'NOT VERIFIED: ') + out.email.detail);
  await beat(env, 'check-payments', (out.payments.ok ? 'OK: ' : 'NOT VERIFIED: ') + out.payments.detail);
  return out;
}
