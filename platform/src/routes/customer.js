import { now, id, caseId as newCaseId, str, oneOf, bad, forbidden, notFound, HttpError, PACKAGES } from '../lib/util.js';
import { json, readJson } from '../lib/http.js';
import { requireCustomer, requireUser, requireAdmin } from '../lib/auth.js';
import { orgIdsOf, caseFor, fileFor } from '../lib/access.js';
import { audit } from '../lib/audit.js';
import { hit } from '../lib/rate.js';
import { sniff, maxBytes, cleanName, keyFor, store, download } from '../lib/files.js';
import { parseLink, fetchShared } from '../lib/links.js';
import { sendMail } from '../lib/mail.js';
import { TERMS_VERSION } from './auth.js';

const OPEN_FOR_FILES = ['draft', 'submitted', 'checking', 'more-data'];
export const VISIBLE_EVENTS = ['case.created', 'case.submitted', 'file.uploaded', 'link.added', 'link.fetched', 'file.removed', 'mapping.saved',
  'case.status', 'report.released', 'case.files.deleted', 'request.created', 'request.answered'];

function readyToSend(u) {
  if (!u.email_verified_at) throw forbidden('Please confirm your email address first. We sent you a link when you registered.');
  if (u.terms_version !== TERMS_VERSION) throw forbidden('Please read and accept the engagement terms and data-handling statement first.');
}
const fileOut = f => ({ id: f.id, kind: f.kind, name: f.name, size: f.size, source: f.source, linkStatus: f.link_status, linkNote: f.link_note,
  uploadedAt: f.uploaded_at, releasedAt: f.released_at, deletedAt: f.deleted_at, profile: f.profile_json ? JSON.parse(f.profile_json) : null });
export const caseOut = c => ({ id: c.id, orgId: c.org_id, title: c.title, package: c.package, packageName: PACKAGES[c.package] || c.package,
  status: c.status, statusNote: c.status_note, createdAt: c.created_at, updatedAt: c.updated_at, submittedAt: c.submitted_at,
  releasedAt: c.released_at, closedAt: c.closed_at, deleteDataBy: c.delete_data_by, dataDeletedAt: c.data_deleted_at });

async function touch(env, c) { await env.DB.prepare('UPDATE cases SET updated_at=? WHERE id=?').bind(now(), c.id).run(); }
async function notifyConsultant(ctx, subject, body) { if (ctx.env.ADMIN_EMAIL) await sendMail(ctx.env, ctx.env.ADMIN_EMAIL, subject, body); }

export async function caseDetail(env, user, c) {
  const isAdmin = user.role === 'admin';
  const files = (await env.DB.prepare('SELECT * FROM files WHERE case_id=? ORDER BY uploaded_at').bind(c.id).all()).results
    .filter(f => isAdmin || f.kind !== 'report' || f.released_at).map(fileOut);
  const m = await env.DB.prepare('SELECT plan_json, result_json, updated_at FROM mappings WHERE case_id=?').bind(c.id).first();
  const reqs = (await env.DB.prepare('SELECT * FROM requests WHERE case_id=? ORDER BY created_at DESC').bind(c.id).all()).results;
  const ev = (await env.DB.prepare('SELECT at, action, detail FROM audit WHERE case_id=? ORDER BY id').bind(c.id).all()).results
    .filter(e => isAdmin || VISIBLE_EVENTS.includes(e.action));
  return { case: caseOut(c), files, mapping: m ? { plan: JSON.parse(m.plan_json), result: m.result_json ? JSON.parse(m.result_json) : null, updatedAt: m.updated_at } : null,
    requests: reqs.map(q => ({ id: q.id, type: q.type, message: q.message, status: q.status, response: q.response, createdAt: q.created_at, answeredAt: q.answered_at })),
    timeline: ev.map(e => ({ at: e.at, action: e.action, detail: e.action === 'file.download' || isAdmin ? e.detail : (e.action === 'case.status' ? e.detail : null) })) };
}

