// Retention, carried over from the approved Stage 2 rules:
//   data files: deleted 30 days after the report is released or the customer does not proceed (or earlier on request);
//   reports and the case record: kept 12 months after the customer's last service, then listed for the consultant to delete.
// A deletion is recorded only after every stored object has been removed. What may still exist elsewhere is stated.
import { resultsKeys } from './results.js';
import { id, now, addDays } from './util.js';

export const DATA_DAYS = 30, RECORD_DAYS = 365;
export const REMAINING_NOTE = 'No other copies are held by the platform, except the database\'s point-in-time recovery, which can restore ' +
  'deleted files, including their contents, for up to 7 days, and our encrypted backups (monthly and before major updates), which can ' +
  'hold them for up to 90 days. Copies downloaded to a computer are listed below and must be deleted there.';

export async function setDataDeadline(env, caseId, from = now()) {
  await env.DB.prepare('UPDATE cases SET delete_data_by=? WHERE id=? AND data_deleted_at IS NULL').bind(addDays(from, DATA_DAYS), caseId).run();
}
async function downloadsOf(env, caseId) {
  const r = await env.DB.prepare("SELECT at, user_id, detail FROM audit WHERE case_id=? AND action='file.download' ORDER BY id").bind(caseId).all();
  return r.results;
}
// kinds: ['data','link'] for data files; add 'report' to remove everything
export async function deleteCaseFiles(env, caseRow, { by, reason, kinds = ['data', 'link'] }) {
  const ph = kinds.map(() => '?').join(',');
  const fs = (await env.DB.prepare(`SELECT * FROM files WHERE case_id=? AND deleted_at IS NULL AND kind IN (${ph})`).bind(caseRow.id, ...kinds).all()).results;
  const keys = fs.filter(f => f.r2_key).flatMap(f => (f.kind === 'report' ? [f.r2_key, ...resultsKeys(f.r2_key)] : [f.r2_key])); // a report's results pages (every area) go with it
  for (let i = 0; i < keys.length; i += 1000) await env.FILES.delete(keys.slice(i, i + 1000));
  for (const k of keys) if (await env.FILES.head(k)) throw new Error('Storage still holds ' + k + '; deletion not recorded.');
  const t = now();
  for (const f of fs) await env.DB.prepare('UPDATE files SET deleted_at=?, deleted_reason=?, profile_json=NULL, source_url=NULL WHERE id=?').bind(t, reason, f.id).run();
  if (kinds.includes('data')) {
    await env.DB.prepare('DELETE FROM mappings WHERE case_id=?').bind(caseRow.id).run();
    await env.DB.prepare('UPDATE cases SET data_deleted_at=? WHERE id=?').bind(t, caseRow.id).run();
  }
  const downloads = await downloadsOf(env, caseRow.id);
  const rec = { id: id('d_'), objects: fs.map(f => ({ file: f.id, name: f.name, kind: f.kind, size: f.size, sha256: f.sha256 })), downloads };
  await env.DB.prepare('INSERT INTO deletions (id,org_id,case_id,at,by,reason,objects_json,remaining) VALUES (?,?,?,?,?,?,?,?)')
    .bind(rec.id, caseRow.org_id, caseRow.id, t, by, reason, JSON.stringify(rec), REMAINING_NOTE).run();
  await env.DB.prepare('INSERT INTO audit (at,user_id,org_id,case_id,action,detail) VALUES (?,?,?,?,?,?)')
    .bind(t, by === 'system' ? null : by, caseRow.org_id, caseRow.id, 'case.files.deleted', JSON.stringify({ reason, count: fs.length, kinds })).run();
  return rec;
}
export async function sweep(env, at = now()) {
  const due = (await env.DB.prepare('SELECT * FROM cases WHERE delete_data_by IS NOT NULL AND delete_data_by<=? AND data_deleted_at IS NULL AND hold_reason IS NULL').bind(at).all()).results;
  const done = [];
  for (const c of due) done.push((await deleteCaseFiles(env, c, { by: 'system', reason: 'Retention: 30 days after the report was released or the customer did not proceed' })).id);
  const real = now(); // housekeeping always uses the real time, even when a test runs the sweep "as if" later
  await env.DB.prepare('DELETE FROM sessions WHERE expires_at<?').bind(real).run();
  await env.DB.prepare('DELETE FROM one_time_tokens WHERE expires_at<?').bind(addDays(real, -30)).run();
  return { deleted: done.length };
}
export async function dueList(env, at = now()) {
  const soon = addDays(at, 7);
  const data = (await env.DB.prepare('SELECT c.id, c.title, c.delete_data_by, c.hold_reason, o.name org FROM cases c JOIN orgs o ON o.id=c.org_id WHERE c.delete_data_by IS NOT NULL AND c.data_deleted_at IS NULL AND (c.delete_data_by<=? OR c.hold_reason IS NOT NULL) ORDER BY c.delete_data_by').bind(soon).all()).results;
  const records = (await env.DB.prepare("SELECT o.id, o.name, o.last_service_at FROM orgs o WHERE o.last_service_at IS NOT NULL AND o.last_service_at<=? AND EXISTS (SELECT 1 FROM files f WHERE f.org_id=o.id AND f.deleted_at IS NULL)").bind(addDays(at, -RECORD_DAYS)).all()).results;
  return { data, records };
}

// Reports and results are kept 12 months after the business's last service, then listed for the consultant to delete (30 Dec
// 2026, owner approval: the agreed period, made visible). keptUntil: the date shown on every report; the reminder: one email
// 30 days before, recorded in the audit log against that service date, so a later service (which moves the date) gets a new one.
export const keptUntil = lastServiceAt => (lastServiceAt ? addDays(lastServiceAt, RECORD_DAYS) : null);
export const REMIND_DAYS = 30;
export async function retentionReminders(env, at = now(), { sendMail, siteUrl, audit }) {
  const from = addDays(at, -RECORD_DAYS), to = addDays(at, -(RECORD_DAYS - REMIND_DAYS)), sent = [];
  const orgs = (await env.DB.prepare("SELECT o.id, o.name, o.last_service_at FROM orgs o WHERE o.last_service_at IS NOT NULL AND o.last_service_at>? AND o.last_service_at<=? AND o.demo IS NULL AND EXISTS (SELECT 1 FROM files f WHERE f.org_id=o.id AND f.kind='report' AND f.released_at IS NOT NULL AND f.deleted_at IS NULL)").bind(from, to).all()).results;
  const url = await siteUrl(env);
  for (const o of orgs) {
    const seen = await env.DB.prepare("SELECT 1 FROM audit WHERE org_id=? AND action='retention.reminder' AND detail=?").bind(o.id, o.last_service_at).first(); if (seen) continue;
    const until = keptUntil(o.last_service_at), d = new Date(until).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const members = (await env.DB.prepare('SELECT u.email, u.name FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.org_id=? AND u.disabled_at IS NULL').bind(o.id).all()).results;
    for (const m of members) await sendMail(env, m.email, 'Your SCIE reports are kept until ' + d, `Hello ${m.name},\n\nYour reports and results pages are kept for 12 months after your last service, so they are due to be deleted after ${d}. To keep a copy, sign in before then and download each PDF report and its full results (Excel) from the report's results pages. Any new assessment or SCIE Monitor refresh before that date keeps them for a further 12 months.\n\n${url}/portal.html\n\nChain Genius Consulting`);
    await audit(env, null, 'retention.reminder', { org: o.id, detail: o.last_service_at }); sent.push(o.id);
  }
  return sent;
}
