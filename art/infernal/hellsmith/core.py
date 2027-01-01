"""Turns tracks (torso rotations, foot and hammer paths) into joint matrices, with cloth, braids and bellows simulated."""
import numpy as np
from model import P,S as SC,A as AT,PAR,NAMES,IX,GRIP,SK
FPS=30
def nrm(a):return a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9)
def axis(ax,a):
    a=np.asarray(a,float);ax=nrm(np.broadcast_to(np.asarray(ax,float),a.shape+(3,)));c=np.cos(a)[...,None,None];s=np.sin(a)[...,None,None]
    x,y,z=np.moveaxis(ax,-1,0);o=np.zeros_like(x);K=np.stack([np.stack([o,-z,y],-1),np.stack([z,o,-x],-1),np.stack([-y,x,o],-1)],-2);I=np.eye(3)
    return I+s*K+(1-c)*(K@K)
X,Y,Z=np.eye(3)
def eul(yaw=0,pitch=0,roll=0):
    """Degrees. yaw turns to his left, pitch bends ahead, roll leans to his right."""
    a=np.broadcast_arrays(*[np.radians(np.asarray(q,float)) for q in(yaw,pitch,roll)]);return axis(Y,a[0])@axis(X,a[1])@axis(Z,a[2])
def quat(R):
    R=np.asarray(R);m=np.moveaxis(R,(-2,-1),(0,1));q=np.stack([1+m[0,0]-m[1,1]-m[2,2],1-m[0,0]+m[1,1]-m[2,2],1-m[0,0]-m[1,1]+m[2,2],1+m[0,0]+m[1,1]+m[2,2]],-1)
    k=q.argmax(-1);out=np.zeros(R.shape[:-2]+(4,));d=np.sqrt(np.maximum(q,1e-12))/2
    x,y,z,w=np.moveaxis(d,-1,0);a,b,c=m[2,1]-m[1,2],m[0,2]-m[2,0],m[1,0]-m[0,1];e,f,g=m[0,1]+m[1,0],m[0,2]+m[2,0],m[1,2]+m[2,1]
    opt=[np.stack([x,e/4/x,f/4/x,a/4/x],-1),np.stack([e/4/y,y,g/4/y,b/4/y],-1),np.stack([f/4/z,g/4/z,z,c/4/z],-1),np.stack([a/4/w,b/4/w,c/4/w,w],-1)]
    for i in range(4):out=np.where((k==i)[...,None],opt[i],out)
    return nrm(out)
def mat(q):
    x,y,z,w=np.moveaxis(nrm(q),-1,0);return np.stack([np.stack([1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],-1),np.stack([2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],-1),np.stack([2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],-1)],-2)
def cont(q):
    q=q.copy()
    for i in range(1,len(q)):
        if (q[i]*q[i-1]).sum()<0:q[i]*=-1
    return q
def slerp(a,b,t):
    qa,qb=quat(a),quat(b);qb=np.where((qa*qb).sum(-1,keepdims=True)<0,-qb,qb);return mat(qa+(qb-qa)*np.asarray(t,float)[...,None])
def smooth(a,s,loop=False):
    """gaussian over time, s in frames"""
    if s<=0:return a
    r=int(3*s+1);k=np.exp(-.5*(np.arange(-r,r+1)/s)**2);k/=k.sum();p=np.concatenate([a[-r:],a,a[:r]]) if loop else np.concatenate([np.repeat(a[:1],r,0),a,np.repeat(a[-1:],r,0)])
    return sum(k[i]*p[i:i+len(a)] for i in range(2*r+1))
def smoothR(R,s,loop=False):return mat(smooth(cont(quat(R)),s,loop)) if not loop else _sl(R,s)
def _sl(R,s):
    q=cont(quat(R))
    if (q[0]*q[-1]).sum()<0:return mat(smooth(q,s))
    return mat(smooth(q,s,True))
