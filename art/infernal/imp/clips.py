from pathlib import Path;from tools import *
MESH=dict(np.load(Path(__file__).with_name('mesh.npz')));C={}
MADE={}
def clip(f):
    def g():
        if f.__name__ not in MADE:MADE[f.__name__]=f()
        return MADE[f.__name__].copy()
    C[f.__name__]=g;return g
S2=2*pi
FL=np.array([.23,.15,.02]);FR=np.array([-.23,.15,.02])
# ---- stands: hunched on bent knees, the pick on his shoulder; listens, looks round, shifts his weight
@clip
def Idle():
    c=Clip(150,30,True);t=c.t;b=np.sin(S2*t*3);sh=K(t,(0,-.05),(.2,-.06),(.36,.055),(.62,.05),(.8,-.05),loop=True);dip=K(t,(.2,0),(.28,-.03),(.36,0),(.7,-.0),(.78,-.035),(.86,0),loop=True)
    body(c,sh,-.17+.012*b+dip,-.05,.30+.02*b,.05*np.sin(S2*t),-sh*.8);tors(c,(.18+.02*b,0,sh*.9),(.20-.035*b,.04*np.sin(S2*t+1),sh*.7))
    look=K(t,(0,0),(.07,.05),(.11,.55),(.27,.6),(.31,.1),(.44,.05),(.48,-.6),(.52,-.66),(.60,-.62),(.65,-.2),(.78,-.12),(.84,.02),loop=True);nod=K(t,(0,.05),(.11,-.08),(.2,.0),(.31,.12),(.48,.02),(.6,-.1),(.66,.1),(.74,.22),(.8,.05),loop=True);tl=K(t,(0,.05),(.12,.05),(.17,.24),(.26,.24),(.31,-.04),(.49,-.2),(.6,-.22),(.68,.05),loop=True)
    head(c,nod,look,tl);c.mul('jaw',ax(X,.05+.05*np.maximum(b,0)))
    lift=K(t,(.18,0),(.26,.0),(.30,.05),(.36,0),(.5,0),loop=True)
    feet(c,1,np.array([.27,.15,.12])+np.outer(lift,[0,1,0]),pitch=lift*4,yaw=.42);feet(c,-1,np.array([-.26,.15,-.10]),yaw=-.5)
    g=eu(-1.05+.03*b,.25,.25);wield(c,rel(c,'chest',[-.36,1.13,.25]),qm(c.world()[0][:,I['chest']],g),pole=(-.8,-.8,-.3))
    # the other hand hangs before his knee, its fingers never still
    reach(c,1,rel(c,'chest',[.40,.93+.0,.30])+np.stack([.02*np.sin(S2*t*2),.02*b,.03*np.sin(S2*t+2)],-1),pole=(.9,-.2,-.5));c.mul('hand1',eu(-.3+.12*np.sin(S2*t*2),0,-.25));fist(c,1,.45+.35*np.maximum(0,np.sin(S2*t*5))*np.maximum(0,np.sin(S2*t*2)))
    c.mul('ear',eu(0,K(t,(0,0),(.12,0),(.15,.45),(.18,.1),(.21,.5),(.25,0),(.7,0),(.73,-.4),(.77,0),loop=True),K(t,(0,0),(.15,-.2),(.25,0),(.73,.2),(.78,0),loop=True)));curl(c,.15,.35*np.sin(S2*t)+.18*np.sin(S2*t*2+1),.4*np.sin(S2*t*2));return soft(c)
# ---- cannot keep still: hops from foot to foot and cackles, shaking the pick
@clip
def Taunt():
    c=Clip(72,30);t=c.t;e=sm(t,0,.12)*sm(t,1,.86);u=t*c.n/30;ph=np.clip((u-.3)/1.62,0,1)*4;hop=np.abs(np.sin(pi*ph))*e*(ph<4);sd=np.where(np.floor(ph)%2<1,1,-1);sw=np.sin(pi*ph)*0+K(np.clip(ph/4,0,1),(0,0),(.125,1),(.375,-1),(.625,1),(.875,-1),(1,0))*e
    body(c,.06*sw-.05*(1-e),-.17+.17*hop,-.05,.30-.22*e,.12*sw,-.10*sw);tors(c,(.18-.2*e,0,.1*sw),(.2-.22*e+.06*np.sin(S2*u*4.5)*e,.1*sw,.12*sw))
    head(c,.05-.32*e+.09*np.sin(S2*u*4.5)*e,.15*sw,.2*sw);c.mul('jaw',ax(X,.05+e*(.3+.14*np.sin(S2*u*4.5))))
    l=np.clip(sw,0,1);r=np.clip(-sw,0,1);a=np.array([.27,.15,.12]);z=np.array([-.26,.15,-.1])
    feet(c,1,a+np.outer(hop,[0,1,0])*(.55+.0)+np.outer(r,[.06,.22,.1]),pitch=hop*.5+r*.4,yaw=.42);feet(c,-1,z+np.outer(hop,[0,1,0])*.55+np.outer(l,[-.06,.22,.12]),pitch=hop*.5+l*.4,yaw=-.5)
    G=c.world()[0][:,I['chest']];g=slerp(eu(-1.05*np.ones(c.n),.25,.25),eu(-.25+.5*np.sin(S2*u*2.4),0,.35),e);p=(1-e)[:,None]*[-.36,1.13,.25]+e[:,None]*np.stack([-.58+0*u,1.62+.06*np.sin(S2*u*2.4),.22+0*u],-1)
    wield(c,rel(c,'chest',[0,1.17,-.025])*0+c.world()[1][:,I['chest']]+qr(G,p-REST[I['chest']]),qm(G,g),pole=(-.9,-.5,-.2))
    q=(1-e)[:,None]*[.40,.93,.30]+e[:,None]*np.stack([.62+0*u,1.42+.08*np.sin(S2*u*4.5),.15+0*u],-1);reach(c,1,c.world()[1][:,I['chest']]+qr(G,q-REST[I['chest']]),pole=(.8,-.7,-.3));c.mul('hand1',eu(-.3,0,-.25+1.2*e));fist(c,1,.45+.4*e*np.sin(S2*u*4.5))
    curl(c,.15+.5*e,.35*sw,.4);return soft(c)
# ---- tiptoes along
def gait(n,stride,duty,speed_z,lift,width,hz,lean,base_y,bob,pitch_on,pitch_off,heel,tw,fps):
    pass
def step(p,duty,front,back,lift,width,s,heel=.0,fold=.0):
    """a foot at phase p (0: it lands): goes back with the ground, then swings through. ankle z,y,pitch"""
    p=p%1;st=p<duty;u=np.where(st,p/duty,(p-duty)/(1-duty))
    zst=front+(back-front)*u
    v=(back-front)/duty*(1-duty)   # leaves and arrives with the speed of the ground
    h0=2*u**3-3*u**2+1;h1=u**3-2*u**2+u;h2=-2*u**3+3*u**2;h3=u**3-u**2
    zsw=h0*back+h1*v*.8+h2*front+h3*v*.8
    y=np.where(st,0,lift*np.sin(pi*u**.8)**1.25);return np.where(st,zst,zsw),y,st,u
