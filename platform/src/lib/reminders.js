// Customer reminders (owner brief 13 Dec 2026, section 4): one gentle email per unfinished step, so the consultant does not
// chase by hand. Daily with the retention sweep. Never for example assessments, closed cases or disabled users.
import { now } from './util.js';
import { sendMail } from './mail.js';
import { siteUrl } from './site.js';
const DAYS = 5, STEP_TEXT = {
  upload: (c, url) => `You started the assessment "${c.title}" but have not uploaded any files yet. The upload page lists exactly what to export from your system, with examples. If you are unsure what to send, reply to this email or send a message in the portal.\n\n${url}/`,
  submit: (c, url) => `Your files for "${c.title}" are uploaded, but the assessment has not been sent yet. Sign in, check the column matching (it usually takes a few minutes) and press Send.\n\n${url}/`,
  'more-data': (c, url) => `We are still waiting for the extra information we asked for on "${c.title}". Sign in to see what is needed, or reply if anything is unclear.\n\n${url}/` };
export async function remind(env, at) {
  const t = at || now(), cutoff = new Date(Date.parse(t) - DAYS * 864e5).toISOString(), url = await siteUrl(env), sent = [];
  const rows = (await env.DB.prepare("SELECT c.*, (SELECT count(*) FROM files f WHERE f.case_id=c.id AND f.kind IN ('data','link') AND f.deleted_at IS NULL) nfiles FROM cases c WHERE c.example IS NULL AND c.status IN ('draft','more-data') AND c.updated_at<?").bind(cutoff).all()).results;
  for (const c of rows) {
    const step = c.status === 'more-data' ? 'more-data' : c.nfiles ? 'submit' : 'upload';
    if (c.reminder_step === step && c.reminded_at && c.reminded_at > c.updated_at) continue; // one reminder per step
    const members = (await env.DB.prepare('SELECT u.email, u.name FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.org_id=? AND u.disabled_at IS NULL').bind(c.org_id).all()).results;
    for (const m of members) await sendMail(env, m.email, `Reminder: ${c.title}`, `Hello ${m.name},\n\n${STEP_TEXT[step](c, url)}\n\nChain Genius Consulting`);
    await env.DB.prepare('UPDATE cases SET reminded_at=?, reminder_step=? WHERE id=?').bind(t, step, c.id).run(); sent.push({ case: c.id, step });
  }
  return sent;
}
