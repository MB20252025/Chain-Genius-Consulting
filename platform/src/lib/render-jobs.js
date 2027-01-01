// Report builds as background jobs (owner brief 13 Dec 2026, sections 1, 3 and 4). A build runs SCIE on the case's matched
// files in a headless browser, stores the PDF, and the automatic quality rules (lib/qc.js) decide what happens next:
//   GREEN  released to the customer automatically when the package is automated and AUTO_RELEASE = "green"; otherwise it
//          waits for approval like any draft.
//   AMBER  held for the consultant, with the rules that held it; the customer is told the report is being checked.
//   RED    never released. If the customer can fix it (missing sales history, incomplete matching), they are told exactly what
//          to send; otherwise the consultant is told.
// Jobs are claimed one at a time from the database, so several workers (scheduled runs, an immediate run after sending) never
// build the same case twice; at most BROWSER_CONCURRENCY builds run at once (default 2; Cloudflare's free plan allows 3
// browsers). A transient failure (the browser could not start, a timeout) is retried with back-off (5, 20, 60 minutes); a
// permanent one (matches waiting for confirmation, data deleted) is recorded with its reason. Nothing reaches the customer
// without passing the quality rules or a person's approval.
import { resultsKey, areaKey, AREAS, packageResults } from './results.js';
// the results pages (30 Dec 2026): a small main file plus one file per area the package includes, cut to the package here;
// an area the package does not include has no file (an older one left by a rebuilt draft is removed)
async function putResults(env, key, results, pkg) {
  const { main, areas } = packageResults(results, pkg), enc = o => new TextEncoder().encode(JSON.stringify(o));
  await store(env, resultsKey(key), enc(main), 'application/json');
  for (const a of AREAS) { if (areas[a]) await store(env, areaKey(key, a), enc(areas[a]), 'application/json'); else await env.FILES.delete(areaKey(key, a)).catch(() => {}); }
}
import { DAILY_LIMIT, RATE_LIMIT, nextUtcDay } from './build-limits.js';
import puppeteer from '@cloudflare/puppeteer';
import { approvedAlternatives } from './alternatives.js';
import { paymentHold, priceText } from './payment-gate.js';
import { now, id, randomToken, sha256Hex, HttpError } from './util.js';
import { keyFor, store } from './files.js';
import { audit } from './audit.js';
import { sendMail } from './mail.js';
import { siteUrl, knownSite } from './site.js';
import { renderReport } from './report-render.js';
import { assess, autoRelease } from './qc.js';
import { reportQuality } from './report-quality.js';
import { fitSummary } from './summary-fit.js';
import { releaseReport } from './release.js';
import { CATALOG } from './catalog.js';

const TOKEN_MINUTES = 15, MAX_ATTEMPTS = 3, BACKOFF = [5, 20, 60];
const minutesFrom = (iso, m) => new Date(Date.parse(iso) + m * 60000).toISOString();
const concurrency = env => Math.max(1, Math.min(10, +env.BROWSER_CONCURRENCY || 2));

