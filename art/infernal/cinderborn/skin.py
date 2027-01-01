"""Paints the places where the fitted Cinderborn shows the wrong piece of his texture. Needs numpy, pillow, numba and opencv.

When the sculpt was made lighter, one triangle in eight got corners from different pieces of the texture. mend() in seams.py gives most
the piece of a neighbour. What still does not match its surroundings is seen here from straight in front, filled from the skin round
it (patches copied so that they fit), and kept as a new piece below the old texture.

Reads the pushed texture and the unpacked mesh, writes public/actors/infernal/cinderborn.webp and skin.npz, which build.py reads."""
import io, subprocess, sys
from pathlib import Path
import cv2, numba as nb, numpy as np
from PIL import Image
here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent))
from kit import Model, ROOT
from seams import far
TEX = 'public/actors/infernal/cinderborn.webp'
def load():
    o=Model.old('cinderborn');f0=o.idx.reshape(-1,3).astype(int);r=far(o.p,o.uv,f0);o.mend()
    raw=subprocess.run(['git','show','f318564a:'+TEX],cwd=ROOT,check=True,capture_output=True).stdout
    return o.p.astype(float),o.uv.astype(float),o.idx.reshape(-1,3).astype(int),r>2.2*np.median(r),np.asarray(Image.open(io.BytesIO(raw)).convert('RGB')).astype(np.float32)
def samp(tex,uv):
    h,w=tex.shape[:2];x=np.clip(uv[...,0]*w-.5,0,w-1.001);y=np.clip(uv[...,1]*h-.5,0,h-1.001);i=x.astype(int);j=y.astype(int);a=(x-i)[...,None];b=(y-j)[...,None]
    return (tex[j,i]*(1-a)+tex[j,i+1]*a)*(1-b)+(tex[j+1,i]*(1-a)+tex[j+1,i+1]*a)*b
def edges(p,f):
    pos=np.unique(p.round(5),axis=0,return_inverse=True)[1].ravel();g=pos[f];d={}
    for i in range(len(f)):
        for j in range(3):
            a,b=g[i,j],g[i,(j+1)%3];d.setdefault((min(a,b),max(a,b)),[]).append((i,j,a<b))
    return pos,d
def mismatch(p,uv,f,tex):
    pos,d=edges(p,f);A=[];B=[]
    for v in d.values():
        if len(v)==2:A.append(v[0]);B.append(v[1])
    s=np.linspace(.12,.88,9)[:,None]
    def line(E):
        E=np.array(E,int);t=uv[f[E[:,0]]];n=np.arange(len(E));a=t[n,E[:,1]];b=t[n,(E[:,1]+1)%3];sw=E[:,2]==0;a2=np.where(sw[:,None],b,a);b2=np.where(sw[:,None],a,b);c=t.mean(1)
        q=a2[:,None]*(1-s)+b2[:,None]*s;q=q*.93+c[:,None]*.07;return samp(tex,q)
    m=np.abs(line(A)-line(B)).mean((1,2));return np.array(A,int),np.array(B,int),m
R=3
@nb.njit(cache=True)
def dist(T,ok,ty,tx,sy,sx,S,W,best):
    d=0.;c=0.
    for a in range(-R,R+1):
        for b in range(-R,R+1):
            if not ok[ty+a,tx+b]:continue
            w=W[ty+a,tx+b]
            for k in range(3):
                e=T[ty+a,tx+b,k]-S[sy+a,sx+b,k];d+=w*e*e
            c+=w
    return d/c if c>0 else 1e12
