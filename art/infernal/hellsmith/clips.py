import sys,json,numpy as np
from core import *
from take import *
from model import P,NAMES,rest
HEAD,FACE_=.445,.272                   # from the middle of the right fist to the middle of the hammer, and from there to its face
ANVIL=rest('knee-1',(-.43,.595,.38))
C={}
def clip(fn):C[fn.__name__]=fn;return fn
def bend(R,yaw=0,pitch=0,roll=0):
    """turn a world rotation further, in the body's own heading"""
    return eul(yaw,pitch,roll)@R
def loopT(N):return np.arange(N)/N
def upperbody(t,**k):pass
_g={}
def low(s,joints):
    """Lowest corner of these parts in every frame, by the joint each corner mostly follows."""
    if not _g:
        import model;V,_,_,J,W,_=model.cached();_g['x']=[(n,(V[J[:,0]==i]-model.S[n])@model.A[n].T) for i,n in enumerate(NAMES)]
    return np.min([np.min(s.R[n][:,1]@v.T,1)+s.p[n][:,1] for n,v in _g['x'] if n in joints and len(v)],0)
def ground(t,loop):
    """Lifts ankles, knees and trunk to where the ground holds them."""
    def soft(d):d=np.maximum(d,0);w=np.pad(d,2,mode='wrap' if loop else 'edge');return smooth(np.max([w[i:len(w)-4+i] for i in range(5)],0),1.,loop)
    t['pel']=t['pel'].copy()
    for k in('-1','1'):t['f'+k]=np.broadcast_to(t['f'+k],(t['N'],3)).copy()
    for i in range(5):
        s=solve(t)
        for k in('-1','1'):t['f'+k][:,1]+=soft(-.004-low(s,('foot'+k,'toe'+k)))
        if 'lpos' in t:t['lpos']=np.broadcast_to(t['lpos'],(t['N'],3)).copy();t['lpos'][:,1]+=soft(-.012-low(s,('hand1',)))*(1-t['left'])
        t['pel'][:,1]+=soft(-.012-np.minimum(low(s,('pelvis','spine','chest','hip1','hip-1','head','neck')),low(s,('knee1','knee-1'))+.11*np.clip((.6-s.R['spine'][:,1,1])/.4,0,1)))   # flat on his face the anvil at his knee digs in
def finish(t,loop):
    if 'floor' in t:ground(t,loop)
    s=solve(t);trail(s,t,loop);return s

# ---------------------------------------------------------------- walking
def closing(t,N):
    for k in('Rpel','Rsp','Rch','Rnk','Rhd','f1','f-1','pel','yw1','yw-1','pit1','pit-1','h1','h-1'):
        a=t[k]
        if a.ndim==3:gap=a[0]@pickend(a).T;t[k]=slerp(a,np.einsum('ij,njk->nik',gap,a),np.arange(N)/N)
        else:e=a[-1]+(a[-1]-a[-2]);t[k]=a+(a[0]-e)*(np.arange(N)/N).reshape((-1,)+(1,)*(a.ndim-1))
def pickend(a):return a[-1]@a[-2].T@a[-1]
def plant(t):
    """While a foot bears him it stays where it was put, and it clears the ground on its way."""
    N=t['N'];st=float(t['stride'])
    for k in('f1','f-1'):
        f=np.broadcast_to(t[k],(N,3)).copy();b=np.einsum('nij,j->ni',t['R'+k],[0,-.09,.13])+f;y=b[:,1]-b[:,1].min();v=np.roll(b[:,2],-1)-b[:,2];v=np.where(v>st/2,v-st,np.where(v<-st/2,v+st,v))+st/N
        go=smooth(np.clip((v*N/st-.7)/.6,0,1),.6,True);d=-v*(1-go);d-=d.sum()*go/go.sum();z=np.r_[0,np.cumsum(d)[:-1]];f[:,2]+=z-z.mean();f[:,1]+=smooth(go,1,True)*.025;t[k]=f
def gait(N,reach,drop,lean,sway,bob):
    """A heavy man's walk, CMU 17_08. reach stretches the step, the weight goes from side to side."""
    t=take('17_08',140+np.arange(N)/N*96,loop=True,wide=.235);closing(t,N);h=loopT(N)*2*np.pi
    for k in('f1','f-1'):t[k]=t[k].copy();t[k][:,2]*=reach;t[k][:,1]=.115+(t[k][:,1]-.115)*1.25
    t['stride']*=reach;setfeet(t);plant(t);lead=t['f1'][:,2]-t['f-1'][:,2];lead=smooth(lead/np.abs(lead).max(),.7,True)
    side=smooth(t['pel'][:,0],1,True);roll=side/np.abs(side).max();dip=smooth(np.abs(lead),1.,True)
    t['pel']=np.stack([side*1.6*sway,-drop-bob*dip,smooth(t['pel'][:,2],1,True)],-1)
    I=np.tile(np.eye(3),(N,1,1));m=lambda R,k:slerp(R,I,np.full(N,k))
    t['Rpel']=bend(m(t['Rpel'],.3),-9*lead,4+lean*.3,-4*roll*sway);t['Rsp']=bend(m(t['Rsp'],.3),-1*lead,6+lean*.7,2*roll*sway);t['Rch']=bend(m(t['Rch'],.3),8*lead,8+lean+3*dip,5*roll*sway);t['Rnk']=bend(m(t['Rnk'],.4),3*lead,5+lean*.6,2*roll);t['Rhd']=bend(m(t['Rhd'],.6),1*lead,5+lean*.2-2*dip,1*roll)
    return t,lead,dip
def onshoulder(t,N,bob=0.,k=1.):
    """Hammer over the right shoulder, the head behind it, the fist before his chest."""
    s=solve({k:v for k,v in t.items() if k in('N','pel','Rpel','Rsp','Rch','Rnk','Rhd','f1','f-1','Rf1','Rf-1')});Rc=s.R['chest'];pc=s.p['chest'];ch=P['chest'][1]
    g=np.array([-.49,1.17,.42])-ch+np.outer(np.broadcast_to(bob,(N,)),[0,.05,.02]);t['grip']=pc+np.einsum('nij,nj->ni',Rc,g)
    D=nrm(np.array([-.085,.47,-.50])-np.outer(np.broadcast_to(bob,(N,)),[0,.10,.0]));t['D']=np.einsum('nij,nj->ni',Rc,D);t['slip']=np.full(N,.08)
    t['F']=np.einsum('nij,j->ni',Rc,np.array([.38,-.8,-.42]));t['el-1']=np.einsum('nij,j->ni',Rc,np.array([-.9,-.75,-.1]));return s
def swingarm(t,N,s,amp=1.,out=.12,mid=None):
    a=smooth(t['h1']*t['al'],1,True);m=a.mean(0);a=(m if mid is None else mid)+(a-m)*amp;sh=s.p['arm1'];t['lpos']=sh+a+[out,-.10,.02]
    t['lR']=aim(0,nrm(np.array([.0,-.95,.1])),nrm(a+[0,-.35,.0]),X,np.tile([.95,0,-.35],(N,1)));t['shut']=np.full(N,.6);t['left']=np.zeros(N);t['el1']=np.array([.85,-.1,-.7])
@clip
def walk():
    t,lead,dip=gait(36,1.,.045,0,1.,.02);N=36;s=onshoulder(t,N,.5-dip);swingarm(t,N,s,1.);t['puff']=-.03+.04*dip;return t,dict(loop=True)
