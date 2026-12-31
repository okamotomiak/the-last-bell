"""Every move of the Succubus. Seconds and metres in her own space: +Z ahead, her right (the needles) at -X, her left (the goblet) at +X.
Right wrist points are for an arm of .545 from a shoulder at 1.445 and pass through kin.hers; left wrist points are where they say."""
import numpy as np
from functools import lru_cache
from kin import *
import cloth
V=lambda *a:np.array(a,float)
def track(T,v):
    if v is None:return None
    if isinstance(v,list):return keys(v,T.t,loop=T.t[-1] if T.loop else False,soft=getattr(T,'soft',False))
    v=np.asarray(v,float);return v if v.ndim==2 else np.tile(np.atleast_1d(v),(T.n,1))
STAND=dict(hips=V(0,-.012,0),hipr=V(0,-10,0),spine=V(2,3,0),chest=V(1,4,0),gaze=V(4,0,0),
    rh=V(-.300,1.125,.215),rpole=V(-1,-.35,-.75),rf=V(.12,-.62,1),rp=V(.45,-1,-.45),rc=V(.34,.26,.22,.20),rs=V(.7),
    lh=V(.400,1.345,.345),lpole=V(.8,-1,-.45),lf=V(.30,.04,1),lp=V(0,1,0),lc=V(0),cup=V(0,0),
    ro=V(.20),rr=V(0),rw=V(8),rb=V(6),rd=V(0),
    lfoot=V(.125,.095,.085),rfoot=V(-.115,.095,-.075),lyaw=V(14),ryaw=V(-22),lpitch=V(0),rpitch=V(0),ltoe=V(0),rtoe=V(0),clav=V(0,0))
def pose(T,**k):
    """Tracks over the standing pose. Hands are given in her space, or with hang= the chest carries them (1) or does not (0)."""
    hang=k.pop('hang',1.);only=k.pop('legs',True);S={**STAND,**k};g=lambda n:track(T,S[n])
    # a weight that lies on both boots: the pelvis turns, the boots do not
    T.off['base']=g('hips');T.euler('base',g('hipr'));T.euler('spine',g('spine'));T.euler('chest',g('chest'))
    G,P=T.fk('chest');c=G['chest'];o=P['chest'];want=R.from_euler('YXZ',g('gaze')[:,[1,0,2]],degrees=True)*R.from_euler('Y',-17,degrees=True);turn=(c.inv()*want).as_rotvec()
    T.rot['neck']=R.from_rotvec(turn*.45);T.rot['head']=R.from_rotvec(turn*.45).inv()*c.inv()*want
    cl=g('clav')
    for s,a in((-1,'r'),(1,'l')):
        T.euler('clav'+str(s),np.stack([np.zeros(T.n),np.zeros(T.n),s*cl[:,0 if s<0 else 1]],1))
        h=hers(s,g(a+'h')) if s<0 else g(a+'h');f,p,q=g(a+'f'),g(a+'p'),g(a+'pole');w=np.broadcast_to(np.asarray(hang,float),(T.n,)) if np.ndim(hang)<2 else hang[:,0]
        r=R.from_rotvec(c.as_rotvec()*w[:,None]);moved=c.apply(h-rest('chest'))+o
        T.arm(s,h+(moved-h)*w[:,None],r.apply(q),r.apply(f),r.apply(p))
        cu=g(a+'c');T.fingers(s,cu if cu.shape[1]==4 else cu[:,0],g(a+'s')[:,0] if a+'s' in S else 1)
        if only:T.foot(s,g(a+'foot'),g(a+'pitch')[:,0],g(a+'yaw')[:,0],g(a+'toe')[:,0],pole=(s*.10,0,1))
    side=lambda n,s:g(n+('L' if s>0 else 'R'))[:,0] if n+('L' if s>0 else 'R') in S else g(n)[:,0]
    for s in(-1,1):T.wing(s,side('ro',s),side('rr',s),side('rw',s),side('rb',s),side('rd',s))
    level(T,g('cup'));return T
def level(T,tilt=None,trust=1.):
    """She does not spill: whatever the arm does the goblet stands upright on her palm, leaning a little against each start and stop."""
    G,P=T.fk('propCup');p=P['propCup']+(0 if getattr(T,'trav',None) is None else T.trav);n=T.n
    q=np.concatenate([p[-6:-1]-(p[-1]-p[0]),p,p[1:6]+(p[-1]-p[0])]) if T.loop else np.pad(p,((5,5),(0,0)),'edge');a=np.gradient(np.gradient(q,axis=0),axis=0)*FPS**2
    a=np.stack([np.convolve(a[:,i],np.array([1,3,5,6,5,3,1])/24,'same') for i in range(3)],1)[5:-5];lean=np.clip(a*.55,-9,9);t=np.zeros((n,2)) if tilt is None else np.broadcast_to(tilt,(n,2))
    f=G['hand1'].apply(HAND[1][0]);f0=HAND[1][0];y=np.arctan2(f[:,0],f[:,2])-np.arctan2(f0[0],f0[2]);y=(y+np.pi)%(2*np.pi)-np.pi
    T.rot['propCup']=G['hand1'].inv()*R.from_euler('XZ',np.stack([lean[:,2]+t[:,0],-lean[:,0]+t[:,1]],1),degrees=True)*R.from_euler('Y',np.unwrap(y)[:,None]);return T
def wave(T,per,amp=1,ph=0):return amp*np.sin(2*np.pi*(T.t/per+ph))
def col(*a):return np.stack(np.broadcast_arrays(*[np.asarray(x,float) for x in a]),1)
def finish(T,travel=None,**k):T.pts=cloth.drape(T,travel,**k);T.travel=travel;return T

@lru_cache
def stand():
    T=Take('Stand',145,True);P=T.t[-1];b=wave(T,P/2,1,-.2);sw=wave(T,P);sl=wave(T,P,1,.18);lag=wave(T,P/2,1,-.32)
    look=[(0,(4,-6,0)),(.9,(4,-7,0)),(1.35,(3,14,-2)),(2.5,(3,16,-2)),(3.0,(5,-9,2)),(4.2,(5,-10,1))]
    cur=track(T,[(0,(.34,.26,.22,.20)),(1.25,(.32,.25,.22,.21)),(1.5,(.30,.24,.22,.22)),(1.75,(.30,.24,.22,.62)),(1.9,(.30,.24,.62,.40)),(2.05,(.30,.62,.36,.22)),(2.2,(.60,.34,.22,.20)),(2.45,(.34,.26,.22,.20)),(2.75,(.34,.26,.22,.20)),(4.2,(.34,.26,.22,.20))])
    pose(T,hips=col(.016*sw,-.012+.004*b,.004*sl),hipr=col(0,-10+1.2*sl,-1.4*sw),spine=col(2-.8*b,3-1.2*sl,.9*sw),chest=col(1-1.5*b,4+1.2*sl,.6*sw),gaze=look,
        rh=col(-.300+.006*sl,1.125+.010*lag,.215+.008*sw),lh=col(.400+.006*sw,1.345+.007*lag,.345+.006*sl),cup=col(5*wave(T,P/2,1,.1),5*wave(T,P/2,1,.35)),rc=cur,clav=col(1.2*b,1.2*b),ro=col(.20+.035*lag),rr=col(1.5*b),rb=col(6+3*lag))
    return finish(T,wind=(0,0,-.25))
