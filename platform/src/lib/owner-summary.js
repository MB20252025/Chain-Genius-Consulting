// Weekly owner summary (28 Dec 2026): one email to the owner each Monday from the daily job, so the business can be followed without
// opening the owner area. Counts and sums of records only, real customers only (never the showcase or Test Centre business); the
// system lines say what needs looking at. Sent once per Monday (settings: owner_summary_last); nothing goes to customers.
import { sendMail } from './mail.js';

const gbp = p => '£' + ((p || 0) / 100).toFixed(2);

export async function ownerSummary(env, at = new Date(), { force = false } = {}) {
  if (!env.ADMIN_EMAIL) return { sent: false, reason: 'no owner address' };
  const day = at.toISOString().slice(0, 10), D = env.DB;
  if (!force && at.getUTCDay() !== 1) return { sent: false, reason: 'not Monday' };
  const last = await D.prepare("SELECT value FROM settings WHERE name='owner_summary_last'").first();
  if (last && last.value === day) return { sent: false, reason: 'already sent today' };
  const since = new Date(at.getTime() - 7 * 864e5).toISOString(), one = async (sql, ...b) => (await D.prepare(sql).bind(...b).first()) || {};
  const newOrgs = (await one("SELECT count(*) n FROM orgs g WHERE g.created_at>? AND g.showcase=0 AND g.test=0 AND g.demo IS NULL", since)).n || 0;
  const hcSent = (await one("SELECT count(*) n FROM cases c JOIN orgs g ON g.id=c.org_id WHERE c.package='health-check' AND c.submitted_at>? AND c.example IS NULL AND g.showcase=0 AND g.test=0 AND g.demo IS NULL", since)).n || 0;
  const paidSent = (await one("SELECT count(*) n FROM cases c JOIN orgs g ON g.id=c.org_id WHERE c.package<>'health-check' AND c.submitted_at>? AND c.example IS NULL AND g.showcase=0 AND g.test=0 AND g.demo IS NULL", since)).n || 0;
  const released = (await one("SELECT count(*) n FROM cases c JOIN orgs g ON g.id=c.org_id WHERE c.released_at>? AND c.example IS NULL AND g.showcase=0 AND g.test=0 AND g.demo IS NULL", since)).n || 0;
  const sales = await one("SELECT count(*) n, sum(COALESCE(o.amount_pence,0)) pence FROM orders o JOIN orgs g ON g.id=o.org_id WHERE o.paid_at>? AND o.status IN ('paid','refunded') AND o.test=0 AND g.showcase=0 AND g.test=0 AND g.demo IS NULL AND NOT (o.provider='manual' AND COALESCE(o.amount_pence,0)=0)", since);
  const refunds = await one("SELECT count(*) n, sum(COALESCE(o.refunded_pence,0)) pence FROM orders o JOIN orgs g ON g.id=o.org_id WHERE o.refunded_pence>0 AND o.updated_at>? AND o.test=0 AND g.showcase=0 AND g.test=0 AND g.demo IS NULL", since);
  const failed = (await one("SELECT count(*) n FROM orders o JOIN orgs g ON g.id=o.org_id WHERE o.status='failed' AND o.created_at>? AND o.test=0 AND g.showcase=0 AND g.test=0 AND g.demo IS NULL", since)).n || 0;
  const monitor = (await one("SELECT count(*) n FROM subscriptions s JOIN orgs g ON g.id=s.org_id WHERE s.status='active' AND s.product IN ('monitor-monthly','monitor-annual') AND g.showcase=0 AND g.test=0 AND g.demo IS NULL")).n || 0;
  const outstanding = (await D.prepare("SELECT c.id, g.name, c.submitted_at FROM cases c JOIN orgs g ON g.id=c.org_id WHERE c.submitted_at IS NOT NULL AND c.released_at IS NULL AND c.status NOT IN ('closed','draft') AND c.example IS NULL AND g.showcase=0 AND g.test=0 AND g.demo IS NULL ORDER BY c.submitted_at LIMIT 10").all()).results;
  const errors = (await D.prepare('SELECT route, count(*) n FROM errors WHERE at>? GROUP BY route ORDER BY n DESC LIMIT 3').bind(since).all()).results;
  const builds = (await one("SELECT count(*) n FROM render_jobs WHERE status='failed' AND finished_at>?", since)).n || 0;
  const mailFail = (await one('SELECT count(*) n FROM outbox WHERE sent_at IS NULL AND error IS NOT NULL AND created_at>?', since)).n || 0;
  const beat = await D.prepare("SELECT at FROM heartbeats WHERE name='reports'").first();
  const stale = !beat || at.getTime() - Date.parse(beat.at) > 60 * 60000;
  const age = s => Math.max(0, Math.round((at.getTime() - Date.parse(s)) / 864e5));
  // week-on-week (28 Dec 2026): the same counts for the 7 days before, report turnaround, Monitor starts and cancellations
  const prevSince = new Date(at.getTime() - 14 * 864e5).toISOString();
  const cnt = async (sql, a1, a2) => ((await D.prepare(sql).bind(a1, a2).first()) || {}).n || 0;
  const prev = {
    newOrgs: await cnt("SELECT count(*) n FROM orgs g WHERE g.created_at>? AND g.created_at<=? AND g.showcase=0 AND g.test=0 AND g.demo IS NULL", prevSince, since),
    hcSent: await cnt("SELECT count(*) n FROM cases c JOIN orgs g ON g.id=c.org_id WHERE c.package='health-check' AND c.submitted_at>? AND c.submitted_at<=? AND c.example IS NULL AND g.showcase=0 AND g.test=0 AND g.demo IS NULL", prevSince, since),
    sales: await cnt("SELECT count(*) n FROM orders o JOIN orgs g ON g.id=o.org_id WHERE o.paid_at>? AND o.paid_at<=? AND o.status IN ('paid','refunded') AND o.test=0 AND g.showcase=0 AND g.test=0 AND g.demo IS NULL AND NOT (o.provider='manual' AND COALESCE(o.amount_pence,0)=0)", prevSince, since) };
  const tt = (await D.prepare("SELECT c.submitted_at s, f.released_at r FROM files f JOIN cases c ON c.id=f.case_id JOIN orgs g ON g.id=c.org_id WHERE f.kind='report' AND f.released_at>? AND c.submitted_at IS NOT NULL AND c.example IS NULL AND g.showcase=0 AND g.test=0 AND g.demo IS NULL").bind(since).all()).results
    .map(x => (Date.parse(x.r) - Date.parse(x.s)) / 36e5).filter(h => h >= 0).sort((a, b) => a - b);
  const medH = tt.length ? tt[Math.floor((tt.length - 1) / 2)] : null;
  const monStart = ((await D.prepare("SELECT count(*) n FROM orders o JOIN orgs g ON g.id=o.org_id WHERE o.product IN ('monitor-monthly','monitor-annual') AND o.provider_session IS NOT NULL AND o.paid_at>? AND o.test=0 AND g.showcase=0 AND g.test=0 AND g.demo IS NULL").bind(since).first()) || {}).n || 0;
  const monEnd = ((await D.prepare("SELECT count(*) n FROM subscriptions s JOIN orgs g ON g.id=s.org_id WHERE s.product IN ('monitor-monthly','monitor-annual') AND s.status IN ('canceled','cancelled') AND s.updated_at>? AND g.showcase=0 AND g.test=0 AND g.demo IS NULL").bind(since).first()) || {}).n || 0;
  const vs = (now, before) => ` (week before: ${before})`;
  const attention = [
    outstanding.length ? `${outstanding.length} report(s) sent but not released; oldest ${age(outstanding[0].submitted_at)} day(s): ${outstanding.slice(0, 5).map(c => `${c.id} (${c.name})`).join(', ')}` : '',
    failed ? `${failed} failed payment(s) this week` : '',
    builds ? `${builds} report build(s) failed this week (owner area, Work)` : '',
    mailFail ? `${mailFail} email(s) not delivered this week (owner area, System)` : '',
    errors.length ? `Server errors this week: ${errors.map(e => `${e.route || 'unknown'} x${e.n}`).join(', ')}` : '',
    stale ? 'Scheduled report builds have not run in the last hour (owner area, System)' : ''].filter(Boolean);
  const body = `Weekly summary for the 7 days to ${day}. Real customers only: the showcase and Test Centre businesses are not counted.

Customers
- New businesses: ${newOrgs}${vs(newOrgs, prev.newOrgs)}
- Free Health Checks sent: ${hcSent}${vs(hcSent, prev.hcSent)}
- Paid assessments sent: ${paidSent}
- Reports released: ${released}${medH != null ? ` (median ${medH < 48 ? Math.round(medH) + ' hours' : Math.round(medH / 24) + ' days'} from sending to release)` : ''}

Money
- Payments taken: ${sales.n || 0} (${gbp(sales.pence)})${vs(sales.n || 0, prev.sales)}
- Refunds: ${refunds.n || 0} (${gbp(refunds.pence)})
- Active SCIE Monitor subscriptions: ${monitor} (${monStart} started, ${monEnd} ended this week)

${attention.length ? 'Needs your attention\n' + attention.map(a => '- ' + a).join('\n') : 'Nothing needs your attention.'}

Full figures: owner area, Business.`;
  await sendMail(env, env.ADMIN_EMAIL, `Chain Genius weekly summary: ${sales.n || 0} payment(s), ${attention.length ? attention.length + ' item(s) to look at' : 'nothing to look at'}`, body);
  await D.prepare("INSERT INTO settings (name,value,updated_at) VALUES ('owner_summary_last',?,?) ON CONFLICT(name) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at").bind(day, at.toISOString()).run();
  return { sent: true, attention: attention.length };
}
