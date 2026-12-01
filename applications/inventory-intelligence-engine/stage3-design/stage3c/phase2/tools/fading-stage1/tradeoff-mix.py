# Fading Stage 1: the trade-off between extra inventory and fewer stock-outs, and its sensitivity to the product mix. SYNTHETIC.
# Depends on: fading-stage1/impl-replay-lt{30,60}.json (run-impl.js, the implemented code). Run from stage3-design/stage3c/phase2.
# Usage: python3 tools/fading-stage1/tradeoff-mix.py > fading-stage1/tradeoff-mix.json
#
# Everything is a SUM OF INDIVIDUAL PRODUCT RESULTS from the replay (no medians multiplied by counts). For each special group the
# products are taken evenly spaced from the replayed set (index floor(i x N / k)). Quantities, Stage 1 minus today's shadow (v2 replay
# definition) and Stage 1 minus the literal shadow (no reorder while suspected):
#   dStock   = change in average stock VALUE held (GBP; an inventory value, NOT a cash loss or saving)
#   dExcess  = change in average value of stock not needed in the next 90 days (GBP; inventory value)
#   dOuts    = change in stock-out events per year (measured in the replay)
#   dLost    = change in units NOT served per year (measured), and their value at unit COST (an inventory-value proxy, not lost margin)
# Break-even (an ESTIMATE, not a measurement): with an ASSUMED annual carrying-cost rate r applied to dStock, the value each avoided
# stock-out event would need to have for Stage 1 to pay: r x dStock / (-dOuts). r = 15% and 25% are illustrative assumptions, not
# customer figures. The 450 standard products are omitted: their Stage 1 - shadow difference is GBP 71 to GBP 12k (financial-500.json).
import json
GROUPS = ('longFade', 'repeat4', 'gapReturn', 'genuine')
def pick(a, k): return [a[(i * len(a)) // k] for i in range(k)] if k else []
def agg(rows, p):
    d = {'stock': 0.0, 'excess': 0.0, 'outs': 0.0, 'lostUnits': 0.0, 'lostCost': 0.0}
    for pid, r in rows:
        a = r['p'][p]; days = a[4]
        if not days: continue
        y = days / 365; d['stock'] += a[5] / days; d['excess'] += a[6] / days; d['outs'] += a[2] / y; lost = (a[1] - a[0]) / y; d['lostUnits'] += lost; d['lostCost'] += lost * r['cost']
    return d
MIX = [('long fades only', {'longFade': 25}), ('long fades only', {'longFade': 80}), ('paused (gap-return) only', {'gapReturn': 25}), ('paused (gap-return) only', {'gapReturn': 80}),
       ('repeated gaps only', {'repeat4': 25}), ('library fades only', {'genuine': 40}),
       ('25 long fades + 25 paused', {'longFade': 25, 'gapReturn': 25}), ('25 long fades + 80 paused', {'longFade': 25, 'gapReturn': 80}), ('80 long fades + 25 paused', {'longFade': 80, 'gapReturn': 25}),
       ('500-customer specials (25 long fades + 25 repeated gaps)', {'longFade': 25, 'repeat4': 25})]
OUT = {'note': 'SYNTHETIC. Inventory values, not financial loss or savings. Break-even values are estimates under assumed carrying-cost rates.', 'byLeadTime': {}}
for lt in (30, 60):
    D = json.load(open('fading-stage1/impl-replay-lt%d.json' % lt)); L = OUT['byLeadTime'][lt] = []
    for name, mix in MIX:
        row = {'mix': name, 'counts': mix, 'seeds': {}}
        for sd, S in D['seeds'].items():
            by = {}
            for pid, r in S['perProduct'].items():
                if r.get('cost'): by.setdefault(r['g'], []).append((pid, r))
            rows = [x for g, k in mix.items() for x in pick(by[g], k)]
            s1, sh, rd, ap = agg(rows, 'c24'), agg(rows, 'current'), agg(rows, 'currentRunDown'), agg(rows, 'approved')
            e = {}
            for base, b in (('shadow', sh), ('literalShadow', rd), ('approved', ap)):
                dS, dX, dO, dU, dC = s1['stock'] - b['stock'], s1['excess'] - b['excess'], s1['outs'] - b['outs'], s1['lostUnits'] - b['lostUnits'], s1['lostCost'] - b['lostCost']
                e[base] = {'dStockGBP': round(dS), 'dExcessGBP': round(dX), 'dStockoutsPerYear': round(dO, 1), 'dUnitsNotServedPerYear': round(dU), 'dNotServedAtCostGBPperYear': round(dC),
                           'breakEvenPerAvoidedStockout_r15': round(0.15 * dS / -dO) if dO < -0.05 and dS > 0 else None, 'breakEvenPerAvoidedStockout_r25': round(0.25 * dS / -dO) if dO < -0.05 and dS > 0 else None}
            row['seeds'][sd] = e
        L.append(row)
print(json.dumps(OUT, indent=1))
