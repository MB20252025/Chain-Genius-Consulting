// Automatic report builds (owner brief 13 Dec 2026, sections 1 and 4). A build runs SCIE on the case's matched files in a
// headless browser and stores the result as a DRAFT report: the consultant still reviews the findings, adds commentary,
// approves and releases. Nothing reaches the customer without that approval.
// Builds start when the consultant asks, or automatically (hourly) for an assessment the customer has sent with a complete
// matching. They need Cloudflare Browser Rendering (the BROWSER binding) and APP_URL (the portal's own address, which the
// headless browser opens). Without them a build fails with a plain reason and the consultant can still upload a PDF by hand.
import puppeteer from '@cloudflare/puppeteer';
import { now, id, randomToken, sha256Hex, HttpError, bad } from './util.js';
import { keyFor, store } from './files.js';
import { audit } from './audit.js';
import { sendMail } from './mail.js';
import { renderReport } from './report-render.js';

const TOKEN_MINUTES = 15, MAX_ATTEMPTS = 2;
const minutesFrom = (iso, m) => new Date(Date.parse(iso) + m * 60000).toISOString();

export async function jobFromToken(env, token) { // the render API's only way in: a running job's token
  if (!token || token.length < 30 || token.length > 100) return null;
  const j = await env.DB.prepare("SELECT * FROM render_jobs WHERE token_hash=? AND status='running'").bind(await sha256Hex(token)).first();
  return j && j.expires_at > now() ? j : null;
}
export async function queueBuild(env, c, { reason, by }) {
  const open = await env.DB.prepare("SELECT id FROM render_jobs WHERE case_id=? AND status IN ('queued','running')").bind(c.id).first();
  if (open) return open.id;
  const jid = id('j_'); await env.DB.prepare("INSERT INTO render_jobs (id,case_id,org_id,status,reason,requested_by,created_at) VALUES (?,?,?,'queued',?,?,?)").bind(jid, c.id, c.org_id, reason, by || 'system', now()).run();
  return jid;
}
export function buildReady(env) {
  if (!env.BROWSER) return 'Automatic PDF reports need Cloudflare Browser Rendering (the BROWSER binding), which is not set up for this portal. Upload the PDF by hand, or ask the owner to turn it on.';
  if (!env.APP_URL && !env.RENDER_BASE) return 'Automatic PDF reports need APP_URL (the portal\'s own address) to be set.';
  return null;
}
const draftOf = async (env, caseId) => env.DB.prepare("SELECT * FROM files WHERE case_id=? AND kind='report' AND report_status='draft' AND source='scie' AND deleted_at IS NULL ORDER BY version DESC LIMIT 1").bind(caseId).first();

