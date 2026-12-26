"""The sapper's moves, worked out on a skeleton with the game's own proportions. animate.py makes them into an armature and a GLB.

Out of recordings of the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu, free for commercial use, credit asked):
  Walk       91_17, a quick walk, sunk into the knees and bent under the pick
  Run        77_10, a run bent low, its stoop halved
  Strike     79_01, a man who chops wood: when hips, shoulders and hands go, how far he bends back and over, and where the hands pass
  Pick_Post  124_07, a baseball swing: the hips go .2 s before the bat lands, then the shoulders, then the hands, off a planted front foot
Stand, Hit and Death are animated by hand. Metres, y up, +z the way he faces, +x to his left."""
import os, sys, numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.spatial.transform import Rotation as R, RotationSpline
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../gait'))
import retarget as r, gait
FPS, HEAD, POINT = 30, .67, .25          # where on the haft the iron sits, and how far its points stand off
UA, FA, TH, SH, ANKLE = r.UA, r.FA, r.TH, r.SHIN, r.ANKLE
V = lambda *a: np.array(a, float)
unit = lambda v: v / np.linalg.norm(v, axis=-1, keepdims=True)
seg = lambda x, a, b: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1))
yxz = lambda yaw, pitch, roll: R.from_euler('YXZ', np.stack(np.broadcast_arrays(yaw, pitch, roll), -1))

def curve(keys, t):
  """Runs through its keys without shooting past them, from rest to rest."""
  k = np.array([np.atleast_1d(np.concatenate([[a], np.atleast_1d(b)])) for a, b in keys], float)
  return np.stack([PchipInterpolator(k[:, 0], k[:, i])(np.clip(t, k[0, 0], k[-1, 0])) for i in range(1, k.shape[1])], -1).squeeze()
def held(haft, way):
  """The turn of the pick with its haft along one line and the point that bites going the other way."""
  z = unit(V(*haft)); y = V(*way); y = unit(y - z * (y @ z)); return R.from_matrix(np.stack([np.cross(y, z), y, z], 1))
def turns(keys, t):
  """From one hold of the pick to the next, without stopping at any."""
  k = sorted(keys, key=lambda a: a[0]); return RotationSpline([a for a, _ in k], R.concatenate([b for _, b in k]))(np.clip(t, k[0][0], k[-1][0]))

def two_bones(P, Q, a, b, la, lb, goal, pole, fold):
  """Bends a limb so that its end is at goal, with the joint toward pole. fold: -1 for an elbow, 1 for a knee."""
  h = P[a]; d = goal - h; D = np.clip(np.linalg.norm(d, axis=1), abs(la - lb) + .02, (la + lb) * .9995); d = unit(d)
  p = unit(pole - d * (pole * d).sum(1)[:, None]); lift = np.arccos(np.clip((la * la + D * D - lb * lb) / (2 * la * D), -1, 1)); bend = np.pi - np.arccos(np.clip((la * la + lb * lb - D * D) / (2 * la * lb), -1, 1))
  along = d * np.cos(lift)[:, None] + p * np.sin(lift)[:, None]; y = -along; x = unit(np.cross(p, d)) * -fold; z = np.cross(x, y)
  if (np.einsum('ij,ij->i', z, p) * fold < 0).mean() > .5: x = -x; z = -z
  Q[a] = R.from_matrix(np.stack([x, y, z], 2)); Q[b] = Q[a] * R.from_rotvec(V(fold, 0, 0) * bend[:, None])

