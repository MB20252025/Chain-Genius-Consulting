import { resultsKey, areaKey, AREAS, forCustomer, noShadow } from '../lib/results.js';
import { keptUntil } from '../lib/retention.js';
import { now, addDays, id, caseId as newCaseId, str, oneOf, bad, forbidden, notFound, HttpError, PACKAGES } from '../lib/util.js';
import { siteUrl } from '../lib/site.js';
import { upgradeState } from './upgrade.js';
import { commentaryStale } from '../lib/commentary.js';
import { json, readJson } from '../lib/http.js';
import { requireCustomer, requireUser, requireAdmin } from '../lib/auth.js';
import { orgIdsOf, caseFor, fileFor } from '../lib/access.js';
import { audit } from '../lib/audit.js';
import { hit } from '../lib/rate.js';
import { sniff, maxBytes, cleanName, keyFor, store, download } from '../lib/files.js';
import { parseLink, fetchShared } from '../lib/links.js';
import { sendMail } from '../lib/mail.js';
import { TERMS_VERSION, createInvite } from './auth.js';
import { queueBuild, buildReady, runQueue, submitWithBuild, startsInline } from '../lib/render-jobs.js';
import { canSend } from '../lib/entitlements.js';
import { CATALOG, paymentsOn, retired } from '../lib/catalog.js';
import { monitorOf, reconcileOrg } from '../lib/monitor.js';
import { available } from '../lib/entitlements.js';
import { paymentHold, priceText } from '../lib/payment-gate.js';

const OPEN_FOR_FILES = ['draft', 'submitted', 'checking', 'more-data'];
export const EXAMPLES = { 'pet-shop': 'Paws & Claws Pet Supplies', 'builders-merchant': 'Ridgeway Building Supplies', 'manufacturer': 'Calder Precision Engineering', 'messy-pet-shop': 'Whiskers Corner',
  'garden-centre': 'Hilltop Garden Centre', 'new-gift-shop': 'Little Lane Gifts' };
export const VISIBLE_EVENTS = ['case.created', 'case.submitted', 'file.uploaded', 'link.added', 'link.fetched', 'file.removed', 'mapping.saved',
  'case.status', 'report.released', 'case.files.deleted', 'request.created', 'request.answered', 'file.replaced'];

function readyToSend(u) {
  if (!u.email_verified_at) throw forbidden('Please confirm your email address first. We sent you a link when you registered.');
  if (u.terms_version !== TERMS_VERSION) throw forbidden('Please read and accept the engagement terms and data-handling statement first.');
}
const fileOut = f => ({ id: f.id, kind: f.kind, name: f.name, size: f.size, source: f.source, linkStatus: f.link_status, linkNote: f.link_note,
  uploadedAt: f.uploaded_at, releasedAt: f.released_at, deletedAt: f.deleted_at, deletedReason: f.deleted_reason, replaces: f.replaces || null,
  checkStatus: f.check_status || null, checkNote: f.check_note || null, profile: f.profile_json ? JSON.parse(f.profile_json) : null,
  version: f.version || null, reportStatus: f.report_status || null, commentaryStale: commentaryStale(f), commentary: f.commentary || null, approvedAt: f.approved_at || null, sha256: f.kind === 'report' ? f.sha256 : undefined, builtAt: f.built_at || null, commentaryAt: f.commentary_at || null });
export const caseOut = c => ({ id: c.id, orgId: c.org_id, title: c.title, package: c.package, packageName: (CATALOG[c.package] || {}).name || c.package, reviewMode: c.review_mode || (CATALOG[c.package] || {}).review || null,
  status: c.status, statusNote: c.status_note, createdAt: c.created_at, updatedAt: c.updated_at, submittedAt: c.submitted_at,
  releasedAt: c.released_at, closedAt: c.closed_at, deleteDataBy: c.delete_data_by, dataDeletedAt: c.data_deleted_at, example: c.example || null, upgradedFrom: c.upgraded_from || null, purchased: !!c.entitlement_id });

async function touch(env, c) { await env.DB.prepare('UPDATE cases SET updated_at=? WHERE id=?').bind(now(), c.id).run(); }
const TYPES_TEXT = { support: 'support request', 'follow-up': 'request for follow-up work', deletion: 'request to delete your data', question: 'question' };
async function notifyConsultant(ctx, subject, body) { if (ctx.env.ADMIN_EMAIL) await sendMail(ctx.env, ctx.env.ADMIN_EMAIL, subject, body); }

