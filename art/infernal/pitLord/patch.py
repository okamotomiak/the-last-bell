"""Paints new pieces of texture for the triangles that seams.py could only mend in part: each group is laid flat with what surrounds it, and the gap is filled from there.
patch.py <unpacked sculpt.json> <seams dir> <texture in> <texture out>, after sculpt.py."""
import json, sys
from pathlib import Path
import cv2, numpy as np
from PIL import Image
sys.path.insert(0, sys.argv[2])
from seams import far
HERE = Path(__file__).resolve().parent; RES, PAD, HALF = 400, 3, 5
D = json.loads(Path(sys.argv[1]).read_text()); p0, uv0, f0 = (np.reshape(D[k], (-1, w)) for k, w in (('p', 3), ('uv', 2), ('idx', 3)))
r = far(p0.astype(float), uv0.astype(float), f0.astype(int)); torn = r > 2.2*np.median(r)
Q = dict(np.load(HERE/'sculpt.npz')); p, uv, f, n, w = (Q[k].astype(t) for k, t in (('p', float), ('uv', float), ('f', int), ('n', float), ('w', float))); names = list(Q['names'])
T = np.asarray(Image.open(sys.argv[3]).convert('RGB')).astype(np.float32); H, W = T.shape[:2]
G = np.unique(p.round(5), axis=0, return_inverse=True)[1].ravel()[f]; mid = p[f].mean(1)
def look(img, q): return cv2.remap(img, (q[..., 0]*W-.5).astype(np.float32), (q[..., 1]*H-.5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
E = {}
for t in range(len(f)):
    for a, b in ((0, 1), (1, 2), (2, 0)): E.setdefault((min(G[t, a], G[t, b]), max(G[t, a], G[t, b])), []).append((t, a, b))
near = [[] for _ in f]; step = np.zeros(len(f)); k = np.linspace(.1, .9, 9)[:, None]
for e, l in E.items():
    if len(l) != 2: continue
    near[l[0][0]].append(l[1][0]); near[l[1][0]].append(l[0][0]); c = []
    for t, a, b in l:
        A, B = (a, b) if G[t, a] == e[0] else (b, a); q = uv[f[t, A]]*(1-k)+uv[f[t, B]]*k; c.append(look(T, (q+(uv[f[t]].mean(0)-q)*.08)[None])[0])
    v = np.abs(c[0]-c[1]).max(1).mean()
    for t in (l[0][0], l[1][0]): step[t] = max(step[t], v)
dom = np.array(names)[w[f].sum(1).argmax(1)]
keep = np.char.startswith(dom, 'wing') & ((mid[:, 1] > 1) | (np.abs(mid[:, 0]) > .55)) | np.char.startswith(dom, 'tip') | (dom == 'head') | (dom == 'wrist-1')
torn &= ~keep
fn = np.cross(p[f[:, 1]]-p[f[:, 0]], p[f[:, 2]]-p[f[:, 0]]); ar = np.linalg.norm(fn, axis=1)/2; fn /= np.linalg.norm(fn, axis=1, keepdims=True)+1e-12
B4 = np.array([(1/3, 1/3, 1/3), (.8, .1, .1), (.1, .8, .1), (.1, .1, .8), (.45, .45, .1), (.1, .45, .45), (.45, .1, .45)])
def brassy(c): return np.clip(c[..., 1]-c[..., 2]*1.25, 0, 40)/40*(c[..., 0] > 90)
tone_brass = brassy(look(T, np.einsum('kc,tcd->tkd', B4, uv[f]))).max(1)
# groups that show: torn triangles side by side, one of them standing out against a neighbour
todo = np.zeros(len(f), bool); seen = np.zeros(len(f), bool)
for s in np.flatnonzero(torn):
    if seen[s]: continue
    g = [s]; seen[s] = True
    for t in g:
        for o in near[t]:
            if torn[o] and not seen[o]: seen[o] = True; g.append(o)
    if step[g].max() > 18: todo[g] = True
# Of the scroll on the lowest plate behind only scraps are left: they go, and the plate is plain there
def scroll(q): return (q[..., 1] > .592+.66*np.abs(q[..., 0])) & (q[..., 1] < np.minimum(.82, .672+.95*np.abs(q[..., 0]))) & (np.abs(q[..., 0]) < .27) & (q[..., 2] < -.12)
part = ~todo & (fn[:, 2] < -.3) & (tone_brass > .02) & scroll(np.einsum('kc,tcd->tkd', B4, p[f])).any(1); part[[np.linalg.norm(mid-q, axis=1).argmin() for q in ((.168, .87, -.11), (.195, .82, -.12))]] = True; todo |= part
print('torn', torn.sum(), 'to paint', todo.sum(), 'area', ar[todo].sum())

# cloth or leather and brass: the sound triangles say it by their colour, the torn ones take it from the nearest along the surface, going round creases rather than over them
import heapq
b3 = np.array([(1/3, 1/3, 1/3), (.6, .2, .2), (.2, .6, .2), (.2, .2, .6)]); tone = look(T, np.einsum('kc,tcd->tkd', b3, uv[f])).mean(1)
red = lambda c: (c[..., 0] > 2.3*c[..., 1]) & (c[..., 2] > .7*c[..., 1])
cloth = red(tone).astype(int); SLIVERS = json.loads((HERE/'cloth.json').read_text()); far_ = np.where(todo, np.inf, 0.); heap = [(0., t) for t in np.flatnonzero(~todo)]; heapq.heapify(heap)
while heap:
    d, t = heapq.heappop(heap)
    if d > far_[t]: continue
    for o in near[t]:
        if not todo[o]: continue
        e = d+np.linalg.norm(mid[o]-mid[t])*(1+25*(1-np.clip(fn[o]@fn[t], -1, 1)))
        if e < far_[o]: far_[o] = e; cloth[o] = cloth[t]; heapq.heappush(heap, (e, o))
for q in SLIVERS: cloth[np.linalg.norm(mid-q, axis=1).argmin()] = 1  # thin folds right below the plate that would be taken for leather

def raster(tri2, size):
    """Pixel to barycentric for one triangle."""
    a, b, c = tri2; lo = np.maximum(np.floor(tri2.min(0)-1).astype(int), 0); hi = np.minimum(np.ceil(tri2.max(0)+1).astype(int), size[::-1])
    if (hi <= lo).any(): return None
    X, Y = np.meshgrid(np.arange(lo[0], hi[0])+.5, np.arange(lo[1], hi[1])+.5); d = (b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
    if abs(d) < 1e-6: return None
    u = ((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/d; v = ((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/d; return slice(lo[1], hi[1]), slice(lo[0], hi[0]), u, v

def fill(img, known, gap, soft=0):
    """Exemplar filling: from the border of the gap inwards, strongest lines first, each time the best matching piece of what is known."""
    img = img.copy(); known = known.copy(); src = known.copy(); S = 2*HALF+1; conf = known.astype(np.float32)
    whole = cv2.erode(src.astype(np.uint8), np.ones((S, S), np.uint8), borderValue=0).astype(bool)
    if whole.sum() < 30:  # hardly anything around it
        return cv2.inpaint(np.clip(img, 0, 255).astype(np.uint8), (gap & ~known).astype(np.uint8), 5, cv2.INPAINT_TELEA).astype(np.float32)
    lab = lambda a: cv2.cvtColor(np.clip(a, 0, 255).astype(np.uint8), cv2.COLOR_RGB2LAB).astype(np.float32); base = lab(img); ys, xs = np.nonzero(whole)
    yy, xx = np.mgrid[:img.shape[0], :img.shape[1]]; fy, fx = yy.copy(), xx.copy(); used = np.zeros(known.shape, np.float32)
    R, Gr, B = np.moveaxis(img, 2, 0); brass = (np.clip(Gr*1.0-B*1.25, 0, 40)/40*(R > 90) if not soft else ((R < 2.1*Gr) | (R < 40))*1.).astype(np.float32)*known
    while (gap & ~known).any():
        open_ = gap & ~known; edge = open_ & (cv2.dilate(known.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0)
        if not edge.any(): break
        grey = base[..., 0]*known; gx, gy = cv2.Sobel(grey, cv2.CV_32F, 1, 0), cv2.Sobel(grey, cv2.CV_32F, 0, 1); inner = cv2.erode(known.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
        mag = np.where(inner, np.hypot(gx, gy), 0); C = cv2.blur(conf, (S, S)); strong = cv2.dilate(mag, np.ones((5, 5), np.uint8))
        ey, ex = np.nonzero(edge); j = np.argmax(C[ey, ex]*(1+strong[ey, ex]/60)*(C[ey, ex] > .0)); cy, cx = ey[j], ex[j]
        y0, y1, x0, x1 = cy-HALF, cy+HALF+1, cx-HALF, cx+HALF+1; py0, py1, px0, px1 = max(y0, 0), min(y1, img.shape[0]), max(x0, 0), min(x1, img.shape[1])
        m = np.zeros((S, S), np.float32); t = np.zeros((S, S, 3), np.float32); sl = (slice(py0-y0, py1-y0), slice(px0-x0, px1-x0)); m[sl] = known[py0:py1, px0:px1]; t[sl] = base[py0:py1, px0:px1]
        cost = cv2.matchTemplate(base, t, cv2.TM_SQDIFF, mask=np.repeat(m[..., None], 3, 2)); ok = whole[HALF:-HALF, HALF:-HALF]
        dist = (np.arange(cost.shape[0])[:, None]+HALF-cy)**2+(np.arange(cost.shape[1])[None]+HALF-cx)**2; odd = cv2.matchTemplate(brass, 1-m, cv2.TM_CCORR)/max(1, (1-m).sum()); has = (brass[py0:py1, px0:px1]*m[sl]).sum()/m.sum()
        cost = np.where(ok, cost/m.sum()+.02*np.sqrt(dist)+(1500 if soft else 900)*odd*max(0, 1-4*has*(not soft))+60*used[HALF:-HALF, HALF:-HALF], np.inf); by, bx = np.unravel_index(np.argmin(cost), cost.shape); by += HALF; bx += HALF
        oy, ox = np.nonzero(open_[py0:py1, px0:px1]); oy += py0; ox += px0; sy, sx = oy-cy+by, ox-cx+bx
        img[oy, ox] = img[sy, sx]; base[oy, ox] = base[sy, sx]; brass[oy, ox] = brass[sy, sx]; fy[oy, ox] = fy[sy, sx]; fx[oy, ox] = fx[sy, sx]; used[max(0, by-3):by+4, max(0, bx-3):bx+4] += 1; conf[oy, ox] = C[cy, cx]*.95; known[oy, ox] = True
    return blend(img, src, known & ~src, fy, fx)

def blend(img, src, new, fy, fx):
    """Joins the pieces: keeps the detail within each and spreads the steps between them."""
    N = int(new.sum()); 
    if not N: return img
    at = np.full(new.shape, -1); at[new] = np.arange(N); ys, xs = np.nonzero(new); I, J, V = [], [], []; rhs = np.zeros((N, 3)); diag = np.zeros(N); h, wd = new.shape; org = img.copy()
    for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0)):
        y2, x2 = ys+dy, xs+dx; ok = (y2 >= 0) & (y2 < h) & (x2 >= 0) & (x2 < wd); ok[ok] &= (new | src)[y2[ok], x2[ok]]; i = np.flatnonzero(ok); a, b, c, d = ys[i], xs[i], y2[i], x2[i]
        def grad(sy, sx):  # the step the source had here, where it has both pixels
            ty, tx = sy+dy, sx+dx; good = (ty >= 0) & (ty < h) & (tx >= 0) & (tx < wd); ty, tx = np.clip(ty, 0, h-1), np.clip(tx, 0, wd-1); good &= src[ty, tx] & src[sy, sx]; return org[sy, sx]-org[ty, tx], good
        g1, k1 = grad(fy[a, b], fx[a, b]); g2, k2 = grad(np.clip(fy[c, d]-dy, 0, h-1), np.clip(fx[c, d]-dx, 0, wd-1))
        cnt = k1.astype(float)+k2; g = np.where(cnt[:, None] > 0, (g1*k1[:, None]+g2*k2[:, None])/np.maximum(cnt, 1)[:, None], 0); rhs[i] += g; diag[i] += 1; fixed = ~new[c, d]; rhs[i[fixed]] += org[c, d][fixed]
        I.append(i[~fixed]); J.append(at[c, d][~fixed]); V.append(-np.ones((~fixed).sum()))
    from scipy.sparse import coo_matrix, diags
    from scipy.sparse.linalg import splu
    A = coo_matrix((np.concatenate(V), (np.concatenate(I), np.concatenate(J))), (N, N)).tocsc()+diags(diag+.004).tocsc(); img[new] = np.clip(splu(A).solve(rhs+.004*org[new]), 0, 255); return img

def swatch(c):
    """A clean piece of cloth or leather to start from where hardly anything sound is near."""
    best = None; S = 56; q = T if c else T
    good = (red(T) & (T[..., 0] > 95) & (T[..., 0] < 175) if c else (np.abs(T-[98, 74, 68]).max(2) < 26)).astype(np.float32); m = cv2.boxFilter(good, -1, (S, S)); m[:S] = m[-S:] = 0; m[:, :S] = m[:, -S:] = 0
    y, x = np.unravel_index(np.argmax(m), m.shape); print('swatch', c, (x, y), m.max().round(2)); return T[y-S//2:y+S//2, x-S//2:x+S//2]
SW = {0: swatch(0), 1: swatch(1)}
charts = []; left = todo.copy(); painted = {}   # triangle -> (chart, corners in it)
from collections import deque
queue = deque((s, 0) for s in np.argsort(-ar*todo) if todo[s])
while queue:
    s, tries = queue.popleft()
    if not left[s]: continue
    g = [s]; left[s] = False; axis = fn[s]
    for t in g:
        for o in near[t]:
            if left[o] and cloth[o] == cloth[s] and fn[o]@axis > .45 and np.linalg.norm(mid[o]-mid[s]) < .22: left[o] = False; g.append(o)
    axis = (fn[g]*ar[g, None]).sum(0); axis /= np.linalg.norm(axis); up = np.array([0, 1, 0]) if abs(axis[1]) < .9 else np.array([0, 0, 1]); ex = np.cross(up, axis); ex /= np.linalg.norm(ex); ey = -np.cross(axis, ex)
    ring = set(g); front = list(g); around = []
    for _ in range(9):
        nxt = []
        for t in front:
            for o in near[t]:
                if o not in ring and cloth[o] == cloth[s] and fn[o]@axis > .2 and np.linalg.norm(mid[o]-mid[g], axis=1).min() < .13: ring.add(o); nxt.append(o); around.append(o)
        front = nxt
    P2 = lambda t: np.stack([p[f[t]]@ex, p[f[t]]@ey], 1)*RES
    allq = np.concatenate([P2(t) for t in g+around]); lo = np.floor(allq.min(0))-PAD; size = tuple((np.ceil(allq.max(0))-lo+PAD).astype(int)[::-1])
    img = np.zeros(size+(3,), np.float32); known = np.zeros(size, bool); gap = np.zeros(size, bool); depth = np.full(size, -1e9); own = np.zeros(size, bool)
    for t in around:
        if left[t]: continue
        q = P2(t)-lo; R = raster(q, size)
        if R is None: continue
        a, b, u, v = R; inside = (u > -.03) & (v > -.03) & (u+v < 1.03); z = (p[f[t]]@axis); zz = z[0]+u*(z[1]-z[0])+v*(z[2]-z[0]); inside &= zz > depth[a, b]
        if t in painted: c, cq = painted[t]; pt = cq[0]+u[..., None]*(cq[1]-cq[0])+v[..., None]*(cq[2]-cq[0]); col = cv2.remap(charts[c][0], (pt[..., 0]-.5).astype(np.float32), (pt[..., 1]-.5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        else: q3 = uv[f[t]]; col = look(T, q3[0]+u[..., None]*(q3[1]-q3[0])+v[..., None]*(q3[2]-q3[0]))
        img[a, b][inside] = col[inside]; known[a, b] |= inside; depth[a, b][inside] = zz[inside]
    for t in g:
        R = raster(P2(t)-lo, size)
        if R is None: continue
        a, b, u, v = R; gap[a, b] |= (u > -.001) & (v > -.001) & (u+v < 1.001)
    for t in g:
        if not part[t]: continue
        R = raster(P2(t)-lo, size)
        if R is None: continue
        a, b, u, v = R; q3 = uv[f[t]]; P3 = p[f[t]]; col = look(T, q3[0]+u[..., None]*(q3[1]-q3[0])+v[..., None]*(q3[2]-q3[0])); at3 = P3[0]+u[..., None]*(P3[1]-P3[0])+v[..., None]*(P3[2]-P3[0])
        out = cv2.dilate((brassy(col) > .08).astype(np.uint8), np.ones((7, 7), np.uint8)) > 0; inside = (u > -.001) & (v > -.001) & (u+v < 1.001); fine = inside & ~(out & scroll(at3)); img[a, b][fine] = col[fine]; own[a, b] |= fine; known[a, b] &= ~(inside & ~fine)
    known &= ~gap | own
    rim = (cv2.dilate(gap.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0) & ~gap; share = known[rim].mean() if rim.any() else 0
    if share < (.3, .12, .04, 0)[min(tries, 3)]:  # little sound beside it yet: after the others
        for t in g: left[t] = True
        queue.append((s, tries+1)); continue
    known0 = known; gap0 = gap; wide = gap | (cv2.dilate(gap.astype(np.uint8), np.ones((2*PAD+1,)*2, np.uint8)) > 0) & ~known
    w0 = size[1]; sw = SW[cloth[s]]
    if known.sum() < 1500 or share < .15:  # the swatch stands beside it, and a corner of it in the middle if there is nothing at all
        h = max(size[0], len(sw)); I2 = np.zeros((h, w0+len(sw)+2, 3), np.float32); K2 = np.zeros(I2.shape[:2], bool); W2 = K2.copy(); I2[:size[0], :w0] = img; K2[:size[0], :w0] = known; W2[:size[0], :w0] = wide; I2[:len(sw), w0+2:] = sw; K2[:len(sw), w0+2:] = True
        if not cv2.dilate(known.astype(np.uint8), np.ones((3, 3), np.uint8))[wide].any(): gy, gx = np.nonzero(wide); c = len(gy)//2; I2[gy[c], gx[c]] = sw[28, 28]; K2[gy[c], gx[c]] = True
        img = fill(I2, K2, W2, cloth[s])[:size[0], :w0]
    else: img = fill(img, known, wide, cloth[s])
    ys, xs = np.nonzero(cv2.dilate(gap.astype(np.uint8), np.ones((2*PAD+1,)*2, np.uint8))); a0, b0 = ys.min(), xs.min(); cut = img[a0:ys.max()+1, b0:xs.max()+1]
    for t in g: painted[t] = (len(charts), P2(t)-lo-[b0, a0])
    charts.append([cut])
# a strip under the picture for the new pieces
x = y = row = 0; at = []
for i in sorted(range(len(charts)), key=lambda i: -charts[i][0].shape[0]):
    h, wd = charts[i][0].shape[:2]
    if x+wd > W: x = 0; y += row; row = 0
    at.append((i, x, y)); x += wd; row = max(row, h)
high = -(-(y+row)//64)*64; new = np.zeros((H+high, W, 3), np.float32); new[:H] = T; place = {}
for i, a, b in at: h, wd = charts[i][0].shape[:2]; new[H+b:H+b+h, a:a+wd] = charts[i][0]; place[i] = (a, H+b)
uv[:, 1] *= H/(H+high); add = []; src = []; F = f.copy(); m = len(p)
for t, (c, q) in painted.items():
    for j in range(3): src.append(f[t, j]); add.append((q[j]+place[c])/[W, H+high]); F[t, j] = m; m += 1
p, n, w, uv = np.r_[p, p[src]], np.r_[n, n[src]], np.r_[w, w[src]], np.r_[uv, add]
use, inv = np.unique(np.c_[p.round(5), uv.round(5), n.round(3)], axis=0, return_index=True, return_inverse=True)[1:]; F = inv.ravel()[F]; p, n, w, uv = p[use], n[use], w[use], uv[use]
live = np.zeros(len(p), bool); live[F] = True; F = (np.cumsum(live)-1)[F]
np.savez_compressed(HERE/'sculpt.npz', p=p[live].astype('f4'), n=n[live].astype('f4'), uv=uv[live].astype('f4'), f=F.astype('u2'), w=w[live].astype('f4'), names=names)
Image.fromarray(np.clip(new, 0, 255).astype(np.uint8)).save(sys.argv[4], quality=90, method=6)
print(len(charts), 'pieces, picture', new.shape[1], 'x', new.shape[0], live.sum(), 'corners')