def pose(c, n):
  """Channels to joints. c: hips (x y z), st, tp ty tr of the trunk in the world, look (pitch, yaw) of the head in the world, feet R and L as (x, y, z of the ball on the ground, yaw,
  how far the heel is up), pick (place, turn), pr pl where the hands are on it, and free hands as places with a weight."""
  full = lambda x, k: np.broadcast_to(np.asarray(x, float), (n, k) if k > 1 else (n,)).copy()
  st, tp, ty, tr = [full(c[k], 1) for k in ('st', 'tp', 'ty', 'tr')]; root = full(c['hips'], 3); base = c.get('root') or R.identity(n)
  hips, trunk = base * yxz(st, 0 * st, 0 * st), base * yxz(ty, tp, tr); rel = (hips.inv() * trunk).as_rotvec(); part = lambda k: hips * R.from_rotvec(rel * k)
  Q = {s: R.identity(n) for s in r.SEGS}; Q['pelvis'] = part(.42); Q['spine1'] = part(.8); Q['spine2'] = part(1.13); Q['chest'] = Q['clavR'] = Q['clavL'] = part(1.22)
  look = full(c['look'], 2); gaze = base * yxz(look[:, 1], look[:, 0], 0 * st); Q['head'] = gaze; Q['neck'] = R.from_quat(r._mix(Q['chest'], gaze, np.full(n, .5)))
  F = r.fk(root, Q); feet = {}
  for s in 'RL':
    f = full(c['foot' + s], 5); yaw, up = f[:, 3], f[:, 4]; q = yxz(yaw, up, 0 * up); goal = f[:, :3] + V(0, .022, 0) - q.apply(V(0, -.085, .125)); feet[s] = goal
    two_bones(F, Q, 'th' + s, 'sh' + s, TH, SH, goal, yxz(.5 * (yaw + st), 0 * st, 0 * st).apply(V(0, 0, 1)), 1); Q['ft' + s] = q; Q['to' + s] = yxz(yaw, 0 * up, 0 * up)
    if 'loose' in c: # legs that hang from him: how much, hip, knee and ankle
      w, a, b, d = full(c['loose'][s], 4).T; th = base * yxz(st, 0 * st, 0 * st) * R.from_euler('XZ', np.stack([a, np.full(n, .05 if s == 'L' else -.05)], 1)); sh = th * R.from_rotvec(V(1, 0, 0) * b[:, None]); ft = sh * R.from_rotvec(V(1, 0, 0) * d[:, None])
      for k, q2 in (('th', th), ('sh', sh), ('ft', ft), ('to', ft)): Q[k + s] = R.from_quat(r._mix(Q[k + s], q2, w))
  at, turn = c['pick']; far = {}
  for s, k in (('R', 'pr'), ('L', 'pl')):
    x = -1 if s == 'R' else 1; goal = at + turn.apply(V(0, 0, 1) * full(c[k], 1)[:, None]); w = np.zeros(n)
    if 'free' + s in c: g = full(c['free' + s], 4); w = g[:, 3]; goal = goal * (1 - w)[:, None] + g[:, :3] * w[:, None]
    F = r.fk(root, Q); far[s] = np.linalg.norm(goal - F['ua' + s], axis=1); two_bones(F, Q, 'ua' + s, 'fa' + s, UA, FA, goal, Q['chest'].apply(V(x * .75, -.8, -.35)), -1); Q['ha' + s] = Q['fa' + s]
  return dict(root=root, Q=Q, base=base, pick=c['pick'], far=far, foot=feet)

# ---- how he stands: low, the left boot ahead, the butt of the pick at his left hip and its head out before him to the right ----
def boots(st, ahead, behind): # in the plane of his hips, where the game bends his legs
  c, s = np.cos(st), np.sin(st); put = lambda l, z: V(l * c + z * s, 0, -l * s + z * c); return put(-.137, behind), put(.137, ahead)
ST = -.35; FR, FL = boots(ST, .17, -.20); ball = lambda p, yaw: p + V(.125 * np.sin(yaw), 0, .125 * np.cos(yaw))
FOOTR, FOOTL = [*ball(FR, -.5), -.5, 0], [*ball(FL, -.12), -.12, 0]
HIPS, AT, TURN = V(0, .762, -.015), V(.0, .88, .30), held((-.78, .2, .58), (.1, 1, -.2))
STAND = dict(hips=HIPS, st=ST, tp=.30, ty=-.30, tr=.02, look=(.06, -.02), footR=FOOTR, footL=FOOTL, pr=.22, pl=-.2)
def moved(t, **keys):
  """His stand, and what differs from it, each by keys of (second, value)."""
  c = {k: v for k, v in STAND.items()}; c.update({k: curve(v, t) for k, v in keys.items()}); return c

