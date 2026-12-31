"""python3 art/infernal/succubus/build.py: the whole Succubus, about a minute on four cores. See README.md."""
import sys
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
import numpy as np
import clips,kin
SLOW={'Idle','Hold','Crouch','Death'} # every other picture will do
def bake(name):
    T=clips.ALL[name]();each=2 if name in SLOW else 1;pick=np.arange(0,T.n,each) if (T.n-1)%each==0 else np.arange(T.n);out={}
    for k in kin.NAMES:
        q=T.rot[k].as_quat()[pick];o=T.off[k][pick];t={}
        q=q*np.where(np.sum(q*q[:1],1)<0,-1,1)[:,None]
        t['q']=q[[0,-1]] if np.abs(q-q[0]).max()<2e-4 else q
        if np.abs(o).max()>1e-5:t['p']=o
        out[k]=t
    sec=(T.n-1)/kin.FPS
    for t in out.values(): # a joint that keeps still needs its first and last picture only
        if len(t['q'])==2 and len(pick)>2:t['q']=t['q'][[0]]
    return name,kin.FPS/each,out,sec
if __name__=='__main__':
    from kit import Model
    b=kin.M;m=Model('succubus',b['pos'],b['nor'],b['uv'],b['tri'].ravel())
    for k,(p,o) in b['rig'].items():m.joint(k,p or None,o)
    rows=np.arange(len(b['pos']))
    for i in range(4):np.add.at(m.w,(rows,b['bones'][:,i]),b['blend'][:,i])
    with ProcessPoolExecutor(4) as pool:
        for name,fps,tr,_ in pool.map(bake,clips.ALL):m.clip(name,fps,tr)
    m.save(HERE.parents[2]/'public/actors/succubus.glb')