@clip
def march():
    """His pace in the field: longer steps from the same walk, more roll and weight in them."""
    t,lead,dip=gait(30,1.42,.085,7,1.15,.055);N=30;s=onshoulder(t,N,.5-dip);swingarm(t,N,s,1.5);t['puff']=-.04+.07*dip;return t,dict(loop=True)
@clip
def flee():
    """A lumbering run (CMU 16_35), the hammer low in his right hand, a look back over the shoulder."""
    N=22;t=take('16_35',2+np.arange(N)/N*46,loop=True,wide=.21);closing(t,N);setfeet(t);h=loopT(N)*2*np.pi;lead=t['f1'][:,2]-t['f-1'][:,2];lead=smooth(lead/np.abs(lead).max(),.7,True);dip=np.abs(lead)
    for k in('f1','f-1'):t[k]=t[k].copy();t[k][:,2]*=.80;t[k][:,1]=.115+(t[k][:,1]-.115)*.72
    t['stride']*=.80;plant(t);t['pel'][:,1]=t['pel'][:,1]*.8-.10;t['pel'][:,0]*=1.5;roll=np.sin(np.arctan2(lead,np.gradient(lead)*3.5))
    t['Rpel']=eul(-9*lead,10,-4*lead);t['Rsp']=eul(0*h,18,0*h);t['Rch']=eul(11*lead,25+4*np.cos(2*h),3*lead);t['Rnk']=eul(-8+4*lead,18,0);t['Rhd']=eul(-16+2*lead,6+3*np.cos(2*h),0)
    s=solve({k:v for k,v in t.items() if k in('N','pel','Rpel','Rsp','Rch','Rnk','Rhd','f1','f-1','Rf1','Rf-1')});swingarm(t,N,s,1.15,.16)
    a=smooth(t['h-1']*t['al'],1,True);m=a.mean(0);t['grip']=s.p['arm-1']+[-.22,-.56,.16]+(a-m)*[.3,.5,.75];t['D']=nrm(np.stack([-.18+0*h,.10-.25*(a-m)[:,2],1.+0*h],-1));t['F']=-Y;t['el-1']=np.array([-.8,.0,-.8]);t['shut']=np.full(N,.9);t['puff']=.05*np.cos(2*h)-.05
    return t,dict(loop=True)

# ---------------------------------------------------------------- standing
def stance(N,w=.27,l=(.0,14),r=(-.05,-20)):
    o=np.ones(N);return {'N':N,'f1':np.array([w,.115,l[0]]),'f-1':np.array([-w,.115,r[0]]),'Rf1':eul(l[1]*o),'Rf-1':eul(r[1]*o)}
def loops(T,L,ks):return keys(T,ks,loop=L)
@clip
def idle():
    """Hammer on the shoulder, slow heavy breath, weight from foot to foot, a look round."""
    N=180;L=6.;T=np.arange(N)/FPS;h=T/L*2*np.pi;br=np.sin(3*h);t=stance(N,.255,(.05,16),(-.08,-22));sw=loops(T,L,[(.3,-1),(1.8,-.9),(3.1,1),(4.7,.85)]);yw=loops(T,L,[(.2,0),(.9,18),(1.9,16),(2.8,-4),(3.9,-20),(4.8,-16),(5.6,0)]);nod=loops(T,L,[(0,0),(.9,-3),(2.3,3),(3.9,-3),(5,4)])
    t['pel']=np.stack([.07*sw,-.055-.008*br-.012*np.abs(sw),0*T],-1);t['Rpel']=eul(-6+0*T,4,-3.5*sw);t['Rsp']=eul(-6+yw*.08,8+.8*br,1*sw);t['Rch']=eul(-6+yw*.18,10-2.2*br,4*sw);t['Rnk']=eul(yw*.55,11-1*br,2*sw);t['Rhd']=eul(yw,7+nod,1.5*sw)
    s=onshoulder(t,N,.25*br);lp=s.p['arm1']+np.stack([.19+.015*br,-.62+.01*br,.06+.02*sw],-1);t['lpos']=lp;t['lR']=eul(8+0*T,-14,10);t['shut']=.55+.1*br;t['left']=0*T;t['el1']=np.array([.9,0,-.6]);t['puff']=-.05+.055*br;return t,dict(loop=True)
@clip
def rest():
    """Waiting: the hammer's head on the ground, both hands on the end of the haft, his weight on it."""
    N=150;L=5.;T=np.arange(N)/FPS;h=T/L*2*np.pi;br=np.sin(2*h);t=stance(N,.29,(-.02,20),(-.02,-20));sw=np.sin(h);t['pel']=np.stack([.03*sw,-.07-.01*br,.0*T],-1)
    yw=loops(T,L,[(.4,8),(1.6,-14),(2.6,-12),(3.6,14),(4.5,12)]);t['Rpel']=eul(0*T,8,-1.5*sw);t['Rsp']=eul(0*T,14+.8*br,0);t['Rch']=eul(yw*.15,19-2*br,1.5*sw);t['Rnk']=eul(yw*.5,14,0);t['Rhd']=eul(yw,6+3*np.cos(h),0)
    base=np.array([-.02,.135,.60]);top=np.stack([-.02+.012*sw,1.045+.006*br,.535+0*T],-1);D=nrm(base-top);t['D']=D;t['grip']=top+D*.16;t['slip']=np.full(N,.20);t['F']=np.array([0,0,1.]);t['left']=np.ones(N);t['lslide']=np.full(N,-.115);t['el-1']=np.array([-1,-.1,-.2]);t['el1']=np.array([1,-.1,-.2]);t['shrug']=np.full(N,.6);t['puff']=-.05+.06*br;return t,dict(loop=True)

# ---------------------------------------------------------------- blows
def track(T,ks,s=.5):return smooth(keys(T,ks),s)
def body(t,T,y,p,r,hp,hy=.12):
    t['Rpel']=eul(y*.55,p*.35+2,r*.4);t['Rsp']=eul(y*.8,p*.7,r*.7);t['Rch']=eul(y*1.1,p,r);t['Rnk']=eul(y*.6,p*.55+hp*.3,r*.5);t['Rhd']=eul(y*hy,hp,r*.2)
def stepin(t,T,ks,lift,heel,z0=(.10,-.10),x=(.27,-.29),yaw=(12,-26)):
    """left foot goes ks ahead, lifted by lift; right heel comes up by heel"""
    N=len(T);t['f1']=np.stack([x[0]+0*T,.115+lift,z0[0]+ks],-1);t['f-1']=np.stack([x[1]+0*T,.115+.15*np.sin(np.radians(heel)),z0[1]+.03*heel/30],-1);t['Rf1']=eul(yaw[0]+0*T,-90*lift);t['toe1']=0*T;t['Rf-1']=eul(yaw[1]+0*T,heel);t['toe-1']=heel
GUARD=dict(g=(-.20,.92,.52),d=(-.25,.72,.64),f=(0,-.6,.8),y=-8,p=12,hp=6,pel=(0,-.07,0))
WALLGUARD=dict(g=(-.24,.92,.40),d=(-.42,.88,.22),f=(.1,-.25,.97))   # the head kept short of the wall
def guardkeys(ks,k,end):return [(0,GUARD[k])]+ks+[(end,GUARD[k])]
def both(t,T,slide=-.27,shrug=1.25):
    N=len(T);t['left']=np.ones(N);t['lslide']=np.full(N,slide);t['el-1']=np.array([-.8,-.55,-.2]);t['el1']=np.array([.8,-.6,-.2]);t['shrug']=np.full(N,shrug)
