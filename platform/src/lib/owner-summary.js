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
  const newOrgs = (await one("SELECT count(*) n FROM orgs g WHERE g.created_at>? AND g.showcase=0 AND g.test=0", since)).n || 0;
  const hcSent = (await one("SELECT count(*) n FROM cases c JOIN orgs g ON g.id=c.org_id WHERE c.package='health-check' AND c.submitted_at>? AND c.example IS NULL AND g.showcase=0 AND g.test=0", since)).n || 0;
  const paidSent = (await one("SELECT count(*) n FROM cases c JOIN orgs g ON g.id=c.org_id WHERE c.package<>'health-check' AND c.submitted_at>? AND c.example IS NULL AND g.showcase=0 AND g.test=0", since)).n || 0;
  const released = (await one("SELECT count(*) n FROM cases c JOIN orgs g ON g.id=c.org_id WHERE c.released_at>? AND c.example IS NULL AND g.showcase=0 AND g.test=0", since)).n || 0;
  const sales = await one("SELECT count(*) n, sum(COALESCE(o.amount_pence,0)) pence FROM orders o JOIN orgs g ON g.id=o.org_id WHERE o.paid_at>? AND o.status IN ('paid','refunded') AND o.test=0 AND g.showcase=0 AND g.test=0 AND NOT (o.provider='manual' AND COALESCE(o.amount_pence,0)=0)", since);
  const refunds = await one("SELECT count(*) n, sum(COALESCE(o.refunded_pence,0)) pence FROM orders o JOIN orgs g ON g.id=o.org_id WHERE o.refunded_pence>0 AND o.updated_at>? AND o.test=0 AND g.showcase=0 AND g.test=0", since);
  const failed = (await one("SELECT count(*) n FROM orders o JOIN orgs g ON g.id=o.org_id WHERE o.status='failed' AND o.created_at>? AND o.test=0 AND g.showcase=0 AND g.test=0", since)).n || 0;
  const monitor = (await one("SELECT count(*) n FROM subscriptions s JOIN orgs g ON g.id=s.org_id WHERE s.status='active' AND s.product IN ('monitor-monthly','monitor-annual') AND g.showcase=0 AND g.test=0")).n || 0;
  const outstanding = (await D.prepare("SELECT c.id, g.name, c.submitted_at FROM cases c JOIN orgs g ON g.id=c.org_id WHERE c.submitted_at IS NOT NULL AND c.released_at IS NULL AND c.status NOT IN ('closed','draft') AND c.example IS NULL AND g.showcase=0 AND g.test=0 ORDER BY c.submitted_at LIMIT 10").all()).results;
  const errors = (await D.prepare('SELECT route, count(*) n FROM errors WHERE at>? GROUP BY route ORDER BY n DESC LIMIT 3').bind(since).all()).results;
  const builds = (await one("SELECT count(*) n FROM render_jobs WHERE status='failed' AND finished_at>?", since)).n || 0;
  const mailFail = (await one('SELECT count(*) n FROM outbox WHERE sent_at IS NULL AND error IS NOT NULL AND created_at>?', since)).n || 0;
  const beat = await D.prepare("SELECT at FROM heartbeats WHERE name='reports'").first();
  const stale = !beat || at.getTime() - Date.parse(beat.at) > 60 * 60000;
  const age = s => Math.max(0, Math.round((at.getTime() - Date.parse(s)) / 864e5));
  const attention = [
    outstanding.length ? `${outstanding.length} report(s) sent but not released; oldest ${age(outstanding[0].submitted_at)} day(s): ${outstanding.slice(0, 5).map(c => `${c.id} (${c.name})`).join(', ')}` : '',
    failed ? `${failed} failed payment(s) this week` : '',
    builds ? `${builds} report build(s) failed this week (owner area, Work)` : '',
    mailFail ? `${mailFail} email(s) not delivered this week (owner area, System)` : '',
    errors.length ? `Server errors this week: ${errors.map(e => `${e.route || 'unknown'} x${e.n}`).join(', ')}` : '',
    stale ? 'Scheduled report builds have not run in the last hour (owner area, System)' : ''].filter(Boolean);
  const body = `Weekly summary for the 7 days to ${day}. Real customers only: the showcase and Test Centre businesses are not counted.

Customers
- New businesses: ${newOrgs}
- Free Health Checks sent: ${hcSent}
- Paid assessments sent: ${paidSent}
- Reports released: ${released}

Money
- Payments taken: ${sales.n || 0} (${gbp(sales.pence)})
- Refunds: ${refunds.n || 0} (${gbp(refunds.pence)})
- Active SCIE Monitor subscriptions: ${monitor}

${attention.length ? 'Needs your attention\n' + attention.map(a => '- ' + a).join('\n') : 'Nothing needs your attention.'}

Full figures: owner area, Business.`;
  await sendMail(env, env.ADMIN_EMAIL, `Chain Genius weekly summary: ${sales.n || 0} payment(s), ${attention.length ? attention.length + ' item(s) to look at' : 'nothing to look at'}`, body);
  await D.prepare("INSERT INTO settings (name,value,updated_at) VALUES ('owner_summary_last',?,?) ON CONFLICT(name) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at").bind(day, at.toISOString()).run();
  return { sent: true, attention: attention.length };
}
