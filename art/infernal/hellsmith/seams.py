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

def smear(p, uv, f):
    """How much each triangle squeezes its texture, against the usual: 1 is right, 0 is one line of the picture drawn out."""
    e1, e2 = p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]; l = np.maximum(np.linalg.norm(e1, axis=1), 1e-9); x = (e1 * e2).sum(1) / l; y = np.maximum(np.linalg.norm(np.cross(e1, e2), axis=1) / l, 1e-9)
    a = (uv[f[:, 1]] - uv[f[:, 0]]) / l[:, None]; b = (uv[f[:, 2]] - uv[f[:, 0]] - a * x[:, None]) / y[:, None]; s = np.linalg.svd(np.stack([a, b], -1), compute_uv=False)
    m = np.median(np.sqrt(s[:, 0] * s[:, 1])); return s[:, 1] / m, s[:, 0] / m

def unsmear(p, uv, f, *rest, picture, rough=52., rounds=3):
    """Triangles with drawn out texture, or one that does not go with what lies beside it, are given the picture of a neighbour: carried on over the
    edge between them, or mirrored at it where the picture ends there. Of all neighbours the one is taken that meets the others best."""
    from PIL import Image
    im = np.asarray(Image.open(picture).convert('RGB'), float); size = im.shape[0]; lo, hi = smear(p, uv, f); sound = (lo > .4) & (hi < 2.4)
    pos = np.unique(p.round(5), axis=0, return_inverse=True)[1].ravel(); T = uv[f].copy(); g = pos[f]; q = p[f]; area = np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1) / 2
    from PIL import ImageDraw
    cover = Image.new('L', (size, size)); dr = ImageDraw.Draw(cover)
    for t in T[sound] * size: dr.polygon([tuple(z) for z in t], fill=255)
    cover = np.asarray(cover) > 0
    beside = {}
    for i, t in enumerate(g):
        for j in range(3): beside.setdefault(tuple(sorted((t[j], t[(j + 1) % 3]))), []).append((i, j))
    def look(z): k = np.clip((np.asarray(z) * size).astype(int), 0, size - 1); return im[k[..., 1], k[..., 0]], cover[k[..., 1], k[..., 0]]
    def rim(t, i, j, k):
        """Colours of triangle i just inside its edge j, from corner k on."""
        a, b, c = t[j], t[(j + 1) % 3], t[(j + 2) % 3]; a, b = (a, b) if g[i][j] == k else (b, a); return look(np.stack([(a * (1 - s) + b * s) * .88 + c * .12 for s in (.2, .4, .6, .8)]))[0]
    def others(i):
        for j in range(3):
            for o, oj in beside[tuple(sorted((g[i][j], g[i][(j + 1) % 3])))]:
                if o != i and len(beside[tuple(sorted((g[i][j], g[i][(j + 1) % 3])))]) == 2: yield j, o, oj
    def clash(t, i, ok):
        s = n = 0.
        for j, o, oj in others(i):
            if ok[o]: w = np.linalg.norm(q[i][j] - q[i][(j + 1) % 3]); s += w * np.abs(rim(t, i, j, g[i][j]) - rim(T[o], o, oj, g[i][j])).mean(); n += w
        return s / n if n else 0.
    ok = sound.copy(); worst = np.array([clash(T[i], i, sound) if sound[i] else 99 for i in range(len(f))])
    # of two that clash the smaller one gives way
    for i in np.flatnonzero(sound & (worst > rough)):
        big = [area[o] for _, o, _ in others(i) if sound[o]]
        if len(big) > 1 and area[i] < 3 * np.median(big): ok[i] = False
    todo = list(np.flatnonzero(~ok)); first = len(todo); better = 0
    for _ in range(rounds * 8):
        if not todo: break
        ready = sorted((-sum(ok[o] for _, o, _ in others(i)), -area[i], i) for i in todo if any(ok[o] for _, o, _ in others(i)))
        if not ready: break
        left = set(todo)
        for n_, _, i in ready[:max(20, len(ready) // 3)]:
            now = clash(T[i], i, ok) * (1. if not sound[i] else .5) + (25 if not sound[i] else 0); best = (now, T[i])
            for j, o, oj in others(i):
                if not ok[o]: continue
                k0, k1 = g[i][j], g[i][(j + 1) % 3]; jo = (oj, (oj + 1) % 3) if g[o][oj] == k0 else ((oj + 1) % 3, oj); c = 3 - sum(jo); A, B, C = q[o][jo[0]], q[o][jo[1]], q[o][c]; a, b, cu = T[o][jo[0]], T[o][jo[1]], T[o][c]
                e = B - A; L = np.linalg.norm(e); u = e / max(L, 1e-9); co = (C - A) @ u, np.linalg.norm(C - A - ((C - A) @ u) * u); D = q[i][(j + 2) % 3] - A; d = D @ u, np.linalg.norm(D - (D @ u) * u)
                if co[1] < 1e-6 or L < 1e-6: continue
                along = (b - a) / L; up = (cu - a - along * co[0]) / co[1]
                for side in (-1, 1):
                    for part in (1., .7):
                        z = a + along * d[0] + up * d[1] * side * part; t = np.empty((3, 2)); t[j] = a; t[(j + 1) % 3] = b; t[(j + 2) % 3] = z
                        inside = np.mean([look(t.T @ w)[1] for w in ((1/3, 1/3, 1/3), (.1, .1, .8), (.8, .1, .1), (.1, .8, .1), (.45, .1, .45), (.1, .45, .45))]); s = clash(t, i, ok) + 160 * (1 - inside) + (3 if part < 1 else 0) + (2 if side > 0 else 0)
                        if s < best[0]: best = (s, t)
            better += best[1] is not T[i]; T[i] = best[1]; ok[i] = True; left.discard(i)
        todo = [i for i in todo if i in left]
    print('smears:', first, 'triangles looked at,', better, 'given the picture beside them')
    key = np.c_[f.ravel(), (T.reshape(-1, 2) * 8192).round()].astype(np.int64); _, one, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); src = f.ravel()[one]
    return (p[src], T.reshape(-1, 2)[one], inv.reshape(-1, 3), *[a[src] for a in rest])
