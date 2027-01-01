// File storage in the D1 database, for a portal with no R2 bucket (owner decision 13 Dec 2026: no paid services, and R2 may ask
// for a payment method). The same four operations the platform uses on R2 (put, get, head, delete), so nothing else changes.
// Files are split into parts of 1,000,000 bytes (D1's row limit is 2 MB) and written in one batch. Workers Free gives one
// database 500 MB, ample for a fictional-data trial; files are deleted on the retention schedule as with R2.
// 1 Jan 2027: D1 returns a BLOB column to the Worker as a plain array with one number per byte, so reading a 1 MB file built a
// million-element array and ran past the 10 ms CPU limit (Cloudflare 503s on PDFs, results and matching). Files are now read as hex
// text (SQLite hex(), in halves so no value passes D1's 2,000,000-byte limit) and written with unhex(); both are turned into bytes with
// the runtime's native Uint8Array.fromHex / toHex. What is stored is unchanged (still BLOB), so files saved earlier need no migration.
const PART = 500000, HALF = 500000, hex = b => (typeof b.toHex === 'function' ? b.toHex() : Array.from(b, x => x.toString(16).padStart(2, '0')).join(''));
const fromHex = h => { if (typeof Uint8Array.fromHex === 'function') return Uint8Array.fromHex(h); const u = new Uint8Array(h.length >> 1); for (let i = 0; i < u.length; i++) u[i] = parseInt(h.substr(i * 2, 2), 16); return u; };
export function d1Files(db) {
  return {
    async put(key, buf, opts) {
      const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf instanceof ArrayBuffer ? buf : await new Response(buf).arrayBuffer());
      const ct = (opts && opts.httpMetadata && opts.httpMetadata.contentType) || null, st = [db.prepare('DELETE FROM file_blobs WHERE key=?').bind(key)];
      for (let i = 0, p = 0; i < bytes.length || p === 0; i += PART, p++) st.push(db.prepare('INSERT INTO file_blobs (key,part,data) VALUES (?,?,unhex(?))').bind(key, p, hex(bytes.subarray(i, i + PART))));
      st.push(db.prepare('INSERT INTO file_meta (key,size,content_type,created_at) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET size=excluded.size, content_type=excluded.content_type, created_at=excluded.created_at').bind(key, bytes.length, ct, new Date().toISOString()));
      await db.batch(st); return { key, size: bytes.length };
    },
    async head(key) { const m = await db.prepare('SELECT size, content_type FROM file_meta WHERE key=?').bind(key).first(); return m ? { key, size: m.size, httpMetadata: { contentType: m.content_type } } : null; },
    async get(key) {
      const m = await db.prepare('SELECT size, content_type FROM file_meta WHERE key=?').bind(key).first(); if (!m) return null;
      const rows = (await db.prepare(`SELECT hex(substr(data,1,${HALF})) AS a, hex(substr(data,${HALF + 1})) AS b FROM file_blobs WHERE key=? ORDER BY part`).bind(key).all()).results, out = new Uint8Array(m.size); let at = 0;
      for (const r of rows) for (const h of [r.a, r.b]) { if (!h) continue; const d = fromHex(h); if (at + d.length > out.length) throw new Error('Stored file is larger than recorded: ' + key); out.set(d, at); at += d.length; }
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
