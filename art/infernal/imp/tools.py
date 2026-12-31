import re;from fk import *;from scipy.interpolate import PchipInterpolator,CubicSpline
from scipy.ndimage import gaussian_filter1d
pi=np.pi
def K(t,*ks,loop=False,smooth=False):
    """keys (time,value...) read at t; eased, no overshoot unless smooth"""
    ks=sorted(ks,key=lambda k:k[0]);x=np.array([k[0] for k in ks],float);v=np.array([np.atleast_1d(np.asarray(k[1],float)) if len(k)==2 else np.array(k[1:],float) for k in ks])
    if loop:
        x=np.r_[x-1,x,x+1];v=np.r_[v,v,v]
        r=(CubicSpline if smooth else PchipInterpolator)(x,v)(np.asarray(t)%1)
    else:r=(CubicSpline if smooth else PchipInterpolator)(x,v)(np.clip(t,x[0],x[-1]))
    return r[...,0] if r.shape[-1]==1 else r
def body(c,x=0,y=0,z=0,pitch=0,yaw=0,roll=0):
    c.q[:,0]=eu(pitch,yaw,roll);c.o[:,0]=np.stack(np.broadcast_arrays(np.asarray(x,float)*np.ones(c.n),y,z),-1)
def tors(c,sp=(0,0,0),ch=(0,0,0)):
    c.q[:,I['spine']]=eu(*sp);c.q[:,I['chest']]=eu(*ch)
def head(c,pitch=0,yaw=0,roll=0,share=.5):
    """where he looks, in the world; the neck takes a share"""
    G,_=c.world();g=eu(pitch,yaw,roll)*np.ones((c.n,1));n=slerp(G[:,I['chest']],g,share);c.setg('neck',n,G);c.setg('head',g)
def feet(c,s,pos,pitch=0,yaw=0,roll=0,toe=0,out=.35,pole=None):
    """pos: where the ankle is, from the ground under his middle"""
    pos=np.asarray(pos,float)*np.ones((c.n,3));yaw=np.asarray(yaw,float)
    pl=np.stack(np.broadcast_arrays(np.sin(yaw+s*out),0.,np.cos(yaw+s*out)),-1) if pole is None else pole
    c.ik(f'hip{s}',f'knee{s}',f'foot{s}',pos,pl);c.setg(f'foot{s}',eu(pitch,yaw,roll)*np.ones((c.n,1)));c.q[:,I[f'toe{s}']]=eu(toe)
def rel(c,j,p):
    """a point given in the rest pose next to joint j, where it is now"""
    G,A=c.world();return A[:,I[j]]+qr(G[:,I[j]],np.asarray(p,float)-REST[I[j]])
def reach(c,s,pos,pole=None,g=None,w=1):
    """hand to pos (world). g: turn of the hand in the world"""
    G,_=c.world();pl=qr(G[:,I['chest']],np.array([s*.75,-.6,-.6]) if pole is None else np.asarray(pole,float)*np.ones((c.n,3)))
    c.ik(f'arm{s}',f'elbow{s}',f'hand{s}',pos,pl,w)
    if g is not None:c.setg(f'hand{s}',g*np.ones((c.n,1)))
    else:c.q[:,I[f'hand{s}']]=[0,0,0,1]
GRIP=REST[I['pick']]-REST[I['hand-1']]
def wield(c,grip,g,pole=None,left=None,twist=0,w=1,lw=1):
    """the pick's grip at a point in the world, turned by g; left: how far down the shaft (minus) the other hand holds"""
    g=g*np.ones((c.n,1));grip=np.asarray(grip,float)
    reach(c,-1,grip-qr(g,GRIP),pole,g)
    if left is not None:
        ig=REST[I['pick']]*[-1,1,1]-REST[I['hand1']];gl=qm(g,ax(Y,np.asarray(twist,float)*np.ones(c.n)))
        h=grip+qr(g,np.array([0,1.,0]))*np.asarray(left,float).reshape(-1,1)*np.ones((c.n,1))
        reach(c,1,h-qr(gl,ig),None if pole is None else np.asarray(pole)*[-1,1,1],None,lw);G,_=c.world();c.setg('hand1',slerp(G[:,I['hand1']],gl,lw));fist(c,1,1.45*np.asarray(lw,float))
