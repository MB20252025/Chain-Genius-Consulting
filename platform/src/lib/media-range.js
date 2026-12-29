// The website's videos (29 Dec 2026): Cloudflare's static assets answer every request with the whole file, and Safari (iPhone, iPad,
// Mac) will not play a video unless the server answers byte-range requests ("Range: bytes=0-1"). For files under /resources/video/
// only, this answers a single byte range with 206 Partial Content, an unsatisfiable range with 416, and every whole-file answer with
// "Accept-Ranges: bytes". Everything else is passed through untouched. The files are under 25 MB (the Workers Free limit per file).
export const isVideo = path => /^\/resources\/video\/[\w-]+\.mp4$/.test(path);
export async function videoResponse(req, res) {
  if (!res || res.status !== 200) return res;
  const h = new Headers(res.headers); h.set('Accept-Ranges', 'bytes');
  const m = /^bytes=(\d*)-(\d*)$/.exec((req.headers.get('Range') || '').trim());
  if (!m || (m[1] === '' && m[2] === '')) return new Response(req.method === 'HEAD' ? null : res.body, { status: 200, headers: h });
  const buf = await res.arrayBuffer(), size = buf.byteLength;
  let start, end;
  if (m[1] === '') { start = Math.max(0, size - +m[2]); end = size - 1; } // the last N bytes
  else { start = +m[1]; end = m[2] === '' ? size - 1 : Math.min(+m[2], size - 1); }
  if (!size || start > end || start >= size) { const x = new Headers({ 'Content-Range': `bytes */${size}`, 'Accept-Ranges': 'bytes' }); return new Response(null, { status: 416, headers: x }); }
  h.set('Content-Range', `bytes ${start}-${end}/${size}`); h.set('Content-Length', String(end - start + 1));
  return new Response(req.method === 'HEAD' ? null : buf.slice(start, end + 1), { status: 206, headers: h });
}
