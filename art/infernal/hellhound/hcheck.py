"""hcheck.py [clips]: lowest point of each part of the skin in cm, foot slide while planted, sudden joint turns, loop seams"""
import sys; from hclips import *; from multiprocessing import Pool
m=np.load(hmesh.OUT); I=np.arange(0,len(m['P']),7); P_=m['P'][I]; J=m['J'][I]; W=m['W'][I]/255.; names=U.names; dom=J[:,0]
def one(n):
    s=CL[n](); f=np.arange(0,s.F,max(1,s.F//40)); o=np.zeros((len(f),len(I),3)); wd={q:s.world(q) for q in names}
    for i,q in enumerate(names):
        for k in range(4):
            j=np.flatnonzero((J[:,k]==i)&(W[:,k]>0))
            if len(j): R,P=wd[q]; o[:,j]+=W[j,k][None,:,None]*(np.einsum('fij,vj->fvi',R[f],P_[j]-U.pos[i])+P[f][:,None])
    y=o[...,1]*SM*100; g=[]
    for grp in('tail','paw_','hindpaw','body','ribs','jaw','muzzle','head','ear','elbow','wrist','shoulder','hock','stifle','hip','link'):
        d=np.isin(dom,[i for i,q in enumerate(names) if q.startswith(grp)])
        if d.any() and y[:,d].min()<-1.2: k=y[:,d].min(1).argmin(); g.append(f'{grp}:{y[:,d].min():.0f}@{s.t[f[k]]:.2f}')
    b=[]
    for q in names:
        if q.startswith('link'): lim=(40,30)
        else: lim=(16,8)
        d=np.degrees(np.linalg.norm(torv(T_(s.R[q][:-1])@s.R[q][1:]),axis=1)); a=np.abs(np.diff(d))
        if d.max()>lim[0] or a.max()>lim[1]: b.append(f'{q} {d.max():.0f}/{a.max():.0f}@{s.t[a.argmax()]:.2f}')
        if s.loop:
            x=np.degrees(np.linalg.norm(torv(T_(s.R[q][-1:])@s.R[q][:1])))
            if x>.6: b.append(f'SEAM {q} {x:.1f}')
    return f'{n:9s} under ground: '+' '.join(g)+' | '+'; '.join(b)
if __name__=='__main__':
    with Pool(4) as p:
        for r in p.imap(one,sys.argv[1:] or list(CL)): print(r)
