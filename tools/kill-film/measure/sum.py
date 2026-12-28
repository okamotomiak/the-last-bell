import json,statistics as S
from collections import Counter
G=__file__.rsplit('/',1)[0]+'/' if '/' in __file__ else './'
a=[k for i in range(3) for k in json.load(open(f'{G}foot-{i}.json'))]; t=[k for k in a if k['taken']]
print(len(a),'kills',len(t),'taken')
def q(n,f,hi=True):
    v=sorted(((f(k),k['key']) for k in t if f(k) is not None),reverse=hi); 
    if v: print(f"{n:14} med {S.median(x[0] for x in v):.3f}  worst",'  '.join(f"{x[0]} {x[1]}" for x in v[:4]))
q('edge-rim',lambda k:max(k['meet'])); q('stop moves',lambda k:k['stop']); q('cut-shoulder',lambda k:k['cut']); q('along',lambda k:k['along']); q('along lo',lambda k:k['along'],False); q('arm jump',lambda k:k['jump'])
for p in t[0]['near']: q('near '+p,lambda k:k['near'][p][0],False)
print({p:Counter(k['near'][p][1] for k in t if k['near'][p][0]<0) for p in t[0]['near']})
q('fist',lambda k:k['fist']); q('stretch',lambda k:k['stretch']); print('lets go',Counter(k.get('lets') for k in t))
for p in ['shield','sword','arm','knight sword']: q(p+' low',lambda k:k[p][0],False); q(p+' end',lambda k:k[p][3])
for i,n in enumerate(['hips','hand','shield','sword']): q('join '+n,lambda k:k['v']['join'][i][0])
for i,n in enumerate(['k hips','k tip in','k tip out']): q(n,lambda k:k['v']['knight'][i][0])
q('v arm',lambda k:k['v']['arm'][0]); q('v shield',lambda k:k['v']['shield'][0])
for i,n in enumerate(['still sh','still arm','still sw']): q(n,lambda k:k['v']['still'][i][0])
q('slide foot',lambda k:k['slide']['foot'][0]); q('slide knight',lambda k:k['slide']['knight'][0]); q('replay',lambda k:k['replay'])
print('slides at',Counter(k['slide']['foot'][1] for k in t).most_common(5),Counter(k['slide']['knight'][1] for k in t).most_common(5))
print('replay at',Counter(n for k in t for n in k['offs']))
d={}
for k in t:
    for x,n in k['knocks']: d.setdefault(n,[]).append(x)
print({n:(len(v),min(v),S.median(v),max(v)) for n,v in d.items()})
print('k sword low at',Counter(k['knight sword'][1] for k in t).most_common(12))
print('edge-rim >3cm',sorted([(max(k['meet']),k['along'],k['key']) for k in t if max(k['meet'])>.03]))