// Runs one job now. Returns { file, summary } or throws with a plain reason (also stored on the job).
export async function runJob(env, jid, { launch } = {}) {
  const j = await env.DB.prepare('SELECT * FROM render_jobs WHERE id=?').bind(jid).first(); if (!j) throw new HttpError(404, 'Job not found.');
  const c = await env.DB.prepare('SELECT * FROM cases WHERE id=?').bind(j.case_id).first();
  const fail = async msg => { await env.DB.prepare("UPDATE render_jobs SET status='failed', finished_at=?, error=?, token_hash=NULL WHERE id=?").bind(now(), msg.slice(0, 500), jid).run();
    await audit(env, null, 'report.build_failed', { org: j.org_id, case: j.case_id, detail: msg.slice(0, 300) }); return new HttpError(422, msg, 'build_failed'); };
  const notReady = buildReady(env); if (notReady && !launch) throw await fail(notReady);
  if (!c || c.data_deleted_at) throw await fail('The data for this assessment has been deleted.');
  const m = await env.DB.prepare('SELECT status FROM mappings WHERE case_id=?').bind(c.id).first();
  if (m && m.status === 'needs-confirmation') throw await fail('Some matches still wait for confirmation. Review the matching first: unconfirmed matches are never analysed.');
  const token = randomToken(32), t = now();
  await env.DB.prepare("UPDATE render_jobs SET status='running', token_hash=?, expires_at=?, started_at=?, attempts=attempts+1, error=NULL WHERE id=?").bind(await sha256Hex(token), minutesFrom(t, TOKEN_MINUTES), t, jid).run();
  const prev = await draftOf(env, c.id), org = await env.DB.prepare('SELECT name FROM orgs WHERE id=?').bind(c.org_id).first();
  let browser = null, out;
  try {
    browser = launch ? await launch() : await puppeteer.launch(env.BROWSER);
    out = await renderReport(browser, { base: (env.RENDER_BASE || env.APP_URL).replace(/\/$/, ''), token, customerName: c.example ? null : org && org.name,
      commentary: prev && prev.commentary, consultant: env.CONSULTANT_NAME || 'Chain Genius Consulting' });
  } catch (e) { throw await fail('The report could not be built: ' + String(e && e.message || e).slice(0, 400)); }
  finally { if (browser) try { await browser.close(); } catch (e) { /* already closed */ } }
  const name = `${c.title} - SCIE Diagnostic.pdf`.replace(/[\\/:*?"<>|]/g, ' '), bt = now(), summary = JSON.stringify(out.summary).slice(0, 60000);
  let fid;
  if (prev) { // a draft built earlier is rebuilt in place: drafts are not frozen; approval is what freezes a version
    const sha = await store(env, prev.r2_key, out.pdf, 'application/pdf');
    await env.DB.prepare('UPDATE files SET size=?, sha256=?, name=?, built_at=?, summary_json=? WHERE id=?').bind(out.pdf.byteLength, sha, name, bt, summary, prev.id).run(); fid = prev.id;
  } else {
    fid = id('f_'); const key = keyFor(c.org_id, c.id, 'report', fid), sha = await store(env, key, out.pdf, 'application/pdf');
    const ver = ((await env.DB.prepare("SELECT max(version) v FROM files WHERE case_id=? AND kind='report'").bind(c.id).first()).v || 0) + 1;
    await env.DB.prepare("INSERT INTO files (id,case_id,org_id,kind,name,size,sha256,r2_key,content_type,source,uploaded_by,uploaded_at,version,report_status,built_at,summary_json) VALUES (?,?,?,'report',?,?,?,?,'application/pdf','scie',?,?,?,'draft',?,?)")
      .bind(fid, c.id, c.org_id, name, out.pdf.byteLength, sha, key, j.requested_by || 'system', bt, ver, bt, summary).run();
  }
  await env.DB.prepare("UPDATE render_jobs SET status='done', finished_at=?, token_hash=NULL, file_id=? WHERE id=?").bind(now(), fid, jid).run();
  await audit(env, null, 'report.built', { org: c.org_id, case: c.id, detail: `${name} (${out.pdf.byteLength} bytes)` });
  return { file: fid, summary: out.summary, bytes: out.pdf.byteLength };
}

// The hourly step: queued builds (and one retry of a failed automatic build). Tells the consultant what is ready or what failed.
export async function runQueue(env, { launch, limit = 3 } = {}) {
  const jobs = (await env.DB.prepare("SELECT * FROM render_jobs WHERE status='queued' OR (status='running' AND expires_at<?) OR (status='failed' AND reason='submitted' AND attempts<? AND error NOT LIKE '%confirmation%' AND error NOT LIKE '%need%') ORDER BY created_at LIMIT ?").bind(now(), MAX_ATTEMPTS, limit).all()).results;
  const done = [];
  for (const j of jobs) {
    const c = await env.DB.prepare('SELECT * FROM cases WHERE id=?').bind(j.case_id).first();
    try { const r = await runJob(env, j.id, { launch }); done.push({ job: j.id, ok: true });
      const acts = (r.summary.findings || []).filter(f => /^Act now/.test(f.tier)).length;
      if (env.ADMIN_EMAIL && c) await sendMail(env, env.ADMIN_EMAIL, `Draft report ready to review: ${c.id}`, `SCIE has analysed ${c.title} (${c.id}) and prepared a draft report: ${(r.summary.findings || []).length} findings, ${acts} to act on now.\n\nReview the findings, add your commentary, then approve and release it in the admin area. Nothing has been sent to the customer.`);
    } catch (e) { done.push({ job: j.id, ok: false, error: e.message });
      if (env.ADMIN_EMAIL && c) await sendMail(env, env.ADMIN_EMAIL, `Report could not be prepared: ${c.id}`, `SCIE could not prepare the draft report for ${c.title} (${c.id}).\n\nReason: ${e.message}\n\nOpen the case in the admin area to fix the cause, or upload a PDF by hand.`); }
  }
  return done;
}