def gait(T,S,duty,lift,width,strike=-14,off=46,shift=0.):
    """Ankles over the ground for one stride of S metres: a planted boot keeps still under her, rolls off its ball and swings through."""
    u=np.arange(T.n)/(T.n-1);res={}
    A=V(0,.095+LIFT,0);B=V(0,.0,.150);H=V(0,0,-.062)
    def at(ph):
        ph=ph%1;z=S*(duty/2-ph)+shift
        def roll(p,piv):
            c,s=np.cos(np.radians(p)),np.sin(np.radians(p));d=A-piv;return piv[2]-A[2]+d[1]*s+d[2]*c,d[1]*c-d[2]*s-LIFT
        if ph<duty:
            if ph<.10:p=strike*(1-ph/.10)**1.5;dz,y=roll(p,H);return z+dz,y,p,0
            p=off*ease(duty*.52,duty*1.02,ph)**1.25;dz,y=roll(p,B);return z+dz,y,p,p
    e=1e-3;a=np.array(at(duty-e));a0=np.array(at(duty-2*e));b=np.array(at(0));b0=np.array(at(e));va=(a-a0)/e;vb=(b0-b)/e
    for s,ph0 in((1,0.),(-1,.5)):
        z=np.zeros((T.n,4))
        for i,x in enumerate(u):
            ph=(x+ph0)%1
            if ph<duty-e:z[i]=at(ph);continue
            w=1-duty;t=(ph-duty)/w;h=(2*t**3-3*t**2+1)*a+(t**3-2*t**2+t)*w*va*.8+(-2*t**3+3*t**2)*b+(t**3-t**2)*w*vb*.8
            h[1]+=lift*np.sin(np.pi*min(1,t*1.08))**2*(1 if t<.93 else 0);h[2]=a[2]*(1-ease(0,.75,t))+b[2]*ease(.35,1,t)+0*t;h[3]=a[3]*(1-ease(0,.5,t));h[1]=max(h[1],.093);z[i]=h
        n='l' if s>0 else 'r';res[n+'foot']=np.stack([np.full(T.n,s*width),z[:,1],z[:,0]-.0],1);res[n+'pitch']=z[:,2:3];res[n+'toe']=z[:,3:4]
    return res,u
def walk():
    S=1.30;T=Take('Walk',33,True,S);f,u=gait(T,S,.62,.045,.075,off=40);c=lambda k,ph=0:np.cos(2*np.pi*(k*u-ph));P=T.t[-1]
    # left boot comes down at 0. She is lowest just after, highest over the standing leg, and hardly shows it above the waist
    pose(T,hips=col(.020*c(1,.31),-.040-.011*c(2,.06),.012*c(2,.2)),hipr=col(2,-7*c(1,.02),-2.4*c(1,.2)),spine=col(1.5,4*c(1,.03),1.6*c(1,.2)),chest=col(1.5+.7*c(2,.1),6.5*c(1,.05),.9*c(1,.2)),gaze=col(4+.5*c(2,.1),0*u,0*u),
        rh=col(-.31,1.11+.008*c(2,.15),.16+.075*c(1,.08)),rf=col(.10+0*u,-.75+.12*c(1,.05),1+0*u),lh=col(.395,1.335+.010*c(2,.2),.345-.022*c(1,.05)),
        ro=col(.17+.02*c(2,.3)),rr=col(-1.5*c(2,.12)),rw=V(12),rb=col(5+4*c(2,.35)),lyaw=V(6),ryaw=V(-8),clav=col(1.5+1*c(2,.2),1.5+1*c(2,.2)),**f)
    return finish(T,travel=np.outer(u,V(0,0,S)))
def glide():
    """Her pace on the march, over 2 m/s: long low strides, a wingbeat under each, so that she seems to be carried."""
    S=2.15;T=Take('Glide',29,True,S);f,u=gait(T,S,.47,.075,.065,strike=-10,off=50,shift=-.04);c=lambda k,ph=0:np.cos(2*np.pi*(k*u-ph))
    pose(T,hips=col(.014*c(1,.25),-.086-.020*c(2,.10),.01*c(2,.3)),hipr=col(9,-9*c(1,.0),-2.5*c(1,.2)),spine=col(4,5*c(1,.02),1.5*c(1,.2)),chest=col(1+1.2*c(2,.15),8*c(1,.04),.8*c(1,.2)),gaze=col(5+.8*c(2,.15),0*u,0*u),
        rh=col(-.38,1.13-.010*c(1,.05),.02+.10*c(1,.05)),rf=col(-.25+0*u,-.55+.15*c(1,.05),1+0*u),rp=V(.3,-1,-.5),rc=V(.16,.12,.10,.10),rs=V(1.05),lh=col(.40,1.36+.012*c(2,.2),.330-.028*c(1,.05)),
        ro=col(.40+.07*c(2,.18)),rr=col(9+9*c(2,.28)),rw=col(10-5*c(2,.2)),rb=col(6+12*c(2,.02)),lyaw=V(4),ryaw=V(-5),clav=col(2+1.5*c(2,.25),2+1.5*c(2,.25)),**f)
    return finish(T,travel=np.outer(u,V(0,0,S)))
def run():
    S=2.9;T=Take('Run',25,True,S);f,u=gait(T,S,.32,.17,.060,strike=-4,off=52,shift=-.05);c=lambda k,ph=0:np.cos(2*np.pi*(k*u-ph))
    pose(T,hips=col(.012*c(1,.2),-.080-.030*c(2,.14),0*u),hipr=col(12,-11*c(1,.0),-3*c(1,.15)),spine=col(5,7*c(1,.02),2*c(1,.15)),chest=col(4+1.5*c(2,.2),12*c(1,.04),1*c(1,.15)),gaze=col(6+1*c(2,.2),0*u,0*u),
        rh=col(-.275,1.20-.05*c(1,.05),.12+.19*c(1,.05)),rf=col(.2+0*u,.1-.35*c(1,.05),1+0*u),rp=V(.9,-.5,0),rpole=V(-.6,-.3,-1),
        lh=col(.385,1.375+.016*c(2,.2),.300-.040*c(1,.05)),lf=V(.2,.04,1),
        ro=col(.16+.05*c(2,.3)),rr=col(6-3*c(2,.1)),rw=V(26),rb=col(2+6*c(2,.35)),lyaw=V(3),ryaw=V(-3),**f)
    return finish(T,travel=np.outer(u,V(0,0,S)))
