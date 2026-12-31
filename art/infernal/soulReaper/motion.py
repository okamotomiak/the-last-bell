"""Posing, arm reach, hanging lantern and robe for the Soul Reaper. Metres, +Z ahead, +X its left."""
import numpy as np
from math import pi
from mesh import ROBE,ROWS,HEM,robe,robe_at,GRIP,LGRIP
FPS=30; Y=np.array([0,1.,0])
def nz(v): v=np.asarray(v,float); return v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)
def rot(axis,deg):
    a=np.radians(deg); x,y,z=nz(axis); c,s=np.cos(a),np.sin(a); C=1-c
    return np.array([[c+x*x*C,x*y*C-z*s,x*z*C+y*s],[y*x*C+z*s,c+y*y*C,y*z*C-x*s],[z*x*C-y*s,z*y*C+x*s,c+z*z*C]])
def eul(p):
    """pitch (nod forward), yaw (to its left), roll (lean to its right), degrees"""
    return rot((0,1,0),p[1])@rot((1,0,0),p[0])@rot((0,0,1),p[2])
def frame(d,t):
    """columns: d, t made square to d, their cross"""
    d=nz(d); t=np.asarray(t,float); t=nz(t-(t*d).sum(-1,keepdims=True)*d); return np.stack([d,t,np.cross(d,t)],-1)
def track(keys,times,loop):
    """Smooth curve through keys {time: value}: no overshoot between equal keys."""
    T=np.array(sorted(keys)); V=np.array([np.atleast_1d(np.asarray(keys[t],float)) for t in sorted(keys)])
    if len(T)==1: return np.repeat(V,len(times),0)
    if loop: T=np.r_[T-1,T,T+1]; V=np.r_[V,V,V]
    h=np.diff(T)[:,None]; d=np.diff(V,axis=0)/h; m=np.zeros_like(V)
    a,b=d[:-1],d[1:]; h0,h1=h[:-1],h[1:]; w1,w2=2*h1+h0,h1+2*h0
    with np.errstate(all='ignore'): m[1:-1]=np.where(a*b>0,(w1+w2)/(w1/a+w2/b),0)
    i=np.clip(np.searchsorted(T,times,side='right')-1,0,len(T)-2); u=((times-T[i])/(T[i+1]-T[i]))[:,None]; hh=(T[i+1]-T[i])[:,None]
    return (2*u**3-3*u**2+1)*V[i]+(u**3-2*u**2+u)*hh*m[i]+(-2*u**3+3*u**2)*V[i+1]+(u**3-u**2)*hh*m[i+1]
class Rig:
    def __init__(s,m):
        s.names=list(m['names']); s.ix={n:i for i,n in enumerate(s.names)}; s.par=m['parent']; s.piv=m['pivot']; s.n=len(s.names)
        col={robe(c,k):c for c in range(ROBE) for k in 'abc'}; dom=m['bi'][np.arange(len(m['bi'])),m['bw'].argmax(1)]; k=np.array([q in col for q in s.names])[dom]&(m['V'][:,1]<.75)
        s.cloth=(np.c_[m['V'],np.ones(len(k))][k],m['bi'][k],m['bw'][k],np.array([col[s.names[q]] for q in dom[k]]))
    def under(s,G,P):
        """how far each column of the robe reaches below the ground"""
        v,b,w,c=s.cloth; T=P-np.einsum('jab,jb->ja',G,s.piv); M=np.concatenate([G[:,1],T[:,1:2]],1); y=(np.einsum('nkj,nj->nk',M[b],v)*w).sum(1); out=np.zeros(ROBE); np.minimum.at(out,c,y); return out
    def fk(s,R,off):
        """world rotation and place of every joint from local rotations and shifts"""
        G=np.zeros((s.n,3,3)); P=np.zeros((s.n,3))
        for i,p in enumerate(s.par):
            if p<0: G[i]=R[i]; P[i]=s.piv[i]+off[i]
            else: G[i]=G[p]@R[i]; P[i]=P[p]+G[p]@(s.piv[i]-s.piv[p]+off[i])
        return G,P
