// Test-only measurement (TEST_MODE=1): database queries per invocation, recorded per route, to check the Workers Free plan's
// limit of 50 D1 queries per invocation. Never active in staging or production (TEST_MODE is refused by the preflight).
const seen = new Map(), real = new WeakMap();
export function counted(db, c) {
  const wrap = s => { const p = new Proxy(s, { get(t, k) { const v = t[k];
    if (k === 'bind') return (...a) => wrap(t.bind(...a));
    if (k === 'first' || k === 'all' || k === 'run' || k === 'raw') return (...a) => { c.n++; return v.apply(t, a); };
    return typeof v === 'function' ? v.bind(t) : v; } }); real.set(p, s); return p; };
  return new Proxy(db, { get(t, k) { const v = t[k];
    if (k === 'prepare') return sql => wrap(t.prepare(sql));
    if (k === 'batch') return stmts => { c.n++; return t.batch(stmts.map(s => real.get(s) || s)); };
    return typeof v === 'function' ? v.bind(t) : v; } });
}
export function record(route, n) { const k = route.replace(/\/[A-Za-z0-9_-]{6,}(?=\/|$)/g, '/:id'); const r = seen.get(k) || { max: 0, calls: 0 }; r.max = Math.max(r.max, n); r.calls++; seen.set(k, r); }
export const report = () => [...seen.entries()].map(([route, r]) => ({ route, ...r })).sort((a, b) => b.max - a.max);
