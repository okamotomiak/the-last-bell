"""The knight in the saddle, as poses to be sampled 30 times a second; build_knight.py writes them into the GLB. The origin is where the soles stand in the stirrups.
How a rider sits and gives at a stand, a walk and a canter comes from our own knight on a warhorse, timed from film of a cavalry charge. The thrusts are keyed for
the time the battle allows: one hand, so the spear does not slide in the fist while it is driven; the hips begin, the shoulder follows, the arm comes last, and it lands at 55%."""
import json, numpy as np
from rig import V, X, Y, Z, unit, mix, seg, keys, rot, frame, loop, HERE
REF = json.loads((HERE / 'reference.json').read_text())['rider']; BONES = REF['bones']; PI = np.pi
REST = {k: V(*v) for k, v in json.loads((HERE / 'knight-skeleton.json').read_text())['rest'].items()}; UP = json.loads((HERE / 'knight-skeleton.json').read_text())['up']
SIT = V(0, .80, 0); BOOT = {'L': V(.40, .12, .17), 'R': V(-.40, .12, .17)}
bump = lambda x, a, b, c, d: seg(x, a, b) * (1 - seg(x, c, d))
def T(lean, yaw=0, roll=0): return rot(Y, yaw) @ rot(X, lean) @ rot(Z, roll)   # forward, to his left, over to his right
def between(a, b):
    x = np.cross(unit(a), unit(b)); return rot(x, np.arctan2(np.linalg.norm(x), unit(a) @ unit(b))) if np.linalg.norm(x) > 1e-7 else np.eye(3)
def base(clip, u):
    c = REF['clips'][clip]; n = len(c['turn']) - 1; f = u % 1 * n; a = int(f); w = f - a; A, B = np.array(c['turn'][a]), np.array(c['turn'][min(a + 1, n)]); M = mix(A, B, w); U, _, W = np.linalg.svd(M); return dict(zip(BONES, U @ W)), mix(np.array(c['hips'][a]), np.array(c['hips'][min(a + 1, n)]), w)
class Man:
    def __init__(s, clip='Ride_Idle', u=0.):
        s.R, s.hips = base(clip, u); s.at = {}; s.root = SIT.copy(); s.spear = (V(-.40, 1.2, .22), V(0, 1, .2)); s.hold = 0.
    def place(s):
        for n in BONES: s.at[n] = s.root if n == 'pelvis' else s.at[UP[n]] + s.R[UP[n]] @ (REST[n] - REST[UP[n]])
    def trunk(s, pelvis, spine, chest, neck, head):
        """Each forward, to the left, over to the right."""
        for n, a in zip(('pelvis', 'spine', 'chest', 'neck', 'head'), (pelvis, spine, chest, neck, head)): s.R[n] = T(*a)
        for k in 'LR': s.R['clavicle_' + k] = s.R['chest'].copy(); [s.R.__setitem__('skirt' + a + '_' + k, s.R['pelvis'].copy()) for a in 'FSB']
        s.place()
    def reach(s, chain, end, pole, slack=.995):
        a, b, c = chain; hip = s.at[a]; l1 = np.linalg.norm(REST[b] - REST[a]); l2 = np.linalg.norm(REST[c] - REST[b]); w = end - hip; far = np.linalg.norm(w); d = np.clip(far, abs(l1 - l2) + .01, (l1 + l2) * slack); n = w / far
        p = unit(pole - n * (pole @ n)); k = np.clip((l1*l1 + d*d - l2*l2) / (2*l1*d), -1, 1); A = n * k + p * np.sqrt(1 - k*k); B = unit(n * d - A * l1); side = np.cross(A, B)
        for m, v, r in ((a, A, unit(REST[b] - REST[a])), (b, B, unit(REST[c] - REST[b]))):
            # no twist of its own: the plane the limb folds in is the one it folds in at rest
            h0 = np.cross(unit(REST[b] - REST[a]), unit(REST[c] - REST[b])); h0 = h0 if np.linalg.norm(h0) > 1e-3 else -X; s.R[m] = frame(v, side if np.linalg.norm(side) > 1e-4 else p) @ frame(r, h0).T
        s.place(); return far - (l1 + l2)
    def legs(s, grip=0., out=0.):
        for k, x in (('L', 1), ('R', -1)):
            s.reach(('thigh_' + k, 'shin_' + k, 'foot_' + k), BOOT[k] + V(-.05 * x * grip, 0, -.05 * grip), V(x * (.62 - .25 * grip + out), .25, 1.)); s.R['foot_' + k] = s.R['toe_' + k] = T(-.12, .22 * x, 0); s.R['skirtF_' + k] = between(-Y, unit(s.at['shin_' + k] - s.at['thigh_' + k]) * .7 - Y * .3)
        s.place()
    def arm(s, k, wrist, pole, shrug=0., axis=None):
        x = 1 if k == 'L' else -1
        # the shoulder goes with the hand: up, forward or back
        w = wrist - s.at['upperarm_' + k]; own = s.R['chest'].T @ unit(w); s.R['clavicle_' + k] = s.R['chest'] @ rot(Y, -x * .30 * np.clip(own[2], -.6, 1)) @ rot(Z, x * (.10 + shrug + .22 * max(0, own[1]))); s.place(); over = s.reach(('upperarm_' + k, 'forearm_' + k, 'hand_' + k), wrist, pole)
        # the hand carries on from the forearm, and turns at the wrist as far as a wrist goes to lay the shaft across the palm
        f = unit(REST['fingers_' + k] - REST['hand_' + k]); d = unit(s.R['forearm_' + k] @ unit(REST['hand_' + k] - REST['forearm_' + k])); H = s.R['forearm_' + k]
        if axis is not None:
            a = unit(axis); g = d + (V(-.9, .25, 0) if k == 'R' else 0 * d); g = unit(g - a * (g @ a));  g = unit(mix(d, g, .75)); thumb = unit(a - g * (a @ g)); H = frame(g, thumb) @ frame(f, unit(Z - f * f[2])).T
        s.R['hand_' + k] = H; s.R['fingers_' + k] = H @ rot(unit(np.cross(f, -x * X)), 1.35); s.place(); return over
    def grasp(s, at, along, pole=V(-1, -.55, -.75), shrug=0.):
        """The spear in his right fist: where he has it, and where it points."""
        d = unit(along); s.spear = (np.asarray(at, float), d); f = s.at['upperarm_R']; g = unit(at - f); g = unit(g - d * (g @ d)); w = at - g * .085; hold = unit(REST['fingers_R'] - REST['hand_R']) * .085 + X * .035
        for _ in range(5): s.over = s.arm('R', w, pole, shrug, d); w = mix(w, at - s.R['hand_R'] @ hold, .8)
