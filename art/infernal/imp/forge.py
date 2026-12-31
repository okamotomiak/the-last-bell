"""His pick, forged anew, and stray specks on his skin. Reads mesh.npz as skin.py wrote it (its texture 1024 x 1088) and the texture of
the sculpt; writes pick.npz (the pick alone), and with it puts both together: public/actors/infernal/imp.webp is 1024 x 1536, the lower
third belongs to the pick. iron, wood and leather.webp are plain surfaces made with an image model; all the rest is painted here."""
import sys;from pathlib import Path;H=Path(__file__).resolve().parent;sys.path[:0]=[str(H),str(H.parent)]
import numpy as np;from PIL import Image,ImageFilter;from scipy.ndimage import gaussian_filter,gaussian_filter1d;from rig import *
S,TOP,ALL=1024,1024,1536;rng=np.random.default_rng(7);lerp=lambda a,b,w:a*(1-w)+b*w
def noise(h,w,s):
    n=gaussian_filter(rng.standard_normal((h,w)),s,mode='wrap');return n/n.std()
def flat(im,s=60):
    """even light: what is broader than s goes"""
    g=gaussian_filter(im,(s,s,0),mode='mirror');return im-g+g.mean((0,1))
def load(k):return np.asarray(Image.open(H/(k+'.webp')).convert('RGB')).astype(float)
def fit(a,h,w):return np.asarray(Image.fromarray(a.clip(0,255).astype('u1')).resize((w,h),Image.LANCZOS)).astype(float)
def hue(a,c,k):
    """tinted towards a colour, light and dark kept"""
    l=a.mean(2,keepdims=True);return lerp(a,l/l.mean()*np.array(c,float),k)
# ---- where things are on the pick's part of the picture: x, y, width, height
IRON=(0,0,1024,232);WOOD=(0,240,1024,120);LEATHER=(0,368,600,140);BRASS=(608,368,416,140)
def paint():
    P=np.zeros((ALL-TOP,S,3))+60
    # iron: along the head from point to point, eight faces one under the other
    x,y,w,h=IRON;a=fit(flat(load('iron')[:520]),h,w);a=hue(a,(86,88,102),.72);a=lerp(a.mean((0,1)),gaussian_filter(a,(.8,.8,0)),.34);u=np.abs(np.linspace(-1,1,w))[None,:,None]
    pts=rng.random((420,2))*[h,w];yy,xx=np.mgrid[:h,:w];d=np.full((h,w),1e9);who=np.zeros((h,w),int)
    for i,(q,r) in enumerate(pts):
        e=np.minimum(abs(yy-q),h-abs(yy-q))**2*1.5+(xx-r)**2;m=e<d;d[m]=e[m];who[m]=i
    dent=gaussian_filter(rng.normal(0,11,420)[who],1.8)-1.1*np.sqrt(d)+9;a+=dent[...,None]                       # hammer marks
    k=np.clip((u-.60)/.16+.35*noise(h,w,(5,14))[...,None]*.5,0,1);steel=np.array([176,178,182.])+7*noise(h,w,(.7,16))[...,None]+4*noise(h,w,(9,30))[...,None];a=lerp(a,steel,k*.92)   # ground bright towards the points
    face=(np.arange(h)%(h/8))/(h/8);edge=np.maximum(np.exp(-(face/.07)**2),np.exp(-((1-face)/.07)**2))[:,None]*np.clip(.62+.45*noise(h,w,(2,12)),0,1.2);a+=(58*edge*(1-.4*k[...,0]))[...,None]
    rust=np.clip(noise(h,w,7)*.7+noise(h,w,2)*.5-.9,0,1)[...,None]*(1-k);a=lerp(a,np.array([104,62,38.]),rust*.5);scr=np.zeros((h,w))
    for _ in range(90):
        q,r,l,s=rng.integers(0,h),rng.integers(0,w),rng.integers(10,46),rng.uniform(-.5,.5);i=np.arange(l);scr[(q+(s*i).astype(int))%h,(r+i)%w]+=rng.uniform(12,40)*rng.choice([1,-1],p=[.7,.3])
    a+=gaussian_filter(scr,.55)[...,None];a*=1-.42*np.exp(-(u/.13)**2);P[y:y+h,x:x+w]=a
    # wood: along the shaft from the butt up; darker where hands and soot have been
    x,y,w,h=WOOD;a=load('wood')[:,60:330];a=np.rot90(fit(flat(a),w,h));a=hue(a,(112,74,46),.6);a=128*(a/128)**1.2*.80;t=np.linspace(0,1,w)[None,:,None];a*=1-.30*np.exp(-((t-.80)/.07)**2)
    for _ in range(26):
        q,r=rng.integers(0,h),rng.integers(0,w);e=np.exp(-((np.arange(h)[:,None]-q)/2.2)**2-((np.arange(w)[None]-r)/rng.uniform(4,11))**2)[...,None];a*=1-.5*e
    P[y:y+h,x:x+w]=a
    # leather: one strap wound round the grip, each turn over the edge of the last
    x,y,w,h=LEATHER;a=fit(flat(load('leather')[460:,540:]),h,w);a=hue(a,(86,58,42),.5);f=(np.arange(w)[None]/w*9+np.arange(h)[:,None]/h)%1
    a=a*(.62+.62*np.clip(f/.75,0,1)**.7*np.clip((1-f)/.10,0,1)**.5)[...,None]+(34*np.exp(-((f-.86)/.035)**2)*np.clip(.7+.4*noise(h,w,(4,4)),0,1.3))[...,None]
    st=(np.exp(-((f-.72)/.022)**2)*(np.sin(np.arange(h)[:,None]/h*2*np.pi*16)>-.1))[...,None];a=lerp(a,np.array([168,140,98.]),gaussian_filter(st,(.6,.6,0))*.75);P[y:y+h,x:x+w]=a
    # brass
    x,y,w,h=BRASS;a=np.array([188,138,62.])+9*noise(h,w,(9,14))[...,None]*[1,1,.8]+6*noise(h,w,(.7,7))[...,None];a=lerp(a,np.array([92,66,34.]),(np.clip(noise(h,w,6)*.6+noise(h,w,1.5)*.5-.6,0,1)*.6)[...,None])
    v=np.linspace(0,1,w)[None,:,None];a*=.72+.50*np.exp(-((v-.5)/.24)**2);P[y:y+h,x:x+w]=a
    return P.clip(0,255)