@clip
def Creep():
    n=40;c=Clip(n,30,True);t=c.t;D=.62;stride=1.0;fr=.33;bk=fr-stride*D;bob=np.cos(2*S2*t)
    body(c,-.035*np.cos(S2*(t-.31)),-.19+.028*np.cos(2*S2*(t-.32)),-.04,.42,.10*np.sin(S2*(t+.05)),.05*np.cos(S2*(t-.31)));tors(c,(.2,-.06*np.sin(S2*t),0),(.18+.03*bob,-.14*np.sin(S2*t+.2),0));head(c,.02+.05*np.sin(2*S2*t+1),.12*np.sin(S2*t+2.6),.05*np.sin(S2*t))
    for s,o in((1,0),(-1,.5)):
        z,y,st,u=step(t+o,D,fr,bk,.20,0,s);pit=np.where(st,K(u,(0,.12),(.12,.05),(.6,.1),(1,.75)),K(u,(0,.75),(.35,.85),(.75,.15),(1,.12)));toe=np.where(st,-K(u,(0,.1),(.6,.1),(1,.7)),-K(u,(0,.7),(.3,.1),(1,.1)))
        up=np.where(st,K(u,(0,.02),(.12,0),(.6,.02),(1,.105)),K(u,(0,.105),(.4,.25),(.8,.07),(1,.02)));feet(c,s,np.stack([s*.17+0*z,.15+up,z],-1),pitch=pit,yaw=s*.18,toe=toe)
    G=c.world()[0][:,I['chest']];sw=np.sin(S2*t)
    wield(c,rel(c,'chest',[-.36,1.13,.25])+np.stack([0*t,.02*bob,-.05*sw],-1),qm(G,eu(-1.05+.05*bob,.25,.25)),pole=(-.8,-.8,-.3))
    reach(c,1,rel(c,'chest',[.36,1.12,.42])+np.stack([.02*sw,.04*np.sin(S2*t+1),.06*sw],-1),pole=(.9,-.5,-.4));c.mul('hand1',eu(-.9,0,-.4));fist(c,1,.6+.3*np.sin(2*S2*t));curl(c,.2,.4*np.sin(S2*t+.5),.3);return soft(c,wind=.8)
# ---- the scamper: low, long bounds, the pick trailing, tail streaming
@clip
def Scamper():
    n=32;c=Clip(n,60,True);t=c.t;D=.34;stride=2.1;fr=.235;bk=fr-stride*D
    y=np.cos(2*S2*(t-.17-.0));body(c,.025*np.cos(S2*(t-.17)),-.185-.062*y,-.02,.62+.05*np.sin(2*S2*(t-.05)),.20*np.sin(S2*(t+.02)),-.07*np.cos(S2*(t-.17)))
    tors(c,(.12+.05*np.sin(2*S2*(t-.12)),-.16*np.sin(S2*t),.04*np.cos(S2*(t-.17))),(.12+.06*np.sin(2*S2*(t-.18)),-.24*np.sin(S2*(t-.03)),0));head(c,.02+.07*np.sin(2*S2*(t-.25)),-.05*np.sin(S2*t),.05*np.cos(S2*(t-.2)));c.mul('jaw',ax(X,.16+.06*np.sin(2*S2*t)))
    for s,o in((1,0),(-1,.5)):
        z,_,st,u=step(t+o,D,fr,bk,.3,0,s)
        up=np.where(st,K(u,(0,.02),(.25,0),(.5,.03),(.75,.095),(1,.15)),K(u,(0,.15),(.18,.38),(.42,.45),(.7,.27),(1,.02)));pit=np.where(st,K(u,(0,-.05),(.2,.02),(.5,.18),(.75,.60),(1,1.0)),K(u,(0,1.0),(.2,1.5),(.45,1.2),(.75,.25),(1,-.05)))
        toe=np.where(st,-K(u,(0,.0),(.5,.18),(.75,.55),(1,.8)),-K(u,(0,.8),(.25,0),(1,0)));feet(c,s,np.stack([s*(.13+0*z),.15+up,z],-1),pitch=pit,yaw=s*.1,toe=toe,out=.22)
    G=c.world()[0][:,I['chest']];sw=np.sin(S2*(t-.02))   # +: left leg behind
    # right hand: the pick held behind, swings against the right leg
    wield(c,rel(c,'chest',[-.50,1.02,-.14])+qr(G,np.stack([-.04*sw,.05*np.abs(sw),.17*np.cos(S2*t)],-1)),qm(G,eu(-1.75-.2*np.cos(S2*(t-.06)),.25,.45)),pole=(-.9,.1,-.9))
    lz=-np.cos(S2*t);reach(c,1,rel(c,'chest',[.37,1.08,.16])+qr(G,np.stack([-.07*np.maximum(lz,0)+.05*np.maximum(-lz,0),.12*np.maximum(lz,0)+.06*np.maximum(-lz,0),.30*lz],-1)),pole=(.8,-.2,-.9));c.mul('hand1',eu(-.25-.3*lz,0,-.2));fist(c,1,.75)
    curl(c,-.5,.3*np.sin(S2*t),0);return soft(c,wind=9,grav=0)
# ---- both hands on the pick, over the shoulder and into the timber. Lands at .55
@clip
def Chop():
    n=54;c=Clip(n,60,True);t=c.t;w=dict(loop=True)
    # drawn back, up, down into the wood, sticks, wrenched out
    lean=K(t,(0,.42),(.14,.22),(.32,-.20),(.42,-.12),(.55,.70),(.62,.76),(.74,.55),(.86,.5),**w);tw=K(t,(0,-.15),(.18,-.55),(.34,-.75),(.42,-.6),(.55,.35),(.63,.38),(.78,.1),**w);y=K(t,(0,-.17),(.2,-.10),(.36,-.05),(.44,-.08),(.55,-.27),(.62,-.28),(.76,-.2),(.86,-.21),**w)
    x=K(t,(0,0),(.3,-.06),(.55,.03),(.8,-.0),**w);F=.18;z=F+K(t,(0,-.08),(.3,-.14),(.42,-.08),(.55,.13),(.63,.13),(.75,-.02),(.82,-.13),(.9,-.1),**w)
    body(c,x,y,z,lean*.5,tw*.35,x*.8);tors(c,(lean*.3,tw*.3,0),(lean*.35,tw*.45,K(t,(0,0),(.32,.14),(.55,-.10),(.8,0),**w)))
    head(c,K(t,(0,.12),(.3,.02),(.45,.1),(.55,.3),(.6,.22),(.8,.2),**w),K(t,(0,.05),(.3,.22),(.5,.1),(.6,-.02),**w),K(t,(0,0),(.33,-.28),(.5,-.12),(.58,.1),(.8,.05),**w));c.mul('jaw',ax(X,K(t,(0,.05),(.3,.05),(.42,.12),(.52,.4),(.62,.3),(.8,.05),**w)))
    hl=K(t,(.3,0),(.40,.06),(.5,.0),(.98,0),**w);feet(c,1,np.stack([.25+0*t,.15+hl,.30+F+0*t],-1),pitch=-hl*3,yaw=.25);hr=K(t,(0,.02),(.3,0),(.46,.03),(.56,.09),(.66,.08),(.85,.02),**w);feet(c,-1,np.stack([-.25+0*t,.15+hr,-.22+F+hr*.3],-1),pitch=hr*5.2,yaw=-.55,toe=-hr*4)
    # where the grip goes, in the world, and which way the shaft points
    gp=K(t,(0,-.14,.90,.40),(.12,-.36,1.12,.18),(.24,-.50,1.56,-.02),(.34,-.46,1.74,-.04),(.42,-.38,1.78,.14),(.49,-.20,1.44,.48),(.55,-.03,.86,.56),(.60,-.03,.84,.56),(.70,-.03,.88,.52),(.78,-.06,.94,.40),(.88,-.08,.9,.36),**w);gp[:,2]+=F+K(t,(0,0),(.42,0),(.55,.13),(.63,.13),(.8,0),**w)
    pt=K(t,(0,.55),(.12,.1),(.24,-.75),(.34,-1.15),(.42,-.95),(.49,.25),(.55,1.28),(.60,1.32),(.68,1.12),(.74,1.38),(.80,1.0),(.9,.75),**w);ya=K(t,(0,.0),(.3,.35),(.42,.3),(.55,.02),(.8,0),**w);ro=K(t,(0,.1),(.28,.55),(.40,.45),(.55,.0),(.8,.05),**w)
    wield(c,gp,eu(pt,ya,ro),pole=(-.8,-.75,-.4),left=K(t,(0,-.13),(.3,-.13),(.99,-.13),**w),twist=.5)
    curl(c,K(t,(0,.1),(.3,.6),(.55,-.4),(.8,.2),**w),K(t,(0,0),(.3,-.4),(.6,.4),**w),0);return soft(c)
