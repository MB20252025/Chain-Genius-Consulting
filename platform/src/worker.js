// Chain Genius customer platform: one Cloudflare Worker serving the portal (static files) and its API.
// Storage: D1 (accounts, cases, records) and R2 (customer files and reports). See ../PLATFORM.md.
import { checkCapacity, capacityText } from './lib/capacity.js';
import { Router, withSecurity, errorResponse, checkMutation, clientIp, json } from './lib/http.js';
import { loadSession, requireAdmin } from './lib/auth.js';
import { authRoutes } from './routes/auth.js';
import { customerRoutes } from './routes/customer.js';
import { adminRoutes } from './routes/admin.js';
import { renderRoutes } from './routes/render.js';
import { billingRoutes } from './routes/billing.js';
import { demoRoutes } from './routes/demo.js';
import { ownerRoutes, publicPriceRoutes } from './routes/owner.js';
import { headingRoutes } from './routes/headings.js';
import { upgradeRoutes } from './routes/upgrade.js';
import { quoteRoutes } from './routes/quotes.js';
import { testCentreRoutes } from './routes/testcentre.js';
import { ownerSummary } from './lib/owner-summary.js';
import { jobFromToken, runQueue, healStuck } from './lib/render-jobs.js';
import { learnOrigin } from './lib/site.js';
import { withSettings } from './lib/settings.js';
import { d1Files } from './lib/d1-files.js';
import { isVideo, videoResponse } from './lib/media-range.js';
import { counted, record, report as queryReport } from './lib/measure.js';
import { retryOutbox } from './lib/mail.js';
import { remind } from './lib/reminders.js';
import { sweep, retentionReminders } from './lib/retention.js';
import { sendMail } from './lib/mail.js';
import { siteUrl } from './lib/site.js';
import { audit } from './lib/audit.js';
const keepReminders = (env, at) => retentionReminders(env, at || undefined, { sendMail, siteUrl, audit });
import { monitorDaily } from './lib/monitor.js';
import { stripe } from './lib/stripe.js';
import { paymentsOn } from './lib/catalog.js';
import { HttpError } from './lib/util.js';

const router = new Router();
authRoutes(router); customerRoutes(router); adminRoutes(router); renderRoutes(router); billingRoutes(router); demoRoutes(router); ownerRoutes(router); publicPriceRoutes(router); headingRoutes(router); quoteRoutes(router); testCentreRoutes(router); upgradeRoutes(router);
router.on('POST', '/api/admin/retention/run', async ctx => { requireAdmin(ctx); return json(await sweep(ctx.env)); });
router.on('GET', '/api/health', async ctx => json({ ok: true, db: !!(await ctx.env.DB.prepare('SELECT 1 x').first()), environment: ctx.env.ENVIRONMENT === 'staging' ? 'staging' : 'production' }));
// Test-only: run the retention sweep as if at a given time. Registered only when TEST_MODE=1 (never set in wrangler.toml).
const testRouter = new Router();
testRouter.on('POST', '/api/test/sweep', async ctx => json(await sweep(ctx.env, new URL(ctx.req.url).searchParams.get('at'))));
testRouter.on('POST', '/api/test/jobs-due', async ctx => json((await ctx.env.DB.prepare("UPDATE render_jobs SET next_attempt_at=NULL WHERE status='queued'").run()).meta)); // test only: skip the back-off wait
testRouter.on('POST', '/api/test/owner-summary', async ctx => { const q = new URL(ctx.req.url).searchParams; return json(await ownerSummary(ctx.env, q.get('at') ? new Date(q.get('at')) : new Date(), { force: q.get('force') === '1' })); }); // test only
testRouter.on('GET', '/api/test/query-counts', async () => json(queryReport()));
testRouter.on('POST', '/api/test/queue', async ctx => json(await runQueue(ctx.env)));
// test only (29 Dec 2026): a submission cut off after its status was saved (no build, submitted 10 minutes ago), and the scheduled repair
testRouter.on('POST', '/api/test/cut-submission', async ctx => { const id = new URL(ctx.req.url).searchParams.get('case');
  await ctx.env.DB.batch([ctx.env.DB.prepare('DELETE FROM render_jobs WHERE case_id=?').bind(id), ctx.env.DB.prepare("UPDATE cases SET status='analysing', submitted_at=? WHERE id=?").bind(new Date(Date.now() - 600000).toISOString(), id)]); return json({ ok: true }); });
