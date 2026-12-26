"""The clips of the zombie bear, keyed on the controls of rig.py, in Blender 5 (pip install bpy numpy). From the top of the repository:
  node art/zombear/unpack.mjs public/actors/zombear.glb /tmp/plain.glb
  python3 art/zombear/clips.py /tmp/plain.glb /tmp/zombear
  node --experimental-strip-types scripts/pack-zombear.mjs /tmp/zombear/zombear-clips.glb
What each is taken from is written beside it. Time is in frames, 30 a second. Side: the bad leg is the left foreleg, bare to the bone on the model."""
import sys, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from rig import Bear, FPS, B
T = math.tau; cos = lambda v: math.cos(T*v); sin = lambda v: math.sin(T*v)
def ss(a, b, v): u = min(1, max(0, (v-a)/(b-a))); return u*u*(3-2*u)
def bump(v, at, wide): d = (v-at+.5) % 1-.5; return math.exp(-(d/wide)**2)
LEG = ('armL','armR','legL','legR')
g = Bear(sys.argv[1]); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
FREE = os.environ.get('ONLY','').split(',') if os.environ.get('ONLY') else None

def body(f, y=0, x=0, z=0, hips=(0,0,0), chest=(0,0,0), neck=(0,0), head=(0,0,0), jaw=.35, tail=(0,0)):
    """hips, chest, head: pitch, yaw, roll as they stand in the yard. neck: how much lower and further left it hangs than the line from chest to head. jaw: 0 shut, 1 as modelled, hanging open."""
    g.key('c_hips', f, loc=(x,y,z), rot=hips)
    # the middle of the back stays over the place given for the hips, so the chest is only turned
    g.key('c_chest', f, rot=chest); g.key('c_neck', f, rot=(neck[0], neck[1], 0)); g.key('c_head', f, rot=head); g.key('jaw', f, rot=((jaw-1)*.5, 0, 0))
    for i in range(1,5): g.key('tail%d'%i, f, rot=(-tail[0]*.3, tail[1]*.4, 0))

# ---- Idle, 4 s. A bear that has stopped in the grass (reference film 0:24 to 0:34: shoulders over straight forelegs, muzzle near the ground), with the breath and balance of something dead.
def idle():
    N = 120; g.begin('Idle', N, True)
    for f in range(0, N, 6):
        u = f/N; w = sin(u) + .22*sin(2*u+.1)                         # weight over the left paws, then the right
        # breath: a quick rattling gasp, a long leak, then nothing for a while: twice, never the same
        air = max(0, 1-abs(((u-.10)%1)-.05)/.05) + .75*(((u-.15)%1) < .28)*(1-((u-.15)%1)/.28) ; air += .6*max(0, 1-abs(((u-.62)%1)-.04)/.04) + .45*(((u-.66)%1) < .2)*(1-((u-.66)%1)/.2)
        sag = ss(.30,.42,u)*(1-ss(.47,.52,u))                          # the bare foreleg gives and catches itself
        body(f, y=-.025+.024*air-.03*sag, x=.095*w, z=-.02+.012*sin(u+.2),
             hips=(.03-.03*air, .04*sin(u-.1), .085*w), chest=(.075-.06*air+.10*sag, -.06*sin(u-.16), .075*sin(u-.08)-.1*sag),
             neck=(.18+.05*sin(2*u)+.12*sag-.05*air, .62*sin(u-.1)), head=(.50+.06*sin(u-.3)+.12*sag, .36*sin(u-.16)+.08*sin(2*u+.3), .20+.10*sin(u-.3)),
             jaw=.62+.18*air+.08*sin(3*u), tail=(-.2, .1*sin(u-.3)))
    # a paw is only taken up while the weight is on the other side. The right hind and the left fore, each once, and the bad one is set down badly
    for leg, at, high in (('legR',.20,.055),('armR',.33,.045),('legL',.70,.05),('armL',.83,.075)):
        a = round(at*N); long = 11 if leg != 'armL' else 14
        g.paw(leg, a-long); g.paw(leg, a-3, y=high*.7, z=-.02, heel=.45, toes=.35, x=.01); g.paw(leg, a+2, y=high, z=.02, heel=.4, toes=.3, x=.01); g.paw(leg, a+long-3, y=.004, heel=.05); g.paw(leg, a+long)
    g.finish()

