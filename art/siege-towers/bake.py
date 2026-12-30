# python3 bake.py hi|game  -> out/<name>.npz and its pictures
import bpy, sys, os, time
import numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib; tower = importlib.import_module(os.environ.get("MODEL", "tower")); from geo import *; from tower import STONE, HIDE, CLOTH, COAL
def outward(g):
    """turn round every closed shell whose faces look inward: the game draws only one side"""
    par = list(range(len(g.V)))
    def find(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for f in g.F:
        for a, b in zip(f, f[1:]): par[find(a)] = find(b)
    vol = {}; edges = {}; mid = {}
    for f in g.F:
        r = find(f[0]); o = mid.setdefault(r, g.V[f[0]])
        for a, b in zip(f[1:], f[2:]): vol[r] = vol.get(r, 0) + np.dot(g.V[f[0]] - o, np.cross(g.V[a] - o, g.V[b] - o))
        for a, b in zip(f, [*f[1:], f[0]]): edges.setdefault(r, set()).symmetric_difference_update({(min(a, b), max(a, b))})
    bad = {r for r, v in vol.items() if v < 0}; open_ = {r for r in vol if edges[r]}; g.F = [list(f)[::-1] if find(f[0]) in bad else f for f in g.F]; return len(bad), len(open_ & bad)
name = sys.argv[1]; hi = name == 'hi'; SIZE = int(sys.argv[2]) if len(sys.argv) > 2 else (4096 if hi else 2048); os.makedirs(os.environ.get('OUT', 'out'), exist_ok=True); t0 = time.time()
P = tower.build(hi); RL = T(0, *tower.HINGE, rx=-(pi/2 - tower.LEAN)); STAND = [RL if p == 'bridge' else np.eye(4) for _, p, _, _ in P]   # the ramp is baked where it leans
P.append(('chain', 'chain', tower.link(hi), [T(9)])); STAND.append(np.eye(4))
for _, part, g, _ in P:
    k = outward(g)
    if k[0]: print('turned round', part, k)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def mesh(nm, gs, attrs):
    g = join(gs); me = bpy.data.meshes.new(nm); me.from_pydata(g.V.tolist(), [], g.F); me.update()
    if attrs:
        for k, v in (('grain', g.G), ('axis', g.A), ('tint', g.C)): me.attributes.new(k, 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.asarray(v, np.float32).ravel())
        me.attributes.new('kind', 'FLOAT', 'POINT').data.foreach_set('value', g.K.astype(np.float32)); me.attributes.new('own', 'FLOAT', 'POINT').data.foreach_set('value', np.concatenate([np.full(len(a.V), (i*.618) % 1) for i, a in enumerate(gs)]).astype(np.float32))
    ob = bpy.data.objects.new(nm, me); sc.collection.objects.link(ob); return ob
# each loose shell gets its own plank, so split the pieces for `own`
A = mesh('tower', [g.moved(S @ at[0]) for (_, _, g, at), S in zip(P, STAND)], True); rest = [g.moved(S @ M) for (_, _, g, at), S in zip(P, STAND) for M in at[1:]]; B = mesh('rest', rest, False)
me = A.data; F = np.array([len(f.vertices) for f in me.polygons]); print('faces', len(F), 'tris', (F-2).sum())
# a number per connected shell
par = np.arange(len(me.vertices)); 
def find(i):
    while par[i] != i: par[i] = par[par[i]]; i = par[i]
    return i
for e in me.edges: a, b = find(e.vertices[0]), find(e.vertices[1]); par[a] = b
roots = np.array([find(i) for i in range(len(par))]); u = np.unique(roots, return_inverse=True)[1]; me.attributes['own'].data.foreach_set('value', ((u*.61803) % 1).astype(np.float32))
bpy.context.view_layer.objects.active = A; A.select_set(True)
for p in me.polygons: p.use_smooth = True
me.set_sharp_from_angle(angle=.7)
me.uv_layers.new(name='uv'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.1, island_margin=0, area_weight=0, correct_aspect=True, scale_to_bounds=False); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=.0012 if hi else .0016)
bpy.ops.object.mode_set(mode='OBJECT'); print('uv', time.time()-t0)
# ---- the material, from the picture of textures ----
mt = bpy.data.materials.new('m'); mt.use_nodes = True; N, L = mt.node_tree.nodes, mt.node_tree.links; N.clear()
def nd(t, **k):
    n = N.new('ShaderNode' + t)
    for a, b in k.items(): setattr(n, a, b)
    return n
