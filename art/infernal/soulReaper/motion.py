"""Posing, arm reach, hanging lantern and robe for the Soul Reaper. Model units, about a metre, +Z ahead, +X its left."""
import numpy as np
from math import pi
from mesh import ROBE,ROWS,HEM,robe,robe_at,shaft,GRIP,LGRIP,LINK,BUTT,DIR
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
        col={robe(c,k):c for c in range(ROBE) for k in 'abc'}; dom=m['bi'][np.arange(len(m['bi'])),m['bw'].argmax(1)]; k=np.array([q in col for q in s.names])[dom]&(m['V'][:,1]<.95)
        s.cloth=(np.c_[m['V'],np.ones(len(k))][k],m['bi'][k],m['bw'][k],np.array([col[s.names[q]] for q in dom[k]]))
        s.leg={}
        for t in('-1','1'): q=np.isin(dom,[s.ix['ankle'+t]]); s.leg[t]=(m['V'][q],m['bi'][q],m['bw'][q])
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
    grip=(.47,1.42,.32),shaft=(.02,1,-.02),blade=(-.93,0,.36),hold=1.38,elbowL=(1,-.7,-.5),
    lamp=(-.70,1.26,.32),elbowR=(-1,-.5,-.5),thigh=(9,-9,0),shin=(26,-14,30))
def reach(S,E0,H0,T,pole,slack=.999):
    """two bones from S to T; returns the elbow place and the target actually met"""
    a=np.linalg.norm(E0); b=np.linalg.norm(H0); v=T-S; L=np.linalg.norm(v); l=min(L,(a+b)*slack); d=v/L; T=S+d*l
    c=(a*a+l*l-b*b)/(2*a*l); p=nz(pole-(pole@d)*d); return S+d*a*c+p*a*np.sqrt(max(0,1-c*c)),T
STRETCH=.14   # what an upper arm may gain inside its wide sleeve
def make(rig,keys,seconds,loop=True,wind=(0,0,0),gravity=(0,-1,0),stiff=1.,settle=None,trail=.65,close=False,begin=None,end=None,frames=None):
    """keys: channel -> {phase: value}. Returns local rotations (F,J,3,3) and shifts (F,J,3), with the hanging things simulated.
    grip and lamp: where its left hand holds the shaft and its right hand the chain. hold: metres from there to the butt."""
    F=frames or int(round(seconds*FPS)); times=np.arange(F)/F if loop else np.linspace(0,1,F)
    ch={k:track(keys[k] if isinstance(keys.get(k),dict) else {0:keys.get(k,DEFAULT[k])},times,loop) for k in DEFAULT}
    ix=rig.ix; piv=rig.piv; R=np.tile(np.eye(3),(F,rig.n,1,1)); O=np.zeros((F,rig.n,3))
    shaft_rest=frame(DIR,(-1,0,-.055))
    for f in range(F):
        c={k:v[f] for k,v in ch.items()}; r=R[f]; o=O[f]
        o[ix['base']]=c['base']; r[ix['base']]=eul(c['lean'])
        for n in('spine','chest','neck','head'): r[ix[n]]=eul(c[n])
        for s in(-1,1):
            t=str(s); side=0 if s<0 else 1
            r[ix['hip'+t]]=rot((1,0,0),c['thigh'][side]); r[ix['knee'+t]]=rot((1,0,0),c['shin'][side]); r[ix['ankle'+t]]=rot((1,0,0),c['shin'][2])
        for s,key,pole in((1,'grip','elbowL'),(-1,'lamp','elbowR')):
            t=str(s); G,P=rig.fk(r,o); C=G[ix['chest']]; A,E,H=(ix[q+t] for q in('arm','elbow','wrist')); rest=GRIP if s>0 else LGRIP
            S=P[A]; e0=piv[E]-piv[A]; h0=rest-piv[E]; far=np.linalg.norm(c[key]-S); a=np.linalg.norm(e0); b=np.linalg.norm(h0)
            grow=np.clip(far/.97-a-b+.03,0,STRETCH); grow=grow*grow/(grow+.02); e1=e0*(1+grow/a); o[E]=e1-e0
            Q,T=reach(S,e1,h0,c[key],C@nz(c[pole]))
            hinge=nz(np.cross(Q-S,T-Q)+1e-6*C[:,0]); h_rest=nz(np.cross(e0,h0))
            Ga=frame(Q-S,hinge)@frame(e0,h_rest).T; Ge=frame(T-Q,hinge)@frame(h0,h_rest).T
            r[A]=C.T@Ga; r[E]=Ga.T@Ge
            if s>0:
                Gs=frame(c['shaft'],c['blade'])@shaft_rest.T
                # the wrist takes what a wrist can of the way to the shaft; the hand turns about the shaft it holds
                rel=Ge.T@Gs; w=np.clip((np.trace(rel)-1)/2,-1,1); an=np.degrees(np.arccos(w)); ax=np.array([rel[2,1]-rel[1,2],rel[0,2]-rel[2,0],rel[1,0]-rel[0,1]])
                hr=rot(ax,min(62,an*.75)) if an>.5 else np.eye(3); r[H]=hr; Gh=Ge@hr; d=rest-piv[H]; o[H]=(np.eye(3)-hr)@d
                q=ix['propscythe']; r[q]=Gh.T@Gs; o[q]=r[q]@(DIR*(BUTT-c['hold'][0]))
            else:
                # the hand droops over the chain, however the arm is held
                G,P=rig.fk(r,o); want=nz(G[H]@(LGRIP-piv[H])*.35+np.array([0,-.075,0])); g=frame(want,G[H][:,0])@frame(LGRIP-piv[H],(1,0,0)).T; rel=G[H].T@g; w=np.clip((np.trace(rel)-1)/2,-1,1); an=np.degrees(np.arccos(w)); ax=np.array([rel[2,1]-rel[1,2],rel[0,2]-rel[2,0],rel[1,0]-rel[0,1]])
                if an>.5: r[H]=rot(ax,min(30,an*.5))
    kneel(rig,R,O,loop)
    rest=hang(rig,R,O,loop,np.asarray(wind,float),np.asarray(gravity,float),stiff,settle,trail,close,begin,end)
    return R,O,rest
