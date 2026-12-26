# Shapes for the volley cart. Metres, +y up, +z the way it shoots. Every piece keeps its own grain coordinates for the bake.
import numpy as np
from math import pi, sin, cos, atan2, hypot
rng = np.random.default_rng(7)
WOOD, IRON, ROPE, PALE, HIDE, CLOTH = 0, 1, 2, 3, 4, 5
OAK, DARK, RED, END = (.365,.262,.168), (.25,.175,.105), (.262,.144,.080), (.46,.32,.18)
def unit(v): v = np.asarray(v, float); return v / (np.linalg.norm(v) or 1)
class Geo:
    """points, polygons, and per point: grain position (z along the grain), grain axis, kind, colour"""
    def __init__(s, V, F, G, A, kind, col, smooth=False):
        s.V, s.F, s.G, s.A = np.asarray(V, float), F, np.asarray(G, float), np.asarray(A, float)
        n = len(s.V); s.K = np.full(n, kind); s.C = np.tile(np.asarray(col, float), (n, 1))
    def moved(s, M):
        g = Geo.__new__(Geo); R = M[:3, :3]; g.V = s.V @ R.T + M[:3, 3]; g.A = s.A @ R.T; g.F = s.F if np.linalg.det(R) > 0 else [f[::-1] for f in s.F]; g.G, g.K, g.C = s.G, s.K, s.C; return g
def join(gs):
    g = Geo.__new__(Geo); n = 0; g.F = []
    for a in gs: g.F += [[i + n for i in f] for f in a.F]; n += len(a.V)
    for k in 'VGAKC': setattr(g, k, np.concatenate([getattr(a, k) for a in gs]))
    return g
def tone(col, by=.10): return np.asarray(col) * (1 + by * (rng.random() * 2 - 1)) * (1 + .03 * (rng.random(3) - .5))
def off(): return rng.random(3) * 9
def rrect(w, h, r, k):
    """rounded rectangle, k points a corner"""
    r = min(r, w * .49, h * .49); out = []
    for cx, cy, a0 in ((1, 1, 0), (-1, 1, pi/2), (-1, -1, pi), (1, -1, 3*pi/2)):
        for i in range(k):
            a = a0 + (pi/2) * (i / (k - 1) if k > 1 else .5); out.append((cx * (w/2 - r) + r * cos(a), cy * (h/2 - r) + r * sin(a)))
    return np.array(out)
def loft(rings, G, A, kind, col, caps=True):
    m, n = len(rings), len(rings[0]); V = np.concatenate(rings); F = []
    for i in range(m - 1):
        for j in range(n): a, b = i*n + j, i*n + (j+1) % n; F.append([a, b, b + n, a + n])
    if caps: F.append(list(range(n))[::-1]); F.append([(m-1)*n + j for j in range(n)])
    return Geo(V, F, G, A, kind, col)
def frame(d, up=(0, 1, 0)):
    d = unit(d); up = np.asarray(up, float)
    if abs(d @ unit(up)) > .98: up = np.array([0, 0, 1.]) if abs(d[2]) < .9 else np.array([1., 0, 0])
    s = unit(np.cross(up, d)); return s, np.cross(d, s), d
def beam(p0, p1, w, h, col=OAK, kind=WOOD, up=(0, 1, 0), bev=.012, k=2, seg=1, rough=.0015, taper=1., cut=None):
    """squared timber from p0 to p1, w wide and h tall, worn a little uneven"""
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float); s, u, d = frame(p1 - p0, up); L = np.linalg.norm(p1 - p0)
    zs = [(0, .0), (min(bev, L*.2), 1)] + [(L * i / seg, 1) for i in range(1, seg)] + [(L - min(bev, L*.2), 1), (L, 0)]; o = off(); rings, G = [], []
    for z, full in zs:
        t = z / L; f = 1 + (taper - 1) * t; r = rrect(w*f, h*f, bev, k)
        if not full: r = r * [1 - 1.6*bev/(w*f), 1 - 1.6*bev/(h*f)]
        r = r + rough * (rng.random((len(r), 2)) - .5) * 2 * (1 if 0 < t < 1 else .5); rings.append(p0 + d*z + r[:, :1]*s + r[:, 1:]*u); G.append(np.c_[r, np.full(len(r), z)] + o)
    return loft(rings, np.concatenate(G), np.tile(d, (len(rings)*len(rings[0]), 1)), kind, tone(col) if kind == WOOD else col)
