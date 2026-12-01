# Fading Stage 1: aggregate inventory-value impact for a HYPOTHETICAL 500-product customer. SYNTHETIC.
# Depends on: fading-stage1/impl-replay-lt30.json and impl-replay-lt60.json (run-impl.js: the IMPLEMENTED code).
# Run from stage3-design/stage3c/phase2:  python3 tools/fading-stage1/financial-500.py > fading-stage1/financial-500.json
#
# Customer (one per seed, so three customers per lead time), built only from products already replayed:
#   25 long-fade products    = 25 of the 80 'longFade' products, EVENLY SPACED in replay order (index floor(i x 80 / 25), i = 0..24):
#                              the 80 are 40 built from smooth then 40 from erratic library series, so this takes 13 smooth + 12 erratic,
#                              with fade months 14/18/22 and zero / 3-12% fades in rotation
#   25 repeated-gap products = the same 25 positions of 'repeat4' (4 cycles of 6 zero months + 1 normal month; worst-case construct)
#   Sensitivity: the repeated-gap products from 'repeat2' (2 cycles) instead; and the selection rule 'first25' (all smooth-based)
#   and 'last25' (all erratic-based) instead of evenly spaced
#   450 standard products    = all 360 'other' library products (40 each of smooth, trend up, trend down, seasonal, erratic, level
#                              shift up, level shift down, outliers, new) + the 40 intermittent + the 40 lumpy + the first 10 genuine
#                              library fades
# Totals are SUMS OF INDIVIDUAL PRODUCT RESULTS (never a median times a count):
#   excess GBP   = sum over products of each product's average value of stock not needed in the next 90 days
#   stock GBP    = sum over products of each product's average on-hand value
#   stock-outs   = stock-out events per year, summed over products (each product's events / its replayed years)
#   demand served = units served / units demanded over the customer
# Policies: approved (engine ropR), today's shadow (v4 branch; v2 replay definition: reorders at its ROP), today's shadow literal
# (no reorder while suspected), Stage 1 (the implementation).
import json
POL = {'approved': 'approved', 'current': "today's shadow", 'currentRunDown': "today's shadow, literal (no reorder while suspected)", 'c24': 'Stage 1 (implementation)'}
def take(a, rule):
    assert len(a) == 80
    return a[:25] if rule == 'first25' else a[-25:] if rule == 'last25' else [a[(i * 80) // 25] for i in range(25)]
def pick(S, variant, rule='even'):
    per = S['perProduct']; by = {}
    for pid, r in per.items(): by.setdefault(r['g'], []).append((pid, r))
    rg = 'repeat4' if variant == 'repeat4' else 'repeat2'
    sel = {'longFade': take(by['longFade'], rule), 'repeatedGap': take(by[rg], rule), 'standard': by['other'] + by['intermittent'] + by['lumpy'] + by['genuine'][:10]}
    assert len(sel['standard']) == 450 and len(sel['longFade']) == 25 and len(sel['repeatedGap']) == 25
    return sel
def tot(rows, p, unitCost=False):
    ex = st = outs = served = want = 0.0
    for pid, r in rows:
        a = r['p'][p]; d = a[4]
        if not d: continue
        c = r['cost'] if unitCost else 1
        ex += a[6] / d / c; st += a[5] / d / c; outs += a[2] / (d / 365); served += a[0]; want += a[1]
    return {'excess': ex, 'stock': st, 'stockoutsPerYear': outs, 'served': served, 'want': want}
OUT = {'note': 'SYNTHETIC. Hypothetical customer; Northstar demonstration unit costs (GBP 18.62-143.32 per unit) are ILLUSTRATIVE, not customer values.', 'construction': __doc__ if False else None, 'byLeadTime': {}}
for lt in (30, 60):
    D = json.load(open('fading-stage1/impl-replay-lt%d.json' % lt)); L = OUT['byLeadTime'][lt] = {}
    for variant, rule in (('repeat4', 'even'), ('repeat2', 'even'), ('repeat4', 'first25'), ('repeat4', 'last25')):
        V = L['repeatedGap=' + variant + ', selection=' + rule] = {}
        for sd, S in D['seeds'].items():
            sel = pick(S, variant, rule); allr = sel['longFade'] + sel['repeatedGap'] + sel['standard']; C = V[sd] = {'products': len(allr), 'excluded_no_cost': sum(1 for _, r in allr if not r.get('cost')), 'policies': {}, 'groups': {}}
            for p, lab in POL.items():
                t = tot(allr, p); C['policies'][p] = {'label': lab, 'excessGBP': round(t['excess']), 'avgStockGBP': round(t['stock']), 'stockoutsPerYear': round(t['stockoutsPerYear'], 1), 'demandServedPct': round(100 * t['served'] / t['want'], 3)}
            for g, rows in sel.items():
                G = C['groups'][g] = {}
                for p in POL: t = tot(rows, p); G[p] = {'excessGBP': round(t['excess']), 'avgStockGBP': round(t['stock']), 'stockoutsPerYear': round(t['stockoutsPerYear'], 2), 'demandServedPct': round(100 * t['served'] / t['want'], 3) if t['want'] else None}
                for base in ('approved', 'current'):
                    G['stage1Minus_' + base] = {k: round(G['c24'][k] - G[base][k], 3 if k == 'demandServedPct' else 2) for k in ('excessGBP', 'avgStockGBP', 'stockoutsPerYear', 'demandServedPct') if G['c24'][k] is not None}
                # cost invariance: each product's own ratio does not depend on its unit cost (cost multiplies both sides); the GROUP ratio
                # is a cost-weighted ratio, so it is invariant to a uniform change of all costs but not to a change of relative costs
                tu = {p: tot(rows, p, unitCost=True)['excess'] for p in ('approved', 'current', 'c24')}
                G['excessRatio_stage1_vs_approved'] = {'GBP_weighted': round(G['c24']['excessGBP'] / G['approved']['excessGBP'], 4) if G['approved']['excessGBP'] else None,
                                                       'units_equal_cost': round(tu['c24'] / tu['approved'], 4) if tu['approved'] else None}
            for base in ('approved', 'current'):
                a, b = C['policies']['c24'], C['policies'][base]
                C['stage1Minus_' + base] = {'excessGBP': a['excessGBP'] - b['excessGBP'], 'avgStockGBP': a['avgStockGBP'] - b['avgStockGBP'], 'stockoutsPerYear': round(a['stockoutsPerYear'] - b['stockoutsPerYear'], 1), 'demandServedPts': round(a['demandServedPct'] - b['demandServedPct'], 3)}
del OUT['construction']
print(json.dumps(OUT, indent=1))
