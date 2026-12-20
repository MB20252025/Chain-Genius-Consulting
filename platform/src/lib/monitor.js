// SCIE Monitor entitlements (owner decisions 20 Dec 2026). One refreshed stock analysis per MONTHLY ENTITLEMENT PERIOD.
//
// Monthly entitlement periods are counted from the subscription's start date (its "anchor"), not calendar months:
//   - each period starts on the anchor's day of the month, at the anchor's time (UTC);
//   - in a month that is too short (an anchor on the 29th, 30th or 31st), the period starts on that month's last day, and the
//     next one goes back to the anchor's day: anchor 31 Jan -> 28 Feb (29 in a leap year) -> 31 Mar -> 30 Apr -> 31 May ...
//     This is how Stripe itself dates monthly renewals, so a monthly plan's paid period is exactly one entitlement period;
//   - an annual paid year is divided into exactly 12 periods, the 12th ending exactly when the paid year ends.
// Refreshes are issued only inside a period that has been PAID (subscriptions.paid_from / paid_until, set only when a payment
// succeeds), so a renewal that fails issues nothing, and the next annual cycle starts only when its renewal is paid.
//
// Who issues them: the payment notification (the first period at once), the daily job, a portal visit and sending an
// assessment all call reconcile(). Every period that has started inside the paid period and is missing is created, so a
// missed daily job loses nothing (a period that has already ended is recorded too, with its dates, so each paid year shows
// exactly 12). The unique index
// entitlements_monitor_period (schema/0013) makes a second copy impossible, whichever processes run at the same time.
// An unused refresh expires at the end of its period (no carry-over), except during a failed-payment grace period (below).
//
// Failed renewal: past_due_since is set; for 14 days (GRACE_DAYS) the refresh already issued for the last paid period stays
// usable, nothing new is issued; a later successful payment clears it; after 14 days unpaid, the subscription is ended.
import { now, id } from './util.js';
import { CATALOG, isMonitorPlan } from './catalog.js';
import { audit } from './audit.js';
import { sendMail } from './mail.js';

export const GRACE_DAYS = 14;
const DAY = 864e5;

export { periodStart, periods } from './periods.js';
import { periods } from './periods.js';

export const monitorOf = (env, org) => env.DB.prepare("SELECT * FROM subscriptions WHERE org_id=? AND product IN ('monitor-monthly','monitor-annual') ORDER BY (status IN ('active','past_due','trialing')) DESC, updated_at DESC LIMIT 1").bind(org).first();
export const graceEnds = sub => sub && sub.past_due_since ? new Date(Date.parse(sub.past_due_since) + GRACE_DAYS * DAY).toISOString() : null;
const live = sub => sub && isMonitorPlan(sub.product) && ['active', 'past_due', 'trialing'].includes(sub.status);

// issues every refresh that is due and missing for this subscription; returns how many were created
export async function reconcile(env, sub, at = now()) {
  if (!live(sub) || !sub.paid_from || !sub.paid_until) return 0;
  const due = periods(sub.product, sub.paid_from, sub.paid_until, sub.anchor || sub.paid_from).filter(p => p.from <= at);
  if (!due.length) return 0;
  const have = new Set((await env.DB.prepare("SELECT valid_from FROM entitlements WHERE org_id=? AND product='monitor' AND valid_from>=? AND valid_from<?").bind(sub.org_id, due[0].from, sub.paid_until).all()).results.map(r => r.valid_from));
  const missing = due.filter(p => !have.has(p.from)); if (!missing.length) return 0;
  const t = now();
  const res = await env.DB.batch(missing.map(p => env.DB.prepare("INSERT OR IGNORE INTO entitlements (id,org_id,order_id,product,uses_total,uses_left,valid_from,valid_until,status,created_at) VALUES (?,?,NULL,'monitor',1,1,?,?,?,?)")
    .bind(id('e_'), sub.org_id, p.from, p.until, 'active', t))); // usable while its period lasts (dates decide, as for every entitlement)
  return res.reduce((n, r) => n + ((r.meta && r.meta.changes) || 0), 0);
}
export async function reconcileOrg(env, org) { const s = await monitorOf(env, org); return s ? reconcile(env, s) : 0; }