def overhead(low=0.):
    """Wood chopping, CMU 79_01: down past the right hip, round behind and over, both hands, his weight dropping into it. Lands at .825 s of 1.5."""
    N=46;T=np.arange(N)/FPS;hit=.825;t={'N':N};q=low
    stepin(t,T,keys(T,[(0,0),(.38,0),(.70,.22),(1.12,.22),(1.42,0),(1.5,0)]),keys(T,[(0,0),(.40,0),(.55,.12),(.70,0),(1.12,0),(1.27,.06),(1.42,0)]),keys(T,[(0,0),(.45,0),(.72,26),(.95,30),(1.3,6),(1.5,0)]))
    t['pel']=np.stack([keys(T,[(0,0),(.30,-.08),(.62,-.02),(hit,.03),(1.5,0)]),keys(T,[(0,-.07),(.28,-.13),(.60,-.005),(hit,-.17-.12*q),(.93,-.205-.12*q),(1.15,-.15-.05*q),(1.5,-.07)]),keys(T,[(0,0),(.30,-.07),(.60,-.03),(hit,.16),(.95,.17),(1.5,0)])],-1)
    y=keys(T,[(0,-8),(.30,-36),(.58,-22),(hit,10),(.95,12),(1.5,-8)]);p=keys(T,[(0,12),(.28,9),(.60,-15),(.72,2),(hit,40+14*q),(.93,47+14*q),(1.15,32),(1.5,12)]);r=keys(T,[(0,0),(.28,13),(.62,-2),(hit,-3),(1.5,0)]);body(t,T,y,p,r,keys(T,[(0,6),(.3,2),(.6,-6),(hit,24+8*q),(.95,28+8*q),(1.5,6)]))
    d=-.44*q
    t['grip']=track(T,[(0,(-.20,.92,.52)),(.14,(-.36,.80,.44)),(.27,(-.58,.80,.12)),(.40,(-.62,1.16,-.02)),(.52,(-.44,1.62,.05)),(.62,(-.26,1.90,.16)),(.71,(-.17,1.86,.46)),(.78,(-.13,1.46+d*.4,.74)),(hit,(-.10,1.10-.08*q+d,.80)),(.90,(-.10,.96+d,.80)),(1.04,(-.11,1.0+d,.77)),(1.22,(-.15,.96+d*.3,.66)),(1.5,(-.20,.92,.52))])
    t['D']=nrm(track(T,[(0,(-.25,.72,.64)),(.14,(-.45,.30,.65)),(.27,(-.55,-.72,-.10)),(.40,(-.52,-.55,-.65)),(.52,(-.25,.05,-.96)),(.62,(.02,.30,-.95)),(.71,(.05,.92,-.35)),(.78,(.03,.78,.62)),(hit,(.02,.22-.57*q,.98)),(.90,(.02,-.20-.23*q,1.)),(1.04,(.0,-.02-.2*q,1.)),(1.22,(-.1,.40,.90)),(1.5,(-.25,.72,.64))],.4))
    t['F']=nrm(keys(T,[(0,(0,-.6,.8)),(.27,(-.3,.3,.9)),(.40,(-.5,.7,-.5)),(.52,(-.3,.9,.1)),(.62,(0,.9,.3)),(.71,(0,.35,.94)),(.78,(0,-.7,.7)),(hit,(0,-1,0)),(1.04,(0,-1,0)),(1.5,(0,-.6,.8))]))
    both(t,T);t['puff']=keys(T,[(0,-.02),(.5,.04),(hit,-.16),(1.1,-.05),(1.5,-.02)]);return t,dict(loop=False,hit=hit)
@clip
def smash():return overhead(0.)
@clip
def smashlow():return overhead(1.)
def level(end,wall,top=0.):
    """The blow from the side, hips first and the hammer last. At a wall it stops dead and springs back, at a man it goes through."""
    N=46;T=np.arange(N)/FPS;hit=.825;t={'N':N};w=1. if wall else 0.;v=1-w;sz=1-.72*w
    stepin(t,T,sz*keys(T,[(0,0),(.34,0),(.62,.20),(1.12,.20),(1.42,0),(1.5,0)]),keys(T,[(0,0),(.32,0),(.47,.10),(.62,0),(1.12,0),(1.27,.06),(1.42,0)]),keys(T,[(0,0),(.48,0),(.74,24),(.95,30),(1.3,6),(1.5,0)]),yaw=(20,-34))
    t['pel']=np.stack([keys(T,[(0,0),(.40,-.13),(.60,-.09),(hit,.05),(1.0,.07),(1.5,0)]),keys(T,[(0,-.07),(.38,-.14),(hit,-.15),(1.0,-.16),(1.5,-.07)]),keys(T,[(0,0),(.40,-.08-.04*w),(hit,.15-.14*w),(1.0,.16-.16*w),(1.5,0)])],-1)
    hipy=keys(T,[(0,-8),(.36,-40),(.52,-34),(.72,4),(hit,6),(1.0,8+26*v),(1.5,-8)]);chy=keys(T,[(0,-8),(.40,-72),(.58,-66),(.74,-34),(hit,-12+4*v),(.95,-7+42*v),(1.08,-10+48*v),(1.5,-8)])
    p=keys(T,[(0,12),(.40,10),(.60,14),(hit,22),(1.0,24),(1.5,12)]);r=keys(T,[(0,0),(.40,10),(.62,6),(hit,-10),(1.0,-6-4*v),(1.5,0)]);hp=keys(T,[(0,6),(.4,6),(hit,14),(1.1,12),(1.5,6)])
    t['Rpel']=eul(hipy,p*.35,r*.4);t['Rsp']=eul(hipy*.5+chy*.5,p*.7,r*.7);t['Rch']=eul(chy,p,r);hy=keys(T,[(0,0),(.4,-6),(hit,0),(1.05,20*v),(1.5,0)]);t['Rnk']=eul(chy*.45+hy*.5,p*.6,r*.5);t['Rhd']=eul(chy*.10+hy,hp,r*.2)
    G=WALLGUARD if wall else GUARD
    a=[(0,G['g']),(.16,(-.42,.98,.40)),(.30,(-.66,1.16,.10)),(.42,(-.70,1.30,-.12)),(.54,(-.72,1.28,-.08)),(.66,(-.62,1.14,.32)),(.75,(-.38+.10*w,1.06,.60-.18*w)),(hit,(-.14+.28*w,1.03,.70-.29*w))]
    b=[(0,G['d']),(.16,(-.55,.62,.25)),(.30,(-.45,.62,-.60)),(.42,(-.10,.50,-.85)),(.54,(-.10,.25,-1.)),(.66,(-.75,-.05,-.75)),(.75,(-1.,-.02,-.10-.12*w)),(hit,(-.42-.38*w,.03,.91-.31*w))]
    c=[(0,G['f']),(.30,(.2,.3,.6)),(.42,(-.9,.2,.1)),(.54,(-1.,0,.1)),(.66,(-.7,0,.7)),(.75,(-.1,0,1.)),(hit,(.91-.31*w,0,.42+.38*w))]
    if wall:
        a+=[(.88,(.14,1.02,.41)),(.98,(.07,1.04,.36)),(1.2,(-.16,.98,.40))];b+=[(.88,(-.80,.02,.60)),(.98,(-.92,.10,.38)),(1.2,(-.72,.55,.35))];c+=[(.88,(.60,0,.80)),(1.2,(.4,-.4,.8))]
        a=[(q,(g[0],g[1]+top*np.interp(q,[0,.16,.42,.66,hit,1.0],[0,.10,.34,.40,.06,0]),g[2])) for q,g in a];b=[(q,(g[0],g[1]+top*np.interp(q,[0,.42,.54,.66,.75,hit,1.0],[0,0,.55,.75,.55,.05,0]),g[2])) for q,g in b]
    else:
        a+=[(.90,(.05,1.00,.70)),(1.0,(.30,1.02,.52)),(1.10,(.36,1.06,.44)),(1.27,(.08,1.0,.52))];b+=[(.90,(.15,.0,1.)),(1.0,(.85,.10,.45)),(1.10,(.92,.25,.20)),(1.27,(.45,.62,.62))];c+=[(.90,(1.,0,-.1)),(1.0,(.5,0,-.9)),(1.10,(.3,-.2,-.9)),(1.27,(-.1,-1.,.1))]
    t['grip']=track(T,a+[(1.5,G['g'])]);t['D']=nrm(track(T,b+[(1.5,G['d'])],.4));t['F']=nrm(keys(T,c+[(1.5,G['f'])]));both(t,T);t['puff']=keys(T,[(0,-.02),(.5,.04),(hit,-.14),(1.1,-.05),(1.5,-.02)]);return t,dict(loop=False,hit=hit)
