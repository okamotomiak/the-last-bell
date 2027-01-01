"""Mends the fitted sculpt's torn texture (../seams.py) and keeps it small for body.py: sculpt.py <unpacked sculpt.json> <seams dir> <texture>."""
import json, sys, numpy as np
from pathlib import Path
sys.path.insert(0, sys.argv[2])
from seams import mend
D = json.loads(Path(sys.argv[1]).read_text()); p, n, uv, f = (np.reshape(D[k], (-1, w)) for k, w in (('p', 3), ('n', 3), ('uv', 2), ('idx', 3)))
O = np.zeros((len(p), len(D['joints'])))
for b, w in zip(np.reshape(D['bones'], (-1, 4)).astype(int).T, np.reshape(D['blend'], (-1, 4)).T): np.add.at(O, (np.arange(len(p)), b), w)
p, uv, f, n, O = mend(p.astype(float), uv.astype(float), f.astype(int), n, O)
# On the wings some mended triangles still show leather or gold in the red skin: they borrow the picture of the nearest sound one.
from PIL import Image
from scipy.spatial import cKDTree
T = np.asarray(Image.open(sys.argv[3]).convert('RGB')) / 255.; size = np.array(T.shape[1::-1]); names = [j[0] for j in D['joints']]
dom = np.array(names)[O[f].sum(1).argmax(1)]; at = p[f].mean(1)
wing = np.flatnonzero(np.char.startswith(dom, 'tip') | np.char.startswith(dom, 'wing') & (at[:, 2] < .02) & ((at[:, 1] > 1) | (np.abs(at[:, 0]) > .55)) | (dom == 'chest') & (at[:, 2] < -.21) & (at[:, 1] > 1.15) & (at[:, 1] < 1.5))
def seen(q): i = np.clip((q*size).astype(int), 0, size-1); return T[i[..., 1], i[..., 0]]
col = np.stack([seen(np.einsum('i,nij->nj', k, uv[f[wing]])) for k in [(1/3, 1/3, 1/3)]+[tuple(np.roll((a, b, b), r)) for a, b in ((.7, .15), (.94, .03), (.04, .48)) for r in range(3)]], 1)
mid = p[f[wing]].mean(1); q = np.cross(p[f[wing, 1]]-p[f[wing, 0]], p[f[wing, 2]]-p[f[wing, 0]]); q /= np.linalg.norm(q, axis=1, keepdims=True)+1e-9; place = np.c_[mid, q*.05]
r, g, b = np.moveaxis(col, 2, 0); bad = (((r < .36) & (r < 2.1*g)) | (r < 1.45*g) | (b < .72*g)).any(1)  # leather, brass
good = np.flatnonzero(~bad); take = good[cKDTree(place[good]).query(place[bad])[1]]
new = f[wing[take]].copy(); n0 = len(p); at = f[wing[bad]].reshape(-1); print('wings:', bad.sum(), 'of', len(wing), 'triangles take a neighbour\'s picture')
# turn the borrowed triangle so that its corners lie as near as they can
best = np.argmin([np.linalg.norm(p[np.roll(new, r, 1)]-p[f[wing[bad]]], axis=2).sum(1) for r in range(3)], 0); new = np.stack([np.roll(t, r) for t, r in zip(new, best)])
p, n, O, uv = np.r_[p, p[at]], np.r_[n, n[at]], np.r_[O, O[at]], np.r_[uv, uv[new.reshape(-1)]]; f[wing[bad]] = n0+np.arange(len(at)).reshape(-1, 3)
use, inv = np.unique(np.c_[p.round(5), uv.round(5), n.round(3)], axis=0, return_index=True, return_inverse=True)[1:]; f = inv.ravel()[f]; p, n, O, uv = p[use], n[use], O[use], uv[use]
keep = np.zeros(len(p), bool); keep[f] = True; f = (np.cumsum(keep)-1)[f]; p, n, O, uv = p[keep], n[keep], O[keep], uv[keep]; print(len(p), 'corners')
np.savez_compressed(Path(__file__).with_name('sculpt.npz'), p=p.astype('f4'), n=n.astype('f4'), uv=uv.astype('f4'), f=f.astype('u2'), w=O.astype('f4'), names=[j[0] for j in D['joints']])
