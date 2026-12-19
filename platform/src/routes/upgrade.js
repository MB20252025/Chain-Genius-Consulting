// Upgrading a Free Health Check to a paid assessment (19 Dec 2026). The customer has seen the short Health Check; the
// Diagnostic analyses the same data in full. Upgrading starts a new Diagnostic assessment with COPIES of the Health Check's
// files and its matching, so nothing is uploaded or matched again; the customer reviews it and sends it, which is when payment
// is taken (or the showcase account's entitlement applies), exactly as for any Diagnostic. The Health Check itself is unchanged.
import { now, id, caseId as newCaseId, oneOf, bad, notFound, HttpError } from '../lib/util.js';
import { json, readJson } from '../lib/http.js';
import { requireCustomer } from '../lib/auth.js';
import { caseFor } from '../lib/access.js';
import { audit } from '../lib/audit.js';
import { hit } from '../lib/rate.js';
import { keyFor } from '../lib/files.js';
import { CATALOG } from '../lib/catalog.js';

export const UPGRADES = ['diagnostic-stock', 'diagnostic-manufacturing'];
async function copyObject(env, from, to) {
  if (env.FILES.copy) return env.FILES.copy(from, to);
  const o = await env.FILES.get(from); if (!o) return false; await env.FILES.put(to, await o.arrayBuffer(), { httpMetadata: o.httpMetadata }); return true;
}
// What the customer may do with a Health Check (shown in the portal)
export async function upgradeState(env, c) {
  if (c.package !== 'health-check' || c.example) return null;
  const done = await env.DB.prepare('SELECT id, status FROM cases WHERE upgraded_from=?').bind(c.id).first();
  if (done) return { state: 'upgraded', caseId: done.id };
  if (!c.released_at) return { state: 'not-yet' };
  if (c.data_deleted_at) return { state: 'data-deleted' };
  const n = (await env.DB.prepare("SELECT count(*) n FROM files WHERE case_id=? AND kind='data' AND deleted_at IS NULL AND r2_key IS NOT NULL").bind(c.id).first()).n;
  return n ? { state: 'available', keepUntil: c.delete_data_by || null } : { state: 'data-deleted' };
}
export function upgradeRoutes(r) {
  r.on('POST', '/api/cases/:id/upgrade', async (ctx, p) => {
    const u = requireCustomer(ctx), b = await readJson(ctx.req), c = await caseFor(ctx.env, u, p.id), D = ctx.env.DB;
    const pkg = oneOf(b.package, UPGRADES, 'Assessment');
    const st = await upgradeState(ctx.env, c);
    if (!st) throw bad('Only a Free Health Check can be upgraded.');
    if (st.state === 'upgraded') throw new HttpError(409, 'This Health Check has already been upgraded.', 'upgraded');
    if (st.state === 'not-yet') throw bad('Your Health Check is not finished yet. You can upgrade once you have received it.');
    if (st.state === 'data-deleted') throw bad('The Health Check\'s data has been deleted (30 days after the report). Start a new Diagnostic and upload your files again.');
    const pr = await D.prepare('SELECT available FROM prices WHERE product=?').bind(pkg).first(); if (pr && !pr.available) throw bad(`${CATALOG[pkg].name} is not offered at the moment.`);
    if (!await hit(ctx.env, 'case:' + c.org_id, 10, 86400)) throw new HttpError(429, 'Too many new assessments today. Please contact us.', 'rate');
    const files = (await D.prepare("SELECT * FROM files WHERE case_id=? AND kind='data' AND deleted_at IS NULL AND r2_key IS NOT NULL ORDER BY uploaded_at").bind(c.id).all()).results;
    const cid = newCaseId(), t = now(), title = `${CATALOG[pkg].name} (from your Health Check)`;
    await D.prepare("INSERT INTO cases (id,org_id,title,package,status,created_by,created_at,updated_at,upgraded_from) VALUES (?,?,?,?,'draft',?,?,?,?)").bind(cid, c.org_id, title, pkg, u.id, t, t, c.id).run();
    for (const f of files) { const fid = id('f_'), key = keyFor(c.org_id, cid, 'data', fid);
      if (!await copyObject(ctx.env, f.r2_key, key)) throw new Error('A file could not be copied.');
      await D.prepare("INSERT INTO files (id,case_id,org_id,kind,name,size,sha256,r2_key,content_type,source,uploaded_by,uploaded_at,check_status,check_note) VALUES (?,?,?,'data',?,?,?,?,?,'upload',?,?,?,?)")
        .bind(fid, cid, c.org_id, f.name, f.size, f.sha256, key, f.content_type, u.id, t, f.check_status || null, f.check_note || null).run(); }
    const m = await D.prepare('SELECT * FROM mappings WHERE case_id=?').bind(c.id).first();
    if (m) await D.prepare('INSERT INTO mappings (case_id,org_id,plan_json,result_json,updated_by,updated_at,status,signatures_json) VALUES (?,?,?,?,?,?,?,?)').bind(cid, c.org_id, m.plan_json, m.result_json, u.id, t, m.status, m.signatures_json).run();
    await audit(ctx.env, ctx, 'case.upgraded', { org: c.org_id, case: cid, detail: `from ${c.id} to ${pkg}; ${files.length} file(s) copied` });
    return json({ id: cid, files: files.length, matching: m ? m.status : null }, 201);
  });
}
