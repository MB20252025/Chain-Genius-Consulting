# Earn-its-place analysis for method selection after the Occasional revert (owner instruction 29 Nov 2026, item 4). Analysis only.
# Reads per-origin-forecast-records-v2.json (run from stage3-design/stage3c/phase2). Evaluation origins 23..32, 3-month lead time.
# Error measure (ROADMAP.md line 123: "primary, error in total demand over the lead time"): |lead-time forecast - actual| summed.
# Selection alone = shadow (sh) minus shadow with selection off (ns): every other shadow rule, including the New-product rule, is in both.
# Guard B (decision-time): at origin b use sh only if, over the product's own origins b' <= b-3 (outcomes known) with at least 3 records,
# sum|sh-ac| <= sum|ns-ac|; otherwise ns.
import json, statistics as st
D = json.load(open('per-origin-forecast-records-v2.json')); EV = range(23, 33); seeds = ['20261205', '20261212', '20261128']
def gB(p, b):
    E = [p['o'][j - 12] for j in range(12, b - 2) if p['o'][j - 12]]
    return len(E) >= 3 and sum(abs(r['sh'] - r['ac']) for r in E) <= sum(abs(r['ns'] - r['ac']) for r in E)
out = {}
for sd in seeds:
    P = D['seeds'][sd]; R = {'segments': {}, 'products': {}}
    tot = {'ns': 0, 'sh': 0, 'gB': 0, 'ap': 0}; totNoNew = {'ns': 0, 'sh': 0, 'gB': 0}
    seg = {}
    allp = set(); elig = set(); diff = set(); diffB = set(); evalcnt = 0; eligcnt = 0; diffcnt = 0; diffBcnt = 0; methods = {}
    perprod = {}
    for p in P:
        for b in EV:
            r = p['o'][b - 12]
            if not r: continue
            allp.add(p['id']); evalcnt += 1
            useB = r['alt'] and gB(p, b); fB = r['sh'] if useB else r['ns']
            e = {'ns': abs(r['ns'] - r['ac']), 'sh': abs(r['sh'] - r['ac']), 'gB': abs(fB - r['ac']), 'ap': abs(r['ap'] - r['ac'])}
            for k in tot: tot[k] += e[k]
            if r['seg'] != 'New':
                for k in totNoNew: totNoNew[k] += e[k]
            s = seg.setdefault(r['seg'], {'ns': 0, 'sh': 0, 'gB': 0, 'ap': 0, 'n': 0, 'el': 0, 'alt': 0, 'altB': 0})
            for k in ('ns', 'sh', 'gB', 'ap'): s[k] += e[k]
            s['n'] += 1
            if r['el']: elig.add(p['id']); eligcnt += 1; s['el'] += 1
            if r['alt']: diff.add(p['id']); diffcnt += 1; s['alt'] += 1; methods.setdefault(r['m'], set()).add(p['id'])
            if useB: diffB.add(p['id']); diffBcnt += 1; s['altB'] += 1
            pp = perprod.setdefault(p['id'], {'ns': 0, 'sh': 0, 'gB': 0, 'act': 0, 'seg': set()}); pp['ns'] += e['ns']; pp['sh'] += e['sh']; pp['gB'] += e['gB']; pp['act'] += r['ac']; pp['seg'].add(r['seg'])
    pct = lambda a, b: round(100 * (a - b) / b, 2) if b else None
    R['totalError'] = {k: round(v, 1) for k, v in tot.items()}
    R['selectionEffect_allProducts_pct'] = {'unguarded': pct(tot['sh'], tot['ns']), 'guardB': pct(tot['gB'], tot['ns'])}
    R['selectionEffect_excludingNewSegment_pct'] = {'unguarded': pct(totNoNew['sh'], totNoNew['ns']), 'guardB': pct(totNoNew['gB'], totNoNew['ns'])}
    for k, s in seg.items():
        R['segments'][k] = {'productOrigins': s['n'], 'eligible': s['el'], 'alternativeChosen': s['alt'], 'alternativeUsedAfterGuardB': s['altB'],
            'selectionEffect_withinSegment_pct': {'unguarded': pct(s['sh'], s['ns']), 'guardB': pct(s['gB'], s['ns'])},
            'selectionEffect_asShareOfAllProductsTotal_pct': {'unguarded': round(100 * (s['sh'] - s['ns']) / tot['ns'], 2), 'guardB': round(100 * (s['gB'] - s['ns']) / tot['ns'], 2)}}
    n = len(allp)
    R['products'] = {'all': n, 'eligibleAtLeastOnce': len(elig), 'alternativeChosenAtLeastOnce': len(diff), 'alternativeUsedAfterGuardB': len(diffB),
        'pct_of_all': {'eligible': round(100 * len(elig) / n, 1), 'chosen': round(100 * len(diff) / n, 1), 'chosenAfterGuardB': round(100 * len(diffB) / n, 1)},
        'pct_of_eligible': {'chosen': round(100 * len(diff) / len(elig), 1) if elig else None, 'chosenAfterGuardB': round(100 * len(diffB) / len(elig), 1) if elig else None},
        'productOrigins': {'evaluated': evalcnt, 'eligible': eligcnt, 'chosen': diffcnt, 'chosenAfterGuardB': diffBcnt},
        'perMethod_productsChosen_pctOfEligible': {m: [len(v), round(100 * len(v) / len(elig), 1)] for m, v in sorted(methods.items())}}
    # ROADMAP Phase 3 regression guard, for information: products > 20% worse on their own total error (selection alone, products touched)
    touched = [v for k, v in perprod.items() if k in diff and v['ns'] > 0]
    R['phase3RegressionGuard_info'] = {'touchedProducts': len(touched), 'over20pctWorse_unguarded': sum(1 for v in touched if v['sh'] > 1.2 * v['ns']), 'over20pctWorse_guardB': sum(1 for v in touched if v['gB'] > 1.2 * v['ns']),
        'medianChange_touched_unguarded_pct': round(100 * st.median([(v['sh'] - v['ns']) / v['ns'] for v in touched]), 2) if touched else None,
        'medianChange_touched_guardB_pct': round(100 * st.median([(v['gB'] - v['ns']) / v['ns'] for v in touched]), 2) if touched else None}
    # materially worse because of selection (>= 10% and >= 5 points of the product's actual demand), and whether Guard B removes them
    mw = lambda e, b, a: e >= 1.1 * b and (e - b) >= 0.05 * a
    R['materiallyWorse'] = {'unguarded': sorted([(k, sorted(v['seg']), round(100 * v['ns'] / v['act'], 1), round(100 * v['sh'] / v['act'], 1), round(100 * v['gB'] / v['act'], 1)) for k, v in perprod.items() if v['act'] > 0 and mw(v['sh'], v['ns'], v['act'])]),
                            'afterGuardB': sorted([k for k, v in perprod.items() if v['act'] > 0 and mw(v['gB'], v['ns'], v['act'])])}
    out[sd] = R
print(json.dumps(out, indent=1))