testRouter.on('POST', '/api/test/heal', async ctx => json({ healed: await healStuck(ctx.env) }));
testRouter.on('POST', '/api/test/mail-retry', async ctx => { const b = await ctx.req.json().catch(() => ({})); return json(await retryOutbox(ctx.env, { at: b.at ? Date.parse(b.at) : Date.now() })); });
// test only: makes a sent assessment look like one sent unpaid under the earlier invoice terms (before Stripe only, 22 Dec 2026)
testRouter.on('POST', '/api/test/legacy-unpaid', async ctx => json((await ctx.env.DB.prepare('UPDATE cases SET entitlement_id=NULL WHERE id=? AND submitted_at IS NOT NULL').bind(new URL(ctx.req.url).searchParams.get('case')).run()).meta));
testRouter.on('POST', '/api/test/error', async () => { throw new Error('test failure'); });
testRouter.on('POST', '/api/test/monitor-daily', async ctx => { const at = new URL(ctx.req.url).searchParams.get('at'); return json(await monitorDaily(ctx.env, { at: at || undefined, cancelAtStripe: paymentsOn(ctx.env) ? sid => stripe(ctx.env, 'DELETE', '/v1/subscriptions/' + encodeURIComponent(sid)) : null })); });
testRouter.on('POST', '/api/test/remind', async ctx => json(await remind(ctx.env, new URL(ctx.req.url).searchParams.get('at'))));
testRouter.on('POST', '/api/test/retention-remind', async ctx => json({ sent: await keepReminders(ctx.env, new URL(ctx.req.url).searchParams.get('at')) }));

async function api(req, env, exec) {
  const url = new URL(req.url), ctx = { req, env, exec, ip: clientIp(req), user: null };
  try {
    checkMutation(req);
    let m = router.match(req.method, url.pathname);
    if (!m && env.TEST_MODE === '1') m = testRouter.match(req.method, url.pathname);
    if (!m) throw new HttpError(404, 'Not found.', 'not_found');
    if (m.methodNotAllowed) throw new HttpError(405, 'Method not allowed.', 'method');
    await loadSession(ctx);
    return await m.handler(ctx, m.params);
  } catch (e) {
    // unexpected errors are recorded (route, message, first lines of the stack: never request bodies or customer data)
    if (!(e instanceof HttpError)) try { await env.DB.prepare('INSERT INTO errors (at,route,message,stack) VALUES (?,?,?,?)').bind(new Date().toISOString(), req.method + ' ' + url.pathname.replace(/[A-Za-z0-9_-]{20,}/g, ':id'), String(e && e.message || e).slice(0, 300), String(e && e.stack || '').split('\n').slice(0, 4).join('\n').slice(0, 600)).run(); } catch (x) { /* the log must never hide the error */ }
    return errorResponse(e); }
}

