// Small shared helpers. No dependencies: everything runs on the Workers runtime's Web APIs.
export const enc = new TextEncoder();
export const now = () => new Date().toISOString();
export const addDays = (iso, d) => new Date(Date.parse(iso) + d * 864e5).toISOString();
export const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const randomBytes = n => crypto.getRandomValues(new Uint8Array(n));
export const randomToken = (n = 32) => b64url(randomBytes(n));
export const id = (prefix = '') => prefix + hex(randomBytes(12));
export async function sha256Hex(data) { return hex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? enc.encode(data) : data)); }

const ALNUM = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function caseId() { // CG-YYYYMMDD-XXXX, the same form as the laptop case store (Stage 2)
  const d = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const r = randomBytes(4); return 'CG-' + d + '-' + [...r].map(b => ALNUM[b % ALNUM.length]).join('');
}

export class HttpError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code || 'error'; } }
export const bad = (m, c) => new HttpError(400, m, c || 'bad_request');
export const denied = (m = 'Please sign in.') => new HttpError(401, m, 'unauthenticated');
export const forbidden = (m = 'You do not have access to this.') => new HttpError(403, m, 'forbidden');
export const notFound = (m = 'Not found.') => new HttpError(404, m, 'not_found');

export function str(v, name, { min = 1, max = 500 } = {}) {
  if (typeof v !== 'string') throw bad(`${name} is required.`);
  const s = v.trim(); if (s.length < min) throw bad(`${name} is required.`); if (s.length > max) throw bad(`${name} is too long.`);
  return s;
}
export const isEmail = e => typeof e === 'string' && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
export function oneOf(v, list, name) { if (!list.includes(v)) throw bad(`${name} is not valid.`); return v; }

// Customer-visible pipeline. Kept in one place so the API, the portal and the admin area agree.
export const STATUSES = ['draft', 'submitted', 'checking', 'more-data', 'analysing', 'report-ready', 'closed', 'not-proceeding'];
export const PACKAGES = { 'health-check': 'Free Health Check', 'diagnostic-stock': 'SCIE Diagnostic: Stock',
  'diagnostic-manufacturing': 'SCIE Diagnostic: Manufacturing', 'quarterly-stock': 'Quarterly Stock Review: Stock',
  'quarterly-manufacturing': 'Quarterly Stock Review: Manufacturing', 'findings-review': 'Findings Review', 'custom': 'Custom Support' };