def cyc(leg, N, land, duty, L, high, peel, fold, reach=-.12, x=0, swing_x=0, late=0):
    """One paw round a stride in place: it lands at `land`, is carried back at an even pace, peels off the ground, folds and reaches."""
    S = 1-duty; at = lambda u: (land+u)*N
    rows = [(0, dict(z=L, heel=reach*.4, toes=0)), (.12*duty, dict(z=L*(1-.24))), (.5*duty, dict(z=0)), (.78*duty, dict(z=-L*.56, heel=peel*.28)), (duty, dict(z=-L, heel=peel, toes=.10, y=.012)),
            (duty+S*.22, dict(z=-L*.86, y=high*.72, heel=peel+fold*.55, toes=peel*.9, x=swing_x*.5)), (duty+S*(.48+late), dict(z=-L*.02, y=high, heel=peel*.55+fold, toes=(peel*.55+fold)*1.0, x=swing_x)), (duty+S*(.78+late*.5), dict(z=L*.92, y=high*.52, heel=.10+reach, toes=.12, x=swing_x*.4)), (duty+S*.93, dict(z=L*1.06, y=high*.13, heel=reach, toes=-.05))]
    for u, k in rows:
        for m in (-1, 0, 1):
            f = at(u)+m*N
            if -N*.75 <= f <= N*1.75: k2 = dict(k); k2['x'] = k2.get('x', 0)+x; k2['y'] = k2.get('y', 0)+max(0, .2*math.sin(max(0, k2.get('toes', 0)))-.012)*(u > duty); g.paw(leg, f, **k2)
def even(duty):
    """While a paw stands, it goes back at one pace."""
    for l in g.act.layers:
        for st in l.strips:
            for bag in st.channelbags:
                for c in bag.fcurves:
                    if c.data_path in ['pose.bones["c_%s"].location' % q for q in LEG] and c.array_index == 1:
                        ks = c.keyframe_points
                        for a, b in zip(ks, list(ks)[1:]):
                            if b.co.y > a.co.y: a.interpolation = 'LINEAR'   # forward is -y in Blender: it goes back while y grows
                        c.update()
def loop_keys(fn, N, n):
    for i in range(-3, n+4): fn(i/n*N, i/n)

# ---- Walk, 1.1 s a stride of 1.3 m. Reference film 0:22 to 0:26: hind paw down just before the fore paw of its side, hind legs trail far out behind, shoulders roll, the head hangs lower than the back and noses from side to side.
# The dead one falls on to its bare foreleg every stride, stays on it no longer than it must, and swings its head to get off it.
WALK = dict(armL=.30, armR=.74, legL=0, legR=.47)                      # the moments at which the game sets its paws down
def walk():
    N = 33; g.begin('Walk', N, True)
    def k(f, u):
        hl, hr = cos(u-.29), 0; cl = cos(u-.56)                        # +1: the left hind, the left fore, carries
        fall = bump(u, .42, .10); catch = bump(u, .86, .10)            # flinches up off the bad leg, comes down hard on the good one
        body(f, y=-.015+.018*cos(2*(u-.30))+.010*fall-.045*catch, x=.055*cos(u-.36)-.03*fall-.015*catch, z=.016*sin(2*u+.1),
             hips=(.035+.022*sin(2*(u-.2)), -.105*cos(u-.02), .075*hl), chest=(.065+.03*cos(2*(u-.05))-.05*fall+.11*catch, .10*cos(u-.80)+.03*catch, .055*cl+.07*fall+.13*catch),
             neck=(.30+.05*cos(2*(u-.1))-.20*fall+.13*catch, .20*sin(u-.30)), head=(.36+.05*cos(2*(u-.18))-.12*bump(u,.47,.1)+.16*bump(u,.92,.1), .28*sin(u-.36), .16+.15*sin(u-.42)+.10*bump(u,.90,.1)),
             jaw=.55+.12*cos(2*(u-.1))+.25*bump(u,.42,.08), tail=(-.15, .16*sin(u-.2)))
    loop_keys(k, N, 12); d = .64; L = 1.3*d/2
    cyc('legL', N, WALK['legL'], d, L, .10, .62, .30, x=-.03); cyc('legR', N, WALK['legR'], d, L, .10, .62, .30, x=-.03)
    cyc('armR', N, WALK['armR'], d, L, .13, .50, .75, x=-.04, swing_x=.07)
    cyc('armL', N, WALK['armL'], d-.10, L*.90, .065, .75, .55, x=.0, swing_x=.13, late=.08)   # dragged round in a half circle, toes low
    g.finish(); even(d)

