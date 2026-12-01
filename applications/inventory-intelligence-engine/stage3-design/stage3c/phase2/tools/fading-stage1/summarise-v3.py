# Fading Stage 1 v3: summary tables from the v3 replay. SYNTHETIC. Run from stage3-design/stage3c/phase2.
# Depends on: fading-stage1/v3-replay-lt30.json, v3-replay-lt60.json (run-v3-replay.js), fading-stage1/t1-t4-lt30.json and
# t1-t4-lt60.json (v2, for the T3 label re-verification) and, if present, fading-stage1/v3-replay-lt30-v2days.json (v2 month lengths).
# Usage: python3 tools/fading-stage1/summarise-v3.py > fading-stage1/v3-summary.json
#
# Definitions (per product, from the day-by-day replay):
#   excess GBP per product = the average over the replayed days of max(0, on-hand - demand of the next 90 days) x unit cost
#                            (the v2 hindsight-excess definition, now kept per product instead of as a group total)
#   group excess total     = the sum over the group's products of their excess GBP per product (the v2 T4 quantity)
#   demand served          = sum served / sum demanded over the group (pooled, as v2)
#   stock-outs             = stock-out events (a day short after a day not short) per product-year
#   T3 pass                = policy demand served >= approved demand served - 0.02, computed unrounded
import json, os, statistics as st
GR = ['genuine', 'longFade', 'intermittent', 'lumpy', 'gapReturn', 'other', 'repeat4', 'repeat2']
POL = ['approved', 'current', 'currentRunDown', 'stage1sep24', 'c6', 'c12', 'c18', 'c24', 'g6', 'g12', 'g18']
KEYS = ['c6', 'c12', 'c18', 'c24', 'g6', 'g12', 'g18']
CAND = ['c6', 'c12', 'c18', 'c24']
F = dict(served=0, want=1, outs=2, daysOut=3, days=4, stock=5, excess=6, suspDays=7, excessSusp=8)
def q(a, p):
    s = sorted(a); i = (len(s) - 1) * p; lo = int(i); hi = min(lo + 1, len(s) - 1); return s[lo] + (s[hi] - s[lo]) * (i - lo)
def dist(a):
    return None if not a else {'n': len(a), 'median': round(st.median(a), 2), 'min': round(min(a), 2), 'p10': round(q(a, .1), 2), 'p90': round(q(a, .9), 2), 'max': round(max(a), 2), 'mean': round(sum(a) / len(a), 2)}
def agg(rows):
    days = sum(r[F['days']] for r in rows); n = len(rows)
    return {'products': n, 'demandServed': sum(r[0] for r in rows) / max(1e-9, sum(r[1] for r in rows)), 'stockoutsPerProductYear': sum(r[2] for r in rows) / max(1e-9, days / 365),
            'excessTotal': sum(r[6] / r[4] for r in rows if r[4]), 'stockTotal': sum(r[5] / r[4] for r in rows if r[4])}
OUT = {'note': 'SYNTHETIC evidence only. Unit costs are the Northstar demonstration costs copied by tests/stage3c/make-library-workbook.js; GBP figures are therefore illustrative, not customer values.', 'byLeadTime': {}}
for lt in (30, 60):
    D = json.load(open('fading-stage1/v3-replay-lt%d.json' % lt)); R = OUT['byLeadTime'][lt] = {'perSeed': {}, 'pooled': {}, 'T1T2': {}, 'states': {}, 'excludedNoCost': {}}
    pooled = {g: {p: [] for p in POL} for g in GR}; prodRows = {g: [] for g in GR}
    for sd, S in D['seeds'].items():
        PS = R['perSeed'][sd] = {}
        for g in GR:
            rows = {p: [r['p'][p] for r in S['perProduct'].values() if r['g'] == g and r.get('cost')] for p in POL}
            R['excludedNoCost'][g] = R['excludedNoCost'].get(g, 0) + sum(1 for r in S['perProduct'].values() if r['g'] == g and not r.get('cost'))
            A = {p: agg(rows[p]) for p in POL}; ap, cu = A['approved'], A['current']
            PS[g] = {p: {'demandServed': round(A[p]['demandServed'], 5), 'stockoutsPerProductYear': round(A[p]['stockoutsPerProductYear'], 3), 'excessTotalGBP': round(A[p]['excessTotal']), 'avgStockTotalGBP': round(A[p]['stockTotal']),
                          'T3diffPts': round(100 * (A[p]['demandServed'] - ap['demandServed']), 3), 'T3pass': A[p]['demandServed'] >= ap['demandServed'] - 0.02,
                          'excessRatioVsApproved': round(A[p]['excessTotal'] / ap['excessTotal'], 3) if ap['excessTotal'] else None,
                          'excessRatioVsShadow': round(A[p]['excessTotal'] / cu['excessTotal'], 3) if cu['excessTotal'] else None,
                          'servedDiffVsShadowPts': round(100 * (A[p]['demandServed'] - cu['demandServed']), 3)} for p in POL}
            for p in POL:
                if g in ('genuine', 'longFade'): PS[g][p]['T4a_pass'] = A[p]['excessTotal'] <= 1.05 * ap['excessTotal']
                if g in ('gapReturn', 'repeat4', 'repeat2'): PS[g][p]['T4b_pass'] = A[p]['stockoutsPerProductYear'] <= ap['stockoutsPerProductYear'] + 1e-12
                # share of the policy-minus-approved excess that arises on days the product is suspected
                dS = sum(r[8] / r[4] for r in rows[p] if r[4]) - sum(r[8] / r[4] for r in rows['approved'] if r[4]); dT = A[p]['excessTotal'] - ap['excessTotal']
                PS[g][p]['excessDiffVsApprovedGBP'] = round(dT); PS[g][p]['shareOfThatOnSuspectedDays'] = round(dS / dT, 3) if abs(dT) > 1 else None
                pooled[g][p] += rows[p]
            prodRows[g] += [r['p'] for r in S['perProduct'].values() if r['g'] == g and r.get('cost') and all(r['p'][p][4] > 0 for p in POL)]
        R['states'][sd] = S['states']
        for g, A in list(S['checks'].items()) + [('rep:' + k, v) for k, v in S['repeatChecks'].items()]:
            T = R['T1T2'].setdefault(g, {'suspected': 0, 'suspectedWithDemand': 0, 'T2flagged': 0, 'approvedNull': 0, 'T1fails': {k: 0 for k in KEYS}, 'T2fails': {k: 0 for k in KEYS}, 'floorBinds': {k: 0 for k in KEYS}, 'patterns': {}})
            for k in ('suspected', 'suspectedWithDemand', 'T2flagged', 'approvedNull'): T[k] += A[k]
            for k in ('T1fails', 'T2fails'):
                for n, v in A[k].items(): T[k][n] += len(v)
            for n, v in A['floorBinds'].items(): T['floorBinds'][n] += v
            for n, v in A.get('patterns', {}).items(): T['patterns'][str(n)] = T['patterns'].get(str(n), 0) + v
    for g in GR:
        P = R['pooled'][g] = {}
        ex = {p: [r[p][6] / r[p][4] for r in prodRows[g]] for p in POL}
        for p in POL:
            A = agg(pooled[g][p]); ap = agg(pooled[g]['approved']); cu = agg(pooled[g]['current'])
            P[p] = {'excessGBPperProduct': dist(ex[p]),
                    'diffVsApprovedGBPperProduct': dist([a - b for a, b in zip(ex[p], ex['approved'])]),
                    'diffVsShadowGBPperProduct': dist([a - b for a, b in zip(ex[p], ex['current'])]),
                    'demandServed': round(A['demandServed'], 5), 'servedDiffVsApprovedPts': round(100 * (A['demandServed'] - ap['demandServed']), 3), 'servedDiffVsShadowPts': round(100 * (A['demandServed'] - cu['demandServed']), 3),
                    'stockoutsPerProductYear': round(A['stockoutsPerProductYear'], 3), 'excessTotalGBP_allSeeds': round(A['excessTotal'])}
