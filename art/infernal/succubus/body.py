"""The Succubus: a skeleton that can bend for the sculpt in sculpt.npz, and which joint moves which corner of it.
Game axes, +Y up, +Z forward, so her right hand (the needles) is at -X and her left (the goblet) at +X. Every joint rests unturned."""
import numpy as np
from pathlib import Path
from scipy.sparse import coo_matrix,diags
from scipy.sparse.csgraph import connected_components,dijkstra
A=lambda *p:np.array(p,float)
lerp=lambda a,b,t:a+(b-a)*t
unit=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)
Z=np.load(Path(__file__).with_name('sculpt.npz'))
P,N,UV,F=Z['P'].astype(float),unit(Z['N'].astype(float)),Z['UV'].astype(float),Z['F'].astype(int)
# some pieces of the plate on her left upper arm point at a black and a gold patch of the texture: they get the steel beside them
_c=P[F].mean(1);_u=UV[F].mean(1);_n=N[F].mean(1);_k=np.flatnonzero((_c[:,0]>.24)&(_c[:,0]<.34)&(abs(_c[:,1]-1.55)<.065)&(_c[:,2]>-.09)&(_c[:,2]<.05)&(_n[:,0]>.4)&((abs(_u-(.225,.02)).max(1)<.02)|(abs(_u-(.507,.035)).max(1)<.02)))
_s=UV[F[17906]];_o=F[_k].ravel();_m=len(P);_r=[np.linalg.lstsq(np.c_[P[F[17906]][:,1:],np.ones(3)],_s,rcond=None)[0]][0]
_q=np.c_[P[_o][:,1:],np.ones(len(_o))]@_r;_q=_s.mean(0)+np.clip(_q-_s.mean(0),-.012,.012)
P=np.concatenate([P,P[_o]]);N=np.concatenate([N,N[_o]]);UV=np.concatenate([UV,_q]);F=F.copy();F[_k]=np.arange(len(_o)).reshape(-1,3)+_m;_C=np.concatenate([Z['C'],Z['C'][_o]])
# corners at the same place are one point to the skeleton
_,rep,weld=np.unique(P.round(4),axis=0,return_index=True,return_inverse=True);weld=weld.ravel();V=P[rep].copy();T=weld[F];n=len(V)
C=np.zeros((n,3));np.add.at(C,weld,_C/255.);C/=np.bincount(weld)[:,None];red=C[:,0]-C[:,1]
E=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]);E=np.unique(np.sort(E,1),axis=0);E=E[E[:,0]!=E[:,1]];EL=np.linalg.norm(V[E[:,0]]-V[E[:,1]],axis=1)
X,Y,ZZ=V.T
def near(q,mask=None):
    d=np.linalg.norm(V-np.array(q,float),axis=1);return int(np.argmin(d if mask is None else np.where(mask,d,9)))
def grow(mask,q):
    k=mask[E].all(1);g=coo_matrix((EL[k],(E[k,0],E[k,1])),(n,n)).tocsr();return dijkstra(g,False,indices=near(q,mask))
part=lambda mask,q:np.isfinite(grow(mask,q))
def trail(tip,step,count,radius,mask=None,head=None):
    """Centre line of something thin, from its tip inwards, and the corners along it."""
    d=grow(np.ones(n,bool) if mask is None else mask,tip);line=[V[near(tip)]];have=np.zeros(n,bool);dirn=head
    for i in range(1,count+1):
        ahead=line[-1]+(dirn*step if dirn is not None else 0);k=(abs(d-i*step)<step*.75)&(np.linalg.norm(V-ahead,axis=1)<radius)
        if not k.any():break
        c=(V[k].min(0)+V[k].max(0))/2;have|=k;nd=unit(c-line[-1]);dirn=nd if dirn is None else unit(dirn+nd);line.append(c)
    return np.array(line),have|(np.linalg.norm(V-line[0],axis=1)<step)
def along(pts,q):
    """nearest place on a line of points: how far along (in points) and how far off"""
    best=np.full(len(q),9.);at=np.zeros(len(q))
    for i,(a,b) in enumerate(zip(pts,pts[1:])):
        ab=b-a;t=np.clip((q-a)@ab/(ab@ab),0,1);d=np.linalg.norm(q-a-t[:,None]*ab,axis=1);k=d<best;best[k]=d[k];at[k]=i+t[k]
    return at,best
