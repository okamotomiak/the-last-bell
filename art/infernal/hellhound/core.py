"""maths, limb solving and the pose class, carried over from the hunting dog and refitted. Lengths are in model units.
Clips are written in the dog's own seconds; ts slows each one down for the heavier animal."""
from rig import *
from scipy.interpolate import PchipInterpolator
from scipy.spatial.transform import Rotation as X
FPS=60; pi=np.pi; SD=1.55 # SD: metres per unit of the dog, which its clip speeds are written in
T_=lambda R:np.swapaxes(R,-1,-2)
mv=lambda R,v:np.einsum('...ij,...j->...i',R,v)
nrm=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
def rx(a):
    a=np.atleast_1d(A(a,float))*D2; c,s=np.cos(a),np.sin(a); o,z=np.ones_like(a),np.zeros_like(a); return np.stack([o,z,z,z,c,-s,z,s,c],-1).reshape(-1,3,3)
def eul(x=0,y=0,z=0): # degrees: x tips the nose down, y turns to the dog's left, z rolls (its left side up)
    x,y,z=np.broadcast_arrays(*[np.atleast_1d(A(q,float)) for q in(x,y,z)]); return X.from_euler('YXZ',np.stack([y,x,z],-1),degrees=True).as_matrix()
def K(t,k,loop=False):
    """keyed curve from {time: value}; smooth, never overshoots"""
    ks=sorted(k); v=A([k[q] for q in ks],float); ks=A(ks,float)
    if loop: T=ks[-1]-ks[0]; ks=np.r_[ks[:-1]-T,ks[:-1],ks+T]; v=np.concatenate([v[:-1],v[:-1],v])
    return PchipInterpolator(ks,v)(np.clip(t,ks[0],ks[-1]))
