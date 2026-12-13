import { now } from './util.js';
export async function audit(env, ctx, action, { org = null, case: caseId = null, detail = null } = {}) {
  await env.DB.prepare('INSERT INTO audit (at,user_id,org_id,case_id,action,detail,ip) VALUES (?,?,?,?,?,?,?)')
    .bind(now(), ctx && ctx.user ? ctx.user.id : null, org, caseId, action, detail == null ? null : (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 2000), (ctx && ctx.ip) || null).run(); // ctx null: the platform itself (scheduled work)
}
