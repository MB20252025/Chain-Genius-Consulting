// Files shared from Google Drive, OneDrive or SharePoint. The customer pastes a sharing link; the platform fetches the file
// itself when the link allows it ("anyone with the link"), following redirects only to the providers' own hosts. A link that
// needs a sign-in is kept for the consultant, and the customer is told how to share it or to upload the file instead.
import { bad } from './util.js';

const HOSTS = [/^drive\.google\.com$/, /^docs\.google\.com$/, /^drive\.usercontent\.google\.com$/, /^[a-z0-9-]+\.googleusercontent\.com$/,
  /^[a-z0-9-]+\.sharepoint\.com$/, /^[a-z0-9-]+-my\.sharepoint\.com$/, /^onedrive\.live\.com$/, /^1drv\.ms$/, /^api\.onedrive\.com$/,
  /^[a-z0-9-]+\.(files\.)?1drv\.com$/, /^[a-z0-9.-]+\.livefilestore\.com$/];
export const allowedHost = h => HOSTS.some(r => r.test(String(h).toLowerCase()));

export function parseLink(raw) {
  let u; try { u = new URL(String(raw).trim()); } catch { throw bad('That is not a valid link.', 'link'); }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) throw bad('Use the https sharing link from Google Drive, OneDrive or SharePoint.', 'link');
  const h = u.hostname.toLowerCase();
  if (h === 'drive.google.com') { const m = u.pathname.match(/\/file\/d\/([\w-]{10,})/) || [null, u.searchParams.get('id')];
    if (!m[1] || !/^[\w-]{10,}$/.test(m[1])) throw bad('Use the sharing link of a single file, not a folder.', 'link');
    return { provider: 'google-drive', fetchUrl: `https://drive.google.com/uc?export=download&id=${m[1]}`, url: u.href }; }
  if (h === 'docs.google.com') { const m = u.pathname.match(/\/spreadsheets\/d\/([\w-]{10,})/); if (!m) throw bad('Share a Google Sheets spreadsheet or a file in Google Drive.', 'link');
    return { provider: 'google-drive', fetchUrl: `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=xlsx`, url: u.href, nameHint: 'google-sheet.xlsx' }; }
  if (/\.sharepoint\.com$/.test(h)) { const f = new URL(u.href); f.searchParams.set('download', '1'); return { provider: 'sharepoint', fetchUrl: f.href, url: u.href }; }
  if (h === '1drv.ms' || h === 'onedrive.live.com') {
    const id = btoa(u.href).replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');
    return { provider: 'onedrive', fetchUrl: `https://api.onedrive.com/v1.0/shares/u!${id}/root/content`, url: u.href }; }
  throw bad('Links from Google Drive, OneDrive and SharePoint are supported. For anything else, download the file and upload it.', 'link');
}

function nameFrom(res, hint) {
  const cd = res.headers.get('Content-Disposition') || ''; const m = cd.match(/filename\*=UTF-8''([^;]+)/i) || cd.match(/filename="?([^";]+)"?/i);
  if (m) { try { return decodeURIComponent(m[1]); } catch { return m[1]; } } return hint || 'shared-file.xlsx';
}
// Returns { ok, buf, name } or { ok:false, status:'needs-access'|'too-large'|'failed', note }.
export async function fetchShared(link, maxBytes, fetchImpl = fetch) {
  let url = link.fetchUrl;
  for (let hop = 0; hop < 6; hop++) {
    const u = new URL(url); if (u.protocol !== 'https:' || !allowedHost(u.hostname)) return { ok: false, status: 'failed', note: 'The link redirected outside the file provider.' };
    let res; try { res = await fetchImpl(url, { redirect: 'manual', headers: { 'User-Agent': 'ChainGenius-Intake/1' } }); }
    catch { return { ok: false, status: 'failed', note: 'The file provider could not be reached.' }; }
    if ([301, 302, 303, 307, 308].includes(res.status)) { const loc = res.headers.get('Location'); if (!loc) break; url = new URL(loc, url).href; continue; }
    if (res.status === 401 || res.status === 403 || res.status === 404) return { ok: false, status: 'needs-access', note: 'The link needs a sign-in. Set sharing to "Anyone with the link can view", or upload the file.' };
    if (!res.ok) return { ok: false, status: 'failed', note: `The file provider answered ${res.status}.` };
    const ct = (res.headers.get('Content-Type') || '').toLowerCase();
    if (ct.includes('text/html')) return { ok: false, status: 'needs-access', note: 'The link opened a web page, not the file. Set sharing to "Anyone with the link can view", or upload the file.' };
    const len = +res.headers.get('Content-Length') || 0; if (len > maxBytes) return { ok: false, status: 'too-large', note: 'The file is larger than the upload limit.' };
    const reader = res.body.getReader(), parts = []; let total = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; total += value.length; if (total > maxBytes) { reader.cancel(); return { ok: false, status: 'too-large', note: 'The file is larger than the upload limit.' }; } parts.push(value); }
    const buf = new Uint8Array(total); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
    return { ok: true, buf: buf.buffer, name: nameFrom(res, link.nameHint) };
  }
  return { ok: false, status: 'failed', note: 'Too many redirects.' };
}
