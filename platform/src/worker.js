// Chain Genius customer platform: one Cloudflare Worker serving the portal (static files) and its API.
// Storage: D1 (accounts, cases, records) and R2 (customer files and reports). See ../PLATFORM.md.
import { Router, withSecurity, errorResponse, checkMutation, clientIp, json } from './lib/http.js';
import { loadSession, requireAdmin } from './lib/auth.js';
import { authRoutes } from './routes/auth.js';
import { customerRoutes } from './routes/customer.js';
import { adminRoutes } from './routes/admin.js';
import { renderRoutes } from './routes/render.js';
import { billingRoutes } from './routes/billing.js';
import { jobFromToken, runQueue } from './lib/render-jobs.js';
import { remind } from './lib/reminders.js';
import { sweep } from './lib/retention.js';
import { HttpError } from './lib/util.js';

const router = new Router();
authRoutes(router); customerRoutes(router); adminRoutes(router); renderRoutes(router); billingRoutes(router);
router.on('POST', '/api/admin/retention/run', async ctx => { requireAdmin(ctx); return json(await sweep(ctx.env)); });
router.on('GET', '/api/health', async ctx => json({ ok: true, db: !!(await ctx.env.DB.prepare('SELECT 1 x').first()) }));
// Test-only: run the retention sweep as if at a given time. Registered only when TEST_MODE=1 (never set in wrangler.toml).
const testRouter = new Router();
testRouter.on('POST', '/api/test/sweep', async ctx => json(await sweep(ctx.env, new URL(ctx.req.url).searchParams.get('at'))));
testRouter.on('POST', '/api/test/queue', async ctx => json(await runQueue(ctx.env)));
testRouter.on('POST', '/api/test/remind', async ctx => json(await remind(ctx.env, new URL(ctx.req.url).searchParams.get('at'))));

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
  } catch (e) { return errorResponse(e); }
}

export default {
  async fetch(req, env, exec) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) return withSecurity(await api(req, env, exec));
    const res = url.pathname.startsWith('/scie/') ? null : await env.ASSETS.fetch(req);
    if (url.pathname.startsWith('/scie/')) { // the SCIE app: for the consultant, and for customers exploring the example businesses
      // the platform's own report renderer, holding a running job's token, may open SCIE (it reads only that job's case)
      if (req.headers.get('X-CG-Render') && await jobFromToken(env, req.headers.get('X-CG-Render'))) return withSecurity(await env.ASSETS.fetch(req), { scie: true, noStore: true });
      const ctx = { req, env, ip: clientIp(req), user: null }; await loadSession(ctx);
      const mfaOk = ctx.user && (!ctx.user.totp_enabled || ctx.session.mfa_ok), adminOk = ctx.user && ctx.user.role === 'admin' && ctx.user.totp_enabled && ctx.session.mfa_ok;
      if (!ctx.user || !mfaOk || (ctx.user.role === 'admin' && !adminOk)) return withSecurity(Response.redirect(new URL('/', url).href, 302));
      return withSecurity(await env.ASSETS.fetch(req), { scie: true, noStore: true });
    }
    return withSecurity(res, { noStore: /\.html$|\/$/.test(url.pathname) });
  },
  // 03:17 daily: retention sweep and customer reminders. Every 5 minutes: queued report builds and retries (lib/render-jobs.js).
  async scheduled(event, env, ctx) { ctx.waitUntil(event.cron === '17 3 * * *' ? Promise.all([sweep(env), remind(env)]) : runQueue(env)); }
};