DEFAULT=dict(base=(0,0,0),lean=(0,0,0),spine=(0,0,0),chest=(0,0,0),neck=(0,0,0),head=(0,0,0),
    grip=(.40,.86,.20),shaft=(.02,1,-.04),blade=(-.8,0,.6),slide=0,elbowL=(1,-.7,-.5),
    lamp=(-.42,.84,.20),elbowR=(-1,-.7,-.5),thigh=(0,0,0),shin=(0,0,0),wide=0)
def reach(S,E0,H0,T,pole,slack=.999):
    """two bones from S to T; returns the elbow place and the target actually met"""
    a=np.linalg.norm(E0); b=np.linalg.norm(H0); v=T-S; L=np.linalg.norm(v); l=min(L,(a+b)*slack); d=v/L; T=S+d*l
    c=(a*a+l*l-b*b)/(2*a*l); p=nz(pole-(pole@d)*d); return S+d*a*c+p*a*np.sqrt(max(0,1-c*c)),T
def make(rig,keys,seconds,loop=True,wind=(0,0,0),gravity=(0,-1,0),floor=None,stiff=1.,settle=None,trail=.65,close=False,begin=None,end=None,frames=None):
    """keys: channel -> {phase: value}. Returns local rotations (F,J,3,3) and shifts (F,J,3), with the hanging things simulated."""
    F=frames or int(round(seconds*FPS)); times=np.arange(F)/F if loop else np.linspace(0,1,F)
    ch={k:track(keys[k] if isinstance(keys.get(k),dict) else {0:keys.get(k,DEFAULT[k])},times,loop) for k in DEFAULT}
    ix=rig.ix; piv=rig.piv; R=np.tile(np.eye(3),(F,rig.n,1,1)); O=np.zeros((F,rig.n,3))
    shaft_rest=frame((0,1,0),(-1,0,0))
    for f in range(F):
        c={k:v[f] for k,v in ch.items()}; r=R[f]; o=O[f]
        o[ix['base']]=c['base']; r[ix['base']]=eul(c['lean'])
        for n in('spine','chest','neck','head'): r[ix[n]]=eul(c[n])
        for s in(-1,1):
            t=str(s); side=0 if s<0 else 1
            r[ix['hip'+t]]=rot((1,0,0),c['thigh'][side])@rot((0,0,1),s*(3+c['thigh'][2])); r[ix['knee'+t]]=rot((1,0,0),c['shin'][side]); r[ix['foot'+t]]=rot((1,0,0),c['shin'][2])
        for s,key,pole in((1,'grip','elbowL'),(-1,'lamp','elbowR')):
            t=str(s); G,P=rig.fk(r,o); C=G[ix['chest']]; A,E,H=(ix[q+t] for q in('arm','elbow','hand')); rest=GRIP if s>0 else LGRIP
            S=P[A]; e0=piv[E]-piv[A]; h0=rest-piv[E]
            Q,T=reach(S,e0,h0,c[key],C@nz(c[pole])); 
            hinge=nz(np.cross(Q-S,T-Q)+1e-6*C[:,0]); h_rest=nz(np.cross(e0,h0))
            Ga=frame(Q-S,hinge)@frame(e0,h_rest).T; Ge=frame(T-Q,hinge)@frame(h0,h_rest).T
            r[A]=C.T@Ga; r[E]=Ga.T@Ge
            # the plate rides with a part of the arm's turn
            q=C.T@Ga; w=np.clip((np.trace(q)-1)/2,-1,1); an=np.degrees(np.arccos(w)); ax=np.array([q[2,1]-q[1,2],q[0,2]-q[2,0],q[1,0]-q[0,1]]); r[ix['pad'+t]]=rot(ax,an*.38) if an>.5 else np.eye(3)
            if s>0:
                Gs=frame(c['shaft'],c['blade'])@shaft_rest.T
                # the wrist takes what a wrist can of the way to the shaft
                rel=Ge.T@Gs; w=np.clip((np.trace(rel)-1)/2,-1,1); an=np.degrees(np.arccos(w)); ax=np.array([rel[2,1]-rel[1,2],rel[0,2]-rel[2,0],rel[1,0]-rel[0,1]])
                hr=rot(ax,min(45,an*.6)) if an>.5 else np.eye(3); r[H]=hr; Gh=Ge@hr
                r[ix['propscythe']]=Gh.T@Gs; o[ix['propscythe']]=r[ix['propscythe']]@np.array([0,c['slide'][0],0])
    rest=hang(rig,R,O,loop,np.asarray(wind,float),np.asarray(gravity,float),floor,stiff,settle,trail,close,begin,end)
    return R,O,rest
