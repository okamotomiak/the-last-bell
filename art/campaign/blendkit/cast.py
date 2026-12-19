"""Project comb paths onto the dense cast, in unit-height Three coordinates.
Run with the offline kit as cwd. The same guides drive the close-up Cycles fibres."""

import json
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

root = Path(__file__).resolve().parents[3] / "public/campaign"
dest = root / "cinema"
dest.mkdir(exist_ok=True)
rng = np.random.default_rng(721)
t = np.linspace(0, 1, 23)


def surface(name):
    raw = (root / "detail" / (name + ".glb")).read_bytes()
    n = int.from_bytes(raw[12:16], "little")
    meta = json.loads(raw[20 : 20 + n])
    prim = meta["meshes"][0]["primitives"][0]

    def array(key):
        a = meta["accessors"][key]
        v = meta["bufferViews"][a["bufferView"]]
        off = 28 + n + v.get("byteOffset", 0) + a.get("byteOffset", 0)
        kind = {5126: "<f4", 5125: "<u4", 5123: "<u2"}[a["componentType"]]
        return np.frombuffer(
            raw, kind, count=a["count"] * (3 if a["type"] == "VEC3" else 1), offset=off
        ).reshape(-1, 3)

    return array(prim["attributes"]["POSITION"]).astype(float), array(prim["indices"])


def write(name, rows):
    out = np.asarray(rows, dtype="<f4")
    assert len(out) and out.shape[1] == 190 and np.isfinite(out).all()
    out.tofile(dest / (name + ".bin"))
    print(name, len(out))


def silver():
    # The lip-safe beard binder used the welded Cycles mesh. Map split
    # UV seams back to matching vertices in the live rig once, offline.
    points, _ = surface("aldwyn")
    b = np.load("aldwyn-v2/bound.npz")
    diff, index = cKDTree(points).query(b["ref"][:, [0, 2, 1]] * [1, 1, -1])
    assert diff.max() < 0.00001
    rows = []
    take = np.rint(t * 24).astype(int)
    q, wt, off = b["q"], b["wt"], b["off"]
    for k, count in [(0, 116), (1, 102), (2, 24)]:
        for r in rng.choice(np.flatnonzero(b["kind"] == k), count, replace=False):
            vertices = index[q[r, take]]
            delta = off[r, take][:, [0, 2, 1]] * [1, 1, -1]
            side = np.sign(points[vertices[0, 0], 0])
            samples = np.column_stack([vertices, wt[r, take, 1:], delta])
            rows.append(
                [
                    1,
                    0 if k == 0 else 2,
                    side,
                    [0.00195, 0.00125, 0.00072][k],
                    rng.uniform(0.22, 0.7),
                    rng.random(),
                    *samples.ravel(),
                ]
            )
    write("aldwyn", rows)


def groom(name, temple, crown, fall, colour):
    xyz, idx = surface(name)
    tris = idx[(xyz[idx, 1] > 0.85).all(axis=1)]
    facets = xyz[tris]
    rows = []
    # Side sweeps avoid the brows. The crown follows the centre part
    # behind Ilse's circlet and Varen's band. Brannoc wears a shorter cut.
    for axis in [0, 1]:
        a, b, c = facets.transpose(1, 0, 2)
        x, y = [i for i in [2, 0, 1] if i != axis]
        u = b - a
        v = c - a
        det = u[:, x] * v[:, y] - u[:, y] * v[:, x]
        det[abs(det) < 1e-12] = np.nan
        for side in [-1, 1]:
            for j in range(17):
                phase = j / 16
                if axis == 0:
                    xx = temple - 0.037 * phase - 0.024 * t + 0.007 * np.sin(5 * t + 3 * phase)
                    yy = 0.971 - 0.032 * phase + 0.006 * np.sin(t * 5) - fall * t**1.39
                else:
                    xx = crown - 0.041 * phase - 0.011 * t + 0.004 * np.sin(4 * t)
                    yy = side * (0.003 + 0.036 * t) + 0.005 * np.sin(4 * t + phase)
                samples = []
                pts = []
                for px, py in zip(xx, yy):
                    dx = px - a[:, x]
                    dy = py - a[:, y]
                    U = (dx * v[:, y] - dy * v[:, x]) / det
                    V = (dy * u[:, x] - dx * u[:, y]) / det
                    ok = np.flatnonzero((U >= 0) & (V >= 0) & (U + V <= 1))
                    if not len(ok):
                        break
                    distance = a[ok, axis] + U[ok] * u[ok, axis] + V[ok] * v[ok, axis]
                    index = ok[np.argmax(distance * (side if not axis else 1))]
                    point = a[index] + U[index] * u[index] + V[index] * v[index]
                    if not axis and point[0] * side < 0.036:
                        break
                    if axis and point[1] < 0.946:
                        break
                    pts.append(point)
                    samples.append([*tris[index], U[index], V[index]])
                if len(pts) < len(t) or np.linalg.norm(np.diff(pts, axis=0), axis=1).max() > 0.009:
                    continue
                offset = np.zeros((len(t), 3))
                offset[:, axis] = (0.00145 * np.sin(t * 2.65) + 0.00105 * t**3) * (side if not axis else 1)
                rows.append(
                    [
                        1,
                        axis,
                        side,
                        rng.uniform(0.002, 0.0035),
                        rng.uniform(*colour),
                        rng.random(),
                        *np.column_stack([samples, offset]).ravel(),
                    ]
                )
    write(name, rows)


silver()
groom("brannoc", 0.020, 0.042, 0.030, (0.26, 0.74))
groom("ilse", 0.033, 0.018, 0.056, (0.19, 0.65))
groom("varen", 0.040, 0.044, 0.038, (0.20, 0.63))
groom("mardek", 0.021, 0.024, 0.030, (0.22, 0.60))