def fist(c,s,a):c.q[:,I[f'fing{s}']]=ax(Z,-s*np.asarray(a,float)*np.ones(c.n))
def soft(c,wind=0.,grav=2.,stiff=(75,42),tail=True,reps=3,g=9.8,floor=True,motion=None):
    """what hangs loose: tail, clappers, ear. Stepped along the clip; a loop runs until it repeats"""
    n=c.n;dt=1/c.fps;sub=6;h=dt/sub;R=c.world;G,A=R()
    rootv=np.zeros((n,3)) if motion is None else motion
    tn=['tail'+(str(i) if i else '') for i in range(7)];ti=[I[x] for x in tn];rl=[TAIL[i+1]-TAIL[i] for i in range(7)]
    T=np.stack([A[:,ti[0]]]+[A[:,ti[i]]+qr(G[:,ti[i]],rl[i]) for i in range(7)],1)
    ci=[I[f'clap{k}'] for k in range(5)];CA=A[:,ci];cl=.22
    ei=I['eartip'];e0=REST[I['ear']];ev=np.array([-.65,2.07,-.04])
    ET=A[:,ei]+qr(G[:,ei],ev-REST[ei]);EA=A[:,I['ear']]
    seq=list(range(n))*(reps if c.loop else 1);last=seq[-n:] if c.loop else seq
    x=T[0].copy();v=np.zeros_like(x);cx=CA[0]+[0,-cl,0];cv=np.zeros_like(cx);ex=ET[0].copy();evv=np.zeros(3)
    outT=np.zeros((n,8,3));outC=np.zeros((n,5,3));outE=np.zeros((n,3));m=len(seq)
    if not c.loop:seq=[0]*20+seq;m=len(seq)
    for q,f in enumerate(seq):
        p=seq[q-1] if q else f
        for k in range(sub):
            u=(k+1)/sub;tt=T[p]*(1-u)+T[f]*u;ca=CA[p]*(1-u)+CA[f]*u;et=ET[p]*(1-u)+ET[f]*u
            if c.loop and p>f and n>1 and motion is not None:pass
            st=np.linspace(stiff[0],stiff[1],8)[:,None]*(1.6 if tail else 1);a=st*(tt-x)-2*.42*np.sqrt(st)*v;a[1:,1]-=grav;a[1:,2]-=wind*np.linspace(.3,1.2,7)
            v+=a*h;x+=v*h;x[0]=tt[0]
            for i in range(7):
                d=x[i+1]-x[i];L=np.linalg.norm(rl[i]);dn=np.linalg.norm(d);nx=x[i]+d*L/max(dn,1e-6);v[i+1]+=(nx-x[i+1])/h*.5;x[i+1]=nx
                if floor and x[i+1,1]<.06:x[i+1,1]=.06;v[i+1]*=[.8,0,.8]
            v=np.clip(v,-14,14)
            ac=-2.2*cv;ac[:,1]-=g*1.5;ac+=qr(G[f,0],np.array([0,-6.,0]));ac[:,2]-=wind*.5;cv+=ac*h;cx+=cv*h;d=cx-ca;d*=cl/np.linalg.norm(d,axis=1,keepdims=True);nx=ca+d
            # the thigh behind them pushes them out
            for j in range(5):
                gb=G[f,0];l=qr(qi(gb),d[j]);b=.0;lim=-.12
                for s,wt in((-1,np.clip(.75-CX[j]*4,0,1)),(1,np.clip(.75+CX[j]*4,0,1))):
                    kd=qr(qi(gb),A[f,I[f'knee{s}']]-A[f,I[f'hip{s}']]);th=np.arctan2(kd[2],-kd[1]) if -kd[1]>0 else np.pi/2;lim=max(lim,wt*(th-.12)-(1-wt)*.12)
                lim=min(lim,1.75);an=np.arctan2(l[2],-l[1]);lx=np.clip(l[0],-.07,.07)
                if an<lim or an>2.2:
                    an=np.clip(an,lim,2.2);r=np.sqrt(cl*cl-lx*lx);l=np.array([lx,-np.cos(an)*r,np.sin(an)*r])
                elif abs(l[0])>.07:
                    r=np.sqrt(cl*cl-lx*lx);l=np.array([lx,-np.cos(an)*r,np.sin(an)*r])
                nx[j]=ca[j]+qr(gb,l)
                if floor and nx[j,1]<.05 and ca[j,1]<.4:nx[j,1]=.05;e=nx[j]-ca[j];r=np.sqrt(max(cl*cl-e[1]**2,1e-4));f2=max(np.hypot(e[0],e[2]),1e-4);nx[j,0]=ca[j,0]+e[0]*r/f2;nx[j,2]=ca[j,2]+e[2]*r/f2
            cv+=(nx-cx)/h*.6;cv=np.clip(cv,-6,6);cx=nx
            ae=260*(et-ex)-2*.3*16*evv;ae[2]-=wind*.8;evv+=ae*h;ex=ex+evv*h
        if q>=m-n:outT[f]=x;outC[f]=cx;outE[f]=ex
    G,A=R();g=G[:,0]
    for i in range(7):
        d=outT[:,i+1]-outT[:,i];cur=qr(qm(g,c.q[:,ti[i]]),rl[i]);w=qm(between(cur,d),qm(g,c.q[:,ti[i]]));c.q[:,ti[i]]=qm(qi(g),w);g=w
    for k in range(5):
        d=outC[:,k]-CA[:,k];c.q[:,ci[k]]=between(np.broadcast_to([0,-1.,.12],d.shape),qr(qi(G[:,0]),d))
    G,A=R();ea=A[:,I['ear']];cur=ET-ea;w=between(cur,outE-ea);half=slerp(np.tile([0,0,0,1.],(n,1)),w,.45);c.setg('ear',qm(half,G[:,I['ear']]));c.setg('eartip',qm(w,G[:,ei]))
    return c
