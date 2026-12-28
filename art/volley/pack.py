# out/game.npz and its pictures -> <folder>/volley.glb, in the same form as the other engines (art/packed-mesh.mjs)
import sys, json, io, struct, numpy as np; from PIL import Image; from cart import *
D = np.load('out/game.npz'); parts = [str(p) for p in D['parts']]; V, N, U, B, F, groups, n = [], [], [], [], [], [], 0
def put(label, bit, i, M, move=(0, 0, .10)):
    """M takes the piece to where it stands, or for a part that turns to its own axle"""
    global n; k = next((j for j, g in enumerate(groups) if g['label'] == label), None)
    if k is None: k = len(groups); groups.append(dict(label=label, bit=bit, ids=[]))
    v, nr, uv, f = (D[f'{i}_{a}'] for a in 'vntf'); R = M[:3, :3]; w = nr @ R.T; V.append(v @ R.T + M[:3, 3] + move); N.append(w / np.linalg.norm(w, axis=1, keepdims=True)); U.append(uv); B.append(np.full(len(v), k)); F.append(f + n); n += len(v)
# the ropes and chains follow the crossbows when those tilt: a group for either row, those to the windlass and those to the rails, and one for the rod that ties the lower row
ends = [-.26, -.17, -.05, .05, .17, .26]; order = {(1, 1): 0, (0, 1): 1, (0, 2): 2, (1, 2): 3, (0, 3): 4, (1, 3): 5}; runs = []
for r, c, kd, M in bows():
    a = (M @ np.array([0, TALL/2-.045, BUTT-.052, 1]))[:3]; out = c in (0, 4)
    runs.append((f"line{r}{'out' if out else 'in'}", a, np.array([np.sign(XS[c])*.70, .71, -.94]) if out else np.array([ends[order[r, c]], AXLE[0]+.035, AXLE[1]+.02])))
def line(v):
    def far(a, b): t = np.clip((v-a) @ (b-a) / ((b-a) @ (b-a)), 0, 1); return np.linalg.norm(v - a - t[:, None]*(b-a), axis=1).mean()
    return min(runs, key=lambda r: far(*r[1:]))[0]
last = max(i for i, p in enumerate(parts) if p == 'lines')
count = {'bow:long': 0, 'bow:short': 0}; slot = {'bow:long': [0, 2, 4, 5, 7, 9], 'bow:short': [1, 3, 6, 8]}
for i, p in enumerate(parts):
    if p in ('string', 'bolt', 'claw', 'cord'): continue
    for j, M in enumerate(D[f'{i}_m']):
        if p == 'wheel': Q = M.copy(); Q[:3, 3] = 0; put('wheel' + 'RL'[j], 0, i, Q, (0, 0, 0))
        elif p in ('drum', 'lever'): put(p, 0, i, M, (0, 0, 0))
        elif p.startswith('bow:'): put('bow%d' % slot[p][j], 1, i, M)
        elif p == 'lines': put('tie' if i == last else line(D[f'{i}_v'] @ M[:3, :3].T + M[:3, 3]), 1, i, M)
        else: put(p, 0, i, M)
V, N, U, B, F = map(np.concatenate, (V, N, U, B, F)); print(len(groups), 'groups', len(F), 'triangles', len(V), 'points', V.min(0), V.max(0)); assert len(groups) <= 32 and len(V) < 65536
c = np.asarray(Image.open('out/game_color.png').convert('RGB'), np.float32); ao = np.asarray(Image.open('out/game_orm.png').convert('RGB').getchannel(0), np.float32)[..., None] / 255; im = Image.fromarray(np.uint8(np.clip(c * (.5 + .5 * ao) * 1.04, 0, 255))).resize((1536, 1536), 1); buf = io.BytesIO(); im.save(buf, 'JPEG', quality=86)
views, acc, data = [], [], b''
def view(b):
    global data; data += b'\0' * (-len(data) % 4); views.append(dict(buffer=0, byteOffset=len(data), byteLength=len(b))); data += b; return len(views) - 1
def attr(a, t, ct, **k): acc.append(dict(bufferView=view(a.tobytes()), componentType=ct, type=t, count=len(a), **k)); return len(acc) - 1
P = V.astype('f4'); at = dict(POSITION=attr(P, 'VEC3', 5126, min=P.min(0).tolist(), max=P.max(0).tolist()), NORMAL=attr(N.astype('f4'), 'VEC3', 5126), TEXCOORD_0=attr(np.uint16(np.round(np.clip(U, 0, 1)*65535)), 'VEC2', 5123, normalized=True), _BONES=attr(np.uint8(np.c_[B, B*0, B*0, B*0]), 'VEC4', 5121), _BLEND=attr(np.uint8(np.c_[B*0+255, B*0, B*0, B*0]), 'VEC4', 5121, normalized=True))
q = np.uint16(F).ravel(); idx = attr(q, 'SCALAR', 5123); img = view(buf.getvalue()); data += b'\0' * (-len(data) % 4)
j = dict(asset=dict(version='2.0', generator='The Last Bell'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(name='volley', mesh=0, extras=dict(groups=groups, count=len(parts)))], meshes=[dict(primitives=[dict(attributes=at, indices=idx, material=0)])], materials=[dict(pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicFactor=0, roughnessFactor=.82))], images=[dict(bufferView=img, mimeType='image/jpeg')], textures=[dict(source=0)], buffers=[dict(byteLength=len(data))], bufferViews=views, accessors=acc)
s = json.dumps(j, separators=(',', ':')).encode(); s += b' ' * (-len(s) % 4); out = sys.argv[1] + '/volley.glb'; open(out, 'wb').write(struct.pack('<5I', 0x46546c67, 2, 28 + len(s) + len(data), len(s), 0x4e4f534a) + s + struct.pack('<2I', len(data), 0x4e4942) + data); print(out, len(data)//1000, 'KB')