export default {
  async fetch(req, env, exec) {
    env = withStorage(env); const qc = env.TEST_MODE === '1' ? { n: 0 } : null; if (qc) env = { ...env, DB: counted(env.DB, qc) };
    try { return await handle(req, env, exec); } finally { if (qc) record(req.method + ' ' + new URL(req.url).pathname, qc.n); }
  },
  async scheduled(event, env, ctx) { return scheduled(event, await withSettings(withStorage(env)), ctx); }
};
// files in R2 when the portal has a bucket; otherwise in the D1 database (Workers Free, no payment method: lib/d1-files.js)
const withStorage = env => env.FILES && env.FILES_IN_D1 !== '1' ? env : { ...env, FILES: d1Files(env.DB) };
async function handle(req, env, exec) {
    const url = new URL(req.url);
    // the free workers.dev address also answers plain http: send it to https before anything else happens
    if (url.protocol === 'http:' && url.hostname.endsWith('.workers.dev')) { url.protocol = 'https:'; return new Response(null, { status: 308, headers: { Location: url.href } }); }
    await learnOrigin(env, req);
    if (url.pathname.startsWith('/api/')) return withSecurity(await api(req, await withSettings(env), exec));
    const res = url.pathname.startsWith('/scie/') ? null : await env.ASSETS.fetch(req);
    if (isVideo(url.pathname)) return withSecurity(await videoResponse(req, res), { noStore: false }); // byte ranges for Safari (lib/media-range.js)
    if (url.pathname.startsWith('/scie/')) { // the SCIE app: for the consultant (and the platform's own report renderer)
      // the platform's own report renderer, holding a running job's token, may open SCIE (it reads only that job's case)
      if (req.headers.get('X-CG-Render') && await jobFromToken(env, req.headers.get('X-CG-Render'))) return withSecurity(await env.ASSETS.fetch(req), { scie: true, noStore: true });
      const ctx = { req, env, ip: clientIp(req), user: null }; await loadSession(ctx);
      // SCIE itself is for the consultant only (13 Dec 2026: no internal engine screens for customers); customers get reports
      const adminOk = ctx.user && ctx.user.role === 'admin' && ctx.user.totp_enabled && ctx.session.mfa_ok;
      if (!adminOk) return withSecurity(Response.redirect(new URL('/signin.html', url).href, 302));
      return withSecurity(await env.ASSETS.fetch(req), { scie: true, noStore: true });
    }
    return withSecurity(res, { noStore: /\.html$|\/$/.test(url.pathname) });
}
// 03:17 daily: retention sweep and customer reminders. Every 5 minutes: queued report builds and retries (lib/render-jobs.js).
async function scheduled(event, env, ctx) {
    const beat = (name, detail) => env.DB.prepare('INSERT INTO heartbeats (name,at,detail) VALUES (?,?,?) ON CONFLICT(name) DO UPDATE SET at=excluded.at, detail=excluded.detail').bind(name, new Date().toISOString(), String(detail).slice(0, 500)).run();
    const work = event.cron === '17 3 * * *' ? Promise.all([sweep(env), remind(env), keepReminders(env).catch(() => []), ownerSummary(env).then(r => r.sent ? beat('summary', `weekly summary sent (${r.attention} to look at)`) : null).catch(e => beat('summary', 'not sent: ' + String(e && e.message || e))), checkCapacity(env).then(c => beat('capacity', capacityText(c) + (c.emailed ? ' (owner emailed)' : ''))).catch(e => beat('capacity', 'not checked: ' + String(e && e.message || e))), monitorDaily(env, { cancelAtStripe: paymentsOn(env) ? sid => stripe(env, 'DELETE', '/v1/subscriptions/' + encodeURIComponent(sid)) : null })]).then(([s, r, , m]) => beat('daily', `retention: ${JSON.stringify(s).slice(0, 200)}; reminders: ${r.length}; monitor: ${m.issued} issued, ${m.ended} ended`))
      : Promise.all([healStuck(env).catch(() => 0).then(() => runQueue(env, { limit: Math.max(1, Math.min(5, +env.QUEUE_JOBS_PER_RUN || 5)) }).then(d => beat('reports', `${d.length} build(s): ${d.map(x => x.ok ? x.qc + '/' + x.outcome : 'failed').join(', ')}`))),
          retryOutbox(env).then(r => r.retried ? beat('email', `retried ${r.retried}, sent ${r.sent}`) : null)]);
    ctx.waitUntil(work.catch(e => beat('error', String(e && e.message || e)).catch(() => null)));
}
