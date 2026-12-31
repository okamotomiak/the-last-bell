"""python art/infernal/gargoyle/build.py [out.glb]   the mesh, the skeleton and every clip into public/actors/gargoyle.glb. Then pack it; see README.md."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path[:0] = [str(HERE), str(HERE.parent)]
import numpy as np, mesh, solve as S, clips as C
from kit import Model
M = mesh.build(); I = mesh.I; full = np.zeros((len(M['P']), len(mesh.NAMES)))
for k in range(4): np.add.at(full, (np.arange(len(M['P'])), M['J'][:, k]), M['W'][:, k])
part = lambda *names: full[:, [I[n] for n in names]].sum(1) > .5
FEET = {'L': part('foot1', 'toe1'), 'R': part('foot-1', 'toe-1')}; WING = {s: full[:, [i for n, i in I.items() if (n[0] in 'fg' and n[1].isdigit() or n.startswith('wing')) and n.endswith(k) and (k == '-1' or not n.endswith('-1'))]].sum(1) > .5 for s, k in (('L', '1'), ('R', '-1'))}; BODY = ~(WING['L'] | WING['R'])
AIR = {'Flap', 'Hover', 'Flare', 'Glide', 'Dive', 'Rake', 'TakeOff', 'Drop', 'Climb'}
low = lambda d, pick: (lambda Qa: S.skin(M, *Qa, pick)[:, 1].min())(S.pose(d))
def settled(name, d):
    """Nothing under the ground: soles on it, a lying body on it, and the wings no lower than it."""
    if name in AIR: return d
    d = {**S.STAND, **d}
    if d['stand'] > 0:
        for s in 'LR':
            for _ in range(2): y = low(d, FEET[s]); d['fy' + s] = d.get('fy' + s, 0) + (max(0, .0 - y) if y < 0 or d.get('fy' + s, 0) > .012 else -y) * d['stand']
    y = low(d, BODY)
    if y < 0 or d.get('up', 0) < -.66: d['up'] = d.get('up', 0) - y
    for s in 'LR':   # a foot only half on the ground follows the body too, and can go in with it
        most = d.get('fy' + s, 0) + .035
        for _ in range(8 if 0 < d['stand'] < 1 and name != 'Rise' else 0):
            y = low(d, FEET[s])
            if y > -.004: break
            d['fy' + s] = min(most, d.get('fy' + s, 0) - y / max(d['stand'], .3))
    for s in 'LR':
        for _ in range(6):
            y = low(d, WING[s])
            if y > -.012: break
            for j, k in ('A', 6), ('B', 5), ('C', 9): d[f'e{j}{s}'] = d.get(f'e{j}{s}', 0) + k * min(1, -y * 9)
    return d
def frames(name, tidy=True):
    sec, loop, f, fps = C.CLIPS[name]; n = round(sec * fps); return [S.pose(settled(name, f(min(i / fps, sec))) if tidy else f(min(i / fps, sec))) for i in range(n + 1)], fps
if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else str(HERE.parents[2] / 'public/actors/gargoyle.glb'); uv = M['UV'].copy(); uv[:, 1] = 1 - uv[:, 1]
    m = Model('gargoyle', M['P'], M['N'], uv, M['T'].ravel())
    for n, (up, at) in mesh.J.items(): m.joint(n, up or None, at)
    m.w = full
    from multiprocessing import Pool
    with Pool() as pool: made = pool.map(frames, list(C.CLIPS))
    for name, (fr, fps) in zip(C.CLIPS, made):
        loc = np.array([S.local(Q) for Q, _ in fr]); hub = np.array([at[0] for _, at in fr]) - S.REST[0]
        if C.CLIPS[name][1]: loc[-1] = loc[0]; hub[-1] = hub[0]
        turn = 2 * np.degrees(np.arccos(np.clip(np.abs((loc[1:] * loc[:-1]).sum(-1)), 0, 1))) * fps; j = np.unravel_index(turn.argmax(), turn.shape); lows = [S.skin(M, Q, at)[:, 1].min() for Q, at in fr]
        print(f'{name:8} lowest {min(lows):+.3f}..{max(lows):+.3f}  fastest {mesh.NAMES[j[1]]} {turn.max():.0f} deg/s at {j[0] / fps:.2f}')
        m.clip(name, fps, {n: ({'q': loc[:, i], 'p': hub} if i == 0 else {'q': loc[:, i]}) for i, n in enumerate(mesh.NAMES)})
    m.save(out)