def keys(T,ks,loop=False):
    """Monotone cubic through keys: ks = [(t, value or vector[, 'h' to rest there])]. T: times."""
    from numpy import array
    t=array([k[0] for k in ks],float);v=array([np.atleast_1d(np.asarray(k[1],float)) for k in ks])
    if loop:L=loop;t=np.r_[t[-1]-L,t,t[0]+L];v=np.r_[v[-1:],v,v[:1]]
    h=np.diff(t);d=np.diff(v,axis=0)/h[:,None];m=np.zeros_like(v);n=len(t)
    for i in range(1,n-1):
        a,b=d[i-1],d[i];w1,w2=2*h[i]+h[i-1],h[i]+2*h[i-1];same=a*b>0
        with np.errstate(all='ignore'):m[i]=np.where(same,(w1+w2)/(w1/np.where(a==0,1,a)+w2/np.where(b==0,1,b)),0)
    if loop:m[0]=m[-3+0] if False else m[-2];m[-1]=m[1]
    T=np.asarray(T,float);i=np.clip(np.searchsorted(t,T,side='right')-1,0,n-2);u=np.clip((T-t[i])/h[i],0,1)[:,None];H=h[i][:,None]
    o=(1+2*u)*(1-u)**2*v[i]+u*(1-u)**2*H*m[i]+u*u*(3-2*u)*v[i+1]+u*u*(u-1)*H*m[i+1]
    return o[:,0] if o.shape[1]==1 else o
def frame(D,F):
    """Rotation taking +Z to D and -Y to the part of F square to it."""
    D=nrm(D);F=nrm(F-(F*D).sum(-1,keepdims=True)*D);y=-F;return np.stack([np.cross(y,D),y,D],-1)
def steady(D,F,most=40,s=2.):
    """F where it comes to lie along D jumps round it from one picture to the next. Such a jump is spread over the pictures beside it."""
    D=nrm(np.broadcast_to(D,np.broadcast_shapes(D.shape,F.shape)));F=np.broadcast_to(F,D.shape);G=nrm(F-(F*D).sum(-1,keepdims=True)*D);c=[G[0]]
    for i in range(1,len(D)):c.append(nrm(c[-1]-(c[-1]@D[i])*D[i]))
    c=np.array(c);a=np.unwrap(np.arctan2((np.cross(c,G)*D).sum(-1),(c*G).sum(-1)));j=np.r_[0,np.abs(np.diff(a))];hit=np.flatnonzero(j>np.radians(most))
    if not len(hit):return F
    k=np.zeros(len(a));i=np.arange(len(a))
    for h in hit:k=np.maximum(k,np.clip((3*s-np.abs(i-h+.5))/(1.5*s),0,1))
    a=a+(smooth(a,s)-a)*k;return c*np.cos(a)[:,None]+np.cross(D,c)*np.sin(a)[:,None]
def ik(a,b,la,lb,pole):
    """Elbow or knee between a and b. Returns the joint and the end that is reached."""
    d=b-a;L=np.linalg.norm(d,axis=-1,keepdims=True);m=(la+lb)*.995
    # come up to full stretch softly
    soft=.06*m;q=np.where(L>m-soft,m-soft*np.exp(-(L-(m-soft))/soft),L);q=np.maximum(q,abs(la-lb)*1.02+.02);n=d/L;e=a+n*q
    x=(la*la-lb*lb+q*q)/(2*q);h=np.sqrt(np.maximum(la*la-x*x,0));p=nrm(pole-(pole*n).sum(-1,keepdims=True)*n);return a+n*x+p*h,e
def aim(par,v0,v1,hint0,hint1):
    """World rotation that takes rest direction v0 to v1 and hint0 towards hint1."""
    A=frame(np.broadcast_to(v0,v1.shape),np.broadcast_to(hint0,v1.shape));B=frame(v1,hint1);return B@np.swapaxes(A,-1,-2)