# ---- Charge, .78 s a stride of 1.8 m: a canter, which is what grizzlies use from about 3 m/s (Shine et al., JEB 2015 and 2017), hind, hind, fore, fore, with no moment in the air.
# The back folds as the hind paws come in and opens as they drive. The last foreleg to land is the bad one, and the whole forehand drops on it.
CHARGE = dict(armL=.70, armR=.47, legL=0, legR=.11)
def charge():
    N = 24; g.begin('Charge', N, True)
    def k(f, u):
        tuck = cos(u-.99); fore = bump(u, .74, .16); fall = bump(u, .86, .09); push = bump(u, .30, .15)
        body(f, y=-.075+.045*cos(u-.52)-.085*fall-.03*bump(u,.12,.1), x=.03*sin(u-.1)+.05*fall, z=.05*cos(u-.45),
             hips=(.05-.42*tuck+.15*fore-.10*push, .07*cos(u-.10), .06*sin(u+.05)), chest=(.02+.25*tuck+.08*fore-.19*push+.09*fall, -.05*cos(u-.5)+.05*fall, .05*sin(u-.35)-.32*fall),
             neck=(.08-.16*push+.02*fall+.02*tuck, .09*sin(u-.1)), head=(.26+.14*bump(u,.90,.14)-.17*bump(u,.36,.17), .13*sin(u-.2)+.10*fall, .18+.14*sin(u-.25)-.12*bump(u,.94,.12)),
             jaw=.75+.35*cos(u-.45), tail=(.15+.25*push, .1*sin(u)))
    loop_keys(k, N, 12); d = .37; L = 1.83*d/2
    cyc('legL', N, CHARGE['legL'], d, L, .17, .80, .45, x=-.02); cyc('legR', N, CHARGE['legR'], d, L, .17, .80, .45, x=.03)
    cyc('armR', N, CHARGE['armR'], d, L, .24, .60, 1.05, reach=-.3, x=-.05, swing_x=.04); cyc('armL', N, CHARGE['armL'], d, L*.94, .17, .85, .75, reach=-.2, x=.02, swing_x=.12, late=.06)
    g.finish(); even(d)

# ---- The blows, 1.03 s, contact at .55 of it. Reference film 3:08 to 3:13: the bear comes up with its back sloping, not upright, hind legs bent and spread, throws its chest across and brings the forearm down over the other's shoulders.
def at(u): return u*31
STAND = dict(y=-.025, z=-.02, hips=(.03,0,0), chest=(.075,0,0), neck=(.18,0), head=(.52,0,.20), jaw=.62, tail=(-.2,0))
def pose(u, **k): q = dict(STAND); q.update(k); body(at(u), **q)
def feet(rows):
    for leg, r in rows.items():
        for u, k in r: g.paw(leg, at(u), **k)
HINDS = lambda: {'legL': [(0,{}),(.10,{}),(.2,dict(y=.05,z=.07,x=.03,heel=.3)),(.3,dict(z=.19,x=.06)),(.87,dict(z=.19,x=.06)),(.94,dict(z=.08,y=.04,x=.02,heel=.2)),(1,{})],
                 'legR': [(0,{}),(.04,{}),(.13,dict(y=.05,z=.01,x=.04,heel=.3)),(.22,dict(z=.02,x=.08)),(.82,dict(z=.02,x=.08)),(.88,dict(z=.01,y=.04,x=.02,heel=.2)),(.94,{}),(1,{})]}