export async function caseDetail(env, user, c) {
  const isAdmin = user.role === 'admin';
  const files = (await env.DB.prepare('SELECT * FROM files WHERE case_id=? ORDER BY uploaded_at').bind(c.id).all()).results
    .filter(f => isAdmin || f.kind !== 'report' || f.released_at).map(f => Object.assign(fileOut(f), isAdmin && f.summary_json ? { summary: JSON.parse(f.summary_json), source: f.source } : {},
      !isAdmin && c.example && f.qc_json ? { quality: (q => ({ level: q.level, reasons: q.rules.map(r => r.text) }))(JSON.parse(f.qc_json)) } : {}));
  const m = await env.DB.prepare('SELECT plan_json, result_json, updated_at, status FROM mappings WHERE case_id=?').bind(c.id).first();
  const reqs = (await env.DB.prepare('SELECT * FROM requests WHERE case_id=? ORDER BY created_at DESC').bind(c.id).all()).results;
  const ev = (await env.DB.prepare('SELECT at, action, detail FROM audit WHERE case_id=? ORDER BY id').bind(c.id).all()).results
    .filter(e => isAdmin || VISIBLE_EVENTS.includes(e.action));
  const upgrade = await upgradeState(env, c), from = c.upgraded_from ? await env.DB.prepare('SELECT id, title FROM cases WHERE id=?').bind(c.upgraded_from).first() : null;
  const ph = await paymentHold(env, c);
  return { case: caseOut(c), upgrade, payment: ph ? { name: ph.name, price: priceText(ph), priced: ph.pricePence != null, awaiting: true } : null, upgradedFrom: from ? { id: from.id, title: from.title } : null, files, mapping: m ? { plan: JSON.parse(m.plan_json), result: m.result_json ? JSON.parse(m.result_json) : null, updatedAt: m.updated_at, status: m.status || null } : null,
    requests: reqs.map(q => ({ id: q.id, type: q.type, message: q.message, status: q.status, response: q.response, createdAt: q.created_at, answeredAt: q.answered_at })),
    timeline: ev.map(e => ({ at: e.at, action: e.action, detail: e.action === 'file.download' || isAdmin ? e.detail : (e.action === 'case.status' ? e.detail : null) })) };
}

// Saves the matching for an assessment. Its status comes from the browser's checks: complete only when nothing is waiting
// for confirmation and SCIE's checks pass. A complete matching is also remembered for the customer's next assessment.
export async function saveMapping(ctx, u, c, b) {
  if (!Array.isArray(b.plan)) throw bad('Column matching missing.');
  const res = b.result && typeof b.result === 'object' ? b.result : null;
  const status = !res ? 'incomplete' : res.toConfirm > 0 ? 'needs-confirmation' : res.ok ? 'complete' : 'incomplete';
  const sig = b.signatures && typeof b.signatures === 'object' ? JSON.stringify(b.signatures) : null, t = now();
  await ctx.env.DB.prepare('INSERT OR REPLACE INTO mappings (case_id,org_id,plan_json,result_json,updated_by,updated_at,status,signatures_json) VALUES (?,?,?,?,?,?,?,?)')
    .bind(c.id, c.org_id, JSON.stringify(b.plan), res ? JSON.stringify(res) : null, u.id, t, status, sig).run();
  if (status === 'complete' && sig && !c.example) await ctx.env.DB.prepare('INSERT OR REPLACE INTO mapping_profiles (org_id,case_id,plan_json,opts_json,signatures_json,updated_by,updated_at) VALUES (?,?,?,?,?,?,?)')
    .bind(c.org_id, c.id, JSON.stringify(b.plan), JSON.stringify((res && res.opts) || {}), sig, u.id, t).run();
  await audit(ctx.env, ctx, 'mapping.saved', { org: c.org_id, case: c.id, detail: status });
  return { ok: true, status };
}

/* Example businesses (13 Dec 2026): the customer sees the automated service exactly as it works for their own data: the same
   checks, the same report and the same Green/Amber/Red decision, shown to them with its reason. Fictional data only, so the
   report is always delivered, labelled as a demonstration; a RED example is handled as a real one (the customer is told what
   to add). Each example's report is built once and reused for every customer who tries it, so examples cost no browser time. */