def L(n):return np.linalg.norm(P[n][1]-P[P[n][0]][1])
class Pose:
    """N frames of joint world rotations R[j] and positions p[j]."""
    def __init__(s,N):s.N=N;s.R={};s.p={};s.move={};s.big={}   # big: scales, in the sculpt's directions
    def put(s,j,R=None,off=None):
        par,piv=P[j]
        if par:
            pp=P[par][1];q=piv-pp
            if off is not None:q=q+off;s.move[j]=np.broadcast_to(off,(s.N,3))
            s.p[j]=s.p[par]+np.einsum('nij,...j->ni',s.R[par],q) if off is None else s.p[par]+np.einsum('nij,nj->ni',s.R[par],np.broadcast_to(q,(s.N,3)))
        s.R[j]=s.R[par] if R is None else R
    def mats(s):
        M=np.tile(np.eye(4),(s.N,len(NAMES),1,1))
        for i,n in enumerate(NAMES):T=s.R[n]@AT[n]*s.big.get(n,np.ones((1,1)))[:,None,:];M[:,i,:3,:3]=T;M[:,i,:3,3]=s.p[n]-np.einsum('nij,j->ni',T,SC[n])
        return M
def solve(t):
    """t: dict of tracks, all optional but N.
    pel (N,3) shift of the hips, Rpel Rsp Rch Rnk Rhd world rotations, f1 f-1: ankle (N,3), Rf1.. foot rotations, toe1.. bend deg, kn1.. knee poles
    grip (N,3) fist centre in the world, D way the haft points, F way the face looks, el-1/el1 elbow poles
    left: 0..1 how much the left hand is on the haft, lpos its centre when free, lR its rotation when free, lslide place on the haft, shut 0..1"""
    N=t['N'];s=Pose(N);g=lambda k,d:np.broadcast_to(np.asarray(t.get(k,d),float),(N,)+np.shape(d));I=np.eye(3)
    s.p['pelvis']=P['pelvis'][1]+g('pel',np.zeros(3));s.R['pelvis']=g('Rpel',I);s.move['pelvis']=g('pel',np.zeros(3))
    s.put('spine',g('Rsp',I));s.put('chest',g('Rch',I));s.put('neck',g('Rnk',I));s.put('head',g('Rhd',I))
    for k in(-1,1):
        S=str(k);hip='hip'+S;s.put(hip,None);A=P['foot'+S][1];foot=g('f'+S,A)
        kn,e=ik(s.p[hip],foot,L('knee'+S),L('foot'+S),nrm(g('kn'+S,np.array([k*.22,0,1.]))))
        s.R[hip]=aim(0,P['knee'+S][1]-P[hip][1],nrm(kn-s.p[hip]),X,np.cross(nrm(g('kn'+S,np.array([k*.22,0,1.]))),nrm(e-s.p[hip])));s.put('knee'+S,None)
        s.R['knee'+S]=aim(0,A-P['knee'+S][1],nrm(e-s.p['knee'+S]),X,s.R[hip]@X);s.put('foot'+S,g('Rf'+S,I));s.put('toe'+S,s.R['foot'+S]@axis(X,np.radians(-g('toe'+S,0.))))
    D=nrm(g('D',Z));F=g('F',-Y);grip=g('grip',GRIP[-1]);left=g('left',0.);Rl=g('lR',I);lpos=g('lpos',GRIP[1]);slide=g('lslide',-.26);relax=g('relax',1.)
    for k in(-1,1):
        S=str(k);palm=GRIP[k];arm='arm'+S;w0=palm-P['hand'+S][1];la,lb=L('elbow'+S),L('hand'+S);pole=nrm(g('el'+S,np.array([k*.8,-.5,-.6])))
        f0=nrm(P['hand'+S][1]-P['elbow'+S][1])
        if k<0:tgt=grip;ax=D
        else:
            on=grip+D*slide[:,None];tgt=on*left[:,None]+lpos*(1-left[:,None]);ax=D
        # the collar bone gives some reach
        s.put('clav'+S,None);s.put(arm,None);c0=s.p['clav'+S];sh=s.p[arm];need=tgt-sh;dist=np.linalg.norm(need,axis=-1,keepdims=True);reach=la+lb+.10
        give=np.clip((dist/reach-.62)/.38,0,1)**1.5*g('shrug',1.)[:,None];up=np.clip(nrm(need)[:,1:2],-.3,1)
        away=nrm(nrm(sh-c0)+give*.62*nrm(need)+Y*.20*np.maximum(up,0)*np.clip(dist/reach,0,1));lim=nrm(sh-c0);s.put('clav'+S,aim(0,np.array([k,0,0.]),away,Y,s.R['chest']@Y));s.put(arm,None)
        R=None;fd=nrm(tgt-s.p[arm]+[0,-.2,.0])
        for it in range(6):
            # the fist turns about the haft until it lines up with the forearm
            free=Rl if k>0 else None
            H=frame(ax,steady(ax,fd));Hr=frame(np.broadcast_to(Z,fd.shape),np.broadcast_to(f0,fd.shape));on=H@np.swapaxes(Hr,-1,-2)
            if k>0:on=slerp(free,on,left)
            w=tgt-np.einsum('nij,j->ni',on,w0);bow=steady(w-s.p[arm],pole);e,w2=ik(s.p[arm],w,la,lb,bow);fd=nrm(w2-e)
        s.R[arm]=aim(0,P['elbow'+S][1]-P[arm][1],nrm(e-s.p[arm]),np.array([k*1.,0,0]),-k*np.cross(bow,nrm(w2-s.p[arm])));s.put('elbow'+S,None)
        # the forearm takes half of the hand's twist
        base=aim(0,P['hand'+S][1]-P['elbow'+S][1],fd,np.array([k*1.,0,0]),s.R[arm]@np.array([k*1.,0,0]))
        full=aim(0,P['hand'+S][1]-P['elbow'+S][1],fd,np.array([k*1.,0,0]),steady(fd,on@AT['hand'+S]@AT['elbow'+S].T@np.array([k*1.,0,0])));s.R['elbow'+S]=twist(base,full,fd,.6)
        s.put('hand'+S,on)
    # the hammer sits in the right fist and may turn in it
    hp=g('hgrip',np.zeros(3)) if 'hgrip' in t else grip+D*g('slip',0.)[:,None];HD=nrm(g('hD',Z)) if 'hD' in t else D;off=np.einsum('nji,nj->ni',s.R['hand-1'],hp-s.p['hand-1'])-(P['hammer'][1]-P['hand-1'][1]);s.put('hammer',frame(HD,steady(HD,F)),off)
    return s
