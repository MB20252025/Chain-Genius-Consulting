# Round 4: how much of the T4 (a) excess could a customer-maintained Active_YN flag remove? SYNTHETIC; ANALYSIS ONLY (the engine does not
# use Active_YN). Depends on: fading-stage1/impl-replay-lt{30,60}.json (run-impl.js, implemented code; opening 'own', the v3 method) and,
# if present, fading-stage1/round4/impl-replay-opening-approved-lt{30,60}.json (common opening stock).
# For a coverage rate c, the discontinued products whose id hashes below c are assumed flagged Active_YN = N and get the APPROVED policy
# (throughout the replay: a simplification); the rest keep Stage 1. Output: Stage 1 / approved group excess per seed (the T4 (a) ratio).
# Usage: python3 tools/fading-stage1/flag-coverage.py > fading-stage1/round4/flag-coverage.json
import json, hashlib, os
h = lambda pid: int(hashlib.sha256(pid.encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
OUT = {'note': 'SYNTHETIC; analysis of a proposed rule; T4 (a) passes at <= 1.05', 'results': {}}
for label, pat in (('opening own (v3 method)', 'fading-stage1/impl-replay-lt%d.json'), ('opening approved (common)', 'fading-stage1/round4/impl-replay-opening-approved-lt%d.json')):
    for lt in (30, 60):
        if not os.path.exists(pat % lt): continue
        D = json.load(open(pat % lt))
        for g in ('longFade', 'genuine'):
            rows = []
            for c in (0, 0.3, 0.6, 0.8, 0.9, 1.0):
                r = []
                for sd, S in D['seeds'].items():
                    P = [(pid, x) for pid, x in S['perProduct'].items() if x['g'] == g and x.get('cost')]
                    ex = lambda p, x: x['p'][p][6] / x['p'][p][4]
                    r.append(round(sum(ex('approved' if h(pid) < c else 'c24', x) for pid, x in P) / sum(ex('approved', x) for pid, x in P), 3))
                rows.append({'coverage': c, 'ratioMin': min(r), 'ratioMax': max(r), 'T4a_passAllSeeds': max(r) <= 1.05})
            OUT['results']['%s | %dd | %s' % (label, lt, g)] = rows
print(json.dumps(OUT, indent=1))