def rake():
    """The claw comes over the shoulder and down across whoever stands in front. It lands at .66 s, of 1.2."""
    T=Take('Strike',37)
    pose(T,hang=0,hips=[(0,STAND['hips']),(.26,(-.03,-.05,-.075)),(.46,(-.01,-.05,.03)),(.66,(.03,-.115,.215)),(.80,(.035,-.120,.225)),(1.2,STAND['hips'])],
        hipr=[(0,STAND['hipr']),(.28,(-4,-30,2)),(.46,(3,-22,0)),(.66,(12,20,-3)),(.80,(13,27,-3)),(1.2,STAND['hipr'])],
        spine=[(0,STAND['spine']),(.30,(-7,-12,3)),(.48,(-4,-8,2)),(.66,(9,13,-3)),(.80,(11,16,-3)),(1.2,STAND['spine'])],
        chest=[(0,STAND['chest']),(.32,(-9,-17,4)),(.50,(-6,-12,3)),(.66,(9,16,-4)),(.80,(12,20,-4)),(1.2,STAND['chest'])],
        gaze=[(0,(4,0,0)),(.30,(3,2,3)),(.66,(10,0,-3)),(.85,(8,4,-2)),(1.2,(4,0,0))],
        rh=[(0,tuple(STAND['rh'])),(.16,(-.42,1.36,.10)),(.33,(-.42,1.80,-.13)),(.47,(-.36,1.88,.06)),(.57,(-.22,1.62,.52)),(.66,(-.08,1.25,.76)),(.77,(.02,.98,.72)),(.90,(-.02,.98,.56)),(1.2,tuple(STAND['rh']))],
        rpole=[(0,STAND['rpole']),(.33,(-1,-.1,-.3)),(.55,(-1,.1,.1)),(.70,(-1,.1,.1)),(.85,(-1,.0,.0)),(1.2,STAND['rpole'])],
        rf=[(0,STAND['rf']),(.10,(.12,.15,1)),(.20,(.02,.75,.60)),(.33,(.10,.75,-.55)),(.47,(.10,.95,.1)),(.58,(.25,.25,1)),(.66,(.45,-.55,.8)),(.78,(.7,-.75,.35)),(1.2,STAND['rf'])],
        rp=[(0,STAND['rp']),(.10,(.45,-.88,.08)),(.20,(.55,-.50,.62)),(.33,(.3,.5,.8)),(.47,(.15,-.1,1)),(.58,(.35,-1,.2)),(.66,(.55,-.75,-.45)),(.78,(.4,-.2,-.9)),(1.2,STAND['rp'])],
        rc=[(0,STAND['rc']),(.30,(.10,.05,.05,.10)),(.52,(.22,.20,.20,.22)),(.66,(.45,.45,.45,.45)),(.80,(.62,.60,.58,.56)),(1.2,STAND['rc'])],rs=[(0,(.6,)),(.35,(1.5,)),(.66,(1.2,)),(1.2,(.6,))],
        lh=[(0,STAND['lh']),(.30,(.335,1.42,.40)),(.66,(.53,1.30,.26)),(.85,(.54,1.29,.27)),(1.2,STAND['lh'])],lf=[(0,STAND['lf']),(.30,(.1,.04,1)),(.66,(.9,.04,.8)),(.85,(.9,.04,.8)),(1.2,STAND['lf'])],
        ro=[(0,(.20,)),(.30,(.74,)),(.46,(.80,)),(.68,(.36,)),(.85,(.34,)),(1.2,(.20,))],rr=[(0,(0,)),(.32,(16,)),(.66,(-4,)),(1.2,(0,))],rw=[(0,(8,)),(.32,(2,)),(.66,(24,)),(1.2,(8,))],rb=[(0,(6,)),(.3,(-6,)),(.55,(16,)),(.8,(4,)),(1.2,(6,))],
        lfoot=[(0,STAND['lfoot']),(.30,STAND['lfoot']),(.42,(.13,.15,.24)),(.56,(.135,.095,.42)),(.86,(.135,.095,.42)),(1.0,(.13,.135,.26)),(1.15,STAND['lfoot'])],lpitch=[(0,(0,)),(.30,(0,)),(.40,(12,)),(.52,(-10,)),(.58,(0,)),(.86,(0,)),(.96,(14,)),(1.15,(0,))],
        rpitch=[(0,(0,)),(.40,(0,)),(.66,(26,)),(.82,(26,)),(1.1,(0,))],rtoe=[(0,(0,)),(.40,(0,)),(.66,(26,)),(.82,(26,)),(1.1,(0,))],
        rfoot=[(0,STAND['rfoot']),(.40,STAND['rfoot']),(.66,(-.115,.145,-.045)),(.82,(-.115,.145,-.045)),(1.1,STAND['rfoot'])],clav=[(0,(0,0)),(.33,(-14,0)),(.66,(4,0)),(1.2,(0,0))])
    return cloth.join(finish(T),(stand(),0),(stand(),0))