def stand():
  T = 3.0; t = np.arange(round(T * FPS) + 1) / FPS; a = 2 * np.pi * t / T; b = np.sin(a); s = np.sin(a - .9); w = np.sin(a * 2 - .4)
  c = dict(STAND); c['hips'] = HIPS + np.stack([.012 * s, .006 * b, .004 * w], 1); c['tp'] = .30 - .022 * b; c['ty'] = -.30 + .03 * s; c['tr'] = .02 + .012 * s
  c['look'] = np.stack([.06 - .05 * np.maximum(0, w), -.02 + .16 * np.sin(a) + .06 * w], 1); c['pick'] = (AT + np.stack([.008 * s, .012 * np.sin(a - .5), .005 * b], 1), R.from_rotvec(np.stack([.02 * b, .03 * s, 0 * b], 1)) * TURN); return c, t

# ---- into a post ----
NOTCH = V(0, .94, .98) # the point goes in here; the game moves it to the real notch
BITES = held((-.52, .34, .78), (.70, -.45, .55))
def from_tip(tip, turn): return tip - turn.apply(V(0, POINT, HEAD))
def pick_post():
  T, hit, out = 25 / FPS, .55 * 25 / FPS, .665; t = np.arange(26) / FPS
  c = moved(t, st=[(0, ST), (.17, -.60), (.22, -.60), (.44, -.17), (.56, -.12), (.70, -.33), (T, ST)],
    ty=[(0, -.30), (.20, -1.12), (.27, -1.18), (.47, .12), (.54, .20), (.63, .10), (.72, -.30), (T, -.30)],
    tp=[(0, .30), (.20, .20), (.28, .20), (.47, .47), (.60, .52), (.67, .42), (.75, .16), (T, .30)],
    tr=[(0, .02), (.21, .22), (.30, .20), (.47, -.10), (.60, -.08), (.70, .14), (T, .02)],
    look=[(0, (.06, -.02)), (.2, (.20, .06)), (.46, (.34, .04)), (.62, (.36, .02)), (.71, (.10, -.05)), (T, (.06, -.02))],
    hips=[(0, HIPS), (.19, (-.035, .742, -.085)), (.25, (-.03, .735, -.07)), (.44, (.03, .722, .095)), (.53, (.035, .712, .115)), (.62, (.02, .69, .06)), (.68, (.0, .70, -.03)), (.74, (-.02, .725, -.11)), (T, HIPS)],
    footR=[(0, FOOTR), (.27, FOOTR), (.47, [*FOOTR[:4], .62]), (.60, [*FOOTR[:4], .55]), (.70, FOOTR), (T, FOOTR)],
    pr=[(0, .22), (.20, .26), (.32, .24), (.46, .06), (.63, .02), (.76, .02), (T, .22)], pl=[(0, -.2), (T, -.2)])
  # back past his right hip, round beside him, and in
  swing = turns([(0, TURN), (.10, held((-.93, .05, .05), (.05, .8, .6))), (.20, held((-.66, .02, -.75), (-.55, .55, .5))), (.28, held((-.55, .04, -.84), (-.80, .18, .55))), (.345, held((-.86, .07, -.50), (-.45, .0, .88))), (.405, held((-.98, .0, .22), (.25, -.18, .95))), (hit, BITES), (.50, BITES), (.54, BITES)], t)
  path = curve([(0, AT), (.10, (-.06, .93, .19)), (.21, (-.21, .99, .03)), (.28, (-.20, .98, .05)), (.345, (-.13, .94, .15)), (.405, (.03, .88, .28)), (hit, from_tip(NOTCH, BITES)), (.6, from_tip(NOTCH, BITES)), (out, from_tip(NOTCH, BITES))], t)
  # the blow shakes the haft, and then he bears down on it in one heave, until his back tears the point out toward him
  lever = curve([(hit, 0), (.49, .05), (.53, .0), (.62, .15), (out, .20), (T, 0)], t); x = unit(np.cross(BITES.apply(V(0, 0, 1)), V(0, 1, 0)))
  stuck = R.from_rotvec(x * lever[:, None]) * BITES; tip = NOTCH + curve([(0, V(0, 0, 0)), (out - .03, V(0, 0, 0)), (.70, (-.03, .08, -.24)), (.74, (-.10, .20, -.40)), (T, (-.2, .3, -.4))], t); after = t > hit
  back = seg(t, out, T); home = R.from_quat(r._mix(stuck, R.concatenate([TURN] * len(t)), back)); turn = R.from_quat(np.where(after[:, None], home.as_quat(), swing.as_quat()))
  c['pick'] = (np.where(after[:, None], from_tip(tip, home) * (1 - back)[:, None] + AT * back[:, None], path), turn); return c, t

