"""Soul Reaper: the fitted sculpt with a fuller skeleton. The mesh and its colours stay as they are, except where the fist
is cut loose from the shaft, so that the scythe can slide through it."""
import heapq,json,sys
from pathlib import Path
import numpy as np
from math import pi
GAME=Path(__file__).resolve().parents[3]; sys.path.insert(0,str(GAME/'art/infernal'))
from kit import Model
ROBE=12; ROWS=[1.16,.84,.50]; HEM=.12
def nz2(v): return v/np.linalg.norm(v,axis=-1,keepdims=True)
def ss(a,b,v): t=np.clip((v-a)/(b-a),0,1); return t*t*(3-2*t)
AX,DIR=np.array([.44133,.65441,.23242]),np.array([.04781,.99849,.02718])   # the shaft
BEND=np.array([[1.398,.4828,.2529],[1.729,.4918,.2559]])                                     # it is not quite straight where it is held
def shaft(y):
    y=np.asarray(y,float)[...,None]; a=AX+DIR*((y-AX[1])/DIR[1]); b=np.concatenate([np.interp(y,BEND[:,0],BEND[:,1]),y,np.interp(y,BEND[:,0],BEND[:,2])],-1); return np.where((y>1.35)&(y<1.78),b,a)
GRIP=shaft(1.63); LGRIP=np.array([-.80,1.25,.27]); LINK=np.array([-.80,1.03,.272])   # hand on the shaft, top of the chain, top of the lantern
BUTT=1.60                                                                             # from there to the end of the shaft
SHOULDER={1:(.25,1.67,-.03),-1:(-.24,1.673,.06)}; ELBOW={1:(.375,1.49,-.09),-1:(-.46,1.52,.15)}; WRIST={1:(.467,1.576,.19),-1:(-.693,1.404,.252)}
def robe(c,k):
    """Name of a joint of the robe: column, and a, b or c going down. Below the knee it counts as a leg in the wound pictures."""
    return 'robe%d'%c if k=='a' else 'thigh%d%s%s'%(c,k,'1' if c<6 else '-1')
SHAPE={}   # height -> centre x and z, radius of each column; filled by build()
def robe_at(y):
    """points of the robe's twelve columns at height y"""
    ys=SHAPE['y']; i=np.clip(np.searchsorted(ys,y)-1,0,len(ys)-2); u=np.clip((y-ys[i])/(ys[i+1]-ys[i]),0,1); c=SHAPE['c'][i]*(1-u)+SHAPE['c'][i+1]*u; r=SHAPE['r'][i]*(1-u)+SHAPE['r'][i+1]*u
    a=2*pi*np.arange(ROBE)/ROBE; return np.stack([c[0]+r*np.sin(a),np.full(ROBE,float(y)),c[1]+r*np.cos(a)],-1)
def nearest(P,F,seeds):
    """which seed each corner is nearest to, going along the surface"""
    _,weld=np.unique(np.round(P,4),axis=0,return_inverse=True); weld=weld.ravel(); n=weld.max()+1; Q=np.zeros((n,3)); Q[weld]=P; near=[{} for _ in range(n)]
    for f in weld[F]:
        for a,b in((f[0],f[1]),(f[1],f[2]),(f[2],f[0])): near[a][b]=near[b][a]=np.linalg.norm(Q[a]-Q[b])
    D=np.full(n,9e9); L=np.zeros(n,int); h=[]
    for k,s in enumerate(seeds):
        for i in np.unique(weld[s]): D[i]=0; L[i]=k; h.append((0.,int(i)))
    heapq.heapify(h)
    while h:
        d,i=heapq.heappop(h)
        if d>D[i]: continue
        for j,l in near[i].items():
            if d+l<D[j]: D[j]=d+l; L[j]=L[i]; heapq.heappush(h,(d+l,j))
    return L[weld],weld