def thrust():
    """Every other blow: coiled low behind her wings, then the talons straight for the throat as the wings snap open."""
    T=Take('Thrust',37)
    pose(T,hang=0,hips=[(0,STAND['hips']),(.30,(-.02,-.095,-.10)),(.48,(-.01,-.09,-.05)),(.66,(.01,-.125,.24)),(.78,(.01,-.125,.245)),(1.2,STAND['hips'])],
        hipr=[(0,STAND['hipr']),(.32,(4,-42,0)),(.50,(5,-34,0)),(.66,(10,24,0)),(.78,(10,26,0)),(1.2,STAND['hipr'])],
        spine=[(0,STAND['spine']),(.32,(8,-10,0)),(.66,(6,12,0)),(.78,(6,13,0)),(1.2,STAND['spine'])],chest=[(0,STAND['chest']),(.34,(10,-14,0)),(.66,(2,18,0)),(.78,(2,19,0)),(1.2,STAND['chest'])],
        gaze=[(0,(4,0,0)),(.32,(9,4,0)),(.66,(2,0,0)),(1.2,(4,0,0))],
        rh=[(0,tuple(STAND['rh'])),(.34,(-.45,1.14,-.22)),(.47,(-.46,1.12,-.10)),(.56,(-.36,1.24,.36)),(.66,(-.06,1.42,.95)),(.76,(-.05,1.42,.96)),(.94,(-.22,1.24,.52)),(1.2,tuple(STAND['rh']))],
        rpole=[(0,STAND['rpole']),(.34,(-.7,.1,-1)),(.50,(-1,-.2,-.5)),(.66,(-1,-.9,0)),(1.2,STAND['rpole'])],
        rf=[(0,STAND['rf']),(.34,(.15,.12,1)),(.66,(.02,.05,1)),(.80,(.0,-.1,1)),(1.2,STAND['rf'])],rp=[(0,STAND['rp']),(.34,(1,-.2,0)),(.52,(.8,-.6,0)),(.66,(.1,-1,0)),(1.2,STAND['rp'])],
        rc=[(0,STAND['rc']),(.34,(.12,.10,.10,.12)),(.62,(.05,.04,.04,.05)),(.70,(.42,.42,.42,.42)),(.84,(.55,.55,.55,.55)),(1.2,STAND['rc'])],rs=[(0,(.6,)),(.34,(-.4,)),(.62,(-.3,)),(.72,(.9,)),(1.2,(.6,))],
        lh=[(0,STAND['lh']),(.34,(.34,1.30,.36)),(.66,(.55,1.36,.20)),(.80,(.55,1.35,.20)),(1.2,STAND['lh'])],lf=[(0,STAND['lf']),(.34,(.15,.04,1)),(.66,(1,.04,.55)),(.80,(1,.04,.55)),(1.2,STAND['lf'])],
        ro=[(0,(.20,)),(.36,(.04,)),(.52,(.10,)),(.70,(.92,)),(.84,(.90,)),(1.2,(.20,))],rr=[(0,(0,)),(.36,(-10,)),(.70,(12,)),(1.2,(0,))],rw=[(0,(8,)),(.36,(-22,)),(.50,(-20,)),(.70,(10,)),(1.2,(8,))],rb=[(0,(6,)),(.36,(16,)),(.62,(26,)),(.78,(-6,)),(1.2,(6,))],
        lfoot=[(0,STAND['lfoot']),(.36,STAND['lfoot']),(.48,(.13,.14,.27)),(.60,(.135,.095,.46)),(.84,(.135,.095,.46)),(1.0,(.13,.14,.27)),(1.15,STAND['lfoot'])],lpitch=[(0,(0,)),(.36,(0,)),(.44,(12,)),(.55,(-10,)),(.62,(0,)),(.84,(0,)),(.94,(14,)),(1.15,(0,))],
        rpitch=[(0,(0,)),(.44,(0,)),(.66,(34,)),(.82,(34,)),(1.1,(0,))],rtoe=[(0,(0,)),(.44,(0,)),(.66,(34,)),(.82,(34,)),(1.1,(0,))],
        rfoot=[(0,STAND['rfoot']),(.44,STAND['rfoot']),(.66,(-.115,.158,-.035)),(.82,(-.115,.158,-.035)),(1.1,STAND['rfoot'])],clav=[(0,(0,0)),(.66,(6,0)),(1.2,(0,0))])
    return cloth.join(finish(T),(stand(),0),(stand(),0))
CALLP=1.25
HELD=dict(rh=(-.215,1.245,.27),rf=(.45,.80,.45),rp=(.55,.35,-1),rpole=(-.7,-1,-.35),lh=(.44,1.47,.34),lf=(.45,.04,1),lpole=(.9,-1,-.3))
def call():
    """A toast to the one she has picked: the goblet lifted to them over a small bow. Then the needles open towards them and beckon, one after the other, and are drawn shut. At the end they are hers."""
    T=Take('Cast',39);T.t=T.t*(CALLP/T.t[-1]);H=HELD
    pose(T,hang=0,hips=[(0,STAND['hips']),(.22,(.01,.0,-.02)),(.55,(0,-.045,.055)),(.80,(0,-.05,.06)),(1.25,(0,-.03,-.045))],
        hipr=[(0,STAND['hipr']),(.22,(-2,4,0)),(.58,(5,-12,0)),(.80,(5,-13,0)),(1.25,(-3,-6,0))],spine=[(0,STAND['spine']),(.22,(-4,2,0)),(.58,(5,-4,0)),(.85,(4,-5,0)),(1.25,(-6,-2,0))],
        chest=[(0,STAND['chest']),(.22,(-6,3,0)),(.58,(5,-8,0)),(.85,(3,-9,0)),(1.25,(-9,-4,0))],gaze=[(0,(4,0,0)),(.22,(-4,-4,5)),(.34,(-3,-3,5)),(.58,(6,0,0)),(.85,(7,0,-3)),(1.25,(5,0,-7))],
        rh=[(0,tuple(STAND['rh'])),(.18,(-.235,1.72,.175)),(.31,(-.225,1.735,.185)),(.44,(-.42,1.72,.42)),(.58,(-.24,1.46,.66)),(.78,(-.20,1.45,.68)),(.98,(-.19,1.33,.50)),(1.14,(-.21,1.25,.29)),(1.25,H['rh'])],
        rpole=[(0,STAND['rpole']),(.20,(-1,-.15,-.1)),(.44,(-.8,-.8,-.2)),(.60,(-.45,-1,0)),(1.25,H['rpole'])],
        rf=[(0,STAND['rf']),(.18,(-.05,1,.12)),(.31,(-.12,1,.20)),(.44,(-.35,.75,.6)),(.58,(.05,.10,1)),(.78,(.05,.16,1)),(1.0,(.2,.45,.85)),(1.25,H['rf'])],
        rp=[(0,STAND['rp']),(.18,(.55,-.2,1)),(.31,(.6,-.15,1)),(.44,(.6,-.1,.8)),(.58,(.35,1,-.1)),(.78,(.25,1,-.2)),(1.0,(.4,.8,-.6)),(1.25,H['rp'])],
        rc=[(0,STAND['rc']),(.18,(.02,.02,.02,.04)),(.31,(.02,.02,.02,.04)),(.46,(.04,.04,.06,.10)),(.62,(.10,.10,.12,.15)),(.74,(.10,.12,.20,.42)),(.86,(.14,.24,.48,.70)),(.98,(.34,.52,.72,.85)),(1.12,(.62,.72,.82,.90)),(1.25,(.78,.82,.86,.90))],
        rs=[(0,(.6,)),(.18,(-.3,)),(.31,(-.3,)),(.50,(1.5,)),(.70,(1.4,)),(1.1,(.2,)),(1.25,(0,))],
        lh=[(0,STAND['lh']),(.24,(.33,1.62,.44)),(.40,(.33,1.63,.46)),(.66,(.45,1.44,.36)),(.85,(.455,1.44,.35)),(1.25,H['lh'])],
        lf=[(0,STAND['lf']),(.24,(.15,.04,1)),(.40,(.15,.04,1)),(.66,(.45,.04,1)),(1.25,H['lf'])],lpole=[(0,STAND['lpole']),(.3,(.9,-1,-.1)),(1.25,H['lpole'])],cup=[(0,(0,0)),(.26,(-9,0)),(.42,(-9,0)),(.66,(0,0)),(1.25,(0,8))],
        ro=[(0,(.20,)),(.20,(.30,)),(.34,(.34,)),(.60,(.96,)),(.85,(.98,)),(1.25,(.84,))],rr=[(0,(0,)),(.26,(-6,)),(.60,(15,)),(.90,(17,)),(1.25,(10,))],rw=[(0,(8,)),(.28,(14,)),(.60,(-9,)),(1.25,(-16,))],rb=[(0,(6,)),(.28,(-2,)),(.46,(20,)),(.70,(2,)),(.9,(6,)),(1.25,(17,))],
        clav=[(0,(0,0)),(.18,(-8,-4)),(.46,(-2,-4)),(1.25,(-3,-4))])
    return cloth.join(finish(T,wind=(0,0,-.2)),(stand(),0),(hold(),0),last=.2)