# ---- at somebody ----
def strike():
  T, hit = 1.2, .66; t = np.arange(37) / FPS; far = [*FOOTR[:4], .55]
  c = moved(t, st=[(0, ST), (.22, -.60), (.38, -.55), (.56, -.14), (.80, -.08), (1.0, -.26), (T, ST)],
    ty=[(0, -.30), (.24, -.86), (.34, -.84), (.47, -.55), (.66, .10), (.80, .24), (1.0, -.12), (T, -.30)],
    tp=[(0, .30), (.16, .12), (.32, -.26), (.44, -.27), (.53, -.05), (.66, .44), (.74, .60), (.84, .66), (1.02, .38), (T, .30)],
    tr=[(0, .02), (.17, .34), (.28, .28), (.44, .02), (.60, -.10), (.80, -.12), (1.05, .02), (T, .02)],
    look=[(0, (.06, -.02)), (.25, (.02, -.02)), (.45, (-.02, 0)), (.66, (.16, .02)), (.82, (.24, .06)), (T, (.06, -.02))],
    hips=[(0, HIPS), (.2, (-.05, .742, -.05)), (.32, (-.03, .750, .0)), (.46, (-.01, .775, .07)), (.60, (.02, .745, .125)), (.72, (.03, .715, .15)), (.86, (.02, .695, .09)), (1.0, (0, .71, .01)), (T, HIPS)],
    footR=[(0, FOOTR), (.42, FOOTR), (.62, far), (.84, far), (1.02, FOOTR), (T, FOOTR)],
    pr=[(0, .22), (.08, .15), (.22, .26), (.36, .26), (.60, .02), (.98, .0), (1.1, .12), (T, .22)], pl=[(0, -.2), (T, -.2)])
  c['pick'] = (curve([(0, AT), (.10, (-.10, .90, .24)), (.20, (-.33, 1.00, .18)), (.28, (-.35, 1.20, .14)), (.36, (-.27, 1.42, .17)), (.44, (-.15, 1.55, .24)), (.51, (-.05, 1.56, .32)), (.56, (.01, 1.49, .40)), (.61, (.03, 1.36, .47)), (hit, (.02, 1.19, .50)), (.75, (.02, 1.13, .52)), (.86, (.05, .94, .49)), (.96, (.07, .88, .42)), (1.08, (.05, .87, .35)), (T, AT)], t),
    turns([(0, TURN), (.10, held((-.93, -.2, .10), (.0, 1, .2))), (.20, held((-.72, -.42, -.55), (-.3, .9, -.3))), (.30, held((-.52, .0, -.85), (-.2, 1, -.0))), (.44, held((-.38, .12, -.92), (-.05, 1, .15))), (.53, held((-.28, .62, -.73), (.0, .75, .65))), (.60, held((-.18, .96, .22), (.05, -.2, .97))), (hit, held((-.10, .16, .98), (.03, -.98, .17))), (.75, held((-.09, .10, .98), (.03, -.99, .1))), (.86, held((.02, -.30, .95), (.03, -.95, -.3))), (.96, held((-.02, -.34, .94), (.03, -.94, -.34))), (1.08, held((-.42, -.14, .90), (.0, -1, -.2))), (T, held((-.78, .2, .58), (-.1, -1, .2)))], t)); return c, t

