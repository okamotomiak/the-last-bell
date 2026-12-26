"""python3 reference.py <eagle-animated.glb> <warg-animated.glb> <mounted-knight-animated.glb>
Takes out of two animals that were animated from film (a real eagle, and a running dog) what the griffin borrows: how the three parts of a wing
point through a clip, and how paws, back and head go through a stride. And from our knight on a warhorse, timed from film of a cavalry charge, how a rider
sits: every bone at a stand, at a walk and at a canter. Writes reference.json, which clips.py and knight.py read."""
import json, sys, numpy as np
from glbread import G
unit = lambda v: v / np.linalg.norm(v)
eagle, warg = G(sys.argv[1]), G(sys.argv[2]); out = {'wing': {}, 'gait': {}}
rest = eagle.pose(None, 0); at = lambda P, n: P[n][:3, 3]; R = lambda P, n: P[n][:3, :3] @ rest[n][:3, :3].T
def turn(v): return [float(-v[2]), float(v[1]), float(v[0])]  # it flies along x, the game's animals along z
for clip, n in dict(Flap=48, Soar=60, Dive=16, Land=126, TakeOff=87).items():
    d = eagle.dur(clip); rows = []
    for t in np.linspace(0, d, n + 1):
        P = eagle.pose(clip, t); b = unit(at(P, 'chest') - at(P, 'hips')); row = turn(b)
        # against its own body: the part, and which way its feathers trail
        a = np.arctan2(b[1], b[0]) - .1; c, s = np.cos(-a), np.sin(-a); lev = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
        for i, j in (('humerus_L', 'forearm_L'), ('forearm_L', 'hand_L'), ('hand_L', 'prim2_tip_L')): row += turn(lev @ unit(at(P, j) - at(P, i))) + turn(lev @ (R(P, i) @ np.array([-1., 0, 0])))
        rows.append([round(x, 4) for x in row])
    out['wing'][clip] = dict(seconds=round(float(d), 3), rows=rows)
r = warg.pose(None, 0); PAWS = dict(FL=('wrist_L', 'paw_L'), FR=('wrist_R', 'paw_R'), HL=('hock_L', 'hindpaw_L'), HR=('hock_R', 'hindpaw_R'))
for clip, strides in (('Walk', 2), ('Gallop', 4)):
    d = warg.dur(clip) / strides; T = np.linspace(0, d, 65)[:-1]; P = [warg.pose(clip, t) for t in T]; g = dict(seconds=round(float(d), 3), paws={}, back={})
    for k, (a, b) in PAWS.items():
        y = np.array([at(p, b)[1] for p in P]); z = np.array([at(p, b)[2] for p in P]); sh = np.array([unit(at(p, b) - at(p, a)) for p in P]); f = np.array([(p[b][:3, :3] @ r[b][:3, :3].T) @ np.array([0, 0, 1.]) for p in P])
        g['paws'][k] = dict(y=(y - y.min()).round(4).tolist(), z=(z - z.mean()).round(4).tolist(), shank=np.arctan2(sh[:, 2], -sh[:, 1]).round(4).tolist(), foot=np.arctan2(f[:, 1], f[:, 2]).round(4).tolist())
    for n in ('hips', 'loin', 'ribs', 'chest', 'neck1', 'neck2', 'head'):
        M = [p[n][:3, :3] @ r[n][:3, :3].T for p in P]; g['back'][n] = dict(pitch=[round(float(np.arctan2(m[1, 2], m[2, 2])), 4) for m in M], yaw=[round(float(np.arctan2(m[0, 2], m[2, 2])), 4) for m in M], roll=[round(float(np.arctan2(m[1, 0], m[0, 0])), 4) for m in M], y=[round(float(at(p, n)[1]), 4) for p in P], x=[round(float(at(p, n)[0]), 4) for p in P])
    out['gait'][clip] = g
knight = G(sys.argv[3]); r = knight.pose(None, 0); BONES = [n[6:] for n in r if n.startswith('Rider_') and n[6:] in 'pelvis spine chest neck head clavicle_L upperarm_L forearm_L hand_L fingers_L thigh_L shin_L foot_L toe_L skirtF_L skirtS_L skirtB_L clavicle_R upperarm_R forearm_R hand_R fingers_R thigh_R shin_R foot_R toe_R skirtF_R skirtS_R skirtB_R'.split()]; out['rider'] = dict(bones=BONES, clips={})
for clip, n in dict(Ride_Idle=60, Ride_Walk=32, Ride_Canter=24).items():
    d = knight.dur(clip); P = [knight.pose(clip, t) for t in np.linspace(0, d, n + 1)]; back = lambda p: p['body'][:3, 3] - r['body'][:3, 3]
    out['rider']['clips'][clip] = dict(seconds=round(float(d), 3), turn=[[np.round((p['Rider_' + b][:3, :3] @ r['Rider_' + b][:3, :3].T), 4).tolist() for b in BONES] for p in P], hips=[(p['Rider_pelvis'][:3, 3] - r['Rider_pelvis'][:3, 3] - back(p)).round(4).tolist() for p in P])
json.dump(out, open('reference.json', 'w'), separators=(',', ':')); print({k: len(v['rows']) for k, v in out['wing'].items()})