def put(s, v):
    if hasattr(v, 'is_output'): L.new(v, s)
    else: s.default_value = v if not isinstance(v, tuple) or len(v) != 3 or s.type != 'RGBA' else (*v, 1)
def M(op, a, b=0., c=0., clamp=False): n = nd('Math', operation=op, use_clamp=clamp); put(n.inputs[0], a); put(n.inputs[1], b); put(n.inputs[2], c); return n.outputs[0]
def VM(op, a, b=(0., 0., 0.)): n = nd('VectorMath', operation=op); put(n.inputs[0], a); put(n.inputs[1], b); return n.outputs['Value' if op == 'DOT_PRODUCT' else 'Vector']
def mix(f, a, b, mode='MIX'): n = nd('Mix', data_type='RGBA', blend_type=mode, clamp_result=False); put(n.inputs[0], f); put(n.inputs[6], a); put(n.inputs[7], b); return n.outputs[2]
def attr(n, o): a = nd('Attribute', attribute_name=n); return a.outputs[o]
def noise(v, scale, det=3., rough=.6): n = nd('TexNoise'); put(n.inputs['Vector'], VM('MULTIPLY', v, scale)); put(n.inputs['Scale'], 1.); put(n.inputs['Detail'], det); put(n.inputs['Roughness'], rough); return n.outputs[0]
def ramp(v, a, b): n = nd('MapRange', interpolation_type='SMOOTHSTEP'); put(n.inputs[0], v); put(n.inputs[1], a); put(n.inputs[2], b); return n.outputs[0]
def xyz(x, y, z=0.): n = nd('CombineXYZ'); put(n.inputs[0], x); put(n.inputs[1], y); put(n.inputs[2], z); return n.outputs[0]
def tile(f, u, v): n = nd('TexImage', extension='MIRROR', interpolation='Cubic'); n.image = bpy.data.images.load(os.path.abspath(f'tiles/{f}.png')); L.new(xyz(u, v), n.inputs[0]); return n.outputs[0]
G, AX, C, K, OWN = attr('grain', 'Vector'), attr('axis', 'Vector'), attr('tint', 'Vector'), attr('kind', 'Fac'), attr('own', 'Fac'); sp = nd('SeparateXYZ'); L.new(G, sp.inputs[0]); gx, gy, gz = sp.outputs
geo = nd('NewGeometry'); TN = geo.outputs['True Normal']; AOn = nd('AmbientOcclusion', samples=16); AOn.inputs['Distance'].default_value = .22; ao = AOn.outputs['AO']
near = nd('AmbientOcclusion', samples=16); near.inputs['Distance'].default_value = .06; crev = near.outputs['AO']
bv = nd('Bevel', samples=8); bv.inputs['Radius'].default_value = .010; edge = ramp(M('SUBTRACT', 1., VM('DOT_PRODUCT', bv.outputs[0], TN)), .02, .22)
is_ = lambda k: M('COMPARE', K, float(k), .1)
across = M('ADD', gx, gy); lum = lambda c: (lambda n: (L.new(c, n.inputs[0]), n.outputs[0])[1])(nd('RGBToBW'))
# wood: one plank of four, along the grain; fine fibres and splits drawn on top because the picture is small
def plank(f, long, tall): row = M('FLOOR', M('MULTIPLY', OWN, 3.999)); v = M('PINGPONG', M('DIVIDE', across, tall), 1.); return tile(f, M('ADD', M('DIVIDE', gz, long), M('MULTIPLY', OWN, 37.)), M('DIVIDE', M('ADD', row, M('ADD', M('MULTIPLY', v, .94), .03)), 4.))
fib = noise(G, (210., 210., 5.), 3.); fib2 = noise(G, (45., 45., 1.2), 4.); crackn = noise(G, (13., 13., .5), 2., .5); crack = M('SUBTRACT', 1., ramp(M('ABSOLUTE', M('SUBTRACT', crackn, .56)), .0, .022)); crack = M('MULTIPLY', crack, ramp(noise(G, (5., 5., 1.), 1.), .36, .50))
dark = M('LESS_THAN', VM('DOT_PRODUCT', C, (1., 0., 0.)), .225); oak = mix(dark, mix(M('GREATER_THAN', OWN, .55), plank('oak', .95, .17), plank('wheel', .95, .17)), plank('black', .95, .17)); redd = 0.
tone_ = VM('SCALE', C); tone_.node.inputs[3].default_value = 4.2
wood = mix(1., oak, mix(.55, (.95, .95, .95), tone_), 'MULTIPLY'); wood = mix(1., wood, (1.55, 1.5, 1.45), 'MULTIPLY')
grainy = M('ADD', M('MULTIPLY', fib, 1.15), M('MULTIPLY', fib2, 2.4)); gr = nd('CombineColor'); [L.new(M('ADD', -.76, grainy), i) for i in gr.inputs[:3]]; wood = mix(1., wood, gr.outputs[0], 'MULTIPLY'); wood = mix(M('MULTIPLY', crack, .85), wood, (.035, .02, .012))
ends = ramp(M('ABSOLUTE', VM('DOT_PRODUCT', TN, AX)), .80, .93); sx = lambda q, k: M('PINGPONG', M('ADD', M('MULTIPLY', q, 5.5), k), 1.)
endc = mix(ramp(noise(G, (18., 18., 1.), 4.), .3, .7), (.115, .078, .048), (.23, .16, .10)); endc = mix(.25, endc, (.21, .14, .078)); endc = mix(M('MULTIPLY', ramp(noise(G, (55., 55., 1.), 3.), .52, .66), .6), endc, (.05, .032, .02)); wood = mix(ends, wood, endc)
wood = mix(M('MULTIPLY', edge, .62), wood, (.25, .175, .105)); wood = mix(M('MULTIPLY', ramp(noise(TC := nd('TexCoord').outputs['Object'], (3., 3., 3.), 4.), .5, .72), .35), wood, (.055, .037, .023))
# iron: hammered plate, rust in the hollows, bright on the edges
iro = tile('iron', M('MULTIPLY', across, 3.3), M('MULTIPLY', gz, 3.3)); iro = mix(1., iro, VM('MULTIPLY', C, (14., 14., 14.)), 'MULTIPLY'); spot = noise(TC, (38., 38., 38.), 5., .65); iro = mix(M('MULTIPLY', ramp(spot, .53, .74), .55), iro, (.135, .062, .032)); iro = mix(M('MULTIPLY', ramp(noise(TC, (170., 170., 170.), 2.), .55, .75), .3), iro, (.21, .20, .19)); iro = mix(M('MULTIPLY', edge, .7), iro, (.34, .33, .32))
# rope: three strands
ph = M('ADD', M('MULTIPLY', gx, 3.), M('MULTIPLY', gz, M('DIVIDE', 1.05*2*pi, M('MULTIPLY', gy, 3.0)))); st = M('ADD', .5, M('MULTIPLY', M('SINE', ph), .5)); fz = noise(xyz(M('MULTIPLY', M('SINE', gx), .01), M('MULTIPLY', M('COSINE', gx), .01), gz), (900., 900., 260.), 2.)
rop = mix(ramp(st, .0, .55), (.13, .085, .042), C); rop = mix(M('MULTIPLY', M('SUBTRACT', fz, .35), .9), rop, (.50, .39, .25))
pale = mix(ramp(noise(G, (260., 260., 40.), 2.), .3, .7), C, (.36, .32, .26))
CUV = lambda q, n: M('MINIMUM', M('MAXIMUM', q, .02), .98)
def cell(f): c = M('ROUND', gz); cx, cy = M('FLOORED_MODULO', c, 4.), M('FLOOR', M('DIVIDE', c, 4.)); return tile(f, M('DIVIDE', M('ADD', cx, CUV(gx, 4)), 4.), M('SUBTRACT', 1., M('DIVIDE', M('ADD', cy, M('SUBTRACT', 1., CUV(gy, 4))), 4.)))
raw = cell('stone'); fine = noise(TC, (60., 60., 60.), 6., .7); big_ = noise(TC, (9., 9., 9.), 4.); sg = nd('CombineColor'); [L.new(M('ADD', .42, M('MULTIPLY', fine, 1.15)), i) for i in sg.inputs[:3]]; sto = mix(1., raw, sg.outputs[0], 'MULTIPLY'); sto = mix(1., sto, (1.18, 1.18, 1.17), 'MULTIPLY'); sto = mix(M('MULTIPLY', ramp(big_, .52, .72), .30), sto, (.060, .064, .040)); sto = mix(M('MULTIPLY', edge, .22), sto, (.20, .195, .175))
hid = tile('hide', M('MULTIPLY', gx, 1.05), M('MULTIPLY', gy, 1.05)); hid = mix(1., hid, (1.15, 1.0, .92), 'MULTIPLY'); hid = mix(M('MULTIPLY', ramp(big_, .5, .75), .45), hid, (.05, .032, .022))
clo = mix(ramp(noise(G, (300., 300., 300.), 2.), .3, .7), mix(1., C, (.65, .65, .65), 'MULTIPLY'), mix(1., C, (1.25, 1.25, 1.25), 'MULTIPLY')); clo = mix(M('MULTIPLY', ramp(noise(G, (6., 6., 6.), 4.), .55, .62), M('LESS_THAN', VM('DOT_PRODUCT', C, (1., 0., 0.)), .07)), clo, mix(M('GREATER_THAN', VM('DOT_PRODUCT', C, (1., 0., 0.)), .03), clo, (.16, .018, .014)))
coa = mix(ramp(crev, .25, .8), (1.0, .22, .02), (.030, .026, .024)); steelish = is_(IRON); col = mix(is_(IRON), wood, iro); col = mix(is_(ROPE), col, rop); col = mix(is_(PALE), col, pale); col = mix(is_(STONE), col, sto); col = mix(is_(HIDE), col, hid); col = mix(is_(CLOTH), col, clo); col = mix(is_(COAL), col, coa)
dirt = M('MULTIPLY', M('MULTIPLY', M('SUBTRACT', 1., ramp(crev, .20, .80)), .72), M('SUBTRACT', 1., is_(COAL))); col = mix(dirt, col, (.028, .020, .014))
rough = M('ADD', M('MULTIPLY', is_(IRON), M('ADD', -.36, M('MULTIPLY', spot, .3))), .86); rough = M('SUBTRACT', rough, M('MULTIPLY', M('MULTIPLY', edge, is_(IRON)), .12)); metal = M('MULTIPLY', is_(IRON), M('SUBTRACT', .85, M('MULTIPLY', ramp(spot, .53, .74), .6)))
hgt = M('ADD', M('MULTIPLY', M('SUBTRACT', M('ADD', M('MULTIPLY', fib, .35), M('MULTIPLY', M('ADD', fib2, M('MULTIPLY', lum(oak), 4.)), .6)), crack), .004), 0.); hgt = M('MULTIPLY', hgt, M('COMPARE', K, 0., .1)); hgt = M('ADD', hgt, M('MULTIPLY', is_(IRON), M('MULTIPLY', M('ADD', spot, noise(TC, (90., 90., 90.), 3.)), .0011))); hgt = M('ADD', hgt, M('MULTIPLY', is_(ROPE), M('MULTIPLY', st, .004))); hgt = M('ADD', hgt, M('MULTIPLY', is_(STONE), M('MULTIPLY', M('ADD', M('MULTIPLY', lum(raw), 5.), M('MULTIPLY', fine, .9)), .010))); hgt = M('ADD', hgt, M('MULTIPLY', is_(HIDE), M('MULTIPLY', lum(hid), .03)))
bump = nd('Bump'); bump.inputs['Strength'].default_value = 1; bump.inputs['Distance'].default_value = 1; L.new(hgt, bump.inputs['Height']); L.new(bv.outputs[0], bump.inputs['Normal'])
em = nd('Emission'); df = nd('BsdfDiffuse'); L.new(bump.outputs[0], df.inputs['Normal']); out = nd('OutputMaterial'); orm = nd('CombineColor'); L.new(crev, orm.inputs[0]); L.new(rough, orm.inputs[1]); L.new(metal, orm.inputs[2])
im = nd('TexImage'); me.materials.append(mt); B.data.materials.append(bpy.data.materials.new('plain')); N.active = im
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 3 if hi else 4; sc.cycles.use_denoising = False; sc.render.bake.margin = 6; sc.render.bake.use_clear = True; sc.view_settings.view_transform = 'Standard'
def bake(nm, color, kind, src=None):
    n_ = SIZE if nm == 'color' or not hi else SIZE//2; i = bpy.data.images.new(nm, n_, n_, float_buffer=False); i.colorspace_settings.name = 'sRGB' if color else 'Non-Color'; im.image = i; N.active = im; t = time.time()
    for l in list(out.inputs[0].links): L.remove(l)
    if src is not None: L.new(src, em.inputs[0]); L.new(em.outputs[0], out.inputs[0])
    else: L.new(df.outputs[0], out.inputs[0])
    bpy.ops.object.bake(type=kind); i.filepath_raw = os.path.abspath(os.environ.get('OUT', 'out') + f'/{name}_{nm}.png'); i.file_format = 'PNG'; i.save(); print(nm, time.time()-t, flush=True)
