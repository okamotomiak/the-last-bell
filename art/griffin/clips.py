"""Every clip of the griffin, as poses to be sampled 30 times a second. build.py writes them into the GLB.
Where the motion is from: the wings from our own eagle, which was timed from film of a real one; the order and the path of the feet and the
play of the back from our own dog and warg, timed from film of a running dog. The griffin is ten times an eagle's weight, so its beat is slower,
its long upper wing sweeps less, and its body heaves with every stroke. A wing beat starts with the wings at their highest."""
import json, numpy as np
from rig import *
REF = json.loads((HERE / 'reference.json').read_text()); PI = np.pi; SIDES = (('L', 1), ('R', -1))
BEAT, WALK, RUN = 1.2, 1.2, .6   # seconds
STRIDE = {'Walk': 1.84, 'Run': 2.95}; DUTY = {'Walk': .64, 'Run': .4}  # metres at the speed the clip is drawn for, and the share of it a foot is down
FOOT, SHANK = {'F': V(0, -.3, .95), 'H': V(0, -.24, .97)}, {'F': V(0, -.94, .34), 'H': V(0, -.97, .22)}
bump = lambda x, a, b, c, d: seg(x, a, b) * (1 - seg(x, c, d))

# ---- wings ----
def row(clip, t, round_=False):
    R = REF['wing'][clip]; r = np.array(R['rows']); f = (t / R['seconds'] % 1 if round_ else np.clip(t / R['seconds'], 0, 1)) * (len(r) - 1); a = min(int(f), len(r) - 2); r = mix(r[a], r[a + 1], f - a)[3:].copy()
    for i in range(0, 18, 6): r[i + 3:i + 6] = -np.cross(unit(r[i:i + 3]), unit(r[i + 3:i + 6]))  # the eagle's back is told by which way it faces, and the griffin's wing by where its feathers trail
    return r
def spread(r, soft=(.62, .5, .85), high=1., lift=0.):
    """An eagle's wing on the griffin: how much of its sweep each part keeps, how much of its rise."""
    out = []
    for i in range(3):
        d, u = r[i * 6:i * 6 + 3].copy(), r[i * 6 + 3:i * 6 + 6].copy(); d[2] *= soft[i]; d[1] = d[1] * high + lift; out += [unit(d), unit(u)]
    return out
def beaten(u):
    """The wings through a beat. On the way up the elbow is drawn in and the hand folds back at the wrist, for it is a great deal of wing to lift."""
    d = spread(row('Flap', u * REF['wing']['Flap']['seconds'], True)); f = max(0., np.sin(2 * PI * (u - .56) / .84)) ** 1.3 if .56 < u % 1 < .98 else 0.
    
    for i in (0, 2, 4): d[i] = unit(V(d[i][0], d[i][1] * (1.4 if d[i][1] < 0 else .8), d[i][2]))  # and down until the tips are under its belly
    d[0] = unit(d[0] + V(-.10, .06, -.16) * f); d[2] = unit(d[2] + V(-.15, .22, .60) * f); d[4] = unit(d[4] + V(-.45, -.40, -1.25) * f); d[5] = unit(d[5] + V(-.5, -.2, 0) * f); return d
def folded(br=0., tight=0.):
    """At rest: the upper wing back along the ribs, the next forward again, the long feathers back over the haunch."""
    return [unit(v) for v in (V(.16 + br, .12 + br, -.9), V(-.1, -1, -.15), V(.02 - tight * .03, -.12, .9), V(-.12, -1, -.2), V(-.15, -.1 + br, -1), V(-.16, -1, -.1))]
