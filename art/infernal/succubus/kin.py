"""Posing: a Take is one clip, 30 pictures a second, joint rotations and offsets in the parent's frame."""
import numpy as np, body
from scipy.spatial.transform import Rotation as R
from scipy.interpolate import PchipInterpolator, CubicSpline
FPS=30
M=body.build();RIG=M['rig'];NAMES=list(RIG)
rest=lambda k:RIG[k][1]
unit=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)
YAW=body.YAW
# how her hands lie in the sculpt: where the fingers point, where the palm looks
def _hand(s):
    t=str(s);w=rest('hand'+t);tips=[rest(f'fin{i}_1{t}') for i in range(4)];f=unit(np.mean(tips,0)-w);a=np.subtract(body.FING[s][0],body.FING[s][3]);p=np.cross(f,a);p=p*np.sign(p@np.array([0,0,1.] if s<0 else [0,1.,0]));return f,unit(p-f*(p@f))
HAND={s:_hand(s) for s in(-1,1)}
KNOT={}
for _s,_q in((-1,(-.557,1.36,.13)),(1,(.545,1.37,.24))):
    _a=rest('elbow'+str(_s));_u=unit(rest('hand'+str(_s))-_a);_d=np.array(_q)-_a;KNOT[_s]=unit(_d-_u*(_d@_u))
def _pole(a,b,c):
    u=unit(rest(c)-rest(a));d=rest(b)-rest(a);return unit(d-u*(d@u))
POLE={'arm-1':_pole('arm-1','elbow-1','hand-1'),'arm1':_pole('arm1','elbow1','hand1'),'hip-1':np.array([-.05,0,1.]),'hip1':np.array([.30,0,1.])}
# The moves are written for a body with shoulders at 1.445 and arms of .545. This is where such a point is for this one.
OLDS={s:np.array([s*.178,1.445,-.015]) for s in(-1,1)}
REACH={s:(np.linalg.norm(rest('elbow'+str(s))-rest('arm'+str(s)))+np.linalg.norm(rest('hand'+str(s))-rest('elbow'+str(s))))/.543 for s in(-1,1)}
def hers(s,p):return rest('arm'+str(s))+(np.asarray(p,float)-OLDS[s])*REACH[s]
LIFT=rest('foot1')[1]-.095
def ease(a,b,t):
    t=np.clip((np.asarray(t,float)-a)/(b-a),0,1);return t*t*(3-2*t)
def keys(ks,t,loop=False,soft=False):
    """[(time, value...)] through every key. Pchip never swings past one; soft is a rounder line for slow moves."""
    x=np.array([k[0] for k in ks],float);y=np.array([np.atleast_1d(np.array(k[1],float)) for k in ks])
    t=np.asarray(t,float)
    if loop:
        P=loop;x=np.concatenate([x-P,x,x+P]);y=np.concatenate([y,y,y])
        return CubicSpline(x,y)(np.mod(t,P))
    t=np.clip(t,x[0],x[-1]);return (CubicSpline(x,y,bc_type='clamped') if soft else PchipInterpolator(x,y))(t)
def frames(d,n): # rotation taking rest axes (d0,n0) to (d,n): columns are d, the part of n square to d, and their product
    d=unit(d);n=unit(n-d*np.sum(n*d,-1,keepdims=True));return np.stack([d,n,np.cross(d,n)],-1)
def aim(d0,n0,d,n):
    F0=frames(np.asarray(d0,float),np.asarray(n0,float));return R.from_matrix(frames(d,n)@F0.T)