@lru_cache
def hold():
    """What is hers she keeps: the fist shut on nothing, hauling, and the goblet turned slowly in the other palm while they come."""
    T=Take('Hold',47,True);P=T.t[-1];p=wave(T,P,1,-.25);q=wave(T,P/2);h=HELD;s=.5+.5*p # one long haul a round
    pose(T,hang=0,hips=col(0*p,-.030-.006*p,-.045-.012*p),hipr=col(-3-.8*p,-6-2*p,0*p),spine=col(-6-1.5*p,-2-2*p,0*p),chest=col(-9-2*p,-4-3*p,0*p),gaze=col(5+0*p,0*p,-7+2*p),
        rh=V(*h['rh'])+np.outer(p,V(-.012,-.018,-.050))+np.outer(q,V(.002,.003,0)),rf=h['rf'],rp=h['rp'],rpole=h['rpole'],rc=V(.78,.82,.86,.90)+np.outer(p,V(.06,.05,.04,.04)),rs=V(0),
        lh=V(*h['lh'])+np.outer(wave(T,P,1,.1),V(0,.012,-.008)),lf=h['lf'],cup=col(8*wave(T,P/2,1,.0),8*wave(T,P/2,1,.25)),lpole=h['lpole'],
        ro=col(.84+.05*p),rr=col(10+3*p),rw=col(-16-2*p),rb=col(17+5*q),clav=V(-3,-4))
    return finish(T,wind=(0,0,.5))
def ring():
    """At the castle's bell: she hauls the rope with the one hand and her whole weight, wings beating down with each pull. The goblet stays out of it."""
    T=Take('Ring',44,True);P=T.t[-1];u=T.t/P;c=np.cos(2*np.pi*u) # 1: reaching up, -1: hauled down
    d=np.interp(u,[0,.12,.45,.62,1],[0,.04,1,1,0]);d=ease(0,1,d)
    k=lambda a,b:np.asarray(a,float)+np.outer(d,np.asarray(b,float)-np.asarray(a,float))
    pose(T,hang=0,hips=k((0,.012,.03),(0,-.20,-.055)),hipr=k((1,-4,0),(13,-4,0)),spine=k((-7,0,0),(13,2,0)),chest=k((-9,0,0),(13,4,0)),gaze=k((-26,0,0),(-6,3,0)),
        rh=k((-.03,1.90,.31),(-.045,1.20,.30)),lh=k((.44,1.50,.32),(.44,1.24,.30)),rpole=V(-1,-.4,-.3),rf=k((.75,.5,.3),(.8,.1,.5)),rp=V(.2,-.3,-1),lf=V(.5,.04,1),
        rc=V(.72),rs=V(0),ro=k((.72,),(.42,)),rr=k((20,),(-12,)),rw=k((0,),(16,)),rb=col(10*np.sin(2*np.pi*u-.6)),clav=k((-18,-18),(4,4)),
        lfoot=V(.13,.095,.10),rfoot=V(-.13,.095,-.06),rpitch=k((14,),(0,)),lpitch=k((10,),(0,)),rtoe=k((14,),(0,)),ltoe=k((10,),(0,)))
    for s,a,z in((1,'l',.10),(-1,'r',-.06)): # on the balls of her feet at the top
        p=np.radians((10 if s>0 else 14)*(1-d));T.foot(s,col(s*.13,.095*np.cos(p)+.12*np.sin(p),z+.12-.12*np.cos(p)+.095*np.sin(p)-0),np.degrees(p),s*12,np.degrees(p))
    return finish(T)
def climb():
    """Up a ladder: one hand and both boots, and the wings beat for the hand that will not put down its goblet. One round is two rungs each."""
    T=Take('Climb',33,True);u=T.t/T.t[-1];S=.658
    def limb(ph,lo,hi):
        x=(u+ph)%1;hold=.64;y=np.where(x<hold,hi-(hi-lo)*(x/hold),lo+(hi-lo)*ease(hold,1,x));out=np.where(x<hold,0,np.sin(np.pi*np.clip((x-hold)/(1-hold),0,1)));return y,out
    ry,ro=limb(0,1.42,1.42+S*.64);ly,lo=limb(.5,1.42,1.42+S*.64);rf,rfo=limb(.55,.13,.13+S*.64);lf,lfo=limb(.05,.13,.13+S*.64);sw=np.sin(2*np.pi*u+.6)
    pose(T,hang=0,hips=col(-.030*sw,-.04+.015*np.cos(4*np.pi*u),.0*u),hipr=col(4,0*u,4*sw),spine=col(4,3*sw,-3*sw),chest=col(2,5*sw,-4*sw),gaze=col(-22+0*u,0*u,0*u),
        rh=col(-.17,ry,.36-.10*ro),lh=col(.43+0*u,1.40+.012*sw,.20+0*u),rpole=V(-1,-.7,-.4),rf=V(.35,.75,.75),lf=V(.8,.04,.8),rp=V(.1,-.6,1),rc=col(*[.62-.5*ro]*4),
        rfoot=col(-.12,rf,.27-.12*rfo),lfoot=col(.12,lf,.27-.12*lfo),rpitch=col(10*rfo),lpitch=col(10*lfo),lyaw=V(8),ryaw=V(-8),ro=col(.40+.10*np.sin(4*np.pi*u)),rw=V(6),rr=col(2+13*np.sin(4*np.pi*u+.5)),rb=col(4+10*np.sin(4*np.pi*u+2.0)))
    return finish(T,travel=np.outer(u,V(0,S,0)),floor=-9)