@nb.njit(cache=True)
def level(T,ok,S,W,pts,src,ny,nx,its,seed):
    np.random.seed(seed);H,Q=ok.shape;D=np.zeros((H,Q));isq=np.zeros((H,Q),nb.boolean);M=len(src);good=np.zeros((H,Q),nb.boolean)
    for i in range(M):good[src[i,0],src[i,1]]=True
    for i in range(len(pts)):isq[pts[i,0],pts[i,1]]=True
    for i in range(len(pts)):
        y,x=pts[i]
        if ny[y,x]<0 or not good[ny[y,x],nx[y,x]]:
            j=np.random.randint(M);ny[y,x],nx[y,x]=src[j]
        D[y,x]=dist(T,ok,y,x,ny[y,x],nx[y,x],S,W,1e12)
    for it in range(its):
        s=1 if it%2==0 else -1
        for i0 in range(len(pts)):
            y,x=pts[i0 if s==1 else len(pts)-1-i0]
            for dy,dx in ((-s,0),(0,-s)):
                if isq[y+dy,x+dx]:
                    a,b=ny[y+dy,x+dx]-dy,nx[y+dy,x+dx]-dx
                    if 0<=a<H and 0<=b<Q and good[a,b]:
                        d=dist(T,ok,y,x,a,b,S,W,D[y,x])
                        if d<D[y,x]:D[y,x]=d;ny[y,x]=a;nx[y,x]=b
            r=max(H,Q)
            while r>=1:
                a=ny[y,x]+np.random.randint(-r,r+1);b=nx[y,x]+np.random.randint(-r,r+1)
                if 0<=a<H and 0<=b<Q and good[a,b]:
                    d=dist(T,ok,y,x,a,b,S,W,D[y,x])
                    if d<D[y,x]:D[y,x]=d;ny[y,x]=a;nx[y,x]=b
                r//=2
    return D
@nb.njit(cache=True)
def vote(S,hole,ok,pts,ny,nx,D,W,T):
    H,Q=ok.shape;A=np.zeros((H,Q,3));C=np.zeros((H,Q));dd=np.array([D[p[0],p[1]] for p in pts]);sg=np.percentile(dd,75)+1.
    for i in range(len(pts)):
        y,x=pts[i];w=np.exp(-D[y,x]/(2*sg))*W[y,x]+1e-9
        for a in range(-R,R+1):
            for b in range(-R,R+1):
                if hole[y+a,x+b]:
                    g=w*np.exp(-(a*a+b*b)/8.)
                    for k in range(3):A[y+a,x+b,k]+=g*S[ny[y,x]+a,nx[y,x]+b,k]
                    C[y+a,x+b]+=g
    for y in range(H):
        for x in range(Q):
            if hole[y,x] and C[y,x]>0:
                for k in range(3):T[y,x,k]=A[y,x,k]/C[y,x]
