"""The Hellhound's clips. It is hooded and hunts by scent, so the nose leads everything it does.
Times are seconds in the game; lengths are model units (nose to tail = 1). u means the share of the act the game counts."""
import hmesh; from hmesh import SM,NL,CHAIN,STEP; from core import *
import core; from scipy.ndimage import gaussian_filter1d as gf
CL={}; LK=float(np.linalg.norm(STEP)); DN=nrm(A(STEP,float))
def clip(T,loop=True,stride=0,n=1,**ex):
    """stride: metres of ground to one stride in the game; n strides to the clip"""
    def f(fn):
        def g():
            a=Act(T,loop,SD*stride*n/SM/T,1.,stride=stride,strides=n,**ex); a.name=fn.__name__; a.n=n; fn(a); a.tail_floor(); a.tufts(); leash(a); return a
        CL[fn.__name__]=g; return g
    return f
def leash(s):
    G=9.81/SM*s.ex.pop('weight',1.); air=s.ex.pop('wind',0.)/SM; sky=s.ex.pop('sky',0); s.ex.pop('w',0)
    return hang(s,G,air,sky)
def hang(s,G,air,sky): # a chain with weight: hangs from the collar, drags over the ground, keeps off the legs
    R0,P0=s.world('link0'); dt=1/FPS; sub=6; h=dt/sub; F=s.F-1 if s.loop else s.F; laps=max(2,int(np.ceil(2.2/s.T))+1) if s.loop else 1; v=s.v/SD; pre=0 if s.loop else 45
    X_=P0[0]+np.outer(np.arange(NL+1),DN*LK); V=X_*0; out=np.zeros((s.F,NL+1,3)); w=np.ones(NL+1); w[0]=0
    X_[:,0]-=.02; seq=[(-1,0)]*(60 if s.loop else 90)+[(l,i) for l in range(laps) for i in range(F)]; last=P0[0]
    for l,i in seq:
        tgt=P0[i]
        for k in range(sub):
            old=X_.copy(); X_=X_+V*h; X_[:,1]-=G*h*h; X_[1:,2]-=air*h*h; X_[0]=last+(tgt-last)*(k+1)/sub
            for _ in range(14):
                d=X_[1:]-X_[:-1]; L=np.linalg.norm(d,axis=1,keepdims=True); c=d*(1-LK/np.maximum(L,1e-9)); ww=(w[1:]+w[:-1])[:,None]
                for o in(0,1): # red and black, so that it settles
                    d=X_[1+o::2]-X_[o:-1:2]; L=np.linalg.norm(d,axis=1,keepdims=True); a_,b_=w[o:-1:2][:,None],w[1+o::2][:,None]; c=d*(1-LK/np.maximum(L,1e-9))/(a_+b_); X_[o:-1:2]+=a_*c; X_[1+o::2]-=b_*c
                e_=X_[2:]-X_[:-2]; L=np.linalg.norm(e_,axis=1,keepdims=True); c=e_/np.maximum(L,1e-9)*np.maximum(1.45*LK-L,0)*.25; X_[2:]+=c; X_[1:-2]-=c[1:]
                up=np.maximum(.013-X_[1:,1]-(9 if sky and .03<s.t[i]<.97 else 0),0); X_[1:,1]+=up; old[1:,1]+=up
                q=X_[2:]; side=ss((q[:,2]+.36)/.05)*ss((.44-q[:,2])/.05)*ss((.36-q[:,1])/.04); dx=np.where(q[:,0]>-.128,(-.128-q[:,0])*side*.4,0); q[:,0]+=dx; old[2:,0]+=dx*.97
            V=(X_-old)/h*(1-2.2*h); sp_=np.linalg.norm(V-V[0]*0,axis=1,keepdims=True); V*=np.minimum(1,7/np.maximum(sp_,1e-6)); g=X_[:,1]<.0145; fr=1-np.exp(-22*h); V[g,0]*=1-fr; V[g,2]+=(-v-V[g,2])*fr; V[g,1]=np.minimum(V[g,1],0.)
        last=tgt
        if l==laps-1 or not s.loop and l>=0: out[i]=X_
    if s.loop: # close the ring
        out[-1]=out[0]; m=min(F//4,14); 
        end=X_; e=(out[0]-out[F-1])-(out[F-1]-out[F-2])
        for j in range(m): out[F-1-j]+=e*.5*(1-j/m)**2
    out=gf(out[:-1],1.6,axis=0,mode='wrap')[np.r_[0:s.F-1,0]] if s.loop else gf(out,1.3,axis=0,mode='nearest'); out[:,0]=P0
    D=nrm(np.diff(out,axis=1)); Rp=s.world('neck2')[0]; u=np.broadcast_to(mv(Rp[:1],DN)[0],(s.F,3)); R=Rp.copy()
    for k in range(NL): # each link turns no more than it must from the one above
        a=mv(R,DN); b=D[:,k]; c=np.cross(a,b); d=(a*b).sum(1,keepdims=True); K_=np.zeros((s.F,3,3)); K_[:,0,1],K_[:,0,2],K_[:,1,0],K_[:,1,2],K_[:,2,0],K_[:,2,1]=-c[:,2],c[:,1],c[:,2],-c[:,0],-c[:,1],c[:,0]
        Q=np.eye(3)+K_+K_@K_/np.maximum(1+d,.05)[...,None]; R=X.from_matrix(Q@R).as_matrix(); s.setworld(f'link{k}',R)
sm=lambda t,a,b:ss((t-a)/(b-a))
def sniff(s,on,f=5.5,open=.05): # quick breaths through the nose
    n=max(1,round(f*s.T)); q=s.sn(n); on=A(on,float); s.jaw(open+.05*on*(q>0)*q,.25*on*(1+q)); s.breathe(.35*s.sn(max(1,round(.4*s.T)))*(1-on)+.35*on*q); return q
@clip(8.)
def Stand(s): # head up, tasting the wind: a long draw to one side, then the other, weight going from foot to foot
    br=s.sn(3); w=s.sn(1); w2=s.sn(2,.1); on=s.k({0:0,.6:0,1.1:1,2.6:1,3.0:.1,4.2:.1,4.6:1,6.4:1,6.9:0,8:0})
    yaw=s.k({0:0,.7:0,1.35:30,2.6:36,3.2:4,4.2:0,4.8:-32,6.2:-38,7.1:-4,8:0}); up=s.k({0:0,.7:0,1.2:-17,2.5:-24,3.1:-2,4.2:0,4.7:-14,5.6:-26,6.3:-20,7.1:0,8:0}); q=sniff(s,on)
    s.body(-.006+.002*br,.006*w,.010*w2,.6*w,0,1.4*w2); s.spine(2+1.2*br,yaw*.16,1.2*w2); s.neck(3+up+1.*br+1.1*on*q,yaw,yaw*.14,head=-.8*on*q); s.tongue(0)
    s.tail(-2+5*w-.25*up,10*s.sn(2)+6*s.sn(5),6)
    s.stand({'FR':[(0,0,0,0,0),(3.25,3.6,.004,.022,.030),(7.2,7.55,0,0,.028)],'HL':[(0,0,0,0,0),(3.55,3.95,.006,-.03,.026),(7.35,7.75,0,0,.026)]})
    s.ears(3,s.k({0:0,1:0,1.3:18,2.6:14,3.2:2,4.4:2,4.7:18,6.2:14,7:0,8:0}))
@clip(6.)
def Scent(s): # nose to the ground, sweeping for the trail; stops where it is strong, snorts
    n=2; sw=s.k({0:0,.7:26,1.3:30,2.1:-6,2.7:-30,3.3:-34,4.0:-10,4.4:-8,5.0:-9,6:0}); hold=s.k({0:0,3.9:0,4.3:1,4.9:1,5.2:0,6:0}); sn_=np.exp(-((s.t-5.05)/.07)**2); q=sniff(s,1,6.5,.07)
    s.body(-.036-.010*hold,.012*hold,.012*s.sn(1,.1),9+1.5*hold,0,1.6*s.sn(1,.1)); s.spine(6,sw*.2,2*s.sn(1,.1)); s.neck(0)
    s.rot('neck1',37+2*q*.3+3*hold,sw*.42,-sw*.05); s.rot('neck2',21-6*sn_,sw*.34,-sw*.08); s.rot('head',-9+1.2*q-7*sn_-4*hold,sw*.3,-sw*.16); s.jaw(.07+.05*np.maximum(q,0)+.35*sn_,.4+.3*q); s.tongue(0)
    s.tail(12+9*hold,14*s.sn(3)+4*s.sn(8)*hold,4)
    s.stand({'FL':[(0,0,.006,.0,0),(.35,.75,.022,.035,.03),(2.3,2.7,.006,.0,.03)],'FR':[(0,0,.006,.02,0),(2.0,2.35,.024,.055,.03),(4.9,5.3,.006,.02,.03)]}); s.ears(8,s.k({0:0,3.9:0,4.2:16,4.9:14,5.1:0,6:0}))
def trunk(s,**k): pass
@clip(1.32*2,stride=1.22,n=2)
def Walk(s): # heavy and low, nose close to the ground, quartering left and right; the shoulders rise over each forefoot
    n=2; f=np.cos(2*pi*(2*n*s.p-2*.17)); r=s.sn(n,.1); q=sniff(s,.8,6,.08); sw=16*s.sn(1,.1)
    s.body(-.024+.004*f,0,.008*r,4-4.4*f,1.8*s.sn(n,.3),2.8*r); s.spine(4-4.*f,6*s.sn(n,.3)+.1*sw,3.4*r); s.neck(24+3.4*np.cos(2*pi*(2*n*s.p-2*.21))+.8*q,sw,-2*r-.1*sw,head=-6); s.tongue(0); s.tail(4+4*f,15*s.sn(n,.2),2)
    s.gait({'HL':(0,.65,.0,.082),'FL':(.26,.62,-.022,.072),'HR':(.5,.65,.0,.082),'FR':(.76,.62,-.022,.072)},(.054,.040),n); s.ears(7,4)
@clip(.72*4,stride=1.55,n=4)
def Trot(s): # diagonal pairs with a real bounce between them; the head stays level and points the way
    n=4; c=s.sn(2*n,.20); r=s.sn(n,.0); q=s.sn(17)
    s.body(-.002+.013*c,0,.005*r,1,0,2.0*r); s.spine(3+2*c,5.5*s.sn(n,.12),3.4*r); s.neck(10-2.8*c,7*s.sn(1),-1.6*r,head=-4+1.5*c); s.jaw(.30+.06*q,.3); s.tongue(0); s.breathe(.7*q); s.tail(14+6*c,24*s.sn(n,.15),-2,lag=.04)
    s.gait({'FL':(0,.44,.0,.070),'HR':(.02,.45,.0,.074),'FR':(.5,.44,.0,.070),'HL':(.52,.45,.0,.074)},(.066,.052),n); s.ears(14,0)
@clip(.60*3,stride=1.95,n=3)
def Canter(s): # three beats: one hind, the pair, the leading fore, then all four off the ground. It rocks from haunch to shoulder
    n=3; g=lambda ph:s.sn(n,ph); q=s.sn(9)
    s.body(-.004+.020*g(.62),.004*g(.4),.004*g(.1),1+6.2*g(.27),0,2*g(.12)); s.spine(5+13*g(.60),3*g(.2),2.5*g(.3)); s.neck(8-8*g(.27),4*s.sn(1),-1.5*g(.12),head=-5-2*g(.33)); s.jaw(.40+.12*g(.55),.5+.2*q); s.tongue(0); s.breathe(.8*g(.55)); s.tail(20+14*g(.5),12*g(.2),-4+8*g(.6),lag=.03)
    s.gait({'HL':(0,.34,.045,.094),'HR':(.17,.33,.045,.088),'FL':(.24,.32,.0,.058),'FR':(.46,.32,.01,.055)},(.078,.064),n); s.ears(22,-4)
@clip(.56*3,stride=2.55,n=3)
def Gallop(s): # 1:13 and 3:52 in the dog film: gathers all four feet under a rounded back, then throws itself out long
    n=3; g=lambda ph:s.sn(n,ph); a=g(.57)
    s.body(-.006+.027*g(.50),0,0,1+7.0*g(.31),0,1.8*g(.1)); s.spine(5+23*a,2*g(.2),2.5*g(.3)); s.neck(7-11*g(.29),2*s.sn(1),0,head=-6-4*g(.36)); s.jaw(.55+.15*g(.6),.8); s.tongue(0); s.tail(26+20*g(.5),14*g(.2),-6+12*a,lag=.026); s.breathe(.9*g(.55))
    s.gait({'HL':(.0,.245,.07,.104),'HR':(.10,.245,.07,.100),'FR':(.42,.235,-.005,.056),'FL':(.54,.235,.02,.056)},(.092,.080),n); s.ears(27,-6)
@clip(.5,False)
def Sit(s): # comes in fast: forefeet plant and brace, haunches drop under it; nose up, one long draw; then it sinks and loads for the spring
    k=s.k; si=k({0:0,.05:.18,.15:.80,.22:1.03,.30:1,.40:.96,.5:.86}); co=k({0:0,.33:0,.42:.45,.5:1}); q=np.sin(2*pi*s.t*8)*sm(s.t,.17,.22)*(1-sm(s.t,.34,.38))
    s.body(-.103*si-.050*co,k({0:0,.1:.030,.22:.0,.33:0,.5:-.045}),0,k({0:0,.07:6,.15:-20,.22:-39,.33:-38,.42:-28,.5:-13})); s.spine(18*si+12*co); s.neck(k({0:4,.07:12,.15:14,.22:8,.30:-1,.36:2,.44:18,.5:14})+1.6*q,0,0,head=k({0:0,.22:-4,.30:-14,.36:-10,.5:-12})-1.5*q); s.jaw(k({0:.3,.12:.12,.3:.08,.38:.15,.5:.7})+.05*q,k({0:.3,.3:.6,.5:1})); s.tongue(0); s.breathe(k({0:0,.18:0,.31:1.3,.42:.9,.5:.2}))
    s.tail(k({0:20,.12:30,.22:55,.5:40}),k({0:0,.2:9,.32:-9,.5:4}),k({0:0,.2:-14,.5:-4}))
    for L in('FL','FR'):
        d=.02 if L=='FL' else 0.; s.foot(L,np.stack([np.full(s.F,HOME[L][0]*(1-.08*si[0]+.0)),.030*np.sin(pi*np.clip(s.t/.09,0,1)),HOME[L][1]+k({0:0,.09:.060,.2:-.01,.34:-.015,.5:-.015})+d],1),th=None)
    for L in('HL','HR'):
        o=.0 if L=='HL' else .02; s.foot(L,np.stack([HOME[L][0]*(1+.30*si),.026*np.sin(pi*np.clip((s.t-.02-o)/.13,0,1)),HOME[L][1]+k({0:0,.02+o:0,.15+o:.150,.5:.165})],1),th=14+k({0:0,.06:4,.2:46,.33:47,.5:36}),yaw=SG[L[1]]*11*si)
    s.ears(k({0:14,.15:4,.36:0,.5:24}),k({0:0,.2:16,.34:18,.5:-4}))
@clip(1.0,False,weight=.42,wind=26.,sky=1)
def Leap(s): # hind legs drive out behind it, forelegs tuck then reach; jaws open wide on the way down; the forefeet take the ground first
    k=s.k; t=s.t; pit=k({0:-13,.07:-27,.16:-30,.32:-19,.5:-3,.7:12,.88:20,1:19}); lift=k({0:-.150,.06:-.045,.12:.0,.3:.012,1:-.01})
    s.body(lift,k({0:-.045,.08:.02,.2:.01,1:0}),0,pit); s.spine(k({0:26,.07:2,.17:-15,.34:-6,.5:17,.68:12,.86:-7,1:2})); s.neck(k({0:14,.08:16,.2:14,.45:2,.68:-20,.88:-29,.95:-20,1:-12}),0,k({0:0,.6:0,.85:9,1:4}),head=k({0:-12,.2:0,.7:-8,1:-6})); s.jaw(k({0:.7,.15:.35,.5:.5,.78:1.45,.93:1.4,1:.8}),k({0:1,.2:.6,.7:1,1:1})); s.tongue(0); s.tail(k({0:40,.12:10,.3:4,.55:34,.8:52,1:44}),k({0:0,.4:7,.8:-7,1:0}),k({0:0,.3:-10,.7:14,1:6})); s.breathe(k({0:.4,.2:-.4,1:.4}))
    # the ground falls away under it: feet are placed from the hips and shoulders once they have left it
    for i,L in enumerate(('FL','FR')):
        o=.02*i; W=s.pos(LEG[L][1]); w=sm(t,.0,.07); g=np.stack([np.full(s.F,HOME[L][0]),0*t,np.full(s.F,HOME[L][1]-.015)],1)
        dy=k({0:-.27,.09+o:-.17,.25+o:-.115,.46+o:-.13,.68+o:-.17,.86:-.262,1:-.255}); dz=k({0:.05,.09+o:.075,.25+o:.045,.46+o:.075,.68+o:.200,.86:.165,1:.115})+.02*i*sm(t,.5,.7)
        p=np.stack([np.full(s.F,SG[L[1]]*.066),W[:,1]+dy,W[:,2]+dz],1); p[:,1]-=GY['F']; p[:,1]=np.maximum(p[:,1],-4*1.2/SM*t*(1-t)); pt=k({0:20,.09+o:58,.25+o:88,.46+o:74,.7+o:22,.86:-4,1:0}); th=k({0:10,.09+o:-40,.25+o:-72,.46+o:-48,.7+o:30,.88:38,1:26})
        s.foot(L,g*(1-w)[:,None]+p*w[:,None],pt*w,th=th*w+10*(1-w),free=.0*w)
    for i,L in enumerate(('HL','HR')):
        o=.018*i; W=s.pos(LEG[L][1]); w=sm(t,.085+o,.15+o); g=np.stack([np.full(s.F,HOME[L][0]*1.2),-1.65*t*(t>0),HOME[L][1]+.165-k({0:0,.09:.20,.2:.36,1:.36})],1) # still pushing at the ground it leaves
        dy=k({0:-.2,.16+o:-.200,.30+o:-.165,.50+o:-.135,.72+o:-.150,1:-.205}); dz=k({0:0,.16+o:-.235,.30+o:-.195,.50+o:-.030,.72+o:.045,1:.115})
        p=np.stack([np.full(s.F,SG[L[1]]*.078),W[:,1]+dy,W[:,2]+dz],1); p[:,1]-=GY['H']; p[:,1]=np.maximum(p[:,1],-4*1.2/SM*t*(1-t)); pt=k({0:0,.1+o:42,.18+o:78,.32+o:80,.52+o:52,.75+o:22,1:4}); th=k({0:50,.08:5,.16+o:-52,.32+o:-44,.52+o:10,.75+o:26,1:30})
        s.foot(L,g*(1-w)[:,None]+p*w[:,None],pt,th=th)
    s.ears(k({0:24,.3:26,.7:22,1:14}),k({0:-4,1:-4}))
@clip(.42,False)
def Land(s): # shoulders take the weight, the back folds, the hind feet swing in past the forefeet and it is off again
    k=s.k; s.body(k({0:-.012,.08:-.074,.15:-.080,.26:-.030,.42:-.006}),k({0:0,.1:.02,.42:0}),0,k({0:19,.07:14,.16:1,.25:-5,.42:0})); s.spine(k({0:4,.1:15,.2:24,.3:10,.42:4})); s.neck(k({0:-12,.07:6,.14:16,.25:2,.42:6}),0,0,head=-4); s.jaw(k({0:.8,.1:.45,.42:.4}),.8); s.tongue(0); s.tail(k({0:44,.12:58,.25:22,.42:16}),k({0:0,.2:8,.42:0}),0); s.breathe(k({0:0,.12:-1,.42:.3}))
    for i,L in enumerate(('FL','FR')): s.foot(L,np.stack([np.full(s.F,HOME[L][0]),k({0:0,.24+.06*i:0,.32+.05*i:.035,.42:0}),HOME[L][1]+k({0:.075+.03*i,.12:.03,.24+.06*i:-.045,.42:0})],1),pitch=k({0:0,.2:0,.33:32,.42:0}))
    for i,L in enumerate(('HL','HR')): s.foot(L,np.stack([np.full(s.F,HOME[L][0]*1.05),k({0:.085,.07:.055,.15+.02*i:0,.42:0}),HOME[L][1]+k({0:.12,.15+.02*i:.150,.42:0})],1),pitch=k({0:4,.15:0,.42:0}))
    s.ears(k({0:14,.1:30,.42:14}))
HIT=.449
@clip(.817,False,hit=HIT)
def Bite(s): # rocks back on its haunches with the head drawn in, steps through with the left fore and snaps; hangs on, wrenches once, lets go
    k=s.k; t=s.t
    s.body(k({0:-.01,.16:-.048,.26:-.052,.36:-.012,.45:.004,.54:-.022,.68:-.022,.817:-.01}),k({0:0,.18:-.060,.27:-.068,.37:.045,.45:.115,.53:.095,.62:.050,.72:.015,.817:0}),k({0:0,.2:-.008,.45:.006,.58:-.012,.7:.006,.817:0}),k({0:0,.18:-3,.28:2,.40:-7,.46:-2,.56:11,.68:8,.817:0}),k({0:0,.45:0,.54:6,.64:-6,.817:0}),k({0:0,.45:0,.55:5,.65:-4,.817:0}))
    s.spine(k({0:4,.2:17,.28:18,.42:-9,.48:-6,.58:10,.817:4}),k({0:0,.2:-4,.44:2,.54:9,.64:-9,.817:0})); s.neck(k({0:3,.14:10,.26:15,.34:4,.42:-13,.449:-7,.50:4,.60:12,.70:6,.817:3}),k({0:0,.2:6,.42:-2,.47:0,.54:22,.64:-23,.74:-4,.817:0}),k({0:0,.3:0,.42:15,.50:12,.57:-15,.66:12,.817:0}),head=k({0:-3,.24:2,.38:-17,.449:3,.55:4,.817:-3}))
    s.jaw(k({0:.12,.18:.35,.30:.75,.39:1.5,.425:1.5,.449:.50,.62:.50,.69:.75,.76:.2,.817:.12}),k({0:.3,.2:1,.7:1,.817:.3})); s.tongue(0); s.breathe(k({0:0,.24:1.1,.45:-.8,.817:0})); s.tail(k({0:2,.22:18,.44:4,.58:44,.7:30,.817:2}),k({0:0,.3:-7,.55:18,.68:-14,.817:0}),0)
    s.stand({'FL':[(0,0,0,0,0),(.25,.42,.012,.155,.060),(.62,.79,0,0,.040)],'FR':[(0,0,0,0,0),(.33,.47,.018,.050,.030),(.66,.80,0,0,.022)],'HL':[(0,0,0,0,0),(.12,.24,.012,.030,.018),(.68,.81,0,0,.02)]}); s.ears(k({0:6,.25:24,.55:20,.817:6}),0)
@clip(.817,False,hit=HIT)
def Maul(s): # goes in low from its right side, takes hold and whips the head: two hard shakes with the whole back in them
    k=s.k; t=s.t; e=k({0:0,.45:0,.485:1,.70:1,.79:0,.817:0}); w=e*np.sin(2*pi*(t-.449)/.19); w2=e*np.sin(2*pi*((t-.449)/.19-.14))
    s.body(k({0:-.01,.2:-.056,.36:-.052,.45:-.040,.56:-.054,.70:-.050,.817:-.01}),k({0:0,.2:-.045,.28:-.050,.40:.080,.45:.105,.55:.045,.70:.025,.817:0}),k({0:0,.24:-.026,.42:.010,.817:0})+.014*w2,k({0:0,.2:2,.32:7,.45:4,.55:15,.7:14,.817:0}),k({0:0,.24:9,.42:-3,.817:0})+9*w2,5*w)
    s.spine(k({0:4,.24:16,.42:-4,.56:14,.817:4}),k({0:0,.24:12,.42:-6,.5:0,.817:0})+13*w2,6*w); s.neck(k({0:3,.14:14,.28:24,.40:7,.449:10,.56:2,.72:4,.817:3}),k({0:0,.24:20,.41:-8,.47:0,.817:0})+27*w,k({0:0,.26:-8,.40:-28,.47:-20,.6:0,.817:0})+17*e*np.sin(2*pi*((t-.449)/.19+.1)),head=k({0:-3,.24:4,.39:-15,.449:2,.817:-3}))
    s.jaw(k({0:.12,.18:.3,.30:.8,.39:1.45,.42:1.45,.449:.50,.71:.50,.76:.8,.817:.12}),k({0:.3,.2:1,.75:1,.817:.3})); s.tongue(0); s.breathe(k({0:0,.24:1.1,.45:-.8,.817:0})); s.tail(k({0:2,.24:20,.5:46,.7:52,.817:2}),k({0:0,.24:-14,.45:6,.817:0})-22*w2,0,lag=.025)
    s.stand({'FR':[(0,0,0,0,0),(.23,.40,.060,.135,.050),(.66,.80,0,0,.035)],'FL':[(0,0,0,0,0),(.32,.45,.056,.045,.030),(.70,.81,0,0,.022)],'HR':[(0,0,0,0,0),(.10,.22,.022,.030,.018),(.68,.81,0,0,.018)],'HL':[(0,0,0,0,0),(.49,.66,.03,-.035,.075),(.72,.81,0,0,.014)]}); s.ears(k({0:6,.25:26,.7:22,.817:6}),0)
@clip(5.6)
def Howl(s): # stands over the bell it has taken: breath, muzzle to the sky, two long calls
    u=s.k({0:0,.7:-.25,1.35:1,1.7:1.04,2.6:.97,2.95:.55,3.35:1.03,4.4:.98,5.0:.1,5.6:0}); on=s.k({0:0,.95:0,1.35:1,2.55:.9,2.85:0,3.05:0,3.35:1,4.35:.85,4.7:0,5.6:0}); tr=on*s.sn(31)
    s.body(-.012*u,-.026*u,0,-10*u); s.spine(3-8*u,0,1.5*s.sn(1)); s.neck(3-37*u+1.6*on*s.sn(5),5*s.sn(1)*u,3*s.sn(2)*u,head=-3-22*np.clip(u,0,2)+.4*tr); s.jaw(.10+.72*on,-.25*on); s.tongue(0); s.breathe(s.k({0:0,.95:1.4,1.35:1.1,2.6:-.8,3.05:1.1,4.5:-.9,5.0:.4,5.6:0})); s.tail(4-8*u,6*s.sn(1),4)
    s.stand({'FL':[(0,0,.004,.0,0),(.5,.85,.012,.035,.03),(4.9,5.25,.004,.0,.03)]},wide=.006); s.ears(24*np.clip(u,0,1),0)
def lying(s,w,limp,t0=0): # on its right side; w 0 to 1 from standing. Legs are set by joint angles, since nothing holds them
    pass
LIE=dict(y=-.186,roll=-84)
def fell(s,w,pad,head,jaw,tail=0,curl=0,drop=0,pit=0):
    """w: how far over it has gone (0 on its feet, 1 on its right side); pad: swing of each leg in degrees FL FR HL HR"""
    s.body(LIE['y']*np.clip(w,0,2)**1.15+.062*np.sin(pi*np.clip(w,0,1))**2,0,-.045*np.sin(pi*np.clip(w,0,1))-.03*w,pit,0,LIE['roll']*w); s.d['body'][:,1]-=drop; s.spine(6*w+curl,0,-6*w); s.jaw(jaw,.6); s.tongue(0); s.neck(head[0],head[1],head[2]-14*w)
    q=ss(np.clip((w-.12)/.75,0,1)); base={'FL':(14,-16,-22,34),'FR':(-8,-34,-30,50),'HL':(-10,26,-16,22),'HR':(16,8,-8,26)}
    gl={L:s.world(LEG[L][1])[0] for L in FEET}; keep={}
    for L in FEET: s.foot(L,(HOME[L][0],0,HOME[L][1]))
    for i,L in enumerate(FEET):
        for j,(n,b) in enumerate(zip(LEG[L][1:],base[L])):
            a=b+pad[i]*(1.,-.8,.5,.3)[j]; tgt=eul(a,0,(-20 if L[1]=='L' else -3) if j==0 else 0)
            r=torv(T_(s.R[n])@np.broadcast_to(tgt,(s.F,3,3))); s.R[n]=s.R[n]@X.from_rotvec(r*q[:,None]).as_matrix()
        s.d[LEG[L][1]]=s.d[LEG[L][1]]*(1-q)[:,None]
        offground(s,L)
def offground(s,L,lo=.030): # legs that would go through the ground fold up over it instead
    sc,a,b,c,e=LEG[L]; Rc,W_=s.world(c); Re=s.world(e)[0]; el=s.pos(b)-(s.pos(a)+W_)/2; tip=s.pos(e); need=np.maximum(lo-np.minimum(W_[:,1],tip[:,1]),0); need=s.soften(need*1.0,1.5)
    if need.max()<1e-4: return
    n=s.R[a].copy(),s.R[b].copy(); on=ss(need/.012)[:,None]; s.limb(a,b,c,W_+need[:,None]*A((0,1.,0)),el,1 if L[0]=='F' else -1)
    for q,o in((a,n[0]),(b,n[1])): s.R[q]=o@X.from_rotvec(torv(T_(o)@s.R[q])*on).as_matrix()
    s.setworld(c,Rc); s.setworld(e,Re)
@clip(1.0,False)
def Fall(s): # by how far the body has gone over: forelegs buckle, it goes down on its right shoulder, the head follows late and thumps down
    k=s.k; w=k({0:0,.18:.05,.62:.93,.74:1.02,.84:.99,1:1}); fell(s,w,[k({0:0,.3:26,.7:-16,1:0}),k({0:0,.35:-24,.75:12,1:0}),k({0:0,.4:20,.75:-12,1:0}),k({0:0,.35:-22,.8:8,1:0})],(k({0:3,.2:22,.5:-14,.72:-16,.86:4,1:0}),0,k({0:0,.45:24,.72:18,.86:-6,1:0})),k({0:.2,.3:1.1,.7:.8,1:.42}),curl=k({0:0,.4:10,1:4})); s.tail(k({0:0,.4:40,.8:-8,1:-14}),k({0:0,.5:22,1:4}),0); s.breathe(0*w); s.ears(k({0:6,.4:26,1:12}))
@clip(2.4)
def Struggle(s): # knocked down but alive: on its side, legs running at nothing, the head heaves up and drops back
    h=s.k({0:0,.25:0,.55:1,.8:.75,1.05:.95,1.4:0,2.4:0}); a=np.ones(s.F)+.012*s.sn(4); amp=.55+.45*h
    fell(s,a,[amp*30*s.sn(4),amp*30*s.sn(4,.5),amp*26*s.sn(4,.3),amp*26*s.sn(4,.8)],(6*h-4*s.sn(4)*h,-10*h,34*h),.45+.45*h+.05*s.sn(8),curl=5*s.sn(2)); s.tail(-14+16*h,14*s.sn(2),0); s.breathe(.9*s.sn(5)); s.ears(20,0)
@clip(.9,False)
def Rise(s): # from its side: rolls up on its chest, forelegs out and under, shoulders first, then the haunches; a shake to settle the hood
    k=s.k; t=s.t; w=k({0:1,.10:1.0,.24:.62,.40:.16,.50:.03,.62:0,.9:0}); fell(s,w,[k({0:0,.2:30,.45:0,.9:0}),k({0:0,.25:30,.45:0,.9:0}),k({0:0,.2:22,.5:0,.9:0}),k({0:0,.2:-18,.5:0,.9:0})],(k({0:0,.12:14,.35:6,.55:-8,.7:6,.9:3}),0,k({0:0,.12:34,.34:6,.5:0,.9:0})),k({0:.45,.2:.8,.6:.4,.9:.15}),curl=k({0:4,.4:14,.9:0}))
    low=k({0:0,.26:0,.40:1,.46:.85,.62:.25,.9:0}); s.d['body'][:,1]-=.125*low; R0=k({0:0,.3:0,.46:-16,.62:7,.76:0,.9:0}); s.R['body']=s.R['body']@rx(R0)
    q=1-ss(np.clip((w-.12)/.75,0,1)); keep={n:s.R[n].copy() for L in FEET for n in LEG[L][1:]}; kd={L:s.d[LEG[L][1]].copy() for L in FEET}
    for L in FEET: s.foot(L,(HOME[L][0]*(1.12),0,HOME[L][1]))
    for L in FEET:
        for n in LEG[L][1:]: r=torv(T_(keep[n])@s.R[n]); s.R[n]=keep[n]@X.from_rotvec(r*q[:,None]).as_matrix()
        s.d[LEG[L][1]]*=q[:,None]; offground(s,L)
    sh=np.sin(2*pi*(t-.60)/.1)*sm(t,.58,.64)*(1-sm(t,.80,.88)); s.R['head']=s.R['head']@eul(0,5*sh,16*sh); s.R['neck2']=s.R['neck2']@eul(0,3*sh,9*sh); s.tail(k({0:-14,.4:30,.9:0}),12*sh,0); s.ears(k({0:14,.5:10,.9:4}),0,1.2)

@clip(1.5,False)
def Death(s): # all the strength goes at once: the forehand drops on its chest, the haunches after it, it keels over; the head falls last; a hind leg kicks twice
    k=s.k; t=s.t; w=k({0:0,.34:.03,.46:.10,.74:.94,.83:1.02,.92:.99,1.02:1,1.5:1}); kick=np.exp(-((t-1.06)/.05)**2)*17+np.exp(-((t-1.23)/.05)**2)*9
    fell(s,w,[k({0:0,.5:18,.8:-14,1.1:0,1.5:0}),k({0:0,.5:-16,.85:11,1.15:0,1.5:0}),k({0:0,.55:16,.85:-10,1.1:0,1.5:0})-kick,k({0:0,.55:-16,.9:6,1.1:0,1.5:0})],
      (k({0:3,.07:-16,.2:4,.36:30,.5:16,.72:-12,.86:-15,.98:3,1.08:-1,1.5:0}),k({0:0,.1:7,.4:-8,.8:0,1.5:0}),k({0:0,.36:4,.62:22,.86:20,.98:-5,1.08:1,1.5:0})),
      k({0:.2,.08:1.3,.3:.9,.6:.35,.95:.55,1.0:.38,1.5:.42}),curl=k({0:0,.1:-5,.4:14,1:5,1.5:4}),drop=k({0:0,.08:-.006,.22:.055,.38:.112,.52:.112,.70:.160,.84:.189,1:.186,1.5:.186})-.186*np.clip(w,0,2)**1.15+.062*np.sin(pi*np.clip(w,0,1))**2,pit=k({0:0,.08:-3,.22:15,.38:6,.6:0,1.5:0}))
    for n in[n for L in FEET for n in LEG[L][1:]]: # what the ground does to the legs comes as a shove, not a jump
        q=X.from_matrix(s.R[n]).as_quat(); q*=np.cumprod(np.r_[1,np.where((q[1:]*q[:-1]).sum(1)<0,-1,1)])[:,None]; s.R[n]=X.from_quat(gf(q,2.,axis=0,mode='nearest')).as_matrix()
    s.tail(k({0:0,.1:20,.4:26,.85:-6,1.1:-14,1.5:-14}),k({0:0,.6:12,1.2:4,1.5:4}),0); s.breathe(k({0:0,.1:.9,.4:-.6,.9:-1,1.5:0})); s.ears(k({0:6,.1:24,.4:4,.8:26,1.1:12,1.5:12}))
@clip(.4,False)
def Hit(s): # struck: the head is thrown aside, the back arches away from it, a snarl, and it is back over its feet. Laid over whatever else it does
    k=s.k; s.body(k({0:0,.07:-.022,.18:-.012,.4:0}),k({0:0,.08:-.022,.4:0}),k({0:0,.08:-.012,.4:0}),k({0:0,.08:-4,.2:2,.4:0}),k({0:0,.08:4,.4:0}),k({0:0,.08:6,.2:-2,.4:0})); s.spine(k({0:0,.07:14,.2:-4,.4:0}),k({0:0,.08:-9,.22:3,.4:0}),0)
    s.neck(k({0:0,.06:-16,.18:9,.4:0}),k({0:0,.07:-30,.2:9,.4:0}),k({0:0,.07:18,.2:-7,.4:0})); s.jaw(k({0:0,.06:.9,.2:.5,.4:0}),k({0:0,.06:1,.4:0})); s.tongue(0); s.stand({}); s.tail(k({0:0,.1:-22,.25:8,.4:0}),k({0:0,.1:14,.4:0}),0); s.ears(k({0:0,.07:30,.4:0}))