def between(a, b, w):
    w = np.broadcast_to(w, 3); return [unit(mix(x, y, w[i // 2])) for i, (x, y) in enumerate(zip(a, b))]
def wing(p, side, k, dirs, body=None):
    """body: how the chest is turned, for wings that are held against it rather than against the world."""
    M = np.eye(3) if body is None else body
    for i, n in enumerate(('wingA', 'wingB', 'wingC')): p.aim(n + side, M @ (dirs[i * 2] * V(k, 1, 1)), M @ (dirs[i * 2 + 1] * V(k, 1, 1)))

# ---- back, neck, tail ----
def trunk(p, y=0., z=0., x=0., pitch=(0, 0, 0), yaw=(0, 0, 0), roll=(0, 0, 0)):
    p.root = REST[0] + V(x, y, z); M = [p.line(n, pitch[i], yaw[i], roll[i]) for i, n in enumerate(('pelvis', 'spine', 'chest'))]; return M[2]
def neck(p, pitch, yaw=(0, 0, 0), roll=(0, 0, 0)):
    for i, n in enumerate(('neck1', 'neck2', 'head')): p.line(n, pitch[i], yaw[i], roll[i])
def tail(p, up, side):
    for i in range(3): p.aim(f'tail{i + 1}', V(side[i], up[i], -1))
UPRIGHT = (1.12, 1.02, -.04); HANGS = (-.55, -.95, .30)

# ---- legs ----
TUCK = {'F': [V(.12, -.62, .72), V(0, -.35, -.92), V(0, .12, -1), V(0, -.5, -.85)], 'H': [V(.16, -.44, -.86), V(0, -.27, -.96), V(0, -.12, -1), V(0, -.35, -.95)]}
DRAWN = {'H': [V(.2, -.58, -.62), V(0, -.32, -.95), V(0, -.5, -.86), V(0, -.35, -.95)]}
REACH = {'F': [V(.12, -.5, .86), V(0, -.8, .6), V(0, -.95, .3), V(0, -.35, .95)], 'H': [V(.2, -.72, .66), V(0, -.72, -.7), V(0, -1, .12), V(0, -.3, .95)]}
LOOSE = {'F': [V(.05, -.75, .5), V(0, -.92, -.2), V(0, -.8, -.5), V(0, -.6, -.75)], 'H': [V(.08, -.85, .1), V(0, -.8, -.6), V(0, -.95, -.1), V(0, -.7, -.6)]}
def side(dirs, k): return [d * V(k, 1, 1) for d in dirs]
def stand(p, k, dx=0., dz=0., y=0., sh=0., ft=0.):
    """A leg on the ground (or y above it), its lower joint tipped by sh and its toes by ft."""
    f, s = FOOT[k[0]], SHANK[k[0]]; p.leg(k, STAND[k] + V(dx, y, dz), rot(X, -ft) @ f, rot(X, -sh) @ s)
def dirs_of(p, k): return [p.R[ID[n + k[1]]] @ (HOME[ID[n + k[1]]].T[:, 0]) for n in LEGS[k[0]]]
def hang(p, k, dirs, w=1.):
    """Lets a leg go from where it stands to how it is held in the air."""
    if w <= 0: return
    a = dirs_of(p, k); p.limb(k, [unit(mix(x, unit(y), w)) for x, y in zip(a, dirs)])

# ---- on the ground ----
SQUARE = {'FL': .02, 'FR': .08, 'HL': .06, 'HR': -.02}  # nobody stands with four feet in two rows
IDLE = 8.
def idle(t):
    u = t / IDLE; w = 2 * PI * u; breath = np.sin(2 * w) ; p = Pose()
    # its weight goes from one side to the other and back, the hips first
    lean = loop(u, [(0, 0), (.14, .2), (.27, 1), (.45, .85), (.6, -.2), (.72, -1), (.88, -.8)]); late = loop(u - .025, [(0, 0), (.14, .2), (.27, 1), (.45, .85), (.6, -.2), (.72, -1), (.88, -.8)])
    # a bird of prey looks with its whole head: still, then a quick turn, then still
    look = keys(u, [(0, 0), (.10, .0), (.125, .5), (.245, .53), (.27, .36), (.38, .36), (.405, -.28), (.55, -.32), (.575, -.55), (.68, -.55), (.71, -.1), (.80, -.08), (.825, 0), (1, 0)])
    nod = keys(u, [(0, 0), (.10, 0), (.125, .07), (.245, .05), (.27, -.24), (.38, -.22), (.405, .04), (.55, .06), (.575, 0), (.68, .03), (.71, 0), (1, 0)]); tilt = keys(u, [(0, 0), (.27, 0), (.29, .24), (.375, .24), (.405, 0), (.575, 0), (.60, -.16), (.67, -.16), (.71, 0), (1, 0)])
    M = trunk(p, y=.010 * breath - .012 * abs(lean), x=.062 * lean, pitch=(-.010 * breath, .012 * breath, .035 * breath), yaw=(.02 * lean, 0, -.02 * late), roll=(.05 * lean, .02 * lean, -.035 * late))
    neck(p, (UPRIGHT[0] - .04 * breath + .3 * nod, UPRIGHT[1] - .02 * breath + .5 * nod, UPRIGHT[2] + nod), (.22 * look, .5 * look, look), (0, .2 * tilt, tilt))
    flick = bump(u, .46, .49, .5, .56); tail(p, (HANGS[0], HANGS[1] + .1 * flick, HANGS[2] + .5 * flick), tuple(.32 * (i + 1) * .5 * np.sin(w - .7 * i) + .10 * (i + 1) * np.sin(3 * w - .9 * i) for i in range(3)))
    # one hind foot eased and set down again, once
    e = bump(u, .29, .33, .40, .45)
    for k in ('FL', 'FR', 'HL', 'HR'): stand(p, k, dz=SQUARE[k], **(dict(y=.035 * e, sh=-.25 * e, ft=-.7 * e) if k == 'HR' else {}))
    shrug = bump(u, .84, .875, .885, .95); br = .012 * breath + .10 * shrug
    for s, k in SIDES: wing(p, s, k, folded(br * (1 if k > 0 else .85), 0), M)
    p.shut = 1 - .12 * shrug; return p.finish()

SPAN = {'Walk': dict(HL=(.055, .555), HR=(.555, .055), FL=(.285, .82), FR=(.785, .32)), 'Gallop': dict(HL=(0, .21), HR=(.075, .285), FL=(.52, .755), FR=(.40, .64))}
FALLS = {'Walk': dict(HL=0, FL=.25, HR=.5, FR=.75), 'Run': dict(HL=0, HR=.08, FR=.40, FL=.52)}
def track(clip, k, u, duty):
    """The path of a paw with its time on the ground stretched to `duty`: z from 1 as it comes down to -1 as it leaves, how high, how the lower leg and the toes are tipped."""
    g = REF['gait'][clip]; q = g['paws'][k]; a, b = SPAN[clip][k]; d = (b - a) % 1; x = np.linspace(0, 1, 64, endpoint=False); at = lambda n, v: np.interp(v % 1, np.append(x, 1), np.append(q[n], q[n][0]))
    v = a + (u / duty * d if u < duty else d + (u - duty) / (1 - duty) * (1 - d)); z0, z1 = at('z', a), at('z', b); z = 1 - 2 * u / duty if u < duty else (2 * at('z', v) - z0 - z1) / (z0 - z1)
    z = np.clip(z, -1.5, 1.4)
    return z, 0. if u < duty else max(0, at('y', v) - mix(at('y', b), at('y', a), (u - duty) / (1 - duty))), at('shank', v), at('foot', v)
def back(clip, n, what, u):
    y = np.array(REF['gait'][clip]['back'][n][what]); return np.interp(u % 1, np.linspace(0, 1, 65), np.append(y, y[0])) - y.mean()
def stride(name, u):
    walk = name == 'Walk'; src = 'Walk' if walk else 'Gallop'; duty = DUTY[name]; at = u + SPAN[src]['HL'][0] * (1 if walk else 1.); half = STRIDE[name] * duty / 2; p = Pose(); b = lambda n, w, s=1.: s * back(src, n, w, at)
    k1 = 1. if walk else .85; heave = b('hips', 'y', 1.25)
    M = trunk(p, y=heave - (.055 if walk else .11), x=b('hips', 'x', 1.2), pitch=(b('hips', 'pitch', k1 * (1 if walk else 1.7)), b('loin', 'pitch', k1), b('chest', 'pitch', k1 * (.9 if walk else 1.4))), yaw=(b('hips', 'yaw', 1.5), 0, b('chest', 'yaw')), roll=(b('hips', 'roll', 2.), b('loin', 'roll'), b('chest', 'roll', .8)))
    # its head goes level while the neck gives under it: forward and down as each forefoot takes the weight
    c = b('neck1', 'pitch') if walk else b('neck1', 'pitch', .8); f = (.84, .80, -.06) if walk else (.60, .52, -.08)
    neck(p, (f[0] + 1.1 * c, f[1] - .3 * c, f[2] - .1 * c), (.4 * b('neck1', 'yaw'), 0, 0), (.3 * b('neck1', 'roll'), 0, 0))
    w = 2 * PI * u; tail(p, tuple((-.42, -.72, .30)[i] * (1 if walk else (.45, .25, .5)[i]) + (.05 if walk else .16) * (i + 1) * np.sin((2 if walk else 1) * w - .9 * i - .6) for i in range(3)), tuple((.13 if walk else .05) * (i + 1) * np.sin(w - .8 * i) for i in range(3)))
    for k in ('HL', 'HR', 'FL', 'FR'):
        z, y, sh, ft = track(src, k, (u - FALLS[name][k]) % 1, duty); front = k[0] == 'F'; mean = .15 if front else .27; lift = (1.05 if front else 1.) if walk else (1.15 if front else 1.1)
        s0 = SHANK[k[0]]; tip = np.arctan2(s0[2], -s0[1]) + np.clip((sh - mean) * (.75 if front else .85), -1.45, .6); narrow = -.05 * (1 if k[1] == 'L' else -1) * (1 if walk else 1.4)
        p.leg(k, STAND[k] + V(narrow, y * lift, z * half + (0 if front else .03)), rot(X, -np.clip(ft, -1.5, .25) * .9) @ FOOT[k[0]], V(0, -np.cos(tip), np.sin(tip)))
    jog = .02 * np.sin((2 if walk else 1) * w - .8)
    for s, k in SIDES: wing(p, s, k, folded(jog + (.01 if walk else .03), .5), M if walk else turned(.35 * b('chest', 'pitch', k1 * 1.4)))
    p.shut = 1.; return p.finish()

# ---- on the wing ----
CRUISE = .09
def flying(p, s, up, k_front=0., k_back=0.):
    for L, k in SIDES:
        f = [unit(d) for d in TUCK['F']]; sw = .10 * np.sin(up - .7 - .25 * k); p.limb('F' + L, side([V(f[0][0], f[0][1] - sw * .5 * s, f[0][2]), V(0, f[1][1] - sw * s, f[1][2]), f[2] + V(0, -sw * s, 0), f[3]], k))
        w = .28 + .42 * (.5 + .5 * np.sin(up - .9 - .25 * k)) * s + (1 - s) * .35; p.limb('H' + L, side([mix(unit(a), unit(b), w) for a, b in zip(DRAWN['H'], TUCK['H'])], k))
def trail(p, u, s, wind=0.):
    tail(p, tuple((0, -.05, -.22)[i] + wind * (i + 1) + .15 * (i + 1) * s * np.sin(2 * PI * u - 1.1 - 1.15 * i) for i in range(3)), tuple(.03 * (i + 1) * np.sin(2 * PI * u - .8 * i) for i in range(3)))
def flap(u):
    """One full, slow, deep beat. The body is hauled up on the way down and sinks on the way up; the back gives, shoulders first."""
    p = Pose(); ph = 2 * PI * u; whip = .17 * np.sin(ph - .5); lift = .10 * np.sin(ph - .3); M = trunk(p, y=-.34 * np.cos(ph - .55), z=.05 * np.sin(ph - .4), pitch=(CRUISE + lift + whip, CRUISE + lift + .3 * whip, CRUISE + lift - .6 * whip))
    # the head stays level and goes forward of the shoulders against the heave
    c = CRUISE + lift; neck(p, (.30 - .5 * c + .16 * np.cos(ph - .55), .20 + .14 * np.cos(ph - .55), -.13)); trail(p, u, 1.)
    flying(p, 1., ph); d = beaten(u % 1)
    for s, k in SIDES: wing(p, s, k, d, turned(CRUISE + .5 * lift))
    return p.finish()
GLIDE = 3.6
def glide(t):
    """Wings out and a little up, tips spread and giving with the air; small corrections, never quite still."""
    u = t / GLIDE; ph = 2 * PI * u; p = Pose(); a = .5 * np.sin(ph) + .5 * np.sin(2 * ph + 1); roll = .035 * np.sin(ph + .6); M = trunk(p, y=.05 * np.sin(ph), pitch=(CRUISE + .02 * a, CRUISE + .015 * a, CRUISE + .01 * a), roll=(roll, roll, roll * .8))
    neck(p, (.26, .16, -.12 + .02 * a), (.03 * np.sin(ph), .06 * np.sin(ph), .10 * np.sin(ph)), (-.3 * roll, -.6 * roll, -roll)); trail(p, u, .35, -.01); flying(p, .25, ph)
    r = row('Soar', u * REF['wing']['Soar']['seconds'], True)
    for s, k in SIDES:
        d = spread(r, (.6, .45, .7), .8, .02 + .03 * np.sin(2 * ph + k * .9)); d[4] = unit(d[4] + V(0, .03 * np.sin(3 * ph + k), 0)); wing(p, s, k, d, turned(CRUISE, 0, roll))
    return p.finish()
def braked(p, r, w=1., fore=1.):
    """Hind feet out in front and down, forefeet ready."""
    for L, k in SIDES: p.limb('H' + L, side([mix(unit(a), unit(b), r) for a, b in zip(DRAWN['H'], REACH['H'])], k)); p.limb('F' + L, side([mix(unit(a), unit(b), fore) for a, b in zip(TUCK['F'], REACH['F'])], k))
REAR = .60
def hover(u):
    """Stands on its tail and beats against the air: the wings go up and back, then sweep forward and down together."""
    p = Pose(); ph = 2 * PI * u; b = REAR + .10 * np.sin(ph - .4); whip = .08 * np.sin(ph - .5); M = trunk(p, y=-.16 * np.cos(ph - .6), z=-.06 * np.sin(ph - .4), pitch=(b + whip, b + .3 * whip, b - .6 * whip)); neck(p, (.62 + .05 * np.cos(ph), .46, -.42), (0, 0, 0)); tail(p, tuple((-.62, -.5, -.35)[i] + .10 * (i + 1) * np.sin(ph - 1.1 - i) for i in range(3)), (0, 0, 0))
    r = row('Land', mix(1.28, 2.19, u)) * (1 - seg(u, .85, 1)) + row('Land', mix(1.28, 2.19, u - 1) if u > .85 else 1.28) * seg(u, .85, 1); d = spread(r, (.75, .65, .8), .95)
    for s, k in SIDES: wing(p, s, k, d, turned(b * .55))
    braked(p, .20 + .10 * np.sin(ph - 1), fore=.35 + .10 * np.sin(ph - 1.3)); return p.finish()
DIVE = .7
def dive(t):
    """Folds its wings and drops, and holds that."""
    w = seg(t, 0, .5); lead = seg(t, 0, .32); p = flap(.02); c = mix(p.R[ID['chest']] @ Z, 0, 0); q = Pose(); a = mix(CRUISE, -.84, w); M = trunk(q, y=mix(-.29, 0, w), pitch=(mix(CRUISE, -.76, w), a, a + .02)); quiver = .02 * np.sin(t * 40) * w
    neck(q, (mix(.3, -.68, lead), mix(.26, -.62, lead), mix(-.13, -.50, lead))); tail(q, (mix(0, .62, w), mix(-.05, .45, w), mix(-.22, .18, w) + quiver), (0, 0, quiver)); flying(q, 1 - w, 0)
    for L, k in SIDES: hang(q, 'F' + L, side([V(.1, -.55, .3), V(0, -.2, -1), V(0, .1, -1), V(0, -.2, -1)], k), w); hang(q, 'H' + L, side([V(.14, .22, -.95), V(0, .32, -.94), V(0, .52, -.85), V(0, .45, -.9)], k), w)
    d = spread(row('Flap', 0)); held = [unit(v) for v in (V(.40, .26, -.86), V(-.7, -.25, -.6), V(.42, -.06, .56), V(-.1, -.25, -1), V(.18, .04, -1), V(-.95, -.3, -.2))]; held = between(held, folded(0, 0), .6); e = between(d, held, (w, seg(t, .03, .45), seg(t, 0, .4)))
    for s, k in SIDES: wing(q, s, k, e, turned(mix(CRUISE, a, w)))
    q.shut = .72 * w; return q.finish()

# ---- up and down ----
BEATS = 1.17   # a second, as mountRig.ts counts them at full power
CROUCH, TAKEOFF = .27, 1.27   # when it springs, and the whole
def takeoff(t):
    """Crouches with the wings already going up, springs from the hind legs, first beat on the way up. Ends in the beat it goes on with."""
    s = t - CROUCH; p = Pose(); low = keys(t, [(0, 0), (.08, .16), (CROUCH - .03, 1), (CROUCH, 1), (CROUCH + .07, .95), (CROUCH + .15, .74), (CROUCH + .26, .18), (CROUCH + .36, 0)]); air = seg(s, .16, .5); u = max(1., .8 + BEATS * max(s, 0) - .064 * (1 - np.exp(-6 * max(s, 0)))); ph = 2 * PI * u; go = seg(s, .45, .85)
    ends = flap(u % 1); rear = keys(s, [(-CROUCH, 0), (-.12, -.09), (0, -.08), (.12, .22), (.28, .46), (.5, .40), (.8, .10), (1., .06)]); y = -.36 * low + keys(s, [(0, 0), (.15, .0), (.28, .09), (.40, .24), (.56, .0), (1, 0)]) * (1 - go) + go * -.34 * np.cos(ph - .55)
    whip = go * .17 * np.sin(ph - .5); lift = go * .10 * np.sin(ph - .3) + .04 * go
    M = trunk(p, y=y, z=-.10 * low + .10 * bump(s, .05, .25, .4, .8), pitch=(rear + .06 * low + whip + lift * .9, rear + .3 * whip + lift * .9, rear - .06 * low - .6 * whip + lift * .9))
    a = seg(s, .05, .5); n0 = (UPRIGHT[0] - .55 * low, UPRIGHT[1] - .45 * low, UPRIGHT[2] + .12 * low); n1 = (.52 - .2 * go, .40 - .18 * go, -.12); neck(p, tuple(mix(x, z, a) for x, z in zip(n0, n1)))
    tail(p, tuple(mix(HANGS[i] + (.25, .3, 0)[i] * low, mix((-.5, -.7, -.5)[i], (0, -.05, -.22)[i] + .15 * (i + 1) * np.sin(ph - 1.1 - 1.15 * i), go), seg(s, 0, .4)) for i in range(3)), (0, 0, 0))
    for L, k in SIDES:
        g = 'F' + L; stand(p, g, dz=SQUARE[g] * (1 - seg(s, -.2, 0)), y=.16 * seg(s, 0, .12), sh=.15 * low); up = seg(s, .02 + .02 * (k < 0), .26); hang(p, g, side(TUCK['F'], k), up)
        g = 'H' + L; off = seg(s, .33, .46); stand(p, g, dz=SQUARE[g] * (1 - low) + .06 * low, y=0, sh=.30 * low - .55 * off, ft=-.9 * off); hang(p, g, side(TUCK['H'], k), seg(s, .35 + .02 * (k > 0), .60))
        if go > 0: hang(p, 'H' + L, dirs_of(ends, 'H' + L), go); hang(p, 'F' + L, dirs_of(ends, 'F' + L), go)
    d = beaten(u % 1); d[0] = unit(d[0] + V(0, 0, .22 * (1 - go))); d[2] = unit(d[2] + V(0, 0, .15 * (1 - go))); raised = [unit(v) for v in (V(.42, .85, -.18), V(-.45, -.1, -.85), V(.45, .85, .12), V(-.45, -.1, -.85), V(.5, .82, -.28), V(-.5, -.2, -.8))]
    d = between(raised, d, seg(s, .08, .16)); w = [seg(s, -.20 + .03 * i, .04 + .035 * i) for i in range(3)]; d = between(folded(), d, w)
    for sd, k in SIDES: wing(p, sd, k, d, turned(rear * .6 + .5 * lift))
    p.shut = 1 - seg(s, -.16, .07); return p.finish()
FALLS_FOR, LAND = .8, 2.9   # until the hind feet touch, and the whole
def land(t):
    """Rears up, wings up and back; they sweep forward and down against the air as the hind feet strike; the forehand drops on to its own feet a tenth of a second later, the whole weight
    sinks, the wings are folded from the wrist in, and it shakes them into place."""
    g = t - FALLS_FOR; p = Pose(); away = 1 - seg(t, 0, .32); sweep = seg(t, .42, .94); down = seg(g, .015, .125); sink = keys(g, [(-.02, 0), (.07, .35), (.21, 1), (.29, 1), (.47, .45), (.68, .06), (.86, 0)]); set_ = seg(g, .25, .8); sh = bump(g, .86, .98, 1.35, 1.75) * np.sin(g * 25); lag = bump(g, .9, 1.02, 1.4, 1.8) * np.sin(g * 25 - .9)
    h = keys(t, [(0, .30), (.35, .16), (.62, .06), (.80, 0)]); rear = keys(t, [(0, .20), (.30, .62), (.62, .74), (.80, .56), (.965, -.03), (1.05, -.17), (1.16, -.10), (1.45, .02), (1.7, 0)])
    M = trunk(p, y=h - .33 * sink, z=-.02 - .05 * sink + .02 * (1 - set_), pitch=(rear + .03 * sink, rear - .02 * sink, rear - .07 * sink), roll=(.05 * sh, .09 * sh, .12 * lag), yaw=(0, 0, .03 * sh))
    throw = keys(g, [(-.1, 0), (.12, 0), (.24, 1), (.42, .55), (.7, 0)]); r = seg(g, 0, .35); n0 = (.62, .45, -.44); neck(p, tuple(mix(a, b, r) - throw * c for a, b, c in zip(n0, UPRIGHT, (.42, .5, .30))), (-.10 * lag, -.22 * sh, -.38 * lag), (0, .12 * sh, .5 * lag))
    tail(p, tuple(mix((-.62, -.5, -.35)[i], HANGS[i], seg(g, 0, .5)) + (.30, .55, .5)[i] * bump(g, .04 + .04 * i, .18 + .05 * i, .3, .7) for i in range(3)), tuple(.18 * (i + 1) * np.sin(g * 25 - 1.6 - .7 * i) * bump(g, .95, 1.1, 1.5, 1.9) for i in range(3)))
    for L, k in SIDES:
        a = 'H' + L; stand(p, a, dz=SQUARE[a], sh=.25 * sink); w = 1 - seg(g, -.10, -.005); hang(p, a, side([mix(unit(x), unit(y), seg(t, .05, .5)) for x, y in zip(DRAWN['H'], REACH['H'])], k), w)
        a = 'F' + L; stand(p, a, dz=SQUARE[a] - .10 * (1 - seg(g, .10, .30)), sh=.18 * sink); w = 1 - seg(g, -.012 + .012 * k, .163 + .012 * k); hang(p, a, side([mix(unit(x), unit(y), seg(t, .25, .78)) for x, y in zip(TUCK['F'], REACH['F'])], k), w)
    top = [unit(v) for v in (V(.42, .82, -.54), V(-.75, .1, -.6), V(.45, .72, -.42), V(-.7, .1, -.7), V(.42, .50, -.62), V(-.7, .1, -.7))]; rise = .16 * sink; low = [unit(v) for v in (V(.84, .12 + rise, .42), V(-.1, -.32, -.94), V(.80, -.04 + rise, .50), V(-.1, -.6, -.8), V(.88, .02 + rise, .32), V(-.12, -.6, -.8))]
    way = [unit(v) for v in (V(.88, .52, .05), V(-.45, -.3, -.8), V(.85, .42, .25), V(-.4, -.4, -.8), V(.88, .30, .05), V(-.35, -.45, -.8))]; s2 = np.clip(sweep * 2, 0, 1), np.clip(sweep * 2 - 1, 0, 1); d = [unit(quad(a, b, c, sweep)) for a, b, c in zip(top, way, low)]
    d = between(spread(row('Flap', 0)), d, seg(t, 0, .30)); f = [1 - seg(g, .34 - .06 * i, 1.04 - .10 * i) for i in range(3)]
    for s, k in SIDES: wing(p, s, k, between(folded(.10 * abs(sh) + .05 * k * sh, 0), d, f), turned(rear * .35, 0, .1 * lag))
    p.shut = 1 - seg(1 - seg(g, .30, .92), 0, 1) if g > 0 else 0.; p.shut -= .25 * abs(sh); return p.finish()
def quad(a, b, c, t): return a * (1 - t) ** 2 + 2 * t * (1 - t) * (2 * b - .5 * (a + c)) + c * t * t
FALL = .9
def fall(u):
    """Killed in the air: nothing holds. Wings stream up, legs and neck trail."""
    p = Pose(); ph = 2 * PI * u; f = lambda a, n=1: np.sin(n * ph + a); trunk(p, pitch=(-.18 + .05 * f(0), -.30 + .05 * f(.6), -.42 + .06 * f(1.1)), roll=(.05 * f(1), .06 * f(1.6), .08 * f(2.2))); neck(p, (-.36 + .24 * f(.4), -.30 + .32 * f(-.4), -.55 + .34 * f(-1.2)), (.16 * f(1), .28 * f(.5), .4 * f(-.2))); tail(p, tuple((.5, .85, .95)[i] + .16 * (i + 1) * f(-i, 1) for i in range(3)), tuple(.14 * (i + 1) * f(1 - i) for i in range(3)))
    for L, k in SIDES:
        n = 0 if k > 0 else 2.1
        for a in 'FH': p.limb(a + L, side([mix(v, unit(x), .45) + V(.05, .16 * f(n + (a == 'H')), .30 * f(n - .5 * i + (a == 'H') * 1.7)) for i, (v, x) in enumerate(zip(LOOSE[a], TUCK[a]))], k))
        d = [V(.70, .48 + .10 * k + .30 * f(n), -.30), V(-.6, .3, -.75), V(.58, .62 + .30 * f(n - .7), .05 + .22 * f(n - .7)), V(-.7, .3, -.6), V(.40, .78 + .28 * f(n - 1.4), -.40 + .30 * f(n - 1.4)), V(-.8, .2, -.5)]; wing(p, L, k, [unit(x) for x in d])
    p.shut = .1; return p.finish()
DEATH = 2.2
def death(t, away=1):
    """The forelegs give, then the haunches; it leans, goes over on to its side and is still, the wing on top sliding down over it. away: 1 on to its right side."""
    p = Pose(); kn = keys(t, [(0, 0), (.10, .10), (.42, .92), (.55, 1)]); hq = keys(t, [(.12, 0), (.30, .12), (.62, .92), (.75, 1)]); over = keys(t, [(.30, 0), (.50, .10), (.86, .92), (.97, 1.03), (1.10, .985), (1.25, 1)]); jolt = bump(t, .90, .95, .97, 1.12); limp = seg(t, .15, .9); rest = seg(t, 1.0, 1.9); hd = keys(t, [(0, 0), (.12, -.10), (.35, .35), (.80, .80), (1.02, 1.08), (1.16, .92), (1.34, 1.02), (1.5, 1)])
    dip = -.40 * kn * (1 - .85 * hq) * (1 - over); y = mix(-.56 * hq - .18 * kn * (1 - hq), .43 - REST[0][1], over) - .02 * jolt
    M = trunk(p, y=y, x=-.10 * away * over, z=.10 * kn, pitch=(dip * .8, dip, dip * .9), roll=(.10 * away * kn * (1 - over), .05 * away * kn, -.12 * away * over), yaw=(-.12 * away * over, 0, .10 * away * over))
    neck(p, (mix(1.12, .02, hd), mix(1.02, -.10, hd) - .06 * jolt, mix(-.04, -.22, hd) + .10 * jolt), (.10 * away * hd, .22 * away * hd, .30 * away * hd), (0, 0, -.15 * away * hd))
    tail(p, tuple(mix(HANGS[i], (.02, .10, .06)[i], over) + .16 * (i + 1) * bump(t, .8 + .05 * i, .95 + .06 * i, 1.02 + .06 * i, 1.4 + .08 * i) for i in range(3)), tuple(away * mix(.05, (-.10, -.22, -.38)[i], over) * (i + 1) ** .3 for i in range(3)))
    for L, k in SIDES:
        upper = k == away; a = 'F' + L; stand(p, a, dz=SQUARE[a] + (.26 if upper else .16) * kn, sh=.55 * kn)
        lay = [V(.10 * k, -.50, .86 if upper else .12), V(0, -.62, -.60 if upper else -.55), V(0, -.75, -.6), V(0, -.55, -.8)]; droop = .10 * k * (1 if upper else 0); hang(p, a, [v + V(-.18 * away * rest * upper, 0, 0) for v in lay], over)
        a = 'H' + L; stand(p, a, dz=SQUARE[a] + .10 * hq, sh=.35 * hq); lay = [V(.12 * k, -.66, .72 if upper else .05), V(0, -.62, -.78 if upper else -.6), V(0, -.90, .10 if upper else .30), V(0, -.75, -.35)]; hang(p, a, [v + V(-.34 * away * (.4 + .6 * rest) * upper, 0, 0) for v in lay], over)
        # one wing is caught under it and spreads flat, the other lifts as it goes over and then slides down across its flank
        fly = seg(t, .3, .72); slide = seg(t, .46, 1.12)
        air = [V(.62, .62, -.42), V(-.5, -.1, -.85), V(.55, .72, .10), V(-.6, -.2, -.75), V(.62, .55, -.55), V(-.6, -.2, -.75)]
        spill = [V(.14, .20, -.96), V(0, -1, -.25), V(.06, -.70, .68), V(0, -.7, -.7), V(.02, -.60, -.80), V(0, -.8, .6)] if upper else [V(.22, .80, -.42), V(0, -.35, -1), V(.05, .92, .25), V(0, -.35, -1), V(.05, .86, -.62), V(0, -.55, -.8)]
        d = between(folded(), air, np.array([fly, fly * .9, fly * .8]) * (.5 if upper else .45)); d = between(d, spill, (seg(slide, 0, .80), seg(slide, .08, .92), seg(slide, .15, 1)) if upper else seg(t, .55, 1.05)); wing(p, L, k, d)
    p.shut = 1 - .55 * seg(t, .3, .9); p.lie = rot(Z, 1.48 * away * over); p.ground = max(seg(over, .1, .9), .75 * seg(kn, .02, .5)); return p.finish()

def round_(f, n): return lambda i: f(i / n)
FPS = 30
CLIPS = {'Idle': (IDLE, True, idle), 'Walk': (WALK, True, lambda t: stride('Walk', t / WALK)), 'Run': (RUN, True, lambda t: stride('Run', t / RUN)), 'TakeOff': (TAKEOFF, False, takeoff), 'Flap': (BEAT, True, lambda t: flap(t / BEAT)), 'Glide': (GLIDE, True, glide), 'Hover': (.9, True, lambda t: hover(t / .9)),
         'Dive': (DIVE, False, dive), 'Land': (LAND, False, land), 'Death': (DEATH, False, lambda t: death(t, 1)), 'Death_R': (DEATH, False, lambda t: death(t, -1)), 'Fall': (FALL, True, lambda t: fall(t / FALL))}
def frames(name):
    d, looped, f = CLIPS[name]; n = round(d * FPS); F = [f(d * i / n) for i in range(n + 1)]; return F if looped or name == 'Land' else unsnapped(F, 'wing' if name == 'TakeOff' else '')
def turned_by(a, b): return np.degrees(np.arccos(np.clip((np.trace(b @ a.T) - 1) / 2, -1, 1)))
def unsnapped(F, only='', most=38, wide=4):
    """Where the way a bone is told to face passes over the bone itself, it would snap round in a single frame. It takes a third of a second for it instead."""
    for _ in range(4):
        snaps = [(i, f) for i in range(len(NAMES)) if NAMES[i].startswith(only) for f in range(1, len(F)) if turned_by(F[f - 1].R[i], F[f].R[i]) > most]
        if not snaps: break
        for i in {i for i, _ in snaps}:
            at = [f for j, f in snaps if j == i]; a, b = max(0, min(at) - 1 - wide), min(len(F) - 1, max(at) + wide)
            if b - a > 16: a, b = max(0, at[0] - 1 - wide), min(len(F) - 1, at[0] + wide)
            A, D = F[a].R[i].copy(), F[b].R[i] @ F[a].R[i].T
            for f in range(a + 1, b): F[f].R[i] = power(D, seg((f - a) / (b - a), 0, 1)) @ A
        for p in F: p.lie = np.eye(3); p.ground = False; p.finish()
    return F