def uv(box,u,v):
    """u along, v across, kept off the edge of the box"""
    x,y,w,h=box;return np.stack([(x+3+u*(w-6))/S,(TOP+y+3+v*(h-6))/ALL],-1)
class Shape:
    def __init__(s):s.p=[];s.n=[];s.u=[];s.f=[];s.k=0
    def grid(s,p,n,u,loop=False):
        a,b=p.shape[:2];i=np.arange(a*b).reshape(a,b)+s.k;q=np.stack([i[:-1,:-1],i[1:,:-1],i[1:,1:],i[:-1,1:]],-1).reshape(-1,4);f=np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]])
        s.p.append(p.reshape(-1,3));s.n.append(n.reshape(-1,3));s.u.append(u.reshape(-1,2));s.f.append(f);s.k+=a*b
    def lathe(s,prof,box,m=12,span=(0,1),sharp=False,oval=1.08):
        """turned round the shaft. prof: (height, radius)"""
        prof=np.array(prof,float)
        for part in([prof[i:i+2] for i in range(len(prof)-1)] if sharp else [prof]):
            y,r=part.T;a=np.linspace(0,2*np.pi,m+1);p=np.stack([np.outer(r,np.sin(a)),np.outer(y,np.ones(m+1)),np.outer(r*oval,np.cos(a))],-1)
            dr,dy=np.gradient(r),np.gradient(y);l=np.hypot(dr,dy)+1e-9;n=np.stack([np.outer(dy/l,np.sin(a)),np.outer(-dr/l,np.ones(m+1)),np.outer(dy/l,np.cos(a))],-1)
            w=(y-prof[0,0])/(np.ptp(prof[:,0])+1e-9) if abs(np.ptp(prof[:,0]))>1e-6 else np.zeros(len(y));s.grid(p,n,uv(box,(span[0]+np.outer(w,np.ones(m+1))*(span[1]-span[0])).clip(0,1),np.outer(np.ones(len(y)),a/2/np.pi)))
    def done(s):
        p,n,u,f=(np.concatenate(v) for v in(s.p,s.n,s.u,s.f));c=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]]);g=np.linalg.norm(c,axis=1)>1e-9;f=f[g];c=c[g];w=(c*n[f].mean(1)).sum(1)<0;f[w]=f[w][:,::-1];return p,n,u,f