async function exampleReport(ctx, u, c) {
  if (!['draft', 'more-data'].includes(c.status)) throw bad('This example report has already been prepared.');
  const m = await ctx.env.DB.prepare('SELECT status, result_json FROM mappings WHERE case_id=?').bind(c.id).first(), res = m && m.result_json ? JSON.parse(m.result_json) : null;
  if (!m || m.status !== 'complete') throw bad('Complete the matching first (step 3).');
  const lacking = res && res.readiness && res.readiness.overall === 'more-info' ? (res.readiness.items || []).filter(i => i.status === 'more-info') : [];
  if (lacking.length) { const note = 'Quality check: RED. SCIE does not prepare a report from this data, because it cannot support the main analyses. A real business would be asked to add: ' + lacking.map(i => `${i.name} (${i.says})`).join('; ') + '.';
    await ctx.env.DB.prepare("UPDATE cases SET status='more-data', status_note=?, hold_rules='R-READINESS', submitted_at=COALESCE(submitted_at,?), updated_at=? WHERE id=?").bind(note, now(), now(), c.id).run();
    await audit(ctx.env, ctx, 'case.submitted', { org: c.org_id, case: c.id, detail: 'example: RED, more information required' }); return { ok: true, status: 'more-data' }; }
  const t = now();
  await ctx.env.DB.prepare("UPDATE cases SET status='analysing', status_note='SCIE is preparing the example report (usually under a minute).', submitted_at=COALESCE(submitted_at,?), updated_at=? WHERE id=?").bind(t, t, c.id).run();
  await audit(ctx.env, ctx, 'case.submitted', { org: c.org_id, case: c.id, detail: 'example' });
  const cached = await ctx.env.DB.prepare("SELECT f.* FROM files f JOIN cases k ON k.id=f.case_id WHERE k.example=? AND f.kind='report' AND f.release_mode='example' AND f.deleted_at IS NULL AND f.r2_key IS NOT NULL ORDER BY f.built_at DESC LIMIT 1").bind(c.example).first();
  const obj = cached && await ctx.env.FILES.get(cached.r2_key);
  if (obj) { const buf = await obj.arrayBuffer(), fid = id('f_'), key = keyFor(c.org_id, c.id, 'report', fid), sha = await store(ctx.env, key, buf, 'application/pdf');
    if (sha !== cached.sha256) throw new Error('example report copy differs');
    await ctx.env.DB.batch([ctx.env.DB.prepare("INSERT INTO files (id,case_id,org_id,kind,name,size,sha256,r2_key,content_type,source,uploaded_by,uploaded_at,version,report_status,built_at,summary_json,qc_level,qc_json,release_mode,released_at,approved_at,approved_by) VALUES (?,?,?,'report',?,?,?,?,'application/pdf','scie','system',?,1,'released',?,?,?,?,'example',?,?,'system')")
      .bind(fid, c.id, c.org_id, cached.name, buf.byteLength, sha, key, t, cached.built_at, cached.summary_json, cached.qc_level, cached.qc_json, t, t),
      ctx.env.DB.prepare("UPDATE cases SET status='report-ready', status_note=NULL, released_at=?, updated_at=? WHERE id=?").bind(t, t, c.id)]);
    await audit(ctx.env, ctx, 'report.released_automatically', { org: c.org_id, case: c.id, detail: 'example report (reused)' }); return { ok: true, status: 'report-ready' }; }
  if (buildReady(ctx.env)) throw bad('Example reports are not available on this portal yet.');
  await queueBuild(ctx.env, c, { reason: 'example', by: u.id }); if (ctx.exec) ctx.exec.waitUntil(runQueue(ctx.env, { limit: 1, budgetMs: 25000 }).catch(() => null));
  return { ok: true, status: 'analysing' };
}