def along(P,line):
    """distance to a line of points, and the height of the nearest point on it"""
    best=np.full(len(P),9.); y=np.zeros(len(P))
    for a,b in zip(line[:-1],line[1:]):
        a,b=np.array(a),np.array(b); t=np.clip((P-a)@(b-a)/((b-a)@(b-a)),0,1); q=a+t[:,None]*(b-a); d=np.linalg.norm(P-q,axis=1); k=d<best; best[k]=d[k]; y[k]=q[k,1]
    return best,y
# In the glass of the face these triangles still show brown from beside the picture: triangle -> three points of the texture, all in the mist
FACE={14090:[[0.1,0.5901],[0.0985,0.6008],[0.1029,0.5891]],16644:[[0.7797,0.2711],[0.7803,0.2744],[0.7853,0.2784]],16661:[[0.48,0.4473],[0.4851,0.4496],[0.4901,0.4518]],16665:[[0.4725,0.4553],[0.4621,0.4519],[0.4641,0.4547]],16666:[[0.4724,0.4554],[0.4651,0.4549],[0.4663,0.4567]],16790:[[0.4855,0.4417],[0.4756,0.4449],[0.481,0.4438]],16791:[[0.4796,0.4441],[0.4769,0.4447],[0.4814,0.4444]],16792:[[0.482,0.4436],[0.4829,0.4437],[0.4831,0.4431]],16794:[[0.4876,0.4468],[0.4808,0.4472],[0.491,0.4517]],16796:[[0.4878,0.4396],[0.4882,0.4384],[0.4887,0.4371]],16798:[[0.032,0.4768],[0.0547,0.4973],[0.0553,0.4899]],16799:[[0.178,0.6459],[0.1639,0.6462],[0.167,0.6493]],16800:[[0.1478,0.1689],[0.1377,0.1802],[0.1428,0.1801]]}
def clear(m):
    n=len(m.p); f=m.idx.reshape(-1,3).copy(); k=np.array(list(FACE)); src=f[k].ravel(); m.p=np.r_[m.p,m.p[src]]; m.n=np.r_[m.n,m.n[src]]; m.w=np.r_[m.w,m.w[src]]
    m.uv=np.r_[m.uv,np.array(list(FACE.values())).reshape(-1,2)]; f[k]=n+np.arange(len(src)).reshape(-1,3); m.idx=f.ravel()
