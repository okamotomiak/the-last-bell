"""The Chain Fiend's clips. python3 art/infernal/chainFiend/clips.py  (needs numpy and scipy)
Walk and climb come from the CMU motion capture data (mocap.cs.cmu.edu, free for any use). Set MOCAP to its folder of
.bvh files to read them again; without it the cycles kept in mocap.npz are used."""
import os, sys, json, numpy as np
from core import *
DEG = np.radians
MOCAP = os.environ.get('MOCAP')
STRIDE = 1.42          # ground covered in one cycle of the walk, both feet
LOPE = 1.75            # and in one of the run
STAND = {-1: np.array([-.262, .125, -.10]), 1: np.array([.262, .125, .02])}   # ankles: the right foot half a step back
TOES = {-1: -20, 1: 14}
HOLD = {-1: np.array([-.565, .93, .175]), 1: np.array([.585, .965, .215])}     # wrists, against the chest: winch up, hook hanging free of the leg
C = {}
def I(n): return np.eye(3)[None].repeat(n, 0)
def still(n):
    c = Pose(n); c.base[:] = [0, -.055, -.005]
    for s in (-1, 1): c.foot[s] = STAND[s][None].repeat(n, 0).copy(); c.sole[s] = euler([0, TOES[s], 0])[None].repeat(n, 0); c.hand[s] = HOLD[s][None].repeat(n, 0).copy(); c.space[s] = 'chest'; c.wrist[s] = I(n)
    c.pole = {s: np.array([[.9 * s, -.1, -1.]]).repeat(n, 0) for s in (-1, 1)}; c.kpole = {s: np.array([[.42 * s, 0, 1.]]).repeat(n, 0) for s in (-1, 1)}
    c.R = {'base': euler([4, 0, 0])[None].repeat(n, 0), 'spine': euler([4, 0, 0])[None].repeat(n, 0), 'chest': euler([5, 0, 0])[None].repeat(n, 0), 'head': euler([-9, 0, 0])[None].repeat(n, 0)}
    return c
HEEL, BALL = np.array([0, -.125, -.118]), np.array([0, -.125, .235])
def grounded(c, floor=0):
    """no foot goes through the ground, however it is tipped"""
    for s in (-1, 1):
        low = np.minimum(np.einsum('nij,j->ni', c.sole[s], HEEL)[:, 1], np.einsum('nij,j->ni', c.sole[s], BALL)[:, 1]); c.foot[s][:, 1] = np.maximum(c.foot[s][:, 1], floor - low)
FOLD = .7      # the spurs lie back against the boots until he digs in
LIE = .34 / 1.3 / S # the simulation's body is a capsule this thick: lying, its middle is this high
def tipped(L, base, over):
    """what was posed upright, carried over forward by that angle, about the round end the body stands on"""
    X = axis('x', over); up = X[:, :, 1]; L['base'] = X @ L['base']; return np.einsum('nij,nj->ni', X, base + BASE0) - BASE0 + LIE * (np.array([0, 1., 0]) - up)
HANGS, REST = ('ring-1', 'ring1', 'cage', 'tooth', 'bell', 'hemB', 'hemF'), {}
def at_rest(name, L, c, dt, ground):
    """Falls end, and getting up begins, with cage and hook lying where they come to rest."""
    pad = 90; more = {k: np.concatenate([v, v[-1:].repeat(pad, 0)]) for k, v in L.items()}; hang(more, np.concatenate([c.base, c.base[-1:].repeat(pad, 0)]), False, ground=ground, dt=dt)
    if name == 'Fall': REST.update({k: more[k][-1] for k in HANGS})
    u = np.linspace(0, 1, c.n); w = 1 - np.clip(u / .3, 0, 1) if name == 'Rise' else np.clip((u - (.76 if name == 'Death' else .6)) / .24, 0, 1); w = w * w * (3 - 2 * w)
    for k in HANGS:
        L[k] = slerp(more[k][:c.n], REST[k][None].repeat(c.n, 0), w)
        if name == 'Rise': v = np.clip((u - .62) / .38, 0, 1); L[k] = slerp(L[k], more[k][-1:].repeat(c.n, 0), v * v * (3 - 2 * v))   # and all of it hangs still again when he stands
def calm(L, most):
    """nothing on the yoke swings further than about this many degrees"""
    from scipy.spatial.transform import Rotation as Q
    for k in HANGS[:3]: v = Q.from_matrix(L[k]).as_rotvec(degrees=True); a = np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-6); L[k] = Q.from_rotvec(v / a * most * np.tanh(a / most), degrees=True).as_matrix()
MESH = None
def corners(j, p=None):
    """some corners of what hangs on that joint alone, where the skeleton stands"""
    global MESH
    if MESH is None: from rig import body; MESH = body()
    k = MESH.w[:, MESH.names.index(j)] > .9; return MESH.p[k][::3] / S - O[j]