# ---- struck ----
def hit():
  T = .8; t = np.arange(25) / FPS; c = moved(t, st=[(0, ST), (.10, -.42), (.3, -.40), (T, ST)],
    ty=[(0, -.30), (.08, -.52), (.16, -.66), (.38, -.40), (.55, -.20), (T, -.30)], tp=[(0, .30), (.07, -.02), (.14, -.24), (.24, -.06), (.44, .52), (.56, .50), (T, .30)], tr=[(0, .02), (.09, .26), (.18, .28), (.40, -.08), (T, .02)],
    look=[(0, (.06, -.02)), (.04, (.30, .08)), (.11, (-.26, -.30)), (.18, (-.42, -.38)), (.42, (.50, -.04)), (.56, (.36, .02)), (T, (.06, -.02))],
    hips=[(0, HIPS), (.10, (-.02, .725, -.10)), (.2, (-.03, .68, -.17)), (.38, (-.02, .64, -.15)), (.56, (-.01, .69, -.07)), (T, HIPS)], pr=[(0, .22), (.06, .06), (.10, -.02), (.2, .0), (.45, .15), (T, .22)])
  c['footR'] = curve([(0, FOOTR), (.05, FOOTR), (.15, [FOOTR[0], 0, FOOTR[2] - .15, FOOTR[3], .12]), (.50, [FOOTR[0], 0, FOOTR[2] - .15, FOOTR[3], .12]), (.68, FOOTR), (T, FOOTR)], t); c['footR'][:, 1] = .05 * (np.sin(np.pi * seg(t, .05, .15)) + np.sin(np.pi * seg(t, .50, .68))) # he catches himself on it
  c['pick'] = (curve([(0, AT), (.02, AT), (.10, AT + V(-.06, .06, -.15)), (.20, AT + V(-.09, .06, -.20)), (.29, AT + V(-.09, -.02, -.19)), (.44, AT + V(-.06, -.18, -.12)), (.58, AT + V(-.03, -.13, -.06)), (T, AT)], t), R.from_rotvec(curve([(0, (0, 0, 0)), (.05, (0, 0, 0)), (.13, (-.16, -.12, .10)), (.22, (-.08, -.26, .14)), (.40, (.42, .08, -.16)), (.52, (.36, .04, -.08)), (T, (0, 0, 0))], t)) * TURN)
  # the left hand lets go of the haft for the place that hurts
  F = pose({**c, 'freeL': [0, 1, .3, 1]}, len(t)); G = r.fk(F['root'], F['Q']); a = curve([(0, 0), (.10, 0), (.22, 1), (.50, 1), (.68, 0), (T, 0)], t); c['freeL'] = np.hstack([G['pelvis'] + F['Q']['spine1'].apply(V(.02, .19, .17)), a[:, None]]); c['let'] = (1, 1 - a); return c, t