# ---- springs at somebody and brings the pick down one-handed. Lands at .55
@clip
def Slash():
    n=54;c=Clip(n,60);t=c.t
    y=K(t,(0,-.17),(.16,-.30),(.24,-.31),(.36,.02),(.44,.10),(.54,-.12),(.62,-.30),(.72,-.26),(1,-.17));z=K(t,(0,-.05),(.2,-.14),(.36,.0),(.54,.20),(.64,.22),(.8,.08),(1,-.05));tw=K(t,(0,0),(.2,-.45),(.36,-.6),(.44,-.45),(.55,.45),(.66,.6),(.85,.2),(1,0));pt=K(t,(0,.30),(.2,.46),(.38,.0),(.45,.05),(.55,.42),(.64,.5),(.82,.36),(1,.3))
    body(c,K(t,(0,-.05),(.3,-.04),(.55,.0),(1,-.05)),y,z,pt,tw*.4,0);tors(c,(K(t,(0,.18),(.2,.25),(.4,-.12),(.56,.3),(.66,.32),(1,.18)),tw*.35,0),(K(t,(0,.2),(.2,.2),(.4,-.12),(.56,.3),(.66,.3),(1,.2)),tw*.5,K(t,(0,0),(.36,.2),(.56,-.15),(1,0))))
    head(c,K(t,(0,.05),(.2,-.05),(.44,.08),(.58,.2),(.8,.1),(1,.05)),K(t,(0,0),(.4,.1),(1,0)),K(t,(0,.05),(.38,-.22),(.6,.12),(1,.05)));c.mul('jaw',ax(X,K(t,(0,.05),(.22,.02),(.36,.42),(.58,.45),(.75,.12),(1,.05))))
    ju=K(t,(0,0),(.25,0),(.33,.06),(.42,.26),(.52,.07),(.57,0),(1,0));lz=K(t,(0,.12),(.26,.12),(.42,.32),(.56,.44),(.72,.44),(.84,.26),(.95,.12),(1,.12));lh=K(t,(0,0),(.72,0),(.83,.08),(.94,0),(1,0))
    feet(c,1,np.stack([.27+0*t,.15+ju+lh,lz],-1),pitch=K(t,(0,0),(.26,.1),(.36,.6),(.5,-.25),(.57,0),(.72,0),(.83,.3),(.95,0),(1,0)),yaw=.42-.25*sm(t,.3,.5)*sm(t,1,.85),toe=-K(t,(0,0),(.27,.5),(.36,0),(1,0)))
    rh=K(t,(0,0),(.27,.03),(.36,.18),(.46,.34),(.56,.12),(.62,.05),(.74,.06),(.84,.05),(.95,0),(1,0));feet(c,-1,np.stack([-.26+0*t,.15+rh,K(t,(0,-.10),(.27,-.10),(.42,-.22),(.56,-.16),(.8,-.14),(1,-.1))],-1),pitch=K(t,(0,0),(.27,.3),(.4,1.1),(.52,.75),(.62,.4),(.8,.3),(.95,0),(1,0)),yaw=-.5,toe=-K(t,(0,0),(.27,.3),(.36,0),(.56,.3),(.8,.25),(.95,0),(1,0)))
    G=c.world()[0][:,I['chest']];A=c.world()[1][:,I['chest']]
    tt=t-.020*np.exp(-((t-.55)/.07)**2);gp=K(tt,(0,-.36,1.13,.25),(.12,-.46,1.12,.12),(.26,-.60,1.42,-.12),(.38,-.56,1.68,-.08),(.45,-.54,1.72,.10),(.51,-.40,1.52,.40),(.55,-.26,1.36,.60),(.62,.0,1.0,.52),(.72,.06,.92,.34),(.86,-.2,1.05,.3),(1,-.36,1.13,.25))
    g=eu(K(tt,(0,-1.05),(.14,-.9),(.26,-1.1),(.38,-1.3),(.45,-.9),(.51,-.25),(.55,.32),(.63,1.55),(.72,1.65),(.86,.2),(1,-1.05)),K(tt,(0,.25),(.4,.15),(.55,.1),(.66,.5),(1,.25)),K(tt,(0,.25),(.4,.45),(.55,.05),(.66,-.3),(1,.25)))
    wield(c,A+qr(G,gp-REST[I['chest']]),qm(G,g),pole=(-.9,-.5,-.35))
    q=K(t,(0,.40,.93,.30),(.24,.5,1.05,.35),(.38,.52,1.42,.42),(.46,.46,1.36,.46),(.56,.56,1.02,-.12),(.68,.58,.98,-.16),(1,.40,.93,.30));reach(c,1,A+qr(G,q-REST[I['chest']]),pole=(.9,-.5,-.4));c.mul('hand1',eu(-.3,0,K(t,(0,-.25),(.4,.6),(.6,.2),(1,-.25))));fist(c,1,K(t,(0,.45),(.35,.15),(.5,.9),(1,.45)));curl(c,K(t,(0,.15),(.25,.7),(.45,-.3),(.7,.3),(1,.15)),tw*-.8,.2);clear(c,MESH);return soft(c)
def along(y,z):
    """the turn that lays the shaft along y and its point towards z"""
    y=unit(y);z=unit(np.asarray(z)-y*(np.asarray(z)@y));return R.from_matrix(np.stack([np.cross(y,z),y,z],1)).as_quat()
# ---- the next one: from low on the left, backhand and up. Lands at .55
@clip
def Rake():
    n=54;c=Clip(n,60);t=c.t;tw=K(t,(0,0),(.2,.6),(.36,.85),(.44,.7),(.55,-.35),(.66,-.65),(.85,-.2),(1,0))
    body(c,K(t,(0,-.05),(.3,.05),(.56,-.05),(1,-.05)),K(t,(0,-.17),(.22,-.31),(.38,-.33),(.55,-.12),(.66,-.10),(.82,-.2),(1,-.17)),K(t,(0,-.05),(.3,-.08),(.55,.14),(.66,.14),(1,-.05)),K(t,(0,.3),(.34,.55),(.55,.2),(.66,.14),(1,.3)),tw*.4,0)
    tors(c,(K(t,(0,.18),(.34,.36),(.56,.02),(1,.18)),tw*.4,0),(K(t,(0,.2),(.34,.35),(.56,-.05),(.7,-.02),(1,.2)),tw*.5,K(t,(0,0),(.34,-.15),(.58,.2),(1,0))));head(c,K(t,(0,.05),(.34,-.02),(.56,-.1),(.8,.05),(1,.05)),K(t,(0,0),(.34,.12),(.6,-.1),(1,0)),K(t,(0,.05),(.34,.22),(.58,-.2),(1,.05)));c.mul('jaw',ax(X,K(t,(0,.05),(.35,.1),(.5,.42),(.65,.4),(.8,.08),(1,.05))))
    st=K(t,(0,0),(.36,0),(.45,.1),(.54,0),(.76,0),(.86,.07),(.97,0),(1,0));feet(c,1,np.stack([.27+0*t,.15+st,K(t,(0,.12),(.36,.12),(.54,.36),(.76,.36),(.97,.12),(1,.12))],-1),pitch=st*3,yaw=.35)
    hh=K(t,(0,0),(.4,0),(.55,.08),(.7,.08),(.95,0),(1,0));feet(c,-1,np.stack([-.26+0*t,.15+hh,-.1+0*t],-1),pitch=hh*5,yaw=-.5,toe=-hh*4)
    G=c.world()[0][:,I['chest']];A=c.world()[1][:,I['chest']]
    tt=t-.034*np.exp(-((t-.55)/.09)**2);gp=K(tt,(0,-.36,1.13,.25),(.14,-.12,1.0,.42),(.30,.06,.95,.44),(.42,.10,.96,.50),(.49,.04,1.06,.66),(.55,-.12,1.18,.76),(.62,-.52,1.42,.44),(.70,-.66,1.60,.12),(.86,-.5,1.3,.2),(1,-.36,1.13,.25))
    # the point leads: the pick lies on its side, its edge to his right. Which way the shaft goes and which way the point
    a=[(0,eu(-1.05,.25,.25)),(.14,along((.5,.1,.9),(-.5,-.5,.7))),(.30,along((.95,-.15,.15),(-.1,-.1,1))),(.42,along((.9,-.1,.4),(-.4,.0,.9))),(.49,along((.55,.05,.85),(-.85,.05,.5))),(.55,along((.02,.12,1),(-1,.05,.05))),(.62,along((-.75,.35,.5),(-.6,.0,-.8))),(.71,along((-.7,.75,-.1),(-.3,-.1,-.95))),(.87,eu(-.8,-.1,.1)),(1,eu(-1.05,.25,.25))]
    x=[k[0] for k in a];Q=np.array([k[1] for k in a])
    for i in range(1,len(Q)):
        if (Q[i]*Q[i-1]).sum()<0:Q[i]*=-1
    g=PchipInterpolator(x,Q)(tt);g/=np.linalg.norm(g,axis=1,keepdims=True);wield(c,A+qr(G,gp-REST[I['chest']]),qm(G,g),pole=(-.9,-.5,-.35))
    q=K(t,(0,.40,.93,.30),(.3,.52,1.1,.05),(.5,.5,1.05,.3),(.62,.5,1.12,.42),(1,.40,.93,.30));reach(c,1,A+qr(G,q-REST[I['chest']]),pole=(.9,-.5,-.4));c.mul('hand1',eu(-.3,0,-.1));fist(c,1,.5);curl(c,K(t,(0,.15),(.35,-.3),(.6,.6),(1,.15)),-tw*.7,.2);clear(c,MESH);return soft(c)