def cower():
    """Not fear of hers so much as shelter: down on one knee with both wings closed in front like a door."""
    T=Take('Cower',61,True);P=T.t[-1];b=wave(T,P/2);q=wave(T,P,1,.1);sh=wave(T,P/10,.5)*(.5+.5*wave(T,P))
    pose(T,hang=0,hips=col(0*b,-.42+.006*b,-.10+0*b),hipr=col(16+0*b,-6+q,0*b),spine=col(16-1*b,2+0*b,0*b),chest=col(14-2*b,4+0*b,0*b),gaze=col(20+2*b,10*q,4*q),
        rh=V(-.14,.93,.60)+np.outer(b,V(0,.006,0)),rf=V(.25,1,.12),rp=V(.5,.1,-1),rpole=V(-1,-.8,0),rc=V(.22,.18,.18,.22),rs=V(1),lh=V(.30,1.00,.42)+np.outer(b,V(0,.004,0)),lf=V(-.1,.04,1),lpole=V(.9,-.8,-.3),
        lfoot=V(.14,.095,.22),rfoot=V(-.12,.175,-.38),rpitch=V(50),rtoe=V(50),ltoe=V(0),ro=col(.72+.02*b),rr=col(-6+sh),rw=col(-92+2*b),rb=col(26+2*b+sh))
    return finish(T,floor=.12)
def push():
    """The palm to a load: a low lean with the drive coming from the back leg, the goblet carried behind the shoulder."""
    S=.70;T=Take('Push',45,True,S);f,u=gait(T,S,.66,.05,.10,strike=0,off=46,shift=-.32);c=lambda k,ph=0:np.cos(2*np.pi*(k*u-ph))
    pose(T,hang=0,hips=col(.016*c(1,.31),-.155-.012*c(2,.06),-.10+.012*c(2,.3)),hipr=col(26,-6*c(1,0),-2*c(1,.2)),spine=col(12,4*c(1,.03),0*u),chest=col(6+2*c(2,.2),4*c(1,.05),0*u),gaze=col(16+2*c(2,.2),0*u,0*u),
        rh=V(-.16,1.17,.60),lh=col(.46+0*u,1.13+.01*c(2,.2),.30+0*u),rf=V(.1,.8,.45),lf=V(.9,.04,.8),rp=V(0,-.3,1),rpole=V(-1,-.7,-.2),rc=V(.12),
        ro=col(.22+.05*c(2,.3)),rr=col(4+3*c(2,.2)),rw=V(20),lyaw=V(6),ryaw=V(-6),**f)
    return finish(T,travel=np.outer(u,V(0,0,S)))
def flinch():
    """What a blow adds: she is knocked back a hand's breadth and hisses. Stored from standing to standing."""
    T=Take('Hit',15)
    pose(T,hang=0,rh=[(0,tuple(STAND['rh'])),(.12,(-.33,1.28,.16)),(.46,tuple(STAND['rh']))],lh=[(0,STAND['lh']),(.12,(.46,1.40,.27)),(.46,STAND['lh'])],cup=[(0,(0,0)),(.10,(-16,10)),(.22,(9,-5)),(.34,(-4,2)),(.46,(0,0))],
        hips=[(0,STAND['hips']),(.10,(.02,-.045,-.055)),(.24,(.015,-.05,-.045)),(.46,STAND['hips'])],hipr=[(0,STAND['hipr']),(.10,(-4,4,3)),(.46,STAND['hipr'])],
        spine=[(0,STAND['spine']),(.10,(10,14,4)),(.24,(9,10,3)),(.46,STAND['spine'])],chest=[(0,STAND['chest']),(.10,(12,18,6)),(.24,(10,12,4)),(.46,STAND['chest'])],gaze=[(0,(4,0,0)),(.09,(18,24,10)),(.26,(8,4,3)),(.46,(4,0,0))],
        ro=[(0,(.20,)),(.14,(.52,)),(.3,(.42,)),(.46,(.20,))],rr=[(0,(0,)),(.14,(12,)),(.46,(0,))],rc=[(0,STAND['rc']),(.1,(.05,.05,.05,.05)),(.46,STAND['rc'])])
    return cloth.join(finish(T),(stand(),0),(stand(),0),last=.2)
def spill(T,at):
    """The one time she lets go of it: from there the goblet falls, rings on the stones once and rolls to rest beside her hand."""
    level(T);G,P=T.fk('propCup');t=T.t;p0=np.array([np.interp(at,t,P['propCup'][:,i]) for i in range(3)]);e=.03;v0=np.array([(np.interp(at,t,P['propCup'][:,i])-np.interp(at-e,t,P['propCup'][:,i]))/e for i in range(3)])*[.6,.5,.6]+[.10,.2,.25]
    rad=.095;u=np.maximum(0,t-at);land=(v0[1]+np.sqrt(v0[1]**2+2*9.81*(p0[1]-rad-.02)))/9.81;v2=1.1;hop=2*v2/9.81
    y=np.where(u<land,p0[1]+v0[1]*u-4.905*u*u,np.where(u<land+hop,rad+.02+v2*(u-land)-4.905*(u-land)**2,rad+.02))
    far=np.where(u<land,u,land+(1-np.exp(-(np.maximum(u,land)-land)*4))*.16);x=p0[0]+v0[0]*far;z=p0[2]+v0[2]*far
    turn=np.interp(u,[0,land,land+hop,land+hop+.35,9],[0,62,96,101,101]);roll=np.where(u<land,0,70*(1-np.exp(-(np.maximum(u,land)-land)*3.5)))
    q=R.from_euler('Y',25,degrees=True)*R.from_euler('X',turn[:,None],degrees=True)*R.from_euler('Y',roll[:,None],degrees=True)
    A_=T.rot['propCup'].as_quat();o0=T.off['propCup'].copy();mid=np.array([0,.075,0]) # it turns about the bowl, not the foot
    w=ease(at,at+.05,t);pos=np.stack([x,y,z],1);foot=np.where((u<land)[:,None],pos,pos)-0;T.place('propCup',foot,q);B=T.rot['propCup'].as_quat();B=B*np.where(np.sum(A_*B,1)<0,-1,1)[:,None]
    T.rot['propCup']=R.from_quat(A_*(1-w[:,None])+B*w[:,None]);T.off['propCup']=o0*(1-w[:,None])+T.off['propCup']*w[:,None]
