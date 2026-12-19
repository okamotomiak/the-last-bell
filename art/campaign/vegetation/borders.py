"""Render whole patches from a separately acquired Plant Library. Never export the source meshes."""

import math
import os
import random
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint import expose, studio

bpy.ops.wm.read_factory_settings(use_empty=True)
s = studio()
s.view_settings.exposure = 0.54
beds = [
    # Hedgerow crown, ferny feet
    [
        ("Deciduous bush A 3", 1, 0.0, 0.79),
        ("Deciduous bush A 1", 3, 0.19, 0.42),
        ("Forest ferns A 02", 4, 0.24, 0.15),
    ],
    # Sunny paddock
    [
        ("Grass Wild Clump 01", 5, 0.17, 0.29),
        ("Red poppy 01", 12, 0.295, 0.62),
        ("Clovers 01", 4, 0.34, 0.081),
        ("Daisies", 4, 0.24, 0.095),
    ],
    # Abbey herbal border
    [
        ("Rosemary 2", 1, 0, 0.52),
        ("Rosemary 1", 3, 0.18, 0.34),
        ("PaperWhite", 12, 0.29, 0.73),
        ("Daisies", 5, 0.25, 0.099),
    ],
    # Dry, scorched roadside
    [
        ("Grass Wild Clump Dry 01", 6, 0.19, 0.58),
        ("Dryland meadow 01", 7, 0.26, 0.31),
        ("Dryland meadow flower 01", 12, 0.28, 0.63),
    ],
    # Moist forest floor
    [
        ("Forest young A 02", 3, 0.17, 0.59),
        ("Forest ferns B 02", 4, 0.17, 0.42),
        ("Forest ferns A 01", 6, 0.23, 0.21),
        ("Forest clover 01", 3, 0.25, 0.065),
    ],
    # At the mill and crossings
    [
        ("Grass Wild Clump 01", 4, 0.14, 0.38),
        ("Grass Clump 02", 9, 0.28, 0.16),
        ("Dandelion 03", 10, 0.31, 0.44),
        ("Rockplain wildflowers 04", 4, 0.18, 0.56),
    ],
    # Wooded edge
    [
        ("Forest young A 04", 1, 0, 0.83),
        ("Forest young A 03", 3, 0.17, 0.55),
        ("Conifer bush A 3", 2, 0.17, 0.43),
        ("Forest ferns B 01", 5, 0.29, 0.23),
    ],
    # Wild grasses along the water
    [
        ("Grass Wild Clump 01", 3, 0.11, 0.43),
        ("Grass Wild Clump 02", 6, 0.23, 0.26),
        ("Grass Clump 03", 5, 0.28, 0.17),
        ("Dandelion 01", 3, 0.28, 0.56),
    ],
]
names = {"GS " + item[0] for bed in beds for item in bed}
with bpy.data.libraries.load(os.path.abspath("geoscatter_plantlibrary.blend")) as (f, t):
    assert names.issubset(f.objects), names.difference(f.objects)
    t.objects = sorted(names)
src = {o.name[3:]: o for o in t.objects}
for n, bed in enumerate(beds, 8):
    r = random.Random(n * 1986)
    objs = []
    for i, (key, num, span, height) in enumerate(bed):
        obj = src[key]
        for j in range(num):
            x = span * ((j + r.random()) / num * 2 - 1)
            length = height * (0.92 + r.random() * 0.17) * (1 - 0.45 * abs(x) / max(span, 0.0001))
            scale = min(
                length / obj.dimensions.z, (0.985 - 2 * abs(x)) / max(obj.dimensions.x, obj.dimensions.y)
            )
            q = bpy.data.objects.new(key, obj.data)
            s.collection.objects.link(q)
            q.location = (x, 0.075 - i * 0.057 + r.uniform(-0.08, 0.08), 0.0)
            q.rotation_euler = (
                r.uniform(-0.16, 0.09),
                x * 0.31 + r.uniform(-0.09, 0.09),
                r.uniform(-math.pi, math.pi),
            )
            q.scale = (scale, scale, scale)
            objs.append(q)
    expose(s, n, (0, -5, 1.19), (0, 0, 0.415), 1.05)
    for q in objs:
        bpy.data.objects.remove(q, do_unlink=True)
