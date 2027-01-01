"""The hound's skin on its skeleton. Takes the fitted sculpt as numbers (unpack.mjs), shares every corner out over more joints than it came with, and stands it straight.
Lengths as in rig.py: K turns them into the units the Host is drawn in, SM into metres in the game."""
from pathlib import Path; from rig import *
import scipy.sparse as sp
sys.path.insert(1,str(Path(__file__).resolve().parents[1])); from kit import Model
HERE=Path(__file__).resolve().parent; REPO=HERE.parents[2]; OUT=REPO/'build/infernal/hellhound.npz'; SIZE=.57; SM=K*SIZE; b=lambda q:B[IX[q]]*K
def seg(P,a,e): a,e=A(a,float),A(e,float); d=e-a; t=np.clip((P-a)@d/(d@d),0,1); return np.linalg.norm(P-a-t[:,None]*d,axis=1)
def mesh():
    m=Model.old('hellhound'); m.mend(); P,N,UV=[A(q,float) for q in(m.p,m.n,m.uv)]; T=np.reshape(m.idx,(-1,3)).astype(int); on=list(m.names); W0=np.asarray(m.w)
    _,ix,inv=np.unique(np.round(P*1e4).astype(int),axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); Q=P[ix]; W0=W0[ix]; t=inv[T]; n=len(Q); x,y,z=Q.T; old=lambda q:W0[:,on.index(q)]
    i,j=t.ravel(),np.roll(t,-1,1).ravel(); g=sp.coo_matrix((np.ones(len(i)),(i,j)),(n,n)).tocsr(); g=((g+g.T)>0).astype(float); M=.4*sp.identity(n)+.6*sp.diags(1/np.maximum(np.asarray(g.sum(1)).ravel(),1))@g
    def smooth(w,k):
        for _ in range(k): w=M@w
        return w
    # which leg piece, if any, owns each corner: the nearest capsule, against the trunk
    keys=['trunk']+[f'{q}_{s}' for s in 'LR' for q in('scapula','shoulder','elbow','wrist','paw','hip','stifle','hock','hindpaw')]; kx={q:i for i,q in enumerate(keys)}; D=np.full((n,len(keys)),9.)
    for a,e,rr in(((0,1.25,-.72),(0,1.22,-.2),.27),((.03,1.18,-.2),(.07,1.16,.2),.33),((.07,1.18,.2),(.07,1.28,.7),.36),((.07,1.35,.7),(.08,1.38,1.1),.40),((.05,1.4,1.1),(-.05,1.3,1.8),.36)): D[:,0]=np.minimum(D[:,0],seg(Q,a,e)-rr)
    mid=np.interp(z,[-1,-.3,.1,.6,1],[-.01,-.01,.05,.06,.06])
    for s,q in(('L',1),('R',-1)):
        side=(x-mid)*q>.03
        for a,e,rr in(('scapula','shoulder',.13),('shoulder','elbow',.17),('elbow','wrist',.14),('wrist','paw',.13),('hip','stifle',.23),('stifle','hock',.13),('hock','hindpaw',.12)): D[side,kx[f'{a}_{s}']]=(seg(Q,b(f'{a}_{s}'),b(f'{e}_{s}'))-rr)[side]
        for a in('paw','hindpaw'): p=b(f'{a}_{s}'); D[side,kx[f'{a}_{s}']]=(seg(Q,p+[0,-.03,.02],p+[0,-.03,.18])-.13)[side]
    D[(z<-1.12)|(z>1.0)&(y>.6),1:]=9; D[y<.6,0]=9
    lab=D.argmin(1); w=np.zeros((n,len(keys))); w[np.arange(n),lab]=1; fine=smooth(w,7); wide=smooth(fine,34); a=ss((y-.55)/.45)[:,None]; w=fine*(1-a)+wide*a
    W=np.zeros((n,len(names))); [W.__setitem__((slice(None),IX[q]),w[:,kx[q]]) for q in keys[1:]]
    # the trunk, shared along the spine
    tr=w[:,0]; ze=smooth(z[:,None],5)[:,0]; st=lambda c,h:ss((ze-(c-h))/(2*h)); r=[st(-.35,.20),st(-.03,.20),st(.34,.22),st(.80,.14),st(.975,.10),st(1.40,.13)]
    for q,v in(('hips',1-r[0]),('loin',r[0]*(1-r[1])),('body',r[1]*(1-r[2])),('chest',r[2]*(1-r[3])),('neck1',r[3]*(1-r[4])),('neck2',r[4]*(1-r[5])),('head',r[5])): W[:,IX[q]]+=tr*v
    # the tail, along its own line
    dr=TB[1:]-TB[:-1]; L=np.linalg.norm(dr,axis=1); cum=np.r_[0,np.cumsum(L)]; best=np.full(n,9.); al=np.zeros(n)
    for k in range(5): u=((Q-TB[k])@dr[k])/L[k]**2; u=np.clip(u,-1. if k==0 else 0,1); dd=np.linalg.norm(Q-TB[k]-u[:,None]*dr[k],axis=1); f=dd<best; best[f]=dd[f]; al[f]=(cum[k]+u*L[k])[f]
    tl=ss((-z-.80)/.26)*ss((y-.90)/.10)*(W[:,[IX[q+s] for q in('stifle_','hock_') for s in 'LR']].sum(1)<.5); tl=np.where(z<-1.2,1,tl); tl=smooth(tl,3); tl=np.where(z<-1.35,1,tl); al=smooth(al,3); W*=(1-tl)[:,None]; c=[np.ones(n)]+[ss((al-cum[k]+.09)/.18) for k in range(1,5)]+[np.zeros(n)]
    for k in range(5): W[:,IX[f'tail{k+1}']]+=tl*c[k]*(1-c[k+1])
    # jaw, muzzle and ears on the head; the bell on its ring
    jw=ss((1.15-.30*(z-1.60)-y)/.045+.5)*ss((z-1.56)/.16)*(y<1.2); W*=(1-jw)[:,None]; W[:,IX['jaw']]+=jw
    mz=ss((z-1.80)/.12)*ss((1.42-y)/.10)*(1-jw)*.7; W*=(1-mz)[:,None]; W[:,IX['muzzle']]+=mz
    for s,o in(('L','ear1'),('R','ear-1')): e=smooth((old(o)>.5)*1.,1)*ss((y-1.50)/.07); tp=ss((y-1.62)/.08)*e; W*=(1-e)[:,None]; W[:,IX['ear_'+s]]+=e-tp; W[:,IX['eartip_'+s]]+=tp
    be=ss((old('leash')-.35)/.3); W*=(1-be)[:,None]; W[:,IX['leash']]+=be
    rb=.7*ss((.42-np.abs(z-.2))/.3)*ss((1.5-y)/.25); q=rb*W[:,IX['body']]; W[:,IX['body']]-=q; W[:,IX['ribs']]+=q
    o=np.argsort(-W,1)[:,:4]; v=np.take_along_axis(W,o,1); v=np.where(v>.004,v,0); v/=v.sum(1,keepdims=True); q=np.round(v*255).astype(int); q[:,0]+=255-q.sum(1); o[q==0]=0
    # stand it straight
    S=np.zeros_like(Q); R=np.zeros((n,3,3)); w=q/255.
    for k in range(4): S+=w[:,k:k+1]*(np.einsum('nij,nj->ni',C[o[:,k]],Q/K-B[o[:,k]])+Up[o[:,k]]); R+=w[:,k,None,None]*C[o[:,k]]
    N=np.einsum('nij,nj->ni',R[inv],N); N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
    return dict(P=S[inv],N=N,UV=UV,T=T,J=o[inv],W=q[inv])
if __name__=='__main__':
    m=mesh(); np.savez(OUT,**m); print(len(m['P']),'corners',len(m['T']),'triangles',len(names),'joints',(m['P'].min(0)*K).round(3),(m['P'].max(0)*K).round(3))