// takes one usable refresh, atomically: the current period's, or during the grace period the last paid period's
export async function consumeMonitor(env, org) {
  const sub = await monitorOf(env, org), t = now(), ge = graceEnds(sub), inGrace = !!(ge && t < ge && sub.status !== 'cancelled');
  const lastPaidEnd = sub && sub.paid_until ? sub.paid_until : t;
  const row = await env.DB.prepare(`UPDATE entitlements SET uses_left=uses_left-1, status=CASE WHEN uses_left-1<=0 THEN 'used' ELSE status END
    WHERE id=(SELECT id FROM entitlements WHERE org_id=? AND product='monitor' AND status='active' AND uses_left>0 AND valid_from<=?
      AND (valid_until>? OR (?=1 AND valid_until>=?)) ORDER BY valid_until LIMIT 1) RETURNING id`)
    .bind(org, t, t, inGrace ? 1 : 0, new Date(Date.parse(lastPaidEnd) - DAY).toISOString()).first();
  return row ? row.id : null;
}

// what the customer and the owner see
export async function monitorState(env, org) {
  const sub = await monitorOf(env, org); if (!sub) return null;
  await reconcile(env, sub);
  const t = now(), ge = graceEnds(sub), inGrace = !!(ge && t < ge && sub.status !== 'cancelled');
  const ents = (await env.DB.prepare("SELECT id, valid_from, valid_until, uses_left, status FROM entitlements WHERE org_id=? AND product='monitor' ORDER BY valid_from DESC LIMIT 14").bind(org).all()).results;
  const cur = ents.find(e => e.valid_from <= t && e.valid_until > t) || (inGrace ? ents.find(e => e.valid_until >= sub.paid_until) : null);
  const per = sub.paid_from && sub.paid_until ? periods(sub.product, sub.paid_from, sub.paid_until, sub.anchor || sub.paid_from) : [];
  const next = per.find(p => p.from > t);
  return { id: sub.id, plan: sub.product, name: (CATALOG[sub.product] || {}).name || sub.product, status: sub.status, active: live(sub),
    paidFrom: sub.paid_from, paidUntil: sub.paid_until, renews: live(sub) && !sub.cancel_at_period_end, endsAt: sub.cancel_at_period_end ? sub.paid_until : null,
    pending: sub.pending_plan ? { plan: sub.pending_plan, name: (CATALOG[sub.pending_plan] || {}).name, from: sub.pending_from } : null,
    pastDue: sub.past_due_since ? { since: sub.past_due_since, graceEnds: ge, inGrace } : null,
    refresh: cur ? { available: cur.status === 'active' && cur.uses_left > 0, until: inGrace && cur.valid_until < t ? ge : cur.valid_until, used: cur.status === 'used' } : null,
    nextRefreshAt: next ? next.from : (sub.cancel_at_period_end ? null : sub.paid_until),
    periodsThisYear: sub.product === 'monitor-annual' ? per.length : null,
    issuedThisPaidPeriod: sub.paid_from ? ents.filter(e => e.valid_from >= sub.paid_from && e.valid_from < sub.paid_until).length : 0 };
}

// daily: issue due refreshes, and end subscriptions whose 14-day grace period has run out (Stripe is asked to cancel; the
// subscription is marked ended here at once, so nothing more is issued even if Stripe's own retry settings run longer)
export async function monitorDaily(env, { cancelAtStripe, at } = {}) {
  const t = at || now(), out = { issued: 0, ended: 0 };
  const subs = (await env.DB.prepare("SELECT * FROM subscriptions WHERE product IN ('monitor-monthly','monitor-annual') AND status IN ('active','past_due','trialing') ORDER BY updated_at LIMIT 20").all()).results;
  for (const s of subs) {
    const ge = graceEnds(s);
    if (ge && t >= ge) {
      if (cancelAtStripe) { try { await cancelAtStripe(s.id); } catch (e) { /* Stripe ends it by its own retry rules; ours already counts it as ended */ } }
      await env.DB.prepare("UPDATE subscriptions SET status='cancelled', updated_at=? WHERE id=?").bind(t, s.id).run(); out.ended++; s.status = 'cancelled';
      await audit(env, null, 'subscription.grace_ended', { org: s.org_id, detail: `${s.product}: unpaid ${GRACE_DAYS} days after ${s.past_due_since}` });
      const ms = (await env.DB.prepare('SELECT u.email, u.name FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.org_id=? AND u.disabled_at IS NULL').bind(s.org_id).all()).results;
      for (const m of ms) await sendMail(env, m.email, 'Subscription ended: SCIE Monitor', `Hello ${m.name},\n\nThe renewal payment for your SCIE Monitor subscription was not received within ${GRACE_DAYS} days, so the subscription has now ended and no further refreshes will be issued. Your reports stay in the portal for the period set out in the terms. You can subscribe again at any time under Billing.\n\nChain Genius Consulting`);
      continue;
    }
    out.issued += await reconcile(env, s, t);
  }
  return out;
}