export function customerRoutes(r) {
  // the business's reports over time (28 Dec 2026): one row per released report, from what each report recorded (counts only, its own business)
  r.on('GET', '/api/history', async ctx => {
    const u = requireCustomer(ctx), orgs = await orgIdsOf(ctx.env, u); if (!orgs.length) return json({ reports: [] });
    const rows = (await ctx.env.DB.prepare("SELECT f.case_id, f.released_at, f.summary_json, c.package, c.title FROM files f JOIN cases c ON c.id=f.case_id WHERE f.org_id=? AND f.kind='report' AND f.released_at IS NOT NULL AND f.deleted_at IS NULL AND c.example IS NULL ORDER BY f.released_at DESC LIMIT 24").bind(orgs[0]).all()).results;
    return json({ reports: rows.map(f => { let s = null; try { s = JSON.parse(f.summary_json || 'null'); } catch (e) { s = null; } const fd = (s && s.findingsDetail) || null, tierN = t => fd ? fd.filter(x => x.tier === t && x.id !== 'DATA-NOTSUPPLIED').length : null;
      return { caseId: f.case_id, title: f.title, package: f.package, releasedAt: f.released_at, actNow: tierN('Act now'), thisWeek: tierN('Act this week'), findings: fd ? fd.filter(x => x.id !== 'DATA-NOTSUPPLIED').length : null,
        change: s && s.sinceLast ? { new: s.sinceLast.new, back: s.sinceLast.back || 0, open: s.sinceLast.continuing, gone: s.sinceLast.gone, unchanged: !!s.sinceLast.unchanged } : null,
        // the figures SCIE stored with each report, for changes over time (30 Dec 2026); a Stock package's history never needs more
        metrics: s && s.metrics ? { snap: s.metrics.snap || null, stockValue: s.metrics.stockValue, excessValue: s.metrics.excessValue, criticalProducts: s.metrics.criticalProducts, valued: s.metrics.valued, items: s.metrics.items } : null }; }) });
  });
  r.on('GET', '/api/cases', async ctx => {
    const u = requireCustomer(ctx), orgs = await orgIdsOf(ctx.env, u); if (!orgs.length) return json({ cases: [] });
    const rows = (await ctx.env.DB.prepare(`SELECT * FROM cases WHERE org_id IN (${orgs.map(() => '?').join(',')}) ORDER BY created_at DESC`).bind(...orgs).all()).results;
    try { await reconcileOrg(ctx.env, orgs[0]); } catch (e) { /* the daily job and sending reconcile too */ }
    return json({ cases: rows.map(caseOut) });
  });
  r.on('POST', '/api/cases', async ctx => {
    const u = requireCustomer(ctx), b = await readJson(ctx.req), orgs = await orgIdsOf(ctx.env, u);
    const orgId = b.orgId || orgs[0]; if (!orgs.includes(orgId)) throw notFound('Business not found.');
    const pkg = oneOf(b.package, Object.keys(PACKAGES), 'Package'), ex = b.example ? oneOf(b.example, Object.keys(EXAMPLES), 'Example') : null;
    const title = ex ? `Example: ${EXAMPLES[ex]}` : str(b.title || PACKAGES[pkg], 'Title', { max: 120 });
    const sc = await ctx.env.DB.prepare('SELECT showcase FROM orgs WHERE id=?').bind(orgId).first(); // demonstrations start more
    // a SCIE Monitor refresh needs an active subscription; a retired service is not started anew unless already paid for
    if (pkg === 'monitor' && !ex && !(sc && sc.showcase)) { const m = await monitorOf(ctx.env, orgId);
      const unused = await ctx.env.DB.prepare("SELECT 1 FROM entitlements WHERE org_id=? AND product='monitor' AND status='active' AND uses_left>0 AND valid_from<=? AND valid_until>?").bind(orgId, now(), now()).first(); // an issued refresh stays usable after the subscription ends
      if (!unused && (!m || !['active', 'past_due', 'trialing'].includes(m.status))) throw Object.assign(new HttpError(402, 'A SCIE Monitor refresh comes with a SCIE Monitor subscription. Choose monthly or annual billing under Billing.', 'payment_required'), { buy: null }); }
    if (!ex && !(sc && sc.showcase) && retired(ctx.env, pkg) && !(await available(ctx.env, orgId, pkg)).length) throw bad(`${CATALOG[pkg].name} has been replaced by SCIE Monitor. Choose SCIE Monitor under Billing.`, 'replaced');
    if (!await hit(ctx.env, 'case:' + orgId, sc && sc.showcase ? 50 : 10, 86400)) throw new HttpError(429, 'Too many new assessments today. Please contact us.', 'rate');
    const cid = newCaseId(), t = now();
    // an example's files are deleted 30 days after it is started, like any data
    await ctx.env.DB.prepare("INSERT INTO cases (id,org_id,title,package,status,created_by,created_at,updated_at,example,delete_data_by) VALUES (?,?,?,?,'draft',?,?,?,?,?)").bind(cid, orgId, title, pkg, u.id, t, t, ex, ex ? addDays(t, 30) : null).run();
    await audit(ctx.env, ctx, 'case.created', { org: orgId, case: cid, detail: ex ? 'example:' + ex : pkg }); return json({ id: cid }, 201);
  });
  // Your team (13 Dec 2026): a business manages its own people; every member sees the business's assessments and reports
  r.on('GET', '/api/team', async ctx => {
    const u = requireCustomer(ctx), orgs = await orgIdsOf(ctx.env, u); if (!orgs.length) return json({ members: [] });
    const rows = (await ctx.env.DB.prepare('SELECT u.id, u.name, u.email, u.email_verified_at, m.role, m.created_at FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.org_id=? AND u.disabled_at IS NULL ORDER BY m.created_at').bind(orgs[0]).all()).results;
    return json({ members: rows.map(r => ({ id: r.id, name: r.name, email: r.email, confirmed: !!r.email_verified_at, role: r.role, since: r.created_at, you: r.id === u.id })) });
  });
  r.on('POST', '/api/team/invite', async ctx => {
    const u = requireCustomer(ctx); readyToSend(u); if (u.guest_label) throw forbidden('A demonstration account cannot invite other people: ask Chain Genius for another guest account.'); /* 30 Dec 2026 */ const orgs = await orgIdsOf(ctx.env, u), org = orgs[0] && await ctx.env.DB.prepare('SELECT * FROM orgs WHERE id=?').bind(orgs[0]).first(); if (!org) throw notFound('Business not found.');
    const email = String((await readJson(ctx.req)).email || '').trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw bad('Enter a valid email address.');
    if (!await hit(ctx.env, 'team:' + org.id, 10, 86400)) throw new HttpError(429, 'Too many invitations today. Please try again tomorrow.', 'rate');
    if (await ctx.env.DB.prepare('SELECT 1 FROM users x JOIN memberships m ON m.user_id=x.id WHERE x.email=? AND m.org_id=?').bind(email, org.id).first()) throw bad('That person is already in your team.');
    await createInvite(ctx, org, email); await audit(ctx.env, ctx, 'team.invited', { org: org.id, detail: email }); return json({ ok: true });
  });
  r.on('POST', '/api/team/remove', async ctx => {
    const u = requireCustomer(ctx), orgs = await orgIdsOf(ctx.env, u), who = String((await readJson(ctx.req)).userId || ''); if (!orgs.length) throw notFound();
    if (who === u.id) throw bad('You cannot remove yourself. Ask a colleague, or send us a message.');
    const m = await ctx.env.DB.prepare('SELECT 1 FROM memberships WHERE user_id=? AND org_id=?').bind(who, orgs[0]).first(); if (!m) throw notFound('That person is not in your team.');
    await ctx.env.DB.prepare('DELETE FROM memberships WHERE user_id=? AND org_id=?').bind(who, orgs[0]).run();
    if (!await ctx.env.DB.prepare('SELECT 1 FROM memberships WHERE user_id=?').bind(who).first()) await ctx.env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(who).run(); // signed out everywhere
    await audit(ctx.env, ctx, 'team.removed', { org: orgs[0], detail: who }); return json({ ok: true });
  });
  r.on('GET', '/api/reports', async ctx => { // every released report across the customer's assessments, newest first
    const u = requireCustomer(ctx), orgs = await orgIdsOf(ctx.env, u); if (!orgs.length) return json({ reports: [] });
    const rows = (await ctx.env.DB.prepare(`SELECT f.id, f.name, f.version, f.released_at, f.report_status, f.size, c.id case_id, c.title, c.package, c.example FROM files f JOIN cases c ON c.id=f.case_id WHERE f.kind='report' AND f.released_at IS NOT NULL AND f.deleted_at IS NULL AND c.org_id IN (${orgs.map(() => '?').join(',')}) ORDER BY f.released_at DESC LIMIT 200`).bind(...orgs).all()).results;
    return json({ reports: rows.map(r => ({ id: r.id, name: r.name, version: r.version, releasedAt: r.released_at, current: r.report_status === 'released', size: r.size, caseId: r.case_id, title: r.title, packageName: (CATALOG[r.package] || {}).name || r.package, example: !!r.example })) });
  });
  r.on('GET', '/api/cases/:id', async (ctx, p) => { const u = requireCustomer(ctx); return json(await caseDetail(ctx.env, u, await caseFor(ctx.env, u, p.id))); });

  r.on('POST', '/api/cases/:id/files', async (ctx, p) => {
    const u = requireCustomer(ctx), c = await caseFor(ctx.env, u, p.id); if (!c.example) readyToSend(u);
    if (!OPEN_FOR_FILES.includes(c.status)) throw bad('This assessment is no longer accepting files. Send a message if you need to add something.');
    if (!await hit(ctx.env, 'up:' + u.id, 60, 3600)) throw new HttpError(429, 'Too many uploads. Please wait a while.', 'rate');
    const name = cleanName(new URL(ctx.req.url).searchParams.get('name')), lim = maxBytes(ctx.env);
    if ((+ctx.req.headers.get('Content-Length') || 0) > lim) throw new HttpError(413, `Files can be up to ${lim / 1048576} MB.`, 'too_large');
    const buf = await ctx.req.arrayBuffer(); if (buf.byteLength > lim) throw new HttpError(413, `Files can be up to ${lim / 1048576} MB.`, 'too_large');
    const repId = new URL(ctx.req.url).searchParams.get('replaces'); let old = null;
    if (repId) { old = await ctx.env.DB.prepare("SELECT * FROM files WHERE id=? AND case_id=? AND kind IN ('data','link') AND deleted_at IS NULL").bind(repId, c.id).first(); if (!old) throw notFound('The file to replace was not found.'); }
    const kind = sniff(buf, name), fid = id('f_'), key = keyFor(c.org_id, c.id, 'data', fid), sha = await store(ctx.env, key, buf, kind.contentType);
    const dup = await ctx.env.DB.prepare('SELECT name FROM files WHERE case_id=? AND sha256=? AND deleted_at IS NULL').bind(c.id, sha).first();
    await ctx.env.DB.prepare("INSERT INTO files (id,case_id,org_id,kind,name,size,sha256,r2_key,content_type,source,uploaded_by,uploaded_at) VALUES (?,?,?,'data',?,?,?,?,?,'upload',?,?)")
      .bind(fid, c.id, c.org_id, name, buf.byteLength, sha, key, kind.contentType, u.id, now()).run();
    await touch(ctx.env, c); await audit(ctx.env, ctx, 'file.uploaded', { org: c.org_id, case: c.id, detail: { name, size: buf.byteLength } });
    // the owner hears promptly that files arrived (brief 19 Dec 2026); a batch of files gives one email per assessment per 30 minutes
    if (!c.example && ctx.env.ADMIN_EMAIL && !await ctx.env.DB.prepare('SELECT 1 FROM outbox WHERE to_email=? AND subject=? AND created_at>?').bind(ctx.env.ADMIN_EMAIL, `Files uploaded: ${c.id}`, new Date(Date.now() - 1800e3).toISOString()).first())
      await notifyConsultant(ctx, `Files uploaded: ${c.id}`, `${u.name} (${u.email}) uploaded "${name}" (${Math.max(1, Math.round(buf.byteLength / 1024))} KB) to ${c.title} (${c.id}, ${c.packageName || c.package}).\n\nThe assessment is ${c.status === 'draft' ? 'not sent yet: the customer is still uploading or matching' : 'in progress'}. Further files in the next 30 minutes are not emailed separately; the case page lists them all.\n\n${await siteUrl(ctx.env)}/admin.html#/case/${c.id}`);
    if (old) { // the replaced file is deleted from storage at once; the record keeps its name and why it went
      if (old.r2_key) { await ctx.env.FILES.delete(old.r2_key); if (await ctx.env.FILES.head(old.r2_key)) throw new Error('delete failed'); }
      await ctx.env.DB.batch([ctx.env.DB.prepare('UPDATE files SET deleted_at=?, deleted_reason=?, profile_json=NULL, source_url=NULL WHERE id=?').bind(now(), `Replaced by ${name}`, old.id),
        ctx.env.DB.prepare('UPDATE files SET replaces=? WHERE id=?').bind(old.id, fid)]);
      await audit(ctx.env, ctx, 'file.replaced', { org: c.org_id, case: c.id, detail: { old: old.name, new: name } });
    }
    return json({ id: fid, name, size: buf.byteLength, type: kind.type, duplicateOf: dup ? dup.name : null, replaced: old ? old.name : null }, 201);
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
    const b = await readJson(ctx.req, 512 * 1024); if (!b.profile || typeof b.profile !== 'object') throw bad('Profile missing.');
    const st = ['checked', 'problem', 'unreadable'].includes(b.status) ? b.status : 'checked', note = b.note ? String(b.note).slice(0, 1000) : null;
    await ctx.env.DB.prepare('UPDATE files SET profile_json=?, check_status=?, check_note=? WHERE id=?').bind(JSON.stringify(b.profile), st, note, f.id).run(); return json({ ok: true });
  });
  r.on('DELETE', '/api/cases/:id/files/:fid', async (ctx, p) => {
    const u = requireCustomer(ctx), c = await caseFor(ctx.env, u, p.id), f = await fileFor(ctx.env, u, c, p.fid);
    if (f.kind === 'report' || f.deleted_at) throw notFound('File not found.');
    if (!['draft', 'more-data'].includes(c.status)) throw bad('Files can be removed while you are preparing the assessment. After that, send us a message.');
    if (f.r2_key) { await ctx.env.FILES.delete(f.r2_key); if (await ctx.env.FILES.head(f.r2_key)) throw new Error('delete failed'); }
    await ctx.env.DB.prepare('UPDATE files SET deleted_at=?, deleted_reason=?, profile_json=NULL WHERE id=?').bind(now(), 'Removed by the customer', f.id).run();
    await audit(ctx.env, ctx, 'file.removed', { org: c.org_id, case: c.id, detail: { name: f.name } }); return json({ ok: true });
  });
  // the customer's results pages for a released report (29 Dec 2026): the same access rule as the PDF download
  r.on('GET', '/api/cases/:id/files/:fid/results', async (ctx, p) => {
    const u = requireUser(ctx); if (u.role === 'admin') requireAdmin(ctx); const c = await caseFor(ctx.env, u, p.id), f = await fileFor(ctx.env, u, c, p.fid);
    if (f.kind !== 'report' || f.deleted_at || !f.r2_key) throw notFound('No results for this file.');
    const o = await ctx.env.FILES.get(resultsKey(f.r2_key)); if (!o) throw notFound('Results pages are available for reports prepared from 29 December 2026.');
    const out = forCustomer(JSON.parse(new TextDecoder().decode(await o.arrayBuffer())), c.package); if (!out) throw notFound('Results pages are not available for this report.');
    const org = await ctx.env.DB.prepare('SELECT last_service_at FROM orgs WHERE id=?').bind(c.org_id).first(); // kept 12 months after the last service (30 Dec 2026: shown)
    return json({ ...out, keptUntil: keptUntil(org && org.last_service_at) });
  });
  // one area's complete results (30 Dec 2026): only an area this report's package includes, stored already cut to that package;
  // the stored file is passed on unread (it can be large). A locked area has no file at all, so nothing locked can be sent.
  r.on('GET', '/api/cases/:id/files/:fid/results/:area', async (ctx, p) => {
    const u = requireUser(ctx); if (u.role === 'admin') requireAdmin(ctx); const c = await caseFor(ctx.env, u, p.id), f = await fileFor(ctx.env, u, c, p.fid);
    if (f.kind !== 'report' || f.deleted_at || !f.r2_key || !AREAS.includes(p.area)) throw notFound('No results for this file.');
    const m = await ctx.env.FILES.get(resultsKey(f.r2_key)); if (!m) throw notFound('Results pages are not available for this report.');
    const raw = JSON.parse(new TextDecoder().decode(await m.arrayBuffer())), main = forCustomer(raw, c.package);
    if (!main || !(main.areas || []).includes(p.area)) throw forbidden('This part of the results is not included in this report\'s service.');
    const o = await ctx.env.FILES.get(areaKey(f.r2_key, p.area)); if (!o) throw notFound('These results are not available for this report.');
    if (p.area === 'excel') await audit(ctx.env, ctx, 'file.download', { org: c.org_id, case: c.id, detail: { file: f.id, name: 'Results (Excel)', by: u.role } });
    // results stored before 30 Dec 2026 (evening) may still hold SCIE-calculated safety stock: read and clean those; newer files stream as stored
    if (!raw.shadowFree) return new Response(JSON.stringify(noShadow(JSON.parse(new TextDecoder().decode(await o.arrayBuffer())))), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store' } });
    return new Response(o.body, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store' } });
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
    return json(await saveMapping(ctx, u, c, await readJson(ctx.req, 768 * 1024)));
  });
  r.on('GET', '/api/cases/:id/remembered', async (ctx, p) => { // the customer's last complete matching, from another assessment
    const u = requireUser(ctx); if (u.role === 'admin') requireAdmin(ctx); const c = await caseFor(ctx.env, u, p.id);
    const m = c.example ? null : await ctx.env.DB.prepare('SELECT * FROM mapping_profiles WHERE org_id=? AND case_id<>?').bind(c.org_id, c.id).first(); // examples never mix with a customer's own matchings
    return json({ remembered: m ? { caseId: m.case_id, plan: JSON.parse(m.plan_json), opts: m.opts_json ? JSON.parse(m.opts_json) : {}, signatures: JSON.parse(m.signatures_json), updatedAt: m.updated_at } : null });
  });
  r.on('POST', '/api/cases/:id/submit', async (ctx, p) => {
    const u = requireCustomer(ctx); readyToSend(u); const c = await caseFor(ctx.env, u, p.id);
    if (c.example) return json(await exampleReport(ctx, u, c)); // fictional: never sent to the consultant; SCIE prepares the report as it would for a customer
    if (!['draft', 'more-data'].includes(c.status)) throw bad('This assessment has already been sent.');
    const n = await ctx.env.DB.prepare("SELECT count(*) n FROM files WHERE case_id=? AND deleted_at IS NULL AND kind IN ('data','link')").bind(c.id).first();
    if (!n.n) throw bad('Add at least one file before sending.');
    const body = await readJson(ctx.req), msg = String(body.message || '').slice(0, 2000);
    // packages and payments: a paid package needs a purchase before it is sent (Stripe only, owner decision 22 Dec 2026; there
    // is no invoice route); the Free Health Check is one per business. One use is taken when the assessment is sent (atomically).
    const ent = await canSend(ctx.env, c, paymentsOn(ctx.env)); if (!ent.ok) throw Object.assign(new HttpError(402, ent.reason, 'payment_required'), { buy: ent.buy });
    if (ent.entitlement) await ctx.env.DB.prepare('UPDATE cases SET entitlement_id=? WHERE id=?').bind(ent.entitlement, c.id).run();
    if (!c.review_mode) await ctx.env.DB.prepare('UPDATE cases SET review_mode=? WHERE id=?').bind((CATALOG[c.package] || {}).review || 'consultant', c.id).run();
    /* automation (13 Dec 2026): a complete matching whose data SCIE can analyse goes straight to analysis, and SCIE prepares a
       draft report for the consultant to review. Anything uncertain (matches to confirm, more information needed) waits for the
       consultant, who is told exactly what. Nothing reaches the customer without the consultant's approval. */
    const m = await ctx.env.DB.prepare('SELECT status, result_json FROM mappings WHERE case_id=?').bind(c.id).first(), res = m && m.result_json ? JSON.parse(m.result_json) : null;
    const overall = res && res.readiness && res.readiness.overall, auto = m && m.status === 'complete' && ['ready', 'limited'].includes(overall);
    const why = !m ? 'no column matching was saved' : m.status === 'needs-confirmation' ? 'some answers are still needed on the matching screen (column matches or old open orders)' : m.status !== 'complete' ? 'the column matching is not complete' : !auto ? 'SCIE says more information is needed for the main analyses' : null;
    // the data cannot support the main analyses, and the customer can fix that: tell them exactly what to add (no consultant needed)
    const lacking = m && m.status === 'complete' && overall === 'more-info' ? (res.readiness.items || []).filter(i => i.status === 'more-info') : [];
    const st = auto ? 'analysing' : lacking.length ? 'more-data' : 'checking';
    const note = auto ? 'SCIE is analysing your data. Your report is checked against quality rules before it is released.' : lacking.length
      ? 'SCIE needs more information before it can prepare your report. ' + lacking.map(i => `${i.name}: ${i.says}${i.improve && i.improve.length ? ' Add: ' + i.improve.join(', ') + '.' : ''}`).join(' ') : 'Your consultant is checking your data.';
    const upd = ctx.env.DB.prepare("UPDATE cases SET status=?, status_note=?, submitted_at=COALESCE(submitted_at,?), updated_at=? WHERE id=?").bind(st, note, now(), now(), c.id);
    if (auto) await submitWithBuild(ctx.env, c, upd, u.id); else await upd.run(); // the build is queued with the status, in one transaction
    await audit(ctx.env, ctx, 'case.submitted', { org: c.org_id, case: c.id, detail: msg || null });
    if (!lacking.length) { const ms = (await ctx.env.DB.prepare('SELECT u.email, u.name FROM users u JOIN memberships mm ON mm.user_id=u.id WHERE mm.org_id=? AND u.disabled_at IS NULL').bind(c.org_id).all()).results;
      for (const x of ms) await sendMail(ctx.env, x.email, `Data received: ${c.title}`, `Hello ${x.name},\n\nThank you: we have received your data for "${c.title}" (${c.id}).\n\n${auto ? 'SCIE is analysing it now. Every report is checked against quality rules before it is released; we will email you when it is ready, usually the same day.' : 'Your consultant is checking it and will be in touch if anything needs your attention.'}\n\nYou can follow progress in the portal: ${(ctx.env.APP_URL || '').replace(/\/$/, '')}/\n\nChain Genius Consulting`); }
    if (lacking.length) { const ms = (await ctx.env.DB.prepare('SELECT u.email, u.name FROM users u JOIN memberships mm ON mm.user_id=u.id WHERE mm.org_id=? AND u.disabled_at IS NULL').bind(c.org_id).all()).results;
      for (const x of ms) await sendMail(ctx.env, x.email, `More information needed: ${c.title}`, `Hello ${x.name},\n\nSCIE checked your data for "${c.title}" and needs a little more before it can prepare your report:\n\n${lacking.map(i => `- ${i.name}: ${i.says}${i.improve && i.improve.length ? ' Add: ' + i.improve.join(', ') + '.' : ''}`).join('\n')}\n\nUpload the extra files to the same assessment, check the matching and send it again. Nothing has been charged twice: sending again uses the same purchase.\n\nChain Genius Consulting`);
      await ctx.env.DB.prepare('UPDATE cases SET hold_rules=? WHERE id=?').bind('R-READINESS', c.id).run(); }
    if (auto) { if (ctx.exec && !buildReady(ctx.env) && await startsInline(ctx.env, c.package)) ctx.exec.waitUntil(runQueue(ctx.env, { limit: 1, budgetMs: 25000 }).catch(() => null)); } // a short build starts now; longer ones, and any this cannot finish, go to the scheduled run
    await notifyConsultant(ctx, `Data received: ${c.id}`, `${u.name} (${u.email}) sent data for ${c.title} (${c.id}).${msg ? '\n\nMessage:\n' + msg : ''}\n\n` +
      (lacking.length ? 'The customer was asked automatically for more data (SCIE says the main analyses need it). Nothing for you to do.' : auto ? (buildReady(ctx.env) ? `The matching is complete. Automatic reports are not set up (${buildReady(ctx.env)}), so analyse it in SCIE from the admin area.` : 'The matching is complete: SCIE is preparing the report now. If it passes every quality rule and automatic release is on, it goes to the customer without you; otherwise it is held for you with the reasons.') : `Needs you: ${why}. Open the case in the admin area.`));
    return json({ ok: true, status: st });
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
    // the customer's acknowledgement: a reference, and where the reply will appear (the reply time is the owner's to promise)
    await sendMail(ctx.env, u.email, `We have your message (reference ${rid})`, `Hello ${u.name},\n\nThank you: we have your ${TYPES_TEXT[type]}${cid ? ' about ' + cid : ''} (reference ${rid}). ${ctx.env.SUPPORT_REPLY_TEXT || 'We will reply by email and under Messages in the portal.'}${type === 'deletion' ? '\n\nDeletion requests are handled as set out in the engagement terms and data-handling statement; we will confirm when your data has been deleted.' : ''}\n\nYour message:\n${message}\n\nChain Genius Consulting`);
    return json({ id: rid }, 201);
  });
}