# ---- thrown from the belfry: head first off the hand, arms and legs going, once over, then feet out for the floor. By phase
@clip
def Flight():
    n=108;c=Clip(n,60);t=c.t;u=t*n/60
    pit=K(t,(0,1.0),(.10,1.30),(.32,1.40),(.46,1.62),(.56,2.3),(.80,S2-.45),(.88,S2-.16),(1,S2+.10));tk=sm(t,.44,.56)*sm(t,.88,.76);fl=sm(t,.02,.12)*sm(t,.54,.42);ld=sm(t,.76,.95)
    body(c,0,-.05-.0*tk,0,pit,.25*np.sin(S2*u*.9)*(1-ld),.28*np.sin(S2*u*1.1)*fl);tors(c,(-.18*fl+.55*tk+.12*ld,.18*np.sin(S2*u*2.2)*fl,0),(-.2*fl+.55*tk+.12*ld,.22*np.sin(S2*u*2.2+.6)*fl,.1*np.sin(S2*u*1.7)*fl))
    c.q[:,I['neck']]=eu(-.42*fl+.3*tk-.05*ld);c.q[:,I['head']]=eu(-.5*fl+.4*tk+.12*ld,.2*np.sin(S2*u*1.3)*fl);c.mul('jaw',ax(X,.08+.42*fl+.25*ld))
    ph=S2*u*2.6
    for s in(-1,1):
        o=0 if s>0 else pi;k=np.sin(ph+o);L=lambda a,b,d:a*fl+b*tk+d*ld
        c.q[:,I[f'hip{s}']]=eu(L(.25+.55*k,-2.05,-.95+.12*s),0,L(s*.16,s*.18,s*.18));c.q[:,I[f'knee{s}']]=eu(L(.75-.55*np.sin(ph+o+.9),2.3,.72+.1*s));c.q[:,I[f'foot{s}']]=eu(L(.5+.3*k,.2,.05))
    a=ph*.9;c.q[:,I['arm1']]=eu(-1.6*fl-1.0*tk-1.05*ld+.5*np.sin(a)*fl,0,.75*fl+.25*tk+.85*ld+.55*np.cos(a)*fl);c.q[:,I['elbow1']]=eu(-.45*fl-1.5*tk-.45*ld);c.mul('hand1',eu(0,0,.4*fl+.5*ld));fist(c,1,.1+.9*tk)
    c.q[:,I['arm-1']]=eu(-2.0*fl-.75*tk-1.1*ld+.35*np.sin(a+2.2)*fl,0,-.65*fl-.3*tk-.95*ld-.35*np.cos(a+2.2)*fl);c.q[:,I['elbow-1']]=eu(-.4*fl-1.35*tk-.5*ld);c.mul('hand-1',eu(.5*fl+.4*ld))
    curl(c,.2*ld-.35*fl+.9*tk,.4*np.sin(S2*u*1.8)*fl,.7*tk);return soft(c,stiff=(260,190),wind=0,grav=0,g=2.5,floor=False)
# ---- lands on his toes, folds, over one shoulder and up on his feet. The first .35 s is all the time the battle gives him
@clip
def Roll():
    n=42;c=Clip(n,60);t=c.t;pit=K(t,(0,.12),(.12,.75),(.24,1.75),(.40,3.5),(.54,5.0),(.68,S2+.18),(.80,S2+.52),(1,S2+.30));tk=sm(t,.05,.24)*sm(t,.84,.62);en=sm(t,.55,.95);st=sm(t,.2,.0)
    body(c,-.05*en+.05*tk,-.05-.3*sm(t,0,.2),0,pit,.35*tk,.32*np.sin(np.clip((t-.12)/.5,0,1)*pi));tors(c,(.12*st+.72*tk+.18*en,-.25*tk,0),(.12*st+.62*tk+.2*en,-.2*tk,0));c.q[:,I['neck']]=eu(.5*tk-.05*st-.2*en,.1*tk);c.q[:,I['head']]=eu(.62*tk-.35*en*(1-tk),.0,.3*tk);c.mul('jaw',ax(X,.25*st+.3*en*(1-en)*4*.6))
    lz=K(t,(0,.34),(1,.34));tl=sm(t,.20,.36)*sm(t,.84,.62);kk=np.sin(np.clip((t-.07)/.26,0,1)*pi)**2
    for s in(-1,1):
        c.q[:,I[f'hip{s}']]=eu(-.95*st-2.05*tl-1.15*(1-st-tl).clip(0)+kk*(1.35 if s>0 else .95),0,s*(.2+.15*kk));c.q[:,I[f'knee{s}']]=eu(.8*st+2.3*tl+1.35*(1-st-tl).clip(0)-kk*(.95 if s>0 else .35));c.q[:,I[f'foot{s}']]=eu(.05*st+.25*tk-.45*(1-st-tk).clip(0))
    c.q[:,I['arm1']]=eu(-1.05*st-1.25*tk-1.0*en*(1-tk),0,.85*st+.35*tk+.4*en*(1-tk));c.q[:,I['elbow1']]=eu(-.45*st-1.2*tk-.4*en*(1-tk));fist(c,1,.3)
    c.q[:,I['arm-1']]=eu(-1.1*st-.8*tk-.35*en*(1-tk),0,-.95*st-.2*tk-.55*en*(1-tk));c.q[:,I['elbow-1']]=eu(-.5*st-1.45*tk-1.3*en*(1-tk));c.mul('hand-1',eu(.4*st-.3*tk))
    y=skin(c.mats(),solid(MESH),2)[...,1].min(1);c.o[:,0,1]-=gaussian_filter1d(y,.8,mode='nearest')
    # the last third he is on his feet for good
    k=sm(t,.66,.82);feetL=np.array([.27,.15,.16]);G,A=c.world()
    I0=Idle();
    end=Clip(n,60);end.q[:]=I0.q[0];end.o[:]=I0.o[0];w=sm(t,.72,1.);c.q=slerp(c.q,end.q,np.broadcast_to(w[:,None],(n,len(J))));c.o=c.o*(1-w[:,None,None])+end.o*w[:,None,None]
    y=skin(c.mats(),solid(MESH),2)[...,1].min(1);c.o[:,0,1]-=np.where(y<0,y,y*sm(t,.9,.7));
    # rolled up he keeps his tail wound round his side; it is loose again as he comes to his feet
    curl(c,1.2*tk,-1.6*tk,0);T=[I['tail'+(str(i) if i else '')] for i in range(7)];held=c.q[:,T].copy();soft(c,stiff=(240,170));k=sm(t,0,.16)*sm(t,.86,.6);c.q[:,T]=slerp(c.q[:,T],held,np.broadcast_to(k[:,None],(n,7)));return c