class Take:
    def __init__(s,name,n,loop=False,speed=0.):
        s.name,s.n,s.loop,s.speed=name,n,loop,speed;s.t=np.arange(n)/FPS
        s.rot={k:R.identity(n) for k in NAMES};s.off={k:np.zeros((n,3)) for k in NAMES}
    def euler(s,k,v):s.rot[k]=R.from_euler('YXZ',np.broadcast_to(np.asarray(v)[...,[1,0,2]],(s.n,3)),degrees=True);return s
    def add(s,k,v):s.rot[k]=s.rot[k]*R.from_euler('YXZ',np.broadcast_to(np.asarray(v)[...,[1,0,2]],(s.n,3)),degrees=True);return s
    def fk(s,upto=None):
        G,P={},{}
        for k in NAMES:
            p,o=RIG[k];d=s.off[k]
            if p:G[k]=G[p]*s.rot[k];P[k]=P[p]+G[p].apply(np.tile(o-rest(p),(s.n,1))+d)
            else:G[k]=s.rot[k];P[k]=o+d
            if k==upto:break
        return G,P
    def limb(s,a,b,c,goal,pole):
        """Two bones to a point. The pole says where the elbow or knee goes."""
        G,P=s.fk();par=G[RIG[a][0]];A=P[a];l1=np.linalg.norm(rest(b)-rest(a));l2=np.linalg.norm(rest(c)-rest(b))
        v=goal-A;L=np.linalg.norm(v,axis=1,keepdims=True);D=np.clip(L,abs(l1-l2)+.01,(l1+l2)*.9985);u=v/L
        pole=np.broadcast_to(np.asarray(pole,float),v.shape);q=unit(pole-u*np.sum(pole*u,1,keepdims=True))
        x=(l1*l1-l2*l2+D*D)/(2*D);h=np.sqrt(np.maximum(0,l1*l1-x*x));mid=A+u*x+q*h;end=A+u*D
        d1,d2=rest(b)-rest(a),rest(c)-rest(b);p0=POLE[a];s.miss=float((L-D).max())
        # each bone turns with the plane of the bend, so elbows and knees stay hinges
        n0=np.cross(unit(rest(c)-rest(a)),p0);nn=np.cross(u,q)
        Ga=aim(d1,n0,mid-A,nn);Gb=aim(d2,n0,end-mid,nn)
        s.rot[a]=par.inv()*Ga;s.rot[b]=Ga.inv()*Gb
        if a[:3]=='arm': # the turn of the upper arm about itself happens below the shoulder plate, not in it
            q=s.rot[a].as_quat();ax=unit(d1);w=2*np.arctan2(q[:,:3]@ax,q[:,3]);w=(w+np.pi)%(2*np.pi)-np.pi;w=np.unwrap(w);tw=R.from_rotvec(ax*(w*.70)[:,None]);s.rot[a]=s.rot[a]*tw.inv();s.rot['bicep'+a[3:]]=tw;s.rot['pad'+a[3:]]=R.from_rotvec(s.rot[a].as_rotvec()*.7)
        return Gb
    def arm(s,side,goal,pole,fingers,palm,roll=.3):
        """Wrist to a point in her own space, with where the fingers point and the palm faces."""
        t=str(side);G,P=s.fk();c='clav'+t # the shoulder goes part of the way with the arm
        a=unit(rest('hand'+t)-rest('arm'+t));b=unit(G[c].inv().apply(np.asarray(goal,float)-P['arm'+t]));x=np.cross(np.broadcast_to(a,b.shape),b);an=np.arctan2(np.linalg.norm(x,axis=1),b@a);s.rot[c]=s.rot[c]*R.from_rotvec(unit(x)*(np.minimum(an,2.2)*.27)[:,None])
        Gb=s.limb('arm'+t,'elbow'+t,'hand'+t,np.asarray(goal,float),pole)
        f0,p0=HAND[side];Gh=aim(f0,p0,np.broadcast_to(np.asarray(fingers,float),(s.n,3)),np.broadcast_to(np.asarray(palm,float),(s.n,3)))
        # part of the wrist's turn about the forearm belongs to the forearm, but never a whole turn when the hand is bent right back
        ax=unit(rest('hand'+t)-rest('elbow'+t));q=(Gb.inv()*Gh).as_quat();w=2*np.arctan2(q[:,:3]@ax,q[:,3]);w=(w+np.pi)%(2*np.pi)-np.pi
        ok=np.abs(w)<2.27;w=np.interp(np.arange(s.n),np.flatnonzero(ok),w[ok]) if ok.any() else w
        if s.loop:w[-1]=w[0]
        # the ribbon's knot sits under the forearm: the forearm turns to keep it there, as far as elbow and wrist allow
        kn=KNOT[side];dn=Gb.inv().apply(np.tile([0,-1.,0],(s.n,1)));fl=dn-np.outer(dn@ax,ax);hz=np.linalg.norm(fl,axis=1);ph=np.arctan2(np.cross(np.broadcast_to(kn,fl.shape),fl)@ax,fl@kn);hz=ease(.25,.8,hz)
        ph=1.15*np.sin(ph)*hz+w*roll*(1-hz);ph=w-1.7*np.tanh((w-ph)/1.7)
        tw=R.from_rotvec(ax*ph[:,None]);s.rot['elbow'+t]=s.rot['elbow'+t]*tw;s.rot['hand'+t]=(Gb*tw).inv()*Gh
        s.twist=np.degrees(abs(w).max())
    def foot(s,side,goal,pitch=0,yaw=0,toe=0,pole=(0,0,1)):
        """goal is the ankle, on a boot that lifts it .095; pitch over 0 lifts the heel; toe bends the toes back up."""
        t=str(side);z=np.zeros(s.n);pole=np.broadcast_to(np.asarray(pole,float),(s.n,3));yw=np.radians(z+yaw)
        Gb=s.limb('hip'+t,'knee'+t,'foot'+t,np.asarray(goal,float)+np.array([0,LIFT,0]),pole+np.stack([np.sin(yw)*.8,z,z],1))
        r0=R.from_euler('Y',YAW[side],degrees=True);Gf=R.from_euler('YX',np.stack([z+yaw,z+pitch],1),degrees=True)*r0.inv();s.rot['foot'+t]=Gb.inv()*Gf
        s.rot['toe'+t]=r0*R.from_euler('X',(z-toe)[:,None],degrees=True)*r0.inv()
    def fingers(s,side,curl,spread=1,thumb=None):
        """curl 0 as in the sculpt to 1 clawed shut: one number, a line in time, or one per finger. spread 1 is the sculpt's own fan."""
        t=str(side);c=np.asarray(curl,float);c=np.broadcast_to(c if c.ndim==2 else c.reshape(-1,1),(s.n,4));sp=np.broadcast_to(np.asarray(spread,float),(s.n,));f0,p0=HAND[side];side_=np.cross(f0,p0)
        for i in range(4):
            d=unit(rest(f'fin{i}_1{t}')-rest(f'fin{i}_0{t}'));fan=np.arctan2(d@side_,d@f0);ax=unit(np.cross(f0,p0))
            s.rot[f'fin{i}_0{t}']=R.from_rotvec(np.cross(f0,side_)*(fan*(sp-1))[:,None])*R.from_rotvec(ax*(c[:,i]*1.15)[:,None]);s.rot[f'fin{i}_1{t}']=R.from_rotvec(ax*(c[:,i]*.95)[:,None])
        th=c[:,0] if thumb is None else np.broadcast_to(np.asarray(thumb,float),(s.n,));d=unit(rest('thumb1'+t)-rest('thumb0'+t));ax=unit(np.cross(d,unit(f0*.5+p0)))
        s.rot['thumb0'+t]=R.from_rotvec(ax*(th*.45)[:,None]);s.rot['thumb1'+t]=R.from_rotvec(ax*(th*.6)[:,None])
    def wing(s,side,open,raise_=0,sweep=0,billow=0,drop=0):
        """open .5 as in the sculpt, 1 spread wide, 0 shut like a cloak. raise_ lifts the whole wing, sweep takes it back, billow bends the fingers forward."""
        t=str(side);f=lambda x:np.broadcast_to(np.asarray(x,float),(s.n,));o,ra,sw,bi,dr=map(f,(open,raise_,sweep,billow,drop));z=np.zeros(s.n);k=2*o-1;hi,lo=np.maximum(k,0),np.maximum(-k,0)
        s.euler('wing'+t,np.stack([z,side*(sw+lo*30-hi*4),side*(ra-lo*4-hi*10)],1));s.euler('wingW'+t,np.stack([z,side*(-hi*4),side*(hi*4-lo*5-dr)],1))
        for i in range(3):
            s.euler(f'wf{i}_0{t}',np.stack([-bi*.35,-side*bi*.4,side*(hi*[58,42,20][i]-lo*[25,15,5][i])],1));s.euler(f'wf{i}_1{t}',np.stack([-bi*.5,-side*bi*.6,side*(hi*[16,8,2][i]-lo*[6,3,0][i])],1))
    def place(s,k,pos,turn):
        """Puts a loose thing where the world wants it, whatever its parent does."""
        G,P=s.fk();p=RIG[k][0];s.rot[k]=G[p].inv()*turn;s.off[k]=G[p].inv().apply(pos-P[p])-(rest(k)-rest(p))
    def matrices(s,i):
        out={}
        for k in NAMES:
            p,o=RIG[k];m=np.eye(4);m[:3,:3]=s.rot[k][i].as_matrix();m[:3,3]=o+s.off[k][i]-m[:3,:3]@o;out[k]=out[p]@m if p else m
        return np.array(list(out.values()))
