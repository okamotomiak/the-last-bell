"""The Hellsmith: mesh parts from the Host's builder, a full skeleton, and weights. Game coordinates: +Y up, +Z ahead, his right is -X."""
import json
import numpy as np
from mesh import load
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
GRIP=np.array([.505,.70,.14])          # where the haft crosses the left palm, axis +Z; mirrored for the right
P={}                                    # joint -> (parent, pivot)
def J(n,par,*p):P[n]=(par,np.array(p,float))
J('pelvis','',0,.87,0);J('spine','pelvis',0,.98,0);J('chest','spine',0,1.2,-.02);J('neck','chest',0,1.47,.04);J('head','neck',0,1.6,.1)
for s in(-1,1):
    t=str(s)
    J('clav'+t,'chest',.14*s,1.42,-.02);J('arm'+t,'clav'+t,.40*s,1.40,0);J('elbow'+t,'arm'+t,.541*s,1.063,.025);J('hand'+t,'elbow'+t,.575*s,.815,.12)
    J('fingers'+t,'hand'+t,.605*s,.715,.14);J('tips'+t,'fingers'+t,.585*s,.645,.14);J('thumb'+t,'hand'+t,.53*s,.79,.21)
    J('hip'+t,'pelvis',.2156*s,.872,0);J('knee'+t,'hip'+t,.2552*s,.478,.03);J('foot'+t,'knee'+t,.27*s,.115,.01);J('toe'+t,'foot'+t,.275*s,.045,.15)
SK=[('F-1',-.17,.31),('F1',.17,.31),('S-1',-.385,.05),('S1',.385,.05),('B-1',-.17,-.2),('B1',.17,-.2)]
for n,x,z in SK:J('skirt'+n,'pelvis',x,.845,z)
J('pack','chest',.16,1.02,-.27);J('bellows','pack',.16,1.35,-.27);J('grate','chest',0,1.381,.284)
for s in(-1,1):
    t=str(s);J('braid'+t,'head',.098*s,1.623,.285);J('ring'+t,'braid'+t,.135*s,1.49,.315)
J('hammer','hand-1',-GRIP[0],GRIP[1],GRIP[2])
NAMES=list(P);IX={n:i for i,n in enumerate(NAMES)}

