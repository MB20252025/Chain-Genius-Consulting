// Shared-link intake (src/lib/links.js) with simulated provider responses: the sandbox cannot reach Google or Microsoft.
import { parseLink, fetchShared, allowedHost } from '../src/lib/links.js';
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m); };
const throws = f => { try { f(); return false; } catch { return true; } };
const res = (status, body, headers = {}) => new Response(body, { status, headers });
const PK = new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3]);

let l = parseLink('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing'); ok(l.provider === 'google-drive' && l.fetchUrl === 'https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnOp', 'K1 Google Drive file link converted to a download');
l = parseLink('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOp/edit#gid=0'); ok(l.fetchUrl.endsWith('/export?format=xlsx'), 'K2 Google Sheets exported as Excel');
l = parseLink('https://contoso.sharepoint.com/:x:/g/personal/ann/EaBc?e=xyz'); ok(l.provider === 'sharepoint' && new URL(l.fetchUrl).searchParams.get('download') === '1', 'K3 SharePoint link asks for the download');
l = parseLink('https://1drv.ms/x/s!AbCdEf'); ok(l.provider === 'onedrive' && l.fetchUrl.startsWith('https://api.onedrive.com/v1.0/shares/u!'), 'K4 OneDrive link uses the sharing API');
ok(throws(() => parseLink('https://drive.google.com/drive/folders/abc')), 'K5 folder links refused');
ok(throws(() => parseLink('https://user:pw@drive.google.com/file/d/abcdefghijklm')), 'K6 links with credentials refused');
ok(throws(() => parseLink('https://drive.google.com:8443/file/d/abcdefghijklm')), 'K7 links with a port refused');
ok(throws(() => parseLink('https://169.254.169.254/latest')) && throws(() => parseLink('https://localhost/x')), 'K8 internal addresses refused');
ok(!allowedHost('evil-sharepoint.com') && !allowedHost('sharepoint.com.evil.example') && allowedHost('contoso.sharepoint.com'), 'K9 host allowlist is exact');

let calls = [];
const g = parseLink('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view');
let r = await fetchShared(g, 1e6, async (u) => { calls.push(u); return calls.length === 1 ? res(303, null, { Location: 'https://drive.usercontent.google.com/download?id=1' }) : res(200, PK, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename="stock.xlsx"' }); });
ok(r.ok && r.name === 'stock.xlsx' && new Uint8Array(r.buf)[0] === 0x50 && calls.length === 2, 'K10 file collected through the provider\'s redirect, with its name');
r = await fetchShared(g, 1e6, async () => res(302, null, { Location: 'https://evil.example/steal' })); ok(!r.ok && r.status === 'failed', 'K11 redirect outside the providers is refused');
r = await fetchShared(g, 1e6, async () => res(302, null, { Location: 'http://drive.usercontent.google.com/x' })); ok(!r.ok, 'K12 redirect to plain http refused');
r = await fetchShared(g, 1e6, async () => res(200, '<html>Sign in</html>', { 'Content-Type': 'text/html' })); ok(!r.ok && r.status === 'needs-access', 'K13 a sign-in page is reported as needing access');
r = await fetchShared(g, 1e6, async () => res(403, 'no')); ok(!r.ok && r.status === 'needs-access', 'K14 403 reported as needing access');
r = await fetchShared(g, 10, async () => res(200, new Uint8Array(100), { 'Content-Type': 'application/octet-stream' })); ok(!r.ok && r.status === 'too-large', 'K15 file over the limit stopped while downloading');
r = await fetchShared(g, 10, async () => res(200, new Uint8Array(5), { 'Content-Length': '999999' })); ok(!r.ok && r.status === 'too-large', 'K16 declared size over the limit refused');
let n = 0; r = await fetchShared(g, 1e6, async () => (n++, res(302, null, { Location: 'https://drive.google.com/uc?x=' + n }))); ok(!r.ok && n <= 6, 'K17 redirect loops stopped');
r = await fetchShared(g, 1e6, async () => { throw new Error('offline'); }); ok(!r.ok && r.status === 'failed', 'K18 network failure reported, not thrown');
console.log(`\nplatform-links: ${pass} passed, ${fail} failed`); if (fail) process.exit(1);
