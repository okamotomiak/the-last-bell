"""The Hellsmith: the sculpt, a full skeleton in it, and the weights. Game coordinates: +Y up, +Z ahead, his right is -X.
The sculpt strides and holds his hammer up. S are the joints there, A the turn that brings each into a plain upright stance,
P the joints in that stance. The clips are made for the stance; Pose.mats puts A in front, so the sculpt itself is never bent twice."""
import functools,io,json,subprocess
from pathlib import Path
import numpy as np
from seams import mend,smear,unsmear
HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[2]
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
nrm=lambda a:np.asarray(a,float)/np.linalg.norm(a)
def Ry(a):a=np.radians(a);c,s=np.cos(a),np.sin(a);return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def fr(D,F):D=nrm(D);F=nrm(F-(np.dot(F,D))*D);y=-F;return np.stack([np.cross(y,D),y,D],1)
def turn(d0,h0,d1,h1):
    """Takes d0 to d1 and h0 towards h1."""
    return fr(d1,h1)@fr(d0,h0).T
X,Y,Z=np.eye(3)
# --- the hammer: a point on the haft, the way to its head, the way the flat face looks, the middle of each fist
BUTT=np.array([-.6702,1.0023,.5219]);HAFT=nrm([-.3022,.9261,-.2257]);FACE=-np.array([.8835,.1832,-.4310]);FACE=nrm(FACE-(FACE@HAFT)*HAFT)
HOLD={-1:BUTT+.285*HAFT,1:np.array([.71,.755,.11])};HAFTL=nrm([-.22,.63,.74])
PAR={};S={};A={};P={};NAMES=[]
def J(n,par,at,turned=None,put=None):
    NAMES.append(n);PAR[n]=par;S[n]=np.array(at,float);A[n]=A[par] if turned is None else turned
    P[n]=(par,np.array(put,float) if put is not None else P[par][1]+A[par]@(S[n]-S[par]))
HIPS,CHEST=16,18
J('pelvis','',(0,.87,-.02),Ry(-HIPS),(0,.92,0));J('spine','pelvis',(0,1.0,-.02),Ry(-17));J('chest','spine',(0,1.16,-.02),Ry(-CHEST));J('neck','chest',(.03,1.47,.05),Ry(-15));J('head','neck',(.04,1.58,.10),Ry(-12))
_c=Ry(CHEST)
ARM={-1:((-.40,1.40,.08),(-.57,1.14,.09),(-.70,1.24,.35)),1:((.46,1.32,-.12),(.57,1.06,-.16),(.72,.89,.04))}
LEG={-1:((-.30,.745,.13),(-.49,.45,.28),(-.56,.115,.30)),1:((.24,.80,-.08),(.40,.47,-.03),(.433,.115,-.13))}
TOES={-1:-23.5,1:28.}
for k in(-1,1):
    t=str(k);a,e,h=(np.array(q) for q in ARM[k]);c=np.array([0,1.38,-.03])+_c@np.array([.14*k,0,0]);want=np.array([.27*k,0,.0])
    J('clav'+t,'chest',c,turn(a-c,Y,want,Y))
    n=np.cross(nrm(e-a),nrm(h-e));n=nrm(n)*np.sign(n@(_c@np.array([k,0,0]))+1e-9)
    J('arm'+t,'clav'+t,a,turn(e-a,n,(.141*k,-.337,.025),k*X));J('elbow'+t,'arm'+t,e,turn(h-e,n,(.034*k,-.248,.095),k*X))
    J('hand'+t,'elbow'+t,h,turn(HAFT if k<0 else HAFTL,h-e,Z,(.034*k,-.248,.095)))
    hp,kn,an=(np.array(q) for q in LEG[k]);fw=Ry(TOES[k])@Z
    J('hip'+t,'pelvis',hp,turn(kn-hp,fw,(.04*k,-1,.07),Z),(.235*k,.83,0));J('knee'+t,'hip'+t,kn,turn(an-kn,fw,(.015*k,-1,-.03),Z));J('foot'+t,'knee'+t,an,Ry(-TOES[k]));J('toe'+t,'foot'+t,an+fw*.17+[0,-.05,0])
