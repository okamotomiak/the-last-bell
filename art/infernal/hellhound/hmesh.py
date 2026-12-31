"""The hound's mesh with its new skeleton: the game's Warg sculpt, stood square, and the hood, collar, horn ears and leash.
Everything is in model units (nose to tail = 1); K turns them into the units the Host is drawn in, SM into metres in the game."""
import re,sys,json; from pathlib import Path; sys.path.insert(0,str(Path(__file__).parent)); from rig import *
HERE=Path(__file__).resolve().parent
K=4.2; SIZE=.57; SM=K*SIZE; REPO=HERE.parents[2]; OUT=REPO/'build/infernal/hellhound.npz'; OX=.012
b2=lambda x,y,z:(x/K-OX,y/K,z/K)                       # the coordinates of ../build.py -> the sculpt's
NL=19                                                  # links of the leash
CHAIN=[b2(-.452,1.36,.905)]; STEP=(-.004/K,-.1165/K,-.012/K)
for k in range(NL): CHAIN.append(tuple(A(CHAIN[-1])+STEP))
def extend(): # the leash hangs on the collar, link by link
    global names,IX,B,Up,C
    par=[None if p<0 else names[p] for p in U.par]; C0=C; n0=len(names)
    names2=names+[f'link{k}' for k in range(NL)]; par+=['neck2' if k==0 else f'link{k-1}' for k in range(NL)]
    B2=np.vstack([B,A(CHAIN[:NL])]); C2=np.concatenate([C,np.tile(np.eye(3),(NL,1,1))]); Up2=np.vstack([Up,np.zeros((NL,3))])
    n2=names.index('neck2'); Up2[n0]=Up[n2]+C[n2]@(B2[n0]-B[n2])
    for k in range(1,NL): Up2[n0+k]=Up2[n0+k-1]+B2[n0+k]-B2[n0+k-1]
    return names2,par,B2,Up2,C2
names,PAR,B,Up,C=extend(); IX={n:i for i,n in enumerate(names)}
import rig as _r; _r.names,_r.IX,_r.B,_r.Up,_r.C=names,IX,B,Up,C; _r.U=Rig(names,PAR,Up); U=_r.U
def patch(P,T,UV,WW,most=80):
    """The sculpt lost slivers of skin when it was made light. Closes every small hole, in the colour next to it."""
    _,first,inv=np.unique(np.round(P*1e5).astype(int),axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); t=inv[T]; have={(int(a),int(b)) for k in range(3) for a,b in zip(t[:,k],t[:,(k+1)%3])}
    nxt={}; [nxt.setdefault(b,[]).append(a) for a,b in have if (b,a) not in have]; loops=[]
    while nxt:
        a=next(iter(nxt)); path=[a]
        while path[-1] in nxt:
            c=path[-1]; e=nxt[c].pop(); nxt.pop(c) if not nxt[c] else 0
            if e in path: loops.append(path[path.index(e):]); path=path[:path.index(e)+1]
            else: path.append(e)
    new=[]; n=len(P); p,u,w=[],[],[]
    for l in loops:
        if not 3<=len(l)<=most: continue
        if np.ptp(P[first[l]],0).max()>.1: continue # a long one shows less than its patch would
        j=first[l]; b=n+sum(map(len,p)); p.append(P[j]); u.append(np.repeat(UV[j[:1]],len(l),0)); w.append(WW[j]); new+=[(b,b+i,b+i+1) for i in range(1,len(l)-1)]
    print(len(loops),'holes',len(p),'closed'); return np.vstack([P,*p]),np.vstack([T,new]),np.vstack([UV,*u]),np.vstack([WW,*w])