bump=lambda x,c,w:np.exp(-((((x-c)+.5)%1-.5)/w)**2) # bell on a repeating 0-1 phase
TD=A((0,-.53,.85)); TN=A((0,.85,.53)) # along the tongue, and off its surface
def torv(R): return X.from_matrix(R).as_rotvec()
SG={'L':1.,'R':-1.}
LEG={'FL':('scapula_L','shoulder_L','elbow_L','wrist_L','paw_L'),'FR':('scapula_R','shoulder_R','elbow_R','wrist_R','paw_R'),'HL':(None,'hip_L','stifle_L','hock_L','hindpaw_L'),'HR':(None,'hip_R','stifle_R','hock_R','hindpaw_R')}
FEET=('FL','FR','HL','HR'); q0=lambda n:U.pos[U.ix[n]]
HOME={'FL':(.086,.248),'FR':(-.086,.248),'HL':(.092,-.208),'HR':(-.092,-.208)} # where each paw stands: x, z
TH0={L:np.degrees(np.arctan2(-(q0(LEG[L][3])-q0(LEG[L][4]))[2],(q0(LEG[L][3])-q0(LEG[L][4]))[1])) for L in FEET}
DZ={L:HOME[L][1]-q0(LEG[L][1])[2] for L in FEET}; PAD={'F':(.043,-.030),'H':(.050,-.026)} # toe and heel, from the paw joint
GY={'F':q0('paw_L')[1],'H':q0('hindpaw_L')[1]} # height of the paw joint when flat
SHUT=23. # degrees from the sculpted snarl to teeth together
class Act:
    def __init__(s,T,loop=True,v=0,ts=1.2,**ex):
        s.T=T; s.ts=ts; s.loop=loop; s.v=v; s.F=int(round(T*ts*FPS))+1; s.t=np.linspace(0,T,s.F); s.p=s.t/T; s.ex=ex; s.name=''
        s.R={n:np.tile(np.eye(3),(s.F,1,1)) for n in U.names}; s.d={n:np.zeros((s.F,3)) for n in U.names}; s.sc={}; s.over={}; s.lean={}
    def k(s,k): return K(s.t,k,s.loop)
    def sn(s,n=1,ph=0): return np.sin(2*pi*(n*s.p-ph)) # whole waves per clip, so loops close
    def rot(s,n,x=0,y=0,z=0): s.R[n]=np.broadcast_to(eul(x,y,z),(s.F,3,3)).copy()
    def world(s,n):
        i=U.ix[n]; k=U.par[i]
        if k<0: return s.R[n],s.d[n]+U.off[i]
        R,P=s.world(U.names[k]); return R@s.R[n],P+mv(R,U.off[i]+s.d[n])
    def pos(s,n): return s.world(n)[1]
    def at(s,n,p): R,P=s.world(n); return P+mv(R,A(p,float)-q0(n))
    def setworld(s,n,R): s.R[n]=T_(s.world(U.names[U.par[U.ix[n]]])[0])@np.broadcast_to(R,(s.F,3,3))
    def body(s,y=0,z=0,x=0,pitch=0,yaw=0,roll=0): s.d['body']=np.stack(np.broadcast_arrays(A(x,float)+np.zeros(s.F),A(y,float),A(z,float)),1).copy(); s.rot('body',pitch,yaw,roll)
    def spine(s,arch=0,yaw=0,roll=0): # arch + rounds the back up; shared along the spine, hips and chest turning opposite ways
        a,y,r=A(arch,float),A(yaw,float),A(roll,float); s.rot('loin',-a*.35,-y*.35,-r*.3); s.rot('hips',-a*.35,-y*.35,-r*.3); s.rot('chest',a*.45,y*.45,r*.4)
    def neck(s,x=0,yaw=0,roll=0,head=0):
        x,yaw,roll=A(x,float),A(yaw,float),A(roll,float); s.rot('neck1',x*.42,yaw*.40,roll*.3); s.rot('neck2',x*.28,yaw*.28,roll*.35); s.rot('head',x*.30+A(head,float),yaw*.32,roll*.35)
    def jaw(s,open=0,snarl=0): # 0 closed, 1 as sculpted, above 1 wider still
        o=A(open,float); s.rot('jaw',np.where(o<1,-SHUT*(1-o),15*(o-1))); s.rot('muzzle',3-7*A(snarl,float))
    def tongue(s,out=0,droop=0,curl=0): # out 0-1 slides it over the teeth; droop + hangs, curl + lifts the tip
        o=A(out,float)+np.zeros(s.F); s.d['tongue1']=(-.012+.034*o)[:,None]*TD+(-.006+.007*o)[:,None]*TN; s.rot('tongue1',-2*o); s.rot('tongue2',30*o+A(droop,float)*.45-A(curl,float)*.2); s.rot('tongue3',34*o+A(droop,float)*.8-A(curl,float)*.85)
    def tail(s,lift=0,wag=0,curl=0,lag=.05,n=None): # lift + raises it; wag is a curve (degrees), passed down the tail with a delay
        w=.55*A(wag,float)+np.zeros(s.F); l=.55*A(lift,float)-6+np.zeros(s.F); c=.8*A(curl,float)+np.zeros(s.F) # a heavy brush, not a whip
        def late(v,q):
            if s.loop: return np.interp((s.t-q)%s.T,s.t,v)
            return np.interp(s.t-q,s.t,v)
        for i,(a,b,e) in enumerate(((.55,.34,0),(.30,.26,.2),(.10,.22,.8),(.03,.2,1),(.02,.18,1.2))): s.rot(f'tail{i+1}',late(l,lag*i)*a+late(c,lag*i)*e*.4,late(w,lag*i)*b*1.6)
    def breathe(s,b): s.sc['ribs']=np.stack([1+.055*A(b),1+.03*A(b),1+.0*A(b)],1)
    def soften(s,v,k): # takes the corners off a curve, k in frames
        from scipy.ndimage import gaussian_filter1d as gf
        if s.loop: q=gf(v[:-1],k,mode='wrap'); return np.r_[q,q[:1]]
        return gf(v,k,mode='nearest')
    # ---- legs
    def foot(s,L,pos,pitch=0,th=None,add=0,frame=None,yaw=0,free=0,pole=None,soft=2.):
        """pos: where the paw joint goes (y above its flat height); pitch + points the toes down; th: lean of the pastern, + when its top leans back"""
        f=L[0]; F=s.F; p=np.broadcast_to(A(pos,float),(F,3)).copy(); p[:,1]=s.soften(p[:,1],soft)+GY[f]; pt=s.soften(np.broadcast_to(A(pitch,float),F),soft); Ry=eul(0,yaw); fr=np.broadcast_to(np.eye(3) if frame is None else frame,(F,3,3))@Ry
        R=fr@rx(pt); toe=A((0,-GY[f],PAD[f][0])); heel=A((0,-GY[f],PAD[f][1])); tp=np.where((pt>0)[:,None],toe,heel); p=p+mv(fr,tp)-mv(R,tp) # pitch about the toe tip or the heel, so the paw does not sink
        sc,a,b,c,e=LEG[L]
        up=s.pos(a); dz=mv(T_(fr),p-up)[:,2]
        if th is None: th=(10+175*(dz-DZ[L]) if f=='F' else 14+200*(dz-DZ[L]))+A(add,float)
        th=s.soften(np.clip(th,-105,100)+np.zeros(F),soft); s.lean[L]=th
        Rp=fr@rx(TH0[L]-th); w=p+mv(Rp,q0(c)-q0(e))
        if sc: # the shoulder blade swings with the leg
            g=s.soften(-19*np.tanh(dz/.105),soft)*(1-A(free,float)); s.rot(sc,g)
        S_=s.pos(a); d=w-S_; l1,l2=np.linalg.norm(q0(b)-q0(a)),np.linalg.norm(q0(c)-q0(b)); m=(l1+l2)*.985; D=np.linalg.norm(d,axis=1); ex=D-m; ex=np.where(ex>-.02,.010*np.logaddexp(0,ex/.010),0); PR=s.world(U.names[U.par[U.ix[a]]])[0]; s.d[a]=mv(T_(PR),nrm(d)*np.minimum(ex,.05)[:,None]); s.over[L]=float((D-m).max())
        s.limb(a,b,c,w,(mv(fr,A((SG[L[1]]*.12,0,-1. if f=='F' else 1.))) if pole is None else pole),1 if f=='F' else -1); s.setworld(c,Rp); s.setworld(e,R)
    def limb(s,a,b,c,tgt,pole,sgn,slack=.997):
        u=q0(b)-q0(a); v=q0(c)-q0(b); l1,l2=np.linalg.norm(u),np.linalg.norm(v)
        P=s.pos(a); d=tgt-P; L=np.linalg.norm(d,axis=1); D=np.clip(L,abs(l1-l2)*1.03+.012,(l1+l2)*slack); h=nrm(d); s.short=max(getattr(s,'short',0),float((D-L).max()))
        pole=np.broadcast_to(pole,h.shape); q=nrm(pole-(pole*h).sum(1,keepdims=True)*h); ca=np.clip((l1*l1+D*D-l2*l2)/(2*l1*D),-1,1); sa=np.sqrt(1-ca*ca)
        d1=h*ca[:,None]+q*sa[:,None]; d2=nrm(h*D[:,None]-d1*l1); n=nrm(np.cross(h,-q)); n0=nrm(np.cross(u,A((0,0,sgn),float)))
        fr=lambda f,p:(lambda f_:(lambda p_:np.stack([f_,p_,np.cross(f_,p_)],-1))(nrm(p-(p*f_).sum(-1,keepdims=True)*f_)))(nrm(f))
        s.setworld(a,fr(d1,n)@T_(fr(u,n0))); s.setworld(b,fr(d2,n)@T_(fr(v,n0)))
    def gait(s,spec,H,n=1,toe=1.):
        """spec: foot -> (phase the paw lands, share of the stride on the ground, forward shift, x). H: (front lift, hind lift)"""
        T=s.T/n
        for L,(ph,du,sh,x) in spec.items():
            u=(s.p*n-ph)%1; v=s.v/SD; a=v*du*T/2; st=u<du; q=np.clip((u-du)/(1-du),0,1); w=(1-du)*T
            h0,h1,h2,h3=2*q**3-3*q**2+1,q**3-2*q**2+q,-2*q**3+3*q**2,q**3-q**2; k=.75; z=np.where(st,a-v*u*T,h0*-a+h1*(-v*w*k)+h2*a+h3*(-v*w*k)); f=L[0]=='F'
            hgt=H[0 if f else 1]*np.where(st,0,np.sin(pi*q**.85)**1.35); late=np.clip((u-du*.72)/(du*.28),0,1)
            pt=toe*np.where(st,38*late**2,38+(62 if f else 40)*np.sin(pi*np.clip(q/.62,0,1))**1-(38)*ss(q/.55)-14*np.sin(pi*np.clip((q-.6)/.4,0,1))*1.); ad=np.where(st,-20*late**2,-20*(1-ss(q/.5))-(78 if f else 34)*np.sin(pi*np.clip(q/.8,0,1))**1.5)*toe
            s.foot(L,np.stack([np.full(s.F,x*SG[L[1]]),hgt,HOME[L][1]+sh+z],1),pt,add=ad)
    def stand(s,step={},wide=0,th={}):
        """feet planted at home; step[L] = list of (start, end, dx, dz, lift): the paw lifts and comes down at a new offset from home"""
        for L in FEET:
            x0,z0=HOME[L]; st=step.get(L,[(0,0,0,0,0)]); x=np.full(s.F,float(st[0][2])); z=np.full(s.F,float(st[0][3])); y=np.zeros(s.F); pt=np.zeros(s.F); ad=np.zeros(s.F)
            for a,b,dx,dz,h in st[1:]:
                q=np.clip((s.t-a)/(b-a),0,1); w=ss(q); x+=(dx-x[-1])*w; z+=(dz-z[-1])*w; r=np.sin(pi*q); y+=h*r**1.2; pt+=(55 if L[0]=='F' else 35)*np.sin(pi*np.clip(q*1.3,0,1))*min(1,h/.03); ad-=(60 if L[0]=='F' else 25)*r*min(1,h/.04)
            s.foot(L,np.stack([x0+x*SG[L[1]]+wide*SG[L[1]],y,z0+z],1),pt,th=th.get(L),add=ad)
    def reach(s,L,dx,dy,dz,pitch,th,tilt=0,w=1,ground=None):
        """a forepaw held off the ground, placed from its own shoulder in world directions; tilt turns the whole leg with a reared body"""
        w=np.broadcast_to(A(w,float),s.F); f=rx(np.broadcast_to(A(tilt,float)*w,s.F)); s.rot(LEG[L][0]); sh=s.pos(LEG[L][1]); v=np.stack([np.broadcast_to(A(c,float),s.F) for c in(SG[L[1]]*A(dx,float),dy,dz)],1); p=sh+v; p[:,1]-=GY['F']; pt=pitch; tt=th
        if ground: g,gp,gt=ground; p=g*(1-w)[:,None]+p*w[:,None]; pt=gp*(1-w)+A(pitch)*w; tt=gt*(1-w)+A(th)*w
        p[:,1]=np.maximum(p[:,1],0); s.foot(L,p,pt,th=tt,frame=f,free=w,pole=np.stack([.12*SG[L[1]]*np.ones(s.F),-w,-1+.55*w],1))
    def tail_floor(s): # the brush is long: where it would sink into the ground it lies along it instead
        n0='tail1'; rad=(.066,.066,.062,.054,.034); PR,P=s.world(U.names[U.par[IX['tail1']]]); P=P+mv(PR,U.off[IX['tail1']]); W=PR
        for k in range(5):
            n=f'tail{k+1}'; R=W@s.R[n]; o=TU[k+1]-TU[k]; d=mv(R,o); L=np.linalg.norm(o); lo=np.clip((rad[k]-P[:,1])/L,-.95,.6); a=np.arcsin(np.clip(d[:,1]/L,-1,1)); t=np.arcsin(lo); w=.10; up=w*np.logaddexp(0,(t-a)/w)*(1-ss((a-t-.25)/.25)) # soft landing
            up=s.soften(up,2.5); ax=nrm(np.cross(d,A((0,1.,0)))+1e-6); R=X.from_rotvec(ax*up[:,None]).as_matrix()@R; s.R[n]=T_(W)@R; P=P+mv(R,o); W=R
    def tufts(s,most=-12.): # the fur behind the elbow points back and down however far the elbow folds
        for sd in 'LR':
            W=s.world('shoulder_'+sd)[0]; d=mv(W,nrm(A((0,.36,-.93)))); e=np.degrees(np.unwrap(np.arctan2(d[:,1],-d[:,2]))); e-=360*np.round((e.mean()-40)/360); dn=s.soften(np.minimum(8*np.logaddexp(0,(e-most)/8),135),2.); ax=mv(W,A((-1.,0,0)))
            s.R['tuft_'+sd]=T_(W)@X.from_rotvec(ax*(dn*D2)[:,None]).as_matrix()@W
    # ---- upright ears: back lays them flat along the neck, perk points them; the head's own jerks set them quivering
    def ears(s,back=0,perk=0,amt=1.):
        from scipy.ndimage import gaussian_filter1d as gf
        dt=s.T*s.ts/(s.F-1)/4
        for sd in 'LR':
            q=SG[sd]; tip=q0('eartip_'+sd)+A((q*.01,.03,0)); P=s.at('head',tip); R=s.world('head')[0]; n=3 if s.loop else 1; F=s.F-1
            seq=np.concatenate([P[:-1]]*n+[P[-1:]]) if s.loop else np.r_[np.repeat(P[:1],20,0),P]
            Pm=np.stack([np.interp(np.arange(0,len(seq)-1,.25),np.arange(len(seq)),seq[:,i]) for i in range(3)],1); ac=gf(np.gradient(np.gradient(Pm,dt,axis=0),dt,axis=0),5,axis=0); e=np.zeros(3); ve=np.zeros(3); o=np.zeros((len(Pm),3)); w0=2*pi*6.; z=.32
            for i in range(len(Pm)): ve+=(-ac[i]-w0*w0*e-2*z*w0*ve)*dt; e=e+ve*dt; o[i]=e
            o=o[::4]; o=o[-F:] if s.loop else o[-F:]; o=np.r_[o,o[:1]] if s.loop else np.r_[o[:1],o]; l=mv(T_(R),o)*amt
            fw=14*np.tanh(l[:,2]/.02); si=12*np.tanh(l[:,0]/.02); b=A(back,float)+np.zeros(s.F); pk=A(perk,float)+np.zeros(s.F)
            s.R['ear_'+sd]=(X.from_euler('Y',(q*(b*1.1-pk*.8))[:,None],degrees=True)*X.from_euler('XZ',np.stack([-b*1.9+pk*.5+fw*.6,-si*.6-q*b*.5],1),degrees=True)).as_matrix(); s.rot('eartip_'+sd,-b*.35+fw*.7,0,-si*.6)