def build():
    ns,_=load();g=ns                       # the old mesh; the pieces that stay are taken from it by range
    def arr():
        vs=np.array(g['vs'],float);return np.stack([vs[:,0],vs[:,2],-vs[:,1]],1),np.array(g['uv'],float)
    v0,uv0=arr();ids=np.array(g['ids']);sec=np.array(g['second']);mix=np.array(g['mix']);f0=[tuple(q) for q in g['fs']];old=list(g['rig'])
    V=[];UV=[];FS=[];W=[];n=[0]
    def add(a,b,w,move=None):
        """Keep old vertices a..b. w: dict joint->weights array, or a joint name."""
        p=v0[a:b].copy()
        if move is not None:p=move(p)
        m=np.zeros((b-a,len(NAMES)))
        if isinstance(w,str):m[:,IX[w]]=1
        else:
            for k,q in w.items():m[:,IX[k]]+=q
        V.append(p);UV.append(uv0[a:b]);W.append(m);FS.extend(tuple(i-a+n[0] for i in q) for q in f0 if a<=q[0]<b);n[0]+=b-a
    def new(fn,joint):
        """Make a part with the builder's own shapes. joint: a name, or a function of the points giving weights."""
        a=len(g['vs']);k=len(g['fs']);fn();vs=np.array(g['vs'][a:],float);p=np.stack([vs[:,0],vs[:,2],-vs[:,1]],1);m=np.zeros((len(p),len(NAMES)))
        if isinstance(joint,str):m[:,IX[joint]]=1
        else:
            for q,w in joint(p).items():m[:,IX[q]]+=w
        V.append(p);UV.append(np.array(g['uv'][a:],float));W.append(m);FS.extend(tuple(i-a+n[0] for i in q) for q in g['fs'][k:]);n[0]+=len(p)
    # --- the body, from the troll's sculpt
    p=v0[:15906];x,y,z=p.T;o=np.zeros((len(p),len(old)));r=np.arange(len(p));o[r,ids[:15906]]+=1-mix[:15906];o[r,sec[:15906]]+=mix[:15906]
    O={k:o[:,i] for i,k in enumerate(old)};w={}
    def give(k,q):w[k]=w.get(k,0)+q
    def torso(q,y,x=0,z=0):
        a=ss(.9,1.08,y);b=ss(1.08,1.32,y);c=ss(1.46,1.58,y)*(np.abs(x)<.24)
        give('pelvis',q*(1-a));give('spine',q*a*(1-b));q=q*b;give('neck',q*c);q=q*(1-c)
        for s in(-1,1):
            k=ss(.16,.36,x*s)*ss(1.18,1.36,y)*.75;give('clav'+str(s),q*k)
        give('chest',q*(1-ss(.16,.36,np.abs(x))*ss(1.18,1.36,y)*.75))
    torso(O['base']+O['chest'],y,x,z)
    for s in(-1,1):
        t=str(s);X=x*s;arm=O['arm'+t];fore=O['elbow'+t]
        give('arm'+t,arm)
        h=ss(.87,.78,y);give('elbow'+t,fore*(1-h));q=fore*h
        th=ss(.525,.50,X)*(y>.66)*(z>.14)*ss(.80,.76,y);th=np.maximum(th,(X<.50)*(y>.695)*(z>.12)*1.)
        give('thumb'+t,q*th);q=q*(1-th);k=ss(.735,.70,y);tip=ss(.69,.625,y+.12*(X-.585)-.03*ss(.17,.22,z))
        give('hand'+t,q*(1-k));give('fingers'+t,q*k*(1-tip));give('tips'+t,q*k*tip)
        kn=O['knee'+t];hp=O['hip'+t]
        # the hide strips hang from the belt; the leg under them is his own
        rad=np.hypot(x-.235*s,z-.02);flap=np.clip(ss(.165,.215,rad)*ss(.46,.56,y),0,1)*hp
        give('hip'+t,hp-flap)
        near=[(np.hypot(x-a,z-b)+1e-3)**-3 for _,a,b in SK];tot=sum(near)
        up=ss(.88,.80,y)
        for (nm,_,_),q in zip(SK,near):give('skirt'+nm,flap*up*q/tot)
        give('pelvis',flap*(1-up))
        a=ss(.17,.09,y);toe=ss(.13,.19,z)*a
        give('knee'+t,kn*(1-a));give('foot'+t,kn*(a-toe));give('toe'+t,kn*toe)
    # his right hand is shut for good: the same curl the left one is given when it takes the haft
    curl=np.zeros((len(p),len(NAMES)))
    for k,q in w.items():curl[:,IX[k]]=q
    Mt=hand_shape(-1,1.);P4=np.c_[p,np.ones(len(p))];rr=p.copy()
    for k in('fingers-1','tips-1','thumb-1'):
        rr+=curl[:,IX[k]][:,None]*((P4@Mt[k].T)[:,:3]-p)
    v0[:15906]=rr
    for k in('fingers-1','tips-1','thumb-1'):w['hand-1']=w['hand-1']+w.pop(k)
    add(0,15906,w)
    # --- greaves and iron shoes, one leg after the other
    a=15906
    for s in(-1,1):
        t=str(s)
        def leg(q):
            k=ss(.17,.09,q[:,1]);return {'knee'+t:1-k,'foot'+t:k}
        add(a,a+40,leg(v0[a:a+40]));add(a+40,a+62,'knee'+t);q=v0[a+62:a+122];k=ss(.13,.24,q[:,2]);add(a+62,a+122,{'foot'+t:1-k,'toe'+t:k});add(a+122,a+182,'knee'+t);a+=182
    # --- apron, belt, straps, belly
    def cloth(q):
        X,Y,Z=q.T;up=ss(.80,.90,Y);d=[(np.hypot(X-a,Z-b)+1e-3)**-2.5 for _,a,b in SK];tot=sum(d);out={}
        for (nm,_,_),k in zip(SK,d):out['skirt'+nm]=(1-up)*k/tot
        a=ss(.92,1.1,Y);b=ss(1.08,1.32,Y);out['pelvis']=up*(1-a);out['spine']=up*a*(1-b);out['chest']=up*a*b;return out
    g['bone']=0
    def apron():
        g['sweep'](g['hide'],[(0,.477,.066,.395,.272),(0,.58,.056,.38,.262),(0,.69,.041,.361,.255),(0,.79,.045,.37,.28),(0,.87,.05,.378,.3),(0,.95,.054,.385,.315),(0,1.07,.04,.385,.318),(0,1.19,.02,.37,.318),(0,1.311,0,.348,.314)],16)
    new(apron,cloth)
    add(16552,16618,'pelvis')
    a=16618
    for s in(-1,1):
        add(a,a+16,'chest');add(a+16,a+38,'elbow'+str(s));a+=38
    def belly(q):
        a=ss(.86,1.06,q[:,1]);b=ss(1.1,1.34,q[:,1]);return {'pelvis':1-a,'spine':a*(1-b),'chest':a*b}
    add(16694,16754,belly(v0[16694:16754]));add(16754,16778,'chest');add(16778,16922,'grate')
    # --- bellows on his back: the folds close as the top board comes down
    k=(v0[16922:17066,1]-1.0)/.68;add(16922,17066,{'pack':1-k,'bellows':k})
    add(17066,17090,'pack');add(17090,17114,'bellows');add(17114,17130,'pack')
    add(17130,17170,'knee1')
    # --- the hammer, laid across the fist, with haft enough for two hands
    G=GRIP*[-1,1,1]
    def turn(q):
        X,Y,Z=(q-[-.556,.736,.16]).T;return np.stack([X,-Z,Y],1)+G
    def haft():g['pole'](g['oak'],(G[0],G[1],G[2]-.40),(G[0],G[1],G[2]+.64),.036,.04,9);g['ball'](g['iron'],G[0],G[1],G[2]-.40,.052,.052,.04,8)
    new(haft,'hammer');add(17186,17297,'hammer',turn)
    # --- gauntlet over the shut right fist
    def fist():
        x,y,z=G
        g['ball'](g['iron'],x-.105,y+.055,z,.05,.098,.125,8)
        for i in range(4):g['ball'](g['iron'],x-.045,y-.062,z-.088+.058*i,.066,.05,.034,7)
        g['pole'](g['bronze'],(-.578,.80,.10),(-.572,.85,.09),.112,.122,10)
    new(fist,'hand-1')
    # --- head
    def hd(q):
        k=ss(1.50,1.60,q[:,1]);return {'head':k,'neck':1-k}
    add(17297,17585,'head');add(17585,17851,'head')
    a=17851
    for s in(-1,1):
        t=str(s);q=v0[a:a+32];k=ss(1.55,1.45,q[:,1]);add(a,a+32,{'braid'+t:1-k,'ring'+t:k});a+=32
    V=np.concatenate(V);UV=np.concatenate(UV);W=np.concatenate(W);W/=W.sum(1,keepdims=True)
    o=np.argsort(-W,1)[:,:4];q=np.take_along_axis(W,o,1);q[q<.02]=0;q/=q.sum(1,keepdims=True);o[q==0]=0
    F=[(q[0],q[i],q[i+1]) for q in FS for i in range(1,len(q)-1)]
    return V,UV,np.array(F),o,q,FS

def _T(R,p):M=np.eye(4);M[:3,:3]=R;M[:3,3]=p-R@p;return M
def _rz(a):c,s=np.cos(a),np.sin(a);return np.array([[c,-s,0],[s,c,0],[0,0,1.]])
def _ry(a):c,s=np.cos(a),np.sin(a);return np.array([[c,0,s],[0,1,0],[-s,0,c]])
CURL=(1.0,1.25,.55)                      # knuckles, middle joints, thumb, when shut
def hand_shape(s,k,which=None):
    """Rest-space matrices of fingers, tips and thumb of hand s, shut by k."""
    A=_T(_rz(-s*CURL[0]*k),P['fingers'+str(s)][1]);B=A@_T(_rz(-s*CURL[1]*k),P['tips'+str(s)][1]);C=_T(_rz(s*CURL[2]*k)@_ry(0),P['thumb'+str(s)][1])
    return {'fingers'+str(s):A,'tips'+str(s):B,'thumb'+str(s):C}

_mesh=[]
def cached():
    if not _mesh:_mesh.append(build())
    return _mesh[0]
