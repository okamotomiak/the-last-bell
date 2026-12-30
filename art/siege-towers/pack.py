# python3 pack.py wood|iron STOREYS <folder with game.npz and its pictures> out.glb: one mesh in the form src/game/view/siege.ts reads.
# lighten.mjs makes the last step. The first stone tower is packed by ../bastion/pack.py, which this follows.
import sys, json, io, struct, numpy as np; from PIL import Image
kind, storeys, src, out = sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4]; iron = kind == 'iron'; D_ = 1.79*(storeys - 3) if iron else 1.465*(storeys - 2)
D = np.load(src + '/game.npz'); parts = [str(p) for p in D['parts']]; V, N, U, B, F, S, groups, n = [], [], [], [], [], [], [], 0
WS = 1.16 if iron else 1.; R0 = .64 if iron else (.40, .47, .50)[storeys - 2]; WR = R0*WS; LIFT = np.array([0, WR - R0, 0]); SPLIT = 2.35 + D_/2
def bit(l):
    if l in ('wheelLF', 'wheelRF'): return 4
    if l[:5] == 'wallF': return 2
    return int(l == 'roof' or l[:3] == 'pal' or l[:4] == 'flag' or l == 'bridge' if iron else l[:4] == 'rail' or l == 'bridge')
def put(label, v, nr, uv, f, s):
    global n; k = next((j for j, g in enumerate(groups) if g['label'] == label), None)
    if k is None: k = len(groups); groups.append(dict(label=label, bit=bit(label), ids=[]))
    V.append(v); N.append(nr/np.linalg.norm(nr, axis=1, keepdims=True)); U.append(uv); B.append(np.full(len(v), k)); F.append(f + n); S.append(s); n += len(v)
for i, p in enumerate(parts):
    if p == 'chain': continue
    v0, n0, uv, f = (D[f'{i}_{a}'] for a in 'vntf')
    for j, M in enumerate(D[f'{i}_m']):
        w = v0 @ M[:3, :3].T + M[:3, 3]; nr = n0 @ np.linalg.inv(M[:3, :3]); s = .30 + .70*np.clip(D[f'{i}_s'][j], 0, 1)**.9; c = w.mean(0); l = p; at = LIFT
        if p == 'wheel': c = M[:3, 3]; l = 'wheel' + ('L' if c[0] < 0 else 'R') + ('M' if abs(c[2]) < .1 else 'F' if c[2] > 0 else 'B'); w = (w - c)*[1, WS, WS] + [c[0], WR, c[2]]; at = 0; s = np.maximum(s, .55)**.3
        elif p == 'bridge': at = 0                       # about its hinge, lying out ahead
        elif p == 'post': l += 'L' if c[0] < 0 else 'R'
        elif iron:
            if p[:4] == 'flag': h = M[:3, 3]; w = (w - h)*1.35 + h
            elif p == 'gallery': l = 'floor'
            elif p == 'wallF': l += ('L' if c[0] < 0 else 'R') + ('0' if c[1] < SPLIT else '1')   # the stone on the front breaks into four
            elif p[:4] == 'wall': l += '0' if c[1] < SPLIT else '1'
        put(l, w + at, nr, uv, f, s)
