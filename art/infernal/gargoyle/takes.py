"""Walk and stand from two takes of the CMU motion capture data, "Dinosaur Walk" (137_12) and "Dinosaur Wait" (137_11): an actor who goes bent over, hands drawn up like claws.
python takes.py <folder with 137_11.bvh and 137_12.bvh> writes takes.npz, which is what clips.py reads."""
import sys, numpy as np
from pathlib import Path
import mocap as M, solve as S
from mesh import I, REST
HERE = Path(__file__).resolve().parent; KEYS = ['base', 'waist', 'chest', 'neck', 'head'] + [j + k for k in ('-1', '1') for j in ('arm', 'elbow', 'hip', 'knee', 'foot')]
def cycle(path, f0, L, n, way):
    """n pictures of one round, its end led over into its beginning. `way`: 'walk' keeps to the line he walks along, 'stand' to the way he faces."""
    tk = M.read(path); W0, W1 = M.world(tk, f0), M.world(tk, f0 + L); go = W1[1][0] - W0[1][0]; head = lambda f: (lambda r: np.arctan2(r[0, 2], r[2, 2]))(M.world(tk, f)[0][0])
    h0 = np.arctan2(go[0], go[2]) if way == 'walk' else head(f0); drift = np.angle(np.exp(1j * (head(f0 + L) - head(f0)))); legs = S.THIGH + S.SHANK
    speed = S.ry(-h0) @ go / (np.linalg.norm(tk[1][tk[0].index('LeftLeg')]) + np.linalg.norm(tk[1][tk[0].index('LeftFoot')])) if way == 'walk' else np.zeros(3)
    def at(x):
        f = f0 + x * L; m = M.frame(tk, int(round(f)), h0 + drift * x)
        here = S.ry(-h0) @ (M.world(tk, int(round(f)))[1][0] - W0[1][0]) / 14.1; out = {k: m[k] for k in KEYS}; hips = m['hips']; out['hips'] = np.array([here[0], hips[1], here[2]]) - speed * x * (way == 'walk')
        for k in ('-1', '1'): out['ankle' + k] = m['ankle' + k] - m['hips']
        return out
    res = []
    for i in range(n):
        x = i / n; w = np.clip((x - .72) / .28, 0, 1); w = w * w * (3 - 2 * w); a = at(x)
        if w > 0:
            b = at(x - 1); a = {k: S.slerp(a[k], b[k], w) if a[k].ndim == 2 else a[k] * (1 - w) + b[k] * w for k in a}
        res.append(a)
    return {k: np.array([r[k] for r in res]) for k in res[0]}, speed * legs
if __name__ == '__main__':
    src = Path(sys.argv[1]); out = {}
    for name, f, f0, L, n, way in ('walk', '137_12.bvh', 322, 220, 40, 'walk'), ('idle', '137_11.bvh', 940, 240, 96, 'stand'):
        c, speed = cycle(src / f, f0, L, n, way); out.update({f'{name}.{k}': v.astype('f4') for k, v in c.items()}); print(name, n, 'pictures; a round takes him', speed.round(3)); out[name + '.speed'] = speed
        for k in ('-1', '1'): a = c['ankle' + k] + c['hips']; print(k, 'ankle height', a[:, 1].min().round(3), a[:, 1].max().round(3), 'ahead', a[:, 2].min().round(2), a[:, 2].max().round(2))
        print('hips', c['hips'].min(0).round(3), c['hips'].max(0).round(3))
    np.savez_compressed(HERE / 'takes.npz', **out)
