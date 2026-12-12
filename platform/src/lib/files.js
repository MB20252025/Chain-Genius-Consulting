// File checks and storage. Only Excel and CSV are accepted, by content, not by name. Password-protected Excel files are
// refused with instructions (SCIE does not decrypt files).
import { bad, sha256Hex } from './util.js';

export const maxBytes = env => (+env.MAX_UPLOAD_MB || 50) * 1048576;
function hasUtf16(bytes, word) { // look for a CFB directory name such as "EncryptedPackage" (UTF-16LE)
  const w = [...word].flatMap(c => [c.charCodeAt(0), 0]); const lim = Math.min(bytes.length, 4 * 1048576) - w.length;
  outer: for (let i = 0; i < lim; i++) { for (let j = 0; j < w.length; j++) if (bytes[i + j] !== w[j]) continue outer; return true; } return false;
}
export function sniff(buf, name) {
  const b = new Uint8Array(buf), ext = (String(name).match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || '';
  if (b.length === 0) throw bad('That file is empty.', 'empty');
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4) {
    if (!['xlsx', 'xlsm', 'xls'].includes(ext)) throw bad('Only Excel (.xlsx, .xls) and CSV files can be uploaded.', 'type');
    return { type: 'xlsx', contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  }
  if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) {
    if (hasUtf16(b, 'EncryptedPackage')) throw bad('This Excel file is password-protected. Open it in Excel, choose File › Save a Copy, remove the password in the copy (File › Info › Protect Workbook), and upload the copy. Your original stays protected.', 'protected');
    if (hasUtf16(b, 'Workbook') || hasUtf16(b, 'Book')) return { type: 'xls', contentType: 'application/vnd.ms-excel' };
    throw bad('Only Excel and CSV files can be uploaded.', 'type');
  }
  if (['csv', 'txt'].includes(ext)) {
    const head = b.subarray(0, 65536); if (head.includes(0)) throw bad('That file does not look like a CSV file.', 'type');
    try { new TextDecoder('utf-8', { fatal: true }).decode(head.subarray(0, head.length - 4)); } catch { /* Windows-1252 exports are fine too */ }
    return { type: 'csv', contentType: 'text/csv' };
  }
  throw bad('Only Excel (.xlsx, .xls) and CSV files can be uploaded.', 'type');
}
export const cleanName = n => String(n || 'file').replace(/[\\/\x00-\x1f"<>|:*?]/g, '_').replace(/^\.+/, '').slice(0, 150) || 'file';
export const keyFor = (orgId, caseId, kind, fileId) => `org/${orgId}/case/${caseId}/${kind}/${fileId}`;
export async function store(env, key, buf, contentType) { await env.FILES.put(key, buf, { httpMetadata: { contentType } }); return sha256Hex(buf); }
export function download(obj, name, contentType) {
  return new Response(obj.body, { headers: { 'Content-Type': contentType || 'application/octet-stream',
    'Content-Disposition': `attachment; filename="${cleanName(name).replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(cleanName(name))}`,
    'Cache-Control': 'no-store' } });
}