@lru_cache
def die(name='Death',n=67,pace=1.):
    """Her knees go, the wings open once to hold her up and fail, and she comes down on her side with one of them over her."""
    T=Take(name,n);T.t=T.t*pace
    # the whole of her goes over about her knees, forwards and to her right
    B=[(0,(0,0,0)),(.14,(-3,0,0)),(.42,(8,-6,0)),(.62,(12,-10,2)),(.90,(34,-16,12)),(1.14,(74,-26,30)),(1.24,(83,-28,34)),(1.36,(80,-28,33)),(1.5,(82,-28,34)),(2.2,(82,-28,34))]
    HY=[(0,(0,-.012,0)),(.14,(0,-.03,-.05)),(.44,(0,-.42,-.03)),(.54,(0,-.475,.0)),(.66,(0,-.465,.02)),(.90,(-.03,-.60,.12)),(1.14,(-.08,-.735,.26)),(1.24,(-.09,-.752,.28)),(1.36,(-.09,-.738,.28)),(1.5,(-.09,-.750,.28)),(2.2,(-.09,-.752,.28))]
    T.off['base']=track(T,HY);T.euler('base',track(T,B))
    T.euler('spine',track(T,[(0,(2,3,0)),(.16,(-10,8,3)),(.5,(12,0,0)),(.66,(16,0,0)),(.9,(-4,4,4)),(1.2,(4,8,8)),(2.2,(5,8,9))]));T.euler('chest',track(T,[(0,(1,4,0)),(.16,(-13,10,4)),(.5,(16,0,0)),(.66,(20,0,0)),(.9,(-8,6,2)),(1.2,(-3,10,4)),(2.2,(-2,10,5))]))
    T.euler('neck',track(T,[(0,(0,0,0)),(.13,(-8,4,3)),(.52,(12,0,4)),(.9,(-8,4,0)),(1.22,(8,12,8)),(1.4,(-2,14,6)),(2.2,(4,14,8))]));T.euler('head',track(T,[(0,(2,0,0)),(.13,(-9,4,4)),(.52,(16,0,4)),(.9,(-10,6,0)),(1.22,(10,14,10)),(1.4,(0,16,8)),(2.2,(6,18,12))]))
    z=lambda k:T.fk()[1][k]
    for s in(-1,1):T.euler('clav'+str(s),(0,0,0))
    a=lambda ks:track(T,ks)
    r=lambda *p:tuple(hers(-1,p))
    T.arm(-1,a([(0,r(*STAND['rh'])),(.16,r(-.36,1.30,.26)),(.48,(-.42,.80,.24)),(.66,(-.38,.62,.32)),(.90,(-.40,.36,.62)),(1.12,(-.42,.20,.84)),(1.25,(-.40,.155,.86)),(2.2,(-.40,.155,.86))]),a([(0,STAND['rpole']),(.9,(-1,.4,-.2)),(2.2,(-1,.5,.2))]),a([(0,STAND['rf']),(.16,(-.2,.8,.7)),(.46,(-.1,-1,.4)),(1.1,(-.2,-.12,1)),(2.2,(-.3,-.06,1))]),a([(0,STAND['rp']),(.16,(.2,-.4,1)),(.46,(.6,0,-.6)),(1.1,(0,-1,-.1)),(2.2,(0,-1,-.1))]))
    T.arm(1,a([(0,STAND['lh']),(.16,(.50,1.50,.22)),(.34,(.52,1.20,.30)),(.50,(.46,.84,.34)),(.66,(.44,.70,.36)),(.90,(.36,.58,.50)),(1.14,(.16,.30,.78)),(1.26,(.15,.21,.80)),(2.2,(.15,.20,.80))]),a([(0,STAND['lpole']),(.9,(1,.3,-.4)),(2.2,(.5,1,-.5))]),a([(0,STAND['lf']),(.30,(.6,.1,.8)),(.60,(.5,-.4,.8)),(1.1,(-.1,-.3,.95)),(2.2,(-.3,-.12,1))]),a([(0,STAND['lp']),(.30,(-.1,1,0)),(.55,(-.9,.5,.3)),(.8,(-1,-.3,0)),(1.1,(-.5,-.9,0)),(2.2,(-.3,-1,0))]))
    T.fingers(-1,a([(0,STAND['rc']),(.15,(.05,.05,.05,.05)),(.46,(.5,.5,.5,.5)),(1.2,(.15,.12,.12,.15)),(1.7,(.42,.40,.42,.46)),(2.2,(.44,.42,.44,.48))]),a([(0,(.6,)),(.15,(1.4,)),(2.2,(.7,))])[:,0]);T.fingers(1,a([(0,(0,)),(.3,(-.12,)),(1.2,(.1,)),(1.5,(.3,)),(2.2,(.32,))])[:,0])
    T.foot(1,a([(0,STAND['lfoot']),(.2,STAND['lfoot']),(.50,(.13,.14,-.32)),(.9,(.14,.13,-.33)),(1.2,(.10,.08,-.44)),(1.45,(.10,.03,-.47)),(2.2,(.10,.03,-.47))]),a([(0,(0,)),(.2,(0,)),(.48,(68,)),(.9,(74,)),(1.2,(118,)),(1.5,(146,)),(2.2,(150,))])[:,0],0,a([(0,(0,)),(.2,(0,)),(.48,(60,)),(.9,(40,)),(1.2,(0,)),(2.2,(0,))])[:,0],pole=a([(0,(.1,0,1)),(.5,(.12,-.3,1)),(1.2,(.5,-.4,1)),(2.2,(.5,-.4,1))]))
    T.foot(-1,a([(0,STAND['rfoot']),(.2,STAND['rfoot']),(.50,(-.14,.14,-.42)),(.9,(-.15,.13,-.44)),(1.2,(-.20,.07,-.56)),(1.45,(-.20,.02,-.58)),(2.2,(-.20,.02,-.58))]),a([(0,(0,)),(.2,(0,)),(.48,(68,)),(.9,(76,)),(1.2,(122,)),(1.5,(150,)),(2.2,(154,))])[:,0],0,a([(0,(0,)),(.2,(0,)),(.48,(60,)),(.9,(40,)),(1.2,(0,)),(2.2,(0,))])[:,0],pole=a([(0,(-.1,0,1)),(.5,(-.12,-.3,1)),(1.2,(-.7,-.2,1)),(2.2,(-.7,-.2,1))]))
    spill(T,.40)
    w=lambda *k:a([(t,(x,)) for t,x in k])[:,0]
    T.wing(1,w((0,.2),(.18,.70),(.40,.88),(.62,.70),(.90,.66),(1.2,.72),(1.5,.78),(2.2,.78)),w((0,0),(.2,18),(.45,26),(.7,-2),(1.0,8),(1.25,-8),(1.5,-14),(2.2,-15)),w((0,8),(.4,0),(.9,-6),(1.2,14),(1.42,-56),(1.55,-51),(1.75,-60),(2.2,-61)),w((0,6),(.3,18),(.6,-4),(1.0,-14),(1.3,10),(1.6,2),(2.2,2)))
    T.wing(-1,w((0,.2),(.18,.70),(.40,.88),(.62,.66),(.90,.45),(1.2,.30),(2.2,.28)),w((0,0),(.2,18),(.45,26),(.7,-2),(1.2,-6),(2.2,-8)),w((0,8),(.4,0),(.9,8),(1.2,-14),(1.4,-43),(2.2,-46)),w((0,6),(.3,18),(.6,-4),(1.0,-8),(1.3,4),(2.2,2)))
    return cloth.join(finish(T,stiff=dict(gown=.22,panel=.3,mane=.3,tail=.3,braid=.3,ribbon=.4),low=.05,floor=.045,limp=np.interp(T.t,[0,.75,1.05,1.3,3],[1,1,.25,.03,.03])),(stand(),0),None)