# ---- over a rail: a hand on it, legs swung through sideways. By phase
@clip
def Vault():
    n=48;c=Clip(n,60);t=c.t;h=np.sin(pi*np.clip((t-.12)/.76,0,1));body(c,.0,-.17-.1*sm(t,0,.1)*sm(t,.24,.14)-.10*sm(t,.84,.93)*sm(t,1,.95)+.22*h,-.03,.35+.12*h,-.35*h,-.55*h);tors(c,(.2,.1*h,.12*h),(.2,.22*h,.12*h));head(c,.02,.05,-.08*h);c.mul('jaw',ax(X,.05+.25*h))
    for s in(-1,1):
        d=0 if s>0 else .05;q=np.sin(pi*np.clip((t-.12-d)/.72,0,1));c.q[:,I[f'hip{s}']]=eu(-.75-1.15*q,0,-.45*q+s*.12);c.q[:,I[f'knee{s}']]=eu(1.05+.75*q);c.q[:,I[f'foot{s}']]=eu(-.4+.9*q)
    G=c.world()[0][:,I['chest']];wield(c,rel(c,'chest',[-.46,1.2,.12]),qm(G,eu(-1.1,.25,.35)),pole=(-.8,-.6,-.4));m=sm(t,.02,.2)*sm(t,.8,.6)
    reach(c,1,rel(c,'chest',[.42,1.0,.3])*(1-m[:,None])+m[:,None]*np.stack([.42+0*t,.62-.0*t,.25-.75*(t-.15)],-1),pole=(.9,.2,-.6));c.mul('hand1',eu(-.8*m,0,-.2));fist(c,1,.4);curl(c,.3*h,.5*h,.2);clear(c,MESH);return soft(c)
# ---- up a ladder, hand over hand, the pick hooked on the rungs. One rung for each half
@clip
def Climb():
    n=40;c=Clip(n,30,True);t=c.t;w=dict(loop=True);pull=.5-.5*np.cos(2*S2*t)
    body(c,.05*np.sin(S2*t),-.12+.05*np.sin(2*S2*t),-.12,.12,.10*np.sin(S2*t),-.10*np.sin(S2*t));tors(c,(.1,-.08*np.sin(S2*t),.10*np.sin(S2*t)),(.02,-.1*np.sin(S2*t),.12*np.sin(S2*t)));head(c,-.42+.08*np.sin(2*S2*t),.18*np.sin(S2*t+.4),.05*np.sin(S2*t));c.mul('jaw',ax(X,.12*pull))
    R=.80  # how far the ladder goes past in half a turn
    for s,o in((1,0),(-1,.5)):
        p=(t+o)%1;y=K(p,(0,.62),(.6,.62-1.2*R*.0-.72),(.72,-.02),(.86,.5),(1,.62));z=K(p,(0,.40),(.6,.40),(.72,.22),(.86,.24),(1,.40))
        feet(c,s,np.stack([s*.2+0*p,.22+y*.9,z],-1),pitch=K(p,(0,-.1),(.5,.3),(.64,.7),(.85,.2),(1,-.1)),yaw=s*.3,out=.55)
        p=(t+o+.5)%1;y=K(p,(0,1.98),(.6,1.26),(.70,1.30),(.88,1.92),(1,1.98));z=K(p,(0,.46),(.6,.44),(.72,.30),(.88,.36),(1,.46));h=np.stack([s*.27+0*p,y,z],-1)
        if s>0:reach(c,1,h-[0,.1,.05],pole=(.9,-.6,-.2));c.setg('hand1',eu(-2.5,0,0)*np.ones((n,1)));fist(c,1,K(p,(0,1.3),(.58,1.3),(.7,.2),(.9,.2),(1,1.3)))
        else:wield(c,h-[0,.12,.10],eu(K(p,(0,.05),(.6,.35),(.75,-.35),(1,.05)),.1,.12),pole=(-.9,-.6,-.2))
    curl(c,-.3,.45*np.sin(S2*t+.6),.5);return soft(c)
# ---- rummages with both hands: loot, a gate's bar, a fire to beat out
@clip
def Rummage():
    n=40;c=Clip(n,30,True);t=c.t;a=np.sin(S2*t);b=np.sin(2*S2*t);body(c,.03*a,-.27+.02*b,-.05,.62+.04*b,.08*a,.03*a);tors(c,(.25,.1*a,0),(.25+.05*b,.18*a,.05*a));head(c,.38+.08*b,.16*a,.12*a);c.mul('jaw',ax(X,.14+.08*b))
    feet(c,1,[.27,.15,.18],yaw=.4);feet(c,-1,[-.26,.17,-.12],yaw=-.5,pitch=.12,toe=-.12);z=.66;reach(c,1,np.stack([.17+.06*a,.52+.13*np.maximum(a,-.3),z+.08*np.cos(S2*t)],-1),pole=(.9,.1,-.5));c.mul('hand1',eu(-.5+.4*a,0,-.3));fist(c,1,.6-.6*np.cos(S2*t))
    wield(c,np.stack([-.20+.05*a,.58+.12*np.maximum(-a,-.3),z-.06-.08*np.cos(S2*t)],-1),eu(1.15-.35*a,-.2,.1),pole=(-.9,.1,-.5));curl(c,.6,.5*a,.4);return soft(c)
# ---- hangs on the bell's rope or pries at it, feet leaving the floor
@clip
def Pry():
    n=48;c=Clip(n,30,True);t=c.t;w=dict(loop=True);p=K(t,(0,0),(.3,.08),(.5,1),(.62,.92),(.85,.05),**w);hop=K(t,(.0,0),(.3,.0),(.4,.13),(.5,.0),(.95,0),**w)
    body(c,0,-.14-.14*p+hop,-.08-.16*p,.28-.45*p,.0,0);tors(c,(.1-.2*p,0,0),(.08-.22*p,0,0));head(c,-.28+.28*p,.0,.08*np.sin(S2*t));c.mul('jaw',ax(X,.08+.3*p))
    for s in(-1,1):feet(c,s,np.stack([s*.25+0*t,.15+hop*(1.1 if s>0 else .7),.12+.06*s+.20*p],-1),pitch=-.35*p+hop*2,yaw=s*.35)
    wield(c,np.stack([-.10+0*t,1.55-.55*p+hop*.6,.60-.12*p],-1),eu(.35-1.05*p,.1,.15),pole=(-.9,-.4,-.3),left=-.13,twist=.5);curl(c,.2+.4*p,.3*np.sin(S2*t),0);return soft(c)
# ---- makes himself small: arms over the hat, shivers, peeps
@clip
def Cower():
    n=90;c=Clip(n,30,True);t=c.t;w=dict(loop=True);k=np.sin(S2*t*22)*.012;pe=K(t,(.0,0),(.5,0),(.58,1),(.74,1),(.80,0),**w);body(c,k,-.46+.03*pe,-.06,.42,0,k*2);tors(c,(.42-.1*pe,0,k),(.45-.12*pe,0,-k));head(c,.72-.62*pe,.4*pe*np.sin(S2*(t*3)),.15*pe);c.mul('jaw',ax(X,.12+.1*np.sin(S2*t*22)*(1-pe)))
    feet(c,1,[.25,.15,.14],yaw=.35);feet(c,-1,[-.25,.15,.06],yaw=-.4);G=c.world()[0][:,I['head']];A=c.world()[1][:,I['head']]
    reach(c,1,A+qr(G,np.stack([.37+.05*pe,1.80-.12*pe,.16+.1*pe],-1)-REST[I['head']]),pole=(.9,-.2,.5));c.mul('hand1',eu(-.3,0,.35));fist(c,1,.5);wield(c,A+qr(G,np.stack([-.40-.03*pe,1.72-.10*pe,.2+.06*pe],-1)-REST[I['head']]),qm(G,eu(-.35,.2,-.75)),pole=(-.9,-.2,.5));c.mul('ear',eu(0,-.9+.7*pe,-.2));curl(c,-.5,.9,.6);return soft(c)