def even(pts,m):
    pts=np.array(pts,float);s=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]);x=np.linspace(0,s[-1],m);return np.stack([np.interp(x,s,pts[:,i]) for i in range(3)],1)
RIG={}
def joint(k,p,parent=''):RIG[k]=(parent,A(*p))
# ---- parts
CUP=[(X>.53)&(X<.80)&(ZZ>.24)&((Y>1.565)&(Y<1.75)|(Y>1.487)&(Y<=1.565)&(np.hypot(X-.637,ZZ-.358)<.055)&(ZZ>.30))]
low=Y<.92
legR,legL=part(low,(-.17,.66,.17)),part(low,(.11,.6,.09))
panel=part(Y<1.02,(.05,.6,.27))
rib={s:part((Y>.485)&(Y<1.33)&(abs(X)>.4),(s*.88,.78,z)) for s,z in((-1,.05),(1,.1))}
gown=part(low&~rib[-1]&~rib[1],(0,.4,-.25))
wing={}
for s,q in((-1,(-.5,1.7,-.14)),(1,(.5,1.7,-.2))):wing[s]=part((X*s>.05)&(ZZ<.02)&(Y>1.2)&(red>.10),q)|part((X*s>.34)&(Y>1.2)&(ZZ<.05),q)
gown|=(Y<.9)&~legR&~legL&~panel&~rib[-1]&~rib[1]
NC,NR=11,6                                  # lines of the gown, points on each (the last is the hem)
TH=np.radians(np.linspace(-126,126,NC))     # round behind her: 0 is straight back, and the front stays open
main=part(gown,(0,.4,-.25))
def gownlines():
    k=gown;th=np.arctan2(X,-ZZ+.02);r=np.hypot(X,ZZ-.02);out=[]
    for t in TH:
        w=k&main&(abs(th-t)<np.radians(17));prof=[]
        for y in(.93,.80,.66,.52,.40,.28,.17,.09):
            q=w&(abs(Y-y)<.05);prof.append((np.median(r[q]),y))
        f=w&(Y<.045);rh=np.percentile(r[f],96);prof=[p for p in prof if p[0]<rh-.03]+[(lerp(prof[-1][0],rh,.35),.05),(rh,.012)]
        rr=[p[0] for p in prof];rr=np.maximum.accumulate(rr);pts=A(*[(a*np.sin(t),p[1],.02-a*np.cos(t)) for a,p in zip(rr,prof)]);out.append(even(pts,NR))
    return np.array(out)
GOWN=gownlines()
bri=C.mean(1)
def strand(tip,count,radius,head,mask):
    l,h=trail(tip,.045,count,radius,mask,A(*head));return l[::-1],h
notwing=~(wing[-1]|wing[1])
HAIR={'mane':strand((.02,1.285,-.13),12,.075,(0,1,0),notwing),'tail':strand((-.167,1.294,-.03),8,.075,(0,1,0),notwing),'braid':strand((-.196,1.131,.226),13,.06,(0,1,0),notwing)}
FING={-1:[(-.808,2.062,.275),(-.920,2.069,.238),(-.991,2.027,.188),(-1.026,1.962,.109)],1:[(.688,1.52,.455),(.738,1.527,.441),(.767,1.524,.421),(.778,1.521,.385)]}
THUMB={-1:(-.731,1.865,.202),1:(.689,1.557,.257)}
RIBBON={};RD={}
for s in(-1,1):
    d=grow(rib[s],(s*.55,1.32,.2));RD[s]=d=np.where(np.isfinite(d),d,0);line=[(-.557,1.36,.13) if s<0 else (.545,1.37,.24)]
    for a in np.arange(0,1.21,.1):
        q=rib[s]&(abs(d-a)<.05)&((s<0)|(X>.56)|(d<.2)|(d>.75));line.append((V[q].min(0)+V[q].max(0))/2)
    RIBBON[s]=even(line,7)