def curl(c,lift=0,side=0,tip=0):
    """how he carries the tail: lift at the root, sideways, and the curl of the end"""
    for i in range(7):
        k='tail'+(str(i) if i else '');c.q[:,I[k]]=qm(eu(np.asarray(lift,float)*(.6 if i==0 else .12)+np.asarray(tip,float)*(i>3)*.3,np.asarray(side,float)*(.35 if i==0 else .22)+0),np.array([0,0,0,1.]))*np.ones((c.n,1))
def solid(mesh):
    """the corners he can lie on: not the tail, the clappers or the pick"""
    if '_s' not in mesh:
        loose=np.array([bool(re.match('tail|clap|pick|ear',k)) for k in N]);d=mesh['B'][np.arange(len(mesh['B'])),mesh['W'].argmax(1)];k=~loose[d];mesh['_s']={a:mesh[a][k] for a in('P','B','W')}
    return mesh['_s']
def ground(c,mesh,off=0.,keep=False):
    """the lowest point of him on the ground"""
    y=skin(c.mats(),mesh,3)[...,1].min(1);c.o[:,0,1]+=off-(np.minimum(y,0) if keep else y);return y
def join(a,b,k):
    """b after a over k frames"""
    n=a.n+b.n-k;c=Clip(n,a.fps);w=np.clip((np.arange(k)+1)/(k+1),0,1);w=w*w*(3-2*w)
    c.q[:a.n]=a.q;c.o[:a.n]=a.o;c.q[a.n:]=b.q[k:];c.o[a.n:]=b.o[k:]
    if k:c.q[a.n-k:a.n]=slerp(a.q[-k:],b.q[:k],np.broadcast_to(w[:,None],(k,len(J))));c.o[a.n-k:a.n]=a.o[-k:]*(1-w[:,None,None])+b.o[:k]*w[:,None,None]
    return c
def closeloop(c,k):
    """the last k frames run over into what came before the first"""
    n=c.n-k;d=Clip(n,c.fps,True);d.q=c.q[:n].copy();d.o=c.o[:n].copy();w=(np.arange(k)+.5)/k;w=w*w*(3-2*w)
    d.q[:k]=slerp(c.q[n:n+k],c.q[:k],np.broadcast_to(w[:,None],(k,len(J))));d.o[:k]=c.o[n:n+k]*(1-w[:,None,None])+c.o[:k]*w[:,None,None];return d
