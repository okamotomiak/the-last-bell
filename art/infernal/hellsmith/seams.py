"""Triangles of the sculpt whose corners were taken from different pieces of the texture: gives each the piece its neighbours have."""
import numpy as np

def far(p, uv, f):
    """The most texture a triangle covers for its length."""
    return np.max([np.linalg.norm(uv[f[:, i]] - uv[f[:, j]], axis=1) / np.maximum(np.linalg.norm(p[f[:, i]] - p[f[:, j]], axis=1), 1e-5) for i, j in ((0, 1), (1, 2), (2, 0))], 0)

def mend(p, uv, f, *rest, picture=None):
    """Returns p, uv, f and the rest, with new corners for the mended triangles at the end."""
    r = far(p, uv, f); lim = 2.2 * np.median(r); size = 1024
    pos = np.unique(p.round(5), axis=0, return_inverse=True)[1].ravel(); good = r <= lim
    # pieces of the texture: corners joined by good triangles
    lab = np.arange(len(p))
    while True:
        m = lab[f[good]].min(1); new = lab.copy()
        for i in range(3): np.minimum.at(new, f[good][:, i], m)
        new = new[new]
        if (new == lab).all(): break
        lab = new
    mask = np.zeros((size, size), bool)
    for t in uv[f[good]] * size:                                    # what of the picture is really used
        lo = np.maximum(np.floor(t.min(0)).astype(int), 0); hi = np.minimum(np.ceil(t.max(0)).astype(int) + 1, size)
        x, y = np.meshgrid(np.arange(lo[0], hi[0]) + .5, np.arange(lo[1], hi[1]) + .5); a, b, c = t; d = (b[0]-a[0])*(c[1]-a[1]) - (c[0]-a[0])*(b[1]-a[1])
        if abs(d) < 1e-9: continue
        u = ((x-a[0])*(c[1]-a[1]) - (c[0]-a[0])*(y-a[1])) / d; v = ((b[0]-a[0])*(y-a[1]) - (x-a[0])*(b[1]-a[1])) / d
        mask[lo[1]:hi[1], lo[0]:hi[0]] |= (u > -.02) & (v > -.02) & (u + v < 1.02)
    if picture is not None:
        from PIL import Image
        shade = np.asarray(Image.open(picture).convert('L').resize((size // 4, size // 4)), float)
    tone = lambda z: 1. if picture is None else shade[tuple(np.clip((z[::-1] * size / 4).astype(int), 0, size // 4 - 1))] + 1
    has = {}                                                        # place -> piece -> texture point
    around = {}                                                     # place, piece -> good triangles there
    for i, t in enumerate(f):
        if good[i]:
            for v in t: has.setdefault(pos[v], {})[lab[v]] = uv[v]; around.setdefault((pos[v], lab[v]), []).append(i)
    todo = list(np.flatnonzero(~good)); add = []; out = f.copy(); n = len(p); whole = part = 0
    def spread(tri, piece, corner):
        """Where a corner would lie if a neighbour's piece went on."""
        best = None
        for v in tri:
            if pos[v] == pos[corner]: continue
            for i in around.get((pos[v], piece), ()):
                a, b, c = f[i]; e1, e2 = p[b]-p[a], p[c]-p[a]; q = p[corner]-p[a]; G = np.array([[e1@e1, e1@e2], [e1@e2, e2@e2]])
                if np.linalg.det(G) < 1e-14: continue
                s = np.linalg.solve(G, [q@e1, q@e2]); off = np.linalg.norm(q - s[0]*e1 - s[1]*e2) + .3*np.linalg.norm(p[corner]-(p[a]+p[b]+p[c])/3)
                if best is None or off < best[0]: best = (off, uv[a] + s[0]*(uv[b]-uv[a]) + s[1]*(uv[c]-uv[a]))
        return None if best is None else best[1]
    for i in todo:
        t = f[i]; pieces = {}
        for v in t:
            for k in has.get(pos[v], {}): pieces[k] = pieces.get(k, 0) + 1
        best = None
        for k, c in pieces.items():
            q = [has.get(pos[v], {}).get(k) for v in t]; known = [a for a in q if a is not None]; mid = np.mean(known, 0)
            for j in range(3):
                if q[j] is None:
                    e = spread(t, k, t[j]); e = mid if e is None else e
                    lit = tone(mid)
                    for g in np.linspace(1, 0, 13):                 # no further than the picture goes, nor into the dark between its pieces
                        z = mid + (e - mid) * g; a = np.clip((z * size).astype(int), 0, size - 1)
                        if mask[a[1], a[0]] and tone(mid + (z - mid) * .7) > .5 * lit: break
                    q[j] = z
            s = max(np.linalg.norm(q[a]-q[b]) / max(np.linalg.norm(p[t[a]]-p[t[b]]), 1e-4) for a, b in ((0, 1), (1, 2), (2, 0)))
            score = (3 - c) + (5 if s > lim * 1.6 else 0) + .1 * s / lim
            if best is None or score < best[0]: best = (score, q, c)
        if best is None: continue
        whole += best[2] == 3; part += best[2] < 3
        for j in range(3): add.append((t[j], best[1][j])); out[i, j] = n; n += 1
    src = np.array([a for a, _ in add]); new = np.array([b for _, b in add])
    # the same corner once
    P2 = np.r_[p, p[src]]; U2 = np.r_[uv, new]; R2 = [np.r_[a, a[src]] for a in rest]
    key = np.c_[pos[np.r_[np.arange(len(p)), src]], (U2 * 4096).round()].astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    use = np.unique(inv[out]); slot = np.full(len(first), -1); slot[use] = np.arange(len(use)); keep = first[use]
    print('seams:', len(todo), 'triangles mended,', whole, 'whole,', part, 'in part;', len(p), '->', len(keep), 'corners')
    return (P2[keep], U2[keep], slot[inv[out]], *[a[keep] for a in R2])