bake('color', True, 'EMIT', col); bake('orm', False, 'EMIT', orm.outputs[0]); bake('normal', False, 'NORMAL')
# ---- how much sky every point of the whole tower sees: goes on as a colour of the points, since one texture serves many places ----
B.hide_render = A.hide_render = True; allg = [g.moved(S @ M) for (_, _, g, at), S in zip(P, STAND) for M in at]; W_ = mesh('whole', allg, False); wm = W_.data; wm.color_attributes.new('sky', 'FLOAT_COLOR', 'POINT'); wm.color_attributes.active_color = wm.color_attributes['sky']; wm.materials.append(bpy.data.materials.new('plain2')); bpy.ops.object.select_all(action='DESELECT'); W_.select_set(True); bpy.context.view_layer.objects.active = W_
gp = bpy.data.meshes.new('gp'); gp.from_pydata([(-20, 0, 20), (20, 0, 20), (20, 0, -20), (-20, 0, -20)], [], [(0, 1, 2, 3)]); sc.collection.objects.link(bpy.data.objects.new('gp', gp)); sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.light_settings.distance = 1.6; sc.cycles.samples = 24 if hi else 64
bpy.ops.object.bake(type='AO', target='VERTEX_COLORS'); sky = np.zeros(len(wm.vertices)*4, np.float32); wm.color_attributes['sky'].data.foreach_get('color', sky); sky = sky[::4]; print('sky', sky.min(), sky.mean(), time.time()-t0)
# ---- back to pieces: corners with their normals and texture places ----
nl = len(me.loops); vi = np.zeros(nl, int); me.loops.foreach_get('vertex_index', vi); me.calc_loop_triangles(); tl = np.zeros(len(me.loop_triangles)*3, int); me.loop_triangles.foreach_get('loops', tl); uv = np.zeros(nl*2, np.float32); me.uv_layers['uv'].data.foreach_get('uv', uv); nr = np.zeros(nl*3, np.float32); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3); uv = uv.reshape(-1, 2); co = np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
D = {}; lo = 0; so = 0; tv = vi[tl].reshape(-1, 3)
for i, ((name_, part, g, at), S_) in enumerate(zip(P, STAND)):
    hi_ = lo + len(g.V); pick = (tv[:, 0] >= lo) & (tv[:, 0] < hi_); c = tl.reshape(-1, 3)[pick].ravel(); Mi = np.linalg.inv(S_ @ at[0]); key = np.c_[vi[c], np.round(nr[c]*500), np.round(uv[c]*30000)].astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); q = c[first]
    R = Mi[:3, :3]; n = nr[q] @ R.T; D[f'{i}_v'] = co[vi[q]] @ R.T + Mi[:3, 3]; D[f'{i}_n'] = n / np.linalg.norm(n, axis=1, keepdims=True); D[f'{i}_t'] = uv[q] * [1, -1] + [0, 1]; D[f'{i}_f'] = inv.reshape(-1, 3); D[f'{i}_m'] = np.array(at); D[f'{i}_i'] = vi[q] - lo; D[f'{i}_s'] = np.float32([sky[so + j*len(g.V) + vi[q] - lo] for j in range(len(at))]); so += len(at)*len(g.V); lo = hi_
D['parts'] = np.array([p for _, p, _, _ in P]); D['names'] = np.array([n for n, _, _, _ in P]); np.savez(os.environ.get('OUT', 'out') + f'/{name}.npz', **D); print('done', time.time()-t0)