def fall():
    """The same fall, sooner over: it must end just as Death does."""
    from scipy.spatial.transform import Slerp
    D=die();T=Take('Fall',40);x=np.linspace(0,D.n-1,T.n);g=np.arange(D.n);T.pts=D.pts
    for k in NAMES:T.rot[k]=Slerp(g,D.rot[k])(x);T.off[k]=np.stack([np.interp(x,g,D.off[k][:,i]) for i in range(3)],1)
    return T
def rise():
    """Up again in .7 s: the hands under her, a knee, and one great downbeat of the wings does the rest."""
    T=Take('Rise',22);D=die();S=stand();t=T.t;w=[1-ease(0,.36,t),None,ease(.26,.70,t)]
    for k in NAMES:
        a,b,c=(Q.rot[k][i].as_quat() for Q,i in((D,66),(D,20),(S,0)))
        b=b if b@a>=0 else -b;c=c if c@b>=0 else -c;x=ease(.0,.40,t)[:,None];y=ease(.26,.70,t)[:,None]
        q=(a*(1-x)+b*x)*(1-y)+c*y;T.rot[k]=R.from_quat(q)
        T.off[k]=(D.off[k][66]*(1-x)+D.off[k][20]*x)*(1-y)+S.off[k][0]*y
    for s,n in((1,'l'),(-1,'r')): # boots come under her and stay there
        f0=D.fk()[1]['foot'+str(s)];g=keys([(0,f0[66]),(.20,(s*.13,.16,-.10)),(.34,STAND[n+'foot']),(.70,STAND[n+'foot'])],t);p=keys([(0,(152.,)),(.12,(92,)),(.20,(50,)),(.36,(0,)),(.7,(0,))],t)[:,0]
        T.foot(s,g,p,keys([(0,(0.,)),(.34,(14. if s>0 else -22.,)),(.7,(14. if s>0 else -22.,))],t)[:,0],p*.5,pole=(s*.15,0,1))
        T.wing(s,keys([(0,(.78 if s>0 else .28,)),(.26,(.95,)),(.45,(.80,)),(.70,(.20,))],t)[:,0],keys([(0,(-15. if s>0 else -8.,)),(.24,(30,)),(.46,(-24,)),(.70,(0,))],t)[:,0],keys([(0,(-61. if s>0 else -46.,)),(.3,(0,)),(.70,(8,))],t)[:,0],keys([(0,(2.,)),(.24,(-14,)),(.42,(22,)),(.70,(6,))],t)[:,0])
    G,P=T.fk();h=P['hand-1'].copy();f=G['hand-1'].apply(HAND[-1][0]);p=G['hand-1'].apply(HAND[-1][1]);w=(1-ease(.24,.5,t))[:,None];down=np.array([-.42,0,.50]) # the needles push off the stones
    h=h*(1-w)+keys([(0,h[0]),(.18,(-.42,.19,.62)),(.7,(-.42,.24,.5))],t)*w;T.arm(-1,h,keys([(0,(-1,.5,.2)),(.3,(-1,.3,-.4)),(.7,STAND['rpole'])],t),f*(1-w)+keys([(0,f[0]),(.2,(-.1,-.15,1)),(.7,(0,-.3,1))],t)*w,p*(1-w)+keys([(0,p[0]),(.7,(0,-1,-.2))],t)*w)
    # the goblet lies where it rolled until her hand passes over it
    G,P=D.fk('propCup');p0,q0=P['propCup'][66],G['propCup'][66].as_quat();T.off['propCup'][:]=0;level(T);G,P=T.fk('propCup');q1=G['propCup'].as_quat();w=ease(.16,.36,t)[:,None];q1=q1*np.where(q1@q0<0,-1,1)[:,None]
    T.place('propCup',p0*(1-w)+P['propCup']*w,R.from_quat(q0*(1-w)+q1*w))
    return cloth.join(finish(T,floor=.05,stiff=dict(gown=.6,panel=.5),limp=np.interp(t,[0,.12,.45,.7],[.03,.05,.6,1.6])),(D,66),(S,0),over=.14)
def crawl():
    """Hurt and low: she drags herself on her forearms, one talon hooked into the ground ahead of the other, wings trailing."""
    T=Take('Crawl',45,True,.8);u=T.t/T.t[-1];S=.8;q=np.sin(2*np.pi*u);c=np.cos(2*np.pi*u)
    T.off['base']=col(.03*q,-.795+.012*np.cos(4*np.pi*u),-.10+.03*np.cos(4*np.pi*u));T.euler('base',col(80+0*u,5*q,6*q));T.euler('spine',col(-14+0*u,-4*q,-6*q));T.euler('chest',col(-16+0*u,-5*q,-7*q));T.euler('neck',col(-18+0*u,4*q,3*q));T.euler('head',col(-20+3*np.cos(4*np.pi*u),4*q,2*q))
    def reach(ph):
        x=(u+ph)%1;h=.58;z=np.where(x<h,.62-S*x,.62-S*h+S*h*ease(h,1,x));y=np.where(x<h,0,.10*np.sin(np.pi*np.clip((x-h)/(1-h),0,1)));return z,y
    for s,ph,n in((-1,.0,'r'),(1,.5,'l')):
        z,y=reach(ph);T.arm(s,*((col(-.29,.175+y,z+.50),col(-1.+0*u,.35+0*u,-.3+0*u),col(.12+0*u,-.12+0*u,1.),col(0*u,-1.,-.12+0*u)) if s<0 else (col(.33,.20+.25*y,.42*z+.62),V(1,-.5,-.6),V(.3,.04,1),V(0,1,0))))
        T.fingers(s,col(*[(.30+.25*np.clip(1-y*12,0,1)) if s<0 else 0*u]*4),1)
        z2,y2=reach(ph+.5);T.foot(s,col(s*.15,.21+.3*y2,-.89+.32*(z2-.4)),88,0,30,pole=(s*.9,-.1,.7));T.wing(s,.34+.05*q*s,-14+3*q*s,-14+4*c*s,4)
    level(T);return finish(T,travel=np.outer(u,V(0,0,S)),stiff=dict(gown=.22,panel=.3,mane=.3,tail=.3,braid=.3,ribbon=.4))
ALL=dict(Idle=stand,Walk=walk,Glide=glide,Run=run,Strike=rake,Thrust=thrust,Cast=call,Hold=hold,Ring=ring,Climb=climb,Crouch=cower,Push=push,Hit=flinch,Fall=fall,Rise=rise,Death=die,Crawl=crawl)
