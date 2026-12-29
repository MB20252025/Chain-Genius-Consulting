// Retention, carried over from the approved Stage 2 rules:
//   data files: deleted 30 days after the report is released or the customer does not proceed (or earlier on request);
//   reports and the case record: kept 12 months after the customer's last service, then listed for the consultant to delete.
// A deletion is recorded only after every stored object has been removed. What may still exist elsewhere is stated.
import { resultsKey } from './results.js';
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
  const keys = fs.filter(f => f.r2_key).flatMap(f => (f.kind === 'report' ? [f.r2_key, resultsKey(f.r2_key)] : [f.r2_key])); // a report's results pages go with it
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