# T3 label re-verification
ver = {'rule': 'pass iff stage1 demand served >= approved demand served - 0.02 (no more than 2 points below)', 'v2_json': [], 'v3': [], 'disagreements': []}
for lt in (30, 60):
    o = json.load(open('fading-stage1/t1-t4-lt%d.json' % lt))
    for sd, S in o['seeds'].items():
        for g, G in S['replay'].items():
            ap, s1 = G['approved']['demandServed'], G['stage1']['demandServed']; label = G['T3']['pass']; recomputed = s1 >= ap - 0.02; frompts = G['T3']['diffPts'] >= -2
            row = {'leadDays': lt, 'seed': sd, 'group': g, 'diffPts': G['T3']['diffPts'], 'storedLabel': label, 'recomputedFromServed': recomputed, 'recomputedFromPts': frompts}
            ver['v2_json'].append(row)
            if not (label == recomputed == frompts): ver['disagreements'].append(dict(row, source='v2 t1-t4 JSON'))
    for sd, PS in OUT['byLeadTime'][lt]['perSeed'].items():
        for g in GR:
            for p in POL:
                if p == 'approved': continue
                x = PS[g][p]; frompts = x['T3diffPts'] >= -2
                ver['v3'].append({'leadDays': lt, 'seed': sd, 'group': g, 'policy': p, 'diffPts': x['T3diffPts'], 'pass': x['T3pass']})
                if x['T3pass'] != frompts: ver['disagreements'].append({'source': 'v3', 'leadDays': lt, 'seed': sd, 'group': g, 'policy': p, 'diffPts': x['T3diffPts'], 'label': x['T3pass']})
ver['checked'] = {'v2': len(ver['v2_json']), 'v3': len(ver['v3'])}
ver['v3_failures'] = [r for r in ver['v3'] if not r['pass']]
ver['v2_closestToTolerance'] = sorted(ver['v2_json'], key=lambda r: r['diffPts'])[:3]
del ver['v3']
OUT['T3verification'] = ver
p = 'fading-stage1/v3-replay-lt30-v2days.json'
if os.path.exists(p):
    v = json.load(open(p)); o = json.load(open('fading-stage1/t1-t4-lt30.json')); mism = n = 0
    for sd, S in v['seeds'].items():
        for g in GR[:6]:
            for p3, p2 in (('approved', 'approved'), ('current', 'current'), ('stage1sep24', 'stage1')):
                rows = [r['p'][p3] for r in S['perProduct'].values() if r['g'] == g and r.get('cost')]; days = sum(r[4] for r in rows); P = len(rows)
                got = (round(sum(r[6] for r in rows) / max(1, days / P)), round(sum(r[0] for r in rows) / sum(r[1] for r in rows), 4), round(sum(r[2] for r in rows) / (days / 365), 3))
                ref = o['seeds'][sd]['replay'][g][p2]; n += 1; mism += got != (ref['excessGBP'], ref['demandServed'], ref['stockoutsPerProductYear'])
    OUT['v2Reproduction'] = {'compared': n, 'mismatches': mism, 'what': 'v3 harness run with the v2 month lengths (V2DAYS=1), lead 30 days: group excess, demand served and stock-outs of approved, today\'s shadow and the v2 Stage 1, against fading-stage1/t1-t4-lt30.json'}
print(json.dumps(OUT, indent=1))
