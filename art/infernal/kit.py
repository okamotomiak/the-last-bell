"""Builds a skinned, animated GLB for the Infernal Host with numpy alone. Blender works too: anything that exports a
skinned mesh with named, linear clips will do. See CLIPS.md.

    import sys; sys.path.insert(0, 'art/infernal')
    from kit import Model, euler
    m = Model.old('imp')                               # after: node art/infernal/unpack.mjs imp
    m.mend()                                           # torn texture on the fitted sculpts, see seams.py. Before anything else
    m.joint('hand-1', 'elbow-1', (-.24, .84, .13))     # another joint, in model coordinates
    m.bind(lambda p, w: ...)                           # change weights: p (n,3), w (n,joints), rows are made to add up to 1
    m.clip('Strike', 30, {'arm-1': {'q': [quaternions]}, 'base': {'p': [offsets from rest]}})
    m.save('public/actors/imp.glb')                    # then: node scripts/pack-models.mjs public/actors/imp.glb
"""
import json, struct
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]

def euler(x=0., y=0., z=0.):
    """Quaternion (x, y, z, w) of turns in radians: about z first, then y, then x, as three.js 'XYZ'."""
    a, b, c = np.cos(np.array([x, y, z]) / 2), np.sin(np.array([x, y, z]) / 2), None
    (cx, cy, cz), (sx, sy, sz) = a, b
    return np.array([sx*cy*cz + cx*sy*sz, cx*sy*cz - sx*cy*sz, cx*cy*sz + sx*sy*cz, cx*cy*cz - sx*sy*sz])