REIN = V(.10, 1.0, .40)
def reins(p, at=REIN):
    """The left hand on the reins. It gives before the elbow is straight: they are drawn back with him."""
    a = p.at['upperarm_L']; long = np.linalg.norm(REST['forearm_L'] - REST['upperarm_L']) + np.linalg.norm(REST['hand_L'] - REST['forearm_L']); w = at - a; far = np.linalg.norm(w); most = .80 * long; soft = .10 * long
    if far > most - soft: at = a + w / far * (most - soft * np.exp(-(far - most + soft) / soft))
    p.arm('L', at, V(.9, -.6, -.5), 0, unit(V(-.7, .45, .5)))
STAND = V(-.41, 1.20, .22); TALL = V(.03, .978, .205)   # upright in the saddle, a little ahead of him
def ride(u):
    """At a walk: the hips are carried forward and from side to side by the back under them, the head goes level, the spear nods after the hand."""
    p = Man('Ride_Walk', u); w = 2 * PI * u; sway = np.sin(w); nod = np.sin(2 * w - .9); p.root = SIT + V(.034 * sway, .014 * np.cos(2 * w - .4), .030 * np.sin(2 * w))
    p.trunk((-.06 + .10 * nod, .09 * np.cos(w), .085 * sway), (.02 - .02 * np.sin(2 * w - 1.3), .02 * np.cos(w), -.03 * sway), (.06 - .035 * np.sin(2 * w - 1.6), -.06 * np.cos(w - .3), -.055 * np.sin(w - .3)), (.05 - .02 * nod, 0, -.01 * sway), (.03 - .012 * nod, 0, -.008 * sway)); p.legs()
    p.grasp(STAND + V(.010 * np.sin(w - .5), .012 * np.sin(2 * w - 1.2), .014 * np.sin(2 * w - 1.6)), TALL + V(.022 * np.sin(w - .9), 0, .035 * np.sin(2 * w - 2.2))); reins(p, REIN + V(0, .010 * np.sin(2 * w - 1.), .022 * np.sin(2 * w - .2))); return p
