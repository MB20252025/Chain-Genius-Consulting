# Fading Stage 1 commercial trade-off across many hypothetical 500-product customer mixes. SYNTHETIC.
# Depends on: fading-stage1/impl-replay-lt{30,60}.json (run-impl.js, the implemented code). Run from stage3-design/stage3c/phase2:
#   python3 tools/fading-stage1/commercial-mixes.py > fading-stage1/commercial-mixes.json
#
# MEASURED (synthetic): every customer total is a SUM OF INDIVIDUAL REPLAYED PRODUCTS, never a median times a count. The three seeds are
# pooled into product pools (each seed's products are different products): paused = gap-return (240), long fades (240; half to zero,
# half to 3-12% of the old level), library fades (120), repeated gaps (240, four cycles), intermittent (120), lumpy (120), regular =
# every other library pattern (1,080: smooth, trends, seasonal, erratic, level shifts, outliers, new). Products are taken without
# replacement, spread evenly through each pool (index floor(i x N / k)), so every mix draws on all three seeds.
# ASSUMED: the annual carrying-cost rate r (10%, 15%, 25%: illustrative, not customer figures).
# ESTIMATED: annual carrying cost of the extra stock = r x change in average stock value; break-even value per avoided stock-out event =
#   that cost / stock-out events avoided. These are NOT money lost or saved: the value of an avoided stock-out (lost margin, lost customer,
#   expediting) is unknown, and stock value is not a cash flow.
import json, sys
PATTERN = sys.argv[1] if len(sys.argv) > 1 else 'fading-stage1/impl-replay-lt%d.json'  # round 4: the replay files to use (default unchanged)
POOLS = ('paused', 'longFade', 'genuine', 'repeat4', 'intermittent', 'lumpy', 'regular')
MIXES = [  # name, {pool: count}; regular fills the rest to 500
    ('A very few paused, few discontinued', {'paused': 5, 'longFade': 10, 'genuine': 10, 'intermittent': 40, 'lumpy': 40}),
    ('B very few paused, moderate discontinued', {'paused': 5, 'longFade': 25, 'genuine': 15, 'intermittent': 40, 'lumpy': 40}),
    ('C moderate paused, moderate discontinued', {'paused': 25, 'longFade': 25, 'genuine': 15, 'intermittent': 40, 'lumpy': 40}),
    ('D many paused, moderate discontinued', {'paused': 75, 'longFade': 25, 'genuine': 15, 'intermittent': 40, 'lumpy': 40}),
    ('E many paused, few discontinued', {'paused': 75, 'longFade': 5, 'genuine': 5, 'intermittent': 40, 'lumpy': 40}),
    ('F many discontinued, few paused', {'paused': 5, 'longFade': 75, 'genuine': 25, 'intermittent': 40, 'lumpy': 40}),
    ('G many discontinued, many paused', {'paused': 75, 'longFade': 75, 'genuine': 25, 'intermittent': 40, 'lumpy': 40}),
    ('H intermittent-heavy (moderate paused/discontinued)', {'paused': 25, 'longFade': 25, 'genuine': 15, 'intermittent': 120, 'lumpy': 30}),
    ('I lumpy-heavy (moderate paused/discontinued)', {'paused': 25, 'longFade': 25, 'genuine': 15, 'intermittent': 30, 'lumpy': 120}),
    ('J mostly regular (moderate paused/discontinued)', {'paused': 25, 'longFade': 25, 'genuine': 15, 'intermittent': 5, 'lumpy': 5}),
    ('K repeated-gap heavy', {'paused': 25, 'longFade': 25, 'genuine': 15, 'repeat4': 75, 'intermittent': 40, 'lumpy': 40}),
    ('L last round\'s 500-product customer shape', {'longFade': 25, 'repeat4': 25, 'genuine': 10, 'intermittent': 40, 'lumpy': 40}),
]
def pick(a, k): assert k <= len(a), (k, len(a)); return [a[(i * len(a)) // k] for i in range(k)]
def agg(rows, p):
    t = dict(stock=0.0, excess=0.0, outs=0.0, served=0.0, want=0.0, lostCost=0.0)
    for r in rows:
        a = r['p'][p]; d = a[4]
        if not d: continue
        y = d / 365; t['stock'] += a[5] / d; t['excess'] += a[6] / d; t['outs'] += a[2] / y; t['served'] += a[0] / y; t['want'] += a[1] / y; t['lostCost'] += (a[1] - a[0]) / y * r['cost']
    return t
OUT = {'labels': {'measured': 'synthetic replay sums', 'assumed': 'carrying-cost rate r', 'estimated': 'annual carrying cost and break-even per avoided stock-out'}, 'byLeadTime': {}}
for lt in (30, 60):
    D = json.load(open(PATTERN % lt)); pool = {k: [] for k in POOLS}
    for S in D['seeds'].values():
        for r in S['perProduct'].values():
            if not r.get('cost'): continue
            g = r['g']; k = {'gapReturn': 'paused', 'other': 'regular'}.get(g, g)
            if k in pool: pool[k].append(r)
    L = OUT['byLeadTime'][lt] = {'poolSizes': {k: len(v) for k, v in pool.items()}, 'mixes': []}
    for name, mix in MIXES:
        mix = dict(mix); mix['regular'] = 500 - sum(mix.values()); rows = [r for k, n in mix.items() for r in pick(pool[k], n)]
        R = {p: agg(rows, p) for p in ('approved', 'current', 'currentRunDown', 'c24')}; s1 = R['c24']; e = {'mix': name, 'counts': mix, 'totals': {}, 'stage1Minus': {}}
        for p, t in R.items(): e['totals'][p] = {'stockGBP': round(t['stock']), 'excessGBP': round(t['excess']), 'stockoutsPerYear': round(t['outs'], 1), 'demandServedPct': round(100 * t['served'] / t['want'], 3), 'notServedAtCostGBPperYear': round(t['lostCost'])}
        for b in ('current', 'currentRunDown', 'approved'):
            t = R[b]; dS = s1['stock'] - t['stock']; dO = s1['outs'] - t['outs']
            e['stage1Minus'][b] = {'dStockGBP': round(dS), 'dExcessGBP': round(s1['excess'] - t['excess']), 'dStockoutsPerYear': round(dO, 1), 'dServedPts': round(100 * (s1['served'] / s1['want'] - t['served'] / t['want']), 3), 'dNotServedAtCostGBPperYear': round(s1['lostCost'] - t['lostCost']),
                                   'estimate': {('r%d' % (r * 100)): {'annualCarryingCostGBP': round(r * dS), 'breakEvenPerAvoidedStockoutGBP': (round(r * dS / -dO) if dO < -0.5 and dS > 0 else None)} for r in (0.10, 0.15, 0.25)}}
        L['mixes'].append(e)
OUT['source'] = PATTERN
# round 4: ranking of the mixes by estimated break-even per avoided stock-out against today's shadow (lower = Stage 1 pays more easily)
rank = {}
for lt, L in OUT['byLeadTime'].items():
    rank[lt] = sorted(([m['mix'], m['stage1Minus']['current']['estimate']['r15']['breakEvenPerAvoidedStockoutGBP']] for m in L['mixes']), key=lambda x: (x[1] is None, x[1] or 0))
OUT['rankingByBreakEven_r15_vsShadow'] = rank
print(json.dumps(OUT, indent=1))