def spine(P, secs, col, kind=WOOD, up=(0, 1, 0), caps=True):
    """sections (list of 2D rings) along points P"""
    P = np.asarray(P, float); T = np.gradient(P, axis=0); o = off(); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; rings, G, A = [], [], []
    for p, t, r, z in zip(P, T, secs, L):
        s, u, d = frame(t, up); rings.append(p + r[:, :1]*s + r[:, 1:]*u); G.append(np.c_[r, np.full(len(r), z)] + o); A.append(np.tile(d, (len(r), 1)))
    return loft(rings, np.concatenate(G), np.concatenate(A), kind, col, caps)
def circle(r, n, ph=0): a = np.arange(n) * 2*pi/n + ph; return np.c_[r*np.cos(a), r*np.sin(a)]
def rod(p0, p1, r, n=8, col=(.12,.115,.115), kind=IRON, r1=None):
    r1 = r if r1 is None else r1; p0, p1 = np.asarray(p0, float), np.asarray(p1, float); L = np.linalg.norm(p1-p0); e = min(r*.3, L*.2)/L; q = lambda t: p0 + (p1-p0)*t
    return spine([q(0), q(e), q(1-e), q(1)], [circle(r*.75, n), circle(r, n), circle(r1, n), circle(r1*.75, n)], tone(col) if kind == WOOD else col, kind)
def tube(P, r, n=6, col=(.12,.115,.115), kind=IRON, flat=1., up=(0,1,0), taper=None):
    secs = [circle(r, n) * [1, flat] * (1 if taper is None else taper[i]) for i in range(len(P))]; return spine(P, secs, col, kind, up)
def rope(P, r, n=7, col=(.33,.25,.145)):
    """a cord: grain x is the angle around it, z the length, so that the strands can be drawn in the bake"""
    P = np.asarray(P, float); T = np.gradient(P, axis=0); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; V, G, A, F = [], [], [], []
    s, u, d = frame(T[0])
    for i, (p, t) in enumerate(zip(P, T)):
        d = unit(t); s = unit(s - d*(s @ d)); u = np.cross(d, s)
        for j in range(n + 1): a = 2*pi*j/n; V.append(p + r*(cos(a)*s + sin(a)*u)); G.append((a, r, L[i])); A.append(d)
    m = n + 1
    for i in range(len(P) - 1):
        for j in range(n): a = i*m + j; F.append([a, a+1, a+1+m, a+m])
    F.append(list(range(n))[::-1]); F.append([(len(P)-1)*m + j for j in range(n)]); return Geo(V, F, G, A, ROPE, col)
def lathe(prof, n, col, kind=WOOD, along='x', closed=False, turned=False):
    """profile of (across, radius) spun about the x axis. The grain runs round, or along the axle when `turned`."""
    prof = np.asarray(prof, float); m = len(prof); V, G, A, F = [], [], [], []; o = off(); wrap = 0 if turned else 1; N = n + wrap
    for j in range(N):
        a = 2*pi*j/n
        for x, r in prof: V.append((x, r*cos(a), r*sin(a))); G.append((r*cos(a)+o[0], r*sin(a)+o[1], x+o[2]) if turned else (x+o[0], r+o[1], a*r+o[2])); A.append((1, 0, 0) if turned else (0, -sin(a), cos(a)))
    for j in range(n):
        q = (j+1) % N
        for i in range(m if closed else m - 1): b = (i+1) % m; F.append([j*m+i, j*m+b, q*m+b, q*m+i])
    if not closed and turned:
        for i, flip in ((0, 0), (m-1, 1)):
            if prof[i][1] > 1e-5: f = [j*m+i for j in range(n)]; F.append(f[::-1] if flip else f)
    return Geo(V, F, G, A, kind, tone(col) if kind == WOOD else col)
def stud(p, n, r=.011, hi=True):
    """rivet head at p, facing n"""
    s, u, d = frame(n); k = 8 if hi else 5; R = [(r, 0), (r*.8, r*.45)] + ([(r*.4, r*.62)] if hi else []); p = np.asarray(p, float)
    rings = [p + d*h + circle(q, k)[:, :1]*s + circle(q, k)[:, 1:]*u for q, h in R]; V = np.concatenate(rings); g = loft(rings, V, np.tile(d, (len(V), 1)), IRON, (.15,.13,.12)); g.F = g.F[:-2] + [g.F[-1]]; return g
def T(x=0, y=0, z=0, rx=0, ry=0, rz=0, k=1):
    c, s = np.cos, np.sin; X = np.array([[1,0,0],[0,c(rx),-s(rx)],[0,s(rx),c(rx)]]); Y = np.array([[c(ry),0,s(ry)],[0,1,0],[-s(ry),0,c(ry)]]); Z = np.array([[c(rz),-s(rz),0],[s(rz),c(rz),0],[0,0,1]])
    M = np.eye(4); M[:3,:3] = Y @ X @ Z * k; M[:3,3] = x, y, z; return M