def kneel(rig,R,O,loop):
    """Where a foot would go into the ground the knee bends and the shin folds back, a little before and after too."""
    F=len(R); ix=rig.ix
    for t in('-1','1'):
        H,K,A=(ix[q+t] for q in('hip','knee','ankle')); V,b,w=rig.leg[t]; need=np.zeros(F); turn=lambda r,a:rot((1,0,0),a)@r
        def bent(f,u):
            r=R[f].copy(); r[H]=turn(r[H],-34*u); r[K]=turn(r[K],118*u); r[A]=turn(r[A],22*u); return r
        def low(r,f):
            G,P=rig.fk(r,O[f]); T=P-np.einsum('jab,jb->ja',G,rig.piv); return ((np.einsum('nkj,nj->nk',G[:,1][b],V)+T[:,1][b])*w).sum(1).min()
        for f in range(F):
            u=0.
            while u<1 and low(bent(f,u),f)<.015: u+=.05
            need[f]=u
        n=3; pad=np.r_[need[-n:],need,need[:n]] if loop else np.r_[[need[0]]*n,need,[need[-1]]*n]; big=np.array([pad[i:i+2*n+1].max() for i in range(F)])
        for _ in range(4): e=np.r_[big[-1:],big,big[:1]] if loop else np.r_[big[:1],big,big[-1:]]; big=.25*e[:-2]+.5*e[1:-1]+.25*e[2:]
        for f in range(F): R[f]=bent(f,big[f])
