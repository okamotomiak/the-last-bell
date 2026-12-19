"""Bake curved sprays in Blender. Only the composite renders are used in Edrun."""

import os
import random
import sys
from math import cos, pi, sin

import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint import expose, studio

bpy.ops.wm.read_factory_settings(use_empty=True)
s = studio()
s.view_settings.exposure = 1.48
s.world.color = (0.74, 0.94, 1.03)
names = [
    "GS Conifer small A 1",
    "GS Conifer small A 2",
    "GS Forest young A 01",
    "GS Forest young A 02",
    "GS Forest young A 03",
]
with bpy.data.libraries.load(os.path.abspath("geoscatter_plantlibrary.blend")) as (src, dst):
    dst.objects = names.copy()
parts = [(o.data, o.dimensions.z) for o in dst.objects]
wood = bpy.data.materials.new("bark")
wood.diffuse_color = (0.031, 0.015, 0.006, 1)


def branch(points):
    g = bpy.data.curves.new("wood", "CURVE")
    g.dimensions = "3D"
    g.bevel_depth = 0.01
    g.bevel_resolution = 1
    g.materials.append(wood)
    a = g.splines.new("POLY")
    a.points.add(len(points) - 1)
    for p, (x, y, z, r) in zip(a.points, points):
        p.co = (x, y, z, 1)
        p.radius = r
    return bpy.data.objects.new("stalk", g)


def spray(i):
    r = random.Random(657 + i)
    objects = []

    def add(o):
        objects.append(o)
        s.collection.objects.link(o)

    def sprig(k, x, y, z, ang, size, width):
        data, ht = parts[k]
        q = bpy.data.objects.new("spray", data)
        add(q)
        q.location = (x, y, z)
        q.scale = (size * width / ht, size * 0.5 / ht, size / ht)
        q.rotation_mode = "ZXY"
        q.rotation_euler = (r.uniform(-0.15, 0.15), ang, r.uniform(0, pi * 2))

    def x(t):
        return 0.018 * sin(10 * t + i) * t

    add(branch([(x(t), 0.02, t, 0.61 * (1 - t) ** 1.64) for t in [0, 0.23, 0.4, 0.59, 0.7, 0.85, 0.96]]))
    if i < 2:
        sprig(i, 0, 0, 0.08, 0, 0.875, 0.58)
        for j in range(7 if i == 0 else 5):
            for side in [1, -1]:
                t = 0.054 + j * 0.098 + r.random() * 0.054
                a = side * (r.uniform(0.72, 1.1) if i == 0 else r.uniform(0.68, 0.87))
                length = (0.46 if i == 0 else 0.459) * (1 - t * 0.62)
                sprig(0, x(t), r.uniform(-0.04, 0.04), t, a, length, r.uniform(0.61, 0.92))
    else:
        for j in range(9):
            for side in [-1, 1]:
                t = 0.072 + j * 0.073 + r.random() * 0.08
                a = side * r.uniform(0.59, 1.22)
                length = (0.39 + 0.103 * sin(4.1 * t) - 0.18 * t) * r.uniform(0.8, 1.02)
                sprig(r.choice([3, 4]), x(t), r.uniform(-0.04, 0.04), t, a, length, 0.98)
                sprig(2, x(t), -0.04, t, a * 0.47, length * 0.97, 1)
        sprig(4, 0, 0, 0.38, 0, 0.574, 1)
    expose(s, 16 + i, (0, -5, 0.5), (0, 0, 0.5), 1.03)
    for o in objects:
        bpy.data.objects.remove(o, do_unlink=True)


for i in range(3):
    spray(i)
# A full frame of overlapping, fissured strips for the live trunks.
s.view_settings.exposure = -0.67
r = random.Random(11)
v = []
faces = []
ids = []
for col in range(93):
    x = col / 90 - 0.51
    start = len(v)
    for j in range(92):
        t = j / 88 - 0.019
        wave = 0.01 * sin(t * 12 + 2 * cos(13 * x)) + 0.005 * sin(t * 22 + 4 * x) + r.uniform(-0.0016, 0.0016)
        if j == 0 or r.random() < 0.082:
            depth = r.uniform(-0.012, 0.004)
        y = depth + r.uniform(-0.0017, 0.0017)
        for dx, dy in [(0, 0.026), (0.0016, y + 0.005), (0.007, y), (0.012, y + 0.002), (0.014, 0.026)]:
            v.append((x + wave + dx, dy, t))
        if j == 0:
            continue
        p = start + j * 5
        if j == 1 or r.random() < 0.077:
            color = r.randrange(5)
        for k in range(4):
            a = p + k
            faces.append((a - 5, a - 4, a + 1, a))
            ids.append(color)
g = bpy.data.meshes.new("scales")
g.from_pydata(v, [], faces)
for c in [0.15, 0.17, 0.205, 0.235, 0.285]:
    m = bpy.data.materials.new("bark")
    m.diffuse_color = (c, c * 0.69, c * 0.48, 1)
    g.materials.append(m)
for f, i in zip(g.polygons, ids):
    f.material_index = i
s.collection.objects.link(bpy.data.objects.new("timber", g))
expose(s, 19, (0, -5, 0.5), (0, 0, 0.5), 1.0)
