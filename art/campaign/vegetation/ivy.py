import math
import os
import random
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint import expose, studio

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
with bpy.data.libraries.load(os.path.abspath("bagapie/BagaPie_IvyGenerator.blend")) as (src, dest):
    dest.node_groups = ["BagaPie_Ivy_Generator"]
    dest.objects = ["BagaPie_Ivy_1", "BagaPie_Ivy_2"]
group = dest.node_groups[0]
assets = bpy.data.collections.new("BagaPie_Ivy_Assets")
for a in dest.objects:
    assets.objects.link(a)


def ob(name, data, collection):
    o = bpy.data.objects.new(name, data)
    collection.objects.link(o)
    return o


def coll(name):
    c = bpy.data.collections.new(name)
    scene.collection.children.link(c)
    return c


target = coll("Wall")
bpy.ops.mesh.primitive_cube_add(location=(0, 0.5, 1.7))
wall = bpy.context.object
wall.scale = (4, 0.5, 2.1)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
target.objects.link(wall)


def ivy(x, z, values):
    em = coll("Ivy source")
    anchor = ob("Ivy_Parent", None, em)
    anchor.location = (x, -0.05, z)
    me = bpy.data.meshes.new("BagaPie_Ivy")
    me.from_pydata([(0, 0, 0)], [], [])
    iv = ob("Ivy", me, scene.collection)
    iv.parent = anchor
    m = iv.modifiers.new("BagaPie_Ivy_Generator", "NODES")
    m.node_group = group
    for k, v in {9: target, 16: assets, 17: em, **values}.items():
        m.properties.inputs[f"Input_{k}"]["value"] = v
    return iv


s = studio()
s.view_settings.exposure = 0.35
wall.hide_render = True


def bed(i):
    plans = [
        [
            (-0.7, 1, 0.63, 2.2),
            (0.09, 0.36, 0.85, 0.95),
            (-0.37, 1.95, 0.51, 1.4),
            (-0.08, 2.66, 0.45, 0.67),
            (0.76, 0.48, 0.35, 1.04),
        ],
        [
            (-0.67, 1.44, 0.42, 3),
            (-0.21, 2.1, 0.73, 1.75),
            (0.55, 2.6, 0.69, 0.89),
            (0.8, 2.1, 0.3, 0.9),
            (-1.03, 2.4, 0.3, 1.1),
        ],
        [(-0.13, 1.14, 0.46, 2.5), (-0.1, 2.2, 0.49, 1.12), (0.21, 0.49, 0.51, 1.3), (0.41, 1.8, 0.36, 0.96)],
        [
            (-0.84, 0.66, 0.44, 1.62),
            (0.65, 0.56, 0.58, 1.29),
            (0.86, 1.39, 0.27, 0.81),
            (-0.59, 1.49, 0.47, 0.71),
            (-0.14, 0.41, 0.78, 0.86),
        ],
    ]
    rand = random.Random(326 + i)
    vines = [ivy(x, z, {3: r, 5: h, 6: 7, 8: 0.28, 19: 0.665, 10: 38.0, 20: 0.19}) for x, z, r, h in plans[i]]
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    items = []
    for a in deps.object_instances:
        if not a.is_instance or a.parent.original not in vines:
            continue
        M = a.matrix_world.copy()
        x, y, z = M.translation
        if y > 0 or abs(x) > 1.365 or z > 2.94 or z < 0.02:
            continue
        if i == 1:
            if (
                z
                < 1.95
                + 0.45 * math.sin(8 * x + 1)
                + 0.22 * math.sin(17 * x)
                - 1.2 * math.exp(-(((x + 0.63) / 0.19) ** 2))
                and abs(x + 0.72) > 0.11
            ):
                continue
        if i == 0 and x > -0.47 + math.sin(z * 3.8) * 0.26 + 0.28 * z and z > 0.66 + 0.28 * math.sin(6 * x):
            continue
        if i == 2 and abs(x - 0.12 * math.sin(4 * z)) > 0.52 - 0.125 * z + 0.1 * math.sin(z * 7):
            continue
        if i == 3 and z > 0.35 + 1.36 * abs(x) + 0.25 * math.sin(x * 6):
            continue
        items.append((a.object.original, M))
    assert items, "Check BagaPie Ivy Generator inputs and Blender version"
    for v in vines:
        bpy.data.objects.remove(v, do_unlink=True)
    clones = []
    for a, t in items:
        p = ob("leaf", a.data, scene.collection)
        p.matrix_world = t
        p.location.y -= rand.random() * 0.04
        clones.append(p)
    print("card", i, "ivy clusters", len(items))
    expose(s, i, (0, -7, 1.52), (0, 0, 1.52), 3.25)
    for o in clones:
        bpy.data.objects.remove(o, do_unlink=True)


for i in range(4):
    bed(i)