def depth(j, R, P, up, floor): return floor - np.einsum('nj,nkj->nk', up, P[j][:, None] + np.einsum('nij,kj->nki', R[j], corners(j))).min(1)
def clear(c, name, over, ground):
    """Hands and feet that would sink into the ground are set down on it instead."""
    from scipy.ndimage import gaussian_filter1d as soft, maximum_filter1d as most
    n = c.n; mode = 'wrap' if over is None and c.loop else 'nearest'; up0 = ground[0][None].repeat(n, 0)
    for _ in range(3):
        L = solve(c); base = c.base if over is None else tipped(L, c.base, over); R, P = world(L, base); X = I(n) if over is None else axis('x', over); chest = R['chest'] @ B['chest'].T
        for s in (-1, 1):
            for j, goal in ((f'wrist{s}', c.hand), (f'ankle{s}', c.foot)):
                d = depth(j, R, P, up0, ground[1]); d = np.maximum(d, 0)
                if d.max() < .004: continue
                d = np.maximum(soft(most(d, 3, mode=mode), 1, mode=mode), d)[:, None] * up0
                if goal is c.hand and c.space.get(s) == 'chest': goal[s] = goal[s] + np.einsum('nji,nj->ni', chest, d) / ARM
                else: goal[s] = goal[s] + np.einsum('nji,nj->ni', X, d)
def lifted(L, c, base, ground):
    """The curve of the hook lies on the ground, not in it."""
    from scipy.ndimage import gaussian_filter1d as soft
    from scipy.spatial.transform import Rotation as Q
    R, P = world(L, base); up = ground[0]; v = corners('tooth'); r = R['tooth']; d = -r[:, :, 1]; ax = np.cross(d, up); flat = np.linalg.norm(ax, axis=1); ax = norm(ax + 1e-6); best = np.zeros(c.n); done = np.zeros(c.n, bool)
    for a in np.arange(0, 1.9, .06):
        y = np.einsum('j,nkj->nk', up, P['tooth'][:, None] + np.einsum('nij,kj->nki', Q.from_rotvec(ax * a).as_matrix() @ r, v)).min(1) - ground[1]
        ok = ~done & (y > -.02); best[ok] = a; done |= ok
    if best.max() < .05: return
    best = np.where(done, best, 0); best = soft(best, 1, mode='wrap' if c.loop else 'nearest'); L['tooth'] = T(R['wrist1']) @ Q.from_rotvec(ax * best[:, None]).as_matrix() @ r
def claws(c, L, base, ground):
    """The spurs lie back against the boots, further where they would scrape, and dig in when he hauls."""
    dig = getattr(c, 'dig', np.zeros(c.n)); R, P = world(L, base)
    for s in (-1, 1):
        A = axis('y', np.radians(YAW[s])); v = corners(f'spur{s}'); best = np.full(c.n, np.nan)
        for a in np.arange(0, 2.5, .1):
            r = R[f'ankle{s}'] @ (A @ axis('x', a) @ A.T); y = np.einsum('j,nkj->nk', ground[0], P[f'spur{s}'][:, None] + np.einsum('nij,kj->nki', r, v)).min(1) - ground[1]
            ok = np.isnan(best) & (y > -.03 * dig) & (a >= FOLD * (1 - dig) - .05); best[ok] = a
        from scipy.ndimage import gaussian_filter1d as soft
        L[f'spur{s}'] = A @ axis('x', soft(np.where(np.isnan(best), 2.4, best), .8, mode='wrap' if c.loop else 'nearest')) @ A.T
def add(name, c, loop=False, seconds=None, extra=None, flat=True, over=None, ground=(np.array([0, 1., 0]), 0.), rests=False, limit=0, damp=6.):
    c.loop = loop
    if flat and over is None: grounded(c)
    if ground is not None: clear(c, name, over, ground)
    L = solve(c)
    if over is not None: c.base = tipped(L, c.base, over)
    dt = (seconds or c.n / FPS) / (c.n if loop else max(1, c.n - 1))
    if rests: at_rest(name, L, c, dt, ground)
    else: L = hang(L, c.base, loop, extra, ground=ground, dt=dt, damp=damp)
    if limit: calm(L, limit)
    if ground is not None: lifted(L, c, c.base, ground)
    claws(c, L, c.base, ground or (np.array([0, 1., 0]), -9.))
    R, P = world(L, c.base); a = P['elbow-1'] + np.einsum('nij,j->ni', R['elbow-1'], np.array([-.455, 1.24, .235]) / S - O['elbow-1']); b = P['grip']
    # the belly of the chain lags behind the hands
    m = (a + b) / 2; h = (seconds or c.n / FPS) / c.n / 12; x, v, off = np.zeros(3), np.zeros(3), np.zeros((c.n, 3)); acc = np.gradient(np.gradient(np.concatenate([m, m, m]) if loop else np.pad(m, ((c.n, c.n), (0, 0)), 'edge'), axis=0), axis=0)[c.n:2 * c.n] / (h * 12)**2
    for lap in range(6 if loop else 1):
        for i in range(c.n):
            off[i] = x
            for _ in range(12): v += (-np.clip(acc[i], -14, 14) * .8 - 45 * x - 5 * v) * h; x = x + v * h
    C[name] = dict(n=c.n, loop=loop, seconds=seconds or c.n / FPS, base=c.base, rot={k: quat(L[k]) for k in BODY if k in L}, sway=np.clip(off, -.16, .16))