def rest(t):
    """Halted: he breathes, shifts his seat once, and looks over one shoulder and along the other side."""
    u = t / 6; w = 2 * PI * u; b = np.sin(2 * w); p = Man('Ride_Idle', u); look = keys(u, [(0, 0), (.12, 0), (.19, .55), (.36, .60), (.44, .05), (.58, 0), (.66, -.50), (.82, -.46), (.92, 0), (1, 0)]); late = keys(u - .02, [(0, 0), (.12, 0), (.21, .55), (.36, .60), (.46, .05), (.58, 0), (.68, -.50), (.82, -.46), (.94, 0), (1, 0)]); shift = bump(u, .44, .5, .54, .62)
    p.root = SIT + V(.018 * np.sin(w), .025 * shift + .002 * b, .012 * np.sin(w + 1)); p.trunk((-.07 + .05 * shift, .05 * late, .03 * np.sin(w)), (0 - .010 * b, .08 * late, .01 * np.sin(w)), (.05 - .020 * b, .16 * late, -.02 * np.sin(w)), (.04, .45 * look, 0), (.03 - .05 * abs(look), .95 * look, -.05 * look)); p.legs()
    p.grasp(STAND + V(.006 * np.sin(w), .006 * b, .010 * late), TALL + V(.02 * np.sin(w - .8), 0, .012 * np.sin(2 * w - 1))); reins(p, REIN + V(0, .004 * b, .01 * shift)); return p
def fly(u):
    """Up out of the seat a little, folded forward, knees shut on its shoulders. The stroke presses him down and folds him, then he floats up as the wings rise; the head stays level."""
    p = Man('Ride_Canter', u); w = 2 * PI * u; press = np.cos(w - 1.35); late = np.cos(w - 1.95); p.root = SIT + V(0, .045 - .026 * press, .03 + .03 * late)
    p.trunk((.20 + .10 * press, 0, 0), (.36 - .09 * press, 0, 0), (.46 - .11 * late, 0, 0), (.22 + .02 * late, 0, 0), (.06 - .015 * press, 0, 0)); p.legs(1)
    p.grasp(V(-.40, 1.10, .40) + V(0, -.022 * late, .012 * late), V(.05, .95, .18) + V(.012 * np.sin(w), 0, -.05 * np.cos(w - 2.5))); reins(p, V(.10, .98, .56) + V(0, -.014 * late, .010 * press)); return p

# ---- the blows ---- a mark ahead to his right, where the griffin turns so as to have it; p from 0 to 1, landing at .55
ROUND = -.6; AIM = V(np.sin(ROUND), 0, np.cos(ROUND)); MARK = AIM * 2.55 + V(0, .42, 0); DOWN = AIM * 1.75 + V(0, -.36, 0); LONG = 3.32; BITE = .16
def thrust(p, low):
    """Lowered; drawn back with the shoulders turned away; hips, shoulder, arm; held a moment in the wound and torn out; up again."""
    m = Man('Ride_Idle', 0); mark = DOWN if low else MARK; bear = seg(p, 0, .23) * (1 - seg(p, .85, 1))
    back = keys(p, [(0, 0), (.19, 0), (.38, 1), (.42, 1), (.50, .35), (.56, 0)]); load = keys(p, [(0, 0), (.15, 0), (.34, 1), (.39, 1), (.46, .25), (.52, 0)]); lead = keys(p, [(.37, 0), (.42, .30), (.50, .92), (.56, 1), (.68, .96), (.79, .28), (.86, 0)]); body = keys(p, [(.35, 0), (.40, .42), (.485, 1), (.57, 1.04), (.69, .94), (.80, .20), (.88, 0)]); hips = keys(p, [(.31, 0), (.36, .42), (.445, 1), (.56, 1.04), (.68, .9), (.80, .2), (.90, 0)]); tear = bump(p, .67, .75, .80, .90); shock = bump(p, .55, .575, .58, .68)
    q = m; k = 1.45 if low else 1.; lean, side, twist = (.20, .30, .34) if low else (.24, .10, .52)
    y0 = .62 * bear * ROUND; tw = -.42 * load * bear
    q.root = SIT + V((-.075 if low else -.03) * body, (.055 if low else .035) * load * bear + (-.01 if low else .02) * hips, -.045 * load * bear + (.05 if low else .085) * hips - .02 * tear)
    pel = (-.06 + .04 * bear - .06 * load + lean * .7 * hips, .28 * y0 + .4 * tw + .30 * twist * hips, .35 * side * hips); sp = (.02 + .06 * bear - .10 * load + (lean + (.22 if low else .06)) * body - .05 * shock, .60 * y0 + .75 * tw + .65 * twist * body, .75 * side * body - .04 * load); ch = (.06 + .10 * bear - .14 * load + (lean + (.36 if low else .12)) * body - .07 * shock - .08 * tear, .95 * y0 + tw + twist * body, side * body - .07 * load)
    lk = 1.02 * ROUND * bear; q.trunk(pel, sp, ch, (.08 + .08 * bear + (.34 if low else .06) * body + (.14 * bear if low else 0), .75 * lk + .15 * ch[1], .4 * side * body), (.05 + (.40 if low else .12) * bear + .05 * body + .06 * shock, lk, .10 * bear + .3 * side * body)); q.legs(.55 * body + .3 * bear, 0)
    ready, drawn, spent = ((V(-.47, 1.30, .10), V(-.50, 1.46, -.08), V(-.66, 1.02, .40)) if low else (V(-.58, 1.13, .10), V(-.58, 1.14, -.18), V(-.68, 1.11, .48)))
    hand = ready + (drawn - ready) * back + (spent - ready) * lead + V(0, .03, -.05) * tear; hand = mix(STAND, hand, bear); d = unit(mark - hand); d = unit(mix(TALL, d, seg(p, 0, .22) * (1 - seg(p, .86, 1)))); quiver = .012 * shock * np.sin(p * 90); q.grasp(hand, d + V(0, quiver, 0), V(-1, -.25 if not low else .15, -.75), .10 * load)
    g = mix(REIN, V(.13, .98, .50) if low else V(.12, 1.02, .40), max(body, .4 * bear)); reins(q, g + V(0, .02, -.05) * load * bear); q.hold = np.linalg.norm(mark - spent) - LONG + BITE; q.hold = mix(0, q.hold, seg(p, 0, .23) * (1 - seg(p, .85, 1))); q.mark = mark; return q