@clip
def swipe():return level(1.5,False)
@clip
def wall():return level(1.5,True)
@clip
def walltop():
    """The same place, brought down on it from above the shoulder."""
    return level(1.5,True,1.)
@clip
def wallhigh():
    """At a beam overhead: straight up and into it."""
    N=46;T=np.arange(N)/FPS;hit=.825;t={'N':N}
    stepin(t,T,0*T+.10,0*T,keys(T,[(0,0),(.45,0),(.75,20),(.95,24),(1.4,0),(1.5,0)]))
    t['pel']=np.stack([keys(T,[(0,0),(.4,-.08),(hit,.02),(1.5,0)]),keys(T,[(0,-.07),(.42,-.17),(hit,.01),(.95,.0),(1.5,-.07)]),keys(T,[(0,0),(.4,-.07),(hit,.10),(1.5,0)])],-1)
    y=keys(T,[(0,-8),(.42,-38),(.60,-26),(hit,6),(1.,6),(1.5,-8)]);body(t,T,y,keys(T,[(0,12),(.42,6),(.62,-6),(hit,2),(1.,8),(1.5,12)]),keys(T,[(0,0),(.4,10),(hit,-4),(1.5,0)]),keys(T,[(0,6),(.4,-12),(hit,-22),(1.,-16),(1.5,6)]))
    t['grip']=track(T,[(0,WALLGUARD['g']),(.22,(-.48,.90,.30)),(.44,(-.60,1.14,-.02)),(.60,(-.50,1.42,.10)),(.72,(-.28,1.58,.44)),(hit,(-.12,1.62,.56)),(.93,(-.13,1.58,.56)),(1.15,(-.17,1.25,.46)),(1.5,WALLGUARD['g'])])
    t['D']=nrm(track(T,[(0,WALLGUARD['d']),(.22,(-.5,-.1,.6)),(.44,(-.35,-.30,-.85)),(.60,(-.40,.05,-.90)),(.72,(-.25,.80,-.45)),(hit,(0,.93,.36)),(.93,(0,.90,.30)),(1.15,(-.2,.93,.25)),(1.5,WALLGUARD['d'])],.4));t['F']=nrm(keys(T,[(0,WALLGUARD['f']),(.44,(-.4,.8,.2)),(.60,(-.1,.9,.3)),(.72,(0,.4,.9)),(hit,(0,-.36,.93)),(1.15,(0,-.5,.85)),(1.5,WALLGUARD['f'])]));both(t,T);t['puff']=keys(T,[(0,-.02),(.5,.04),(hit,-.1),(1.5,-.02)]);return t,dict(loop=False,hit=hit)
@clip
def mend():
    """The smith at work: two taps on the anvil at his knee to bring the rivet round, then up and home with one good blow. Taps .13 and .37 s, the blow .825."""
    N=46;T=np.arange(N)/FPS;hit=.825;t={'N':N}
    kn=keys(T,[(0,.94),(.40,1),(.70,.45),(hit,.35),(1.05,.35),(1.42,.94),(1.5,.94)])
    t['f-1']=np.array([-.28,.115,.40]);t['Rf-1']=eul(-8+0*T);t['Rf1']=eul(24+0*T,14-6*(1-kn));t['toe1']=14-6*(1-kn);t['f1']=np.array([.27,.15,-.24]);t['kn-1']=np.array([-.02,0,1.])
    t['pel']=np.stack([-.02+0*T,-.09-.13*kn,.02+.05*(1-kn)],-1);tap=sum(np.exp(-((T-q)/.05)**2) for q in(.13,.37));y=keys(T,[(0,-4),(.40,-2),(.62,-22),(hit,4),(1.05,4),(1.42,-4),(1.5,-4)]);p=keys(T,[(0,38),(.40,40),(.62,8),(hit,14),(1.0,16),(1.42,38),(1.5,38)])+2*tap
    body(t,T,y,p,keys(T,[(0,3),(.4,3),(.62,6),(hit,0),(1.5,3)]),keys(T,[(0,34),(.40,34),(.62,-6),(hit,-2),(1.0,0),(1.42,34),(1.5,34)]),hy=.7)
    s=solve(t);A=np.einsum('nij,j->ni',s.R['knee-1'],ANVIL-P['knee-1'][1])+s.p['knee-1'];up=np.einsum('nij,j->ni',s.R['knee-1'],Y);rise=keys(T,[(0,.20),(.13,0),(.24,.24),(.37,0),(.50,.35),(1.4,.30),(1.5,.20)])
    tilt=rise*1.9;Fa=nrm(-Y-.25*Z+0*A);Da=nrm(np.stack([.50+0*T,.05+tilt,.85+0*T],-1));Fa=nrm(Fa-(Fa*Da).sum(-1,keepdims=True)*Da);ga=A-Da*HEAD-Fa*FACE_+np.outer(rise,Y)*.35
    w=np.array([-.02,1.40,.86]);Dh=nrm(np.array([0.,.90,.43]));Fh=nrm(np.array([0,-.43,.90]));gh=w-Dh*HEAD-Fh*FACE_
    ks=[(.44,(-.30,1.02,.42)),(.58,(-.60,1.34,.02)),(.70,(-.46,1.36,.22)),(hit,gh),(.90,gh+[0,-.01,-.02]),(1.0,gh+[-.05,.02,-.14]),(1.15,(-.24,1.04,.42))];gk=keys(T,ks);Dk=nrm(keys(T,[(.44,(.2,.85,.2)),(.58,(-.25,.45,-.85)),(.70,(-.20,.95,-.25)),(hit,Dh),(.90,Dh),(1.0,(-.05,.95,.12)),(1.15,(.25,.85,.35))]));Fk=nrm(keys(T,[(.44,(0,-.3,.9)),(.58,(0,.85,.4)),(.70,(0,.2,.95)),(hit,Fh),(1.15,(0,-.6,.8))]))
    ss=lambda a,b:np.clip((T-a)/(b-a),0,1)**2*(3-2*np.clip((T-a)/(b-a),0,1));m=ss(.39,.54)*(1-ss(1.12,1.42));m=m[:,None]
    t['grip']=smooth(ga*(1-m)+gk*m,.4);t['D']=nrm(smooth(Da*(1-m)+Dk*m,.35));t['F']=nrm(Fa*(1-m)+Fk*m)
    # the left hand holds the rivet on the anvil, then sets it and clears
    la=A+[.21,.07,-.03];lh=np.array([.30,1.30,.62]);q=(ss(.42,.66)*(1-ss(1.05,1.40)))[:,None];t['lpos']=la*(1-q)+lh*q+np.outer(np.sin(np.pi*q[:,0]),[.05,0,.05]);t['lR']=slerp(eul(-50+0*T,-10,-28),eul(-30+0*T,-80,-20),q[:,0]);t['shut']=.95+0*T;t['left']=0*T;t['el1']=np.array([1.,.1,-.4]);t['el-1']=np.array([-1.,-.25,-.35]);t['shrug']=.9+0*T
    t['puff']=keys(T,[(0,.03),(.24,-.13),(.42,.04),(.62,-.13),(hit,.02),(1.2,-.1),(1.5,.03)]);return t,dict(loop=False,hit=hit)


