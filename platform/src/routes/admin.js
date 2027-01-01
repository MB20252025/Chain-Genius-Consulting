import { supplierTrends } from '../lib/supplier-history.js';
import { measure } from '../lib/capacity.js';
import { browserUsage } from '../lib/build-limits.js';
import { now, id, caseId as newCaseId, str, oneOf, isEmail, bad, notFound, sha256Hex, PACKAGES, STATUSES, HttpError } from '../lib/util.js';
import { commentaryStale, sameCommentary } from '../lib/commentary.js';
import { json, readJson } from '../lib/http.js';
import { requireAdmin } from '../lib/auth.js';
import { caseFor } from '../lib/access.js';
import { audit } from '../lib/audit.js';
import { cleanName, keyFor, store, maxBytes } from '../lib/files.js';
import { hit } from '../lib/rate.js';
import { sendMail, deliver, mailState, mailOn } from '../lib/mail.js';
import { integrationStatus, checkIntegrations } from '../lib/integrations.js';
import { setDataDeadline, deleteCaseFiles, dueList } from '../lib/retention.js';
import { caseDetail, caseOut, saveMapping } from './customer.js';
import { createInvite } from './auth.js';
import { releaseReport } from '../lib/release.js';
import { queueBuild, runJob, buildReady, runQueue } from '../lib/render-jobs.js';
import { helpSignals } from '../lib/help.js';
import { approvedAlternatives, alternativeEvents, checkAlternativeRequest } from '../lib/alternatives.js';
import { paymentHold, priceText, recordPayment } from '../lib/payment-gate.js';

const appUrl = ctx => ctx.env.APP_URL || new URL(ctx.req.url).origin;
async function membersOf(env, orgId) { return (await env.DB.prepare('SELECT u.id, u.email, u.name, u.email_verified_at, u.totp_enabled, u.disabled_at, u.terms_version, u.created_at, m.role FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.org_id=?').bind(orgId).all()).results; }
async function emailMembers(ctx, orgId, subject, body) { for (const m of await membersOf(ctx.env, orgId)) if (!m.disabled_at) await sendMail(ctx.env, m.email, subject, `Hello ${m.name},\n\n${body}\n\nChain Genius Consulting`); }
function sniffReport(buf, name) {
  const b = new Uint8Array(buf);
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'application/pdf';
  if (b[0] === 0x50 && b[1] === 0x4b && /\.xlsx$/i.test(name)) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (b[0] === 0x50 && b[1] === 0x4b && /\.scie$|\.json$/i.test(name)) return 'application/octet-stream';
  if (/\.(json|scie)$/i.test(name) && b[0] === 0x7b) return 'application/json';
  throw bad('Reports can be PDF, Excel (.xlsx) or an SCIE record file.');
}

/* The consultant's work queue (13 Dec 2026): only what needs a person, most urgent first. Routine steps (profiling, matching
   suggestions, checks, readiness, analysis, the draft PDF, notifications) run without the consultant. */
async function helpList(env, caseId = null) { // [{ c, signals }] for open assessments (or one), read from the platform's own records
  const D = env.DB, one = !!caseId, bind = one ? [caseId] : [];
  const Q_CASES = "SELECT c.*, o.name org_name, m.status mstatus, m.result_json, m.updated_at mupdated FROM cases c JOIN orgs o ON o.id=c.org_id LEFT JOIN mappings m ON m.case_id=c.id WHERE c.example IS NULL AND COALESCE(o.showcase,0)=0 AND c.status IN ('draft','submitted','checking','more-data','analysing')";
  const Q_FILES = "SELECT f.case_id, count(*) n, max(f.uploaded_at) last FROM files f JOIN cases c ON c.id=f.case_id WHERE f.kind='data' AND f.deleted_at IS NULL";
  const Q_REQS = "SELECT r.* FROM requests r JOIN cases c ON c.id=r.case_id WHERE r.status='open'";
  const cases = (await D.prepare(one ? Q_CASES + ' AND c.id=?' : Q_CASES).bind(...bind).all()).results;
  if (!cases.length) return [];
  const files = new Map((await D.prepare(one ? Q_FILES + ' AND c.id=? GROUP BY f.case_id' : Q_FILES + ' GROUP BY f.case_id').bind(...bind).all()).results.map(x => [x.case_id, x]));
  const reqs = (await D.prepare(one ? Q_REQS + ' AND c.id=?' : Q_REQS).bind(...bind).all()).results;
  return cases.map(c => { let result = null; try { result = c.result_json ? JSON.parse(c.result_json) : null; } catch (e) { result = null; }
    const f = files.get(c.id) || {};
    return { c, signals: helpSignals({ c, mstatus: c.mstatus, mupdated: c.mupdated, result, dataFiles: f.n || 0, lastUpload: f.last || null, requests: reqs.filter(r => r.case_id === c.id), now: env.HELP_NOW ? new Date(env.HELP_NOW).toISOString() : undefined }) }; }).filter(h => h.signals.length); // HELP_NOW: tests only
}