def mesh():
    d=json.loads((REPO/'build/infernal/warg.json').read_text()); P=A(d['p']).reshape(-1,3); T=A(d['idx']).reshape(-1,3); uv=A(d['uv']).reshape(-1,2)
    J=A(d['bones']).reshape(-1,4); W=A(d['blend']).reshape(-1,4)/255; WW=np.zeros((len(P),len(names)))
    m=[IX[n] for n in d['joints']]
    for k in range(4): np.add.at(WW,(np.arange(len(P)),A(m)[J[:,k]]),W[:,k])
    WW/=WW.sum(1,keepdims=True); UV=np.stack([.5+(3%2+uv[:,0])*.25,(3//2+uv[:,1])*.25],1)
    H=np.stack([(P[:,0]+OX)*K,P[:,1]*K,P[:,2]*K],1); hy=[1.01,1.24,1.40,1.503]; cz,ax,az=[np.interp(H[:,1],hy,q) for q in([1.461,1.42,1.365,1.326],[.444,.442,.350,.258],[.418,.462,.402,.330])]
    ro=np.hypot(H[:,0]/ax,(H[:,2]-cz)/az); e=(H[:,1]>1.06)&(H[:,1]<1.55)&(H[:,2]<cz+.1)&(ro>.92)&(ro<1.35)&(H[:,2]>cz-.75*az); f=.92/ro[e]; print(e.sum(),'corners tucked under the hood')
    P[e,0]=H[e,0]*f/K-OX; P[e,2]=((H[e,2]-cz[e])*f+cz[e])/K
    e=np.isin(WW.argmax(1),[IX[q] for q in('ear_L','ear_R','eartip_L','eartip_R')]); c=P[e]; hx=np.array([IX['head']]); WW[e]=0; WW[e,hx]=1 # its own ears lie flat under the hood; the horn ones stand
    S=np.where(P[:,0]>c[:,0].mean(),1,0); [P.__setitem__((e&(S==q)),P[e&(S==q)].mean(0)*.75+P[e&(S==q)]*.25-[0,.012,0]) for q in(0,1)]
    P,T,UV,WW=patch(P,T,UV,WW); uv=P[:,:2]
    # ---- what it wears, drawn with the Host's own shape helpers
    src=(REPO/'art/infernal/build.py').read_text().split('\nstart()\n')[0]; g={'__file__':str(REPO/'art/infernal/build.py'),'__name__':'x'}; exec(compile(src,'build','exec'),g)
    g['start'](); g['rig']={n:0 for n in names}; use,pole,sweep,box,link=[g[n] for n in('use','pole','sweep','box','link')]; Mt={n:g[n] for n in('velvet','gold','fur','plate','hide','cloth','iron')}
    use('neck2'); pole(Mt['velvet'],(0,1.31,.82),(0,1.38,1.17),.5,.443,16)
    for s in(-1,1): pole(Mt['gold'],(0,1.339+s*.024,.977+s*.135),(0,1.346+s*.024,1.013+s*.135),.501-s*.02,n=16)
    ncol=len(g['vs'])
    for s in(-1,1):
        use('ear_L' if s>0 else 'ear_R'); a=len(g['vs']); sweep(Mt['fur'],[(.25*s,1.432,1.24,.148),(.31*s,1.60,1.20,.10),(.355*s,1.755,1.16,.055),(.39*s,1.884,1.13,.004)],8)
        for i in range(a,len(g['vs'])):
            if g['vs'][i][2]>1.68: g['ids'][i]=IX['eartip_L' if s>0 else 'eartip_R']
        use('neck2'); box(Mt['plate'],s*.476,1.37,.98,.034,.123,.114); box(Mt['hide'],s*.516,1.37,.98,.012,.05,.078)
    use('head'); sweep(Mt['cloth'],[(0,1.01,1.461,.444,.418),(0,1.24,1.42,.442,.462),(0,1.40,1.365,.350,.402),(0,1.503,1.326,.258,.330),(0,1.561,1.287,.044,.045)],14)
    for k in range(NL):
        use(f'link{k}'); x,y,z=(A(CHAIN[k])+A(CHAIN[k+1]))/2+[OX,0,0]; link(Mt['iron'],x*K,y*K,z*K,.05,.088,.021,k%2)
    use(f'link{NL-1}'); x,y,z=A(CHAIN[NL])+[OX,0,0]; link(Mt['iron'],x*K,y*K-.03,z*K,.075,.075,.024,NL%2) # the ring somebody held
    V=A(g['vs']); V=np.stack([V[:,0]/K-OX,V[:,2]/K,-V[:,1]/K],1); F=[]
    for f in g['fs']: F+=[(f[0],f[i],f[i+1]) for i in range(1,len(f)-1)]
    W2=np.zeros((len(V),len(names))); W2[np.arange(len(V)),A(g['ids']).astype(int)]=1
    q=np.arange(ncol); t=ss((V[q,2]-.200)/.07); W2[q]=0; W2[q,IX['neck1']]=1-t; W2[q,IX['neck2']]=t   # the collar gives a little
    P=np.vstack([P,V]); T=np.vstack([T,A(F)+len(uv)]); UV=np.vstack([UV,np.stack([A(g['uv'])[:,0],1-A(g['uv'])[:,1]],1)]); WW=np.vstack([WW,W2])
    o=np.argsort(-WW,1)[:,:4]; v=np.take_along_axis(WW,o,1); v/=v.sum(1,keepdims=True); q=np.round(v*255).astype(int); q[:,0]+=255-q.sum(1); o[q==0]=0
    # stand it square
    w=q/255.; S0=np.zeros_like(P)
    for k in range(4): S0+=w[:,k:k+1]*(np.einsum('nij,nj->ni',C[o[:,k]],P-B[o[:,k]])+Up[o[:,k]])
    key=np.round(S0*2e5).astype(np.int64); _,inv=np.unique(np.c_[key,(np.arange(len(P))>=len(uv))],axis=0,return_inverse=True); inv=inv.ravel()
    fn=np.cross(S0[T[:,1]]-S0[T[:,0]],S0[T[:,2]]-S0[T[:,0]]); N=np.zeros((inv.max()+1,3)); [np.add.at(N,inv[T[:,k]],fn) for k in range(3)]; N=N[inv]; N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
    return dict(P=S0,N=N,UV=UV,T=T,J=o,W=q)
if __name__=='__main__':
    m=mesh(); np.savez(OUT,**m); print(len(m['P']),len(m['T']),len(names),m['P'].min(0),m['P'].max(0))
