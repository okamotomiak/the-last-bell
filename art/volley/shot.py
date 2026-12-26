# python3 shot.py file.glb out.png "ex,ey,ez" "tx,ty,tz" lens w h [samples] [state]
import bpy, sys, os, math; from mathutils import Vector
f, out, e, t, lens, w, h = sys.argv[1:8]; S = int(sys.argv[8]) if len(sys.argv) > 8 else 24
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f); sc = bpy.context.scene
state = sys.argv[9] if len(sys.argv) > 9 else '1'
if ':' in state: # Clip:seconds
    c, at = state.split(':'); sc.render.fps = 30
    for o in list(bpy.data.objects) + [o.data.shape_keys for o in bpy.data.objects if o.type == 'MESH' and o.data.shape_keys]:
        a = o.animation_data
        if not a: continue
        a.action = None; hit = [t for t in a.nla_tracks if t.name == c]
        for tk in a.nla_tracks: tk.mute = tk.name != c
    sc.frame_set(round(float(at)*30))
else:
    for o in bpy.data.objects:
        o.animation_data_clear()
        if o.type == 'MESH' and o.data.shape_keys: o.data.shape_keys.animation_data_clear(); o.data.shape_keys.key_blocks[1].value = float(state)
g = lambda s: Vector([float(x) for x in s.split(',')]); E, T = [Vector((v.x, -v.z, v.y)) for v in (g(e), g(t))]
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); cam.location = E; cam.rotation_euler = (T-E).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = float(lens); sc.camera = cam
for a, p, s in ((60, (3, 5, 5), 3), (25, (-4, 2, 3), 4)): l = bpy.data.lights.new('l', 'AREA'); l.energy = a*9; l.size = s; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = p; o.rotation_euler = (Vector((0,0,1))-Vector(p)).to_track_quat('-Z','Y').to_euler()
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (.6,.65,.7,1); wd.node_tree.nodes['Background'].inputs[1].default_value = .7
sc.render.engine = 'CYCLES'; sc.cycles.samples = S; sc.cycles.use_denoising = True; sc.render.resolution_x = int(w); sc.render.resolution_y = int(h); sc.render.film_transparent = False; sc.render.filepath = os.path.abspath(out); sc.view_settings.view_transform = 'Standard'; bpy.ops.render.render(write_still=True)