# ---- his death: he is thrown back, the pick drops out of his hands, one knee gives and then the other, and he goes over on his side ----
WAY = .95 # to the left of straight ahead
KNEES, LETGO, LAID = .42, .20, .88
def death():
  T = 1.6; t = np.arange(49) / FPS; n = len(t)
  tilt = curve([(0, 0), (.36, 0), (.46, .10), (.62, .52), (.78, 1.22), (LAID, 1.50), (.96, 1.43), (1.07, 1.50), (T, 1.50)], t); base = R.from_rotvec(V(np.cos(WAY), 0, -np.sin(WAY)) * tilt[:, None])
  k = seg(t, .5, .95); far = [FOOTR[0], 0, FOOTR[2] - .02, FOOTR[3], 1.05]; fal = [FOOTL[0], .10, FOOTL[2] - .14, FOOTL[3], .8]
  c = moved(t, st=[(0, ST), (.10, -.44), (.5, -.25), (.9, -.05), (T, 0)],
    ty=[(0, -.30), (.08, -.54), (.16, -.62), (.36, -.40), (.6, -.18), (.88, .10), (T, .12)], tp=[(0, .30), (.06, -.04), (.13, -.20), (.22, .02), (.36, .50), (.46, .70), (.60, .50), (.76, .16), (LAID, .02), (1.0, .12), (T, .12)], tr=[(0, .02), (.1, .18), (.3, .06), (.55, .10), (.8, -.06), (1.05, -.10), (T, -.04)],
    look=[(0, (.06, -.02)), (.05, (.22, .04)), (.13, (-.34, -.3)), (.2, (-.30, -.3)), (.36, (.60, -.08)), (.47, (.95, 0)), (.62, (.55, .1)), (.78, (.05, .3)), (LAID, (.22, .42)), (.98, (.08, .42)), (1.1, (.22, .42)), (T, (.24, .45))],
    hips=[(0, HIPS), (.10, (-.03, .735, -.10)), (.18, (-.04, .715, -.12)), (.28, (-.03, .65, -.09)), (.38, (-.01, .525, -.02)), (.43, (.02, .48, .04)), (.50, (.05, .455, .09)), (.61, (.12, .37, .15)), (.77, (.24, .235, .22)), (LAID, (.28, .197, .25)), (.96, (.28, .222, .25)), (1.07, (.28, .197, .25)), (T, (.28, .197, .25))],
    footR=[(0, FOOTR), (.18, FOOTR), (.32, [*FOOTR[:4], .55]), (.42, far), (T, far)], footL=[(0, FOOTL), (.32, FOOTL), (.44, [*FOOTL[:4], .30]), (.55, fal), (T, fal)],
    pr=[(0, .22), (.06, .06), (.10, -.04), (T, -.06)])
  c['root'] = base; lax = curve([(0, 0), (.42, 0), (.66, 1), (T, 1)], t); one = np.ones(n)
  c['loose'] = dict(R=np.stack([lax, curve([(0, -.35), (.6, -.35), (LAID, -.72), (1.17, -.60), (T, -.58)], t), curve([(0, 1.75), (.6, 1.75), (LAID, 1.25), (1.22, 1.02), (T, .98)], t), .55 * one], 1), L=np.stack([lax, curve([(0, -.45), (.6, -.45), (LAID, -.22), (T, -.18)], t), curve([(0, 1.7), (.6, 1.7), (LAID, .75), (1.25, .50), (T, .48)], t), .6 * one], 1))
  # the pick drops on its head before him, and the haft goes over to his right
  foot = V(-.29, .05, .47); axis = unit(V(.30, 0, .95)); up = held((-.10, -.97, .22), axis); a = np.linspace(1.2, 1.9, 701); flat = a[np.abs(R.from_rotvec(axis * a[:, None]).apply(up.apply(V(0, 0, 1)))[:, 1]).argmin()]
  lean = curve([(0, 0), (.22, .0), (.31, .20), (.41, .55), (.53, 1), (.60, .95), (.67, 1), (T, 1)], t); fall = R.from_rotvec(axis * flat * lean[:, None]); down = fall * up
  drop = seg(t, .10, .34); turn = R.from_quat(r._mix(turns([(0, TURN), (.1, R.from_rotvec(V(-.1, -.2, .12)) * TURN), (.2, held((-.60, -.45, .62), (.3, .8, .2))), (.34, up), (T, up)], t), down, seg(t, .34, .40)))
  stands = foot + V(-.10, .0, .0) * curve([(0, 0), (.4, 0), (.8, 1), (T, 1)], t)[:, None] + V(0, -.022, 0) * lean[:, None] - turn.apply(V(0, 0, HEAD + .02))
  early = curve([(0, AT), (.09, AT + V(-.07, .05, -.15)), (.20, AT + V(-.11, .04, -.12)), (.34, stands[10]), (T, stands[10])], t); c['pick'] = (early * (1 - drop)[:, None] + stands * drop[:, None], turn)
  # the left hand goes to the wound, the right drops to his side, and both are flung out before him as he comes down
  F = pose({**c, 'freeL': [0, 1, .3, 1]}, n); G = r.fk(F['root'], F['Q']); chest, q = G['chest'], F['Q']['chest']; belly = G['pelvis'] + F['Q']['spine1'].apply(V(.02, .16, .17)); laid = lambda x, y, z: chest + q.apply(V(x, y, z))
  a = seg(t, .55, .85)[:, None]; c['freeL'] = np.hstack([belly * (1 - a) + laid(.12, .22, .34) * a, curve([(0, 0), (.08, 0), (.26, 1), (T, 1)], t)[:, None]])
  hand = G['uaR'] + V(-.10, -.47, .10) + V(0, .10, .16) * (seg(t, LETGO, .34) - seg(t, .34, .5))[:, None]; b = seg(t, .52, .84)[:, None]; curl = curve([(0, 0), (.9, 0), (1.15, 1), (T, 1)], t)[:, None]; c['freeR'] = np.hstack([hand * (1 - b) + (laid(-.10, .16, .46) + q.apply(V(.03, -.03, -.05)) * curl) * b, seg(t, LETGO, LETGO + .1)[:, None]]); c['let'] = (1 - seg(t, .08, .16), 1 - seg(t, LETGO, LETGO + .10)); return c, t

