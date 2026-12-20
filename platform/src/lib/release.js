// Releasing a report to the customer: one path for the consultant's Release button and for automatic release of a GREEN
// report. Re-checks the stored file against its SHA-256 first; supersedes an earlier release; emails the customer; starts the
// data-deletion clock on the first release.
import { now, sha256Hex, bad } from './util.js';
import { audit } from './audit.js';
import { sendMail } from './mail.js';
import { siteUrl } from './site.js';
import { setDataDeadline } from './retention.js';
import { paymentHold } from './payment-gate.js';
export async function releaseReport(env, ctx, c, f, { mode }) {
  if (f.report_status !== 'approved') throw bad('Approve this version before releasing it.');
  if (mode !== 'example' && await paymentHold(env, c)) throw bad('Payment for this assessment has not been recorded yet. Record the invoice as paid on this page, then release the report.');
  const obj = await env.FILES.get(f.r2_key); if (!obj) throw bad('The report file is missing from storage.');
  if (await sha256Hex(await obj.arrayBuffer()) !== f.sha256) throw bad('The stored file no longer matches the approved version. It has not been released.');
  const t = now();
  await env.DB.prepare("UPDATE files SET report_status='superseded' WHERE case_id=? AND kind='report' AND report_status='released' AND id<>?").bind(c.id, f.id).run();
  await env.DB.batch([env.DB.prepare("UPDATE files SET released_at=COALESCE(released_at,?), report_status='released', release_mode=? WHERE id=?").bind(t, mode, f.id),
    env.DB.prepare("UPDATE cases SET status='report-ready', status_note=NULL, hold_rules=NULL, released_at=COALESCE(released_at,?), updated_at=? WHERE id=?").bind(t, t, c.id),
    env.DB.prepare('UPDATE orgs SET last_service_at=? WHERE id=?').bind(t, c.org_id)]);
  if (!c.released_at) await setDataDeadline(env, c.id, t);
  await audit(env, ctx, mode === 'consultant' ? 'report.released' : 'report.released_automatically', { org: c.org_id, case: c.id, detail: f.name });
  const url = await siteUrl(env), ms = (await env.DB.prepare('SELECT u.email, u.name FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.org_id=? AND u.disabled_at IS NULL').bind(c.org_id).all()).results;
  const hc = c.package === 'health-check' && !c.example && f.version === 1 ? '\n\nYour Free Health Check is a short overview. If you would like the full picture, you can upgrade it to the SCIE Diagnostic from the assessment in your account: your files and matching are reused, so there is nothing to upload again. Your data is kept for 30 days after this report.' : '';
  if (mode !== 'example') for (const m of ms) await sendMail(env, m.email, `Your report is ready${hc && !/Health Check/i.test(c.title) ? ' (Free Health Check)' : ''}: ${c.title}`, `Hello ${m.name},\n\nYour report for "${c.title}" is ready${f.version > 1 ? ` (version ${f.version}, which replaces the earlier version)` : ''}. Sign in to read and download it:\n\n${url}/\n\n${c.released_at ? '' : 'As agreed, the data files you sent will be deleted 30 days from today. '}Your report stays available in your account.${hc}\n\nChain Genius Consulting`);
}