# ---------------------------------------------------------------- hurt, down, up again
def rx(p):return eul(0*np.asarray(p,float),p,0)
def tilt(t,T,pel,sp,ch,nk,hd,yaw=None,turn=None,roll=None):
    """Torso by how far each part leans ahead. turn: the head about his own neck."""
    y=0*T if yaw is None else keys(T,yaw);r=0*T if roll is None else keys(T,roll);u=0*T if turn is None else keys(T,turn);k=lambda q:keys(T,q)
    t['Rpel']=eul(y,k(pel))@eul(0,0,r*.4);t['Rsp']=eul(y,k(sp))@eul(0,0,r*.7);t['Rch']=eul(y,k(ch))@eul(0,0,r);t['Rnk']=eul(y,k(nk))@eul(u*.45);t['Rhd']=eul(y,k(hd))@eul(u)
    for s,x in((-1,-.22),(1,.22)):t['kn'+str(s)]=np.einsum('nij,j->ni',t['Rpel'],np.array([x,0,1.]))
PALM=eul(0.,-90,0) # left fist on the ground, thumb up
LIE=dict(pel=(0,-.54,.77),g=(-.66,.125,1.40),d=(-.16,.02,1.),f=(1.,0,.16),l=(.70,.075,1.52),f1=(.30,.125,-.05),r1=(18,128),f2=(-.27,.12,-.06),r2=(-14,126))
def feet(t,T,a,b,ra,rb):
    N=len(T);t['f1']=keys(T,a);t['f-1']=keys(T,b);t['Rf1']=eul(keys(T,[(q[0],q[1][0]) for q in ra]),keys(T,[(q[0],q[1][1]) for q in ra]));t['Rf-1']=eul(keys(T,[(q[0],q[1][0]) for q in rb]),keys(T,[(q[0],q[1][1]) for q in rb]))
def hold(t,T,g,d,f,left,l,lR,s=.5):
    """hammer and left hand. lR: [(time, rotation)]"""
    t['grip']=track(T,g,s);t['D']=nrm(track(T,d,s));t['F']=nrm(keys(T,f));t['left']=keys(T,left);t['lpos']=track(T,l,s)
    q=np.zeros((len(T),3,3));tm=[a for a,_ in lR]
    for i,x in enumerate(T):
        k=min(max(np.searchsorted(tm,x)-1,0),len(tm)-2);u=np.clip((x-tm[k])/(tm[k+1]-tm[k]),0,1);u=u*u*(3-2*u);q[i]=slerp(lR[k][1][None],lR[k+1][1][None],np.array([u]))[0]
    t['lR']=q;t['el-1']=np.array([-1.,.25,-.45]);t['el1']=np.array([1.,.25,-.45]);t['lslide']=0*T-.27;t['shrug']=0*T+1.
HANG=eul(8.,-14,10)
@clip
def hit():
    """A blow lands on him: the chest goes back and round, the head after it, the bellows wheeze. Added on top of whatever he does."""
    N=14;T=np.arange(N)/FPS;t=stance(N,.27,(.10,12),(-.10,-26));k=keys(T,[(0,0),(.07,1),(.17,.55),(.30,-.10),(.433,0)]);h=keys(T,[(0,0),(.09,1),(.20,.35),(.32,-.2),(.433,0)]);G=GUARD
    t['pel']=np.outer(1+0*T,G['pel'])+np.outer(k,[-.02,-.04,-.05]);y=G['y'];p=G['p'];t['Rpel']=eul(y*.55+3*k,p*.35+2-3*k);t['Rsp']=eul(y*.8+7*k,p*.7-9*k,-3*k);t['Rch']=eul(y*1.1+15*k,p-17*k,-7*k);t['Rnk']=eul(y*.6+8*h,p*.55+2-14*h,-6*h);t['Rhd']=eul(y*.12+16*h,6-17*h,-9*h)
    t['grip']=np.tile(G['g'],(N,1))*1.;t['D']=nrm(np.array(G['d']));t['F']=nrm(np.array(G['f'],float));both(t,T);t['puff']=-.16*k;return t,dict(loop=False,torso=True)
@clip
def fall():
    """Knocked down: his knees go, the iron on them hits first, then all of him comes over ahead. The hammer goes down with his right hand, the left one tries to stop it."""
    N=34;T=np.arange(N)/FPS;t={'N':N,'floor':.03};L=LIE;E=T[-1]
    t['pel']=keys(T,[(0,(0,-.07,0)),(.10,(0,-.09,.03)),(.38,(.02,-.41,.33)),(.47,(.02,-.425,.38)),(.74,(.01,-.565,.75)),(.83,(0,-.545,.765)),(.95,L['pel']),(E,L['pel'])])
    tilt(t,T,[(0,6),(.10,3),(.38,22),(.50,38),(.76,90),(.86,87),(E,88)],[(0,9),(.10,0),(.38,28),(.50,48),(.77,88),(.87,84),(E,86)],[(0,12),(.10,-4),(.38,34),(.50,57),(.78,89),(.88,83),(E,86)],[(0,9),(.12,-12),(.38,42),(.52,56),(.79,72),(.89,80),(E,78)],[(0,6),(.13,-22),(.40,46),(.55,40),(.80,66),(.90,78),(E,76)],yaw=[(0,-5),(.12,8),(.40,6),(E,0)],turn=[(0,0),(.5,0),(.85,48),(E,52)],roll=[(0,0),(.12,-6),(.5,4),(E,0)])
    feet(t,T,[(0,(.27,.115,.10)),(.14,(.27,.115,.10)),(.38,(.28,.16,.05)),(.74,(.30,.135,-.05)),(E,L['f1'])],[(0,(-.29,.115,-.10)),(.10,(-.29,.12,-.10)),(.38,(-.27,.16,-.02)),(.74,(-.27,.14,-.06)),(E,L['f2'])],[(0,(12,0)),(.12,(12,8)),(.38,(14,82)),(.74,(17,122)),(E,L['r1'])],[(0,(-26,0)),(.10,(-26,10)),(.38,(-18,84)),(.74,(-14,120)),(E,L['r2'])])
    hold(t,T,[(0,GUARD['g']),(.12,(-.28,1.0,.44)),(.38,(-.58,.72,.62)),(.55,(-.66,.42,.98)),(.72,(-.67,.15,1.36)),(.80,(-.665,.15,1.40)),(.92,L['g']),(E,L['g'])],[(0,GUARD['d']),(.12,(-.32,.80,.42)),(.38,(-.42,.25,.86)),(.55,(-.28,-.10,.95)),(.70,(-.18,0.,1.)),(.78,(-.16,.06,1.)),(.90,L['d']),(E,L['d'])],[(0,GUARD['f']),(.38,(.3,-.8,.4)),(.60,(.9,-.45,.2)),(.74,L['f']),(E,L['f'])],[(0,1),(.10,1),(.24,0),(E,0)],[(0,(.30,1.0,.50)),(.24,(.55,1.02,.52)),(.40,(.60,.70,.86)),(.58,(.60,.20,1.24)),(.66,(.61,.085,1.32)),(.80,(.67,.075,1.47)),(E,L['l'])],[(0,HANG),(.24,eul(0.,-60,8)),(.60,eul(0.,-88,0)@eul(0,0,0)),(.601,PALM),(E,PALM)])
    t['shut']=keys(T,[(0,.9),(.3,.2),(.6,.0),(E,.25)]);t['puff']=keys(T,[(0,-.02),(.12,-.16),(.4,.03),(.80,-.20),(E,-.10)]);return t,dict(loop=False)
