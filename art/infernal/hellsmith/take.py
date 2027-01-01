"""Recorded motion (mocap.cs.cmu.edu, free for any use) read as tracks for the Hellsmith's build.
motion.npz holds the takes his clips use, already read. For another one: a BVH of it next to this folder, in bvh/."""
from pathlib import Path
import numpy as np
SAVED=np.load(Path(__file__).with_name('motion.npz'))
from core import *
_c={}
def B(n):
    if n not in _c:
        from bvh import Bvh
        _c[n]=Bvh(n)
    return _c[n]
def pick(a,f):
    """a sampled at fractional frames f"""
    f=np.clip(f,0,len(a)-1);i=np.minimum(f.astype(int),len(a)-2);u=(f-i)
    if a.ndim==3:return slerp(a[i],a[i+1],u)
    return a[i]+(a[i+1]-a[i])*u[:,None]
def take(n,f,yaw=None,loop=False,wide=.245,mirror=False,travel=True):
    """f: source frame for every frame of ours. Gives torso rotations, hips, feet, and hands from the shoulders."""
    key=f'{n}.{len(f)}.';got={k[len(key):]:SAVED[k].astype(float) for k in SAVED.files if k.startswith(key)}
    if got:return {'N':len(f),**got}
    b=B(n);f=np.asarray(f,float);p={k:pick(b.p[k],f) for k in b.p};R={k:pick(b.R[k],f) for k in b.R}
    if yaw is None:h=R['Hips'][:,:,2].mean(0);yaw=np.degrees(np.arctan2(h[0],h[2]))
    Q=eul(-yaw);p={k:v@Q.T for k,v in p.items()};R={k:Q@v for k,v in R.items()}
    if mirror:
        M=np.diag([-1.,1,1]);sw=lambda k:k.replace('Left','@').replace('Right','Left').replace('@','Right') if 'Left' in k or 'Right' in k else k
        p={sw(k):v@M for k,v in p.items()};R={sw(k):M@v@M for k,v in R.items()}
    N=len(f);hh=np.median(b.p['Hips'][:,1]);s=.87/hh;hip=p['Hips']
    if loop:
        d=(hip[-1]-hip[0])*N/(N-1);line=np.arange(N)[:,None]/N*d*[1,0,1];speed=np.hypot(d[0],d[2])*s
    else:line=0 if travel else 0;speed=0
    o=(hip-line).mean(0) if loop else hip[0];t={'N':N,'stride':speed}
    t['pel']=((hip-line-o*[1,0,1])*s-[0,.87,0]);t['Rpel']=R['Hips'];t['Rsp']=slerp(R['Hips'],R['Spine1'],np.full(N,.5));t['Rch']=R['Spine1'];t['Rnk']=slerp(R['Spine1'],R['Head'],np.full(N,.5));t['Rhd']=R['Head']
    for k,S in((-1,'Right'),(1,'Left')):
        a=(p[S+'Foot']-line-o*[1,0,1])*s;lo=np.percentile(p[S+'Foot'][:,1]*s,8);a[:,1]=.115+np.maximum(a[:,1]-lo,0);a[:,0]+=k*wide-np.median(a[:,0])
        v=p[S+'ToeBase']-p[S+'Foot'];pit=np.degrees(np.arctan2(v[:,1],np.hypot(v[:,0],v[:,2])));low=p[S+'Foot'][:,1]<np.percentile(p[S+'Foot'][:,1],35);pit=pit-np.median(pit[low]);yw=np.degrees(np.arctan2(v[:,0],v[:,2]))
        t['f'+str(k)]=a;t['yw'+str(k)]=yw;t['pit'+str(k)]=pit
        t['h'+str(k)]=p[S+'Hand']-p[S+'Arm'];t['hr'+str(k)]=R[S+'Hand'];t['al']=.69/ (np.linalg.norm(b.off['RightForeArm'])+np.linalg.norm(b.off['RightHand']))
    return t
def setfeet(t,toe=True):
    for k in('-1','1'):
        pit=np.clip(t['pit'+k],-65,35);t['Rf'+k]=eul(np.clip(t['yw'+k],-30,30),-pit)
        t['toe'+k]=np.clip(-pit-4,0,45)*1. if toe else 0*pit
    return t