def twist(base,full,ax,part):
    """Part of the turn about the forearm from one to the other, followed from picture to picture, so that it never takes the other way round."""
    q=full@np.swapaxes(base,-1,-2);v=np.stack([q[:,2,1]-q[:,1,2],q[:,0,2]-q[:,2,0],q[:,1,0]-q[:,0,1]],-1);a=np.unwrap(np.arctan2((v*ax).sum(-1),np.trace(q,axis1=1,axis2=2)-1));a-=2*np.pi*np.round(np.median(a)/2/np.pi)
    return axis(ax,a*part)@base
def trail(s,t,loop):
    """Skirt, braids, bellows and pack follow what the body does."""
    N=s.N;dt=1/FPS;sub=4;laps=3 if loop else 1;g=lambda k,d:np.broadcast_to(np.asarray(t.get(k,d),float),(N,)+np.shape(d));vel=g('vel',np.zeros(3));floor=t.get('floor')
    s.put('pack',s.R['chest']);
    for q in('bellows','grate','bell'):s.put(q)
    for n,_,_ in SK:s.put('skirt'+n)
    def chain(joints,root,tips,push,stiff,damp,grav=9.):
        """pendulums: joints in order, tips in rest space"""
        pts=[P[j][1] for j in joints]+[tips];ln=[np.linalg.norm(pts[i+1]-pts[i]) for i in range(len(joints))];par=P[joints[0]][0];Rp,pp=s.R[par],s.p[par]
        rest=[pp+np.einsum('nij,j->ni',Rp,q-P[par][1]) for q in pts];x=[r[0].copy() for r in rest];v=[np.zeros(3) for _ in x];out=np.zeros((len(pts),N,3))
        for lap in range(laps+(0 if loop else 1)):
            for f in range(N):
                a=f if (lap or loop) else 0;b=(f-1)%N if loop else max(f-1,0)
                if not loop and lap==0:b=a=0
                for q in range(sub):
                    u=(q+1)/sub;R0=[r[b]+(r[a]-r[b])*u for r in rest];x[0]=R0[0]
                    for i in range(1,len(pts)):
                        acc=np.array([0,-grav,0])+stiff*(R0[i]-x[i])-damp*(v[i]-0*vel[a]);nv=v[i]+acc*dt/sub;y=x[i]+nv*dt/sub;y=push(y,a,i) if push else y
                        if floor is not None and y[1]<floor:y=np.array([y[0],floor,y[2]])
                        y=x[i-1]+nrm(y-x[i-1])*ln[i-1];v[i]=(y-x[i])/(dt/sub);x[i]=y
                if lap==laps-1+(0 if loop else 1):
                    for i in range(len(pts)):out[i,f]=x[i]
        for i,j in enumerate(joints):
            v0=nrm(pts[i+1]-pts[i]);h=X if abs(v0[0])<.5 else Z;s.put(j,aim(0,v0,nrm(out[i+1]-out[i]),h,s.R[par]@h) if i==0 else aim(0,v0,nrm(out[i+1]-out[i]),h,s.R[joints[i-1]]@h))
    thigh=[(s.p['hip'+k],s.p['knee'+k],s.p['foot'+k]) for k in('-1','1')]
    for n,x,z in SK:
        root=P['skirt'+n][1];tip=np.array([x*1.22,.50,z*1.12]);cut=.23 if z>.2 else .22 if z<-.1 else .235
        def push(y,f,i):
            for h,k,a in thigh:
                for A,B,r in((h[f],k[f]+(k[f]-h[f])*.12,cut),(k[f],a[f],cut-.03)):
                    d=B-A;u=np.clip((y-A)@d/(d@d),0,1);c=A+d*u;o=y-c;m=np.linalg.norm(o)
                    if m<r:y=c+o/max(m,1e-6)*r
            # leather this thick does not fly up: past 40 degrees it stiffens, 62 is the end of it
            R_=s.R['pelvis'][f];o=s.p['pelvis'][f]+R_@(root-P['pelvis'][1]);w=nrm(y-o);d=R_@nrm(tip-root);g_=np.arccos(np.clip(w@d,-1,1));lim=np.radians(40)
            if g_>lim:e=nrm(w-(w@d)*d);q=lim+np.radians(22)*(1-np.exp(-(g_-lim)/np.radians(22)));y=o+np.linalg.norm(y-o)*(np.cos(q)*d+np.sin(q)*e)
            return y
        chain(['skirt'+n],root,tip,push,46,3.2)
    hips=(s.R['pelvis'],s.p['pelvis'])
    def pushc(y,f,i):
        q=hips[0][f].T@(y-hips[1][f])+P['pelvis'][1];m=.36+.12*np.clip(.98-q[1],0,.4)
        if q[2]<m:q[2]=m;return hips[0][f]@(q-P['pelvis'][1])+hips[1][f]
        return y
    chain(['bell'],None,P['bell'][1]+[0,-.30,.05],pushc,16,6.)
    # bellows: a sprung board; pack: rocks on its straps
    p=s.p['chest'];up=s.R['chest'][:,:,1];ac=np.zeros((N,3));v=(np.roll(p,-1,0)-np.roll(p,1,0))*FPS/2 if loop else np.gradient(p,axis=0)*FPS;ac=(np.roll(v,-1,0)-np.roll(v,1,0))*FPS/2 if loop else np.gradient(v,axis=0)*FPS
    load=(smooth(ac,1.2,loop)*up).sum(1);sq=np.zeros(N);x=u=0.;br=g('puff',0.)
    for lap in range(3 if loop else 2):
        for f in range(N):
            for q in range(4):a=-260*(x-(br[f] if (lap or loop) else br[0]))-14*u-(1.1*np.clip(load[f],-14,14) if (lap or loop) else 0);u+=a*dt/4;x+=u*dt/4
            x=np.clip(x,-.24,.05);sq[f]=x
    s.put('bellows',s.R['pack']@axis(X,sq*.5));s.big['bellows']=1+sq[:,None]*[.7,1.1,.9]
    return s