def pick():
    """in the frame of the fist: +Y up the shaft, +Z towards the point that strikes"""
    s=Shape();r=.0345
    y=np.linspace(-.185,.47,10);s.lathe(np.stack([y,r*(1+.05*np.sin((y+.2)*7))-.002*(y>.2)],1),WOOD,12)
    y=np.linspace(-.122,.122,37);s.lathe(np.stack([y,.0378+.0022*np.abs(np.sin((y+.122)/.244*np.pi*9))],1),LEATHER,12)
    ring=lambda a,b,R:s.lathe([(a,.030),(a,R-.004),(a+.004,R),(b-.004,R),(b,R-.004),(b,.030)],BRASS,14,(.1,.9),True)
    ring(-.142,-.118,.0455);ring(.118,.142,.0455);ring(.325,.347,.0475)
    s.lathe([(-.206,.0),(-.204,.022),(-.196,.038),(-.182,.0455),(-.170,.0455),(-.164,.030)],BRASS,14,(.0,.8))
    # the head: an arc from point to point, eight faces, swollen round the eye
    z=np.concatenate([np.linspace(-1,-.12,13),np.linspace(-.08,.08,3),np.linspace(.12,1,13)]);a=abs(z);Y0=.408-.106*a**1.9;eye=np.exp(-(a/.15)**4)
    hx=.004+.036*(1-a**1.7)+.024*eye;hy=.004+.040*(1-a**1.35)+.014*eye;C=np.stack([np.zeros_like(z),Y0,z*.322],1);t=np.gradient(C,axis=0);t/=np.linalg.norm(t,axis=1,keepdims=True);up=np.cross(t,[1.,0,0]);b=.55
    oc=np.array([(1,-b),(1,b),(b,1),(-b,1),(-1,b),(-1,-b),(-b,-1),(b,-1),(1,-b)]);R=C[:,None]+oc[None,:,:1]*hx[:,None,None]*np.array([1.,0,0])+oc[None,:,1:]*hy[:,None,None]*up[:,None]
    for k in range(8):
        q=R[:,k:k+2];n=np.cross(np.gradient(q.mean(1),axis=0),q[:,1]-q[:,0]);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12;n*=np.sign((n*(q.mean(1)-C)).sum(1,keepdims=True)+1e-12)
        s.grid(q,np.repeat(n[:,None],2,1),uv(IRON,np.repeat((z[:,None]+1)/2,2,1),np.broadcast_to([(k+.03)/8,(k+.97)/8],(len(z),2))))
    s.lathe([(.440,.046),(.468,.046),(.476,.040),(.490,.026),(.495,0)],BRASS,14,(.1,1))
    # iron straps down both sides of the shaft, two studs each
    for d in(-1,1):
        w,x0,x1=.017,.030,.0425;y=np.array([.215,.228,.37]);ww=np.array([.007,w,w]);f=[np.array([[d*x1,-1],[d*x1,1]]),np.array([[d*x1,1],[d*x0,1]]),np.array([[d*x1,-1],[d*x0,-1]])]
        for i,e in enumerate(f):
            p=np.stack([np.stack([np.full(3,e[j][0]),y,e[j][1]*ww],-1) for j in(0,1)],1);n=np.zeros_like(p);n[...,0 if i==0 else 2]=d if i==0 else (1 if i==1 else -1);s.grid(p,n,uv(IRON,np.stack([.36+.10*(y-.2)/.2]*2,1),np.broadcast_to([.02,.10],(3,2))))
        for h in(.245,.295):
            g=np.linspace(0,np.pi/2,4);a=np.linspace(0,2*np.pi,9);p=np.stack([d*(x1-.001+.009*np.outer(np.sin(g),np.ones(9))),h+.010*np.outer(np.cos(g),np.sin(a)),.010*np.outer(np.cos(g),np.cos(a))],-1)
            n=np.stack([d*np.outer(np.sin(g),np.ones(9)),np.outer(np.cos(g),np.sin(a)),np.outer(np.cos(g),np.cos(a))],-1);s.grid(p,n,uv(BRASS,.3+.2*np.outer(np.sin(g),np.ones(9)),np.outer(np.ones(4),a/2/np.pi)))
    return s.done()