# ---------------------------------------------------------------- motion capture
def cycle(name, a, b, n, mirror=False):
    """One lap of a gait out of a capture, turned to face +Z, its travel taken out, its ends made to meet. In leg lengths."""
    store = HERE / 'mocap.npz'; key = f'{name}_{a}_{b}_{n}'; kept = dict(np.load(store)) if store.exists() else {}
    if key + '.hip' not in kept:
        from bvh import load
        R, P = load(f'{MOCAP}/{name}.bvh'); hip = P['Hips']; leg = np.linalg.norm(P['RightUpLeg'][a] - P['RightLeg'][a]) + np.linalg.norm(P['RightLeg'][a] - P['RightFoot'][a])
        go = hip[b] - hip[a]; yaw = np.arctan2(go[0], go[2]) if np.hypot(go[0], go[2]) > leg * .5 else np.arctan2(*(R['Hips'][a] @ [0, 0, 1.])[[0, 2]]); H = axis('y', -yaw); fl = min(P['LeftFoot'][a:b, 1].min(), P['RightFoot'][a:b, 1].min())
        t = np.linspace(a, b, n + 1)[:-1]; i = t.astype(int); f = (t - i)[:, None]; u = np.linspace(0, 1, n + 1)[:-1, None]
        def pos(j): p = P[j]; q = (p[i] * (1 - f) + p[i + 1] * f - u * (p[b] - p[a])); q = q - [hip[a, 0], fl, hip[a, 2]]; return q @ H.T / leg
        def rot(j):
            r = slerp(R[j][i], R[j][i + 1], f[:, 0]); from scipy.spatial.transform import Rotation as Q
            gap = Q.from_matrix(R[j][b] @ R[j][a].T).as_rotvec(); r = Q.from_rotvec(-gap * u).as_matrix() @ r; return H @ r @ H.T
        kept[key + '.hip'] = pos('Hips'); kept[key + '.travel'] = np.array([np.linalg.norm(go[[0, 2]]) / leg])
        for j in ('LeftFoot', 'RightFoot', 'LeftHand', 'RightHand', 'LeftArm', 'RightArm'): kept[key + '.' + j] = pos(j)
        for j in ('Hips', 'Spine1', 'Head', 'LeftFoot', 'RightFoot'): kept[key + '.r' + j] = rot(j)
        np.savez_compressed(store, **kept)
    return {k[len(key) + 1:]: v for k, v in kept.items() if k.startswith(key + '.')}
def level(r, k):
    """a share k of a turn, about its own middle"""
    from scipy.spatial.transform import Rotation as Q
    m = Q.from_matrix(r).mean().as_matrix(); return slerp(I(len(r)), T(m)[None] @ r, np.full(len(r), k))

def flatter(r, k=.42):
    """toes up by that share only: with spurs like his nobody comes down hard on the heel"""
    a = np.arcsin(np.clip(r[:, 1, 2], -1, 1)); side = norm(r[:, :, 0] * [1, 0, 1]); from scipy.spatial.transform import Rotation as Q
    return Q.from_rotvec(side * (np.maximum(a, 0) * (1 - k))[:, None]).as_matrix() @ r