def fill(img,known,want,seed=1,allow=None):
    """img HxWx3 float; known: pixels to trust; want: pixels to make. Others are left out."""
    img=np.pad(img,((R+1,)*2,)*2+((0,0),)).astype(float);known=np.pad(known,R+1);want=np.pad(want,R+1)
    allow=known if allow is None else np.pad(allow,R+1)&known
    dt=cv2.distanceTransform(want.astype(np.uint8),cv2.DIST_L2,5).max();n=1
    while dt/2**(n-1)>3 and min(img.shape[:2])/2**n>24 and n<6:n+=1
    pyr=[(img,known,want,allow)]
    for _ in range(n-1):
        i,k,w,al=pyr[-1];h,q=(i.shape[0]//2)*2,(i.shape[1]//2)*2;f=lambda a:a[:h,:q].reshape(h//2,2,q//2,2,-1).sum((1,3))
        c=f(k[...,None].astype(float));i2=f(i*k[...,None])/np.maximum(c,1);w2=f(w[...,None].astype(float))[...,0]>0;k2=(c[...,0]>=3)&~w2
        for a in (k2,w2):a[:R+1]=a[-R-1:]=False;a[:,:R+1]=a[:,-R-1:]=False
        pyr.append((i2,k2,w2,k2&(f(al[...,None].astype(float))[...,0]>=3)))
    T=None;ny=None
    for l in range(n-1,-1,-1):
        I,K,Wn,Al=pyr[l];er=cv2.erode(Al.astype(np.uint8),np.ones((2*R+1,)*2),borderValue=0)>0;src=np.argwhere(er)
        if len(src)<20:continue
        if T is None:
            T=I.copy();T[~K]=0;a=cv2.GaussianBlur(np.where(Al[...,None],T,0),(0,0),3)
            b=cv2.GaussianBlur(Al.astype(float),(0,0),3);g=a/np.maximum(b,1e-6)[...,None];g[b<1e-4]=I[Al].mean(0);T[Wn]=g[Wn];ny=np.full(K.shape,-1);nx=ny.copy()
        else:
            h,q=K.shape;up=lambda a:np.pad(np.repeat(np.repeat(a,2,0),2,1),((0,2),(0,2)),mode='edge')[:h,:q]
            yy,xx=np.mgrid[:h,:q];ny=np.where(up(ny)>=0,up(ny)*2+yy%2,-1);nx=np.where(ny>=0,up(nx)*2+xx%2,-1);U=np.pad(np.repeat(np.repeat(T,2,0),2,1),((0,2),(0,2),(0,0)),mode='edge')[:h,:q];T=I.copy();T[Wn]=U[Wn]
        ok=K|Wn;d=cv2.distanceTransform(Wn.astype(np.uint8),cv2.DIST_L2,5);W=np.where(Wn,1.35**-np.minimum(d,20.),1.)
        z=cv2.dilate(Wn.astype(np.uint8),np.ones((2*R+1,)*2))>0;z&=ok;z[:R]=z[-R:]=False;z[:,:R]=z[:,-R:]=False;pts=np.argwhere(z)
        for e in range(8 if l else 4):
            D=level(T,ok,I,W,pts,src,ny,nx,2,seed+e);vote(I,Wn,ok,pts,ny,nx,D,W,T)
    if T is None: T=cv2.inpaint(np.clip(img,0,255).astype(np.uint8),(~known).astype(np.uint8),4,cv2.INPAINT_TELEA).astype(float)
    return T[R+1:-R-1,R+1:-R-1]
@nb.njit(cache=True)
def raster(P,UV,tag,tex,H,Q,img,z,own):
    """P: triangles in pixels with depth (bigger is nearer)."""
    th,tw=tex.shape[:2]
    for i in range(len(P)):
        a,b,c=P[i];d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(d)<1e-9:continue
        x0=max(0,int(np.floor(min(a[0],b[0],c[0]))));x1=min(Q,int(np.ceil(max(a[0],b[0],c[0])))+1);y0=max(0,int(np.floor(min(a[1],b[1],c[1]))));y1=min(H,int(np.ceil(max(a[1],b[1],c[1])))+1)
        for y in range(y0,y1):
            for x in range(x0,x1):
                u=((x+.5-a[0])*(c[1]-a[1])-(c[0]-a[0])*(y+.5-a[1]))/d;v=((b[0]-a[0])*(y+.5-a[1])-(x+.5-a[0])*(b[1]-a[1]))/d
                if u<-1e-6 or v<-1e-6 or u+v>1+1e-6:continue
                q=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2])
                if q<=z[y,x]:continue
                z[y,x]=q;own[y,x]=tag[i];s=UV[i,0]+u*(UV[i,1]-UV[i,0])+v*(UV[i,2]-UV[i,0])
                X=min(max(s[0]*tw-.5,0.),tw-1.001);Y=min(max(s[1]*th-.5,0.),th-1.001);m=int(X);n=int(Y);f=X-m;g=Y-n
                for k in range(3):img[y,x,k]=(tex[n,m,k]*(1-f)+tex[n,m+1,k]*f)*(1-g)+(tex[n+1,m,k]*(1-f)+tex[n+1,m+1,k]*f)*g
SC=340;RAD=.24;PAD=.2;GUT=4;OUTH=6144
p,uv,f,torn,tex=load();A,B,m=mismatch(p,uv,f,tex);N=len(f)
fn=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]]);ar=np.linalg.norm(fn,axis=1)/2;fn/=np.maximum(2*ar,1e-12)[:,None]
el=np.linalg.norm(p[f[A[:,0],A[:,1]]]-p[f[A[:,0],(A[:,1]+1)%3]],axis=1)
mx=np.zeros(N);cnt=np.zeros(N)
for E in (A,B):np.maximum.at(mx,E[:,0],m);np.add.at(cnt,E[:,0],m>18)
bad=(torn&(mx>9))|(cnt>=2)
pos,ed=edges(p,f);g=pos[f];at=[[] for _ in range(g.max()+1)]
for i in range(N):
    for v in g[i]:at[v].append(i)
nb_=[[] for _ in range(N)]
for a,b in zip(A[:,0],B[:,0]):nb_[a].append(b);nb_[b].append(a)
# little good triangles shut in by bad ones go with them
for _ in range(2):
    for i in np.flatnonzero(~bad):
        if sum(bad[j] for j in nb_[i])>=2 and mx[i]>9:bad[i]=1