def maul():
    """Up off its haunches, half way, the right paw beside its head, and down on him with the weight of the shoulder. Hips first, then the chest, then the paw."""
    g.begin('Maul', 31, False)
    pose(0); pose(.10, y=-.24, z=-.18, hips=(-.12,.03,.03), chest=(.20,.06,.05), neck=(.20,0), head=(.46,.05,.18), jaw=.6)
    pose(.24, y=-.17, z=-.18, hips=(-.38,-.02,.03), chest=(-.22,-.18,.14), neck=(.24,.05), head=(.28,.06,.12), jaw=.85)
    pose(.36, y=-.08, z=-.15, hips=(-.68,.10,.04), chest=(-.80,-.62,.34), neck=(.36,.20), head=(.10,.30,.05), jaw=1.25)
    pose(.45, y=-.055, z=-.08, hips=(-.78,.12,.02), chest=(-.98,-.62,.36), neck=(.38,.20), head=(.14,.28,.02), jaw=1.3)
    pose(.55, y=-.07, z=.12, hips=(-.74,-.08,-.08), chest=(-.88,.26,-.20), neck=(.34,.02), head=(.50,-.06,-.16), jaw=1.0)
    pose(.64, y=-.09, z=.14, hips=(-.46,-.20,-.08), chest=(-.44,.66,-.28), neck=(.14,-.12), head=(.48,-.30,-.20), jaw=.75)
    pose(.76, y=-.09, z=.06, hips=(-.03,.04,-.03), chest=(.08,.22,-.14), neck=(-.30,-.05), head=(.28,-.16,-.05), jaw=.6)
    pose(.82, y=-.105, z=.03, hips=(.04,.04,0), chest=(.12,.08,-.04), neck=(-.42,-.03), head=(.36,-.06,.10), jaw=.5)
    pose(.91, y=-.01, z=-.02, hips=(.02,0,0), chest=(.05,.08,-.04), neck=(-.05,-.03), head=(.36,-.06,.10), jaw=.6); pose(1)
    r = HINDS(); r['armR'] = [(0,{}),(.12,dict(z=.0,heel=.1)),(.18,dict(y=.12,z=.02,heel=.7,toes=.8)),(.27,dict(y=.85,z=.12,x=.10,heel=.5,toes=.9)),(.40,dict(y=1.66,z=.06,x=.20,heel=-.5,toes=0)),(.46,dict(y=1.72,z=.22,x=.18,heel=-.75,toes=-.4)),
        (.55,dict(y=1.12,z=.80,x=-.12,heel=.25,toes=.45)),(.62,dict(y=.70,z=.80,x=-.40,heel=.7,toes=.9)),(.70,dict(y=.20,z=.46,x=-.42,heel=.6,toes=.6)),(.77,dict(y=0,z=.22,x=-.24,heel=0,toes=0)),(.87,dict(z=.22,x=-.24)),(.93,dict(y=.05,z=.1,x=-.1,heel=.4,toes=.3)),(1,{})]
    r['armL'] = [(0,{}),(.25,dict(heel=.15)),(.33,dict(y=.12,z=.05,heel=.7,toes=.6)),(.37,dict(y=.18,z=.10,heel=.8,toes=1.0)),(.44,dict(y=.36,z=.20,x=-.04,heel=.8,toes=1.1)),(.55,dict(y=.44,z=.30,x=.02,heel=.5,toes=.6)),(.64,dict(y=.34,z=.30,x=.05,heel=.3,toes=.3)),(.73,dict(y=0,z=.14,x=.05)),(.88,dict(z=.14,x=.05)),(.94,dict(y=.05,z=.06,x=.02,heel=.3,toes=.3)),(1,{})]
    feet(r); g.finish()
