"""Blender background script. Pass the intact church bell and output GLB after --."""
import bpy
import bmesh
import sys

src, dst = sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
body, = [o for o in bpy.context.scene.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply()
mesh = bmesh.new()
mesh.from_mesh(body.data)
bmesh.ops.remove_doubles(mesh, verts=list(mesh.verts), dist=0.00005)
# The cast rests on the bench. Remove the hanging clapper inside the lip.
bmesh.ops.delete(mesh, geom=[v for v in mesh.verts if v.co.xy.length < .065 and v.co.z < .072], context='VERTS')
bmesh.ops.recalc_face_normals(mesh, faces=list(mesh.faces))
mesh.to_mesh(body.data)
mesh.free()
body.name = 'Osk - practice casting'
# A wedge that narrows into the waist, cut through the actual outer skin.
# The fracture changes direction where it crosses the moulded bands.
profile = [(-.206,0,.010),(-.149,-.005,.009),(-.136,.003,.007),(-.119,-.004,.006),
           (-.108,.004,.006),(-.082,.008,.005),(-.066,.016,.004),(-.048,.013,.004),
           (-.031,.018,.003),(-.015,.014,.002),(.016,.023,.0003)]
vertices, faces = [], []
for i,(z,x,w) in enumerate(profile):
    for y in (-.25,-.048):
        for side in (-1,1):
            vertices.append((x+w*side+.24*y,y,z))
    if i:
        base = 4*(i-1)
        for a,b in [(0,1),(1,3),(3,2),(2,0)]:
            faces.append((base+a,base+b,base+b+4,base+a+4))
n=len(vertices)
faces.extend([(0,2,3,1),(n-4,n-3,n-1,n-2)])
geo=bpy.data.meshes.new('Split')
geo.from_pydata(vertices, [], faces)
cutter=bpy.data.objects.new('Split',geo)
bpy.context.collection.objects.link(cutter)
inner=bpy.data.materials.new('Fracture inside')
inner.diffuse_color=(.029,.016,.007,1)
body.data.materials.append(inner)
geo.materials.append(inner)
boolean=body.modifiers.new('Cast fracture','BOOLEAN')
boolean.object=cutter
boolean.operation='DIFFERENCE'
boolean.solver='EXACT'
boolean.material_mode='TRANSFER'
bpy.ops.object.modifier_apply(modifier=boolean.name)
bpy.data.objects.remove(cutter,do_unlink=True)
assert len(body.data.polygons)>1300 and any(p.material_index==1 for p in body.data.polygons)
for p in body.data.polygons:
    p.use_smooth=p.material_index==0
bpy.ops.export_scene.gltf(filepath=dst,export_format='GLB',use_selection=True,export_cameras=False,export_lights=False)