# ---- on hands and knees through the gap
@clip
def Crawl():
    n=32;c=Clip(n,30,True);t=c.t;a=np.sin(S2*t);body(c,.04*a,-.52+.015*np.cos(2*S2*t),-.22,1.22,.10*a,.06*a);tors(c,(.08,-.08*a,-.06*a),(.02,-.12*a,-.05*a));head(c,-.02+.05*np.sin(2*S2*t),.1*np.sin(S2*t+1),.06*a);c.mul('jaw',ax(X,.12))
    for s,o in((1,0),(-1,.5)):
        z,_,st,u=step(t+o,.62,.18,-.32,0,0,s);y=np.where(st,0,.09*np.sin(pi*u));G,A=c.world();kn=np.stack([s*.2+0*t,.14+y,z-.10],-1);hp=A[:,I[f'hip{s}']];d=kn-hp;c.setg(f'hip{s}',between(np.broadcast_to(REST[I[f'knee{s}']]-REST[I[f'hip{s}']],d.shape),d))
        G=c.world()[0];c.setg(f'knee{s}',eu(1.85-.15*np.sin(pi*u)*(~st),s*-.05,0));c.setg(f'foot{s}',eu(2.35,s*.15,0)*np.ones((n,1)));c.q[:,I[f'toe{s}']]=eu(-.35)
        z,_,st,u=step(t+o+.5,.62,.34,-.16,0,0,s);y=np.where(st,0,.11*np.sin(pi*u));h=np.stack([s*.27+0*t,.10+y,z+.52],-1)
        if s>0:reach(c,1,h+[0,.05,0],pole=(.9,.1,-.7));c.setg('hand1',eu(-1.15,0,0)*np.ones((n,1)));fist(c,1,-.15)
        else:wield(c,h+[0,.07,.03],eu(1.35,.25,1.25),pole=(-.9,.1,-.7))
    curl(c,.9,.4*np.sin(S2*t+.4),.3);clear(c,MESH);return soft(c)
# ---- a sack of loot hugged to him, waddling: laid over the gait for the upper body
@clip
def Haul():
    n=40;c=Creep();t=c.t;b=np.cos(2*S2*t);tors(c,(-.05,-.05*np.sin(S2*t),0),(-.12+.03*b,-.08*np.sin(S2*t),.05*np.sin(S2*t)));head(c,-.05,.25*np.sin(S2*t+.5),.1*np.sin(S2*t));reach(c,1,rel(c,'chest',[.10,1.02,.44]),pole=(.9,-.3,-.3));c.mul('hand1',eu(-.4,0,-.9));fist(c,1,.5);wield(c,rel(c,'chest',[-.13,.98,.42]),qm(c.world()[0][:,I['chest']],eu(-.2,.1,-.9)),pole=(-.9,-.3,-.3));return soft(c,wind=.8)
# ---- struck: jolts back on one foot, bares his teeth
@clip
def Flinch():
    n=30;c=Clip(n,60);t=c.t;k=K(t,(0,0),(.16,1),(.36,.62),(1,0));body(c,-.05+.09*k,-.17-.10*k,-.05-.20*k,.30-.30*k,-.45*k,.22*k);tors(c,(.18-.3*k,-.2*k,.1*k),(.2-.3*k,-.3*k,.15*k));head(c,.05+.12*k,-.3*k,.38*k);c.mul('jaw',ax(X,.05+.5*k));l=sm(t,.02,.14);q=np.sin(pi*np.clip((t-.62)/.34,0,1))
    feet(c,1,np.stack([.27+0*t,.15+.0*t,.12+0*t],-1),yaw=.42);feet(c,-1,np.stack([-.26-.04*l*(1-sm(t,.62,.96)),.15+.07*np.sin(pi*np.clip(t/.16,0,1))+.06*q,-.10-.24*l*(1-sm(t,.62,.96))],-1),yaw=-.6)
    G=c.world()[0][:,I['chest']];p=np.array([-.36,1.13,.25])+np.outer(k,[-.2,.1,.05]);wield(c,rel(c,'chest',[0,1.17,-.025])+qr(G,p-REST[I['chest']]),qm(G,eu(-1.05+.3*k,.25,.25+.5*k)),pole=(-.8,-.8,-.3));p=np.array([.40,.93,.30])+np.outer(k,[.0,.42,.12]);reach(c,1,rel(c,'chest',[0,1.17,-.025])+qr(G,p-REST[I['chest']]),pole=(.9,-.5,-.3));c.mul('hand1',eu(-.3-.4*k,0,-.25));fist(c,1,.45-.3*k);curl(c,.15+.5*k,-.5*k,0);return soft(c)
def lie(c,mesh,a=.0,sig=1.5):
    """on the ground from share a on, never through it before"""
    y=skin(c.mats(),solid(mesh),2)[...,1].min(1);w=sm(c.t,a,a+.12);c.o[:,0,1]-=gaussian_filter1d(np.minimum(y,0)*(1-w)+y*w,sig,mode='nearest');y=skin(c.mats(),solid(mesh),2)[...,1].min(1);c.o[:,0,1]-=np.minimum(y,0)
def drop(c,t0,t1,at,g):
    """the pick leaves his hand at t0 and lies at `at` (world) by t1"""
    G,A=c.world();i=I['pick'];h=I['hand-1'];k0=int(t0*(c.n-1));k1=int(t1*(c.n-1));p0=A[k0,i];q0=G[k0,i];at=np.asarray(at,float)
    for f in range(k0,c.n):
        u=min(1,(f-k0)/(k1-k0));p=p0*(1-u)+at*u;p=p+np.array([0,.75*u*(1-u)*1.6,0]);q=slerp(q0,qm(g,ax(X,(1-u)*4.5)),min(1,u*1.3)) if u<1 else g
        c.q[f,i]=qm(qi(G[f,h]),q);c.o[f,i]=qr(qi(G[f,h]),p-A[f,h])-(REST[i]-REST[h])
# ---- sits in the Golem's tub or hand, his seat on the floor of it (height 0): hangs on, is shaken by every step, leans out to see who is below
@clip
def Ride():
    n=150;c=Clip(n,30,True);t=c.t;w=dict(loop=True);jolt=np.abs(np.sin(S2*t*2))**.6;late=np.abs(np.sin(S2*t*2-.45))**.6;sway=np.sin(S2*t*2+.4);out=K(t,(0,0),(.30,0),(.40,1),(.56,1),(.66,0),**w);glee=K(t,(0,0),(.70,0),(.76,1),(.90,1),(.97,0),**w);sh=np.sin(S2*t*25)*glee
    body(c,.02*sway+.05*out,-.70+.05*jolt,-.12,-.20+.05*sway+.20*out,.10*out,.07*sway-.12*out);tors(c,(.30-.10*late-.06*glee,.12*out,-.05*sway-.10*out),(.32-.12*late+.05*out-.14*glee+.02*sh,.22*out,-.04*sway-.12*out))
    head(c,K(t,(0,.02),(.14,-.12),(.28,.04),(.40,.42),(.55,.46),(.66,.05),(.78,-.28),(.9,-.24),**w)+.06*(jolt-.5)+.05*sh,K(t,(0,0),(.08,-.5),(.20,-.55),(.29,.1),(.40,.62),(.55,.5),(.68,0),(.8,.1),**w),K(t,(0,0),(.15,.16),(.45,-.22),(.7,.05),(.85,.16),**w));c.mul('jaw',ax(X,.05+.30*glee+.09*sh))
    kick=.05*np.maximum(0,np.sin(S2*t*4+1))
    feet(c,1,np.stack([.27+0*t,.16+.03*jolt+kick*(1-out),.36+0*t],-1),pitch=-.12-kick*2,yaw=.35);feet(c,-1,np.stack([-.26+0*t,.16+.03*jolt,.30+0*t],-1),pitch=-.08,yaw=-.45)
    # the left hand on the rim, the pick over his shoulder; crowing, he shakes it
    reach(c,1,np.stack([.56+0*t,.60+.02*jolt,.26+.06*out],-1),pole=(.9,.1,-.7));c.setg('hand1',eu(-1.0,0,.25)*np.ones((n,1)));fist(c,1,.75)
    p=(1-glee)[:,None]*[-.40,1.06,.30]+glee[:,None]*np.stack([-.56+0*t,1.50+.05*np.sin(S2*t*10),.22+0*t],-1);g=slerp(np.tile(eu(-.75,.25,.25),(n,1)),eu(-.15+.4*np.sin(S2*t*10),0,.3),glee);wield(c,rel(c,'chest',[0,1.17,-.025])+qr(c.world()[0][:,I['chest']],p-REST[I['chest']]),qm(c.world()[0][:,I['chest']],g),pole=(-.9,-.6,-.3))
    y=skin(c.mats(),solid(MESH),2)[...,1].min(1);c.o[:,0,1]-=gaussian_filter1d(y,2,mode='wrap')-.035*jolt**2;curl(c,.5,.4*np.sin(S2*t),.3);return soft(c)