def hook():
    """The bad left foreleg, thrown like a club: round from outside, level, right through and out on the other side."""
    g.begin('Maul_Hook', 31, False)
    pose(0); pose(.10, y=-.23, z=-.17, hips=(-.11,-.05,-.04), chest=(.19,-.10,-.08), neck=(.20,0), head=(.46,-.05,.2))
    pose(.24, y=-.17, z=-.17, hips=(-.37,.02,-.03), chest=(-.20,.30,-.14), neck=(.24,-.08), head=(.28,-.10,.24), jaw=.8)
    pose(.37, y=-.08, z=-.15, hips=(-.66,.02,-.04), chest=(-.76,1.02,-.28), neck=(.34,-.26), head=(.14,-.36,.28), jaw=1.1)
    pose(.46, y=-.06, z=-.07, hips=(-.76,-.06,-.02), chest=(-.92,1.02,-.26), neck=(.36,-.22), head=(.14,-.30,.2), jaw=1.15)
    pose(.55, y=-.07, z=.10, hips=(-.74,-.06,.08), chest=(-.88,-.20,.14), neck=(.34,.02), head=(.46,.10,.06), jaw=.95)
    pose(.64, y=-.09, z=.10, hips=(-.48,-.02,.10), chest=(-.48,-.94,.22), neck=(.14,.14), head=(.44,.40,0), jaw=.75)
    pose(.76, y=-.09, z=.04, hips=(-.03,-.02,.04), chest=(.08,-.30,.14), neck=(-.30,.06), head=(.28,.2,.1), jaw=.6)
    pose(.82, y=-.105, z=.03, hips=(.04,-.03,0), chest=(.12,-.1,.03), neck=(-.42,.03), head=(.36,.08,.18), jaw=.5)
    pose(.91, y=-.01, z=-.02, hips=(.02,0,0), chest=(.05,-.1,.03), neck=(-.05,.03), head=(.36,.08,.18), jaw=.6); pose(1)
    r = HINDS(); r['armL'] = [(0,{}),(.12,dict(heel=.1)),(.18,dict(y=.12,z=-.02,x=.06,heel=.7,toes=.8)),(.27,dict(y=.80,z=-.02,x=.26,heel=.6,toes=.8)),(.41,dict(y=1.38,z=-.06,x=.44,heel=.3,toes=.5)),(.48,dict(y=1.38,z=.36,x=.40,heel=.05,toes=0)),
        (.55,dict(y=1.18,z=.78,x=-.04,heel=.15,toes=.1)),(.62,dict(y=1.0,z=.62,x=-.52,heel=.4,toes=.4)),(.70,dict(y=.42,z=.40,x=-.44,heel=.7,toes=.7)),(.77,dict(y=0,z=.16,x=-.22)),(.87,dict(z=.16,x=-.22)),(.94,dict(y=.05,z=.07,x=-.1,heel=.4,toes=.3)),(1,{})]
    r['armR'] = [(0,{}),(.25,dict(heel=.15)),(.33,dict(y=.12,z=.05,heel=.7,toes=.6)),(.37,dict(y=.18,z=.10,heel=.8,toes=1.0)),(.44,dict(y=.34,z=.18,x=-.02,heel=.8,toes=1.1)),(.55,dict(y=.38,z=.26,x=.02,heel=.5,toes=.6)),(.65,dict(y=.26,z=.26,x=.05,heel=.3,toes=.3)),(.73,dict(y=0,z=.12,x=.05)),(.88,dict(z=.12,x=.05)),(.94,dict(y=.05,z=.05,x=.02,heel=.3,toes=.3)),(1,{})]
    feet(r); g.finish()