def specks(m,im):
    """single triangles of nail or leather colour in the middle of bare skin take the skin beside them"""
    P,T,U=m['P'],m['T'].astype(int),m['uv'];key=np.unique(P.round(5),axis=0,return_inverse=True)[1].ravel()[T];h,w=im.shape[:2];bar=np.array([(i,j,9-i-j) for i in range(10) for j in range(10-i)],float)/9*.94+.02
    def off(u):
        """how much of a triangle is not the colour of skin"""
        q=np.einsum('kj,...jc->...kc',bar,u);c=im[(q[...,1]*h).astype(int).clip(0,h-1),(q[...,0]*w).astype(int).clip(0,w-1)].astype(float);return ((c[...,0]<85)|(c[...,0]<1.6*c[...,1])).mean(-1)
    skin=off(U[T])<.08
    E={}
    for i,k in enumerate(key):
        for a in range(3):E.setdefault(tuple(sorted((k[a],k[(a+1)%3]))),[]).append((i,a))
    nb=[[(o,a,b) for a in range(3) for o,b in E[tuple(sorted((k[a],k[(a+1)%3])))] if o!=i] for i,k in enumerate(key)]
    dom=m['B'][np.arange(len(P)),m['W'].argmax(1)][T[:,0]];ok=~np.isin(dom,[I[k+s] for k in('fing','tip','thumb','toe','hand','foot') for s in('1','-1')]+[I['pick'],I['jaw'],I['eartip']])&~((P[T].mean(1)[:,1]>1.45)&(P[T].mean(1)[:,2]>.1))
    seen=np.zeros(len(T),bool);fix=[]
    for i in np.flatnonzero(~skin&ok):
        if seen[i]:continue
        g=[i];seen[i]=True
        for j in g:
            for o,_,_ in nb[j]:
                if not skin[o] and not seen[o]:seen[o]=True;g.append(o)
            if len(g)>400:break
        if len(g)<=8 and ok[g].all():fix+=g
    new=[];U2=[U];T=T.copy();n=len(P);left=set(fix);done=0
    for _ in range(8):
        for i in list(left):
            best=None;V=np.concatenate(U2) if len(U2)>1 else U
            for o,a,b in nb[i]:
                if not skin[o]:continue
                v={key[o][j]:x for j,x in enumerate(V[T[o]])};mid=np.mean([v[key[i][j]] for j in range(3) if key[i][j] in v],0)
                for k in(1,.6,.3):   # the third corner goes no further than the skin does
                    c=np.array([v[key[i][j]] if key[i][j] in v else mid+(V[T[o][(b+2)%3]]-mid)*k for j in range(3)]);e=off(c)
                    if best is None or e<best[0]-.01:best=(e,c)
            if best is None or best[0]>.08:continue
            new+=list(T[i]);U2.append(best[1]);T[i]=[n,n+1,n+2];n+=3;left.discard(i);skin[i]=True;done+=1
    src=np.array(new,int);print('specks',done,'of',len(fix));r={k:np.concatenate([m[k],m[k][src]]) for k in('P','N','B','W','pick')};r['uv']=np.concatenate(U2).astype('f4');r['T']=T.astype('u4');return r
def join(m,page):
    """the sculpt without its old pick, and the new one in his fist"""
    m=specks(m,page);keep=~m['pick'];at_=np.cumsum(keep)-1;T=m['T'].astype(int);T=at_[T[keep[T].all(1)]];o={k:m[k][keep] for k in('P','N','uv','B','W')};o['uv']=o['uv']*[1,1088/ALL]
    p,n,u,f=pick();M=TURN[I['pick']];p=p@M+at('pick');n=n@M;k=len(p);B=np.zeros((k,4),'u2');B[:,0]=I['pick'];W=np.zeros((k,4),'f4');W[:,0]=1;print('pick',len(f),'triangles')
    return dict(P=np.r_[o['P'],p].astype('f4'),N=np.r_[o['N'],n].astype('f4'),uv=np.r_[o['uv'],u].astype('f4'),T=np.r_[T,f+keep.sum()].astype('u4'),B=np.r_[o['B'],B].astype('u2'),W=np.r_[o['W'],W].astype('f4'),pick=np.r_[np.zeros(keep.sum(),bool),np.ones(k,bool)])
if __name__=='__main__':
    # forge.py <texture of the sculpt, 1024 x 1088> : after skin.py
    from kit import ROOT;page=np.asarray(Image.open(sys.argv[1]).convert('RGB'));assert page.shape[:2]==(1088,1024);m=dict(np.load(H/'mesh.npz'));assert m['uv'][~m['pick'],1].max()<1024/1088+.001,'mesh.npz is not fresh from skin.py'
    r=join(m,page);out=np.concatenate([page[:1024],paint().astype('u1')]);Image.fromarray(out).save(ROOT/'public/actors/infernal/imp.webp',quality=92,method=6);np.savez_compressed(H/'mesh.npz',**r)
