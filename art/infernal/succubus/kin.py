"""Posing: a Take is one clip, 30 pictures a second, joint rotations and offsets in the parent's frame."""
import numpy as np, body
from scipy.spatial.transform import Rotation as R
from scipy.interpolate import PchipInterpolator, CubicSpline
FPS=30
M=body.build();RIG=M['rig'];NAMES=list(RIG)
rest=lambda k:RIG[k][1]
unit=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)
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
    def limb(s,a,b,c,goal,pole,pole0):
        """Two bones to a point. The pole says where the elbow or knee goes."""
        G,P=s.fk();par=G[RIG[a][0]];A=P[a];l1=np.linalg.norm(rest(b)-rest(a));l2=np.linalg.norm(rest(c)-rest(b))
        v=goal-A;L=np.linalg.norm(v,axis=1,keepdims=True);D=np.clip(L,abs(l1-l2)+.01,(l1+l2)*.9985);u=v/L
        pole=np.broadcast_to(np.asarray(pole,float),v.shape);q=unit(pole-u*np.sum(pole*u,1,keepdims=True))
        x=(l1*l1-l2*l2+D*D)/(2*D);h=np.sqrt(np.maximum(0,l1*l1-x*x));mid=A+u*x+q*h;end=A+u*D
        d1,d2=rest(b)-rest(a),rest(c)-rest(b);p0=np.asarray(pole0,float)
        Ga=aim(d1,p0,mid-A,q);Gb=aim(d2,p0,end-mid,q)
        s.rot[a]=par.inv()*Ga;s.rot[b]=Ga.inv()*Gb;return Gb
    def arm(s,side,goal,pole,fingers,palm,roll=.5):
        """Hand to a point in her own space, with where the fingers point and the palm faces."""
        t=str(side);Gb=s.limb('arm'+t,'elbow'+t,'hand'+t,np.asarray(goal,float),pole,(side*.35,0,-1))
        Gh=aim((0,-1,0),(-side,0,0),np.broadcast_to(np.asarray(fingers,float),(s.n,3)),np.broadcast_to(np.asarray(palm,float),(s.n,3)))
        # part of the wrist's turn about the forearm belongs to the forearm, but never a whole turn when the hand is bent right back
        ax=unit(rest('hand'+t)-rest('elbow'+t));q=(Gb.inv()*Gh).as_quat();w=2*np.arctan2(q[:,:3]@ax,q[:,3]);w=(w+np.pi)%(2*np.pi)-np.pi
        ok=np.abs(w)<2.27;w=np.interp(np.arange(s.n),np.flatnonzero(ok),w[ok]) if ok.any() else w;tw=R.from_rotvec(ax*(w*roll)[:,None]);s.rot['elbow'+t]=s.rot['elbow'+t]*tw;s.rot['hand'+t]=(Gb*tw).inv()*Gh
        s.twist=np.degrees(abs(w).max())
    def foot(s,side,goal,pitch=0,yaw=0,toe=0,pole=(0,0,1)):
        """goal is the ankle; pitch over 0 lifts the heel; toe bends the toes back up."""
        t=str(side);pole=np.broadcast_to(np.asarray(pole,float),(s.n,3));Gb=s.limb('hip'+t,'knee'+t,'foot'+t,np.asarray(goal,float),pole+np.stack([np.sin(np.radians(np.broadcast_to(yaw,s.n))),np.zeros(s.n),np.zeros(s.n)],1),(side*.02,0,1))
        z=np.zeros(s.n);Gf=R.from_euler('YX',np.stack([z+yaw,z+pitch],1),degrees=True);s.rot['foot'+t]=Gb.inv()*Gf;s.euler('toe'+t,np.stack([z-toe,z,z],1))
    def fingers(s,side,curl,spread=0,thumb=None):
        """curl 0 open to 1 fist, one number, a line in time, or one per finger."""
        t=str(side);c=np.asarray(curl,float);c=np.broadcast_to(c if c.ndim==2 else c.reshape(-1,1),(s.n,4));sp=np.broadcast_to(np.asarray(spread,float),(s.n,)) 
        # curl towards the palm, which faces -side X
        for i in range(4):
            z0=np.zeros(s.n);s.euler(f'fin{i}_0{t}',np.stack([-sp*(1.5-i)*9,z0,-side*c[:,i]*78],1));s.euler(f'fin{i}_1{t}',np.stack([z0,z0,-side*c[:,i]*98],1))
        th=c[:,0] if thumb is None else np.broadcast_to(np.asarray(thumb,float),(s.n,));s.euler('thumb0'+t,np.stack([th*22,z0,-side*th*42],1));s.euler('thumb1'+t,np.stack([th*30,z0,-side*th*25],1))
    def wing(s,side,open,raise_=0,sweep=0,billow=0,drop=0):
        """open 1 spread as drawn, 0 folded like a cloak. raise_ lifts the whole wing, sweep takes it back, billow bends the fingers forward."""
        t=str(side);f=lambda x:np.broadcast_to(np.asarray(x,float),(s.n,));o,ra,sw,bi,dr=map(f,(open,raise_,sweep,billow,drop));c=1-o
        w=rest('wingW'+t);ang=[]
        for i in range(4):
            d=body.WING(side)['tips'][i]-w;ang.append(np.degrees(np.arctan2(d[1],side*d[0])))
        z=np.zeros(s.n)
        s.euler('wing'+t,np.stack([z,side*(sw+c*34),side*(ra-c*4)],1));s.euler('wingE'+t,np.stack([z,side*c*6,side*(c*20-dr)],1));s.euler('wingW'+t,np.stack([z,z,z],1))
        for i in range(4):
            fold=-97-2.6*i;a=c*(fold-ang[i]-16)
            s.euler(f'wf{i}_0{t}',np.stack([z,-side*bi*.5,side*a],1));s.euler(f'wf{i}_1{t}',np.stack([z,-side*(bi+c*4),side*c*[-6,-3,0,2][i]],1))
    def matrices(s,i):
        out={}
        for k in NAMES:
            p,o=RIG[k];m=np.eye(4);m[:3,:3]=s.rot[k][i].as_matrix();m[:3,3]=o+s.off[k][i]-m[:3,:3]@o;out[k]=out[p]@m if p else m
        return np.array(list(out.values()))