def shove():
    """Both paws on his shield and everything it weighs behind them."""
    g.begin('Maul_Shove', 31, False)
    pose(0); pose(.11, y=-.25, z=-.24, hips=(-.13,0,0), chest=(.18,0,0), neck=(.28,0), head=(.4,0,.18))
    pose(.25, y=-.14, z=-.24, hips=(-.38,0,.01), chest=(-.28,.0,.0), neck=(.30,0), head=(.16,0,.16), jaw=.8)
    pose(.43, y=-.08, z=-.18, hips=(-.74,0,.01), chest=(-.90,.0,.0), neck=(.32,0), head=(.16,0,.12), jaw=1.1)
    pose(.55, y=-.08, z=.14, hips=(-.74,0,-.02), chest=(-.88,-.0,-.0), neck=(.34,0), head=(.50,.04,.22), jaw=1.0)
    pose(.65, y=-.09, z=.18, hips=(-.42,0,-.02), chest=(-.46,-.0,-.02), neck=(.16,0), head=(.44,.05,.26), jaw=.8)
    pose(.76, y=-.09, z=.10, hips=(-.04,0,-.02), chest=(.08,-.03,-.03), neck=(-.70,0), head=(.30,0,.2), jaw=.6)
    pose(.82, y=-.05, z=.03, hips=(.04,0,0), chest=(.02,0,0), neck=(-.80,0), head=(.34,0,.2), jaw=.5)
    pose(.91, y=-.01, z=-.02, hips=(.02,0,0), chest=(.05,0,0), neck=(-.05,0), head=(.34,0,.2), jaw=.6); pose(1)
    r = HINDS()
    for leg, d in (('armL',0),('armR',.004)): r[leg] = [(0,{}),(.18+d,dict(heel=.15)),(.26+d,dict(y=.14,z=.02,heel=.7,toes=.7)),(.345+d,dict(y=.90,z=.10,x=-.06,heel=.4,toes=.6)),(.44+d/2,dict(y=1.02,z=.22,x=-.08,heel=-.3,toes=-.4)),(.55,dict(y=1.08,z=.78,x=-.10,heel=-.85,toes=-1.0)),
        (.65,dict(y=.86,z=.76,x=-.10,heel=-.5,toes=-.5)),(.71+d,dict(y=.26,z=.46,x=-.04,heel=.2,toes=.2)),(.77+d,dict(y=0,z=.26)),(.87+d,dict(z=.26)),(.94,dict(y=.05,z=.1,heel=.4,toes=.3)),(1,{})]
    feet(r); g.finish()
def bite():
    """One paw hooks him in, the jaws close on him at the blow, and it tears from side to side with its whole neck."""
    g.begin('Maul_Bite', 31, False)
    pose(0); pose(.11, y=-.24, z=-.22, hips=(-.12,0,0), chest=(.19,.03,0), neck=(.1,0), head=(.3,0,.2), jaw=.8)
    pose(.25, y=-.13, z=-.20, hips=(-.36,0,.03), chest=(-.24,-.10,.05), neck=(.04,.03), head=(.10,.06,.24), jaw=1.3)
    pose(.44, y=-.07, z=-.14, hips=(-.74,.08,.03), chest=(-.92,-.50,.28), neck=(.10,.14), head=(.02,.20,.34), jaw=1.95)
    pose(.55, y=-.07, z=.13, hips=(-.74,-.06,-.03), chest=(-.86,.30,-.12), neck=(.24,0), head=(.34,.04,-.2), jaw=.55)
    for i, u in enumerate((.60,.66,.72,.78)): s = (1,-1,1,-.5)[i]; d = (0,.03,.09,.14)[i]; pose(u, y=-.08-d*.1, z=.12-.02*i, hips=(-.48+.14*i,-.04*s,-.03*s), chest=(-.52+.18*i,.20*s,.10*s), neck=(.10,.20*s), head=(.30,.42*s,-.32*s), jaw=.42)
    pose(.87, y=-.10, z=0, hips=(.04,0,0), chest=(.09,0,0), neck=(-.20,0), head=(.36,.05,.1), jaw=.5); pose(1)
    r = HINDS(); r['armR'] = [(0,{}),(.14,dict(heel=.1)),(.19,dict(y=.14,z=.02,heel=.7,toes=.8)),(.29,dict(y=.92,z=.10,x=.08,heel=.4,toes=.7)),(.44,dict(y=1.48,z=.28,x=.10,heel=-.2,toes=0)),(.55,dict(y=1.02,z=.64,x=-.06,heel=.3,toes=.6)),(.66,dict(y=.82,z=.58,x=-.12,heel=.5,toes=.9)),(.73,dict(y=.30,z=.36,x=-.06,heel=.4,toes=.5)),(.80,dict(y=0,z=.16)),(.88,dict(z=.16)),(.94,dict(y=.05,z=.07,heel=.4,toes=.3)),(1,{})]
    r['armL'] = [(0,{}),(.25,dict(heel=.15)),(.33,dict(y=.12,z=.05,heel=.7,toes=.6)),(.37,dict(y=.18,z=.10,heel=.8,toes=1.0)),(.44,dict(y=.40,z=.26,heel=.5,toes=.5)),(.55,dict(y=.78,z=.60,x=-.04,heel=.3,toes=.5)),(.66,dict(y=.62,z=.52,heel=.4,toes=.6)),(.74,dict(y=0,z=.18)),(.89,dict(z=.18)),(.95,dict(y=.05,z=.06,heel=.3,toes=.3)),(1,{})]
    feet(r); g.finish()

