"""The sculpt as it came, with the triangles mended whose three corners lie on different scraps of the picture.
Each takes the picture of the neighbour it shares an edge with, mirrored over that edge.

Run it once after: node art/infernal/unpack.mjs succubus (with the unskinned public/actors/succubus.glb of infernal-host in place). It writes sculpt.npz."""
import json
from pathlib import Path
import numpy as np
from PIL import Image
HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[2]
d=json.loads((ROOT/'build/infernal/succubus.json').read_text())
P=np.array(d['p']).reshape(-1,3);N=np.array(d['n']).reshape(-1,3);UV=np.array(d['uv']).reshape(-1,2);F=np.array(d['idx'],int).reshape(-1,3)
im=np.asarray(Image.open(ROOT/'public/actors/infernal/succubus.webp').convert('RGB'))
def color(uv):
    h,w=im.shape[:2];return im[np.clip((uv[:,1]*h).astype(int),0,h-1),np.clip((uv[:,0]*w).astype(int),0,w-1)]
def mend():
    global P,N,UV,F
    _,weld=np.unique(P.round(4),axis=0,return_inverse=True);weld=weld.ravel()
    e=lambda X:np.stack([np.linalg.norm(X[F[:,a]]-X[F[:,b]],axis=1) for a,b in((0,1),(1,2),(2,0))],1)
    e3,e2=e(P),e(UV);dens=np.median(e2.sum(1)/(e3.sum(1)+1e-9));bad=((e2/(e3*dens+1e-9)).max(1)>1.9)&(e2.max(1)>.004)
    fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]);fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-12
    area=.5*np.linalg.norm(np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]),axis=1)
    by={}
    for t,f in enumerate(F):
        for i in range(3):by.setdefault(tuple(sorted((weld[f[i]],weld[f[(i+1)%3]]))),[]).append((t,i))
    P2,N2,U2=[list(x) for x in(P,N,UV)];src=list(range(len(P)));F2=F.copy();left=set(np.flatnonzero(bad));n0=len(left)
    while left:
        todo=[]
        for t in left:
            best=None
            for i in range(3):
                a,b=F[t][i],F[t][(i+1)%3];L=np.linalg.norm(P[a]-P[b])
                for u,j in by[tuple(sorted((weld[a],weld[b])))]:
                    if u in left or u==t:continue
                    s=L*(1.2+fn[t]@fn[u])*min(1,area[u]/area[t]+.15)
                    if best is None or s>best[0]:best=(s,i,u,j)
            if best:todo.append((t,)+best[1:])
        if not todo:break
        for t,i,u,j in todo:
            f=F2[u];q=[f[j],f[(j+1)%3],f[(j+2)%3]] # the neighbour's shared edge, and the corner across
            a,b,c=F[t][i],F[t][(i+1)%3],F[t][(i+2)%3]
            if weld[src[q[0]]]!=weld[a]:q[0],q[1]=q[1],q[0]
            A,B_,C=(np.array(P2[x]) for x in q);ua,ub,uc=(np.array(U2[x]) for x in q);X=P[c]
            ab=B_-A;l=ab@ab;tx,tc=(X-A)@ab/l,(C-A)@ab/l;hx,hc=np.linalg.norm(X-A-tx*ab),np.linalg.norm(C-A-tc*ab)
            # as far along and as far out as it is, but not beyond the neighbour's own scrap
            k=min(1,hx/(hc+1e-9));base=ua+(ub-ua)*np.clip(tx,0,1);foot=ua+(ub-ua)*tc;uv=base*(1-k)+uc*k if k<1 else uc
            ids=[]
            for x,uvx in((a,ua),(b,ub),(c,uv)):P2.append(P[x]);N2.append(N[x]);U2.append(uvx);src.append(x);ids.append(len(src)-1)
            r=[0,0,0];r[i],r[(i+1)%3],r[(i+2)%3]=ids;F2[t]=r
        left-={x[0] for x in todo}
    P2,N2,U2=map(np.array,(P2,N2,U2));src=np.array(src)
    # join what is the same corner after all
    key=np.concatenate([P2.round(5),N2.round(2),U2.round(4)],1);_,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);inv=inv.ravel()
    used,ix=np.unique(inv[F2],return_inverse=True)
    pick=first[used];print('mended',n0-len(left),'of',n0,'triangles;',len(P),'to',len(pick),'corners')
    return P2[pick],N2[pick],U2[pick],ix.reshape(-1,3),src[pick]
if __name__=='__main__':
    P,N,UV,F,_=mend();np.savez_compressed(HERE/'sculpt.npz',P=P.astype('f4'),N=(N*127).round().astype('i1'),UV=UV.astype('f4'),F=F.astype('u2'),C=color(UV))
