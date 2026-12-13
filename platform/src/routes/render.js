// The report renderer's read-only access to ONE case (see lib/render-jobs.js). Authorised only by a running job's token in the
// X-CG-Render header: never by a session, never in a URL. It can list and read that case's data files and matching, nothing else.
import { json } from '../lib/http.js';
import { notFound, HttpError } from '../lib/util.js';
import { download } from '../lib/files.js';
import { jobFromToken } from '../lib/render-jobs.js';

async function job(ctx) { const j = await jobFromToken(ctx.env, ctx.req.headers.get('X-CG-Render')); if (!j) throw new HttpError(401, 'Not authorised.', 'render_token'); return j; }
export function renderRoutes(r) {
  r.on('GET', '/api/render/job', async ctx => {
    const j = await job(ctx), c = await ctx.env.DB.prepare('SELECT id,title,package,example FROM cases WHERE id=?').bind(j.case_id).first();
    const files = (await ctx.env.DB.prepare("SELECT id,name FROM files WHERE case_id=? AND kind='data' AND deleted_at IS NULL AND r2_key IS NOT NULL ORDER BY uploaded_at").bind(j.case_id).all()).results;
    const m = await ctx.env.DB.prepare('SELECT plan_json,result_json,status FROM mappings WHERE case_id=?').bind(j.case_id).first();
    return json({ case: c, files, mapping: m ? { plan: JSON.parse(m.plan_json), result: m.result_json ? JSON.parse(m.result_json) : null, status: m.status } : null });
  });
  r.on('GET', '/api/render/file/:fid', async (ctx, p) => {
    const j = await job(ctx), f = await ctx.env.DB.prepare("SELECT * FROM files WHERE id=? AND case_id=? AND kind='data' AND deleted_at IS NULL").bind(p.fid, j.case_id).first();
    if (!f || !f.r2_key) throw notFound('File not found.'); const o = await ctx.env.FILES.get(f.r2_key); if (!o) throw notFound('File not found.');
    return download(o, f.name, f.content_type);
  });
}