# ---- knocked flat on his back: heels go up, arms fly out, bounces once (after a CMU rug pull)
@clip
def Fall_Back():
    n=66;c=Clip(n,60);t=c.t
    pit=K(t,(0,.25),(.12,-.25),(.30,-1.15),(.42,-1.62),(.50,-1.48),(.60,-1.56),(1,-1.55));body(c,K(t,(0,0),(1,.03)),K(t,(0,-.17),(.10,-.10),(.22,-.36),(.32,-.62),(.42,-.72),(1,-.75)),K(t,(0,-.05),(.2,-.22),(.42,-.42),(1,-.46)),pit,K(t,(0,0),(.4,.18),(1,.2)),K(t,(0,0),(.4,.1),(1,.06)))
    tors(c,(K(t,(0,.18),(.12,-.35),(.3,-.2),(.45,.12),(1,.02)),.05,0),(K(t,(0,.2),(.12,-.4),(.3,.05),(.45,.1),(.55,-.05),(1,-.05)),.1,0));c.q[:,I['neck']]=eu(K(t,(0,-.1),(.13,-.3),(.32,.5),(.43,-.05),(.5,.12),(.62,-.05),(1,-.08)),K(t,(0,0),(.45,0),(.7,.3),(1,.42)));c.q[:,I['head']]=eu(K(t,(0,-.1),(.13,-.35),(.32,.45),(.43,-.15),(.5,.1),(.62,-.1),(1,-.1)),K(t,(0,0),(.45,.0),(.7,.35),(1,.5)),K(t,(0,0),(1,.15)));c.mul('jaw',ax(X,K(t,(0,.05),(.12,.55),(.4,.5),(.7,.25),(1,.30))))
    for s,a in((1,0),(-1,.03)):
        c.q[:,I[f'hip{s}']]=eu(K(t-a,(0,-.75),(.14,-.62),(.30,-1.12),(.42,-1.15),(.52,-.45),(.62,-.05 if s>0 else -.5),(.70,-.12 if s>0 else -.56),(1,-.06 if s>0 else -.5)),0,s*K(t,(0,.1),(.4,.25),(1,.32)));c.q[:,I[f'knee{s}']]=eu(K(t-a,(0,1.05),(.16,.4),(.32,.8),(.45,.75),(.62,.2 if s>0 else 1.0),(1,.12 if s>0 else .98)));c.q[:,I[f'foot{s}']]=eu(K(t,(0,-.3),(.3,.5),(1,.55)),s*K(t,(0,0),(.6,.3),(1,.5)))
    c.q[:,I['arm1']]=eu(K(t,(0,-.45),(.15,-1.5),(.32,-1.9),(.45,-.3),(.56,-.1),(.72,.85),(1,.9)),0,K(t,(0,.2),(.2,.9),(.45,1.35),(.55,1.15),(.72,1.05),(1,1.05)));c.q[:,I['elbow1']]=eu(K(t,(0,-.5),(.3,-.5),(.45,-.15),(1,-.45)));fist(c,1,K(t,(0,.4),(.3,.0),(.7,.3),(1,.55)))
    c.q[:,I['arm-1']]=eu(K(t,(0,-.9),(.15,-1.7),(.32,-2.0),(.45,-.6),(.58,-.3),(.78,1.1),(1,1.2)),0,-K(t,(0,.2),(.2,.8),(.45,1.5),(.55,1.3),(.78,1.0),(1,1.0)));c.q[:,I['elbow-1']]=eu(K(t,(0,-1.0),(.3,-.4),(.45,-.2),(.6,-.6),(.78,-.3),(1,-.3)))
    c.q[0]=Idle().q[0]*0+c.q[0];lie(c,MESH,.36);drop(c,.22,.60,[-.95,.07,-.75],qm(ax(Y,.9),ax(Z,pi/2)));curl(c,K(t,(0,.1),(.3,.8),(.6,-.1),(1,-.2)),K(t,(0,0),(.5,.6),(1,.7)),0);return soft(c,g=9,grav=26)
# ---- down on his knees, then on his face; the hat rings on the ground and his heels kick up
@clip
def Fall_Front():
    n=66;c=Clip(n,60);t=c.t;pit=K(t,(0,.3),(.10,.05),(.24,.22),(.36,.75),(.48,1.55),(.56,1.42),(.66,1.52),(1,1.5));body(c,K(t,(0,-.03),(1,-.06)),K(t,(0,-.17),(.10,-.16),(.26,-.44),(.36,-.48),(.48,-.72),(1,-.76)),K(t,(0,-.05),(.12,-.02),(.3,.10),(.48,.32),(1,.36)),pit,K(t,(0,0),(.3,-.1),(1,-.22)),K(t,(0,0),(.48,-.08),(1,-.08)))
    tors(c,(K(t,(0,.18),(.1,-.2),(.28,.25),(.45,-.1),(1,.0)),-.05,0),(K(t,(0,.2),(.1,-.25),(.28,.3),(.45,-.12),(1,-.0)),-.1,0));c.q[:,I['neck']]=eu(K(t,(0,-.15),(.1,-.35),(.28,.3),(.44,-.35),(.52,-.15),(.6,-.32),(1,-.3)),K(t,(0,0),(.44,0),(.7,.3),(1,.35)));c.q[:,I['head']]=eu(K(t,(0,-.1),(.1,-.35),(.28,.25),(.44,-.5),(.52,-.25),(.6,-.42),(1,-.38)),K(t,(0,0),(.44,.1),(.7,.5),(1,.6)));c.mul('jaw',ax(X,K(t,(0,.05),(.1,.5),(.4,.3),(.5,.05),(.7,.18),(1,.22))))
    for s in(-1,1):
        d=.02*s;c.q[:,I[f'hip{s}']]=eu(K(t-d,(0,-.75),(.1,-.35),(.26,-.35),(.38,-.2),(.48,.22),(.56,.30),(.68,.0),(1,.02)),0,s*K(t,(0,.1),(.5,.2),(1,.26)));c.q[:,I[f'knee{s}']]=eu(K(t-d,(0,1.05),(.1,.6),(.26,1.75),(.38,1.5),(.48,1.0),(.56,1.35),(.70,.10),(.76,.2),(1,.08+.12*(s>0))));c.q[:,I[f'foot{s}']]=eu(K(t,(0,-.3),(.24,.6),(.5,.9),(.72,1.15),(1,1.2)),s*K(t,(0,0),(.6,.2),(1,.5)))
    c.q[:,I['arm1']]=eu(K(t,(0,-.45),(.1,-.2),(.28,-.7),(.44,-2.0),(.5,-2.45),(1,-2.35)),0,K(t,(0,.2),(.1,.8),(.28,.4),(.5,.55),(1,.75)));c.q[:,I['elbow1']]=eu(K(t,(0,-.5),(.28,-.9),(.44,-.5),(1,-.75)));fist(c,1,K(t,(0,.4),(.3,.2),(1,.5)))
    c.q[:,I['arm-1']]=eu(K(t,(0,-.9),(.1,-.5),(.28,-.5),(.46,-.2),(1,.15)),0,-K(t,(0,.2),(.1,.8),(.3,.5),(.5,.55),(1,.45)));c.q[:,I['elbow-1']]=eu(K(t,(0,-1.0),(.28,-.6),(1,-.35)))
    lie(c,MESH,.2);drop(c,.12,.5,[-.8,.07,.75],qm(ax(Y,-.6),ax(Z,pi/2)));curl(c,K(t,(0,.1),(.3,.4),(.55,.9),(1,.0)),K(t,(0,0),(.6,-.4),(1,-.6)),0);return soft(c,g=9,grav=26)
