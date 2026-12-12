// Passwords and one-time codes, using only the runtime's Web Crypto (no cryptography written here).
import { enc, hex, b64url, randomBytes } from './util.js';

export const PBKDF2_ITER = 100000; // the Workers runtime's maximum for PBKDF2
export async function hashPassword(pw, saltB64 = null, iter = PBKDF2_ITER) {
  const salt = saltB64 ? Uint8Array.from(atob(saltB64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((saltB64.length + 3) % 4)), c => c.charCodeAt(0)) : randomBytes(16);
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256);
  return { hash: b64url(bits), salt: b64url(salt), iter };
}
export function safeEqual(a, b) { // constant-time for equal lengths
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0;
}
export async function verifyPassword(pw, user) {
  const { hash } = await hashPassword(pw, user.pw_salt, user.pw_iter); return safeEqual(hash, user.pw_hash);
}
export function passwordProblem(pw, email) {
  if (typeof pw !== 'string' || pw.length < 12) return 'Use at least 12 characters.';
  if (pw.length > 200) return 'That password is too long.';
  if (email && pw.toLowerCase().includes(String(email).split('@')[0].toLowerCase()) && String(email).split('@')[0].length >= 4) return 'Do not use your email address in your password.';
  if (/^(.)\1+$/.test(pw) || /^(password|qwerty|123456|letmein|chaingenius)/i.test(pw)) return 'Choose a less common password.';
  return null;
}

// TOTP (RFC 6238: HMAC-SHA1, 30 s, 6 digits), compatible with Google Authenticator, Microsoft Authenticator and others.
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(bytes) { let bits = 0, val = 0, out = ''; for (const b of bytes) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } } if (bits > 0) out += B32[(val << (5 - bits)) & 31]; return out; }
export function unbase32(s) { const out = []; let bits = 0, val = 0; for (const c of s.replace(/=+$/, '').toUpperCase()) { const i = B32.indexOf(c); if (i < 0) continue; val = (val << 5) | i; bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } } return new Uint8Array(out); }
export const newTotpSecret = () => base32(randomBytes(20));
export async function totpAt(secret, step) {
  const key = await crypto.subtle.importKey('raw', unbase32(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const msg = new ArrayBuffer(8); new DataView(msg).setUint32(4, step); new DataView(msg).setUint32(0, Math.floor(step / 2 ** 32));
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg)); const o = h[19] & 15;
  const code = ((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6; return String(code).padStart(6, '0');
}
// Returns the matched step (to refuse reuse) or null. Accepts one step either side for clock drift.
export async function checkTotp(secret, code, lastStep, t = Date.now()) {
  if (!/^\d{6}$/.test(String(code || ''))) return null; const s = Math.floor(t / 30000);
  for (const d of [0, -1, 1]) { const st = s + d; if (lastStep != null && st <= lastStep) continue; if (safeEqual(await totpAt(secret, st), String(code))) return st; }
  return null;
}
export { hex };