# ---- joints
PIV={'pad':{-1:(-.20,1.605,.07),1:(.205,1.58,.055)},'arm':{-1:(-.20,1.605,.07),1:(.205,1.58,.055)},'bicep':{-1:(-.31,1.572,.092),1:(.283,1.503,.09)},'elbow':{-1:(-.447,1.533,.118),1:(.385,1.402,.135)},'hand':{-1:(-.725,1.690,.155),1:(.535,1.425,.312)},
     'hip':{-1:(-.10,1.0,.060),1:(.10,1.0,.042)},'knee':{-1:(-.150,.645,.140),1:(.127,.625,.025)},'foot':{-1:(-.217,.140,.170),1:(.143,.140,.002)},'toe':{-1:(-.232,.035,.310),1:(.225,.035,.108)}}
YAW={-1:-6.6,1:33.6}                        # where her boots point in the sculpt
WR={s:A(s*.30,2.02,-.055) for s in(-1,1)}   # the wing's wrist, at the claw
TIP={-1:[A(-.722,1.381,-.131),A(-.527,1.379,-.161),A(-.321,1.23,-.225)],1:[A(.778,1.595,-.286),A(.595,1.494,-.272),A(.38,1.245,-.243)]}
def skeleton():
    joint('base',(0,1.06,.05));joint('spine',(0,1.14,.05),'base');joint('chest',(0,1.27,.045),'spine');joint('neck',(0,1.63,.03),'chest');joint('head',(0,1.72,.05),'neck')
    for s in(-1,1):
        t=str(s);joint('clav'+t,(s*.04,1.58,.05),'chest')
        for a,b in(('pad','clav'),('arm','clav'),('bicep','arm'),('elbow','bicep'),('hand','elbow'),('hip',''),('knee','hip'),('foot','knee'),('toe','foot')):joint(a+t,PIV[a][s],b+t if b else 'base')
        for i,q in enumerate(FING[s]):
            l,_=trail(q,.03 if s<0 else .02,11 if s<0 else 5,.045);k=l[9 if s<0 else 4];joint(f'fin{i}_0{t}',k,'hand'+t);joint(f'fin{i}_1{t}',l[7 if s<0 else 2],f'fin{i}_0{t}')
        a,b=((-.762,1.765,.19),(-.745,1.815,.20)) if s<0 else ((.655,1.485,.30),(.665,1.52,.272));joint('thumb0'+t,a,'hand'+t);joint('thumb1'+t,b,'thumb0'+t)
        joint('wing'+t,(s*.11,1.52,-.10),'chest');joint('wingW'+t,WR[s],'wing'+t)
        for i in range(3):joint(f'wf{i}_0{t}',WR[s],'wingW'+t);joint(f'wf{i}_1{t}',lerp(WR[s],TIP[s][i],.5)+A(s*[.10,.05,.02][i],0,0),f'wf{i}_0{t}')
        for i in range(6):joint(f'propRibbon{i}{t}',RIBBON[s][i],'elbow'+t if i==0 else f'propRibbon{i-1}{t}')
    joint('propCup',(.640,1.487,.372),'hand1')
    for k,m in(('mane',4),('tail',3),('braid',4)):
        l=even(HAIR[k][0],m+1);LINE[k]=l
        for i in range(m):joint(f'{k}{i}',l[i],('head' if k!='tail' else 'head') if i==0 else f'{k}{i-1}')
    LINE['panel']=A((.03,1.0,.27),(.035,.78,.285),(.04,.56,.285),(.045,.34,.27))
    for i in range(3):joint(f'panel{i}',LINE['panel'][i],'base' if i==0 else f'panel{i-1}')
    for c in range(NC):
        for r in range(NR-1):joint(f'gown{c}_{r}',GOWN[c,r],'base' if r==0 else f'gown{c}_{r-1}')