@clip
def rise():
    """Up again (CMU 140_01): elbows, hands, a knee, a foot, and the hammer comes up with him."""
    N=22;T=np.arange(N)/FPS;t={'N':N,'floor':.03};L=LIE;E=T[-1]
    t['pel']=keys(T,[(0,L['pel']),(.07,(0,-.55,.75)),(.24,(-.01,-.43,.50)),(.38,(-.02,-.37,.28)),(.52,(0,-.22,.12)),(E,(0,-.07,0))])
    tilt(t,T,[(0,88),(.10,84),(.24,64),(.38,40),(.54,26),(E,6)],[(0,86),(.10,72),(.24,58),(.38,48),(.54,36),(E,9)],[(0,86),(.10,62),(.24,54),(.38,54),(.54,42),(E,12)],[(0,78),(.10,42),(.24,40),(.38,46),(.54,32),(E,9)],[(0,76),(.10,24),(.24,22),(.38,32),(.54,18),(E,6)],turn=[(0,52),(.14,8),(.3,0),(E,0)],yaw=[(0,0),(.38,-8),(E,-6)])
    feet(t,T,[(0,L['f1']),(.12,(.30,.15,.04)),(.24,(.31,.24,.14)),(.34,(.28,.115,.24)),(.48,(.27,.115,.24)),(.60,(.27,.15,.16)),(E,(.27,.115,.10))],[(0,L['f2']),(.24,(-.26,.17,.0)),(.44,(-.28,.18,-.05)),(.60,(-.29,.15,-.10)),(E,(-.29,.115,-.10))],[(0,L['r1']),(.16,(16,95)),(.27,(12,25)),(.34,(12,0)),(E,(12,0))],[(0,L['r2']),(.24,(-16,95)),(.44,(-22,55)),(.60,(-26,22)),(E,(-26,0))])
    t['toe-1']=keys(T,[(0,0),(.24,20),(.44,40),(.6,20),(E,0)])
    hold(t,T,[(0,L['g']),(.10,(-.60,.125,1.24)),(.26,(-.56,.16,1.02)),(.40,(-.50,.46,.84)),(.54,(-.34,.76,.66)),(E,GUARD['g'])],[(0,L['d']),(.24,(-.12,.0,1.)),(.40,(-.16,.10,1.)),(.54,(-.24,.42,.86)),(E,GUARD['d'])],[(0,L['f']),(.24,(.9,-.4,.2)),(.42,(.2,-.9,.2)),(E,GUARD['f'])],[(0,0),(.46,0),(.62,1),(E,1)],[(0,L['l']),(.09,(.60,.075,1.24)),(.24,(.52,.08,1.02)),(.34,(.46,.22,.86)),(.46,(.32,.56,.74)),(E,(.10,.80,.50))],[(0,PALM),(.30,PALM),(.48,eul(-20.,-60,0)),(E,HANG)],.35)
    t['shut']=keys(T,[(0,.25),(.1,0),(.3,0),(.5,.9),(E,1)]);t['puff']=keys(T,[(0,-.10),(.2,.04),(.45,-.12),(E,-.02)]);return t,dict(loop=False)
@clip
def death():
    """Down on his knees behind the hammer, he holds himself up on it for one breath, then the arms give and he goes over it."""
    N=74;T=np.arange(N)/FPS;t={'N':N,'floor':.03};L=LIE;E=T[-1]
    t['pel']=keys(T,[(0,(0,-.07,0)),(.12,(-.02,-.09,-.04)),(.32,(.0,-.17,.06)),(.62,(.02,-.415,.32)),(.72,(.02,-.40,.33)),(1.10,(.02,-.425,.36)),(1.36,(.02,-.44,.41)),(1.72,(.01,-.565,.755)),(1.82,(0,-.54,.77)),(1.96,L['pel']),(E,L['pel'])])
    tilt(t,T,[(0,6),(.12,-3),(.34,14),(.64,16),(1.1,24),(1.36,36),(1.74,90),(1.84,87),(E,88)],[(0,9),(.12,-9),(.34,20),(.64,24),(1.1,34),(1.36,48),(1.75,88),(1.86,83),(E,86)],[(0,12),(.12,-15),(.34,24),(.66,30),(.85,27),(1.15,42),(1.38,58),(1.76,90),(1.87,82),(2.0,86),(E,86)],[(0,9),(.15,-26),(.36,18),(.66,44),(.86,30),(1.2,58),(1.42,66),(1.77,72),(1.88,80),(E,78)],[(0,6),(.16,-38),(.38,14),(.68,50),(.88,28),(1.22,66),(1.45,70),(1.78,66),(1.89,79),(E,76)],yaw=[(0,-5),(.14,12),(.6,2),(1.2,-3),(E,0)],turn=[(0,0),(1.3,0),(1.8,48),(E,52)],roll=[(0,0),(.14,-9),(.6,2),(1.2,5),(1.5,3),(E,0)])
    feet(t,T,[(0,(.27,.115,.10)),(.34,(.27,.115,.10)),(.62,(.28,.16,.06)),(1.72,(.30,.135,-.05)),(E,L['f1'])],[(0,(-.29,.115,-.10)),(.28,(-.29,.12,-.10)),(.60,(-.27,.16,-.02)),(1.72,(-.27,.14,-.06)),(E,L['f2'])],[(0,(12,0)),(.32,(12,12)),(.62,(14,84)),(1.72,(17,122)),(E,L['r1'])],[(0,(-26,0)),(.26,(-26,12)),(.60,(-18,86)),(1.72,(-14,120)),(E,L['r2'])])
    top=(-.03,.80,.80);dn=(.0,-1.,.10)
    hold(t,T,[(0,GUARD['g']),(.12,(-.24,1.02,.42)),(.36,(-.24,1.08,.56)),(.56,(-.06,.88,.76)),(.66,top),(1.12,(-.03,.79,.82)),(1.32,(-.10,.74,.92)),(1.52,(-.40,.40,1.16)),(1.70,(-.64,.15,1.37)),(1.82,L['g']),(E,L['g'])],[(0,GUARD['d']),(.14,(-.36,.80,.30)),(.32,(-.50,.10,.80)),(.50,(-.12,-.75,.60)),(.62,dn),(1.12,(.0,-1.,.12)),(1.32,(-.06,-.90,.42)),(1.52,(-.16,-.36,.92)),(1.68,(-.17,0.,1.)),(1.78,(-.16,.05,1.)),(1.92,L['d']),(E,L['d'])],[(0,GUARD['f']),(.36,(0,-.8,-.4)),(.62,(1.,0,0)),(1.3,(1.,0,0)),(1.6,L['f']),(E,L['f'])],[(0,1),(1.22,1),(1.42,0),(E,0)],[(0,(.3,1.,.5)),(1.22,(.10,.95,.80)),(1.44,(.46,.60,1.06)),(1.62,(.61,.10,1.32)),(1.78,(.67,.075,1.47)),(E,L['l'])],[(0,HANG),(1.22,eul(-20.,-70,0)),(1.56,PALM),(E,PALM)])
    t['shut']=keys(T,[(0,1),(1.2,.9),(1.5,.2),(1.8,.0),(E,.35)]);t['puff']=keys(T,[(0,-.02),(.12,-.15),(.5,.04),(.75,-.14),(1.0,.05),(1.35,-.10),(1.76,-.22),(2.0,-.16),(E,-.19)]);return t,dict(loop=False)