def hang(rig,R,O,loop,wind,grav,floor,stiff,settle,trail,close,begin,end):
    """Lantern on its chain, robe and sleeves: small steps of a real fall, held by their lengths."""
    F=len(R); ix=rig.ix; piv=rig.piv; sub=6; dt=1/FPS/sub; upright=grav[1]<-.9
    GP=[rig.fk(R[f],O[f]) for f in range(F)]
    lv=[*ROWS,HEM]; rest=np.array([[[robe_at(y)[1]*np.sin(2*pi*c/ROBE),y,robe_at(y)[0]+robe_at(y)[2]*np.cos(2*pi*c/ROBE)] for y in lv] for c in range(ROBE)])
    seg=np.linalg.norm(np.diff(rest,axis=1),axis=-1); ring=np.linalg.norm(rest-np.roll(rest,-1,0),axis=-1)
    b=ix['base']; hand=ix['hand-1']; at0=piv[ix['proplink0']]; La=.155; Lb=.29
    def drive(t):
        i=t%F if loop else min(max(t,0),F-1); i0=int(i); i1=(i0+1)%F if loop else min(i0+1,F-1); u=i-i0
        mix=lambda k,j:GP[i0][k][j]*(1-u)+GP[i1][k][j]*u
        B=mix(0,b); U,_,V=np.linalg.svd(B); B=U@V; Pb=mix(1,b)
        A=mix(1,hand)+mix(0,hand)@(at0-piv[hand])
        legs=[mix(1,ix[n]) for n in('knee-1','knee1','foot-1','foot1')]
        return B,Pb,A,legs,(mix(1,ix['elbow-1']),mix(0,ix['elbow-1'])),(mix(1,ix['elbow1']),mix(0,ix['elbow1']))
    B,Pb,A,*_=drive(0); X=(rest-piv[b])@B.T+Pb; X0=X.copy(); L=np.array([A+grav*La,A+grav*(La+Lb)]); L0=L.copy()
    if begin: X,L=begin[0].copy(),begin[1][1:].copy(); X0,L0=X.copy(),L.copy()
    cyc=(3 if loop else 1); warm=0 if loop or begin else 40 if settle is None else settle; outL=[None]*F; outX=[None]*F
    steps=range(-warm*sub,F*cyc*sub)
    for n in steps:
        t=n/sub; B,Pb,A,legs,_,_=drive(max(t,0) if not loop else t); tgt=(rest-piv[b])@B.T+Pb
        # what the cloth would like: half its cut, half to hang straight from the waist
        up=max(0.,B[1,1])**1.5; yaw=np.arctan2(B[0,2],B[2,2]); By=rot((0,1,0),np.degrees(yaw)); plain=(rest-rest[:,:1])@By.T+tgt[:,:1] if upright else tgt; want=(1-trail*up)*tgt+trail*up*plain
        V=(X-X0)*(1-1.6*dt)
        X0=X.copy(); k=np.array([0,30,17,9.])[None,:,None]*stiff*(.22+.78*up)
        X=X+V+dt*dt*(grav*5.5+k*(want-X)+2.2*(wind-V/dt)*np.array([0,.4,.8,1.2])[None,:,None])
        for _ in range(5):
            X[:,0]=tgt[:,0]
            for j in range(3):
                d=X[:,j+1]-X[:,j]; l=np.linalg.norm(d,axis=-1,keepdims=True); e=d*(1-seg[:,j:j+1]/l); 
                if j: X[:,j]+=.5*e; X[:,j+1]-=.5*e
                else: X[:,1]-=e
            d=np.roll(X,-1,0)-X; l=np.linalg.norm(d,axis=-1,keepdims=True); e=.25*d*(1-np.clip(l,ring[...,None]*(.35+.37*up),ring[...,None]*1.12)/l); X+=e; X-=np.roll(e,1,0)
            for q,rad in zip(legs[:2],(.17,.17)):
                d=X-q; along=d[...,1:2]*0
                h=d.copy(); h[...,1]*=.45; l=np.linalg.norm(h,axis=-1,keepdims=True); push=np.maximum(0,rad-l)*h/(l+1e-9); push[:,0]=0; X+=push
            if floor is None: X[...,1]=np.maximum(X[...,1],.025)
            else:
                nrm,off=floor; q=(X@nrm)-off; X+=np.maximum(0,.02-q)[...,None]*nrm
        X[:,0]=tgt[:,0]
        v=(L-L0)*(1-5*dt); L0=L.copy(); L=L+v+dt*dt*(grav*9.8+.5*(wind-v/dt))
        for _ in range(8):
            d=L[0]-A; L[0]=A+d*La/np.linalg.norm(d); d=L[1]-L[0]; e=d*(1-Lb/np.linalg.norm(d)); L[0]+=e*.15; L[1]-=e*.85
            # it knocks against the robe, not through it
            for q in(1,):
                if upright and up>.6:
                    y=L[q][1]-Pb[1]+piv[b][1]; cz,w,dd=robe_at(np.clip(y,.05,1.4)); p=(L[q]-Pb-B@np.array([0,0,cz])); g=np.hypot(p[0]/(w+.12),p[2]/(dd+.12))
                    if g<1: L[q][0]=Pb[0]+p[0]/g*1.; L[q][2]+= p[2]*(1/g-1)
            if floor is not None: nrm,off=floor; L+=np.maximum(0,.1-((L@nrm)-off))[:,None]*nrm
            elif upright: L[:,1]=np.maximum(L[:,1],.13)
        d=L[0]-A; L[0]=A+d*La/np.linalg.norm(d)
        if (n+1)%sub==0 and n>=0:
            f=(n+1)//sub; g=f%F if loop else f
            if loop and f>=F*(cyc-1) or not loop and f<F: outX[g]=X.copy(); outL[g]=np.array([A,*L])
        if n==(0 if not loop else F*(cyc-1)*sub-1) and not loop: outX[0]=X.copy(); outL[0]=np.array([A,*L])
    if begin: outX[0],outL[0]=begin
    to=(outX[0],outL[0]) if close else end
    if to:   # the last quarter settles where the next clip begins
        for f in range(F):
            u=min(1,max(0,(f/(F-1)-.72)/.28)); u=u*u*(3-2*u); outX[f]=outX[f]*(1-u)+to[0]*u; outL[f]=outL[f]*(1-u)+to[1]*u
    for f in range(F):
        G,P=GP[f]; r=R[f]; o=O[f]; X=outX[f]; A,L1,L2=outL[f]
        # lantern
        Gh=G[ix['hand-1']]; face=nz(G[b][:,0]+.6*Gh[:,0])
        g1=frame(A-L1,face)@frame(Y,(1,0,0)).T; g2=frame(L1-L2,face)@frame(Y,(1,0,0)).T; r[ix['proplink0']]=Gh.T@g1; r[ix['chapel']]=g1.T@g2
        # robe
        lift=np.zeros((ROBE,1))
        for go in range(9):
            cur=X[:,0].copy()
            for lev in range(3):
                d=nz(X[:,lev+1]-cur); l=seg[:,lev:lev+1]; low=lift+(.03 if lev==2 else .06)
                under=(cur+l*d)[:,1]<low[:,0]; flat=nz(d*[1,0,1]+1e-3*(X[:,0]-X[:,0].mean(0))*[1,0,1]); dy=np.clip((low-cur[:,1:2])/l,-1,1)
                d=np.where(under[:,None],flat*np.sqrt(1-dy*dy)+dy*Y,d); cur=cur+l*d; d0=rest[:,lev+1]-rest[:,lev]
                t=np.roll(X[:,lev+1]+X[:,lev],-1,0)-np.roll(X[:,lev+1]+X[:,lev],1,0); t0=np.roll(rest[:,lev+1]+rest[:,lev],-1,0)-np.roll(rest[:,lev+1]+rest[:,lev],1,0)
                up=min(1,max(0,G[b][1,1])); t=nz(t)*np.array([1,.25+.75*up,1])+.5*nz(t0)@G[b].T   # no fold so sharp that the hem swings under the ground
                W=frame(d,t)@np.swapaxes(frame(d0,t0),-1,-2)
                for c in range(ROBE): r[ix[robe(c,'abc'[lev])]]=(G[b] if lev==0 else last[c]).T@W[c]
                last=W
            deep=rig.under(*rig.fk(r,o)); deep=np.minimum(deep,.6*np.minimum(np.roll(deep,1),np.roll(deep,-1)))
            if deep.min()>-.025: break
            lift=np.minimum(.45,lift-deep[:,None]*.9)
        # strips lie on the front of the robe and stir a little by themselves
        C=G[ix['chest']]; front=(X[-1]+X[0]*2+X[1])/4; w=2*pi*f/F
        for i in range(6):
            col=[X[ROBE-1],X[0],X[1]][i%3]; par=C; a=P[ix['strip%d'%i]]
            stir=(.03 if loop else .02)*np.array([np.sin(w*2+i*1.9),0,.8+np.sin(w*(2 if i%2 else 3)+i*2.3)]) if loop else np.array([0,0,.02])
            pts=[a,.5*(col[0]+col[1])+B0(G[b],(0,.0,.045))*1+stir*.4,.5*(col[1]+col[2])+B0(G[b],(0,0,.06))+stir,col[3]*.75+col[2]*.25+B0(G[b],(0,0,.075))+stir*1.6]
            cur=a; long=(.313,.321,.36)
            for k,suf in enumerate(('','b','c')):
                d=nz(pts[k+1]-cur)
                if cur[1]+long[k]*d[1]<.03:   # it lies along the ground, not in it
                    h=nz(np.array([d[0],0,d[2]])+1e-3*G[b][:,2]*[1,0,1]); dy=np.clip((.03-cur[1])/long[k],-1,1); d=h*np.sqrt(1-dy*dy)+np.array([0,dy,0])
                g=frame(d,C[:,0])@frame((0,-1,.09 if k else .02),(1,0,0)).T; r[ix['strip%d%s'%(i,suf)]]=par.T@g; par=g; cur=cur+d*long[k]
        # the loose end of each sleeve lags and hangs
        for t in('-1','1'):
            Ge=G[ix['elbow'+t]]; local=Ge.T@grav; ang=np.degrees(np.arctan2(-local[2],-local[1])); r[ix['sleeve'+t]]=rot((1,0,0),np.clip(-ang*.35,-32,32))
    if not loop:   # folds on the ground settle, they do not flicker
        k=[ix[robe(c,q)] for c in range(ROBE) for q in 'abc']
        for _ in range(3):
            q=R[:,k].copy(); q[1:-1]=.25*R[:-2,k]+.5*R[1:-1,k]+.25*R[2:,k]; U,_s,V=np.linalg.svd(q[1:-1]); R[1:-1,k]=U@V
    return (outX[0].copy(),outL[0].copy()),(outX[-1].copy(),outL[-1].copy())
def B0(G,v): return G@np.asarray(v,float)
def matrices(rig,R,O):
    """what the shader wants: place now from place at rest"""
    out=np.zeros((len(R),rig.n,3,4))
    for f in range(len(R)):
        G,P=rig.fk(R[f],O[f]); out[f,:,:,:3]=G; out[f,:,:,3]=P-np.einsum('jab,jb->ja',G,rig.piv)
    return out