LINE={}
sm=lambda a,b,x:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
def weights():
    names=list(RIG);ix={k:i for i,k in enumerate(names)};W=np.zeros((n,len(names)))
    def put(mask,name,w=1.):W[np.flatnonzero(mask),ix[name]]+=np.broadcast_to(np.asarray(w,float),(n,))[mask]
    def give(mask,parts): # these corners belong to these joints and to no other
        W[mask]=0
        for k,w in parts:put(mask,k,w)
    def chain(mask,js,x,scale=1.): # x in joints; a bend is shared by the two either side of it
        x=np.clip(x,0,len(js)-1e-6);k=np.floor(x).astype(int);t=x-k;m=len(js)
        a=np.where(t<.3,np.maximum(k-1,0),k);b=np.where(t<.3,k,np.minimum(k+1,m-1));w=np.where(t<.3,.5+t/.6,np.where(t>.7,(t-.7)/.6,0))
        i=np.flatnonzero(mask);J=np.array([ix[j] for j in js]);sc=np.broadcast_to(scale,(n,));np.add.at(W,(i,J[a[i]]),(1-w[i])*sc[i]);np.add.at(W,(i,J[b[i]]),w[i]*sc[i])
    every=np.ones(n,bool)
    b=1-sm(1.10,1.18,Y);c=sm(1.21,1.32,Y);give(every,[('base',b),('spine',(1-b)*(1-c)),('chest',(1-b)*c)])
    skin=(red>.22)&(abs(X)<.12)&(Y>1.55)&(ZZ>-.05)
    h=(Y>1.70)&(abs(X)<.33)&~wing[-1]&~wing[1]&((X>-.30))|skin&(Y>1.64)
    rc=np.hypot(X/1.05,(ZZ-.035)/1.2);col=(Y>1.55)&(Y<1.775)&(rc<.135)&(red<.22)&(bri>.17)&((ZZ>0)|(rc>.06))&~HAIR['mane'][1]&~HAIR['braid'][1]&((Y<1.70)|(ZZ<.17)&(Y<1.72));h=h&~col;COL[:]=[col]
    give(h,[('head',1)]);give(skin&(Y<=1.70),[('neck',1-sm(1.66,1.70,Y)),('head',sm(1.66,1.70,Y))])
    for s in(-1,1):
        t=str(s);a,e,w=(PIV[k][s] for k in('arm','elbow','hand'));a,e,w=A(*a),A(*e),A(*w)
        at,off=along([a,e,w,w+(w-e)],V);m=(X*s>.13)&(Y>1.2)&(Y<2.2)&(off<.20)&~wing[s]&~h&(Y<np.where(X*s<.3,1.76,9))
        u=(V-a)@unit(e-a);sh=sm(-.05,.09,u);el=sm(.90,1.10,at);wr=sm(1.90,2.04,at);tw=np.where(at>.95,1,sm(.12,.80,u/np.linalg.norm(e-a)));sh=np.where(at>.45,1,sh)
        over=sm(-.02,.05,((V-a)-u[:,None]*unit(e-a))@unit(A(s*.35,1,0)));plate=(X*s>.145)&(X*s<.40)&(Y>a[1]-.03)&(at<.6)&(over>.5)&(u<.13)&(np.linalg.norm((V-a)-u[:,None]*unit(e-a),axis=1)>.065);pd=1-sm(.03,.13,u)*(1-over)-sm(.15,.24,u)*over;pd=np.where(plate,1,np.clip(pd,0,1))*(at<.7);sh=np.where(plate,np.maximum(sh,.95),sh);m&=sh>.0;cl=1-sh
        give(m,[('chest',cl*.45),('clav'+t,cl*.55),('pad'+t,sh*pd),('arm'+t,sh*(1-pd)*(1-el)*(1-tw)),('bicep'+t,sh*(1-pd)*(1-el)*tw),('elbow'+t,sh*el*(1-wr)),('hand'+t,sh*el*wr)])
        arm[s]=m
        for i,q in enumerate(FING[s]+[THUMB[s]]):
            l,hv=trail(q,.03 if s<0 else .02,(10 if i<4 else 5) if s<0 else 5,.040 if s<0 else .022)
            j0,j1=(f'fin{i}_0{t}',f'fin{i}_1{t}') if i<4 else ('thumb0'+t,'thumb1'+t);p0,p1=RIG[j0][1],RIG[j1][1];d=unit(p1-p0);L=np.linalg.norm(p1-p0);u=(V-p0)@d
            hv&=u>-.012;k0=sm(-.014,.016,u);k1=sm(L-.013,L+.013,u);give(hv,[('hand'+t,1-k0),(j0,k0*(1-k1)),(j1,k0*k1)])
        d=RD[s];top=(abs(X-s*.55)<.10)&(Y>1.27)&(Y<1.42)&(red>.15);js=[f'propRibbon{i}{t}' for i in range(6)]
        S=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(RIBBON[s],axis=0),axis=1))]);x=np.interp(d+S[-1]-1.22,S,np.arange(7));W[rib[s]]=0;chain(rib[s],js,x)
        # legs
        hp,k,f,to=(A(*PIV[j][s]) for j in('hip','knee','foot','toe'));m=legR if s<0 else legL
        lo=sm(k[1]+.045,k[1]-.045,Y);an=sm(f[1]+.055,f[1]-.02,Y);fw=unit((to-f)*A(1,0,1));q=(V-to)@fw;tw=sm(-.03,.03,q)*sm(.13,.08,Y);up=sm(1.02,.93,Y)
        m=m|((Y>=.9)&(Y<1.0)&(X*s>.02)&(abs(X)<.17)&(ZZ<.20)&(ZZ>-.1)&(bri<.2)&(red<.08));an=an*(lo>.99)
        give(m,[('base',1-up),('hip'+t,up*(1-lo)),('knee'+t,up*lo*(1-an)),('foot'+t,an*(1-tw)),('toe'+t,an*tw)]);leg[s]=m
        # wing: the arm of it to the wrist, then the skin shared between the fingers by where it lies in the fan
        m=wing[s];W0=WR[s];ex=unit(A(s*1.,0,-.18));ey=A(0,1,0);uv=lambda p:np.stack([(p-W0)@ex,(p-W0)@ey],-1);q=uv(V);ph=np.degrees(np.arctan2(q[:,0],-q[:,1])) # 0 straight down, more is further out
        ft=[np.degrees(np.arctan2(*(uv(p)*A(1,-1)))) for p in TIP[s]];ro=uv(A(s*.11,1.52,-.10));fr=np.degrees(np.arctan2(ro[0],-ro[1]));ln=np.linalg.norm(q,axis=1)
        xs=[fr]+ft[::-1];ws=[np.clip(np.interp(ph,xs,np.eye(4)[i]),0,1) for i in range(4)];ws=[v/sum(ws) for v in ws];nearw=sm(.03,.16,ln)*(1-sm(150,170,abs(ph)))
        root=sm(.05,.17,X*s);inner=ws[0]
        parts=[('chest',(1-root)),('wing'+t,root*inner*nearw+0*ln),('wingW'+t,root*(1-nearw))]
        for i in range(3):
            v=ws[3-i]*nearw*root;L=np.linalg.norm(TIP[s][i]-W0);o=sm(.36,.64,ln/L);parts+=[(f'wf{i}_0{t}',v*(1-o)),(f'wf{i}_1{t}',v*o)]
        give(m,parts)
    # goblet
    cup=CUP[0];give(cup,[('propCup',1)])
    for k in HAIR:
        l,hv=HAIR[k];js=[j for j in names if j.startswith(k)];x,off=along(LINE[k],V);hv=hv&(off<.085)&((bri<.30)|(C[:,0]-C[:,2]>.16));W[hv]=0;chain(hv,js,x)
        if k!='tail':
            r=hv&(x<.35);W[r]*=(.5+x[r]*1.4)[:,None].clip(0,1);put(r,'head',1-(.5+x*1.4).clip(0,1))
    x,_=along(LINE['panel'],V);pm=panel&(Y<1.0);W[pm]=0;chain(pm,[f'panel{i}' for i in range(3)],x);r=pm&(x<.4);W[r]*=(x[r]/.4)[:,None];put(r,'base',1-x/.4)
    # gown: between two lines, and along them
    k=np.flatnonzero(gown|((Y>=.92)&(Y<.99)&(red>.15)&~panel&(np.hypot(X,ZZ)>.12)&~leg[-1]&~leg[1]&(abs(X)<.4)))
    th=np.arctan2(X,-ZZ+.02);r=np.hypot(X,ZZ-.02);c=np.clip(np.interp(th,TH,np.arange(NC)),0,NC-1);GR[:]=0
    for v in k:
        c0=min(int(c[v]),NC-2);t=c[v]-c0;pl=lerp(GOWN[c0],GOWN[c0+1],t);pr=np.stack([lerp(np.hypot(GOWN[c0][:,0],GOWN[c0][:,2]-.02),np.hypot(GOWN[c0+1][:,0],GOWN[c0+1][:,2]-.02),t),pl[:,1],0*pl[:,1]],1)
        x_,_=along(pr,A((r[v],Y[v],0)));W[v]=0;one=np.zeros(n,bool);one[v]=True
        for q,w in((c0,1-t),(c0+1,t)):
            if w>1e-3:chain(one,[f'gown{q}_{i}' for i in range(NR-1)],np.full(n,x_[0]),w)
        if x_[0]<.4:W[v]*=x_[0]/.4;W[v,ix['base']]+=1-x_[0]/.4
    W/=W.sum(1,keepdims=True)
    # soften the borders between parts that are one piece in the sculpt
    incup=CUP[0][T];keep=T[~cut&(incup.all(1)|~incup.any(1))];e=np.concatenate([keep[:,[0,1]],keep[:,[1,2]],keep[:,[2,0]]]);e=np.concatenate([e,e[:,::-1]]);M=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(n,n)).tocsr();M.data[:]=1
    M=diags(1/np.maximum(np.asarray(M.sum(1)).ravel(),1))@M;hard=cup|(Y<.02)&(leg[-1]|leg[1])
    for _ in range(3):
        W2=.5*W+.5*(M@W);W2[hard]=W[hard];W=W2
    return names,W