SK=[('F-1',-.19,.30),('F1',.19,.30),('S-1',-.42,.0),('S1',.42,.0),('B-1',-.19,-.28),('B1',.19,-.28)]
for n,x,z in SK:J('skirt'+n,'pelvis',S['pelvis']+Ry(HIPS)@np.array([x,-.05,z]))
J('pack','chest',(.52,1.50,-.24));J('bellows','pack',(.62,1.55,-.10));J('grate','chest',(.113,1.377,.333))
J('bell','pelvis',(.257,.96,.324))
J('hammer','hand-1',HOLD[-1],turn(HAFT,FACE,Z,-Y))
IX={n:i for i,n in enumerate(NAMES)}
GRIP={k:P['hand'+str(k)][1]+A['hand'+str(k)]@(HOLD[k]-S['hand'+str(k)]) for k in(-1,1)}   # where the haft crosses each palm, in the stance
def rest(n,p):
    """A point of the sculpt that belongs to joint n, in the stance."""
    return (np.asarray(p,float)-S[n])@A[n].T+P[n][1]

PLAIN=[]
@functools.cache
def _page():return subprocess.run(['git','show','f318564a:public/actors/infernal/hellsmith.webp'],cwd=ROOT,check=True,capture_output=True).stdout
def page():
    """the texture as it came; skin.py adds pieces below it"""
    return io.BytesIO(_page())