async function workQueue(env) {
  const D = env.DB, q = [], add = (kind, c, text, action) => q.push({ kind, caseId: c.id, title: c.title, orgName: c.org_name, text, action, at: c.updated_at || c.at || null });
  // customers who may need help (20 Dec 2026), including assessments not sent yet; the showcase account is left out
  // one row per customer assessment, with each thing seen as a point (the screen check on 20 Dec showed one case repeated three times)
  for (const h of await helpList(env)) { add('help', h.c, h.signals[0].text, h.signals[0].action); q[q.length - 1].points = h.signals.map(g => ({ code: g.code, text: g.text, action: g.action })); }
  // an assessment sent unpaid under the earlier invoice terms (before Stripe only, 22 Dec 2026): the report is held until it is paid
  for (const c of (await D.prepare("SELECT c.*, o.name org_name FROM cases c JOIN orgs o ON o.id=c.org_id WHERE c.example IS NULL AND c.submitted_at IS NOT NULL AND c.released_at IS NULL AND c.entitlement_id IS NULL AND c.status NOT IN ('closed')").all()).results) {
    const h = await paymentHold(env, c); if (h) add('payment', c, `Payment to record: ${priceText(h)} for ${h.name}. Sent before online payment only, on the earlier invoice terms; the report is released once you record the payment.`, 'Record the payment'); }
  const helped = new Set(q.filter(x => x.kind === 'help').map(x => x.caseId));
  const cases = (await D.prepare("SELECT c.*, o.name org_name, m.status mstatus, m.result_json FROM cases c JOIN orgs o ON o.id=c.org_id LEFT JOIN mappings m ON m.case_id=c.id WHERE c.example IS NULL AND c.status IN ('submitted','checking','analysing')").all()).results;
  for (const c of cases) {
    const rd = c.result_json ? (JSON.parse(c.result_json).readiness || {}) : {};
    if (c.mstatus === 'needs-confirmation' && helped.has(c.id)) continue; // already explained under "Customer needs help"
    if (c.mstatus === 'needs-confirmation') add('matching', c, 'The matching waits for the customer (column matches or old open orders).', 'Review the matching');
    else if (c.mstatus !== 'complete') add('matching', c, 'The column matching is not complete.', 'Review the matching');
    else if (rd.overall === 'more-info') add('data', c, 'SCIE says more information is needed for the main analyses.', 'Ask for more data, or analyse with what is there');
  }
  const drafts = (await D.prepare("SELECT f.*, c.title, o.name org_name FROM files f JOIN cases c ON c.id=f.case_id JOIN orgs o ON o.id=c.org_id WHERE f.kind='report' AND f.deleted_at IS NULL AND f.report_status IN ('draft','approved')").all()).results;
  for (const f of drafts) { const s = f.summary_json ? JSON.parse(f.summary_json) : null, acts = s ? (s.findings || []).filter(x => /^Act now/.test(x.tier)).length : null;
    if (f.report_status === 'draft') add('review', { id: f.case_id, title: f.title, org_name: f.org_name, updated_at: f.built_at || f.uploaded_at }, `Draft report version ${f.version} to review${f.qc_level ? ` (quality ${f.qc_level.toUpperCase()}${s && s.qc && s.qc.rules.length ? ': ' + s.qc.rules.map(r => r.id).join(', ') : ''})` : ''}${s ? `: ${(s.findings || []).length} findings, ${acts} to act on now` : ''}.` + (f.commentary_at && f.built_at && f.built_at < f.commentary_at ? ' Commentary changed: rebuild the PDF.' : ''), 'Review, add commentary, approve');
    else add('release', { id: f.case_id, title: f.title, org_name: f.org_name, updated_at: f.approved_at }, `Version ${f.version} is approved and not yet released.`, 'Release to the customer'); }
  const failed = (await D.prepare("SELECT j.*, c.title, o.name org_name FROM render_jobs j JOIN cases c ON c.id=j.case_id JOIN orgs o ON o.id=c.org_id WHERE j.status='failed' AND NOT EXISTS (SELECT 1 FROM render_jobs k WHERE k.case_id=j.case_id AND k.created_at>j.created_at)").all()).results;
  failed.forEach(j => add('build-failed', { id: j.case_id, title: j.title, org_name: j.org_name, updated_at: j.finished_at }, `The automatic report could not be built: ${j.error}`, 'Fix the cause and rebuild, or upload a PDF'));
  const running = (await D.prepare("SELECT j.*, c.title, o.name org_name FROM render_jobs j JOIN cases c ON c.id=j.case_id JOIN orgs o ON o.id=c.org_id WHERE j.status IN ('queued','running')").all()).results;
  running.forEach(j => add('building', { id: j.case_id, title: j.title, org_name: j.org_name, updated_at: j.created_at }, 'SCIE is preparing the draft report (hourly).', 'Nothing to do yet'));
  const ORDER = ['help', 'payment', 'build-failed', 'matching', 'data', 'review', 'release', 'building'];
  return q.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

export function adminRoutes(r) {
  r.on('GET', '/api/admin/overview', async ctx => {
    requireAdmin(ctx); const D = ctx.env.DB;
    const byStatus = (await D.prepare('SELECT status, count(*) n FROM cases GROUP BY status').all()).results;
    const openReq = (await D.prepare("SELECT count(*) n FROM requests WHERE status='open'").first()).n;
    const outbox = (await D.prepare('SELECT count(*) n FROM outbox WHERE sent_at IS NULL').first()).n;
    const unsentRows = (await D.prepare('SELECT sent_at, error, attempts FROM outbox WHERE sent_at IS NULL AND error IS NOT NULL AND created_at>?').bind(new Date(Date.now() - 30 * 864e5).toISOString()).all()).results;
    const emailFailed = unsentRows.filter(m => mailState(m, true) === 'failed').length, emailRetrying = unsentRows.filter(m => mailState(m, true) === 'retrying').length;
    const unverified = (await D.prepare("SELECT count(*) n FROM users WHERE role='customer' AND email_verified_at IS NULL AND disabled_at IS NULL").first()).n;
    const work = (await D.prepare("SELECT c.*, o.name org_name FROM cases c JOIN orgs o ON o.id=c.org_id WHERE c.status IN ('submitted','checking','more-data','analysing') ORDER BY c.updated_at").all()).results;
    const queue = await workQueue(ctx.env);
    // new customers and follow-up (20 Dec 2026): customers of the last 60 days, how far each has gone, and who is worth a call
    const recent = (await D.prepare("SELECT o.id, o.name, o.created_at FROM orgs o WHERE COALESCE(o.showcase,0)=0 AND o.test=0 AND o.demo IS NULL AND o.created_at>? ORDER BY o.created_at DESC LIMIT 30").bind(new Date(Date.now() - 60 * 864e5).toISOString()).all()).results;
    const pipeline = [];
    for (const o of recent) {
      const cs = (await D.prepare("SELECT id, package, status, submitted_at, released_at, upgraded_from FROM cases WHERE org_id=? AND example IS NULL ORDER BY created_at").bind(o.id).all()).results;
      const hc = cs.find(c => c.package === 'health-check'), up = hc && cs.find(c => c.upgraded_from === hc.id), paid = cs.find(c => c.package !== 'health-check');
      const days = t => Math.floor((Date.now() - Date.parse(t)) / 864e5);
      const stage = !cs.length ? 'Registered, nothing started' : up ? (up.released_at ? 'Diagnostic delivered' : 'Upgraded to a Diagnostic') : paid ? (paid.released_at ? 'Paid report delivered' : 'Paid assessment in progress')
        : hc && hc.released_at ? 'Health Check delivered' : hc && hc.submitted_at ? 'Health Check sent' : 'Health Check started, not sent';
      const follow = !cs.length && days(o.created_at) >= 2 ? 'Registered ' + days(o.created_at) + ' days ago and has not started: offer help with the first upload'
        : hc && hc.released_at && !up && !paid && days(hc.released_at) >= 7 ? `Health Check delivered ${days(hc.released_at)} days ago, not upgraded: a good time to talk through it`
        : hc && !hc.submitted_at && days(o.created_at) >= 3 ? 'Health Check started but not sent' : null;
      pipeline.push({ orgId: o.id, name: o.name, since: o.created_at, stage, follow, caseId: (up || paid || hc || {}).id || null });
    }
    return json({ byStatus, openRequests: openReq, outboxUnsent: outbox, emailFailed, emailRetrying, unverified, work: work.map(c => ({ ...caseOut(c), orgName: c.org_name })), retention: await dueList(ctx.env),
      email: (ctx.env.SMTP_USER && ctx.env.SMTP_PASS) || ctx.env.RESEND_API_KEY ? 'provider' : 'manual', reports: buildReady(ctx.env) ? 'manual' : 'automatic', queue, pipeline, helpCases: new Set(queue.filter(x => x.kind === 'help').map(x => x.caseId)).size });
  });

  // system health (13 Dec 2026): scheduled runs, builds waiting and failed, recent server errors; failed builds can be retried
  // today's report-build browser time (1 Jan 2027): read by the staging checks before they build anything
  r.on('GET', '/api/admin/browser-budget', async ctx => { requireAdmin(ctx); return json(await browserUsage(ctx.env)); });
  r.on('GET', '/api/admin/system', async ctx => {
    requireAdmin(ctx); const D = ctx.env.DB;
    return json({ heartbeats: (await D.prepare('SELECT * FROM heartbeats ORDER BY name').all()).results,
      jobs: (await D.prepare("SELECT j.id, j.case_id, j.status, j.reason, j.attempts, j.error, j.error_kind, j.next_attempt_at, j.created_at, j.finished_at, c.title FROM render_jobs j JOIN cases c ON c.id=j.case_id WHERE j.status IN ('queued','running','failed') ORDER BY j.created_at DESC LIMIT 100").all()).results,
      errors: (await D.prepare('SELECT * FROM errors ORDER BY id DESC LIMIT 50').all()).results, concurrency: Math.max(1, Math.min(10, +ctx.env.BROWSER_CONCURRENCY || 2)), reports: buildReady(ctx.env) ? 'manual' : 'automatic', integrations: await integrationStatus(ctx.env), version: ctx.env.DEPLOYED_COMMIT || 'not recorded', capacity: await measure(ctx.env) });
  });
  r.on('POST', '/api/admin/integrations/check', async ctx => { // a real test email and a check of every price at the payment provider
    const u = requireAdmin(ctx); if (!await hit(ctx.env, 'icheck:' + u.id, 10, 3600)) throw new HttpError(429, 'Too many checks: try again later.', 'rate');
    const r = await checkIntegrations(ctx.env, { to: ctx.env.ADMIN_EMAIL || u.email }); await audit(ctx.env, ctx, 'integrations.checked', { detail: `email ${r.email.ok ? 'ok' : 'not verified'}; payments ${r.payments.ok ? 'ok' : 'not verified'}` }); return json(r);
  });
  r.on('POST', '/api/admin/jobs/:id/retry', async (ctx, p) => { // after fixing the cause: the build runs again on the next scheduled run (or now)
    requireAdmin(ctx); const j = await ctx.env.DB.prepare("SELECT * FROM render_jobs WHERE id=? AND status='failed'").bind(p.id).first(); if (!j) throw notFound('No failed build with that reference.');
    if (await ctx.env.DB.prepare("SELECT 1 FROM render_jobs WHERE case_id=? AND status IN ('queued','running')").bind(j.case_id).first()) throw bad('A build for this assessment is already waiting.');
    await ctx.env.DB.prepare("UPDATE render_jobs SET status='queued', attempts=0, next_attempt_at=NULL, error=NULL, error_kind=NULL WHERE id=?").bind(j.id).run();
    await audit(ctx.env, ctx, 'report.build_retry_requested', { org: j.org_id, case: j.case_id }); if (ctx.exec) ctx.exec.waitUntil(runQueue(ctx.env, { limit: 1, budgetMs: 25000 }).catch(() => null)); return json({ ok: true });
  });
  // business reporting (13 Dec 2026): customers, work, quality, automation and money, from the platform's own records
  // 28 Dec 2026: the owner's commercial view. Real customers only (never the showcase or Test Centre business); every figure is a
  // count or sum of records; what the platform cannot measure (website visitors: no analytics, by design) is said, never estimated.
  async function commercialView(D) {
    const one = async (sql, ...b) => (await D.prepare(sql).bind(...b).first()) || {};
    const hcStarted = (await one("SELECT count(DISTINCT c.org_id) n FROM cases c JOIN orgs g ON g.id=c.org_id WHERE c.package='health-check' AND c.example IS NULL AND g.showcase=0 AND g.test=0 AND g.demo IS NULL")).n || 0;
    const hcSent = (await one("SELECT count(DISTINCT c.org_id) n FROM cases c JOIN orgs g ON g.id=c.org_id WHERE c.package='health-check' AND c.submitted_at IS NOT NULL AND c.example IS NULL AND g.showcase=0 AND g.test=0 AND g.demo IS NULL")).n || 0;
    const hcReleased = (await one("SELECT count(DISTINCT c.org_id) n FROM cases c JOIN orgs g ON g.id=c.org_id WHERE c.package='health-check' AND c.released_at IS NOT NULL AND c.example IS NULL AND g.showcase=0 AND g.test=0 AND g.demo IS NULL")).n || 0;
    const diagBuyers = (await one("SELECT count(DISTINCT o.org_id) n FROM orders o JOIN orgs g ON g.id=o.org_id WHERE o.product IN ('diagnostic-stock','diagnostic-manufacturing') AND o.status IN ('paid','refunded') AND o.test=0 AND g.showcase=0 AND g.test=0 AND g.demo IS NULL AND NOT (o.provider='manual' AND COALESCE(o.amount_pence,0)=0)")).n || 0;
    const hcToDiag = (await one("SELECT count(DISTINCT o.org_id) n FROM orders o JOIN orgs g ON g.id=o.org_id WHERE o.product IN ('diagnostic-stock','diagnostic-manufacturing') AND o.status IN ('paid','refunded') AND o.test=0 AND g.showcase=0 AND g.test=0 AND g.demo IS NULL AND NOT (o.provider='manual' AND COALESCE(o.amount_pence,0)=0) AND o.org_id IN (SELECT c.org_id FROM cases c WHERE c.package='health-check' AND c.released_at IS NOT NULL AND c.released_at<=o.paid_at)")).n || 0;
    const monitorOrgs = (await one("SELECT count(DISTINCT s.org_id) n FROM subscriptions s JOIN orgs g ON g.id=s.org_id WHERE s.product IN ('monitor-monthly','monitor-annual') AND g.showcase=0 AND g.test=0 AND g.demo IS NULL")).n || 0;
    const repeat = (await one("SELECT count(*) n FROM (SELECT o.org_id FROM orders o JOIN orgs g ON g.id=o.org_id WHERE o.status IN ('paid','refunded') AND o.test=0 AND g.showcase=0 AND g.test=0 AND g.demo IS NULL AND NOT (o.provider='manual' AND COALESCE(o.amount_pence,0)=0) GROUP BY o.org_id HAVING count(*)>=2)")).n || 0;
    const subs = (await D.prepare("SELECT s.product, s.status, s.cancel_at_period_end c, count(*) n FROM subscriptions s JOIN orgs g ON g.id=s.org_id WHERE g.showcase=0 AND g.test=0 AND g.demo IS NULL GROUP BY s.product, s.status, s.cancel_at_period_end").all()).results;
    const sales = (await D.prepare("SELECT o.product, count(*) n, sum(COALESCE(o.amount_pence,0)) pence, sum(COALESCE(o.refunded_pence,0)) refunded FROM orders o JOIN orgs g ON g.id=o.org_id WHERE o.status IN ('paid','refunded') AND o.test=0 AND g.showcase=0 AND g.test=0 AND g.demo IS NULL AND NOT (o.provider='manual' AND COALESCE(o.amount_pence,0)=0) GROUP BY o.product ORDER BY pence DESC").all()).results;
    const renewals = (await one("SELECT count(*) n, sum(COALESCE(o.amount_pence,0)) pence FROM orders o JOIN orgs g ON g.id=o.org_id WHERE o.mode='subscription' AND o.provider_session IS NULL AND o.status IN ('paid','refunded') AND o.test=0 AND g.showcase=0 AND g.test=0 AND g.demo IS NULL AND NOT (o.provider='manual' AND COALESCE(o.amount_pence,0)=0)"));
    const failed90 = (await one("SELECT count(*) n FROM orders o JOIN orgs g ON g.id=o.org_id WHERE o.status='failed' AND o.test=0 AND g.showcase=0 AND g.test=0 AND g.demo IS NULL AND o.created_at>?", new Date(Date.now() - 90 * 864e5).toISOString())).n || 0;
    const outstanding = (await D.prepare("SELECT c.id, c.title, g.name org_name, c.package, c.status, c.submitted_at FROM cases c JOIN orgs g ON g.id=c.org_id WHERE c.submitted_at IS NOT NULL AND c.released_at IS NULL AND c.status NOT IN ('closed','draft') AND c.example IS NULL AND g.showcase=0 AND g.test=0 AND g.demo IS NULL ORDER BY c.submitted_at LIMIT 20").all()).results;
    const pct = (a, b) => b ? Math.round(a / b * 100) : null;
    return { funnel: [
        { step: 'Website visitors', value: null, note: 'Not measured: the site has no analytics or tracking cookies, by design.' },
        { step: 'Health Checks started (businesses)', value: hcStarted },
        { step: 'Health Checks sent with data', value: hcSent, rate: pct(hcSent, hcStarted) },
        { step: 'Health Check reports released', value: hcReleased, rate: pct(hcReleased, hcSent) },
        { step: 'Bought a Diagnostic (businesses)', value: diagBuyers, note: hcToDiag + ' after a released Health Check', rate: pct(hcToDiag, hcReleased) },
        { step: 'SCIE Monitor (businesses, ever)', value: monitorOrgs, rate: pct(monitorOrgs, diagBuyers) },
        { step: 'Repeat customers (2+ payments)', value: repeat } ],
      sales, renewals: { n: renewals.n || 0, pence: renewals.pence || 0 }, subscriptions: subs, failedPayments90: failed90, outstandingReports: outstanding };
  }
  r.on('GET', '/api/admin/business', async ctx => {
    requireAdmin(ctx); const D = ctx.env.DB, since = d => new Date(Date.now() - d * 864e5).toISOString(), one = async (sql, ...b) => (await D.prepare(sql).bind(...b).first()) || {};
    const rel = (await D.prepare("SELECT release_mode, count(*) n FROM files WHERE kind='report' AND released_at>? GROUP BY release_mode").bind(since(30)).all()).results;
    const qc = (await D.prepare("SELECT qc_level, count(*) n FROM files WHERE kind='report' AND built_at>? GROUP BY qc_level").bind(since(30)).all()).results;
    const held = (await D.prepare("SELECT hold_rules FROM cases WHERE hold_rules IS NOT NULL AND status IN ('analysing','more-data')").all()).results.flatMap(r => String(r.hold_rules).split(',')).reduce((a, k) => (a[k] = (a[k] || 0) + 1, a), {});
    const turn = await one("SELECT avg(julianday(released_at)-julianday(submitted_at)) d, count(*) n FROM cases WHERE released_at>? AND submitted_at IS NOT NULL", since(90));
    const money = (await D.prepare("SELECT substr(o.paid_at,1,7) month, o.currency, sum(o.amount_pence) pence, count(*) n FROM orders o JOIN orgs g ON g.id=o.org_id WHERE o.status='paid' AND o.paid_at>? AND g.showcase=0 AND g.test=0 AND g.demo IS NULL AND o.test=0 AND NOT (o.provider='manual' AND COALESCE(o.amount_pence,0)=0) GROUP BY month, o.currency ORDER BY month DESC").bind(since(366)).all()).results;
    // free to paid (19 Dec 2026): Health Checks, paid assessments, upgrades, uploads and payment problems, real customers only
    const real = "c.example IS NULL AND c.org_id NOT IN (SELECT id FROM orgs WHERE showcase=1 OR test=1 OR demo IS NOT NULL)";
    const funnel = { healthChecks: (await one(`SELECT count(*) n FROM cases c WHERE package='health-check' AND ${real}`)).n,
      healthChecksReleased: (await one(`SELECT count(*) n FROM cases c WHERE package='health-check' AND released_at IS NOT NULL AND ${real}`)).n,
      paidAssessments: (await one(`SELECT count(*) n FROM cases c WHERE package<>'health-check' AND status<>'draft' AND ${real}`)).n,
      upgrades: (await one(`SELECT count(*) n FROM cases c WHERE upgraded_from IS NOT NULL AND ${real}`)).n,
      upgradesSent: (await one(`SELECT count(*) n FROM cases c WHERE upgraded_from IS NOT NULL AND status<>'draft' AND ${real}`)).n,
      uploads7: (await one("SELECT count(*) n FROM files f JOIN cases c ON c.id=f.case_id WHERE f.kind='data' AND f.source='upload' AND f.uploaded_at>? AND " + real, since(7))).n };
    const payIssues = (await D.prepare("SELECT o.id, o.org_id, g.name org_name, o.product, o.status, o.amount_pence, o.refunded_pence, o.currency, o.created_at FROM orders o LEFT JOIN orgs g ON g.id=o.org_id WHERE (o.status IN ('failed','cancelled','refunded') OR o.refunded_pence>0) AND o.created_at>? AND o.test=0 AND COALESCE(g.test,0)=0 AND COALESCE(g.showcase,0)=0 ORDER BY o.created_at DESC LIMIT 20").bind(since(90)).all()).results;
    return json({ funnel, payIssues, customers: (await one('SELECT count(*) n FROM orgs WHERE showcase=0 AND test=0 AND demo IS NULL')).n, payingCustomers: (await one("SELECT count(DISTINCT o.org_id) n FROM orders o JOIN orgs g ON g.id=o.org_id WHERE o.status='paid' AND g.showcase=0 AND g.test=0 AND g.demo IS NULL AND o.test=0 AND NOT (o.provider='manual' AND COALESCE(o.amount_pence,0)=0)")).n, users: (await one("SELECT count(*) n FROM users u WHERE u.role='customer' AND u.disabled_at IS NULL AND NOT EXISTS (SELECT 1 FROM memberships m JOIN orgs g ON g.id=m.org_id WHERE m.user_id=u.id AND (g.showcase=1 OR g.test=1))")).n,
      newCustomers30: (await one('SELECT count(*) n FROM orgs WHERE created_at>? AND showcase=0 AND test=0 AND demo IS NULL', since(30))).n, assessments30: (await one('SELECT count(*) n FROM cases c JOIN orgs g ON g.id=c.org_id WHERE c.submitted_at>? AND c.example IS NULL AND g.showcase=0 AND g.test=0 AND g.demo IS NULL', since(30))).n,
      releases30: rel, quality30: qc, heldNow: held, turnaroundDays90: turn.d == null ? null : Math.round(turn.d * 10) / 10, released90: turn.n,
      buildsFailed30: (await one("SELECT count(*) n FROM render_jobs WHERE status='failed' AND finished_at>?", since(30))).n, buildsWaiting: (await one("SELECT count(*) n FROM render_jobs WHERE status IN ('queued','running')")).n,
      revenue: money, subscriptionsActive: (await one("SELECT count(*) n FROM subscriptions s JOIN orgs g ON g.id=s.org_id WHERE s.status='active' AND g.test=0 AND g.showcase=0 AND g.demo IS NULL")).n, commercial: await commercialView(D), usesUnspent: (await one("SELECT sum(uses_left) n FROM entitlements WHERE status='active'")).n || 0,
      // validating the release rules before automatic release is switched on: what the consultant decided on reports the rules graded
      validation: (await D.prepare("SELECT qc_level, decision, count(*) n, sum(CASE WHEN commentary IS NOT NULL AND commentary<>'' THEN 1 ELSE 0 END) withCommentary FROM files WHERE kind='report' AND decision IS NOT NULL GROUP BY qc_level, decision").all()).results,
      autoRelease: String(ctx.env.AUTO_RELEASE || 'off'), payments: !!(ctx.env.STRIPE_SECRET_KEY && ctx.env.STRIPE_WEBHOOK_SECRET) });
  });
  r.on('GET', '/api/admin/orgs', async ctx => {
    requireAdmin(ctx);
    const rows = (await ctx.env.DB.prepare('SELECT o.*, (SELECT count(*) FROM cases c WHERE c.org_id=o.id) cases, (SELECT count(*) FROM memberships m WHERE m.org_id=o.id) users FROM orgs o ORDER BY o.created_at DESC').all()).results;
    return json({ orgs: rows });
  });
  r.on('POST', '/api/admin/orgs', async ctx => {
    requireAdmin(ctx); const b = await readJson(ctx.req), name = str(b.name, 'Business name', { max: 150 }), oid = id('o_');
    await ctx.env.DB.prepare('INSERT INTO orgs (id,name,created_at) VALUES (?,?,?)').bind(oid, name, now()).run();
    await audit(ctx.env, ctx, 'org.created', { org: oid });
    if (b.email) { const email = String(b.email).trim().toLowerCase(); if (!isEmail(email)) throw bad('Enter a valid email address.'); await createInvite(ctx, { id: oid, name }, email); await audit(ctx.env, ctx, 'org.invite', { org: oid, detail: email }); }
    return json({ id: oid }, 201);
  });
  r.on('GET', '/api/admin/orgs/:id', async (ctx, p) => {
    requireAdmin(ctx); const o = await ctx.env.DB.prepare('SELECT * FROM orgs WHERE id=?').bind(p.id).first(); if (!o) throw notFound();
    const cases = (await ctx.env.DB.prepare('SELECT * FROM cases WHERE org_id=? ORDER BY created_at DESC').bind(o.id).all()).results.map(caseOut);
    const reqs = (await ctx.env.DB.prepare('SELECT * FROM requests WHERE org_id=? ORDER BY created_at DESC').bind(o.id).all()).results;
    return json({ org: o, members: await membersOf(ctx.env, o.id), cases, requests: reqs });
  });
  r.on('POST', '/api/admin/orgs/:id/invite', async (ctx, p) => {
    requireAdmin(ctx); const o = await ctx.env.DB.prepare('SELECT * FROM orgs WHERE id=?').bind(p.id).first(); if (!o) throw notFound();
    const email = String((await readJson(ctx.req)).email || '').trim().toLowerCase(); if (!isEmail(email)) throw bad('Enter a valid email address.');
    await createInvite(ctx, o, email); await audit(ctx.env, ctx, 'org.invite', { org: o.id, detail: email }); return json({ ok: true });
  });
  r.on('POST', '/api/admin/users/:id/:action', async (ctx, p) => {
    requireAdmin(ctx); const act = oneOf(p.action, ['verify', 'disable', 'enable'], 'Action');
    const u = await ctx.env.DB.prepare("SELECT * FROM users WHERE id=? AND role='customer'").bind(p.id).first(); if (!u) throw notFound();
    if (act === 'verify') await ctx.env.DB.prepare('UPDATE users SET email_verified_at=COALESCE(email_verified_at,?) WHERE id=?').bind(now(), u.id).run();
    if (act === 'disable') { await ctx.env.DB.prepare('UPDATE users SET disabled_at=? WHERE id=?').bind(now(), u.id).run(); await ctx.env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(u.id).run(); }
    if (act === 'enable') await ctx.env.DB.prepare('UPDATE users SET disabled_at=NULL WHERE id=?').bind(u.id).run();
    await audit(ctx.env, ctx, 'user.' + act, { detail: u.id }); return json({ ok: true });
  });

  r.on('GET', '/api/admin/cases', async ctx => {
    requireAdmin(ctx); const st = new URL(ctx.req.url).searchParams.get('status');
    const rows = (st ? await ctx.env.DB.prepare('SELECT c.*, o.name org_name FROM cases c JOIN orgs o ON o.id=c.org_id WHERE c.status=? ORDER BY c.updated_at DESC').bind(oneOf(st, STATUSES, 'Status')).all()
      : await ctx.env.DB.prepare('SELECT c.*, o.name org_name FROM cases c JOIN orgs o ON o.id=c.org_id ORDER BY c.updated_at DESC LIMIT 500').all()).results;
    return json({ cases: rows.map(c => ({ ...caseOut(c), orgName: c.org_name })) });
  });
  r.on('POST', '/api/admin/cases', async ctx => {
    const u = requireAdmin(ctx), b = await readJson(ctx.req), o = await ctx.env.DB.prepare('SELECT * FROM orgs WHERE id=?').bind(String(b.orgId || '')).first(); if (!o) throw notFound('Business not found.');
    const pkg = oneOf(b.package, Object.keys(PACKAGES), 'Package'), cid = newCaseId(), t = now();
    await ctx.env.DB.prepare("INSERT INTO cases (id,org_id,title,package,status,created_by,created_at,updated_at) VALUES (?,?,?,?,'draft',?,?,?)").bind(cid, o.id, str(b.title || PACKAGES[pkg], 'Title', { max: 120 }), pkg, u.id, t, t).run();
    await audit(ctx.env, ctx, 'case.created', { org: o.id, case: cid, detail: pkg }); return json({ id: cid }, 201);
  });
  r.on('GET', '/api/admin/cases/:id', async (ctx, p) => {
    const u = requireAdmin(ctx), c = await caseFor(ctx.env, u, p.id), d = await caseDetail(ctx.env, u, c);
    d.org = await ctx.env.DB.prepare('SELECT * FROM orgs WHERE id=?').bind(c.org_id).first();
    d.notes = (await ctx.env.DB.prepare('SELECT * FROM notes WHERE case_id=? ORDER BY created_at').bind(c.id).all()).results;
    d.deletions = (await ctx.env.DB.prepare('SELECT * FROM deletions WHERE case_id=? ORDER BY at').bind(c.id).all()).results.map(x => ({ ...x, objects: JSON.parse(x.objects_json) }));
    d.holdReason = c.hold_reason; d.members = await membersOf(ctx.env, c.org_id); d.help = ((await helpList(ctx.env, c.id))[0] || {}).signals || [];
    { const la = await latestAlternatives(ctx.env, c.id); d.alternatives = { builtAt: la.builtAt, shadow: la.shadow, scorecard: la.scorecard, behaviour: la.behaviour, arrival: la.arrival, demand: la.demand, material: la.material, demandChanges: la.demandChanges, supplierTrends: await supplierHistory(ctx.env, c.org_id), candidates: la.candidates, approved: await approvedAlternatives(ctx.env, c.org_id), history: (await alternativeEvents(ctx.env, c.org_id)).slice(-50).reverse() }; }
    return json(d);
  });
  r.on('POST', '/api/admin/cases/:id/status', async (ctx, p) => {
    const u = requireAdmin(ctx), c = await caseFor(ctx.env, u, p.id), b = await readJson(ctx.req);
    const st = oneOf(b.status, STATUSES.filter(s => s !== 'report-ready'), 'Status'), note = b.note ? String(b.note).slice(0, 2000) : null, t = now();
    await ctx.env.DB.prepare('UPDATE cases SET status=?, status_note=?, updated_at=?, closed_at=CASE WHEN ? IN (\'closed\',\'not-proceeding\') THEN ? ELSE closed_at END, closed_reason=CASE WHEN ?=\'not-proceeding\' THEN ? ELSE closed_reason END WHERE id=?')
      .bind(st, note, t, st, t, st, note, c.id).run();
    if (st === 'not-proceeding') await setDataDeadline(ctx.env, c.id, t);
    await audit(ctx.env, ctx, 'case.status', { org: c.org_id, case: c.id, detail: st });
    if (st === 'more-data' || b.notify) await emailMembers(ctx, c.org_id, `Update on your assessment ${c.id}`,
      (st === 'more-data' ? 'We need a little more information for your assessment' : 'There is an update on your assessment') + ` "${c.title}".${note ? '\n\n' + note : ''}\n\nSign in to see it: ${appUrl(ctx)}/`);
    return json({ ok: true });
  });
  r.on('PUT', '/api/admin/cases/:id/mapping', async (ctx, p) => { // the consultant confirms or corrects the matching
    const u = requireAdmin(ctx), c = await caseFor(ctx.env, u, p.id); return json(await saveMapping(ctx, u, c, await readJson(ctx.req, 768 * 1024)));
  });
  r.on('POST', '/api/admin/cases/:id/notes', async (ctx, p) => {
    const u = requireAdmin(ctx), c = await caseFor(ctx.env, u, p.id), text = str((await readJson(ctx.req)).text, 'Note', { max: 5000 });
    await ctx.env.DB.prepare('INSERT INTO notes (id,case_id,author,text,created_at) VALUES (?,?,?,?,?)').bind(id('n_'), c.id, u.name, text, now()).run(); return json({ ok: true });
  });
  r.on('POST', '/api/admin/cases/:id/reports', async (ctx, p) => {
    const u = requireAdmin(ctx), c = await caseFor(ctx.env, u, p.id), name = cleanName(new URL(ctx.req.url).searchParams.get('name'));
    const buf = await ctx.req.arrayBuffer(); if (buf.byteLength > maxBytes(ctx.env)) throw bad('That file is too large.'); if (!buf.byteLength) throw bad('That file is empty.');
    const ct = sniffReport(buf, name), fid = id('f_'), key = keyFor(c.org_id, c.id, 'report', fid), sha = await store(ctx.env, key, buf, ct);
    const ver = ((await ctx.env.DB.prepare("SELECT max(version) v FROM files WHERE case_id=? AND kind='report'").bind(c.id).first()).v || 0) + 1;
    await ctx.env.DB.prepare("INSERT INTO files (id,case_id,org_id,kind,name,size,sha256,r2_key,content_type,source,uploaded_by,uploaded_at,version,report_status) VALUES (?,?,?,'report',?,?,?,?,?,'admin',?,?,?,'draft')")
      .bind(fid, c.id, c.org_id, name, buf.byteLength, sha, key, ct, u.id, now(), ver).run();
    await audit(ctx.env, ctx, 'report.uploaded', { org: c.org_id, case: c.id, detail: `${name} (version ${ver}, draft)` }); return json({ id: fid, version: ver }, 201);
  });
  // automatic PDF (13 Dec 2026): SCIE analyses the case's matched files and its own Diagnostic report is printed to PDF, with the
  // consultant's commentary. The result is a DRAFT: review, approve and release as for any report.
  r.on('POST', '/api/admin/cases/:id/reports/build', async (ctx, p) => {
    const u = requireAdmin(ctx), c = await caseFor(ctx.env, u, p.id), why = buildReady(ctx.env); if (why) throw bad(why, 'no_browser');
    const jid = await queueBuild(ctx.env, c, { reason: 'consultant', by: u.id }); await ctx.env.DB.prepare("UPDATE render_jobs SET reason='consultant' WHERE id=?").bind(jid).run(); // the consultant reviews what they build
    const r = await runJob(ctx.env, jid);
    await audit(ctx.env, ctx, 'report.build_requested', { org: c.org_id, case: c.id }); return json({ ok: true, file: r.file, summary: r.summary, bytes: r.bytes, qc: r.qc });
  });
  const reportOf = async (ctx, c, fid) => { const f = await ctx.env.DB.prepare("SELECT * FROM files WHERE id=? AND case_id=? AND kind='report' AND deleted_at IS NULL").bind(fid, c.id).first(); if (!f) throw notFound('Report not found.'); return f; };
  r.on('POST', '/api/admin/cases/:id/reports/:fid/commentary', async (ctx, p) => {
    const u = requireAdmin(ctx), c = await caseFor(ctx.env, u, p.id), f = await reportOf(ctx, c, p.fid);
    if ((f.report_status || 'draft') !== 'draft') throw bad('This version is approved and frozen. Upload a new version to change it.');
    const text = String((await readJson(ctx.req, 64 * 1024)).commentary || '').slice(0, 20000);
    if (sameCommentary(text, f.commentary)) return json({ ok: true, unchanged: true }); // nothing changed: nothing saved, the PDF stays current
    await ctx.env.DB.prepare('UPDATE files SET commentary=?, commentary_at=? WHERE id=?').bind(text || null, now(), f.id).run(); await audit(ctx.env, ctx, 'report.commentary', { org: c.org_id, case: c.id, detail: `version ${f.version}` }); return json({ ok: true });
  });
  r.on('POST', '/api/admin/cases/:id/reports/:fid/approve', async (ctx, p) => { // freezes the version: file and commentary can no longer change
    const u = requireAdmin(ctx), c = await caseFor(ctx.env, u, p.id), f = await reportOf(ctx, c, p.fid);
    if ((f.report_status || 'draft') !== 'draft') throw bad('Only a draft can be approved.');
    if ((await readJson(ctx.req)).confirm !== true) throw bad('Confirm that you have reviewed the findings and the report.');
    if (commentaryStale(f)) throw bad('Your commentary changed after this PDF was built. Rebuild the PDF so the customer receives your latest commentary, then approve it.');
    await ctx.env.DB.prepare("UPDATE files SET report_status='approved', approved_at=?, approved_by=?, decision=CASE WHEN qc_level IS NOT NULL THEN 'approved' END, decided_at=? WHERE id=?").bind(now(), u.id, now(), f.id).run();
    await audit(ctx.env, ctx, 'report.approved', { org: c.org_id, case: c.id, detail: `${f.name} (version ${f.version}, SHA-256 ${f.sha256})` }); return json({ ok: true });
  });
  r.on('POST', '/api/admin/cases/:id/reports/:fid/withdraw', async (ctx, p) => { // a draft or approved version that will not be released
    const u = requireAdmin(ctx), c = await caseFor(ctx.env, u, p.id), f = await reportOf(ctx, c, p.fid);
    if (!['draft', 'approved'].includes(f.report_status || 'draft')) throw bad('A released report cannot be withdrawn here; release a corrected version instead.');
    await ctx.env.DB.prepare("UPDATE files SET report_status='withdrawn', decision=CASE WHEN qc_level IS NOT NULL THEN 'withdrawn' END, decided_at=? WHERE id=?").bind(now(), f.id).run(); await audit(ctx.env, ctx, 'report.withdrawn', { org: c.org_id, case: c.id, detail: `version ${f.version}` }); return json({ ok: true });
  });
  r.on('POST', '/api/admin/cases/:id/reports/:fid/release', async (ctx, p) => {
    const u = requireAdmin(ctx), c = await caseFor(ctx.env, u, p.id), f = await reportOf(ctx, c, p.fid);
    await releaseReport(ctx.env, ctx, c, f, { mode: 'consultant' }); return json({ ok: true });
  });
  // supplier performance across the business's last 12 reports, one per case, oldest first (28 Dec 2026, owner only)
  const supplierHistory = async (env, orgId) => { try {
    const rows = (await env.DB.prepare("SELECT f.case_id, f.summary_json, f.built_at FROM files f WHERE f.org_id=? AND f.kind='report' AND f.summary_json IS NOT NULL AND f.deleted_at IS NULL ORDER BY f.built_at DESC LIMIT 40").bind(orgId).all()).results || [];
    const seen = new Set(), reps = [];
    for (const f of rows) { if (seen.has(f.case_id) || reps.length >= 12) continue; seen.add(f.case_id); let s = null; try { s = JSON.parse(f.summary_json); } catch (e) { s = null; } if (s && Array.isArray(s.supplierScorecard)) reps.push({ date: f.built_at, snap: s.metrics && s.metrics.snap || null, scorecard: s.supplierScorecard }); }
    return supplierTrends(reps.reverse()); } catch (e) { return []; } };
  // alternative suppliers (20 Dec 2026): what the latest analysis saw, what is approved for this customer, and every change
  const latestAlternatives = async (env, caseId) => { const f = await env.DB.prepare("SELECT summary_json, built_at FROM files WHERE case_id=? AND kind='report' AND summary_json IS NOT NULL AND deleted_at IS NULL ORDER BY built_at DESC LIMIT 1").bind(caseId).first();
    let s = null; try { s = f ? JSON.parse(f.summary_json) : null; } catch (e) { s = null; } return { builtAt: f ? f.built_at : null, shadow: (s && s.shadowInsights) || null, scorecard: (s && s.supplierScorecard) || null, behaviour: (s && s.supplierBehaviour) || null, arrival: (s && s.arrivalRisk) || null, demand: (s && s.demandTrends) || null, material: (s && s.materialArrival) || null, demandChanges: (s && s.demandTrendChanges) || null, candidates: (s && s.alternatives) || null }; };
  // an assessment sent unpaid under the earlier invoice terms (20-22 Dec 2026; Stripe only since): the owner records the
  // payment; an approved report waiting only for it is then released
  r.on('POST', '/api/admin/cases/:id/payment-received', async (ctx, p) => {
    const u = requireAdmin(ctx), c = await caseFor(ctx.env, u, p.id), hold = await paymentHold(ctx.env, c);
    if (!hold) throw bad('No payment is waiting for this assessment.');
    const rec = await recordPayment(ctx.env, c, hold);
    await audit(ctx.env, ctx, 'payment.recorded', { org: c.org_id, case: c.id, detail: `${hold.name}: ${priceText(hold)} payment recorded by the owner, sent under the earlier invoice terms (order ${rec.order})` });
    const f = await ctx.env.DB.prepare("SELECT * FROM files WHERE case_id=? AND kind='report' AND report_status='approved' AND deleted_at IS NULL ORDER BY built_at DESC LIMIT 1").bind(c.id).first();
    let released = false; if (f) { const cc = await ctx.env.DB.prepare('SELECT * FROM cases WHERE id=?').bind(c.id).first(); await releaseReport(ctx.env, ctx, cc, f, { mode: 'consultant' }); released = true; }
    return json({ ok: true, order: rec.order, released });
  });
  r.on('POST', '/api/admin/cases/:id/alternatives', async (ctx, p) => {
    const u = requireAdmin(ctx), c = await caseFor(ctx.env, u, p.id), b = await readJson(ctx.req), la = await latestAlternatives(ctx.env, c.id);
    const r = checkAlternativeRequest(b, la.candidates || []);
    if (!r.ok) throw bad(r.error);
    await audit(ctx.env, ctx, b.action === 'approve' ? 'alt.approve' : 'alt.revoke', { org: c.org_id, case: c.id, detail: JSON.stringify(r.detail) });
    return json({ ok: true, approved: await approvedAlternatives(ctx.env, c.org_id), note: 'Recorded. It takes effect in the findings when the report is next built.' });
  });
  r.on('POST', '/api/admin/cases/:id/hold', async (ctx, p) => {
    const u = requireAdmin(ctx), c = await caseFor(ctx.env, u, p.id), b = await readJson(ctx.req);
    const reason = b.reason == null || b.reason === '' ? null : str(b.reason, 'Reason', { max: 500 });
    await ctx.env.DB.prepare('UPDATE cases SET hold_reason=? WHERE id=?').bind(reason, c.id).run();
    await audit(ctx.env, ctx, reason ? 'retention.hold' : 'retention.release', { org: c.org_id, case: c.id, detail: reason }); return json({ ok: true });
  });
  r.on('POST', '/api/admin/cases/:id/delete-data', async (ctx, p) => {
    const u = requireAdmin(ctx), c = await caseFor(ctx.env, u, p.id), b = await readJson(ctx.req);
    const rec = await deleteCaseFiles(ctx.env, c, { by: u.id, reason: str(b.reason, 'Reason', { max: 300 }) }); return json({ ok: true, deletion: rec.id });
  });
  r.on('POST', '/api/admin/orgs/:id/delete-records', async (ctx, p) => {
    const u = requireAdmin(ctx), b = await readJson(ctx.req), reason = str(b.reason, 'Reason', { max: 300 });
    if (b.confirm !== p.id) throw bad('Type the business reference to confirm.');
    const cases = (await ctx.env.DB.prepare('SELECT * FROM cases WHERE org_id=?').bind(p.id).all()).results; const ids = [];
    for (const c of cases) ids.push((await deleteCaseFiles(ctx.env, c, { by: u.id, reason, kinds: ['data', 'link', 'report'] })).id);
    await ctx.env.DB.prepare("UPDATE orgs SET status='closed' WHERE id=?").bind(p.id).run();
    // the customer's product and supplier codes in approved alternatives are removed when the organisation is closed; the entries stay as an audit trail
    await ctx.env.DB.prepare("UPDATE audit SET detail='{\"removed\":\"organisation closed\"}' WHERE org_id=? AND action IN ('alt.approve','alt.revoke')").bind(p.id).run();
    await ctx.env.DB.prepare("UPDATE requests SET message='[deleted]', response=NULL WHERE org_id=?").bind(p.id).run();
    await ctx.env.DB.prepare('DELETE FROM notes WHERE case_id IN (SELECT id FROM cases WHERE org_id=?)').bind(p.id).run();
    await audit(ctx.env, ctx, 'org.records.deleted', { org: p.id, detail: reason }); return json({ ok: true, deletions: ids });
  });

  r.on('GET', '/api/admin/requests', async ctx => {
    requireAdmin(ctx); const rows = (await ctx.env.DB.prepare("SELECT q.*, o.name org_name, u.name user_name, u.email user_email FROM requests q JOIN orgs o ON o.id=q.org_id JOIN users u ON u.id=q.user_id ORDER BY q.status='open' DESC, q.created_at DESC LIMIT 300").all()).results;
    return json({ requests: rows });
  });
  r.on('POST', '/api/admin/requests/:id/answer', async (ctx, p) => {
    const u = requireAdmin(ctx), b = await readJson(ctx.req), q = await ctx.env.DB.prepare('SELECT * FROM requests WHERE id=?').bind(p.id).first(); if (!q) throw notFound();
    const resp = str(b.response, 'Answer', { max: 4000 });
    await ctx.env.DB.prepare('UPDATE requests SET response=?, status=?, answered_at=?, answered_by=? WHERE id=?').bind(resp, b.close ? 'closed' : 'answered', now(), u.id, q.id).run();
    await audit(ctx.env, ctx, 'request.answered', { org: q.org_id, case: q.case_id });
    const who = await ctx.env.DB.prepare('SELECT email, name FROM users WHERE id=?').bind(q.user_id).first();
    if (who) await sendMail(ctx.env, who.email, 'Reply to your message', `Hello ${who.name},\n\nWe have replied to your message. Sign in to read it: ${appUrl(ctx)}/\n\nChain Genius Consulting`);
    return json({ ok: true });
  });

  r.on('POST', '/api/admin/outbox/:id/retry', async (ctx, p) => { // the owner sends a failed email again (19 Dec 2026)
    requireAdmin(ctx); if (!mailOn(ctx.env)) throw bad('No email provider is connected: open the email and send it from your own email instead.');
    const m = await ctx.env.DB.prepare('SELECT * FROM outbox WHERE id=?').bind(p.id).first(); if (!m) throw notFound('Email not found.'); if (m.sent_at) return json({ sent: true, already: true });
    const sent = await deliver(ctx.env, m); await audit(ctx.env, ctx, 'outbox.retry', { detail: { id: m.id, sent } });
    const after = await ctx.env.DB.prepare('SELECT sent_at, error, attempts FROM outbox WHERE id=?').bind(m.id).first();
    return json({ sent: !!sent, state: mailState(after, true), error: after.error || null }); });
  r.on('GET', '/api/admin/outbox', async ctx => { requireAdmin(ctx); return json({ mailOn: mailOn(ctx.env), outbox: (await ctx.env.DB.prepare('SELECT * FROM outbox ORDER BY created_at DESC LIMIT 200').all()).results.map(m => ({ ...m, state: mailState(m, mailOn(ctx.env)) })) }); });
  r.on('POST', '/api/admin/outbox/:id/sent', async (ctx, p) => { requireAdmin(ctx); await ctx.env.DB.prepare("UPDATE outbox SET sent_at=COALESCE(sent_at,?), provider=COALESCE(provider,'by hand') WHERE id=?").bind(now(), p.id).run(); return json({ ok: true }); });
  r.on('GET', '/api/admin/retention', async ctx => { requireAdmin(ctx); return json(await dueList(ctx.env)); });
  r.on('GET', '/api/admin/deletions', async ctx => { requireAdmin(ctx); return json({ deletions: (await ctx.env.DB.prepare('SELECT d.*, o.name org_name FROM deletions d LEFT JOIN orgs o ON o.id=d.org_id ORDER BY d.at DESC LIMIT 300').all()).results }); });
  r.on('GET', '/api/admin/audit', async ctx => {
    requireAdmin(ctx); const q = new URL(ctx.req.url).searchParams;
    const rows = q.get('org') ? await ctx.env.DB.prepare('SELECT * FROM audit WHERE org_id=? ORDER BY id DESC LIMIT 500').bind(q.get('org')).all()
      : await ctx.env.DB.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 500').all();
    return json({ audit: rows.results });
  });
}