arm={};leg={};COL=[None];GR=np.zeros(n)
# ---- the ribbons were cast in one piece with the gown: they are cut free where they touch it, and both ends drawn to a point
inrib=rib[-1]|rib[1];cut=inrib[T].any(1)&(~inrib&(Y<.6))[T].any(1)
def free():
    G=V.copy()
    for s in(-1,1):
        d=RD[s];x=sm(d[rib[s]].max()-.22,d[rib[s]].max(),d);l=RIBBON[s];at,_=along(l,V);i=np.minimum(at.astype(int),5);c=l[i]+(l[i+1]-l[i])*(at-i)[:,None];k=rib[s];G[k]=(V+(c-V)*(x*.92)[:,None])[k]
        nv=np.zeros((n,3));np.add.at(nv,weld,N);G[k]+=(unit(nv)*.007*(1-x)[:,None])[k] # a little thicker, or front and back cut through each other in a sharp bend
    th=np.arctan2(X,-ZZ+.02);r=np.hypot(X,ZZ-.02);R=np.hypot(GOWN[...,0],GOWN[...,2]-.02)
    k=np.flatnonzero(gown&(Y>.30)&(abs(X)>.35))
    for v in k:
        want=np.interp(th[v],TH,[np.interp(Y[v],GOWN[c,::-1,1],R[c,::-1]) for c in range(NC)]);ex=r[v]-want-.05
        if ex>0:f=(want+.05+ex*(1-.9*sm(.30,.42,Y[v])))/r[v];G[v]=A(X[v]*f,Y[v],.02+(ZZ[v]-.02)*f)
    return G