def build(painted=True):
    d=json.loads((ROOT/'build/infernal/hellsmith.json').read_text());old=[j[0] for j in d['joints']]
    p=np.reshape(d['p'],(-1,3));f=np.reshape(d['idx'],(-1,3));w=np.zeros((len(p),len(old)))
    for b,q in zip(np.reshape(d['bones'],(-1,4)).T,np.reshape(d['blend'],(-1,4)).T):w[np.arange(len(p)),b.astype(int)]+=q
    p,uv,f,nn,w=mend(p,np.reshape(d['uv'],(-1,2)),f,np.reshape(d['n'],(-1,3)),w,picture=page())
    p,uv,f,nn,w=unsmear(p,uv,f,nn,w,picture=page())
    x,y,z=p.T;O={k:w[:,i].copy() for i,k in enumerate(old)};W=np.zeros((len(p),len(NAMES)))
    def give(k,q):W[:,IX[k]]+=q
    # the left horn had been taken for a piece of the pack, and the apron for a piece of the bell
    horn=(x<.52)&(y>1.795)&(x>.2)&(z>-.14);O['head']+=O['pack']*horn;O['pack']*=~horn
    loose=O['bell']<.5;O['base']+=O['bell']*loose;O['bell']*=~loose
    b=S['pelvis'];q=(p-b)@A['pelvis'].T;px,pz=q[:,0],q[:,2];c=(p-S['chest'])@A['chest'].T;cx=c[:,0]
    near=[(np.hypot(px-a*1.15,pz-e*1.1)+1e-2)**-3 for _,a,e in SK];tot=sum(near)
    def torso(q):
        lo=ss(.86,.70,y);a=ss(.94,1.08,y);u=ss(1.06,1.28,y);n=ss(1.44,1.56,y)*(np.abs(cx)<.26)
        for (nm,_,_),k in zip(SK,near):give('skirt'+nm,q*lo*k/tot)
        give('pelvis',q*(1-lo)*(1-a));give('spine',q*a*(1-u));q=q*u;give('neck',q*n);q=q*(1-n);j=ss(.14,.34,np.abs(cx))*ss(1.12,1.32,y)*.7
        give('clav1',q*j*(cx>0));give('clav-1',q*j*(cx<0));give('chest',q*(1-j))
    torso(O['base']+O['chest'])
    k=ss(1.54,1.68,y);g=ss(1.49,1.60,y);give('head',O['head']*k);give('neck',O['head']*(1-k)*g);give('chest',O['head']*(1-k)*(1-g))   # the ends of his braids are one with the grate
    for s in(-1,1):
        t=str(s);hp,kn,an=(np.array(q) for q in LEG[s]);leg=O['hip'+t]+O['knee'+t];u=nrm(kn-hp);r=np.linalg.norm(np.cross(p-hp,u),axis=1)
        inside=ss(.235,.205,r)*ss(.70,.62,y) if s<0 else ss(.23,.20,np.hypot(x-.40,z+.06))*ss(.66,.58,y)
        inside=1.*(inside>.5)
        if s<0:inside=np.maximum(inside,(x>-.75)&(x<-.17)&(y>.42)&(y<.615)&(z>.27)&(O['base']<.55))      # the anvil on his knee
        cloth=O['hip'+t]*(1-inside);torso(cloth);leg-=cloth
        up=ss(kn[1]-.09,kn[1]+.09,y);give('hip'+t,leg*up);leg*=1-up
        a=ss(.20,.10,y);give('knee'+t,leg*(1-a));ft=leg*a+O['ankle'+t]*ss(.24,.13,y);give('knee'+t,O['ankle'+t]*(1-ss(.24,.13,y)))
        g=ss(.10,.24,(p-an)@(Ry(TOES[s])@Z));give('foot'+t,ft*(1-g));give('toe'+t,ft*g)
        give('arm'+t,O['arm'+t]);give('elbow'+t,O['elbow'+t])
    give('hand1',O['wrist1'])
    # the hammer out of the right fist
    v=p-BUTT;l=v@HAFT;r=np.linalg.norm(v-np.outer(l,HAFT),axis=1)
    ham=((O['wrist-1']>.5)|(l>.55)&(z>.20)&(r<.45))&(((l<.11)&(r<.10))|((l<.20)&(r<.073))|(l>.50)|((l>.40)&(r<.078)))&(x<-.4)&(y>.85)
    stray=(l>.5)&~ham;give('hand-1',O['wrist-1']*~stray);give('arm-1',O['wrist-1']*stray)
    # pack and the bellows before it
    k=1.*(O['pack']>.5);W[k>0]=0;O['pack']=k
    k=1.*(O['bell']>.5);W[k>0]=0;O['bell']=k
    q=(p-S['pack'])@A['chest'].T;bel=(O['pack']>.5)&(z>-.14)&(x>.50)&(y<1.70);give('bellows',O['pack']*bel);give('pack',O['pack']*~bel)
    give('grate',O['grate']);give('bell',O['bell'])
    # things the sculpt has grown together and that move apart are cut: a triangle between two of them goes with one of them
    kind={'pack':1,'bellows':1,'bell':2,'hammer':3};lead=W.argmax(1)
    for n in NAMES:
        if n[:3] in('hip','kne','foo','toe'):kind[n]=4+(n[-2]=='-')
        if n[:3] in('elb','han'):kind[n]=6+(n[-2]=='-')
        if n[:3]=='arm':kind[n]=8+(n[-2]=='-')
    kd=np.array([kind.get(n,0) for n in NAMES]);g=kd[lead];g[ham]=3
    # nor is one drawn along by the other: the hem by the glove that lies on it
    W[np.isin(g,(0,4,5))[:,None]&np.isin(kd,(6,7))[None]]=0;W[np.isin(g,(6,7))[:,None]&np.isin(kd,(0,4,5))[None]]=0;W[(g==0)[:,None]&np.isin(kd,(8,9))[None]&(y<1.05)[:,None]]=0
    ok=lambda a,b:a==b or {a,b} in({0,8},{0,9},{6,8},{7,9},{3,7})
    p0,uv0,f0,g0=p,uv,f,g
    P_,U_,N_,W_=[],[],[],[];SRC,GRP=[],[];n=len(p);f=f.copy();stay=np.ones(len(f),bool);no=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]]);no/=np.maximum(np.linalg.norm(no,axis=1,keepdims=True),1e-12)
    pos=np.unique(p.round(5),axis=0,return_inverse=True)[1].ravel();whole=np.array([ok(a,b) and ok(b,c) and ok(a,c) for a,b,c in g[f]]);flat=np.zeros((pos.max()+1,3))
    for j in range(3):np.add.at(flat,pos[f[whole][:,j]],no[whole])
    flat/=np.maximum(np.linalg.norm(flat,axis=1,keepdims=True),1e-9)
    for i,t in enumerate(f):
        a=g[t]
        if ok(a[0],a[1]) and ok(a[1],a[2]) and ok(a[0],a[2]):continue
        c=[sum(ok(a[j],b) for b in a) for j in range(3)];m=int(np.argmax([c[j]*10+(a[j]==0) for j in range(3)]))
        # what does not lie in the skin it goes with would stick out of it
        own=[flat[pos[t[j]]]@no[i] for j in range(3) if ok(a[m],a[j])];stay[i]=a[m] not in(1,2) and np.mean(own)>(.25 if a[m] in(6,8) else .6)
        for j in range(3):
            if not ok(a[m],a[j]):P_.append(p[t[j]]);U_.append(uv[t[j]]);N_.append(nn[t[j]]);W_.append(W[t[m]]);SRC.append(t[j]);GRP.append(a[m]);f[i,j]=n;n+=1
    print('cut apart:',len(P_),'corners,',(~stay).sum(),'triangles left out');new_=(f>=len(p0)).any(1)
    for _ in range(4):                                              # and no single teeth along the edges
        at_=np.r_[pos,pos[SRC]] if len(SRC) else pos;gk=np.r_[g,np.array(GRP,int)];k=at_[f]*16+gk[f];e=np.sort(np.stack([k[:,[0,1]],k[:,[1,2]],k[:,[2,0]]],1),2);key=e[...,0]*10**7+e[...,1];_,inv,ct=np.unique(key[stay],return_inverse=True,return_counts=True);lone=np.zeros((len(f),3),int);lone[stay]=ct[inv.reshape(-1,3)]==1;stay&=~(new_&(lone.sum(1)>=2)&~np.isin(gk[f[:,0]],(6,8)))
    # nor crumbs that the cuts have broken off
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    def lumps(k):_,k=np.unique(k,return_inverse=True);k=k.reshape(-1,3);n_=k.max()+1;return connected_components(coo_matrix((np.ones(2*len(k)),(k[:,:2].ravel('F'),k[:,1:].ravel('F'))),(n_,n_)))[1][k[:,0]]
    ks=k[stay];a=lumps(ks);b=lumps(at_[f[stay]]);crumb=(np.bincount(a)[a]<16)&(np.bincount(b)[b]>60);stay[np.flatnonzero(stay)[crumb]]=False
    print((~stay).sum(),'after the edges,',crumb.sum(),'of them crumbs');f=f[stay]
    p=np.r_[p,P_];uv=np.r_[uv,U_];nn=np.r_[nn,N_];W=np.r_[W,W_];ham=np.r_[ham,np.zeros(len(P_),bool)]
    W[ham]=0;W[ham,IX['hammer']]=1
    # where fist and haft meet they are cut apart, and the haft goes on through the fist
    side=ham[f];cut=side.any(1)&~side.all(1);f=f.copy();pp=[p];uu=[uv];nn_=[nn];ww=[W];n=len(p)
    for i in np.flatnonzero(cut):
        for j in range(3):
            if ham[f[i,j]]:
                q=np.zeros(len(NAMES));q[IX['hand-1']]=1;pp.append(p[f[i,j]][None]);uu.append(uv[f[i,j]][None]);nn_.append(nn[f[i,j]][None]);ww.append(q[None]);f[i,j]=n;n+=1
    F=[f];v=p-BUTT;l=v@HAFT;tri=np.flatnonzero(ham[f[:len(f)].clip(0,len(p)-1)].all(1)&(f<len(p)).all(1));e1=-np.cross(HAFT,FACE);m=10;hs=np.linspace(.09,.52,10)
    def skin(th,h):
        """texture of the haft below the fist, at this side of it"""
        o=BUTT+HAFT*h;dr=np.cos(th)*FACE+np.sin(th)*e1;best=None
        for i in tri:
            a,b,c=p[f[i]];nn3=np.cross(b-a,c-a);de=nn3@dr
            if abs(de)<1e-12:continue
            t=nn3@(a-o)/de;h_=o+dr*t
            if not .03<t<.1:continue
            B=np.linalg.lstsq(np.stack([b-a,c-a],1),h_-a,rcond=None)[0]
            if B.min()>-.03 and B.sum()<1.03 and(best is None or t>best[0]):best=(t,i,a,np.linalg.pinv(np.stack([b-a,c-a],1)))
        return best
    for i in range(m):
        th=2*np.pi*(i+.5)/m;hit=next((h for h in(skin(th+d_,g) for d_ in(0,.15,-.15) for g in(.075,.09,.06,.11,.04)) if h),None)
        for j in range(len(hs)-1):
            g=[(i,hs[j]),(i+1,hs[j]),(i+1,hs[j+1]),(i,hs[j+1])];q=np.array([BUTT+HAFT*h+.056*(np.cos(2*np.pi*a/m)*FACE+np.sin(2*np.pi*a/m)*e1) for a,h in g]);no=np.array([np.cos(2*np.pi*a/m)*FACE+np.sin(2*np.pi*a/m)*e1 for a,_ in g])
            _,ti,a,I=hit;s=(q-q.mean(0))*.85@I.T+np.array([1/3,1/3]);U=uv[f[ti]];pp.append(q);nn_.append(no);uu.append(U[0]+s[:,:1]*(U[1]-U[0])+s[:,1:]*(U[2]-U[0]));o=np.zeros((4,len(NAMES)));o[:,IX['hammer']]=1;ww.append(o);F.append(np.array([[n,n+1,n+2],[n,n+2,n+3]]));n+=4
    # what the cuts would lay open is closed from within: thighs under the apron, the left arm, the trunk
    from PIL import Image
    shade=np.asarray(Image.open(page()).convert('L'),float)
    big=np.linalg.norm(np.cross(p0[f0[:,1]]-p0[f0[:,0]],p0[f0[:,2]]-p0[f0[:,0]]),axis=1);mid=p0[f0].mean(1)
    def skin_at(at,kd_,r=.16,pc=35):
        c=np.flatnonzero((g0[f0]==kd_).all(1)&(np.linalg.norm(mid-at,axis=1)<r));c=c[big[c]>np.percentile(big[c],70)];q=np.clip(uv0[f0[c]].mean(1)*1024,0,1023).astype(int);l=shade[q[:,1],q[:,0]]
        return uv0[f0[c[np.abs(l-np.percentile(l,pc)).argmin()]]]
    tint=np.asarray(Image.open(page()).convert('RGB'),float);t2=tint.shape[0]/1024
    def plain(rgb,size=56,spread=11.):
        """a square of the picture that is one even material of this colour, with its grain"""
        a=int(size*t2);best=None
        for y in range(0,tint.shape[0]-a,a//4):
            for x in range(0,tint.shape[1]-a,a//4):
                q=tint[y:y+a,x:x+a];g=q.mean(2);s4=[g[i*a//4:(i+1)*a//4,j*a//4:(j+1)*a//4].mean() for i in range(4) for j in range(4)]
                c=4*np.abs(q.mean((0,1))-rgb).mean()+3*np.std(s4)+1.5*abs(g.std()-spread)+.4*(np.percentile(g,99.5)-np.percentile(g,.5)-5*spread if np.percentile(g,99.5)-np.percentile(g,.5)>5*spread else 0)
                if best is None or c<best[0]:best=(c,x,y,q.mean((0,1)))
        _,x,y,m_=best;print('plain',rgb,'->',x,y,m_.round(),'at',round(best[0],1));e_=a*.06;return np.array([x+e_,y+e_])/tint.shape[0],(a-2*e_)/tint.shape[0]
    def lay(P_,st):
        """places on such a square, for places on a surface: to and fro, so that it has no seam"""
        st=np.asarray(st,float)%2;return P_[0]+np.where(st>1,2-st,st)*P_[1]
    LEATHER=plain((74,46,38));STEEL=plain((158,138,136),24);SKIN=plain((140,42,32),32)
    def core(joint,a,b,e1,e2,rows,m,U,off=0.):
        nonlocal n
        u=np.asarray(b,float)-a;rows=[(rows[0][0],.01)]+rows+[(rows[-1][0],.01)]
        for i in range(m):
            for (h0,r0),(h1,r1) in zip(rows,rows[1:]):
                a0,a1=2*np.pi*(i+off)/m,2*np.pi*(i+1+off)/m;no=np.array([np.cos(t)*e1+np.sin(t)*e2 for t in(a0,a1,a1,a0)]);q=np.array([a+u*h for h in(h0,h0,h1,h1)])+no*np.array([r0,r0,r1,r1])[:,None]
                k=np.array([[.30,.30],[.36,.30],[.36,.36],[.30,.36]]);o=np.zeros((4,len(NAMES)));o[:,IX[joint]]=1;pp.append(q);nn_.append(no/np.linalg.norm(no,axis=1,keepdims=True));uu.append(lay(U,(q-a)@np.stack([u*3.6,(e1+e2)*0],1)+np.array([[0,2*round(11.3*np.linalg.norm(e1))*(i+d)/m] for d in(0,1,1,0)])/1.) );ww.append(o)
                x_=np.cross(q[1]-q[0],q[2]-q[0]) if r1>.02 else np.cross(q[1]-q[0],q[3]-q[0]);out=no[0]+u*(1. if r1<.02 else -1. if r0<.02 else 0.)*5;t=np.array([[n,n+1,n+2],[n,n+2,n+3]]);F.append(t if x_@out>0 else t[:,::-1]);n+=4
    TR=LEATHER
    for s in(-1,1):
        hp,kn,_=(np.array(q) for q in LEG[s]);u=nrm(kn-hp);e1=nrm(np.cross(u,X));core('hip'+str(s),hp,kn,e1*.152,np.cross(u,e1)*.152,[(-.02,.5),(.06,.92),(.30,1.),(.62,1.02),(.95,.92),(1.12,.6)],10,TR)
        an=np.array(LEG[s][2],float);u=nrm(an-kn);e1=nrm(np.cross(u,X));core('knee'+str(s),kn,an,e1*.13,np.cross(u,e1)*.13,[(-.32,.5),(-.2,.85),(.05,1.),(.35,.95),(.6,.7)],10,TR)
    # his left upper arm had grown together with the pack: it is the right one over again, mirrored
    pa,ua,Wa=np.concatenate(pp),np.concatenate(uu),np.concatenate(ww);lead0=Wa.argmax(1);tone=np.asarray(Image.open(page()).convert('RGB'),float);tc=np.clip(ua[f].mean(1)*1024,0,1023).astype(int);tc=tone[tc[:,1],tc[:,0]];red=(tc[:,0]>1.75*tc[:,1])&(tc[:,0]>45);rosy=(tc[:,0]>1.42*tc[:,1])&(tc[:,2]>.62*tc[:,1])&(tc[:,0]>40)
    RA_=[IX[k] for k in('clav-1','arm-1','elbow-1')];LA_=[IX[k] for k in('clav1','arm1','elbow1')];near=np.unique(pa.round(5),axis=0,return_inverse=True)[1].ravel();el,ha=(np.array(q,float) for q in ARM[-1][1:]);far_=((pa[f].mean(1)-el)@(ha-el))/((ha-el)@(ha-el))
    take=np.flatnonzero(np.isin(lead0[f],RA_[1:]).all(1)&(far_<.3));a_=lumps(near[f[take]]);print('lumps',np.sort(np.bincount(a_))[::-1][:6]);take=take[np.bincount(a_)[a_]>=40]
    vs,fi=np.unique(f[take],return_inverse=True);w_=Wa[vs][:,RA_];w_/=w_.sum(1,keepdims=True)
    q=sum(w_[:,i:i+1]*rest(NAMES[k],pa[vs]) for i,k in enumerate(RA_));l_=[(P[NAMES[a]][1],P[NAMES[b]][1]) for a,b in zip(RA_,LA_)];q=sum(w_[:,i:i+1]*(a_[1]+(q-a_[0])*[-1,1,1]) for i,a_ in enumerate(l_))
    M_=np.einsum('vi,ijk->vjk',w_,np.array([A[NAMES[k]] for k in LA_]));t_=sum(w_[:,i:i+1]*(P[NAMES[k]][1]-A[NAMES[k]]@S[NAMES[k]]) for i,k in enumerate(LA_));new=np.linalg.solve(M_,(q-t_)[...,None])[...,0]
    o=np.zeros((len(vs),len(NAMES)));o[:,LA_]=w_;mf=fi.reshape(-1,3)[:,::-1];no=np.zeros_like(new);c_=np.cross(new[mf[:,1]]-new[mf[:,0]],new[mf[:,2]]-new[mf[:,0]])
    ps=np.unique(new.round(5),axis=0,return_inverse=True)[1].ravel();ac=np.zeros((ps.max()+1,3))
    for j in range(3):np.add.at(ac,ps[mf[:,j]],c_)
    no=ac[ps];no/=np.maximum(np.linalg.norm(no,axis=1,keepdims=True),1e-9);print('mirrored arm:',len(mf),'triangles')
    gone=np.isin(lead0[f],[IX['arm1']]).any(1)&~(red|rosy);sh,el,ha=(np.array(q,float) for q in ARM[1]);mc=pa[f].mean(1)
    def off_(a_,b_):h=np.clip((mc-a_)@(b_-a_)/((b_-a_)@(b_-a_)),0,1)[:,None];return np.linalg.norm(mc-a_-h*(b_-a_),axis=1)
    arm=np.isin(lead0[f],[IX['arm1'],IX['elbow1']]);fore=mc[:,2]>np.interp(mc[:,1],[el[1],sh[1]],[el[2],sh[2]])-.03;gone|=fore&np.isin(lead0[f],[IX['arm1']]).any(1);gone|=fore&arm.any(1)&~np.isin(lead0[f],[IX[k] for k in('arm1','elbow1','hand1','clav1','chest')]).all(1);print('arm radius',np.percentile(np.minimum(off_(sh,el),off_(el,ha))[arm.all(1)&~gone],[10,50,75,90,97]).round(3))
    gone|=fore&arm.any(1)&((np.minimum(off_(sh,el),off_(el,ha))>.175)|(smear(pa,ua,f)[0]<.2)&(np.linalg.norm(np.cross(pa[f[:,1]]-pa[f[:,0]],pa[f[:,2]]-pa[f[:,0]]),axis=1)>4e-4));pl=np.unique(pa.round(5),axis=0,return_inverse=True)[1].ravel();was=lumps(pl[f])
    for low in(50,50):keep=np.flatnonzero(~gone);a_=lumps(pl[f[keep]]);small=np.bincount(a_)[a_];gone[keep[(small<low)&(np.bincount(was)[was[keep]]>small)]]=True
    F[0]=f[~gone]
    pp.append(new-no*.012);uu.append(ua[vs]);nn_.append(no);ww.append(o);F.append(mf+n);n+=len(new)
    a,e,_=(np.array(q) for q in ARM[1]);u=nrm(e-a);e1=nrm(np.cross(u,Z));core('arm1',a,e,e1*.1,np.cross(u,e1)*.1,[(-.4,.5),(-.2,.95),(.2,1.),(.5,.8)],10,SKIN)
    h_=np.array(ARM[1][2],float);u=nrm(h_-e);e1=nrm(np.cross(u,Z));core('elbow1',e,h_,e1*.092,np.cross(u,e1)*.092,[(.1,.8),(.25,1.),(.75,1.),(1.,.9)],10,LEATHER)
    # the apron is open where his left glove lay on it: a piece of leather is let in, and goes with the leather beside it
    own=np.flatnonzero(np.isin(W.argmax(1),[i for i,k in enumerate(NAMES) if k[:5]=='skirt' or k in('pelvis','spine')])&(p[:,0]>.1)&(p[:,2]>.0));Us=skin_at(np.array([.12,.85,.30]),0,.2,40)
    AN=np.radians([21,28,35,42,49,56]);HY=[.60,.66,.72,.78,.84,.90,.96];RA=np.array([[.345,.36,.375,.39,.41,.435],[.34,.355,.37,.385,.405,.43],[.34,.35,.365,.385,.40,.42],[.335,.35,.36,.375,.39,.405],[.355,.36,.36,.36,.365,.38],[.37,.37,.365,.355,.355,.365],[.38,.38,.375,.375,.38,.385]])-.012
    sheet=np.array([[[.04+r*np.sin(t),y,-.03+r*np.cos(t)] for t,r in zip(AN,R_)] for y,R_ in zip(HY,RA)]);dn=np.zeros_like(sheet);dn[...,0]=np.sin(AN);dn[...,2]=np.cos(AN)
    ds=((sheet[:,:,None]-p[own])**2).sum(-1);nb=np.argsort(ds,-1)[...,:6];kw=1/(np.take_along_axis(ds,nb,-1)+1e-4);sw=(W[own[nb]]*kw[...,None]).sum(2)/kw.sum(-1)[...,None]
    for i in range(len(HY)-1):
        for j in range(len(AN)-1):
            c=[(i,j),(i,j+1),(i+1,j+1),(i+1,j)];g=np.array([[(j+b)/5,(i+a)/6] for a,b in((0,0),(0,1),(1,1),(1,0))])*.42+.05;pp.append(np.array([sheet[q] for q in c]));nn_.append(np.array([dn[q] for q in c]));ww.append(np.array([sw[q] for q in c]));uu.append(lay(LEATHER,g*3));F.append(np.array([[n,n+1,n+2],[n,n+2,n+3]]));n+=4
    def let_in(AN,HY,back=.012):
        """a sheet that carries the leather on over a hole, as far out as the leather around it"""
        nonlocal n
        an=np.degrees(np.arctan2(p[own,0]-.04,p[own,2]+.03));rr=np.hypot(p[own,0]-.04,p[own,2]+.03);G=np.array([[[a,y] for a in AN] for y in HY],float);d=((G[:,:,None,0]-an)/57*.5)**2+(G[:,:,None,1]-p[own,1])**2;k=1/(d+3e-4)**2*(rr>.3);R=(k*rr).sum(-1)/k.sum(-1)
        near_=d<.05**2;R=np.where((near_&(rr>.3)).any(-1),np.maximum(R,np.where(near_,rr,0).max(-1)-.02),R)-back;t=np.radians(G[...,0]);sh=np.stack([.04+R*np.sin(t),G[...,1],-.03+R*np.cos(t)],-1);no=np.stack([np.sin(t),0*t,np.cos(t)],-1)
        ds=((sh[:,:,None]-p[own])**2).sum(-1);nb=np.argsort(ds,-1)[...,:6];kw=1/(np.take_along_axis(ds,nb,-1)+1e-4);sw=(W[own[nb]]*kw[...,None]).sum(2)/kw.sum(-1)[...,None]
        for i in range(len(HY)-1):
            for j in range(len(AN)-1):
                c=[(i,j),(i,j+1),(i+1,j+1),(i+1,j)];pp.append(np.array([sh[q] for q in c]));nn_.append(np.array([no[q] for q in c]));ww.append(np.array([sw[q] for q in c]));uu.append(lay(LEATHER,[[np.radians(AN[b])*.5*3.6,HY[a]*3.6] for a,b in c]));F.append(np.array([[n,n+1,n+2],[n,n+2,n+3]]));n+=4
    let_in([54,60,66,72,78,84],[.50,.55,.60,.65,.70,.75])
    core('chest',np.array([0,1.02,-.03]),np.array([0,1.50,-.01]),_c@X*.32,_c@Z*.25,[(0,1.),(.5,1.),(.8,.92),(1.,.7)],14,LEATHER)
    p,uv,nn,W,f=(np.concatenate(q) for q in(pp,uu,nn_,ww,F))
    lead0=W.argmax(1);t=p[f];mid_=t.mean(1);no=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]);ar=np.linalg.norm(no,axis=1)/2;no/=np.maximum(ar[:,None]*2,1e-12);see=np.stack([tint[tuple((np.einsum('i,nij->nj',w_,uv[f])*tint.shape[0]).clip(0,tint.shape[0]-1).astype(int).T[::-1])] for w_ in((.34,.33,.33),(.8,.1,.1),(.1,.8,.1),(.1,.1,.8),(.45,.45,.1),(.45,.1,.45),(.1,.45,.45))]);c_=see.mean(0);sd=see.mean(2).std(0)
    head=(lead0[f]==IX['hammer']).all(1)&(mid_[:,0]<-.93)&(mid_[:,1]>1.5)&(ar>.0003);steel=head&((no[:,0]<-.6)|(no[:,1]<-.6)|(no[:,2]<.5)&(c_[:,0]>1.45*c_[:,2])|(no[:,1]>.6)&(sd>26))
    ang=np.degrees(np.arctan2(mid_[:,0]-.04,mid_[:,2]+.03));rad=np.hypot(mid_[:,0]-.04,mid_[:,2]+.03);sk=np.isin(lead0[f],[i for i,k in enumerate(NAMES) if k[:5]=='skirt' or k=='pelvis']).all(1);hide=sk&(ang>36)&(ang<96)&(mid_[:,1]>.5)&(mid_[:,1]<.80)&(rad>.3)&(ar>.0004)&((c_[:,0]>92)|(sd>20))
    for sel,mat,sc in((steel,STEEL,7.),(hide,LEATHER,3.6)):
        sel=np.flatnonzero(sel);PLAIN.extend(sel);print('painted plain:',len(sel));q=t[sel];ax=np.abs(no[sel]).argmax(1);st=np.stack([np.where((ax==0)[:,None],q[...,2],q[...,0]),np.where((ax==1)[:,None],q[...,2],q[...,1])],-1)*sc
        st-=2*np.floor(st.min(1,keepdims=True)/2);m_=len(p);p=np.r_[p,q.reshape(-1,3)];nn=np.r_[nn,nn[f[sel]].reshape(-1,3)];W=np.r_[W,W[f[sel]].reshape(-1,len(NAMES))];uv=np.r_[uv,lay(mat,st.reshape(-1,2))];f=f.copy();f[sel]=np.arange(m_,m_+3*len(sel)).reshape(-1,3)
    W/=np.maximum(W.sum(1,keepdims=True),1e-9)
    # rough edges between groups are eased along the surface, the hard pieces kept
    o=np.argsort(-W,1)[:,:4];q=np.take_along_axis(W,o,1);q[q<.02]=0;q/=q.sum(1,keepdims=True);o[q==0]=0
    s_=HERE/'skin.npz'
    if painted and s_.exists(): # the triangles that skin.py painted, on their own pieces of the texture
        s_=np.load(s_);uv=uv*[1,s_['scale']];k=s_['tri'];src=f[k].ravel();m_=len(p);f=f.copy();f[k]=np.arange(m_,m_+len(src)).reshape(-1,3);p=np.r_[p,p[src]];nn=np.r_[nn,nn[src]];o=np.r_[o,o[src]];q=np.r_[q,q[src]];uv=np.r_[uv,s_['uv'].reshape(-1,2)]
    return p,uv,f,o,q,nn
_mesh=[]
def cached():
    if not _mesh:_mesh.append(build())
    return _mesh[0]
