// Customer separation. Every customer route reaches data only through these functions. A case or file outside the
// user's organisations is reported as "not found", so its existence is not revealed.
import { notFound } from './util.js';
export async function orgIdsOf(env, user) {
  if (user.role === 'admin') return null; // admins: every organisation
  const r = await env.DB.prepare('SELECT org_id FROM memberships WHERE user_id=?').bind(user.id).all(); return r.results.map(x => x.org_id);
}
export async function caseFor(env, user, id) {
  const c = await env.DB.prepare('SELECT * FROM cases WHERE id=?').bind(id).first(); if (!c) throw notFound('Assessment not found.');
  if (user.role === 'admin') return c;
  const m = await env.DB.prepare('SELECT 1 FROM memberships WHERE user_id=? AND org_id=?').bind(user.id, c.org_id).first();
  if (!m) throw notFound('Assessment not found.'); return c;
}
export async function fileFor(env, user, caseRow, fileId) {
  const f = await env.DB.prepare('SELECT * FROM files WHERE id=? AND case_id=?').bind(fileId, caseRow.id).first(); if (!f) throw notFound('File not found.');
  if (user.role !== 'admin' && f.kind === 'report' && !f.released_at) throw notFound('File not found.');
  return f;
}