class Model:
    def __init__(self, kind, p, n, uv, idx):
        self.kind, self.p, self.n, self.uv = kind, *(np.asarray(a, np.float32) for a in (p, n, uv))
        self.idx = np.asarray(idx, np.uint32); self.names, self.parent, self.at = [], {}, {}; self.w = np.zeros((len(self.p), 0)); self.clips = []
    @classmethod
    def old(cls, kind):
        d = json.loads((ROOT / f'build/infernal/{kind}.json').read_text())
        m = cls(kind, np.reshape(d['p'], (-1, 3)), np.reshape(d['n'], (-1, 3)), np.reshape(d['uv'], (-1, 2)), d['idx'])
        for name, up, *at in d['joints']: m.joint(name, up, at)
        rows = np.arange(len(m.p))
        for b, w in zip(np.reshape(d['bones'], (-1, 4)).T, np.reshape(d['blend'], (-1, 4)).T): m.w[rows, b.astype(int)] += w
        return m
    def mend(self):
        from seams import mend
        self.p, self.uv, self.idx, self.n, self.w = mend(self.p, self.uv, self.idx.reshape(-1, 3).astype(int), self.n, self.w)
        self.p, self.uv, self.n = (a.astype(np.float32) for a in (self.p, self.uv, self.n)); self.idx = self.idx.reshape(-1).astype(np.uint32)
    def joint(self, name, parent, at):
        assert name not in self.at and (parent is None or parent in self.at), name
        self.names.append(name); self.parent[name] = parent; self.at[name] = np.asarray(at, float); self.w = np.pad(self.w, ((0, 0), (0, 1)))
    def bind(self, change): self.w = np.asarray(change(self.p, self.w))
    def clip(self, name, fps, tracks):
        """tracks: joint -> {'q': local quaternions, 'p': offsets from its rest, 's': scales}, one a frame. The joints rest unturned."""
        self.clips.append((name, fps, tracks))
    def save(self, path):
        blob, views, acc = bytearray(), [], []
        def put(a, kind, target=None, ends=False):
            a = np.ascontiguousarray(a); blob.extend(b'\0' * (-len(blob) % 4)); v = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': a.nbytes}
            if target: v['target'] = target
            views.append(v); blob.extend(a.tobytes())
            x = {'bufferView': len(views) - 1, 'componentType': {'float32': 5126, 'uint32': 5125, 'uint16': 5123}[a.dtype.name], 'count': len(a), 'type': kind}
            if ends: x['min'], x['max'] = (np.atleast_1d(f(axis=0)).tolist() for f in (a.min, a.max))
            acc.append(x); return len(acc) - 1
        f32 = lambda a: np.asarray(a, np.float32)
        order = np.argsort(-self.w, axis=1)[:, :4]; w = np.take_along_axis(self.w, order, 1); w = np.where(w > 1e-3, w, 0)
        if order.shape[1] < 4: order, w = (np.pad(a, ((0, 0), (0, 4 - order.shape[1]))) for a in (order, w))
        assert (w.sum(1) > 0).all(), 'a corner with no joint'; w = w / w.sum(1, keepdims=True)
        prim = {'attributes': {'POSITION': put(self.p, 'VEC3', 34962, True), 'NORMAL': put(self.n, 'VEC3', 34962), 'TEXCOORD_0': put(self.uv, 'VEC2', 34962),
                'JOINTS_0': put(order.astype(np.uint16), 'VEC4', 34962), 'WEIGHTS_0': put(f32(w), 'VEC4', 34962)}, 'indices': put(self.idx, 'SCALAR', 34963), 'material': 0}
        nodes, first = [{'name': self.kind, 'mesh': 0, 'skin': 0}], 1; num = {k: first + i for i, k in enumerate(self.names)}
        for k in self.names:
            up = self.parent[k]; node = {'name': k, 'translation': (self.at[k] - (self.at[up] if up else 0)).tolist()}
            kids = [num[c] for c in self.names if self.parent[c] == k]
            if kids: node['children'] = kids
            nodes.append(node)
        inv = np.tile(np.eye(4), (len(self.names), 1, 1)); inv[:, 3, :3] = [-self.at[k] for k in self.names]
        anims = []
        for name, fps, tracks in self.clips:
            samplers, channels, times = [], [], {}
            for k, t in tracks.items():
                for what, rows in t.items():
                    rows = np.array(rows, float)
                    if what == 'q':
                        rows /= np.linalg.norm(rows, axis=1, keepdims=True)
                        for i in range(1, len(rows)):
                            if rows[i] @ rows[i-1] < 0: rows[i] *= -1
                    if what == 'p': rows = rows + nodes[num[k]]['translation']
                    if len(rows) not in times: times[len(rows)] = put(f32(np.arange(len(rows)) / fps), 'SCALAR', None, True)
                    samplers.append({'input': times[len(rows)], 'output': put(f32(rows), 'VEC4' if what == 'q' else 'VEC3'), 'interpolation': 'LINEAR'})
                    channels.append({'sampler': len(samplers) - 1, 'target': {'node': num[k], 'path': {'q': 'rotation', 'p': 'translation', 's': 'scale'}[what]}})
            anims.append({'name': name, 'samplers': samplers, 'channels': channels})
        doc = {'asset': {'version': '2.0', 'generator': 'art/infernal/kit.py'}, 'scene': 0, 'scenes': [{'nodes': [0] + [num[k] for k in self.names if not self.parent[k]]}], 'nodes': nodes,
               'meshes': [{'name': self.kind, 'primitives': [prim]}], 'materials': [{'name': 'Host'}],
               'skins': [{'joints': list(num.values()), 'inverseBindMatrices': put(f32(inv).reshape(-1, 16), 'MAT4')}], 'animations': anims}
        doc.update(bufferViews=views, accessors=acc, buffers=[{'byteLength': len(blob)}])
        if not anims: del doc['animations']
        text = json.dumps(doc, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4); blob.extend(b'\0' * (-len(blob) % 4))
        Path(path).write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(blob)) + struct.pack('<II', len(text), 0x4E4F534A) + text + struct.pack('<II', len(blob), 0x004E4942) + blob)
        print(path, len(self.p), 'corners', len(self.names), 'joints', ', '.join(f'{n} {(max(len(r) for t in tr.values() for r in t.values()) - 1) / fps:.2f} s' for n, fps, tr in self.clips))