def hang(rig,R,O,loop,wind,grav,stiff,settle,trail,close,begin,end):
    """Lantern on its chain, bell, robe and sleeves: small steps of a real fall, held by their lengths."""
    F=len(R); ix=rig.ix; piv=rig.piv; sub=6; dt=1/FPS/sub
    GP=[rig.fk(R[f],O[f]) for f in range(F)]
    rest=np.stack([robe_at(y) for y in (*ROWS,HEM)],1); mid=rest.mean(0); wide=np.array([[np.ptp(rest[:,k,0])/2,np.ptp(rest[:,k,2])/2] for k in range(4)])
    seg=np.linalg.norm(np.diff(rest,axis=1),axis=-1); ring=np.linalg.norm(rest-np.roll(rest,-1,0),axis=-1)
    b=ix['base']; hand=ix['wrist-1']; La=np.linalg.norm(LINK-LGRIP); Lb=.30; Sl=np.array([.36,.34]); el=[ix['elbow-1'],ix['elbow1']]; Lc=.17
    def drive(t):
        i=t%F if loop else min(max(t,0),F-1); i0=int(i); i1=(i0+1)%F if loop else min(i0+1,F-1); u=i-i0
        mix=lambda k,j:GP[i0][k][j]*(1-u)+GP[i1][k][j]*u
        B=mix(0,b); U,_,V=np.linalg.svd(B); B=U@V
        return B,mix(1,b),mix(1,hand)+mix(0,hand)@(LGRIP-piv[hand]),np.array([mix(1,ix[n]) for n in('knee-1','knee1')]),np.array([mix(1,e) for e in el]),mix(1,ix['bell'])
    B,Pb,A,_,Eb,Bl=drive(0); X=(rest-piv[b])@B.T+Pb; L=np.array([A+grav*La,A+grav*(La+Lb)]); Z=np.stack([Eb+grav*Sl[0],Eb+grav*Sl.sum()],1); K=(Bl+grav*Lc)[None]
    if begin: X,L,Z,K=begin[0].copy(),begin[1][1:].copy(),begin[2][:,1:].copy(),begin[3].copy()
    X0,L0,Z0,K0=X.copy(),L.copy(),Z.copy(),K.copy()
    cyc=(3 if loop else 1); warm=0 if loop or begin else 40 if settle is None else settle; out=[None]*F
    def snap(): return X.copy(),np.array([A,*L]),np.concatenate([Eb[:,None],Z],1),K.copy()
    for n in range(-warm*sub,F*cyc*sub):
        t=n/sub; B,Pb,A,knees,Eb,Bl=drive(max(t,0) if not loop else t); tgt=(rest-piv[b])@B.T+Pb
        # what the cloth would like: half its cut, half to hang straight from the waist
        up=max(0.,B[1,1])**1.5; yaw=np.arctan2(B[0,2],B[2,2]); By=rot((0,1,0),np.degrees(yaw)); plain=(rest-rest[:,:1])@By.T+tgt[:,:1]; want=(1-trail*up)*tgt+trail*up*plain
        V=(X-X0)*(1-1.6*dt); X0=X.copy(); k=np.array([0,30,17,9.])[None,:,None]*stiff*(.22+.78*up)
        X=X+V+dt*dt*(grav*5.5+k*(want-X)+2.2*(wind-V/dt)*np.array([0,.4,.8,1.2])[None,:,None])
        for _ in range(5):
            X[:,0]=tgt[:,0]
            for j in range(3):
                d=X[:,j+1]-X[:,j]; l=np.linalg.norm(d,axis=-1,keepdims=True); e=d*(1-seg[:,j:j+1]/l)
                if j: X[:,j]+=.5*e; X[:,j+1]-=.5*e
                else: X[:,1]-=e
            d=np.roll(X,-1,0)-X; l=np.linalg.norm(d,axis=-1,keepdims=True); e=.25*d*(1-np.clip(l,ring[...,None]*(.35+.37*up),ring[...,None]*1.12)/l); X+=e; X-=np.roll(e,1,0)
            for q in knees:
                h=(X-q)*[1,.45,1]; l=np.linalg.norm(h,axis=-1,keepdims=True); push=np.maximum(0,.15-l)*h/(l+1e-9); push[:,0]=0; X+=push
            X[...,1]=np.maximum(X[...,1],.025)
        X[:,0]=tgt[:,0]
        v=(L-L0)*(1-4*dt); L0=L.copy(); L=L+v+dt*dt*(grav*9.8+.5*(wind-v/dt))
        for _ in range(8):
            d=L[0]-A; L[0]=A+d*La/np.linalg.norm(d); d=L[1]-L[0]; e=d*(1-Lb/np.linalg.norm(d)); L[0]+=e*.15; L[1]-=e*.85
            if up>.6:   # it knocks against the robe, not through it
                y=np.clip(L[1][1]-Pb[1]+piv[b][1],HEM,ROWS[0]); lv=[HEM,*ROWS[::-1]]; w=[np.interp(y,lv,wide[::-1,k])+.13 for k in(0,1)]; c=Pb+B@(np.array([np.interp(y,lv,mid[::-1,0]),y,np.interp(y,lv,mid[::-1,2])])-piv[b]); p=L[1]-c; g=np.hypot(p[0]/w[0],p[2]/w[1])
                if g<1: L[1][0]=c[0]+p[0]/g; L[1][2]=c[2]+p[2]/g
            L[:,1]=np.maximum(L[:,1],.13)
        d=L[0]-A; L[0]=A+d*La/np.linalg.norm(d)
        v=(Z-Z0)*(1-8*dt); Z0=Z.copy(); Z=Z+v+dt*dt*(grav*(22+30*(1-up))+2.6*(wind-v/dt)*np.array([.6,1.])[None,:,None])
        for _ in range(5):
            d=Z[:,0]-Eb; Z[:,0]=Eb+d*Sl[0]/np.linalg.norm(d,axis=-1,keepdims=True); d=Z[:,1]-Z[:,0]; e=d*(1-Sl[1]/np.linalg.norm(d,axis=-1,keepdims=True)); Z[:,0]+=.4*e; Z[:,1]-=.6*e; Z[...,1]=np.maximum(Z[...,1],.05)
        d=Z[:,0]-Eb; Z[:,0]=Eb+d*Sl[0]/np.linalg.norm(d,axis=-1,keepdims=True)
        v=(K-K0)*(1-2.5*dt); K0=K.copy(); K=K+v+dt*dt*(grav*9.8); front=B@nz(np.array([-.25,.12,1.])); d=K[0]-Bl; d+=front*max(0,.02-d@front); d*=Lc/np.linalg.norm(d); K[0]=Bl+d; K[0][1]=max(K[0][1],.05)
        if n==-1 or n==0 and not loop and out[0] is None: out[0]=snap()
        if (n+1)%sub==0 and n>=0:
            f=(n+1)//sub; g=f%F if loop else f
            if loop and f>=F*(cyc-1) or not loop and f<F: out[g]=snap()
    if begin: out[0]=begin
    to=out[0] if close else end
    if to:   # the last quarter settles where the next clip begins
        for f in range(F):
            u=min(1,max(0,(f/(F-1)-.72)/.28)); u=u*u*(3-2*u); out[f]=tuple(p*(1-u)+q*u for p,q in zip(out[f],to))
    for f in range(F):
        G,P=GP[f]; r=R[f]; o=O[f]; X,(A,L1,L2),Zs,K=out[f]
        # lantern, and the names under it hang straighter than it does
        Gh=G[hand]; face=nz(G[b][:,0]+.6*Gh[:,0]); g1=frame(A-L1,face)@frame(LGRIP-LINK,(1,0,0)).T; g2=frame(L1-L2,face)@frame(Y,(1,0,0)).T; r[ix['proplink']]=Gh.T@g1; r[ix['chapel']]=g1.T@g2
        for i in range(6):
            lag=out[max(0,f-2) if not loop else (f-2)%F][1]; g3=frame(nz((L1-L2)*.4+(lag[1]-lag[2])*.2+np.array([0,.12+.0*i,0])),face)@frame(Y,(1,0,0)).T; r[ix['strip%d'%i]]=g2.T@g3
        r[ix['bell']]=G[b].T@frame(P[ix['bell']]-K[0],G[b][:,0])@frame(Y,(1,0,0)).T
        # sleeves
        for s,t in enumerate(('-1','1')):
            E=P[el[s]]; rest_fore=(LGRIP if s==0 else GRIP)-piv[el[s]]; fore=G[el[s]]@rest_fore; fore=nz(nz(fore)*[1,.15,1]+.25*G[ix['chest']]@nz(rest_fore)); q0=nz(rest_fore*[1,0,1]); par=G[el[s]]; cur=E
            for lev,n in enumerate(('sleeve','sleevelow')):
                d=nz(Zs[s][lev+1]-cur); low=.13
                # on the ground it lies flat beside the arm, its outside up
                if (cur+Sl[lev]*d)[1]<low: h=nz(d*[1,0,1]+1e-3*G[b][:,2]*[1,0,1]-1e-3*G[b][:,1]*[1,0,1]); a=min(1,(low-(cur+Sl[lev]*d)[1])/.22); v=nz(fore*[1,0,1]); side=np.array([v[2],0,-v[0]])*(1 if s else -1); h=nz(h*(1-a)+a*nz(side+.25*h)); dy=np.clip((low-cur[1])/Sl[lev],-1,1); d=h*np.sqrt(1-dy*dy)+np.array([0,dy,0])
                g=frame(-d,fore)@frame(Y,q0).T; r[ix[n+t]]=par.T@g; par=g; cur=cur+Sl[lev]*d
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
    if not loop:   # folds on the ground settle, they do not flicker
        k=[ix[robe(c,q)] for c in range(ROBE) for q in 'abc']
        for _ in range(3):
            q=R[:,k].copy(); q[1:-1]=.25*R[:-2,k]+.5*R[1:-1,k]+.25*R[2:,k]; U,_s,V=np.linalg.svd(q[1:-1]); R[1:-1,k]=U@V
    return out[0],out[-1]
def matrices(rig,R,O):
    """what the shader wants: place now from place at rest"""
    out=np.zeros((len(R),rig.n,3,4))
    for f in range(len(R)):
        G,P=rig.fk(R[f],O[f]); out[f,:,:,:3]=G; out[f,:,:,3]=P-np.einsum('jab,jb->ja',G,rig.piv)
    return out
