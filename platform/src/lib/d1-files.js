// File storage in the D1 database, for a portal with no R2 bucket (owner decision 13 Dec 2026: no paid services, and R2 may ask
// for a payment method). The same four operations the platform uses on R2 (put, get, head, delete), so nothing else changes.
// Files are split into parts of 1,000,000 bytes (D1's row limit is 2 MB) and written in one batch. Workers Free gives one
// database 500 MB, ample for a fictional-data trial; files are deleted on the retention schedule as with R2.
const PART = 1000000;
export function d1Files(db) {
  return {
    async put(key, buf, opts) {
      const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf instanceof ArrayBuffer ? buf : await new Response(buf).arrayBuffer());
      const ct = (opts && opts.httpMetadata && opts.httpMetadata.contentType) || null, st = [db.prepare('DELETE FROM file_blobs WHERE key=?').bind(key)];
      for (let i = 0, p = 0; i < bytes.length || p === 0; i += PART, p++) st.push(db.prepare('INSERT INTO file_blobs (key,part,data) VALUES (?,?,?)').bind(key, p, bytes.subarray(i, i + PART)));
      st.push(db.prepare('INSERT INTO file_meta (key,size,content_type,created_at) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET size=excluded.size, content_type=excluded.content_type, created_at=excluded.created_at').bind(key, bytes.length, ct, new Date().toISOString()));
      await db.batch(st); return { key, size: bytes.length };
    },
    async head(key) { const m = await db.prepare('SELECT size, content_type FROM file_meta WHERE key=?').bind(key).first(); return m ? { key, size: m.size, httpMetadata: { contentType: m.content_type } } : null; },
    async get(key) {
      const m = await db.prepare('SELECT size, content_type FROM file_meta WHERE key=?').bind(key).first(); if (!m) return null;
      const rows = (await db.prepare('SELECT data FROM file_blobs WHERE key=? ORDER BY part').bind(key).all()).results, out = new Uint8Array(m.size); let at = 0;
      for (const r of rows) { const d = r.data instanceof Uint8Array ? r.data : new Uint8Array(r.data); out.set(d, at); at += d.length; }
      if (at !== m.size) throw new Error('Stored file is incomplete: ' + key);
      return { key, size: m.size, httpMetadata: { contentType: m.content_type }, body: out, arrayBuffer: async () => out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) };
    },
    async copy(from, to) { // a copy inside the database (no file contents pass through the Worker); for the Health Check upgrade
    const m = await db.prepare('SELECT size, content_type FROM file_meta WHERE key=?').bind(from).first(); if (!m) return false;
    await db.batch([db.prepare('DELETE FROM file_blobs WHERE key=?').bind(to), db.prepare('INSERT INTO file_blobs (key, part, data) SELECT ?, part, data FROM file_blobs WHERE key=?').bind(to, from),
      db.prepare('INSERT OR REPLACE INTO file_meta (key, size, content_type, created_at) VALUES (?,?,?,?)').bind(to, m.size, m.content_type, new Date().toISOString())]);
    return true;
  },
  async delete(keys) { const ks = Array.isArray(keys) ? keys : [keys];
      for (let i = 0; i < ks.length; i += 40) { const part = ks.slice(i, i + 40); await db.batch(part.flatMap(k => [db.prepare('DELETE FROM file_blobs WHERE key=?').bind(k), db.prepare('DELETE FROM file_meta WHERE key=?').bind(k)])); } }
  };
}
