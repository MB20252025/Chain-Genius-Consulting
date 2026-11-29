# Detail for the earn-its-place analysis (owner instruction 29 Nov 2026, item 4): (1) per candidate method, the change in total
# error when that one method is removed (its choices fall back to the shadow without selection); (2) ROADMAP.md Phase 3 criteria
# per segment, for information. Reads per-origin-forecast-records-v2.json; evaluation origins 23..32. Analysis only.
import json, statistics as st
D = json.load(open('per-origin-forecast-records-v2.json')); EV = range(23, 33)
for sd, P in D['seeds'].items():
    tot = sum(abs(r['ns'] - r['ac']) for p in P for b in EV for r in [p['o'][b - 12]] if r)
    cur = sum(abs(r['sh'] - r['ac']) for p in P for b in EV for r in [p['o'][b - 12]] if r)
    meth = sorted({r['m'] for p in P for r in p['o'] if r and r['alt']})
    print(sd, 'remove one method: change in total error vs current selection (% of the no-selection total)')
    for m in meth:
        wo = sum(abs((r['ns'] if (r['alt'] and r['m'] == m) else r['sh']) - r['ac']) for p in P for b in EV for r in [p['o'][b - 12]] if r)
        print('   ', m, '%+.2f%%' % (100 * (wo - cur) / tot))
    for seg in ('Fast & steady', 'Variable'):
        ch = []; imp = 0; w20 = 0
        for p in P:
            rs = [p['o'][b - 12] for b in EV if p['o'][b - 12] and p['o'][b - 12]['seg'] == seg]
            if not rs: continue
            ns = sum(abs(r['ns'] - r['ac']) for r in rs); sh = sum(abs(r['sh'] - r['ac']) for r in rs)
            if ns <= 0: continue
            c = (sh - ns) / ns; ch.append(c); imp += c < 0; w20 += c > 0.2
        touched = [c for c in ch if c != 0]
        print('   %s: products %d; median change all %+.2f%%, touched %+.2f%% (n %d); improved %.1f%% of all, %.1f%% of touched; >20%% worse %d (%.1f%%)' % (
            seg, len(ch), 100 * st.median(ch), 100 * st.median(touched) if touched else 0, len(touched), 100 * imp / len(ch), 100 * imp / max(1, len(touched)), w20, 100 * w20 / len(ch)))