# ---- Climb: two heaves, one off each forepaw. Up is forward here; the root stands it on its hind end against a wall. Bears climb trunks by hugging in, driving both hind legs, then reaching one arm at a time.
# Each heave is the first 62% of its half. The game puts the paws on the wall itself, so in the clip they only show roughly where.
def climb():
    N = 44; g.begin('Climb', N, True); g.key('root', 0, loc=(0,.75,0), rot=(-T/4,0,0))
    def k(f, u):
        h = (2*u) % 1; s = cos(u)                                      # s +1: the left forepaw has just taken its hold
        if h < .62: up = ss(0, .62, h)                                 # driven up and in
        else: up = 1-ss(.62, 1.0, h)                                   # and it hangs, and slides back to the length of its arms
        jerk = bump(h, .20, .10); drop = bump(h, .80, .10); tremble = .012*sin(9*u)*(h > .62)
        body(f, y=-.215+.11*(1-up)-.07*up+tremble, x=.06*s, z=-.23*(1-up)+.07*up-.03*drop,
             hips=(.10*(1-up)-.13*up-.07*jerk, .13*s, .08*s), chest=(.06*(1-up)+.28*up+.05*jerk, -.17*s, -.13*s),
             neck=(-.02*(1-up)+.16*up, .10*s), head=(.08*(1-up)+.20*up+.08*drop, -.20*s+.05*sin(2*u), .16+.14*cos(u-.12)), jaw=.55+.65*jerk+.2*drop, tail=(-.2, .22*s))
    loop_keys(k, N, 16)
    for leg, at_ in (('armL',0),('legR',.05),('armR',.5),('legL',.55)):
        fr = leg[0] == 'a'; L = .31
        for m in (-1,0,1):
            for u, q in ((-.10,dict(z=-L,heel=.2)),(-.05,dict(z=-L*.2,y=.12,heel=.7,toes=.9)),(0,dict(z=L*.95,y=.07,heel=.1,toes=.2)),(.03,dict(z=L,heel=0,toes=.25)),(.45,dict(z=0,heel=0,toes=.25)),(.86,dict(z=-L*.92,heel=.1,toes=.2))): g.paw(leg, (at_+u+m)*N, **q)
    g.finish()