print('bad',bad.sum(),'area',ar[bad].sum()/ar.sum())
H0=1024;big=np.zeros((OUTH,1024,3),np.float32);big[:H0]=tex;U=uv[f].copy();U[...,1]*=H0/OUTH
state=np.where(bad,1,0) # 1 to paint, 2 painted
cen=p[f].mean(1);shelf=[0,H0,0];charts=[];last=np.full(N,-1);
passes=0;mode=None
# spots looked at one by one: what they are to be made of
SPOTS=[('metal',[6442,6450,6449,6448]),('dark',[11743,11742,11750,11752]),('dark',[12640,12638]),('metal',[12030,12031,12032,12033,12034,12042,6578]),('metal',[7617,7618,7619]),('dark',[12125]),('fire',[11606,11607,11611]),('plate',[11609]),('brass',[7874,7875,8847,8848])]
while True:
    if not (state==1).any():
        passes+=1;A2,B2,m2=mismatch(p[f].reshape(-1,3),U.reshape(-1,2),np.arange(3*N).reshape(-1,3),big);mx=np.zeros(N);cnt=np.zeros(N)
        for E in (A2,B2):np.maximum.at(mx,E[:,0],m2);np.add.at(cnt,E[:,0],m2>14)
        print(len(charts),'pieces, edges that do not match:',(m2>14).sum())
        if not SPOTS:break
        mode,l=SPOTS.pop(0);state[l]=1
    c=np.flatnonzero(state==1);s=c[np.argmax([ar[i]*(.3+sum(state[j]!=1 for j in nb_[i])) for i in c])];ax=fn[s].copy()
    for _ in range(3):
        q=[s];seen={s};
        while q:
            i=q.pop()
            for v in g[i]:
                for j in at[v]:
                    if j not in seen and state[j]==1 and fn[j]@ax>.6 and np.linalg.norm(cen[j]-cen[s])<RAD:seen.add(j);q.append(j)
        S=np.array(sorted(seen));k=(fn[S]*ar[S,None]).sum(0);k/=np.linalg.norm(k)
        if fn[s]@k<.7:break
        ax=k
    up=np.array([0,1.,0]) if abs(ax[1])<.95 else np.array([0,0,1.]);X=np.cross(up,ax);X/=np.linalg.norm(X);Y=-np.cross(ax,X);F=np.stack([X,Y,ax],1)
    def lay(S):
        q=p[f[S]]@F;lo=q[...,:2].reshape(-1,2).min(0)-PAD*(1+(mode is not None));hi=q[...,:2].reshape(-1,2).max(0)+PAD*(1+(mode is not None));return lo,np.ceil((hi-lo)*SC).astype(int)
    lo,wh=lay(S);px=lambda T:np.concatenate([(p[f[T]]@F[:,:2]-lo)*SC,(p[f[T]]@F[:,2:])*SC],2)
    # which of them can be seen among themselves
    img=np.zeros((wh[1],wh[0],3));z=np.full(img.shape[:2],-1e9);own=np.full(img.shape[:2],-1);raster(px(S),U[S],S,big,wh[1],wh[0],img,z,own)
    see=np.bincount(own[own>=0],minlength=N)[S];full=ar[S]*(fn[S]@ax)*SC*SC;keep=(see>.8*full-6)|(S==s);S=S[keep]
    # what lies round them on the same skin, not what hangs in front
    c0=cen[S].mean(0);rr=np.linalg.norm(cen[S]-c0,axis=1).max()+(.8 if mode else .45);q=list(S);nr=set(q)
    while q:
        for j in nb_[q.pop()]:
            if j not in nr and np.linalg.norm(cen[j]-c0)<rr and fn[j]@ax>.05:nr.add(j);q.append(j)
    near=np.array(sorted(nr-set(S)),int)
    img[:]=0;z[:]=-1e9;own[:]=-1;raster(px(near),U[near],near,big,wh[1],wh[0],img,z,own)
    z[:]=-1e9;raster(px(S),U[S],S,big,wh[1],wh[0],img,z,own)
    want=np.isin(own,S);un=(own>=0)&(state[own]==1);known=(own>=0)&~un
    w2=cv2.dilate(want.astype(np.uint8),np.ones((2*GUT+1,)*2))>0;w2&=~known;w2|=(cv2.morphologyEx((own>=0).astype(np.uint8),cv2.MORPH_CLOSE,np.ones((3,3)))>0)&(own<0)
    al=None
    if mode:
        hi,lw=img.max(2),img.min(2);sat=(hi-lw)/np.maximum(hi,1);al=known&((hi>225)&(img[...,1]>130) if mode=='fire' else (sat<.56)&(hi>40) if mode=='metal' else (sat<.4)&(hi>30)&(hi<120) if mode=='dark' else (hi>95)&(sat>.35)&(sat<.72) if mode=='brass' else (hi<170)&(img[...,1]<100))
    if mode=='fire':
        e=cv2.inpaint(np.clip(img,0,255).astype(np.uint8),(~al).astype(np.uint8),6,cv2.INPAINT_TELEA);out=np.where((want|w2)[...,None],e,img).astype(float)
    else:
        out=fill(img,known,want|w2,allow=al)
        if mode!='dark' and mode: # no hard edge against what is round it: its difference there fades inwards
            h=want|w2;kb=cv2.GaussianBlur(np.where(known[...,None],img,0),(0,0),2.5);kw=cv2.GaussianBlur(known.astype(float),(0,0),2.5);hb=cv2.GaussianBlur(np.where(h[...,None],out,0),(0,0),2.5);hw=cv2.GaussianBlur(h.astype(float),(0,0),2.5)
            ed=h&(cv2.dilate(known.astype(np.uint8),np.ones((5,5)))>0);D=(kb/np.maximum(kw,1e-4)[...,None]-hb/np.maximum(hw,1e-4)[...,None])*ed[...,None]
            a=0;b=1e-9
            for sg in (4,9,18):a=a+cv2.GaussianBlur(D,(0,0),sg)/sg;b=b+cv2.GaussianBlur(ed.astype(float),(0,0),sg)/sg
            dt=cv2.distanceTransform(h.astype(np.uint8),cv2.DIST_L2,5);out=np.where(h[...,None],out+a/b[...,None]*np.exp(-dt/22)[...,None],out).clip(0,255)
    ys,xs=np.nonzero(want);y0,x0=max(ys.min()-GUT,0),max(xs.min()-GUT,0);cr=out[y0:ys.max()+GUT+1,x0:xs.max()+GUT+1]
    charts.append((S,(px(S)[...,:2]-[x0,y0]),cr));
    # keep it usable for the next views: a page of its own
    h,w=cr.shape[:2]
    if shelf[0]+w>1024:shelf=[0,shelf[1]+shelf[2],0]
    if shelf[1]+h>OUTH:print('full at',len(charts),(state==1).sum());sys.exit(1)
    big[shelf[1]:shelf[1]+h,shelf[0]:shelf[0]+w]=cr;U[S]=(charts[-1][1]+[shelf[0],shelf[1]])/[1024,OUTH];shelf[0]+=w;shelf[2]=max(shelf[2],h);state[S]=2;last[S]=len(charts)-1
# the pieces still in use, tall ones first, under the old texture
use=[k for k in range(len(charts)) if (last==k).any()];use.sort(key=lambda k:-charts[k][2].shape[0]);x=0;y=H0;row=0;put={}
for k in use:
    h,w=charts[k][2].shape[:2]
    if x+w>1024:x=0;y+=row;row=0
    put[k]=(x,y);x+=w;row=max(row,h)
H=int(np.ceil((y+row)/64)*64);pic=np.zeros((H,1024,3));pic[:]=tex.mean((0,1));pic[:H0]=tex;tri=[];out=[]
for k in use:
    S,q,c=charts[k];x,y=put[k];pic[y:y+c.shape[0],x:x+c.shape[1]]=c;m=last[S]==k;tri+=list(S[m]);out+=list((q[m]+[x,y])/[1024,H])
Image.fromarray(np.clip(pic+.5,0,255).astype(np.uint8)).save(ROOT/TEX,quality=91,method=6)
np.savez_compressed(here/'skin.npz',tri=np.array(tri,np.int32),uv=np.array(out,np.float32),scale=np.float32(H0/H))
print(len(tri),'triangles painted in',len(use),'pieces; texture 1024 x',H)