def walk():
    n = 40; m = cycle('91_33', 1756, 1962, n); LEG = .751; c = still(n); k = STRIDE / (m['travel'][0] * LEG); hip = m['hip'] - m['hip'].mean(0)
    c.base[:, 0] = hip[:, 0] * LEG * .9; c.base[:, 1] = -.098 + hip[:, 1] * LEG * .62; c.base[:, 2] = hip[:, 2] * LEG - .01
    for s, side in ((-1, 'Right'), (1, 'Left')):
        f = m[side + 'Foot'] - m['hip'] * [1, 0, 1]; w = f[:, 0] * LEG; c.foot[s][:, 0] = (w - w.mean()) * .8 + .215 * s + c.base[:, 0] * .3
        c.foot[s][:, 2] = (f[:, 2] - (m['LeftFoot'] + m['RightFoot'] - 2 * m['hip'])[:, 2].mean() / 2) * LEG * k + c.base[:, 2] - .035; c.foot[s][:, 1] = .125 + (f[:, 1] - f[:, 1].min()) * LEG
        r = m['r' + side + 'Foot']; c.sole[s] = euler([0, 13 * s, 0]) @ level(r, 1.0)
        c.kpole[s] = np.array([[.34 * s, 0, 1.]]).repeat(n, 0)
    from scipy.ndimage import gaussian_filter1d as soft
    for s in (-1, 1):   # the capture is slower than he goes: round off the swing of each leg, leave the planted foot alone
        y = c.foot[s][:, 1]; up = np.clip((soft(y, 2, mode='wrap') - .15) / .06, 0, 1)[:, None]; c.foot[s] += up * (soft(c.foot[s], 1.7, axis=0, mode='wrap') - c.foot[s]); q = soft(c.sole[s], 1.2, axis=0, mode='wrap'); u_, _, v_ = np.linalg.svd(q); c.sole[s] = flatter(u_ @ v_)
    c.R['base'] = euler([4, 0, 0]) @ level(m['rHips'], .95); sp = T(m['rHips']) @ m['rSpine1']; c.R['spine'] = euler([1, 0, 0]) @ level(sp, .34); c.R['chest'] = euler([2, 0, 0]) @ level(sp, .38)
    gaze = euler([2, 0, 0]) @ level(m['rHead'], .45); c.R['head'] = T(c.R['base'] @ c.R['spine'] @ c.R['chest']) @ gaze
    for s, side in ((-1, 'Right'), (1, 'Left')):
        w = m[side + 'Hand'] - m[side + 'Arm']; w = w - w.mean(0); c.hand[s] = HOLD[s] + w * LEG * (np.array([.35, .5, .42]) if s < 0 else np.array([.45, .6, .62]))
    return c
def idle():
    n = 120; t = np.arange(n) / n; c = still(n); w = 2 * np.pi * t; br = np.sin(3 * w)   # three breaths of four thirds of a second, one slow shift of weight
    sh = np.sin(w - .6); c.base += np.stack([.030 * sh, -.012 + .006 * np.sin(3 * w - .5) - .006 * np.cos(2 * w), .012 * np.sin(w + .8)], 1)
    c.R['base'] = euler(np.stack([4 + .8 * br * 0, 3 * sh, 1.6 * sh], 1)); c.R['spine'] = euler(np.stack([4 + 1.3 * br, -1.5 * sh, -1.8 * sh], 1)); c.R['chest'] = euler(np.stack([6 - 3.0 * br, -2.5 * sh, -1.4 * sh], 1))
    look = keys(t, {0: [-10, -4, 2], .14: [-10, -5, 2], .22: [-7, 17, -3], .42: [-8, 19, -4], .5: [-10, 2, 0], .62: [-6, -20, 4], .82: [-7, -22, 5], .92: [-10, -5, 2], 1: [-10, -4, 2]}, True); c.R['head'] = euler(look)
    c.hand[-1] = HOLD[-1] + np.stack([-.008 * br, .012 * np.sin(3 * w - .7) + .01 * sh, .012 * br], 1)
    # he hefts the hook, twice, lets it turn
    heft = keys(t, {0: 0, .3: 0, .36: -.25, .41: 1, .47: -.2, .53: 0, 1: 0}, True); c.hand[1] = HOLD[1] + np.stack([.008 * br, .012 * np.sin(3 * w - .9) + .055 * heft, .02 * heft + .01 * sh], 1)
    c.wrist[1] = euler(np.stack([-14 * heft + 3 * sh, 0 * t, 8 * heft], 1)); return c


def build():
    """onto the mesh, into the GLB"""
    from rig import body
    m = body()
    for name, c in C.items():
        rows = {k: {'q': v} for k, v in c['rot'].items()}; rows['base']['p'] = (c['base'] + BASE0 - O['base']) * S; rows['sway'] = {'p': c['sway'] * S}
        for t in rows.values():
            for w, v in t.items():
                if np.ptp(v, axis=0).max() < 1e-5: t[w] = v[:1]                      # held still: one key
                elif c['loop']: t[w] = np.concatenate([v, v[:1]])
        m.clip(name, (c['n'] if c['loop'] else c['n'] - 1) / c['seconds'], rows)
    m.save(os.environ.get('OUT') or HERE.parents[2] / 'public/actors/chainFiend.glb')
if __name__ == '__main__':
    sys.modules['clips'] = sys.modules['__main__']
    add('Walk', walk(), True, seconds=1.03); add('Idle', idle(), True, seconds=4.6)
    import acts; acts.make(add); build()
