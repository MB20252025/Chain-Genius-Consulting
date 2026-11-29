# Guard analysis for the Phase 2 review (item 4). Analysis only; reads the per-origin records and the recorded per-product results
# from this folder. Usage: python3 tools/guard-analysis.py   (run from stage3-design/stage3c/phase2)
import json
P=json.load(open('per-origin-forecast-records.json')); R=json.load(open('per-product-forecast-eval.json'))
EV=range(23,33)
def tot(p,use):
  a=s=g=act=0
  for b in EV:
    r=p['o'][b-12]
    if r is None: continue
    ap,sh,ac=r; a+=abs(ap-ac); s+=abs(sh-ac); act+=ac
    g+=abs((sh if use(p,b) else ap)-ac)
  return a,s,g,act
worse=lambda e,b,act: e>=1.1*b and (e-b)>=0.05*max(act,1e-9)
# consistency with recorded records
for seed,v in R['seeds'].items():
  W={w['id'] for w in v['worse']}; W2={p['id'] for p in P[seed] if (lambda t: t[3] is not None and worse(t[1],t[0],t[3]))(tot(p,lambda p,b:True))}
  print('consistency',seed,W==W2,len(W),len(W2))
PATS=['smooth','trendUp','trendDown','seasonal','erratic','intermittent','lumpy','shiftUp','shiftDown','outliers','new','fading']
def summarize(seed,use):
  agg={k:[0,0,0] for k in PATS+['ALL']}; nw=nb=0; rej=[]; worst=[]
  for p in P[seed]:
    a,s,g,act=tot(p,use)
    if act is None: continue
    for k in (p['pattern'],'ALL'): agg[k][0]+=a; agg[k][1]+=s; agg[k][2]+=g
    if worse(g,a,act): nw+=1; worst.append((p['id'],p['pattern'],round(100*a/act,1) if act else None,round(100*g/act,1) if act else None))
    if worse(a,g,act): nb+=1
    # rejected = guard used approved at an origin where shadow differed
    if any(p['o'][b-12] and abs(p['o'][b-12][1]-p['o'][b-12][0])>1e-9 and not use(p,b) for b in EV): rej.append((p['id'],p['pattern']))
  ch={k:round(100*(v[2]-v[0])/v[0],1) for k,v in agg.items() if v[0]}
  return nw,nb,ch,rej,worst
def oracle(T):
  cache={}
  def use(p,b):
    if id(p) not in cache:
      a,s,g,act=tot(p,lambda p,b:True); cache[id(p)]=not (s>=1.1*a and (s-a)>=T/100*max(act,1e-9))
    return cache[id(p)]
  return use
def decision(n,rho,W=None):
  def use(p,b):
    E=[p['o'][j-12] for j in range(12,b-2) if p['o'][j-12]]
    if W: E=E[-W:]
    if len(E)<n: return False
    es=sum(abs(r[1]-r[2]) for r in E); ea=sum(abs(r[0]-r[2]) for r in E)
    return es<=(1+rho)*ea
  return use
seeds=['20261205','20261212','20261128']
def report(name,mk):
  print('\n##',name)
  for sd in seeds:
    nw,nb,ch,rej,worst=summarize(sd,mk(sd) if callable(mk) and mk.__code__.co_argcount==1 else mk)
    print(sd,'worse',nw,'better',nb,'rejected',len(rej),'| ALL',ch['ALL'],'int',ch['intermittent'],'lumpy',ch['lumpy'],'shUp',ch['shiftUp'],'shDn',ch['shiftDown'],'new',ch['new'],'fading',ch['fading'],'trDn',ch['trendDown'],'smooth',ch['smooth'])
    if worst: print('    still worse:',worst[:8])
report('NO GUARD (recorded)',lambda p,b:True)
for T in (2,5,10,20,50):
  report('ORACLE T=%d pts (ex post, uses the evaluated windows)'%T,oracle(T))
for n,rho,W in ((3,0,None),(3,0.1,None),(6,0,None),(6,0.1,None),(3,0.25,None),(3,0,6),(3,0.1,6)):
  report('DECISION-TIME n=%d rho=%.2f window=%s'%(n,rho,W),decision(n,rho,W))
print('\n### top regressions: guarded WAPE under each guard (approved -> unguarded -> guard)')
G={'oracleT5':oracle(5),'oracleT10':oracle(10),'dec_n3_r0':decision(3,0),'dec_n3_r10':decision(3,0.1),'dec_n3_r0_w6':decision(3,0,6)}
for sd in seeds:
  for w in R['seeds'][sd]['worse'][:6]:
    p=[q for q in P[sd] if q['id']==w['id']][0]
    row=[]
    for k,u in G.items():
      a,s,g,act=tot(p,u); row.append('%s %.0f'%(k,100*g/act) if act else k+' n/a')
    print(sd,w['id'],w['pattern'],w['approvedWAPE'],'->',w['shadowWAPE'],'|',', '.join(row))
occ=lambda p,b: p['pattern'] not in ('intermittent','lumpy')
dec=decision(3,0.1)
report('OPTION: no selection for intermittent+lumpy (approx. Occasional), others unguarded',occ)
report('OPTION: no selection for intermittent+lumpy, others decision-time n=3 rho=0.10',lambda p,b: occ(p,b) and dec(p,b))
import sys
V=[('None (recorded shadow)',lambda p,b:True),('Retrospective T=2',oracle(2)),('Retrospective T=5',oracle(5)),('Retrospective T=10',oracle(10)),('Retrospective T=20',oracle(20)),('Retrospective T=50',oracle(50)),
   ('Decision-time n>=3, rho 0',decision(3,0)),('Decision-time n>=3, rho 0.10',decision(3,0.1)),('Decision-time n>=3, rho 0.25',decision(3,0.25)),('Decision-time n>=3, rho 0, last 6',decision(3,0,6)),
   ('No selection for Occasional (intermittent+lumpy)',occ),('No selection for Occasional + decision-time rho 0 elsewhere',lambda p,b: occ(p,b) and decision(3,0)(p,b))]
print('\nTABLE')
for name,u in V:
  cells=[]
  for sd in seeds:
    nw,nb,ch,rej,worst=summarize(sd,u); cells.append('%d/%d/%d; all %+.1f int %+.1f lumpy %+.1f up %+.1f down %+.1f'%(nw,nb,len(rej),ch['ALL'],ch['intermittent'],ch['lumpy'],ch['shiftUp'],ch['shiftDown']))
  print('| %s | %s |'%(name,' | '.join(cells)))
