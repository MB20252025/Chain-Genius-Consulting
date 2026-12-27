// Responses, security headers, cookies, request checks and a tiny router.
import { HttpError, bad } from './util.js';

export const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; " +
    "font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains'
};
// The SCIE app (served at /scie/ for the consultant) sets some inline styles in its views, so only there styles may be inline.
const SCIE_CSP = SECURITY_HEADERS['Content-Security-Policy'].replace("style-src 'self'", "style-src 'self' 'unsafe-inline'").replace("frame-ancestors 'none'", "frame-ancestors 'self'");
export function withSecurity(res, { noStore = true, scie = false } = {}) {
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!h.has(k)) h.set(k, v);
  if (scie) { h.set('Content-Security-Policy', SCIE_CSP); h.set('X-Frame-Options', 'SAMEORIGIN'); }
  if (noStore && !h.has('Cache-Control')) h.set('Cache-Control', 'no-store');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}
export const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } });
export const errorResponse = e => e instanceof HttpError ? json({ error: e.message, code: e.code, ...(e.buy ? { buy: e.buy } : {}) }, e.status)
  : (console.error(e && e.stack || e), json({ error: 'Something went wrong. Please try again.', code: 'server_error' }, 500));

export function cookieName(env) { return env.COOKIE_SECURE === 'false' ? 'cg_s' : '__Host-cg_s'; }
export function sessionCookie(env, token, maxAge) {
  const secure = env.COOKIE_SECURE === 'false' ? '' : '; Secure';
  return `${cookieName(env)}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}
// the Test Centre's customer session (27 Dec 2026): a separate cookie, honoured only alongside the owner's own session
export function testCookieName(env) { return env.COOKIE_SECURE === 'false' ? 'cg_t' : '__Host-cg_t'; }
export function testCookie(env, token, maxAge) {
  const secure = env.COOKIE_SECURE === 'false' ? '' : '; Secure';
  return `${testCookieName(env)}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}
export function readCookie(req, name) {
  const c = req.headers.get('Cookie') || ''; for (const part of c.split(/;\s*/)) { const i = part.indexOf('='); if (i > 0 && part.slice(0, i) === name) return part.slice(i + 1); }
  return null;
}

// Cross-site request protection for every state-changing API call: a custom header (which a cross-site form cannot send
// without a CORS preflight this API never grants) plus an Origin check when the browser sends one. Cookies are SameSite=Strict.
export function checkMutation(req) {
  if (['GET', 'HEAD'].includes(req.method)) return;
  if (new URL(req.url).pathname === '/api/payments/webhook') return; // server-to-server from the payment provider: authenticated by its signature instead
  if (req.headers.get('X-CG-Request') !== '1') throw new HttpError(403, 'Request refused.', 'csrf');
  const origin = req.headers.get('Origin'); if (origin && origin !== new URL(req.url).origin) throw new HttpError(403, 'Request refused.', 'csrf');
}
export async function readJson(req, max = 64 * 1024) {
  const len = +req.headers.get('Content-Length') || 0; if (len > max) throw bad('Request too large.');
  const t = await req.text(); if (t.length > max) throw bad('Request too large.');
  try { return t ? JSON.parse(t) : {}; } catch { throw bad('Request could not be read.'); }
}

export class Router {
  constructor() { this.routes = []; }
  on(method, pattern, handler) { const keys = []; const re = new RegExp('^' + pattern.replace(/:([a-zA-Z]+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '$'); this.routes.push({ method, re, keys, handler }); return this; }
  match(method, path) {
    let allowed = false;
    for (const r of this.routes) { const m = path.match(r.re); if (!m) continue; allowed = true; if (r.method !== method) continue;
      const params = {}; r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); }); return { handler: r.handler, params }; }
    return allowed ? { methodNotAllowed: true } : null;
  }
}
export const clientIp = req => req.headers.get('CF-Connecting-IP') || '0.0.0.0';