export function customerRoutes(r) {
  r.on('GET', '/api/cases', async ctx => {
    const u = requireCustomer(ctx), orgs = await orgIdsOf(ctx.env, u); if (!orgs.length) return json({ cases: [] });
    const rows = (await ctx.env.DB.prepare(`SELECT * FROM cases WHERE org_id IN (${orgs.map(() => '?').join(',')}) ORDER BY created_at DESC`).bind(...orgs).all()).results;
    return json({ cases: rows.map(caseOut) });
  });
  r.on('POST', '/api/cases', async ctx => {
    const u = requireCustomer(ctx), b = await readJson(ctx.req), orgs = await orgIdsOf(ctx.env, u);
    const orgId = b.orgId || orgs[0]; if (!orgs.includes(orgId)) throw notFound('Business not found.');
    const pkg = oneOf(b.package, Object.keys(PACKAGES), 'Package'), title = str(b.title || PACKAGES[pkg], 'Title', { max: 120 });
    if (!await hit(ctx.env, 'case:' + orgId, 10, 86400)) throw new HttpError(429, 'Too many new assessments today. Please contact us.', 'rate');
    const cid = newCaseId(), t = now();
    await ctx.env.DB.prepare("INSERT INTO cases (id,org_id,title,package,status,created_by,created_at,updated_at) VALUES (?,?,?,?,'draft',?,?,?)").bind(cid, orgId, title, pkg, u.id, t, t).run();
    await audit(ctx.env, ctx, 'case.created', { org: orgId, case: cid, detail: pkg }); return json({ id: cid }, 201);
  });
  r.on('GET', '/api/cases/:id', async (ctx, p) => { const u = requireCustomer(ctx); return json(await caseDetail(ctx.env, u, await caseFor(ctx.env, u, p.id))); });

  r.on('POST', '/api/cases/:id/files', async (ctx, p) => {
    const u = requireCustomer(ctx); readyToSend(u); const c = await caseFor(ctx.env, u, p.id);
    if (!OPEN_FOR_FILES.includes(c.status)) throw bad('This assessment is no longer accepting files. Send a message if you need to add something.');
    if (!await hit(ctx.env, 'up:' + u.id, 60, 3600)) throw new HttpError(429, 'Too many uploads. Please wait a while.', 'rate');
    const name = cleanName(new URL(ctx.req.url).searchParams.get('name')), lim = maxBytes(ctx.env);
    if ((+ctx.req.headers.get('Content-Length') || 0) > lim) throw new HttpError(413, `Files can be up to ${lim / 1048576} MB.`, 'too_large');
    const buf = await ctx.req.arrayBuffer(); if (buf.byteLength > lim) throw new HttpError(413, `Files can be up to ${lim / 1048576} MB.`, 'too_large');
    const kind = sniff(buf, name), fid = id('f_'), key = keyFor(c.org_id, c.id, 'data', fid), sha = await store(ctx.env, key, buf, kind.contentType);
    const dup = await ctx.env.DB.prepare('SELECT name FROM files WHERE case_id=? AND sha256=? AND deleted_at IS NULL').bind(c.id, sha).first();
    await ctx.env.DB.prepare("INSERT INTO files (id,case_id,org_id,kind,name,size,sha256,r2_key,content_type,source,uploaded_by,uploaded_at) VALUES (?,?,?,'data',?,?,?,?,?,'upload',?,?)")
      .bind(fid, c.id, c.org_id, name, buf.byteLength, sha, key, kind.contentType, u.id, now()).run();
    await touch(ctx.env, c); await audit(ctx.env, ctx, 'file.uploaded', { org: c.org_id, case: c.id, detail: { name, size: buf.byteLength } });
    return json({ id: fid, name, size: buf.byteLength, type: kind.type, duplicateOf: dup ? dup.name : null }, 201);
  });

  r.on('POST', '/api/cases/:id/links', async (ctx, p) => {
    const u = requireCustomer(ctx); readyToSend(u); const c = await caseFor(ctx.env, u, p.id);
    if (!OPEN_FOR_FILES.includes(c.status)) throw bad('This assessment is no longer accepting files.');
    if (!await hit(ctx.env, 'link:' + u.id, 20, 3600)) throw new HttpError(429, 'Too many links. Please wait a while.', 'rate');
    const link = parseLink((await readJson(ctx.req)).url), fid = id('f_'), t = now();
    const res = await fetchShared(link, maxBytes(ctx.env), fetch);
    let out = { id: fid, provider: link.provider };
    if (res.ok) {
      let kind; try { kind = sniff(res.buf, res.name); } catch (e) { res.ok = false; res.status = 'failed'; res.note = e.message; }
      if (res.ok) { const name = cleanName(res.name), key = keyFor(c.org_id, c.id, 'data', fid), sha = await store(ctx.env, key, res.buf, kind.contentType);
        await ctx.env.DB.prepare("INSERT INTO files (id,case_id,org_id,kind,name,size,sha256,r2_key,content_type,source,source_url,link_status,uploaded_by,uploaded_at) VALUES (?,?,?,'data',?,?,?,?,?,?,?,'fetched',?,?)")
          .bind(fid, c.id, c.org_id, name, res.buf.byteLength, sha, key, kind.contentType, link.provider, link.url, u.id, t).run();
        await audit(ctx.env, ctx, 'link.fetched', { org: c.org_id, case: c.id, detail: { name, provider: link.provider } });
        out = { ...out, fetched: true, name, size: res.buf.byteLength }; }
    }
    if (!res.ok) {
      await ctx.env.DB.prepare("INSERT INTO files (id,case_id,org_id,kind,name,source,source_url,link_status,link_note,uploaded_by,uploaded_at) VALUES (?,?,?,'link',?,?,?,?,?,?,?)")
        .bind(fid, c.id, c.org_id, 'Shared link (' + link.provider + ')', link.provider, link.url, res.status, res.note, u.id, t).run();
      await audit(ctx.env, ctx, 'link.added', { org: c.org_id, case: c.id, detail: { provider: link.provider, status: res.status } });
      out = { ...out, fetched: false, status: res.status, note: res.note };
    }
    await touch(ctx.env, c); return json(out, 201);
  });

  r.on('POST', '/api/cases/:id/files/:fid/profile', async (ctx, p) => {
    const u = requireCustomer(ctx), c = await caseFor(ctx.env, u, p.id), f = await fileFor(ctx.env, u, c, p.fid);
    if (f.kind !== 'data' || f.deleted_at) throw notFound('File not found.');
    const b = await readJson(ctx.req, 256 * 1024); if (!b.profile || typeof b.profile !== 'object') throw bad('Profile missing.');
    await ctx.env.DB.prepare('UPDATE files SET profile_json=? WHERE id=?').bind(JSON.stringify(b.profile), f.id).run(); return json({ ok: true });
  });
  r.on('DELETE', '/api/cases/:id/files/:fid', async (ctx, p) => {
    const u = requireCustomer(ctx), c = await caseFor(ctx.env, u, p.id), f = await fileFor(ctx.env, u, c, p.fid);
    if (f.kind === 'report' || f.deleted_at) throw notFound('File not found.');
    if (!['draft', 'more-data'].includes(c.status)) throw bad('Files can be removed while you are preparing the assessment. After that, send us a message.');
    if (f.r2_key) { await ctx.env.FILES.delete(f.r2_key); if (await ctx.env.FILES.head(f.r2_key)) throw new Error('delete failed'); }
    await ctx.env.DB.prepare('UPDATE files SET deleted_at=?, deleted_reason=?, profile_json=NULL WHERE id=?').bind(now(), 'Removed by the customer', f.id).run();
    await audit(ctx.env, ctx, 'file.removed', { org: c.org_id, case: c.id, detail: { name: f.name } }); return json({ ok: true });
  });
  r.on('GET', '/api/cases/:id/files/:fid/download', async (ctx, p) => {
    const u = requireUser(ctx); if (u.role === 'admin') requireAdmin(ctx); const c = await caseFor(ctx.env, u, p.id), f = await fileFor(ctx.env, u, c, p.fid);
    if (f.deleted_at || !f.r2_key) throw notFound('This file has been deleted.');
    const o = await ctx.env.FILES.get(f.r2_key); if (!o) throw notFound('This file is not available.');
    await audit(ctx.env, ctx, 'file.download', { org: c.org_id, case: c.id, detail: { file: f.id, name: f.name, by: u.role } });
    return download(o, f.name, f.content_type);
  });

  r.on('PUT', '/api/cases/:id/mapping', async (ctx, p) => {
    const u = requireCustomer(ctx), c = await caseFor(ctx.env, u, p.id); if (!OPEN_FOR_FILES.includes(c.status)) throw bad('This assessment can no longer be changed.');
    const b = await readJson(ctx.req, 256 * 1024); if (!Array.isArray(b.plan)) throw bad('Column matching missing.');
    await ctx.env.DB.prepare('INSERT OR REPLACE INTO mappings (case_id,org_id,plan_json,result_json,updated_by,updated_at) VALUES (?,?,?,?,?,?)')
      .bind(c.id, c.org_id, JSON.stringify(b.plan), b.result ? JSON.stringify(b.result) : null, u.id, now()).run();
    await audit(ctx.env, ctx, 'mapping.saved', { org: c.org_id, case: c.id }); return json({ ok: true });
  });
  r.on('POST', '/api/cases/:id/submit', async (ctx, p) => {
    const u = requireCustomer(ctx); readyToSend(u); const c = await caseFor(ctx.env, u, p.id);
    if (!['draft', 'more-data'].includes(c.status)) throw bad('This assessment has already been sent.');
    const n = await ctx.env.DB.prepare("SELECT count(*) n FROM files WHERE case_id=? AND deleted_at IS NULL AND kind IN ('data','link')").bind(c.id).first();
    if (!n.n) throw bad('Add at least one file before sending.');
    const msg = String((await readJson(ctx.req)).message || '').slice(0, 2000);
    await ctx.env.DB.prepare("UPDATE cases SET status='submitted', status_note=NULL, submitted_at=COALESCE(submitted_at,?), updated_at=? WHERE id=?").bind(now(), now(), c.id).run();
    await audit(ctx.env, ctx, 'case.submitted', { org: c.org_id, case: c.id, detail: msg || null });
    await notifyConsultant(ctx, `Data received: ${c.id}`, `${u.name} (${u.email}) sent data for ${c.title} (${c.id}).${msg ? '\n\nMessage:\n' + msg : ''}`);
    return json({ ok: true });
  });

  r.on('GET', '/api/requests', async ctx => {
    const u = requireCustomer(ctx), orgs = await orgIdsOf(ctx.env, u); if (!orgs.length) return json({ requests: [] });
    const rows = (await ctx.env.DB.prepare(`SELECT * FROM requests WHERE org_id IN (${orgs.map(() => '?').join(',')}) ORDER BY created_at DESC`).bind(...orgs).all()).results;
    return json({ requests: rows.map(q => ({ id: q.id, caseId: q.case_id, type: q.type, message: q.message, status: q.status, response: q.response, createdAt: q.created_at, answeredAt: q.answered_at })) });
  });
  r.on('POST', '/api/requests', async ctx => {
    const u = requireCustomer(ctx), b = await readJson(ctx.req), orgs = await orgIdsOf(ctx.env, u);
    let orgId = b.orgId || orgs[0], cid = null;
    if (b.caseId) { const c = await caseFor(ctx.env, u, b.caseId); orgId = c.org_id; cid = c.id; } else if (!orgs.includes(orgId)) throw notFound('Business not found.');
    const type = oneOf(b.type, ['support', 'follow-up', 'deletion', 'question'], 'Request type'), message = str(b.message, 'Message', { max: 4000 });
    if (!await hit(ctx.env, 'req:' + u.id, 20, 86400)) throw new HttpError(429, 'Too many messages today. Please email us.', 'rate');
    const rid = id('r_'); await ctx.env.DB.prepare('INSERT INTO requests (id,org_id,case_id,user_id,type,message,created_at) VALUES (?,?,?,?,?,?,?)').bind(rid, orgId, cid, u.id, type, message, now()).run();
    await audit(ctx.env, ctx, 'request.created', { org: orgId, case: cid, detail: type });
    await notifyConsultant(ctx, `New ${type} request${cid ? ' for ' + cid : ''}`, `${u.name} (${u.email}):\n\n${message}`);
    return json({ id: rid }, 201);
  });
}
