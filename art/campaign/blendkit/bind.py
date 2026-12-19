"""Fit the two grooms on the original meshes in bind space. Each curve sample records a triangle and barycentric coordinates."""

import json
from math import pi
from pathlib import Path

import numpy as np
from mathutils.bvhtree import BVHTree

D = Path("cart-v2")
rs = np.random.default_rng(2865)
N = 23
u = np.linspace(0, 1, N)
profile = np.load("lib/bk_strands.npy")


def wave():
    a = profile[rs.integers(len(profile))]
    a = a - a[0]
    a -= np.linspace(0, 1, len(a))[:, None] * a[-1]
    return np.interp(u, np.linspace(0, 1, len(a)), a[:, 0] / max(abs(a[:, 0]).max(), 0.025))


def filt(p, n=2):
    for i in range(n):
        p[1:-1] = 0.25 * p[:-2] + 0.5 * p[1:-1] + 0.25 * p[2:]
    return p


def base(xyz, index):
    global tree, X, F
    X = np.array(xyz, dtype=float)
    F = np.array(index, dtype=int).reshape(-1, 3)
    tree = BVHTree.FromPolygons(X.tolist(), F.tolist(), all_triangles=True)


def pack(P, axis, width, side, mode, shade):
    q = []
    for j, p in enumerate(P):
        point, _, face, _ = tree.find_nearest(tuple(p))
        idx = F[face]
        if j == 0 and mode == 0:
            if not all("neck_" in bone[f] for f in idx):
                point, _, a, _ = ridge.find_nearest(tuple(p))
                idx = RF[a]
            assert all("neck_" in bone[f] for f in idx)
        a, b, c = X[idx]
        xy = np.linalg.lstsq(np.stack([b - a, c - a], axis=1), np.array(point) - a, rcond=None)[0]
        off = p - np.array(point)
        q.append([*idx.tolist(), *xy, *off])
    groups.append([mode, axis, side, width, shade, rs.random(), q])


# Root the mane on the true neck, never the highest arbitrary vertex under a ray.
neck = json.loads((D / "neck.json").read_text())
bone = neck["bone"]
base(neck["xyz"], neck["idx"])
nc = np.array(["neck_" in x for x in bone])
RF = F[nc[F].all(1)]
ridge = BVHTree.FromPolygons(X.tolist(), RF.tolist(), all_triangles=True)
groups = []


def contact(z):
    cand = np.where(nc & (abs(X[:, 2] - z) < 0.024))[0]
    i = cand[np.argmax(X[cand, 1] - 1.25 * abs(X[cand, 2] - z))]
    p = np.array(ridge.find_nearest((X[i, 0], X[i, 1] + 0.003, z))[0])
    return p


for sign, number in [(1, 24), (-1, 17)]:
    for j in range(number):
        t = (j + 0.4 + rs.uniform(-0.28, 0.28)) / number
        z = 0.315 + 0.271 * t
        root = contact(z)
        length = 0.132 + 0.063 * np.sin(pi * t) + rs.uniform(-0.026, 0.026)
        sweep = 0.059 + 0.031 * t + rs.uniform(-0.017, 0.015)
        width = rs.uniform(0.013, 0.021) * (1 if sign == 1 else 1.12)
        phase = rs.uniform(0, 6.28)
        for layer in range(2):
            a = rs.uniform(0.68, 0.90) if layer else 1
            fall = length * a * (1 + 0.055 * np.sin(t * 22))
            y = root[1] + (0.026 + 0.012 * layer) * np.sin(pi * u) - fall * u**1.22
            zz = (
                root[2]
                - sweep * a * u**1.09
                + 0.010 * np.sin(phase + 7 * u) * u
                + 0.004 * wave()
                + layer * 0.006 * np.sin(pi * u)
            )
            xx = []
            for k in range(N):
                hit = tree.ray_cast((0.51 * sign, float(y[k]), float(zz[k])), (-sign, 0, 0))[0]
                xx.append(hit.x if hit is not None else root[0])
            xx = filt(np.array(xx), 4)
            bulge = 0.011 + 0.009 * layer + rs.uniform(-0.004, 0.003)
            x = xx + sign * (
                bulge * np.sin(pi * u * 0.86) + 0.003 * u + 0.002 * wave() + 0.003 * np.sin(u * 8 + phase) * u
            )
            x[0] = root[0]
            x[1] = 0.55 * x[1] + 0.45 * root[0]
            p = filt(np.stack([x, y, zz], axis=1), 2)
            p[0] = root
            pack(p, 0, width * (0.55 if layer else 1), sign, 0, rs.random() * 0.61 + 0.15 * layer)
