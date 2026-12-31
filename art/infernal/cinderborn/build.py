"""The Cinderborn: the fitted mesh with a finer skeleton, and the clips that clips.mjs makes. See README.md."""
import json, subprocess, sys
from pathlib import Path
import numpy as np
here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent))
from kit import Model, ROOT

old = Model.old('cinderborn')
old.mend()  # triangles that show the wrong piece of the texture
p, at = old.p, dict(old.at)
ramp = lambda a, b, t: (lambda x: x * x * (3 - 2 * x))(np.clip((t - a) / (b - a), 0, 1))
sides = (-1, 1)
# The sculpt strides, so its ankles sit at different places in the two shoes. Both to the same place above the heel.
at['ankle-1'], at['ankle1'] = np.array([-.741, .155, .103]), np.array([.632, .155, .064])
# The match in his mouth, from the lips to where the sparks begin.
stem = np.array([(.12, 1.61, .385), (.232, 1.63, .445), (.287, 1.69, .495), (.342, 1.757, .55)])
at['fuse'] = stem[3]
new = {'cheek-1': ('head', (-.17, 1.61, .27)), 'cheek1': ('head', (.17, 1.61, .27)),
       'stem0': ('head', stem[0]), 'stem1': ('stem0', stem[1]), 'stem2': ('stem1', stem[2])}
palm = {}
for s in sides:
    hand = p[(old.w[:, old.names.index(f'wrist{s}')] > .9)]
    wrist = at[f'wrist{s}']
    arm = wrist - at[f'elbow{s}']; arm /= np.linalg.norm(arm)
    hand = hand[(hand - wrist) @ arm > .1]
    d = hand.mean(0) - wrist; d /= np.linalg.norm(d)
    n = np.linalg.svd(hand - hand.mean(0))[2][2]; n *= np.sign(n[2]); n -= d * (n @ d); n /= np.linalg.norm(n)
    palm[s] = (d, n)
    new[f'fingers{s}'] = (f'wrist{s}', wrist + d * .15)
hems = {'hemF': (0, .56, .42), 'hemB': (0, .56, -.5), 'hem-1': (-.62, .56, -.08), 'hem1': (.62, .56, -.08)}
new.update({k: ('base', v) for k, v in hems.items()})

m = Model('cinderborn', old.p, old.n, old.uv, old.idx)
parent = {**old.parent, 'fuse': 'head'}
todo = {**{k: (parent[k], at[k]) for k in old.names}, **new}
while todo:
    for k in [k for k, (up, _) in todo.items() if up is None or up in m.at]: m.joint(k, *todo.pop(k))
col = {k: i for i, k in enumerate(m.names)}
w = np.zeros((len(p), len(m.names)))
for i, k in enumerate(old.names): w[:, col[k]] += old.w[:, i]
def share(source, target, part):
    """Hands over part of what a joint holds of each corner to another."""
    move = w[:, col[source]] * part; w[:, col[source]] -= move; w[:, col[target]] += move
for s in sides:
    d, _ = palm[s]
    share(f'wrist{s}', f'fingers{s}', ramp(.09, .2, (p - at[f'wrist{s}']) @ d))
    far = np.linalg.norm((p - new[f'cheek{s}'][1]) / (1, 1, 1.15), axis=1)
    share('head', f'cheek{s}', .9 * (1 - ramp(.09, .23, far)))
# How far along the match a corner is, in lengths of it.
best, along = np.full(len(p), 9.), np.zeros(len(p))
for k in range(3):
    a, b = stem[k], stem[k + 1]; t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
    gap = np.linalg.norm(p - a - t[:, None] * (b - a), axis=1); near = gap < best; best[near] = gap[near]; along[near] = (k + t)[near]
beyond = (p - stem[3]) @ (stem[3] - stem[2]) > 0
held = w[:, col['fuse']].copy(); w[:, col['fuse']] = 0
tip = np.maximum(ramp(2.8, 3, along), beyond); w[:, col['fuse']] += held * tip
for k in range(3):
    here_, after = ramp(k - .25, k + .25, along) if k else 1, ramp(k + .75, k + 1.25, along) if k < 2 else 0
    w[:, col[f'stem{k}']] += held * (1 - tip) * (here_ - after)
# The ring the bell hangs by gives a little, so its strap does not tear.
share('bell', 'belly', .75 * ramp(.84, .97, p[:, 1]))
# The leather leaves round his hips, by the side they hang on.
out = np.hypot(p[:, 0], p[:, 2]); turn = np.arctan2(p[:, 0], p[:, 2]); loose = (1 - ramp(.3, .56, p[:, 1])) * ramp(.3, .5, out) * .85
facing = {'hemF': 0, 'hem1': np.pi / 2, 'hemB': np.pi, 'hem-1': -np.pi / 2}
base = w[:, col['base']].copy()
for k, a in facing.items():
    off = np.abs((turn - a + np.pi) % (2 * np.pi) - np.pi); part = base * loose * np.cos(np.clip(off, 0, np.pi / 2)) ** 2
    w[:, col[k]] += part; w[:, col['base']] -= part
m.w = w
(ROOT / 'build/infernal/cinderborn-rig.json').write_text(json.dumps({'joints': {k: [m.parent[k] or '', *m.at[k].tolist()] for k in m.names}, 'palm': {str(s): [v.tolist() for v in palm[s]] for s in sides}}))
if '--rest' not in sys.argv:
    baked = json.loads(subprocess.run(['node', str(here / 'clips.mjs')], check=True, capture_output=True, text=True).stdout)
    for name, (fps, tracks) in baked.items():
        m.clip(name, fps, {key: {what: np.reshape(v, (-1, 4 if what == 'q' else 3)) for what, v in t.items()} for key, t in tracks.items()})
# the triangles that skin.py painted, on their own pieces of the texture
s = np.load(here / 'skin.npz'); m.uv = m.uv * [1, s['scale']]; f = m.idx.reshape(-1, 3).astype(int); src = f[s['tri']].ravel()
key, first, inv = np.unique(np.c_[src, (s['uv'].reshape(-1, 2) * 16384).round()].astype(int), axis=0, return_index=True, return_inverse=True)
f[s['tri']] = len(m.p) + inv.reshape(-1, 3); m.uv = np.r_[m.uv, s['uv'].reshape(-1, 2)[first]].astype(np.float32); src = src[first]
m.p, m.n, m.w = (np.r_[a, a[src]] for a in (m.p, m.n, m.w))
keep, inv = np.unique(f, return_inverse=True); m.p, m.n, m.uv, m.w = (a[keep] for a in (m.p, m.n, m.uv, m.w)); m.idx = inv.ravel().astype(np.uint32)
m.save(ROOT / 'public/actors/cinderborn.glb')