// SCIE Monitor (28 Dec 2026): the business's previous released report with recorded findings, for "Since your last report"
async function lastReleasedSummary(env, c) {
  // 30 Dec 2026: the Quarterly Stock Review promises "what changed": it gets the same comparison with the business's previous report
  if (c.example || !['monitor', 'quarterly-stock', 'quarterly-manufacturing'].includes(c.package)) return null;
  try { const rows = (await env.DB.prepare("SELECT f.summary_json, f.released_at, f.case_id FROM files f JOIN cases x ON x.id=f.case_id WHERE f.org_id=? AND f.kind='report' AND f.released_at IS NOT NULL AND f.deleted_at IS NULL AND f.case_id<>? AND x.package IN ('monitor','diagnostic-stock','diagnostic-manufacturing','quarterly-stock','quarterly-manufacturing') ORDER BY f.released_at DESC LIMIT 12").bind(c.org_id, c.id).all()).results;
    const hist = rows.map(f => { try { const s = JSON.parse(f.summary_json || 'null'); return s && Array.isArray(s.findingsDetail) ? { findings: s.findingsDetail, date: (s.facts && s.facts.snapshot) || f.released_at, released: f.released_at, // the stock date the customer compares by (30 Dec 2026), not the day it was released
 caseId: f.case_id, metrics: s.metrics || null, demandTrends: s.demandTrends || null, changeSnap: s.changeSnap || null } : null; } catch (e) { return null; } }).filter(Boolean);
    return hist.length ? Object.assign({}, hist[0], { history: hist }) : null; } catch (e) { return null; }
}
export async function jobFromToken(env, token) { // the render API's only way in: a running job's token
  if (!token || token.length < 30 || token.length > 100) return null;
  const j = await env.DB.prepare("SELECT * FROM render_jobs WHERE token_hash=? AND status='running'").bind(await sha256Hex(token)).first();
  return j && j.expires_at > now() ? j : null;
}
// The status change and its build are written together (one D1 batch, a transaction): if the customer's request is cut off
// (for example the tab is closed straight after Send), a case is never left "analysing" with nothing building it (29 Dec 2026).
export async function submitWithBuild(env, c, statusStmt, by) {
  const open = await env.DB.prepare("SELECT id FROM render_jobs WHERE case_id=? AND status IN ('queued','running')").bind(c.id).first();
  if (open) { await statusStmt.run(); return open.id; }
  const jid = id('j_'); await env.DB.batch([statusStmt, env.DB.prepare("INSERT INTO render_jobs (id,case_id,org_id,status,reason,requested_by,created_at) VALUES (?,?,?,'queued','submitted',?,?)").bind(jid, c.id, c.org_id, by || 'system', now())]);
  return jid;
}
// Safety net for the scheduled run: a submitted case marked "analysing" that has no build since it was submitted gets one.
export async function healStuck(env) {
  const stuck = (await env.DB.prepare("SELECT c.* FROM cases c WHERE c.status='analysing' AND c.example IS NULL AND c.submitted_at IS NOT NULL AND c.submitted_at < ? AND NOT EXISTS (SELECT 1 FROM render_jobs j WHERE j.case_id=c.id AND (j.status IN ('queued','running') OR j.created_at >= c.submitted_at))").bind(minutesFrom(now(), -3)).all()).results;
  for (const c of stuck) { await queueBuild(env, c, { reason: 'submitted', by: 'system' }); await audit(env, null, 'report.build_requeued', { org: c.org_id, case: c.id, detail: 'analysing with no build since submission' }); }
  return stuck.length;
}
export async function queueBuild(env, c, { reason, by }) {
  const open = await env.DB.prepare("SELECT id FROM render_jobs WHERE case_id=? AND status IN ('queued','running')").bind(c.id).first();
  if (open) return open.id;
  const jid = id('j_'); await env.DB.prepare("INSERT INTO render_jobs (id,case_id,org_id,status,reason,requested_by,created_at) VALUES (?,?,?,'queued',?,?,?)").bind(jid, c.id, c.org_id, reason, by || 'system', now()).run();
  return jid;
}
// Whether a submitted build should start straight away, inside the request's extra time (Workers end that time 30 seconds after the
// response). A build that cannot finish in it is cut off silently, holds its place for 15 minutes and costs browser time for nothing
// (1 Jan 2027: staging Manufacturing builds). Longer builds go to the scheduled run, which has no such limit: packages with materials,
// and any package whose recent builds took more than 22 seconds or was cut off in the last week. The scheduled run still picks up every build.
const LONG_PACKAGES = ['diagnostic-manufacturing', 'quarterly-manufacturing'];
export async function startsInline(env, pkg) {
  if (!pkg || LONG_PACKAGES.includes(pkg)) return false;
  try { const rows = (await env.DB.prepare("SELECT j.status, j.attempts, j.error, j.started_at, j.finished_at FROM render_jobs j JOIN cases c ON c.id=j.case_id WHERE c.package=? AND j.created_at > ? ORDER BY j.created_at DESC LIMIT 5")
      .bind(pkg, new Date(Date.now() - 7 * 864e5).toISOString()).all()).results || [];
    if (rows.some(r => r.attempts > 1 && !r.error)) return false; // an earlier attempt was cut off without an error of its own
    return !rows.some(r => r.status === 'done' && Date.parse(r.finished_at) - Date.parse(r.started_at) > 22000); } catch (e) { return true; }
}

export function buildReady(env) {
  if (!env.BROWSER) return 'Automatic PDF reports need Cloudflare Browser Rendering (the BROWSER binding), which is not set up for this portal. Upload the PDF by hand, or ask the owner to turn it on.';
  if (!knownSite(env)) return 'Automatic PDF reports need the portal\'s address: set APP_URL, or open the portal once so it records its address.';
  return null;
}
const draftOf = async (env, caseId) => env.DB.prepare("SELECT * FROM files WHERE case_id=? AND kind='report' AND report_status='draft' AND source='scie' AND deleted_at IS NULL ORDER BY version DESC LIMIT 1").bind(caseId).first();
const PERMANENT = /confirmation|deleted|not complete|no data files|cannot support/i;