def thickness():
    """how far the folds stand off each point of the gown's lines, for when she lies on them"""
    k=np.flatnonzero(gown);d=np.linalg.norm(V[k,None]-GOWN.reshape(1,-1,3),axis=2);at=d.argmin(1);return np.array([np.percentile(d[at==i,i],80) if (at==i).any() else .05 for i in range(NC*NR)])
def build():
    RIG.clear();skeleton();names,W=weights();G=free();pos=P+(G-V)[weld];w=W[weld]
    # where the goblet's foot meets her palm each keeps its own copy of the skin between, so that it can leave her hand whole
    k=CUP[0][T];both=k.any(1)&~k.all(1);tri=F[~cut&~both];src=F[both].ravel();m=len(P);q=np.arange(len(src)).reshape(-1,3);e=np.eye(len(names));cu,ha=e[names.index('propCup')],e[names.index('hand1')]
    pos=np.concatenate([pos,pos[src],pos[src]]);nor=np.concatenate([N,N[src],N[src]]);uv=np.concatenate([UV,UV[src],UV[src]]);w=np.concatenate([w,np.tile(cu,(len(src),1)),np.tile(ha,(len(src),1))]);tri=np.concatenate([tri,q+m,q+m+len(src)])
    # the shoulder plates are hollow shells: a dark sleeve under the right one, so that nobody sees through it when that arm crosses her chest
    for s in(-1,):
        t=str(s);a=A(*PIV['arm'][s]);d=unit(A(*PIV['elbow'][s])-a);x=unit(np.cross(d,A(0,0,1)));z=np.cross(x,d);nu,nv=12,8
        th,ph=np.meshgrid(np.arange(nu)/nu*2*np.pi,np.linspace(0,np.pi,nv));q=np.stack([np.sin(ph)*np.cos(th),-np.cos(ph),np.sin(ph)*np.sin(th)],-1).reshape(-1,3);o=q@np.stack([x,d,z])
        i=np.arange(nu*(nv-1)).reshape(nv-1,nu);j=np.roll(i,-1,1);f=np.stack([np.stack([i,i+nu,j],-1),np.stack([j,i+nu,j+nu],-1)]).reshape(-1,3)
        near_=np.linalg.norm(V-a,axis=1)<.2;k=np.flatnonzero(near_&(red<.05));k=k[np.argsort(abs(C[k].mean(1)-.10))[0]];u=UV[np.flatnonzero(weld==k)[0]]
        l=q[:,1];g=np.zeros((len(o),len(names)));m0=len(pos);y=np.clip(l*.5+.5,0,1);g[:,names.index('clav'+t)]=(1-y)*.5;g[:,names.index('pad'+t)]=.5;g[:,names.index('arm'+t)]=y*.5
        pt=a+q[:,:1]*.048*x+l[:,None]*(.062*d)+q[:,2:]*.046*z+d*.012-A(0,0,.018)
        if np.einsum('ij,ij->i',np.cross(pt[f[:,1]]-pt[f[:,0]],pt[f[:,2]]-pt[f[:,0]]),pt[f].mean(1)-pt.mean(0)).sum()<0:f=f[:,::-1]
        pos=np.concatenate([pos,pt]);nor=np.concatenate([nor,o]);uv=np.concatenate([uv,np.tile(u,(len(o),1))]);w=np.concatenate([w,g]);tri=np.concatenate([tri,f+m0])
    top=np.argsort(-w,1)[:,:4];tw=np.take_along_axis(w,top,1);tw[tw<.004]=0;tw/=tw.sum(1,keepdims=True)
    return dict(rig={k:(p,q.copy()) for k,(p,q) in RIG.items()},pos=pos,nor=nor,uv=uv,tri=tri,bones=top,blend=tw)
if __name__=='__main__':
    from show import *
    m=build();print(len(m['pos']),len(m['tri']),len(RIG),'cut',cut.sum(),'cup',CUP[0].sum())
    np.set_printoptions(precision=2,suppress=True)
    for c in range(NC):print(c,round(np.degrees(TH[c])),np.stack([np.hypot(GOWN[c,:,0],GOWN[c,:,2]-.02),GOWN[c,:,1]],1).ravel())
    rng=np.random.default_rng(4);pal=rng.uniform(.1,1,(len(RIG),3));m['col']=np.einsum('vk,vkc->vc',m['blend'],pal[m['bones']])
    I=np.eye(4)[None].repeat(len(RIG),0)
    sheet(m,[I],[orbit(0,a,4.6,1.3,(0,1.05,0)) for a in(0,60,180,-60)]+[orbit(0,0,1.3,1.9,(-.85,1.85,.18)),orbit(0,20,1.2,1.7,(.62,1.5,.35)),orbit(0,150,2.6,1.5,(0,1.5,0)),orbit(0,-20,2.4,1.5,(0,1.5,0))],'/tmp/a.png',4,480,560)
