import numpy as np;from rig import *
def qm(a,b):
    a,b=np.broadcast_arrays(a,b);x1,y1,z1,w1=np.moveaxis(a,-1,0);x2,y2,z2,w2=np.moveaxis(b,-1,0)
    return np.stack([w1*x2+x1*w2+y1*z2-z1*y2,w1*y2-x1*z2+y1*w2+z1*x2,w1*z2+x1*y2-y1*x2+z1*w2,w1*w2-x1*x2-y1*y2-z1*z2],-1)
def qi(q):return q*np.array([-1,-1,-1,1])
def qr(q,v):
    v=np.asarray(v,float);u=q[...,:3];t=2*np.cross(u,np.broadcast_to(v,u.shape));return v+q[...,3:4]*t+np.cross(u,t)
def ax(axis,a):
    a=np.asarray(a,float);axis=np.asarray(axis,float);axis=axis/np.linalg.norm(axis,axis=-1,keepdims=True);return np.concatenate([axis*np.sin(a/2)[...,None],np.cos(a/2)[...,None]],-1)
X,Y,Z=np.eye(3)
def eu(x=0,y=0,z=0):
    x,y,z=np.broadcast_arrays(*[np.asarray(v,float) for v in(x,y,z)]);return qm(ax(Y,y),qm(ax(X,x),ax(Z,z)))
def slerp(a,b,t):
    t=np.asarray(t,float)[...,None] if np.ndim(t) else t
    d=(a*b).sum(-1,keepdims=True);b=np.where(d<0,-b,b);d=np.clip(abs(d),0,1);th=np.arccos(d);s=np.sin(th);small=s<1e-4
    r=np.where(small,a+(b-a)*t,(np.sin((1-t)*th)*a+np.sin(t*th)*b)/np.where(small,1,s));return r/np.linalg.norm(r,axis=-1,keepdims=True)
def between(a,b):
    a=a/np.linalg.norm(a,axis=-1,keepdims=True);b=b/np.linalg.norm(b,axis=-1,keepdims=True);c=np.cross(a,b);w=1+(a*b).sum(-1,keepdims=True)
    q=np.concatenate([c,np.maximum(w,1e-6)],-1);return q/np.linalg.norm(q,axis=-1,keepdims=True)
C0=R.from_matrix(TURN).as_quat();PICK0=qm(C0[I['hand-1']],qi(C0[I['pick']]))   # how the pick lies in his hand
class Clip:
    """n frames; q local turn of each joint about its pivot, o its offset."""
    def __init__(s,n,fps=30,loop=False):s.n=n;s.fps=fps;s.loop=loop;s.q=np.zeros((n,len(J),4));s.q[...,3]=1;s.q[:,I['pick']]=PICK0;s.o=np.zeros((n,len(J),3));s.t=np.arange(n)/(n if loop else max(1,n-1))
    def copy(s):
        c=Clip(s.n,s.fps,s.loop);c.q=s.q.copy();c.o=s.o.copy();return c
    def mul(s,j,q):s.q[:,I[j]]=qm(s.q[:,I[j]],q)   # in its own frame after what it does
    def pre(s,j,q):s.q[:,I[j]]=qm(q,s.q[:,I[j]])
    def world(s):
        G=np.zeros_like(s.q);A=np.zeros_like(s.o)
        for i,p in enumerate(PAR):
            if p<0:G[:,i]=s.q[:,i];A[:,i]=REST[i]+s.o[:,i]
            else:G[:,i]=qm(G[:,p],s.q[:,i]);A[:,i]=A[:,p]+qr(G[:,p],REST[i]-REST[p]+s.o[:,i])
        return G,A
    def setg(s,j,g,G=None):  # give a joint a turn in the world
        G=s.world()[0] if G is None else G;p=PAR[I[j]];s.q[:,I[j]]=qm(qi(G[:,p]),g) if p>=0 else g
    def ik(s,a,b,c,target,pole,w=1.):
        """two-bone reach: a,b,c joint names. pole: a world direction the middle joint points to."""
        G,A=s.world();ia,ib,ic=I[a],I[b],I[c];l1=np.linalg.norm(REST[ib]-REST[ia]);l2=np.linalg.norm(REST[ic]-REST[ib]);p0=A[:,ia]
        w=np.asarray(w,float);w=w[:,None] if w.ndim else w
        target=A[:,ic]*(1-w)+np.asarray(target)*w
        d=target-p0;L=np.linalg.norm(d,axis=1,keepdims=True);u=d/np.maximum(L,1e-9);Lc=np.clip(L,abs(l1-l2)+.02,(l1+l2)*.997)
        pole=np.broadcast_to(np.asarray(pole,float),d.shape);v=pole-u*(pole*u).sum(1,keepdims=True);v/=np.maximum(np.linalg.norm(v,axis=1,keepdims=True),1e-9)
        ca=np.clip((l1*l1+Lc*Lc-l2*l2)/(2*l1*Lc),-1,1);k=p0+u*l1*ca+v*l1*np.sqrt(1-ca*ca);e=p0+u*Lc
        # frames: the bone along its rest direction, the bend plane kept for the twist
        def fr(dr,bend,way=None):
            z=dr/np.linalg.norm(dr,axis=-1,keepdims=True);x=np.cross(bend,z if way is None else way);   # the hinge stays the same however far he folds up
            x/=np.maximum(np.linalg.norm(x,axis=-1,keepdims=True),1e-9);return np.stack([x,np.cross(z,x),z],-1)
        hinge=Z if a.startswith('hip') else -Z   # knees bend forward, elbows back
        r1=REST[ib]-REST[ia];r2=REST[ic]-REST[ib]
        g1=R.from_matrix(fr(k-p0,v,u)@fr(r1,hinge).T).as_quat();g2=R.from_matrix(fr(e-k,v,u)@fr(r2,hinge).T).as_quat()
        gc=G[:,ic].copy();s.q[:,ia]=qm(qi(G[:,PAR[ia]]),g1);s.q[:,ib]=qm(qi(g1),g2);s.q[:,ic]=qm(qi(g2),gc);return s
    def own(s):
        """the same turns and offsets from the rest he is modelled in"""
        p=np.maximum(PAR,0);q=qm(qm(np.where(PAR[:,None]<0,[0,0,0,1.],qi(C0)[p]),s.q),C0);o=qr(np.where(PAR[:,None]<0,[0,0,0,1.],qi(C0)[p])[None]*np.ones(s.q.shape),s.o);o[:,0]+=REST[0]-BIND[0];return q,o
    def mats(s):
        G,A=s.world();M=np.zeros(G.shape[:2]+(4,4));M[...,:3,:3]=R.from_quat(qm(G,C0).reshape(-1,4)).as_matrix().reshape(G.shape[:2]+(3,3));M[...,3,3]=1
        M[...,:3,3]=A-np.einsum('...ij,...j->...i',M[...,:3,:3],np.broadcast_to(BIND,A.shape));return M
def skin(M,mesh,step=1):
    P=mesh['P'][::step];B=mesh['B'][::step];W=mesh['W'][::step];out=np.zeros((len(M),len(P),3))
    for k in range(4):
        m=M[:,B[:,k]];out+=W[None,:,k,None]*(np.einsum('fvij,vj->fvi',m[...,:3,:3],P)+m[...,:3,3])
    return out