# ---- walking and running, out of the recordings ----
def stride(data, name, file, both, low, stoop, carry, haft, place, swing, narrow=1., **k):
  """One stride. low: how much further he sinks. stoop: how much of the recorded lean is left and what is added. The right hand has the pick under its head, and that arm swings little."""
  g = gait.even(*gait.cycle(r.retarget(os.path.join(data, file + '.bvh'), **k)), both); n = g['n']; m = round(n / 2); t = np.arange(m + 1) * n / m; i = t.astype(int) % n; f = t - t.astype(int); j = (i + 1) % n
  lin = lambda x: x[i] * (1 - f)[:, None] + x[j] * f[:, None]; Q = {s: R.from_quat(r._mix(q[i], q[j], f)) for s, q in g['Q'].items()}; root = lin(g['root']); foot = {s: lin(g['foot'][s]) for s in 'RL'}
  root[:, 1] -= low; keep, more = stoop
  for s, part in (('pelvis', .35), ('spine1', .6), ('spine2', .9), ('chest', 1), ('clavR', 1), ('clavL', 1), ('neck', .6)): e = Q[s].as_euler('YXZ'); e[:, 1] = e[:, 1] * keep + more * part; Q[s] = R.from_euler('YXZ', e)
  e = Q['head'].as_euler('YXZ'); e[:, 1] = e[:, 1] * .35 + .10; e[:, 0] *= .5; Q['head'] = R.from_euler('YXZ', e)
  F = r.fk(root, Q); reach = np.min([foot[s][:, 1] - F['th' + s][:, 1] + np.sqrt(np.maximum(.01, (.985 * (TH + SH)) ** 2 - ((foot[s] - F['th' + s])[:, [0, 2]] ** 2).sum(1))) for s in 'RL'], 0); root[:, 1] += np.minimum(0, reach); F = r.fk(root, Q)
  for s in 'RL': two_bones(F, Q, 'th' + s, 'sh' + s, TH, SH, foot[s], Q['ft' + s].apply(V(0, .25, 1)) * [1, 0, 1] + V(0, 0, .6), 1)
  # the pick: with the shoulder it hangs from, a little to and fro with the arm, and its head dips as each foot takes the weight
  a = 2 * np.pi * np.arange(m + 1) / m; ahead = (F['ftL'] - F['ftR'])[:, 2]; ahead = ahead / np.abs(ahead).max(); bob = F['pelvis'][:, 1] - F['pelvis'][:, 1].mean()
  S = F['uaR']; hand = S * [.35, .6, .5] + (S.mean(0) * [.65, .4, .5]) + V(*carry) + np.stack([-.02 * ahead, .03 * np.abs(ahead), swing * ahead], 1); late = np.roll(bob[:-1], 2); late = np.r_[late, late[0]]
  turn = yxz(haft[1] + .07 * ahead, -haft[0] + .10 * ahead * swing / .1 - 7 * late, haft[2] + .05 * ahead); at = hand - turn.apply(V(0, 0, place))
  c = dict(pick=(at, turn)); two_bones(F, Q, 'uaR', 'faR', UA, FA, hand, Q['chest'].apply(V(-.8, -.2, -.9)), -1); Q['haR'] = Q['faR']
  return dict(root=root, Q=Q, pick=c['pick'], foot=foot, stride=g['adv'], secs=m / FPS, far=dict(R=np.linalg.norm(hand - F['uaR'], axis=1)), pr=place), np.arange(m + 1) / FPS
def walk(data): return stride(data, 'Walk', '91_17', True, .062, (1, .24), (-.05, -.47, .13), (.16, -.10, .15), .44, .075, t0=3., t1=5.5, stand='all')
def run(data): return stride(data, 'Run', '77_10', True, .0, (.62, .06), (-.05, -.43, .17), (.30, -.16, .15), .44, .10, t0=4., t1=6., stand=(.4, 1.2))

ONCE = dict(Stand=stand, Pick_Post=pick_post, Strike=strike, Hit=hit, Death=death)
def all_moves(data):
  """name: what pose() gives, the moments of its frames, and where the hands are on the haft and how firmly (right, left)."""
  out = {}
  for name, f in (('Walk', walk), ('Run', run)): m, t = f(data); n = len(t); out[name] = (m, t, np.stack([np.full(n, m['pr']), np.full(n, -.12), np.ones(n), np.zeros(n)], 1))
  for name, f in ONCE.items(): c, t = f(); n = len(t); m = pose(c, n); left, right = c.get('let', (1, 1)); out[name] = (m, t, np.stack([np.broadcast_to(x, n) for x in (c['pr'], c['pl'], right, left)], 1))
  return out