// Claims one queued job (atomically), so two runs never take the same one. Respects the concurrency limit.
async function claim(env) {
  const running = (await env.DB.prepare("SELECT count(*) n FROM render_jobs WHERE status='running' AND expires_at>?").bind(now()).first()).n;
  if (running >= concurrency(env)) return null;
  return env.DB.prepare("UPDATE render_jobs SET status='running', expires_at=?, started_at=?, attempts=attempts+1 WHERE id=(SELECT id FROM render_jobs WHERE (status='queued' AND (next_attempt_at IS NULL OR next_attempt_at<=?)) OR (status='running' AND expires_at<?) ORDER BY created_at LIMIT 1) RETURNING *")
    .bind(minutesFrom(now(), TOKEN_MINUTES), now(), now(), now()).first();
}

// Runs one job now (already claimed, or claimed here). Returns { file, summary, qc } or throws with a plain reason.
export async function runJob(env, jid, { launch, waitForRate = true } = {}) {
  let j = await env.DB.prepare('SELECT * FROM render_jobs WHERE id=?').bind(jid).first(); if (!j) throw new HttpError(404, 'Job not found.');
  if (j.status !== 'running') { await env.DB.prepare("UPDATE render_jobs SET status='running', expires_at=?, started_at=?, attempts=attempts+1 WHERE id=?").bind(minutesFrom(now(), TOKEN_MINUTES), now(), jid).run(); j = await env.DB.prepare('SELECT * FROM render_jobs WHERE id=?').bind(jid).first(); }
  const c = await env.DB.prepare('SELECT * FROM cases WHERE id=?').bind(j.case_id).first();
  const fail = async (msg, kind) => {
    if (kind !== 'permanent' && DAILY_LIMIT.test(msg)) { // Workers Free: 10 browser-minutes a day, back at 00:00 UTC; this is not the job's fault, so no attempt is used
      await env.DB.prepare("UPDATE render_jobs SET status='queued', finished_at=?, error=?, error_kind='transient', token_hash=NULL, next_attempt_at=?, attempts=MAX(attempts-1,0) WHERE id=?").bind(now(), msg.slice(0, 500), nextUtcDay(), jid).run();
      await audit(env, null, 'report.build_waiting', { org: j.org_id, case: j.case_id, detail: 'daily browser allowance used; queued for ' + nextUtcDay() });
      return new HttpError(422, msg, 'build_retry'); }
    if (kind !== 'permanent' && RATE_LIMIT.test(msg)) { // a new browser too soon after the last one: tried again within a minute, no attempt used
      await env.DB.prepare("UPDATE render_jobs SET status='queued', finished_at=?, error=?, error_kind='transient', token_hash=NULL, next_attempt_at=?, attempts=MAX(attempts-1,0) WHERE id=?").bind(now(), msg.slice(0, 500), minutesFrom(now(), 1), jid).run();
      return new HttpError(422, msg, 'build_retry'); }
    const transient = kind !== 'permanent' && !PERMANENT.test(msg) && j.attempts < MAX_ATTEMPTS;
    await env.DB.prepare(`UPDATE render_jobs SET status=?, finished_at=?, error=?, error_kind=?, token_hash=NULL, next_attempt_at=? WHERE id=?`)
      .bind(transient ? 'queued' : 'failed', now(), msg.slice(0, 500), transient ? 'transient' : 'permanent', transient ? minutesFrom(now(), BACKOFF[Math.min(j.attempts, BACKOFF.length) - 1]) : null, jid).run();
    await audit(env, null, transient ? 'report.build_retry' : 'report.build_failed', { org: j.org_id, case: j.case_id, detail: msg.slice(0, 300) });
    return new HttpError(422, msg, transient ? 'build_retry' : 'build_failed'); };
  const notReady = buildReady(env); if (notReady && !launch) throw await fail(notReady, 'permanent');
  if (!c || c.data_deleted_at) throw await fail('The data for this assessment has been deleted.', 'permanent');
  const m = await env.DB.prepare('SELECT status, result_json FROM mappings WHERE case_id=?').bind(c.id).first();
  if (m && m.status === 'needs-confirmation') throw await fail('Some column matches or answers on old open orders still wait for confirmation. Review the matching first: unconfirmed matches are never analysed.', 'permanent');
  const token = randomToken(32);
  await env.DB.prepare('UPDATE render_jobs SET token_hash=?, error=NULL WHERE id=?').bind(await sha256Hex(token), jid).run();
  const prev = await draftOf(env, c.id), org = await env.DB.prepare('SELECT name FROM orgs WHERE id=?').bind(c.org_id).first();
  let browser = null, out;
  try {
    const open = () => (launch ? launch() : puppeteer.launch(env.BROWSER));
    try { browser = await open(); } catch (e) { // one new browser per 20 seconds on Workers Free: a build that can wait tries once more
      const m = String(e && e.message || e); if (!waitForRate || DAILY_LIMIT.test(m) || !RATE_LIMIT.test(m)) throw e;
      await new Promise(r => setTimeout(r, 21000));
      try { browser = await open(); } catch (e2) { const m2 = String(e2 && e2.message || e2); // refused again with no other build running: the account is not giving out browsers now
        throw RATE_LIMIT.test(m2) && !DAILY_LIMIT.test(m2) ? new Error('new browsers refused twice, 21 seconds apart (' + m2.slice(0, 200) + ')') : e2; } }
    out = await renderReport(browser, { base: knownSite(env), token, customerName: c.example ? null : org && org.name,
      commentary: prev && prev.commentary, consultant: env.CONSULTANT_NAME || 'Chain Genius Consulting', alternativesApproved: c.example ? {} : await approvedAlternatives(env, c.org_id), previous: await lastReleasedSummary(env, c) });
  } catch (e) { throw await fail('The report could not be built: ' + String(e && e.message || e).slice(0, 400)); }
  finally { if (browser) try { await browser.close(); } catch (e) { /* already closed */ } }
  // the automatic quality decision
  const res = m && m.result_json ? JSON.parse(m.result_json) : {}, f = out.summary.facts || {}, p = CATALOG[c.package] || {};
  // a customer's first REAL report (fictional examples they tried do not count, and are never held for this reason)
  const first = !c.example && !(await env.DB.prepare("SELECT 1 FROM cases WHERE org_id=? AND released_at IS NOT NULL AND example IS NULL AND id<>?").bind(c.org_id, c.id).first());
  const qc = assess({ ...f, findings: out.summary.findings, buildErrors: out.summary.pageErrors, notes: out.summary.notes, mapping: { status: m ? m.status : null },
    readiness: res.readiness, resale: out.summary.resale, productOnly: !!(res.opts && res.opts.productOnly),
    ltAssumedShare: out.summary.resale ? out.summary.resale.ltAssumedShare : f.ltAssumedShare }, // a business that buys in: the lead times its reordering advice uses (measured from its orders)
    { review: c.review_mode || p.review || 'consultant', firstReport: first, reviewFirstReports: env.REVIEW_FIRST_REPORTS === 'on', example: !!c.example, today: env.TEST_MODE === '1' && env.QC_TODAY ? env.QC_TODAY : undefined });
  out.summary.qc = qc;
  // internal report-quality score (28 Dec 2026): from the same facts as the quality check; owner only, never decides release
  try { const sh = out.summary.shadowInsights, held = sh && Array.isArray(sh.dead) ? sh.dead.length - (out.summary.deadBoughtShown || []).length : null;
    out.summary.reportQuality = reportQuality({ ...f, findings: out.summary.findings, buildErrors: out.summary.pageErrors, notes: out.summary.notes, readiness: res.readiness, productOnly: !!(res.opts && res.opts.productOnly),
      ltAssumedShare: out.summary.resale ? out.summary.resale.ltAssumedShare : f.ltAssumedShare }, { heldBackDead: held }); } catch (e) { out.summary.reportQuality = null; }
  const name = `${c.title} - ${c.package === 'health-check' ? 'SCIE Health Check' : c.package === 'monitor' ? 'SCIE Monitor' : 'SCIE Diagnostic'}.pdf`.replace(/[\\/:*?"<>|]/g, ' '), bt = now(), summary = fitSummary(out.summary, 60000); // always valid JSON (28 Dec 2026: was a 60,000-character cut)
  let fid;
  if (prev) { // a draft built earlier is rebuilt in place: drafts are not frozen; approval is what freezes a version
    const sha = await store(env, prev.r2_key, out.pdf, 'application/pdf');
    if (out.results && !out.results.error) await putResults(env, prev.r2_key, out.results, c.package);
    await env.DB.prepare('UPDATE files SET size=?, sha256=?, name=?, built_at=?, summary_json=?, qc_level=?, qc_json=?, built_commentary=? WHERE id=?').bind(out.pdf.byteLength, sha, name, bt, summary, qc.level, JSON.stringify(qc), prev.commentary || '', prev.id).run(); fid = prev.id;
  } else {
    fid = id('f_'); const key = keyFor(c.org_id, c.id, 'report', fid), sha = await store(env, key, out.pdf, 'application/pdf');
    if (out.results && !out.results.error) await putResults(env, key, out.results, c.package);
    const ver = ((await env.DB.prepare("SELECT max(version) v FROM files WHERE case_id=? AND kind='report'").bind(c.id).first()).v || 0) + 1;
    await env.DB.prepare("INSERT INTO files (id,case_id,org_id,kind,name,size,sha256,r2_key,content_type,source,uploaded_by,uploaded_at,version,report_status,built_at,summary_json,qc_level,qc_json,built_commentary) VALUES (?,?,?,'report',?,?,?,?,'application/pdf','scie',?,?,?,'draft',?,?,?,?,'')")
      .bind(fid, c.id, c.org_id, name, out.pdf.byteLength, sha, key, j.requested_by || 'system', bt, ver, bt, summary, qc.level, JSON.stringify(qc)).run();
  }
  await env.DB.prepare("UPDATE render_jobs SET status='done', finished_at=?, token_hash=NULL, file_id=?, next_attempt_at=NULL WHERE id=?").bind(now(), fid, jid).run();
  await audit(env, null, 'report.built', { org: c.org_id, case: c.id, detail: `${name} (${out.pdf.byteLength} bytes; quality ${qc.level}${qc.rules.length ? ': ' + qc.rules.map(r => r.id).join(', ') : ''})` });
  let outcome = 'review';
  if (j.reason === 'submitted' && !c.example) outcome = await afterBuild(env, c, fid, qc);
  else if (j.reason === 'example' && c.example) { // fictional: always delivered, labelled, with the quality decision shown to the customer
    await env.DB.prepare("UPDATE files SET report_status='approved', approved_at=?, approved_by='system' WHERE id=?").bind(now(), fid).run();
    const f = await env.DB.prepare('SELECT * FROM files WHERE id=?').bind(fid).first(); await releaseReport(env, null, c, f, { mode: 'example' }); outcome = 'example'; }
  return { file: fid, summary: out.summary, bytes: out.pdf.byteLength, qc, outcome };
}

// What happens to an automatically built report: released (GREEN, allowed), or held with the customer and consultant told why
async function afterBuild(env, c, fid, qc) {
  const url = await siteUrl(env), members = (await env.DB.prepare('SELECT u.email, u.name FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.org_id=? AND u.disabled_at IS NULL').bind(c.org_id).all()).results;
  const tell = async (subject, body) => { for (const m of members) await sendMail(env, m.email, subject, `Hello ${m.name},\n\n${body}\n\nChain Genius Consulting`); };
  if (autoRelease(env, qc)) {
    await env.DB.prepare("UPDATE files SET report_status='approved', approved_at=?, approved_by='system' WHERE id=?").bind(now(), fid).run();
    await audit(env, null, 'report.approved_automatically', { org: c.org_id, case: c.id, detail: 'quality GREEN: every release rule passed' });
    const f = await env.DB.prepare('SELECT * FROM files WHERE id=?').bind(fid).first(), cc = await env.DB.prepare('SELECT * FROM cases WHERE id=?').bind(c.id).first();
    // an assessment sent unpaid under the earlier invoice terms (before Stripe only, 22 Dec 2026): approved, but released only once
    // the owner records the payment
    const hold = await paymentHold(env, cc);
    if (hold) { await env.DB.prepare('UPDATE cases SET status_note=?, updated_at=? WHERE id=?').bind(`Your report is ready and will be released as soon as payment for ${hold.name} (${priceText(hold)}) is received.`, now(), c.id).run();
      await audit(env, null, 'report.held_for_payment', { org: c.org_id, case: c.id, detail: `${hold.product}: approved automatically (quality GREEN); released when the payment is recorded` }); return 'held-payment'; }
    await releaseReport(env, null, cc, f, { mode: 'automatic' }); return 'released';
  }
  const ids = qc.rules.map(r => r.id).join(',');
  if (qc.level === 'red' && qc.customerCanFix) { // the customer can fix it: they are told exactly what is needed
    const why = qc.rules.filter(r => r.level === 'red').map(r => '- ' + r.text).join('\n');
    await env.DB.prepare("UPDATE cases SET status='more-data', status_note=?, hold_rules=?, updated_at=? WHERE id=?").bind('SCIE needs more information before your report can be prepared: ' + qc.rules.filter(r => r.level === 'red').map(r => r.text).join(' '), ids, now(), c.id).run();
    await tell(`More information needed: ${c.title}`, `SCIE checked your data for "${c.title}" and needs a little more before your report can be prepared:\n\n${why}\n\nSign in to see what to add, add it, and send the assessment again:\n${url}/`);
    await audit(env, null, 'report.held', { org: c.org_id, case: c.id, detail: `RED, customer to act: ${ids}` }); return 'customer';
  }
  await env.DB.prepare("UPDATE cases SET status='analysing', status_note=?, hold_rules=?, updated_at=? WHERE id=?").bind(qc.rules.some(r => r.id === 'P-CONSULTANT') ? 'Your consultant is reviewing your report and adding commentary.' : 'Your report is being checked before it is released.', ids, now(), c.id).run();
  await tell(`Your report is being checked: ${c.title}`, qc.rules.some(r => r.id === 'P-CONSULTANT')
    ? `Your report for "${c.title}" has been prepared. Your consultant is now reviewing it and adding commentary. We will email you as soon as it is released.`
    : `Your report for "${c.title}" has been prepared and is being checked before it is released. We will email you as soon as it is ready. You do not need to do anything.`);
  if (env.ADMIN_EMAIL) await sendMail(env, env.ADMIN_EMAIL, `Report held for review (${qc.level.toUpperCase()}): ${c.id}`, `The report for ${c.title} (${c.id}) was built and is held for you:\n\n${qc.rules.map(r => `- ${r.id}: ${r.text}`).join('\n')}\n\nReview it in the admin area, add commentary if useful, then approve and release, or ask the customer for more data. Nothing has been sent to the customer.`);
  await audit(env, null, 'report.held', { org: c.org_id, case: c.id, detail: `${qc.level.toUpperCase()}: ${ids}` }); return 'held';
}

// The scheduled step (every 5 minutes) and the immediate run after sending: claims and runs jobs until none is waiting, the
// concurrency limit is reached, or the time budget is spent.
export async function runQueue(env, { launch, limit = 5, budgetMs = 240000 } = {}) {
  await siteUrl(env); // a scheduled run learns the portal's recorded address before checking it can build
  const done = [], t0 = Date.now();
  while (done.length < limit && Date.now() - t0 < budgetMs) {
    const j = await claim(env); if (!j) break;
    try { const r = await runJob(env, j.id, { launch, waitForRate: budgetMs > 60000 }); done.push({ job: j.id, ok: true, qc: r.qc.level, outcome: r.outcome }); }
    catch (e) { done.push({ job: j.id, ok: false, error: e.message, retry: e.code === 'build_retry' });
      const c = await env.DB.prepare('SELECT * FROM cases WHERE id=?').bind(j.case_id).first();
      if (c && e.code !== 'build_retry' && !c.example) { // the customer hears once, plainly, that the report is delayed and nothing is needed from them
        await env.DB.prepare('UPDATE cases SET status_note=?, updated_at=? WHERE id=?').bind('Your report is taking longer than usual. Your consultant has been told and will be in touch; you do not need to do anything.', now(), c.id).run();
        for (const m of (await env.DB.prepare('SELECT u.email, u.name FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.org_id=? AND u.disabled_at IS NULL').bind(c.org_id).all()).results)
          await sendMail(env, m.email, `Your report is delayed: ${c.title}`, `Hello ${m.name},\n\nPreparing your report for "${c.title}" is taking longer than usual. Your consultant has been told and will be in touch. You do not need to do anything, and nothing you sent has been lost.\n\nChain Genius Consulting`); }
      if (env.ADMIN_EMAIL && c && e.code !== 'build_retry') await sendMail(env, env.ADMIN_EMAIL, `Report could not be prepared: ${c.id}`, `SCIE could not prepare the report for ${c.title} (${c.id}).\n\nReason: ${e.message}\n\nOpen the case in the admin area to fix the cause, or upload a PDF by hand.`); }
  }
  return done;
}
