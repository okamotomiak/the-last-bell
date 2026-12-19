"""Drive the Cycles closeups with the live wardrobe's fitted 24 Hz caches."""
from functools import lru_cache
from pathlib import Path

import numpy as np


@lru_cache(None)
def cache(key):
    path = Path(__file__).resolve().parents[2] / "public" / "campaign" / "weave" / (key + ".bin")
    width, height = (39, 44) if key == "hall" else (23, 33)
    size = width * height * 3
    low, scale = np.fromfile(path, "<f4", 2 * size).reshape(2, size)
    frames = np.fromfile(path, "u1", offset=size * 8).reshape(-1, size)
    return (frames * scale + low).reshape(-1, height, width, 3)


def sample(key, frame):
    frames = cache(key)
    period = len(frames) - 25
    f = frame % period
    i = int(f)
    def pose(j):
        return frames[j] + (f - i) * (frames[j+1] - frames[j])
    full = pose(i + 24)
    if f <= period - 24:
        return full
    t = (f - period + 24) / 24
    return full + t*t*(3 - 2*t) * (pose(i - period + 24) - full)


def patch(u, v, width, height):
    a = np.clip(u, 0, 1) * (width-1)
    b = np.clip(v, 0, 1) * (height-1)
    x = np.minimum(a.astype(int), width-2)
    y = np.minimum(b.astype(int), height-2)
    i, j = (a-x)[:, None], (b-y)[:, None]
    def read(field):
        return ((1-i)*field[y,x] + i*field[y,x+1])*(1-j) + ((1-i)*field[y+1,x] + i*field[y+1,x+1])*j
    return read


hangings = []


def bind(obj, centre):
    # Bilinear lookup keeps embroidery and piping on the exact same fold.
    cloth = obj.type == "MESH"
    points = obj.data.vertices if cloth else obj.data.splines[0].points
    rest = np.array([p.co[:] for p in points], dtype=np.float32)
    v = np.clip((5.65-rest[:, 2])/4, 0, 1)
    lut = patch(.5+(rest[:,0]-centre)/1.66, v, 39, 44)
    hangings.append((obj.data, points, rest, lut, centre < 0, v[:,None]))


def sway(f):
    fields = [sample("hall", f-delay) - sample("hall", 0) for delay in (0, 32)]
    for data, points, rest, lut, side, v in hangings:
        moved = rest.copy()
        moved[:, :3] += lut(fields[side]) * v * (.69, -.76, .51)
        points.foreach_set("co", moved.ravel())
        data.update_tag()


def fit(rest, arms):
    x, y, z = rest.T
    back = np.where((y>.045) & (z<.745) & (z>.32) & (abs(x)<.155))[0]
    v = np.clip((.735-z[back])/.41, 0, 1)
    gate = v*v*np.clip((y[back]-.045)/.031,0,1)*np.clip((.155-abs(x[back]))/.05,0,1)
    lut = patch(.5+.48*x[back]/(.115+.06*v),v,23,33)
    sleeves = []
    for side, shoulder, elbow, palm, _, arm, _ in arms:
        ids = np.where((arm[:,0]>.01) & (abs(z-elbow.z)<.105))[0]
        axis = np.array((palm-shoulder).normalized())
        offset = rest[ids]-np.array(elbow)
        length = offset @ axis
        radial = offset-length[:,None]*axis
        radial /= np.maximum(.01,np.linalg.norm(radial,axis=1)[:,None])
        falloff = arm[ids,0]*np.clip((.098-abs(length))/.055,0,1)
        sleeves.append((ids,radial*falloff[:,None],length*161+radial[:,0]*2,side))

    def move(points, frame, yaw):
        d = lut(sample("dry", frame*.36))
        d[:,1] = np.maximum(0,d[:,1])
        points[back] += d * gate[:,None] * .046
        for ids, radial, phase, side in sleeves:
            fold = np.sin(phase + side*yaw*2 + .27*np.sin(frame/13+side))
            points[ids] += radial*(.0009+.0026*fold[:,None])
    return move
