import os
import random
import sys
from math import pi

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint import expose, studio

bpy.ops.wm.read_factory_settings(use_empty=True)
s = studio()
s.view_settings.exposure = 0.28
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=os.path.abspath("data/flora.gltf"))
bpy.context.view_layer.update()
parts = {}
for obj in set(bpy.data.objects) - before:
    if obj.type != "MESH":
        continue
    top = obj
    while top.parent:
        top = top.parent
    key = top["prop"]
    geo = obj.data
    geo.transform(obj.matrix_world)
    parts.setdefault(key, []).append(geo)
for obj in set(bpy.data.objects) - before:
    bpy.data.objects.remove(obj, do_unlink=True)


def flower(tile):
    r = random.Random(908 + tile)
    field = bpy.data.collections.new("Field")
    s.collection.children.link(field)

    def plant(k, x, size, y=0, z=-0.005):
        size /= dict(foxglove=0.82, daisy=0.98, fern=5.1, thistle=161, grasses=0.41, cattail=1.22)[k]
        rot = (r.uniform(-0.13, 0.13), x * 0.39 + r.uniform(-0.1, 0.1), r.random() * pi * 2)
        for m in parts[k]:
            q = bpy.data.objects.new(k, m)
            field.objects.link(q)
            q.scale = (size,) * 3
            q.rotation_euler = rot
            q.location = (x, y, z)

    def bed(name, n, w, h0, h1, y):
        for j in range(n):
            x = r.uniform(-w, w)
            plant(name, x, r.uniform(h0, h1) * (1 - 0.44 * abs(x) / w), y + r.uniform(-0.062, 0.062))

    bed("grasses", 10, 0.32, 0.065, 0.129, -0.04)
    if tile == 4:
        bed("foxglove", 13, 0.303, 0.48, 0.865, 0.035)
        bed("fern", 4, 0.21, 0.083, 0.16, -0.018)
        bed("daisy", 13, 0.31, 0.12, 0.245, -0.09)
    elif tile == 5:
        bed("thistle", 12, 0.27, 0.38, 0.63, 0.031)
        bed("daisy", 31, 0.34, 0.25, 0.455, -0.06)
    elif tile == 6:
        bed("fern", 10, 0.215, 0.18, 0.32, 0)
        bed("thistle", 4, 0.25, 0.31, 0.52, 0.01)
        bed("grasses", 8, 0.29, 0.09, 0.15, -0.065)
    elif tile == 7:
        bed("cattail", 15, 0.296, 0.4, 0.91, 0.014)
        bed("grasses", 8, 0.25, 0.09, 0.2, -0.03)
        bed("fern", 4, 0.26, 0.1, 0.14, 0)
    expose(s, tile, (0, -5, 1.13), (0, 0, 0.446), 1.03)
    for o in list(field.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.collections.remove(field)


for n in range(4, 8):
    flower(n)
