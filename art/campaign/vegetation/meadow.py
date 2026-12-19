"""Measure grass growth habits for the little 3D blades in Act I.
From a private copy of the Plant Library, compare height, lean at half
height and spread at the tip. The game uses population statistics and a render of a mixed planting.
"""

import os
import random
import sys
from math import hypot, pi

import bpy

sets = {
    "lawn": ["GS Lawn mowed 01", "GS Lawn mowed 02", "GS Lawn mowed 03"],
    "meadow": ["GS Grass Clump 01", "GS Grass Clump 02", "GS Grass Clump 03"],
    "bank": ["GS Grass Wild Clump 01", "GS Grass Wild Clump 02"],
    "dry": ["GS Grass Wild Clump Dry 01"],
}
bpy.ops.wm.read_factory_settings(use_empty=True)
with bpy.data.libraries.load(os.path.abspath("geoscatter_plantlibrary.blend")) as (src, dst):
    dst.objects = sum(sets.values(), [])
models = {o.name: o.data for o in dst.objects}


def blades(mesh):
    adj = [[] for _ in mesh.vertices]
    for e in mesh.edges:
        i, j = e.vertices
        adj[i].append(j)
        adj[j].append(i)
    seen = set()
    for i in range(len(adj)):
        if i in seen:
            continue
        q = [i]
        seen.add(i)
        for j in q:
            for k in adj[j]:
                if k not in seen:
                    seen.add(k)
                    q.append(k)
        yield sorted([mesh.vertices[j].co for j in q], key=lambda p: p.z)


for name, source in sets.items():
    heights = []
    for model in source:
        for a in blades(models[model]):
            bot, top = a[0], a[-1]
            height = top.z - bot.z
            if height < 0.018 or bot.z > 0.04:
                continue
            reach = hypot(top.x - bot.x, top.y - bot.y)
            mid = min(a, key=lambda p: abs(p.z - bot.z - height * 0.5))
            bend = hypot(mid.x - bot.x, mid.y - bot.y)
            heights.append((height, reach / height, bend / max(0.001, reach)))

    def quantile(a):
        return [round(sorted(a)[int(t * len(a))], 3) for t in [0.15, 0.5, 0.85]]

    print(name, len(heights), [quantile(v) for v in zip(*heights)])

# A seamless view through the blades for the turf beneath the live grass.
# Keep the same plants across opposite edges, including their shadows.
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint import studio

s = studio()
s.view_settings.exposure = 0.38
s.world.color = (0.67, 0.76, 0.92)
r = random.Random(4431)
s.camera.location = (0, 0, 3)
s.camera.rotation_euler = (0, 0, 0)
span = 1.76
s.camera.data.ortho_scale = span
bpy.ops.mesh.primitive_plane_add(size=span * 3, location=(0, 0, 0.001))
soil = bpy.data.materials.new("sward")
soil.diffuse_color = (0.083, 0.106, 0.026, 1)
soil.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (0.037, 0.046, 0.009, 1)
bpy.context.object.data.materials.append(soil)
for n in range(144):
    name = r.choice(["meadow"] * 4 + ["bank"] + ["lawn"] * 2 + ["dry"])
    data = models[r.choice(sets[name])]
    x, y = [(v + r.random()) / 12 - 0.5 for v in (n % 12, n // 12)]
    a = r.uniform(0, 2 * pi)
    size = r.uniform(0.73, 1.22)
    for i in [-1, 0, 1]:
        for j in [-1, 0, 1]:
            if max(abs(x + i), abs(y + j)) > 0.95:
                continue
            o = bpy.data.objects.new("mound", data)
            o.location = (span * (x + i), span * (y + j), -0.006)
            o.scale = (size, size, size * 0.68)
            o.rotation_euler.z = a
            s.collection.objects.link(o)
s.render.filepath = os.path.abspath("turf.png")
bpy.ops.render.render(write_still=True)