def hit(p):
    """Struck: the chest goes back first, the head snaps forward after it, he rocks in the saddle with the spear swinging out, catches himself on the reins and sits up again."""
    k = keys(p, [(0, 0), (.06, .55), (.15, 1), (.30, .90), (.60, .24), (.78, -.22), (.92, -.02), (1, 0)]); l = keys(p - .05, [(0, 0), (.06, .55), (.15, 1), (.30, .92), (.60, .30), (.80, -.22), (.95, 0)]); snap = bump(p, .0, .08, .12, .32); m = Man('Ride_Idle', 0)
    m.root = SIT + V(.02 * l, .012 * k, -.055 * k); m.trunk((-.07 - .16 * k, -.05 * k, -.03 * k), (0 - .46 * k, -.14 * k, -.07 * k), (.05 - .72 * l, -.30 * k, -.16 * l), (.04 - .20 * l + .22 * snap, -.10 * l, -.05 * l), (.03 - .18 * l + .34 * snap, -.08 * l, -.06 * l)); m.legs(.7 * k)
    m.grasp(STAND + V(-.10 * l, .05 * l, -.17 * l), TALL + V(-.22 * l, 0, -.36 * l)); reins(m, REIN + V(.02 * k, -.05 * k, -.02 * k)); return m
FPS = 30
CLIPS = {'Ride': (1.2, True, lambda t: ride(t / 1.2)), 'Ride_Idle': (6., True, rest), 'Fly': (1.2, True, lambda t: fly(t / 1.2)), 'Spear': (1., False, lambda t: thrust(t / 1., False)), 'Spear_Low': (1.1, False, lambda t: thrust(t / 1.1, True)), 'Hit': (.6, False, lambda t: hit(t / .6))}
def frames(name):
    d, _, f = CLIPS[name]; n = round(d * FPS); F = [f(d * i / n) for i in range(n + 1)]
    for b in ('hand_R', 'fingers_R'):  # as the shaft swings past the line of the forearm the wrist would flip over in one frame: it takes six
        for at in [i for i in range(1, n + 1) if np.trace(F[i].R[b] @ F[i - 1].R[b].T) < 1.4]:
            a, z = max(0, at - 3), min(n, at + 3); A = F[a].R[b]; D = F[z].R[b] @ A.T; t = np.arccos(np.clip((np.trace(D) - 1) / 2, -1, 1)); ax = V(D[2, 1] - D[1, 2], D[0, 2] - D[2, 0], D[1, 0] - D[0, 1])
            if np.linalg.norm(ax) > 1e-6:
                for i in range(a + 1, z): F[i].R[b] = rot(unit(ax), t * (i - a) / (z - a)) @ A
    return F