# ---------------------------------------------------------------- other work
@clip
def ring():
    """Hauling on the rope of the bell with his whole weight, the hammer resting on his shoulder. Bottom of the pull halfway."""
    N=32;h=loopT(N)*2*np.pi;k=.5-.5*np.cos(h);t=stance(N,.29,(.16,8),(-.16,-28));late=.5-.5*np.cos(h-.5)
    t['pel']=np.stack([.01+.03*k,-.05-.15*k,.04-.17*k],-1);t['Rpel']=eul(-14+8*k,2+4*k);t['Rsp']=eul(-6*(1-k)+6*k,2+4*k,-4*(1-k));t['Rch']=eul(-14*(1-k)+16*k,0-3*k,-9*(1-k)+3*k);t['Rnk']=eul(-4+8*late,-4+4*late,0);t['Rhd']=eul(2+4*late,-20+18*late,0);t['Rf-1']=eul(-28+0*h,6+0*h);t['f-1']=np.array([-.29,.125,-.16])
    onshoulder(t,N,.2*k);t['lpos']=np.stack([.34-.06*k,1.80-.84*k,.60-.16*k],-1);t['lR']=slerp(eul(-20+0*h,-168,0),eul(-20+0*h,-105,0),k);t['shut']=1+0*h;t['left']=0*h;t['el1']=np.array([1.,.1,-.5]);t['shrug']=1.2+0*h;t['puff']=-.02-.10*k;return t,dict(loop=True)
@clip
def climb():
    """Two rungs a loop, 0.584 of the model's units, the hammer slung behind him. Opposite hand and foot go together (CMU 13_33)."""
    N=30;u=loopT(N);A=.584;t={'N':N}
    def rung(p,duty=.70):
        """a hand or foot: held while the body goes up past it, then the next one"""
        q=(u+p)%1;on=q<duty;k=np.clip((q-duty)/(1-duty),0,1);s=k*k*(3-2*k);travel=A*duty;y=np.where(on,A*duty/2-A*q,A*duty/2-A*duty+(A*duty)*s);return smooth(y,.8,True),smooth(np.where(on,0,np.sin(np.pi*k)),.8,True)
    a,la=rung(0);b,lb=rung(.5);sw=np.cos((u-.35)*2*np.pi)
    t['pel']=np.stack([.05*sw,-.10+.012*np.cos(4*np.pi*u),.03+0*u],-1);t['Rpel']=eul(5*sw,14,-4*sw);t['Rsp']=eul(0*u,15,1*sw);t['Rch']=eul(-6*sw,14,5*sw);t['Rnk']=eul(0*u,2,2*sw);t['Rhd']=eul(3*sw,-20,0*u)
    t['f1']=np.stack([.19+0*u,.34+b,.25-.12*lb],-1);t['f-1']=np.stack([-.19+0*u,.34+a,.25-.12*la],-1);t['Rf1']=eul(8+0*u,-4+16*lb);t['Rf-1']=eul(-8+0*u,-4+16*la);t['kn1']=np.array([.55,0,1.]);t['kn-1']=np.array([-.55,0,1.])
    t['grip']=np.stack([-.34+0*u,1.46+b,.52-.07*lb],-1);t['D']=np.array([1.,0,.0]);t['F']=np.array([0,0,-1.]);t['lpos']=np.stack([.34+0*u,1.46+a,.52-.07*la],-1);t['lR']=eul(0*u,-160,0);t['left']=0*u;t['shut']=1-.7*la;t['el-1']=np.array([-1.,-.9,-.5]);t['el1']=np.array([1.,-.9,-.5])
    s=solve(t);c=s.p['chest'];R=s.R['chest'];t['hgrip']=c+np.einsum('nij,j->ni',R,np.array([-.27,1.02,-.40])-P['chest'][1]);t['hD']=np.einsum('nij,j->ni',R,nrm(np.array([-.16,1.,.0])));t['F2']=np.einsum('nij,j->ni',R,np.array([-1.,0,0]));t['puff']=-.05+.04*np.cos(4*np.pi*u);return t,dict(loop=True)
@clip
def crawl():
    """On his belly under a beam, an elbow and the other knee, the hammer pushed along ahead. Made lying, then turned to the upright body, which the game tips over."""
    N=32;u=loopT(N);A=.84;t={'N':N,'floor':.03};h=2*np.pi*u
    def pull(p,duty=.62):
        q=(u+p)%1;on=q<duty;k=np.clip((q-duty)/(1-duty),0,1);s=k*k*(3-2*k);return smooth(np.where(on,A*duty/2-A*q,A*duty*(s-.5)),1,True),smooth(np.where(on,0,np.sin(np.pi*k)),1,True)
    a,la=pull(0);b,lb=pull(.5);sw=np.cos(h-2.2)
    t['pel']=np.stack([.05*sw,-.575+.012*np.cos(2*h),.86+0*u],-1);t['Rpel']=eul(9*sw,86)@eul(0*u,0,5*sw);t['Rsp']=eul(2*sw,80)@eul(0*u,0,2*sw);t['Rch']=eul(-9*sw,74)@eul(0*u,0,-4*sw);t['Rnk']=eul(-4*sw,48);t['Rhd']=eul(3*sw,26)
    leg=lambda k,z,l:np.stack([k*(.34+.10*l),.13+.03*l,.10+.55*z+.16],-1);t['f1']=leg(1,b,lb);t['f-1']=leg(-1,a,la);t['Rf1']=eul(50+0*u,100);t['Rf-1']=eul(-50+0*u,100);t['kn1']=np.array([1.,-.25,.5]);t['kn-1']=np.array([-1.,-.25,.5])
    t['grip']=np.stack([-.40+0*u,.13+.05*lb,1.72+.72*b],-1);t['D']=nrm(np.stack([-.25+0*u,.04+.03*lb,1+0*u],-1));t['F']=np.array([1.,0,.2]);t['lpos']=np.stack([.44+0*u,.08+.07*la,1.72+.72*a],-1);t['lR']=np.tile(PALM,(N,1,1));t['left']=0*u;t['shut']=.25+0*u;t['el-1']=np.array([-1.,-.5,-.6]);t['el1']=np.array([1.,-.5,-.6]);t['puff']=-.10+.03*np.cos(2*h);return t,dict(loop=True,tip=True)