# ---- Death, 2 s, over to its left. No film of this; it follows how heavy animals are seen to drop when shot or darted: the forelegs fold first, chest and chin strike the ground, the rump stands a moment longer, then sinks and pulls the body over.
# The root carries the turn over the shoulder, as the game does.
def death():
    N = 60; g.begin('Death', N, False)
    for f, r in ((0,0),(9,0),(13,-.12),(17,-.60),(20.5,-1.30),(23,-1.56),(26,-1.44),(30,-1.52),(N,-1.52)): g.key('root', f, rot=(0,0,r))
    q = lambda f, **k: body(f, **{**STAND, **k})
    q(0); q(2.5, y=-.11, hips=(.09,0,0), chest=(.37,.02,-.05), neck=(.04,0), head=(.28,.03,.12), jaw=.25)
    q(6, y=-.21, z=.05, hips=(.22,.02,-.03), chest=(.32,.06,-.10), neck=(-.60,.05), head=(-.06,.12,.05), jaw=.35)               # chest down between its elbows
    q(9, y=-.33, z=.10, hips=(.12,.04,-.02), chest=(.18,.08,-.16), neck=(-.30,.08), head=(.12,.18,-.02), jaw=.7)              # chin on the grass, the rump follows
    q(13, y=-.43, z=.16, hips=(.0,.07,.06), chest=(.10,.02,-.30), neck=(-.08,.0), head=(.14,.04,-.10), jaw=.9)                # the rump sits down, the shoulders already going over
    q(17, y=-.41, z=.13, hips=(.0,.04,.26), chest=(.06,.02,-.36), neck=(.0,-.16), head=(.12,-.20,-.10), jaw=1.0)              # the hips a moment behind them
    q(20.5, y=-.25, z=.08, hips=(.0,0,.22), chest=(.07,0,-.16), neck=(.02,-.55), head=(.20,-.26,.0), jaw=1.1)
    q(24.5, y=-.09, z=.05, hips=(.0,0,.04), chest=(.08,-.04,.03), neck=(-.06,-.66), head=(.24,-.22,.10), jaw=1.25)                # trunk down, the head, limp on its neck, still up behind it
    q(28.5, y=-.09, z=.05, hips=(.02,0,.0), chest=(.09,0,.0), neck=(.40,-.58), head=(.40,-.40,.10), jaw=1.1)
    q(34.4, y=-.08, z=.05, hips=(.04,0,.0), chest=(.10,0,.0), neck=(.14,.18), head=(.30,.24,.06), jaw=.8)                      # and there it strikes
    for f, n, h in ((40,.08,.12),(47,.14,.21),(N,.13,.20)): q(f, y=-.08, z=.05, hips=(.05,0,0), chest=(.12,0,0), neck=(.15,n), head=(.33,h,.04), jaw=.92)
    lie = lambda f, k: [(f,k),(N,k)]
    rows = dict(armL=[(0,{}),(4,dict(z=.07,x=.05,heel=.1)),(10,dict(z=.16,x=.10,heel=.2)),(14,dict(z=.44,x=-.14,y=.30,heel=.4,toes=.5)),(20,dict(z=.46,x=-.18,y=.30,heel=.5,toes=.6))]+lie(32,dict(z=.40,x=-.10,y=.18,heel=.6,toes=.7)),
                armR=[(0,{}),(3,dict(z=.05,x=.05,heel=.1)),(10,dict(z=.13,x=.08,heel=.2)),(14,dict(z=.14,x=-.05,y=.06,heel=.4,toes=.4)),(19,dict(z=.24,x=-.34,y=.16,heel=.6,toes=.9)),(24,dict(z=.34,x=-.50,y=.20,heel=.5,toes=.8)),(29,dict(z=.28,x=-.52,y=.18,heel=.7,toes=.9)),(33,dict(z=.29,x=-.47,y=.19,heel=.7,toes=.9))]+lie(38,dict(z=.29,x=-.50,y=.18,heel=.7,toes=.9)),
                legL=[(0,{}),(8,{}),(13,dict(z=.10,x=.0,y=.08,heel=.1)),(18,dict(z=.06,x=-.20,y=.18,heel=.2)),(24,dict(z=-.16,x=-.10,y=.14,heel=.5,toes=.4))]+lie(33,dict(z=-.22,x=-.06,y=.12,heel=.6,toes=.5)),
                legR=[(0,{}),(10,{}),(15,dict(z=.12,x=.06,y=.02)),(19,dict(z=.16,x=-.28,y=.18,heel=.4,toes=.5)),(24,dict(z=.12,x=-.56,y=.20,heel=.5,toes=.6)),(29,dict(z=.02,x=-.70,y=.12,heel=.5,toes=.5)),(33,dict(z=.04,x=-.64,y=.14,heel=.5,toes=.5))]+lie(38,dict(z=.03,x=-.69,y=.12,heel=.5,toes=.5)))
    for leg, r in rows.items():
        for f, k in r: g.paw(leg, f, **k)
    g.finish()
    # lying, it lies on the ground and neither in it nor over it
    fit = {}
    for f in range(0, N+1): r = bpy.context.scene; low = g.verts(f)[:,1].min(); w = ss(9, 17, f); fit[f] = -low*w if f > 9 else max(0, -low-.02)
    rb = g.ob.pose.bones['root']
    for f, y in fit.items(): rb.location = B((0, y, 0)); rb.keyframe_insert('location', frame=f, group='root')

for fn in (idle, walk, charge, maul, hook, shove, bite, climb, death):
    if not FREE or fn.__name__ in FREE: fn()
g.save(out+'/zombear-clips.glb', out+'/zombear-clips.blend'); print('saved', [a[0] for a in g.acts])