print("neck roots", len(groups), "all on neck triangles", flush=True)
# Local model space. Each lock follows the sweep of the existing waves.
xyz, uv, idx = json.load(open("data/teodor.json"))
base(np.array(xyz)[:, [0, 2, 1]] * [1, 1, -1], idx)


def cubic(a, b, c, d):
    return (1 - u) ** 3 * a + 3 * (1 - u) ** 2 * u * b + 3 * (1 - u) * u * u * c + u**3 * d


def human(axis, side, path, w, tone):
    path = np.array(path) / 1000
    a = cubic(*path[:, 0])
    b = cubic(*path[:, 1])
    # Axis 0 projects the sides and nape, 1 the hairline and crown.
    along = 2 if axis == 0 else 0
    for l in range(2):
        f = np.sin(pi * u)
        v = a + (0.0023 * l + 0.00045 * wave()) * f
        h = b + (0.0025 * l + 0.00055 * wave()) * f
        P = []
        for j in range(N):
            src = [0.15 * side, h[j], v[j]] if axis == 0 else [v[j], 1.12, h[j]]
            direct = [-side, 0, 0] if axis == 0 else [0, -1, 0]
            p = tree.ray_cast(tuple(src), tuple(direct))[0]
            if p is None:
                src[axis] = 0.020 * side if axis == 0 else 0.986
                p = tree.find_nearest(tuple(src))[0]
            P.append(p[:])
        p = np.array(P)
        # A ray that just misses the hair can hit the cloak or far side. Carry the
        # last valid tangent over a convex tip rather than letting a lock dive into the model.
        for j in range(1, len(p)):
            jump = side * (p[j, axis] - p[j - 1, axis])
            if jump < -0.005 or jump > 0.007:
                p[j, axis] = p[j - 1, axis] + side * np.clip(jump, -0.0011, 0.0011)
        p[:, axis] = filt(p[:, axis].copy(), 4)
        assert p[:, 1].min() > 0.876

        p[:, axis] += side * (
            -0.0012 * np.exp(-u * 17) + 0.00055 + (0.0014 + 0.0011 * l) * f + 0.00135 * u**3 + 0.00034 * wave()
        )
        p[-3:, 2] -= [0.0004, 0.001, 0.002]
        pack(p, axis, 0.001 * w * (0.53 if l else 1), side, 1, tone + rs.uniform(-0.14, 0.14))


for side in [1, -1]:
    for path, w, tone in [
        ([(61, 972), (49, 989), (30, 965), (12, 963)], 4.1, 0.82),
        ([(40, 980), (24, 986), (26, 953), (1, 957)], 5, 0.72),
        ([(35, 954), (29, 941), (19, 942), (-5, 953)], 4.7, 0.76),
        ([(34, 950), (26, 934), (12, 942), (-8, 946)], 3.4, 0.32),
        ([(3, 981), (0, 973), (-10, 949), (-30, 953)], 6, 0.62),
        ([(19, 986), (-6, 989), (-11, 950), (-34, 949)], 4.8, 0.79),
        ([(-9, 986), (-28, 977), (-22, 953), (-45, 944)], 5.8, 0.47),
        ([(-14, 982), (-36, 969), (-28, 941), (-51, 938)], 6.1, 0.66),
        ([(28, 944), (14, 930), (2, 937), (-14, 942)], 3.8, 0.52),
        ([(11, 940), (1, 933), (-9, 932), (-24, 939)], 3.6, 0.59),
        ([(2, 949), (-16, 948), (-14, 922), (-43, 929)], 5.8, 0.51),
        ([(-10, 947), (-27, 937), (-29, 925), (-50, 928)], 5, 0.44),
        ([(-10, 924), (-23, 912), (-34, 920), (-50, 916)], 5.2, 0.44),
        ([(-4, 916), (-28, 894), (-26, 907), (-43, 905)], 5, 0.41),
        ([(-5, 909), (-11, 894), (-29, 885), (-36, 890)], 4.4, 0.39),
        ([(1, 906), (-10, 890), (-13, 884), (-24, 882)], 3.5, 0.36),
    ]:
        human(0, side, path, w, tone)
    for i in range(6):
        v = i / 5
        human(
            1,
            1,
            [
                (side * (4 + 17 * v), 62 - 17 * v),
                (side * (18 + 34 * v), 44 - 23 * v),
                (side * (16 + 36 * v), -5 - 15 * v),
                (side * (5 + 22 * v), -37),
            ],
            4.6,
            0.48 + 0.21 * v,
        )
print("head locks", len(groups) - 82, "total samples", len(groups) * N, flush=True)
(D / "hairs.json").write_text(json.dumps(groups, separators=(",", ":")))