@clip
def crouch():
    """Giving up: down on both knees, the hammer's head on the ground, his own head under his arm."""
    N=31;T=np.arange(N)/FPS;t={'N':N,'floor':.03};E=T[-1];q=lambda a,b:[(0,a),(.40,b),(E,b)]
    t['pel']=keys(T,[(0,(0,-.07,0)),(.36,(0,-.42,.26)),(.44,(0,-.40,.27)),(E,(0,-.41,.27))]);br=2*np.sin(np.clip(T-.4,0,1)*2*np.pi/.6)
    tilt(t,T,q(6,30),q(9,44),q(12,60),q(9,74),q(6,84),yaw=[(0,-5),(.4,0),(E,0)])
    feet(t,T,q((.27,.115,.10),(.28,.16,.02)),q((-.29,.115,-.10),(-.27,.16,-.02)),q((12,0),(14,86)),q((-26,0),(-18,86)))
    hold(t,T,[(0,GUARD['g']),(.25,(-.42,.70,.66)),(.42,(-.44,.42,.86)),(E,(-.44,.41,.86))],[(0,GUARD['d']),(.25,(-.1,-.1,1.)),(.42,(.10,-.50,.86)),(E,(.10,-.50,.86))],[(0,GUARD['f']),(.42,(1,0,0)),(E,(1,0,0))],[(0,1),(.10,1),(.24,0),(E,0)],[(0,(.3,1.,.5)),(.25,(.42,1.15,.72)),(.42,(.12,1.12,.98)),(E,(.12,1.11,.98))],[(0,HANG),(.42,eul(-70.,-120,0)),(E,eul(-70.,-120,0))])
    t['shut']=keys(T,[(0,1),(.3,.3),(E,.4)]);t['puff']=keys(T,[(0,-.02),(.4,-.16),(.7,.02),(E,-.08)]);return t,dict(loop=False)
@clip
def cover():
    """Down behind the hammer for a moment: knees bent, the head of it before his face, eyes past the haft."""
    N=60;T=np.arange(N)/FPS;h=T/2*2*np.pi;b=np.sin(h);t=stance(N,.29,(.12,10),(-.16,-26));t['Rf-1']=eul(-26+0*h,10+0*h);t['f-1']=np.array([-.29,.14,-.16]);t['toe-1']=10+0*h
    t['pel']=np.stack([.02*b,-.25-.01*b,-.02+0*h],-1);t['Rpel']=eul(-14+0*h,16);t['Rsp']=eul(-12+0*h,26+b);t['Rch']=eul(-12+0*h,34+2*b,4+0*h);t['Rnk']=eul(-6+0*h,20);t['Rhd']=eul(2+5*np.sin(h+.6),4+0*h,6+0*h)
    t['grip']=np.stack([-.22+0*h,.86+.01*b,.60+0*h],-1);t['D']=nrm(np.array([.10,1.,.12]));t['F']=np.array([-.2,0.,1.]);both(t,T,-.25);t['puff']=-.08+.05*b;return t,dict(loop=True)
@clip
def vault():
    """Over a stone: a hand on it, the knees up under him, down on the far side with a grunt."""
    N=31;T=np.arange(N)/FPS;t={'N':N};E=T[-1]
    t['pel']=keys(T,[(0,(0,-.07,0)),(.14,(0,-.18,.03)),(.34,(-.04,.02,.06)),(.60,(-.04,.03,.04)),(.80,(0,-.10,.02)),(.88,(0,-.22,.03)),(E,(0,-.07,0))])
    tilt(t,T,[(0,6),(.14,18),(.36,34),(.60,24),(.86,18),(E,6)],[(0,9),(.14,26),(.36,44),(.60,30),(.86,26),(E,9)],[(0,12),(.14,32),(.36,52),(.60,34),(.86,34),(E,12)],[(0,9),(.2,20),(.4,30),(.7,24),(E,9)],[(0,6),(.2,8),(.4,14),(.7,22),(E,6)],yaw=[(0,-5),(.4,-16),(.7,-6),(E,-5)],roll=[(0,0),(.4,-10),(.7,-3),(E,0)])
    feet(t,T,[(0,(.27,.115,.10)),(.16,(.27,.115,.06)),(.36,(.34,.46,.10)),(.56,(.30,.50,.30)),(.76,(.27,.20,.20)),(.84,(.27,.115,.12)),(E,(.27,.115,.10))],[(0,(-.29,.115,-.10)),(.20,(-.29,.14,-.14)),(.40,(-.30,.44,-.16)),(.60,(-.30,.54,.12)),(.80,(-.29,.24,.02)),(.90,(-.29,.115,-.08)),(E,(-.29,.115,-.10))],[(0,(12,0)),(.18,(12,14)),(.38,(12,40)),(.60,(12,4)),(.84,(12,0)),(E,(12,0))],[(0,(-26,0)),(.22,(-26,30)),(.42,(-20,60)),(.64,(-20,24)),(.90,(-26,0)),(E,(-26,0))])
    hold(t,T,[(0,GUARD['g']),(.20,(-.46,.92,.40)),(.45,(-.62,1.10,.36)),(.70,(-.52,1.0,.46)),(E,GUARD['g'])],[(0,GUARD['d']),(.20,(-.42,.60,.60)),(.45,(-.55,.45,.62)),(.70,(-.45,.6,.6)),(E,GUARD['d'])],[(0,GUARD['f']),(E,GUARD['f'])],[(0,1),(.10,1),(.20,0),(.72,0),(.92,1),(E,1)],[(0,(.3,1.,.5)),(.24,(.40,.84,.70)),(.34,(.36,.74,.66)),(.56,(.40,.66,.30)),(.74,(.52,.92,.24)),(E,(.3,.9,.5))],[(0,HANG),(.26,PALM),(.56,PALM),(.8,HANG),(E,HANG)])
    t['shut']=keys(T,[(0,1),(.2,.1),(.6,.1),(.9,1),(E,1)]);t['puff']=keys(T,[(0,-.02),(.3,.04),(.86,-.18),(E,-.02)]);return t,dict(loop=False)
@clip
def push():
    """Bent to a load ahead of him, the haft across both hands."""
    N=36;h=loopT(N)*2*np.pi;b=np.sin(2*h);t=stance(N,.27,(.20,8),(-.24,-22));t['f-1']=np.array([-.28,.15,-.24]);t['Rf-1']=eul(-22+0*h,14+0*h);t['toe-1']=14+0*h
    t['pel']=np.stack([.02*np.sin(h),-.16-.015*b,.02+0*h],-1);t['Rpel']=eul(0*h,16,2*np.sin(h));t['Rsp']=eul(0*h,28+b,0);t['Rch']=eul(0*h,38+2*b,-2*np.sin(h));t['Rnk']=eul(0*h,28,0);t['Rhd']=eul(0*h,8,0)
    t['grip']=np.stack([-.30+0*h,.78+.01*b,.80+.01*b],-1);t['D']=nrm(np.array([-1.,.06,.05]));t['F']=np.array([0,-.3,1.]);t['left']=1+0*h;t['lslide']=-.36+0*h;t['el-1']=np.array([-1,-.2,-.5]);t['el1']=np.array([1,-.2,-.5]);t['shrug']=1.2+0*h;t['puff']=-.05+.05*b;return t,dict(loop=True)

def make(names=None):
    out={}
    for n,fn in C.items():
        if names and n not in names:continue
        t,o=fn();out[n]=(finish(t,o['loop']),t,o)
    return out
