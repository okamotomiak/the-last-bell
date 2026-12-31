"""Builds public/actors/soulReaper.glb: the mesh and skeleton (mesh.py), the moves (clips.py) and what hangs (motion.py).
    node art/infernal/forms.mjs && python3 art/infernal/soulReaper/build.py && node scripts/pack-models.mjs public/actors/soulReaper.glb
Give a folder to write each clip as plain matrices there as well."""
import sys,json
from pathlib import Path
import numpy as np
HERE=Path(__file__).resolve().parent; sys.path[:0]=[str(HERE),str(HERE.parent)]
import mesh,motion,clips
from kit import Model,ROOT
SLOW=('idle','carry','crawl','glide','climb')   # these need half the pictures
def quat(R):
    """rotation matrices to quaternions x y z w"""
    R=np.asarray(R); K=np.stack([np.stack([R[...,0,0]-R[...,1,1]-R[...,2,2],R[...,0,1]+R[...,1,0],R[...,0,2]+R[...,2,0],R[...,2,1]-R[...,1,2]],-1),np.stack([R[...,0,1]+R[...,1,0],R[...,1,1]-R[...,0,0]-R[...,2,2],R[...,1,2]+R[...,2,1],R[...,0,2]-R[...,2,0]],-1),
        np.stack([R[...,0,2]+R[...,2,0],R[...,1,2]+R[...,2,1],R[...,2,2]-R[...,0,0]-R[...,1,1],R[...,1,0]-R[...,0,1]],-1),np.stack([R[...,2,1]-R[...,1,2],R[...,0,2]-R[...,2,0],R[...,1,0]-R[...,0,1],R[...,0,0]+R[...,1,1]+R[...,2,2]],-1)],-2)
    return np.linalg.eigh(K)[1][...,-1]
def main(out=None):
    m=mesh.build(); rig=motion.Rig(m); names=rig.names
    g=Model('soulReaper',m['V'],m['N'],m['uv'],m['tris'].ravel())
    for i,n in enumerate(names): g.joint(n,names[rig.par[i]] if rig.par[i]>=0 else None,rig.piv[i])
    np.put_along_axis(g.w,m['bi'],0,1)
    for k in range(4): g.w[np.arange(len(g.p)),m['bi'][:,k]]+=m['bw'][:,k]
    C=clips.clips(); rest={}; meta={}
    for n in sorted(C,key=lambda n:bool(C[n].get('begin') or C[n].get('end'))):
        c=dict(C[n]); loop=c.get('loop',True)
        if 'begin' in c: c['begin']=rest[c['begin']][1]
        if 'end' in c: c['end']=rest[c['end']][1]
        R,O,rest[n]=motion.make(rig,c.pop('keys'),c.pop('seconds'),**c)
        if loop: R,O=np.concatenate([R,R[:1]]),np.concatenate([O,O[:1]])
        if out: motion.matrices(rig,R,O).astype('<f4').tofile(f'{out}/{n}.bin'); meta[n]=len(R)
        step=2 if n in SLOW and (len(R)-1)%2==0 else 1; R,O=R[::step],O[::step]; Q=quat(R); tr={}
        for i,k in enumerate(names):
            t={}
            if np.abs(R[:,i]-np.eye(3)).max()>1e-4: t['q']=Q[:,i]
            if np.abs(O[:,i]).max()>1e-5: t['p']=O[:,i]
            if t: tr[k]=t
        g.clip(clips.NAMES[n],motion.FPS//step,tr)
    g.save(str(ROOT/'public/actors/soulReaper.glb'))
    if out:
        np.concatenate([m['V'],m['N'],m['uv'],m['bi'],m['bw']],1).astype('<f4').tofile(out+'/mesh.bin'); m['tris'].astype('<u4').tofile(out+'/tris.bin'); json.dump(dict(names=names,clips=meta),open(out+'/clips.json','w'))
if __name__=='__main__': main(*sys.argv[1:])
