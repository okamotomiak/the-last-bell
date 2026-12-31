"""Writes public/actors/imp.glb: the mesh and its skin from mesh.npz, the moves from clips.py. See README.md."""
import sys;from pathlib import Path;H=Path(__file__).resolve().parent;sys.path[:0]=[str(H),str(H.parent)]
import numpy as np;from kit import Model,ROOT;import clips as K;from fk import N,J,BIND
NAME={'Idle':'Idle','Taunt':'Cackle','Creep':'Walk','Scamper':'Run','Chop':'Chop','Slash':'Strike','Rake':'Strike2','Flight':'Leap','Roll':'Roll','Vault':'Vault','Climb':'Climb','Rummage':'Repair','Pry':'Ring','Cower':'Crouch','Crawl':'Crawl','Haul':'Carry','Flinch':'Hit','Fall_Front':'Fall','Fall_Back':'Fall_Back','Up_Front':'Rise','Up_Back':'Rise_Back','Die_Front':'Death','Die_Back':'Death_Back','Ride':'Ride'}
nm=lambda k:'prop_'+k if k.startswith(('pick','clap')) else k
M=K.MESH;m=Model('imp',M['P'],M['N'],M['uv'],M['T'].ravel())
for k,up,at in J:m.joint(nm(k),nm(up) if up else None,at)
W=np.zeros((len(M['P']),len(J)))
for k in range(4):np.add.at(W,(np.arange(len(W)),M['B'][:,k]),M['W'][:,k])
m.w=W
from multiprocessing import Pool
with Pool(4) as pool:DONE=dict(zip(NAME,pool.map(K.make,NAME,1)))
for f,name in NAME.items():
    c=DONE[f];ix=np.arange(c.n+1)%c.n if c.loop else np.arange(c.n);fps=c.fps
    if fps==60:   # thirty a second is enough: the player turns between them
        if len(ix)%2==0:ix=np.r_[ix,ix[-1]]
        ix=ix[::2];fps=30
    tr={};q,o=c.own()
    for i,k in enumerate(N):
        t={'q':q[ix,i]}
        if np.abs(o[ix,i]).max()>1e-5 or k=='base':t['p']=o[ix,i]
        tr[nm(k)]=t
    m.clip(name,fps,tr)
m.save(ROOT/'public/actors/imp.glb')