def build():
    m=Model.old('soulReaper'); m.mend(); clear(m); old={n:i for i,n in enumerate(m.names)}; at=m.at
    P=m.p.astype(float); N=m.n.astype(float); UV=m.uv.astype(float); F=m.idx.reshape(-1,3).astype(int); w0=m.w
    k=w0[:,[old['light%d'%i] for i in range(6)]].sum(1)>.5; P[np.ix_(k,[0,2])]-=.016*nz2(P[np.ix_(k,[0,2])]-[-.84,.245])   # the lights sit in their windows, not before them
    # --- the fist lets go of the shaft
    q=(P[:,1]>1.72)&(P[:,0]<-.4); w0[q]=0; w0[q,old['wrist1']]=1                                # all of the blade's tip
    q=(w0[:,old['wrist1']]>.01)&(P[:,0]<.3)&(P[:,0]>-.4)&(P[:,1]<2.0); w0[q]=0; w0[q,old['chest']]=1   # and none of the shoulder
    s=w0[:,old['wrist1']]>.5; r=np.linalg.norm(P-shaft(P[:,1]),axis=1); far=s&(P[:,1]>1.75)|s&(P[:,1]<1.53)
    fist=s&~far&((P[:,1]<1.715)|(r>.045)); pole=s&~fist
    keep=[]; extra={}
    def twin(i):
        """the same corner again, on the shaft"""
        if i not in extra:
            extra[i]=len(P)+len(extra)
        return extra[i]
    for f in F:
        a=fist[f]; b=pole[f]
        keep.append([twin(i) if q and b.any() else i for i,q in zip(f,a)])
    F=np.array(keep); src=np.array(list(extra)); q=P[src]; c=shaft(q[:,1]); d=q-c; q=c+d*np.minimum(1,.026/np.maximum(1e-6,np.linalg.norm(d,axis=1)))[:,None]
    P=np.r_[P,q]; N=np.r_[N,N[src]]; UV=np.r_[UV,UV[src]]; w0=np.r_[w0,w0[src]]; fist=np.r_[fist,np.zeros(len(src),bool)]; pole=np.r_[pole,np.ones(len(src),bool)]
    # new wood where the fist was, with the colours of a plain piece of the same shaft
    f=(17170,17160,17164)
    n0=len(P); e1=np.cross(DIR,(0,0,1)); e1/=np.linalg.norm(e1); e2=np.cross(DIR,e1); rows=6; A=9; p=[];nn=[];uv=[];fs=[]
    for i in range(rows):
        for k in range(A):
            a=2*pi*k/(A-1); o=e1*np.cos(a)+e2*np.sin(a); p.append(shaft(1.375+.375*i/(rows-1))+o*.027); nn.append(o); g=np.array([.2+.5*abs(k/(A-1)*2-1),.2+.2*(i%2)]); uv.append(UV[f[0]]*(1-g.sum())+UV[f[1]]*g[0]+UV[f[2]]*g[1])
            if i and k: j=n0+i*A+k; fs+=[[j-A-1,j-A,j],[j-A-1,j,j-1]]
    P=np.r_[P,p]; N=np.r_[N,nn]; UV=np.r_[UV,uv]; F=np.r_[F,fs]; w0=np.r_[w0,np.zeros((len(p),w0.shape[1]))]; fist=np.r_[fist,np.zeros(len(p),bool)]; pole=np.r_[pole,np.ones(len(p),bool)]
    s=fist|pole; x,y,z=P.T; G=lambda *k:sum(w0[:,old[i]] for i in k)
    # --- sleeve, sleeve or body?
    LA,RA=G('arm1','elbow1')>.45,G('arm-1','elbow-1')>.45
    trunk=((G('base','mantle','hip-1','knee-1','ankle-1','ankle1')>.97)&(np.abs(x)<.2)|(G('chest','head')>.9)|(y<.45))&~LA&~RA&~s
    lab,weld=nearest(P,F,[trunk,LA,RA]); gear=s|pole|(G('chapel','bell','wrist-1',*['light%d'%i for i in range(6)],*['strip%d'%i for i in range(6)])>.5)
    lab[(lab==0)&(x>.37)&(y>.52)&(y<1.2)&(z<.1)]=1; lab[(lab==1)&(x<.28)&(z>.05)&(y<1.5)&(y>1.2)]=0; lab[gear]=3
    # --- skeleton
    J=[('base',None,(0,1.15,0)),('spine','base',(0,1.28,.01)),('chest','spine',(0,1.45,.02)),('neck','chest',(0,1.70,.04)),('head','neck',(0,1.80,.06))]
    for t in(-1,1):
        q=str(t); J+=[('arm'+q,'chest',SHOULDER[t]),('elbow'+q,'arm'+q,ELBOW[t]),('wrist'+q,'elbow'+q,WRIST[t]),('sleeve'+q,'elbow'+q,ELBOW[t]),('sleevelow'+q,'sleeve'+q,np.array(ELBOW[t])-[0,.36,0]),
            ('hip'+q,'base',at['hip'+q]),('knee'+q,'hip'+q,at['knee'+q]),('ankle'+q,'knee'+q,at['ankle'+q])]
    J+=[('propscythe','wrist1',GRIP),('proplink','wrist-1',LGRIP),('chapel','proplink',LINK),('bell','base',at['bell'])]
    for i in range(6): J+=[('light%d'%i,'chapel',at['light%d'%i]),('strip%d'%i,'chapel',at['strip%d'%i])]
    # the robe as it was cut: twelve columns round a middle that shifts with the height
    k=(lab==0)&(y<1.3); ys=np.arange(.08,1.33,.06); C=[];Rr=[]
    for h in ys:
        q=P[k&(np.abs(y-h)<.06)]; c=np.array([(np.percentile(q[:,0],6)+np.percentile(q[:,0],94))/2,(np.percentile(q[:,2],6)+np.percentile(q[:,2],94))/2]); C.append(c)
        a=np.arctan2(q[:,0]-c[0],q[:,2]-c[1]); l=np.hypot(q[:,0]-c[0],q[:,2]-c[1]); row=[]
        for j in range(ROBE):
            o=np.abs((a-2*pi*j/ROBE+pi)%(2*pi)-pi)<.35; row.append(np.percentile(l[o],65) if o.sum()>3 else np.nan)
        row=np.array(row); row[np.isnan(row)]=np.nanmean(row); Rr.append(.25*np.roll(row,1)+.5*row+.25*np.roll(row,-1))
    C,Rr=np.array(C),np.array(Rr)
    for _ in range(3): C[1:-1]=(C[:-2]+2*C[1:-1]+C[2:])/4; Rr[1:-1]=(Rr[:-2]+2*Rr[1:-1]+Rr[2:])/4
    SHAPE.update(y=ys,c=C,r=Rr)
    for lev,h in enumerate(ROWS):
        for c,q in enumerate(robe_at(h)): J.append((robe(c,'abc'[lev]),'base' if lev==0 else robe(c,'abc'[lev-1]),q))
    names=[j[0] for j in J]; ix={n:i for i,n in enumerate(names)}; W=np.zeros((len(P),len(names)))
    # --- weights. First what the sculpt says of trunk, head, arms and gear
    def add(n,v): W[:,ix[n]]+=v
    tr=G('base','mantle','bell','hip-1','knee-1','ankle-1','hip1','knee1','ankle1'); ch=G('chest'); hd=G('head'); both=tr+ch
    a,b=ss(1.17,1.32,y),ss(1.32,1.50,y); add('base',both*(1-a)); add('spine',both*a*(1-b)); add('chest',both*a*b); h=ss(.35,1,hd); add('head',hd*h); add('neck',hd*(1-h))
    for t in(-1,1):
        q=str(t)
        for n in('arm','elbow'): add(n+q,G(n+q))
    add('wrist-1',G('wrist-1')); cl=G('chapel'); k=ss(1.235,1.27,y); add('wrist-1',cl*k); l=ss(1.02,1.06,y); add('proplink',cl*(1-k)*l); add('chapel',cl*(1-k)*(1-l))
    for n in [f'{a}{i}' for a in('light','strip') for i in range(6)]: add(n,G(n))
    W[fist]=0; W[fist,ix['wrist1']]=1; W[pole]=0; W[pole,ix['propscythe']]=1
    k=G('wrist1')*(~s); add('wrist1',k)
    bell=G('bell')>.5; W[bell]=0; W[bell,ix['bell']]=1
    # sleeves: what hangs below the arm hangs by itself
    for t in(-1,1):
        q=str(t); k=(lab==(1 if t>0 else 2)); dist,ly=along(P,[SHOULDER[t],ELBOW[t],WRIST[t]]); dep=ly-y; sh=W[:,ix['chest']]+W[:,ix['neck']]+W[:,ix['head']]; sh=sh*ss(1.25,1.5,y)
        low=W[:,ix['base']]+W[:,ix['spine']]+(W[:,ix['chest']]-W[:,ix['chest']]*ss(1.25,1.5,y)); arm=W[:,ix['arm'+q]]; el=W[:,ix['elbow'+q]]; wr=W[:,ix['wrist'+q]]
        f=ss(.09,.26,dep); g=ss(.30,.56,dep); free=1-sh-wr; ratio=ss(.35,.65,el/np.maximum(1e-6,el+arm+low*.5)); new=np.zeros((len(P),len(names)))
        for n in('chest','neck','head'): new[:,ix[n]]=W[:,ix[n]]*ss(1.25,1.5,y)
        new[:,ix['wrist'+q]]=wr; new[:,ix['arm'+q]]=free*(1-f)*(1-ratio); new[:,ix['elbow'+q]]=free*(1-f)*ratio; new[:,ix['sleeve'+q]]=free*f*(1-g); new[:,ix['sleevelow'+q]]=free*f*g; W[k]=new[k]
    # robe
    k=np.where((lab==0)&(y<1.30)&~bell)[0]; hh=np.clip(y[k],ys[0],ys[-1]); cx=np.interp(hh,ys,C[:,0]); cz=np.interp(hh,ys,C[:,1]); a=(np.arctan2(x[k]-cx,z[k]-cz)/(2*pi)*ROBE)%ROBE; c=a.astype(int)%ROBE; f=a-a.astype(int); f=f*f*(3-2*f)
    l0=1-ss(ROWS[0]-.06,ROWS[0]+.06,y[k]); l1=1-ss(ROWS[1]-.09,ROWS[1]+.09,y[k]); l2=1-ss(ROWS[2]-.09,ROWS[2]+.09,y[k]); own=W[k].copy(); new=own*(1-l0)[:,None]
    for lev,v in zip('abc',(l0*(1-l1),l1*(1-l2),l2)):
        for j,u in((c,1-f),((c+1)%ROBE,f)): np.add.at(new,(np.arange(len(k)),[ix[robe(i,lev)] for i in j]),v*u)
    # shins and boots, where they show
    leg=np.zeros(len(k))
    for t in(-1,1):
        q=str(t); d,_=along(P[k],[at['knee'+q]+np.array([0,.06,0]),at['ankle'+q]]); boot=G('ankle'+q)[k]; shin=(G('knee'+q)[k] if t<0 else 0*boot); v=np.clip(boot+shin*(1-ss(.085,.13,d)),0,1); v=ss(.15,.7,v); o=np.clip(boot/np.maximum(1e-6,boot+shin),0,1)
        new=new*(1-v)[:,None]; new[:,ix['ankle'+q]]+=v*o; new[:,ix['knee'+q]]+=v*(1-o); leg+=v
    W[k]=new; W[W.sum(1)<1e-6,ix['base']]=1; W/=W.sum(1,keepdims=True)
    # smooth over the surface, so that no seam between two rules shows. Gear stays stiff
    _,weld=np.unique(np.round(P,4),axis=0,return_inverse=True); weld=weld.ravel(); n=weld.max()+1; cnt=np.bincount(weld,minlength=n)[:,None]; w=np.zeros((n,len(names))); np.add.at(w,weld,W); w/=cnt; stiff=np.zeros(n,bool); stiff[weld[gear&~(G('wrist-1')>.5)]]=True
    e=np.unique(np.sort(np.concatenate([weld[F][:,[0,1]],weld[F][:,[1,2]],weld[F][:,[2,0]]]),1),axis=0); deg=np.bincount(e.ravel(),minlength=n)[:,None]
    for _ in range(4):
        a=np.zeros_like(w); np.add.at(a,e[:,0],w[e[:,1]]); np.add.at(a,e[:,1],w[e[:,0]]); a=.5*w+.5*a/np.maximum(1,deg); w=np.where(stiff[:,None],w,a)
    W=np.where(gear[:,None]&~(G('wrist-1')>.5)[:,None],W,w[weld]); o=np.argsort(-W,1)[:,:4]; v=np.take_along_axis(W,o,1); v[v<.01]=0; v/=v.sum(1,keepdims=True)
    used=np.unique(F); new=np.full(len(P),-1); new[used]=np.arange(len(used))
    return dict(V=P[used],N=N[used],uv=UV[used],tris=new[F],bi=o[used],bw=v[used],names=names,parent=[ix[j[1]] if j[1] else -1 for j in J],pivot=np.array([np.asarray(j[2],float) for j in J]))
if __name__=='__main__':
    m=build(); print(len(m['V']),len(m['tris']),len(m['names'])); print(np.round(robe_at(1.16),2)[:,[0,2]].tolist(),np.round(robe_at(.5),2)[:,[0,2]].tolist())
    g=Model('soulReaper',m['V'],m['N'],m['uv'],m['tris'].ravel())
    for n,q,a in zip(m['names'],m['parent'],m['pivot']): g.joint(n,m['names'][q] if q>=0 else None,a)
    for k in range(4): g.w[np.arange(len(g.p)),m['bi'][:,k]]+=m['bw'][:,k]
    if len(sys.argv)>1: g.save(sys.argv[1])