# ---- up again. By phase. From the back he throws his legs over and springs; from the front he pushes off with both hands
def stand_end(c,a,b):
    t=c.t;d=Idle();e=Clip(c.n,c.fps);e.q[:]=d.q[0];e.o[:]=d.o[0];w=sm(t,a,b);c.q=slerp(c.q,e.q,np.broadcast_to(w[:,None],(c.n,len(J))));c.o=c.o*(1-w[:,None,None])+e.o*w[:,None,None]
@clip
def Up_Back():
    f=Fall_Back();n=66;c=Clip(n,60);t=c.t;q0=f.q[-1];o0=f.o[-1];pi_=K(t,(0,-1.55),(.12,-1.55),(.34,-2.15),(.42,-2.1),(.56,-.75),(.68,.35),(.80,.55),(1,.3))
    body(c,.03*(1-t),K(t,(0,-.75),(.34,-.62),(.44,-.6),(.58,-.35),(.68,-.30),(.8,-.36),(1,-.17)),K(t,(0,-.46),(.34,-.60),(.56,-.32),(.72,-.1),(1,-.05)),pi_,.2*(1-sm(t,.1,.5)),0);tors(c,(K(t,(0,.0),(.34,.6),(.5,.25),(.62,.2),(1,.18)),0,0),(K(t,(0,-.05),(.34,.5),(.5,.1),(.62,.25),(1,.2)),0,0));c.q[:,I['neck']]=eu(K(t,(0,-.08),(.2,.4),(.45,.35),(.7,-.2),(1,-.15)));c.q[:,I['head']]=eu(K(t,(0,-.1),(.2,.45),(.45,.35),(.7,-.3),(1,-.15)));c.mul('jaw',ax(X,K(t,(0,.3),(.2,.05),(.5,.4),(.7,.35),(1,.05))))
    for s in(-1,1):c.q[:,I[f'hip{s}']]=eu(K(t,(0,-.2),(.2,-1.6),(.36,-2.2),(.46,-1.6),(.56,-1.0),(.68,-1.35),(.8,-1.5),(1,-.75)),0,s*.2);c.q[:,I[f'knee{s}']]=eu(K(t,(0,.4),(.2,1.8),(.36,1.9),(.46,.5),(.56,1.0),(.68,1.4),(.8,1.65),(1,1.05)));c.q[:,I[f'foot{s}']]=eu(K(t,(0,.5),(.5,.4),(.68,-.35),(1,-.3)))
    for s in(-1,1):c.q[:,I[f'arm{s}']]=eu(K(t,(0,-.2),(.24,-1.2),(.38,-2.9),(.46,-2.7),(.58,-1.0),(.72,-.4),(1,-.6)),0,s*K(t,(0,1.2),(.24,.5),(.4,.3),(.6,.7),(1,.25)));c.q[:,I[f'elbow{s}']]=eu(K(t,(0,-.5),(.24,-1.2),(.4,-1.4),(.5,-.3),(1,-.7)))
    w=sm(t,.18,.0);c.q=slerp(c.q,np.tile(q0,(n,1,1)),np.broadcast_to(w[:,None],(n,len(J))));c.o=c.o*(1-w[:,None,None])+o0*w[:,None,None];stand_end(c,.78,1.)
    lie(c,MESH,0,1.);y=.10*np.sin(pi*np.clip((t-.48)/.16,0,1));c.o[:,0,1]+=y;pickup(c,f,.0,.3);curl(c,.2,.2,0);clear(c,MESH);return soft(c)
def pickup(c,f,a,b):
    """his pick, from where it fell back into his hand"""
    G,A=c.world();i=I['pick'];h=I['hand-1'];Gf,Af=f.world();w=sm(c.t,a,b)
    q=slerp(np.tile(Gf[-1,i],(c.n,1)),G[:,i],w);p=Af[-1,i]*(1-w[:,None])+A[:,i]*w[:,None]+np.outer(np.sin(pi*w),[0,.25,0]);c.q[:,i]=qm(qi(G[:,h]),q);c.o[:,i]=qr(qi(G[:,h]),p-A[:,h])-(REST[i]-REST[h])
@clip
def Up_Front():
    f=Fall_Front();n=66;c=Clip(n,60);t=c.t;q0=f.q[-1];o0=f.o[-1]
    body(c,-.05,K(t,(0,-.76),(.22,-.70),(.42,-.42),(.6,-.34),(.76,-.34),(1,-.17)),K(t,(0,.36),(.42,.16),(.7,.0),(1,-.05)),K(t,(0,1.5),(.2,1.45),(.42,1.35),(.6,1.0),(.78,.55),(1,.3)),-.2*(1-sm(t,.1,.5)),0);tors(c,(K(t,(0,0),(.25,-.35),(.45,.25),(.7,.3),(1,.18)),0,0),(K(t,(0,0),(.25,-.35),(.45,.2),(.7,.25),(1,.2)),0,0));head(c,K(t,(0,.55),(.25,.05),(.5,.5),(.75,.1),(1,.05)),K(t,(0,.5),(.25,.0),(.35,.45),(.42,-.45),(.49,.45),(.56,-.3),(.64,0),(1,0)));c.mul('jaw',ax(X,.2*(1-t)))
    for s in(-1,1):feet(c,s,np.stack([s*.24+0*t,K(t-.05*(s<0),(0,.12),(.22,.12),(.38,.32),(.5,.15),(1,.15)),K(t-.05*(s<0),(0,-.55),(.2,-.55),(.5,.02+.1*s),(1,.02+.1*s))],-1),pitch=K(t,(0,1.4),(.2,1.3),(.5,.45),(.75,0),(1,0)),yaw=s*.4,toe=-K(t,(0,0),(.2,.7),(.5,.4),(.75,0),(1,0)))
    reach(c,1,K(t,(0,.42,.12,.95),(.18,.34,.10,.72),(.45,.34,.10,.62),(.62,.4,.45,.5),(1,.38,.75,.32)),pole=(.9,.3,-.6));c.setg('hand1',slerp(eu(-1.1*np.ones(n)),c.world()[0][:,I['hand1']],sm(t,.45,.65)));fist(c,1,.1+.4*t)
    wield(c,K(t,(0,-.45,.12,.35),(.18,-.36,.12,.62),(.45,-.36,.12,.6),(.62,-.42,.5,.5),(1,-.36,.95,.45)),eu(K(t,(0,1.4),(.45,1.4),(.65,.4),(1,-.7)),.25,.25),pole=(-.9,.3,-.6));w=sm(t,.2,.02);c.q=slerp(c.q,np.tile(q0,(n,1,1)),np.broadcast_to(w[:,None],(n,len(J))));c.o=c.o*(1-w[:,None,None])+o0*w[:,None,None];stand_end(c,.76,1.)
    lie(c,MESH,0,1.);pickup(c,f,.02,.3);curl(c,.3,.0,0);clear(c,MESH);return soft(c)
def dying(f):
    """the same fall, and then what is left in him: a kick or two, the tail falls, the jaw drops"""
    c=Clip(f.n+54,60);m=f.n;c.q[:m]=f.q;c.o[:m]=f.o;c.q[m:]=f.q[-1];c.o[m:]=f.o[-1];u=np.maximum(0,np.arange(c.n)-m+14)/60;k=np.exp(-u*3.2)*np.sin(S2*u*5.5)*(u>0)
    c.mul('knee-1',ax(X,.32*np.abs(k)));c.mul('foot-1',ax(X,-.5*k));c.mul('fing1',ax(Z,-.5*np.abs(k)));c.mul('jaw',ax(X,.22*sm(u,.2,.8)));c.mul('head',eu(0,.12*sm(u,.3,.8),.10*sm(u,.3,.8)));return c
@clip
def Die_Back():return dying(Fall_Back())
@clip
def Die_Front():return dying(Fall_Front())
def make(k):return C[k]()
