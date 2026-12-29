// Draws one frame of the film: render(sceneIndex, t). Scenes and beats come from timeline.js; screen positions from the capture
// manifest (DATA.manifest); voice timings from DATA.timing. Everything is a pure function of t, so frames can be filmed in any order.
(() => {
const W = 1920, H = 1080, VIEW_W = 1472, VIEW_H = 828, FIT = VIEW_W / W, XF = 0.45;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k;
const ease = k => (k = clamp(k, 0, 1), k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const easeOut = k => (k = clamp(k, 0, 1), 1 - Math.pow(1 - k, 3));
const ramp = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const shotOf = name => { const s = DATA.manifest.shots.find(x => x.name === name); if (!s) throw new Error('no shot ' + name); return s; };
const ctr = (shot, v, axis) => { if (typeof v !== 'string') return v; const r = rectOf(shot, v.slice(2)); return axis === 'x' ? r[0] + r[2] / 2 : r[1] + r[3] / 2; };
const rectOf = (shot, r) => Array.isArray(r) ? r : ((DATA.extra[shot] || {})[r] || shotOf(shot).rects[r] || (() => { throw new Error(`no rect ${r} in ${shot}`); })());
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const CURSOR = `<svg viewBox="0 0 24 24" width="30" height="30"><path d="M4 2l15 11-6.5 1.2L16 21l-3 1.4-3.5-6.8L4 20z" fill="#fff" stroke="#10283B" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

// camera: centre (cx, cy) and zoom z over a W x H world; returns the transform that maps world to the view
function cam(c, vw, vh, base, free) { const s = base * c.z, w = vw / s, h = vh / s; const cx = free ? c.cx : clamp(c.cx, w / 2, Math.max(w / 2, W - w / 2)), cy = free ? c.cy : clamp(c.cy, h / 2, Math.max(h / 2, H - h / 2));
  return { s, x: -(cx - w / 2) * s, y: -(cy - h / 2) * s }; }
const camAt = (b, t) => { const R = c => c && { cx: ctr(b.shot, c.cx, 'x'), cy: ctr(b.shot, c.cy, 'y'), z: c.z }; const k = b.move === 'none' ? 0 : ease(ramp(t, b.t0 + (b.moveAt || 0), b.moveTo != null ? b.t0 + b.moveTo : b.t1)); const f = R(b.from) || { cx: W / 2, cy: H / 2, z: 1 }, to = R(b.to) || f;
  return { cx: lerp(f.cx, to.cx, k), cy: lerp(f.cy, to.cy, k), z: lerp(f.z, to.z, k) }; };
// a camera with keyframes: [[t, cx, cy, z], ...] (scene time)
const camKeys = (keys, t) => { if (t <= keys[0][0]) return { cx: keys[0][1], cy: keys[0][2], z: keys[0][3] };
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const a = keys[i - 1], b = keys[i], k = ease((t - a[0]) / (b[0] - a[0])); return { cx: lerp(a[1], b[1], k), cy: lerp(a[2], b[2], k), z: lerp(a[3], b[3], k) }; }
  const l = keys.at(-1); return { cx: l[1], cy: l[2], z: l[3] }; };

let built = -1; const layersEl = () => document.getElementById('layers');
function build(si) {
  const sc = TIMELINE.scenes[si], root = layersEl(); root.innerHTML = ''; sc._els = [];
  if (sc.chapter) { const c = el('div', 'chapter layer-ui', `<span>${sc.chapter}</span>${sc.name}`); root.appendChild(c); sc._chapter = c; } else sc._chapter = null;
  if (sc.tag) { const g = el('div', 'tag layer-ui', 'Demonstration with fictional data'); root.appendChild(g); sc._tag = g; } else sc._tag = null;
  sc._notes = (sc.notes || []).map(n => { const d = el('div', 'note-pill layer-ui', n.text); root.appendChild(d); return d; });
  for (const b of sc.beats) {
    const L = el('div', 'layer'); root.insertBefore(L, sc._chapter || sc._tag || null); b._el = L;
    if (b.type === 'screen') {
      const f = el('div', 'frame'), bar = el('div', 'bar', `<i></i><i></i><i></i><div class="url">🔒 <b>chain-genius</b>${b.url || ''}</div>`), v = el('div', 'view'), w = el('div', 'world');
      const img = el('img', 'shot'); img.src = DATA.shotsDir + '/' + shotOf(b.shot).file; w.appendChild(img);
      b._dim = el('div', 'dim'); b._dim.style.opacity = 0; w.appendChild(b._dim);
      b._hls = (b.hl || []).map(h => { const d = el('div', 'hl'); w.appendChild(d); return d; });
      if (b.cursor) { b._cur = el('div', 'cursor', CURSOR); b._rip = el('div', 'ripple'); w.appendChild(b._rip); w.appendChild(b._cur); }
      v.appendChild(w); f.appendChild(bar); f.appendChild(v); L.appendChild(f); b._world = w;
    } else if (b.type === 'docs') {
      const d = el('div', 'docs'); b._pages = b.pages.map(p => { const pg = el('div', 'page'); pg.innerHTML = `<img src="assets/report/${p.img}">`; d.appendChild(pg); return pg; });
      b._hls = (b.hl || []).map(() => { const h = el('div', 'hl'); d.appendChild(h); return h; });
      L.appendChild(d); b._docs = d;
    } else if (b.type === 'html') { b.build(L, b); }
  }
  built = si;
}
// screen highlights and cursor (world = screenshot CSS pixels)
function drawScreen(b, t) {
  const c = cam(camAt(b, t), VIEW_W, VIEW_H, FIT); b._world.style.transform = `translate(${c.x}px,${c.y}px) scale(${c.s})`;
  let dimK = 0;
  (b.hl || []).forEach((h, i) => { const r = rectOf(b.shot, h.r), p = h.pad ?? 8, a = ramp(t, h.t0, h.t0 + .35) * (1 - ramp(t, h.t1 ?? 1e9, (h.t1 ?? 1e9) + .3)), d = b._hls[i];
    d.style.left = (r[0] - p) + 'px'; d.style.top = (r[1] - p) + 'px'; d.style.width = (r[2] + 2 * p) + 'px'; d.style.height = (r[3] + 2 * p) + 'px';
    d.style.opacity = a; d.style.transform = `scale(${lerp(1.04, 1, easeOut(ramp(t, h.t0, h.t0 + .35)))})`; d.style.borderWidth = (3 / c.s) + 'px'; if (h.dim) dimK = Math.max(dimK, a); });
  b._dim.style.opacity = dimK * 0.0; // kept for later use; the highlight ring alone reads cleaner on these light screens
  if (b.cursor) { const P = b.cursor.map(([tt, x, y, ck]) => [tt, ctr(b.shot, x, 'x'), ctr(b.shot, y, 'y'), ck]); let x = P[0][1], y = P[0][2], click = -9;
    for (let i = 1; i < P.length; i++) { const [t0, x0, y0] = P[i - 1], [t1, x1, y1, ck] = P[i]; if (t >= t1) { x = x1; y = y1; if (ck) click = t1; } else if (t > t0) { const k = ease((t - t0) / (t1 - t0)); x = lerp(x0, x1, k); y = lerp(y0, y1, k); break; } else break; }
    const s = 1 / c.s; b._cur.style.transform = `translate(${x - 4 * s}px,${y - 2 * s}px) scale(${s})`; b._cur.style.transformOrigin = '0 0';
    const rk = ramp(t, click, click + .5); b._rip.style.left = x + 'px'; b._rip.style.top = y + 'px'; b._rip.style.opacity = click > 0 && rk < 1 ? (1 - rk) : 0; b._rip.style.transform = `scale(${s * lerp(.3, 1.3, rk)})`;
    b._cur.style.opacity = ramp(t, P[0][0] - .2, P[0][0] + .2); }
}
function drawDocs(b, t) {
  const c = b.keys ? camKeys(b.keys, t) : camAt(b, t), tr = cam(c, W, H, 1, true); b._docs.style.transform = `translate(${tr.x}px,${tr.y}px) scale(${tr.s})`;
  b.pages.forEach((p, i) => { const pg = b._pages[i], k = p.in != null ? easeOut(ramp(t, p.in, p.in + .6)) : 1; pg.style.left = p.x + 'px'; pg.style.top = (p.y + (1 - k) * 40) + 'px'; pg.style.width = p.w + 'px'; pg.style.height = (p.w * 2339 / 1656) + 'px';
    pg.style.transform = `rotate(${p.rot || 0}deg)`; pg.style.opacity = k; });
  (b.hl || []).forEach((h, i) => { const p = b.pages[h.page], s = p.w / 595.92, d = b._hls[i], pad = h.pad ?? 4, a = ramp(t, h.t0, h.t0 + .35) * (1 - ramp(t, h.t1 ?? 1e9, (h.t1 ?? 1e9) + .3));
    d.style.left = (p.x + h.pt[0] * s - pad) + 'px'; d.style.top = (p.y + h.pt[1] * s - pad) + 'px'; d.style.width = ((h.pt[2] - h.pt[0]) * s + 2 * pad) + 'px'; d.style.height = ((h.pt[3] - h.pt[1]) * s + 2 * pad) + 'px';
    d.style.opacity = a; d.style.borderWidth = (2.5 / tr.s) + 'px'; d.style.borderRadius = (6 / tr.s) + 'px'; });
}
window.render = function (si, t) {
  if (built !== si) build(si); const sc = TIMELINE.scenes[si], D = sc.dur;
  const sceneA = ramp(t, 0, sc.fadeIn ?? .4) * (1 - ramp(t, D - (sc.fadeOut ?? .4), D));
  for (const u of [sc._chapter, sc._tag]) if (u) u.style.opacity = sceneA;
  (sc.notes || []).forEach((n, i) => { const k = ramp(t, n.t0, n.t0 + .4) * (1 - ramp(t, n.t1 ?? D, (n.t1 ?? D) + .4)); sc._notes[i].style.opacity = k * sceneA; });
  sc.beats.forEach((b, i) => { const first = i === 0, last = i === sc.beats.length - 1;
    let a = (first ? 1 : ramp(t, b.t0, b.t0 + XF)) * (last ? 1 : 1 - ramp(t, b.t1, b.t1 + XF)); if (t < b.t0 || t > b.t1 + XF) a = 0; a *= sceneA;
    b._el.style.opacity = a; if (a <= 0) { b._el.style.visibility = 'hidden'; return; } b._el.style.visibility = 'visible';
    if (b.type === 'screen') drawScreen(b, t); else if (b.type === 'docs') drawDocs(b, t); else if (b.type === 'html') b.draw(b._el, t, b); });
  // captions follow the voice, sentence by sentence
  const cap = document.getElementById('caption'), tm = DATA.timing[sc.id]; let txt = '';
  if (tm && TIMELINE.captions !== false) for (const s of tm.sentences) if (t >= sc.lead + s.start - .05 && t < sc.lead + s.end + .25) txt = s.text;
  cap.textContent = txt; cap.style.opacity = sceneA;
};
window.H = { clamp, lerp, ease, easeOut, ramp, el };
// preview: ?scene=N&t=S draws one moment; ?play=1 plays everything
const q = new URLSearchParams(location.search);
window.ready = Promise.all([...document.images].map(i => i.decode().catch(() => {}))).then(() => document.fonts.ready);
addEventListener('load', () => {
if (q.has('scene')) { render(+q.get('scene'), +(q.get('t') || 0)); }
if (q.has('play')) { let si = 0, t0 = performance.now(); const tick = () => { const t = (performance.now() - t0) / 1000; if (t > TIMELINE.scenes[si].dur) { si++; t0 = performance.now(); if (si >= TIMELINE.scenes.length) return; } render(si, Math.min(t, TIMELINE.scenes[si].dur)); requestAnimationFrame(tick); }; tick(); }
});
})();