V, N, U, B, F, S = map(np.concatenate, (V, N, U, B, F, S)); print(len(groups), 'groups', len(F), 'triangles', len(V), 'points', V.min(0), V.max(0)); assert len(groups) <= 32
c = np.array(Image.open(src + '/game_color.png').convert('RGB'), np.float32)
# the walls of stone are seen from inside only when they fall: rough courses of rubble there instead of one bare slab
rng = np.random.default_rng(4); Z = c.shape[0]
for i, p in enumerate(parts):
    if not iron or p[:4] != 'wall' or len(D[f'{i}_v']) > 100 or np.ptp(D[f'{i}_v'], 0).max() < 2: continue
    v, uv, f = (D[f'{i}_{a}'] for a in 'vtf'); k = 0 if np.ptp(v[:, 0]) > 1 else 2
    for t in f:
        if np.linalg.norm(np.cross(v[t[1]] - v[t[0]], v[t[2]] - v[t[0]])) < 3: continue
        A = np.c_[v[t][:, [k, 1]], np.ones(3)]; q = uv[t]*Z; G = np.linalg.inv(np.c_[q, np.ones(3)]) @ A      # from the picture to metres along the wall
        lo, hi = np.floor(q.min(0)).astype(int) - 2, np.ceil(q.max(0)).astype(int) + 3; lo = np.maximum(lo, 0); hi = np.minimum(hi, Z); X, Y = np.meshgrid(np.arange(lo[0], hi[0]), np.arange(lo[1], hi[1])); B_ = np.stack([X + .5, Y + .5, X*0 + 1.], -1)
        w = B_ @ np.linalg.inv(np.c_[q, np.ones(3)]); inside = (w > -.02).all(-1); m = B_ @ G; row = np.floor(m[..., 1]/.27); along = m[..., 0]/.46 + .5*(row % 2) + .13*np.sin(row*7); col = np.floor(along)
        edge = np.minimum(np.abs(m[..., 1]/.27 - row - .5) - .5, 0)*-.27; side = (.5 - np.abs(along - col - .5))*.46; gap = np.clip(np.minimum(edge, side)/.022, 0, 1); tone = .62 + .5*np.modf(np.abs(np.sin(row*12.99 + col*78.2)*4375.5))[0]
        grain = 1 + .16*(rng.random(m.shape[:2]) - .5); px = (np.array([92, 88, 82])*(tone*grain)[..., None])*(.35 + .65*gap[..., None]); s_ = c[lo[1]:hi[1], lo[0]:hi[0]]; s_[inside] = px[inside]
ao = np.asarray(Image.open(src + '/game_orm.png').convert('RGB').getchannel(0), np.float32)[..., None]/255; im = Image.fromarray(np.uint8(np.clip(c*(.55 + .45*ao)*1.04, 0, 255))).resize((1536, 1536), 1); buf = io.BytesIO(); im.save(buf, 'JPEG', quality=86)
views, acc, data = [], [], b''
def view(b):
    global data; data += b'\0'*(-len(data) % 4); views.append(dict(buffer=0, byteOffset=len(data), byteLength=len(b))); data += b; return len(views) - 1
def attr(a, t, ct, **k): acc.append(dict(bufferView=view(a.tobytes()), componentType=ct, type=t, count=len(a), **k)); return len(acc) - 1
P = V.astype('f4'); four = lambda a: np.uint8(np.c_[a, B*0, B*0, B*0])
at = dict(POSITION=attr(P, 'VEC3', 5126, min=P.min(0).tolist(), max=P.max(0).tolist()), NORMAL=attr(np.c_[np.int8(np.round(N*127)), np.zeros(len(N), 'i1')], 'VEC3', 5120, normalized=True), TEXCOORD_0=attr(np.uint16(np.round(np.clip(U, 0, 1)*65535)), 'VEC2', 5123, normalized=True), _BONES=attr(four(B), 'VEC4', 5121), _BLEND=attr(four(B*0 + 255), 'VEC4', 5121, normalized=True), _SKY=attr(four(np.round(S*255)), 'VEC4', 5121, normalized=True))
views[acc[1]['bufferView']]['byteStride'] = 4
idx = attr(np.uint32(F).ravel(), 'SCALAR', 5125); img = view(buf.getvalue()); data += b'\0'*(-len(data) % 4); name = ('bastion' if iron else 'tower') + ('' if storeys == (3 if iron else 2) else '-%d' % storeys)
j = dict(asset=dict(version='2.0', generator='The Last Bell'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[0])], nodes=[dict(name=name, mesh=0, extras=dict(groups=groups, count=len(parts)))], meshes=[dict(primitives=[dict(attributes=at, indices=idx, material=0)])], materials=[dict(pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicFactor=0, roughnessFactor=.82))], images=[dict(bufferView=img, mimeType='image/jpeg')], textures=[dict(source=0)], buffers=[dict(byteLength=len(data))], bufferViews=views, accessors=acc)
s = json.dumps(j, separators=(',', ':')).encode(); s += b' '*(-len(s) % 4); open(out, 'wb').write(struct.pack('<5I', 0x46546c67, 2, 28 + len(s) + len(data), len(s), 0x4e4f534a) + s + struct.pack('<2I', len(data), 0x4e4942) + data); print(out, len(data)//1000, 'KB')
