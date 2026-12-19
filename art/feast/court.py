"""Dress the coronation from the campaign's own court and wildflower packs."""

from math import cos, pi, tau
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector
from workshop import black, brass, lathe, light, obj, orb, tube


def import_pieces():
    # Import once. Bake the nested quantization scale and the Y-up conversion
    # into the templates so every instance can be laid out in hall metres.
    pieces = {}
    wicks = []
    for pack in ["court", "flora"]:
        path = Path("data", pack + ".gltf")
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(path.resolve()))
        bpy.context.view_layer.update()
        imported = set(bpy.data.objects) - before
        for part in sorted(imported, key=lambda o: o.name):
            if part.type != "MESH":
                continue
            root = part
            while root.parent:
                root = root.parent
            key = root["prop"]
            if key not in {
                "chandelier",
                "sconce",
                "throne",
                "oak",
                "instrument",
                "order",
                "daisy",
                "fern",
                "foxglove",
            }:
                continue
            geo = part.data
            geo.transform(part.matrix_world)
            if key == "chandelier" and part.active_material.name == "fire":
                # The game uses crossed cards. Their two bottom edges meet at
                # the wick. Put volumetric flame geometry at each intersection.
                for face in geo.polygons:
                    coords = [geo.vertices[i].co for i in face.vertices]
                    z = min(v.z for v in coords)
                    edge = [v for v in coords if v.z < z + 0.03]
                    if len(edge) != 2:
                        continue
                    pt = (edge[0] + edge[1]) / 2
                    if all((p - pt).length > 0.18 for p in wicks):
                        wicks.append(pt)
                continue
            if key == "oak":
                # Keep the warm oak relief below the face in the two reverse shots.
                nodes = part.active_material.node_tree.nodes
                bs = nodes.get("Principled BSDF")
                color = bs.inputs["Base Color"]
                if color.links:
                    layer = nodes.new("ShaderNodeMixRGB")
                    layer.blend_type = "MULTIPLY"
                    layer.inputs[0].default_value = 1
                    layer.inputs[2].default_value = (0.54, 0.62, 0.71, 1)
                    link = part.active_material.node_tree.links.new
                    link(color.links[0].from_socket, layer.inputs[1])
                    link(layer.outputs[0], color)
            pieces.setdefault(key, []).append(geo)
        for o in imported:
            bpy.data.objects.remove(o, do_unlink=True)
    if len(wicks) != 12:
        raise ValueError(f"Expected 12 chandelier wicks, found {len(wicks)}")
    return pieces, wicks


def coronation(flame, heart, flicker):
    parts, wicks = import_pieces()
    rand = Random(389)

    def place(key, point, size, turn=0, tilt=0):
        root = obj(key, None, point)
        root.scale = (size,) * 3
        root.rotation_euler = (tilt, 0, turn)
        for data in parts[key]:
            obj(key, data, parent=root)
        return root

    def kindle(pos, size):
        wick = obj("Wick", None, pos)
        lathe((0, 0, 0), [(-0.011, 0.002), (0.013, 0.002)], black, wick, 8)
        lathe((0, 0, 0), [(0, 0.003), (0.024, 0.015), (size * 0.66, 0.009), (size, 0.0005)], flame, wick, 12)
        orb((0, -0.005, 0.02), (0.011, 0.011, 0.026), heart, wick, n=10)
        flicker.append((wick, None, rand.uniform(0, tau)))

    # Aldwyn sits in carved oak, the two princes in matching red chairs.
    place("oak", (0, 0.915, 0), 0.847, -pi / 2)
    for s in [-1, 1]:
        place("throne", (s * 1.308, 0.734, 0), 0.759, -s * 0.14)
        # Place the wheel lamps either side of the bell and suspend their
        # upper rings from the rafters. A shared warm pool lights each wheel.
        center = Vector((s * 2.68, 1.05, 2.58))
        wheel = place("chandelier", center, 0.039)
        tube([center + Vector((0, 0, z)) for z in [1.63, 3.72]], 0.013, black)
        for point in wicks:
            kindle(center + point * wheel.scale.x, 0.112)
        light(center + Vector((0, 0, 0.67)), 44, (1, 0.478, 0.169), 0.43)
        pos = Vector((s * 1.54, 1.6, 2.148))
        place("sconce", pos, 0.011)
        tip = pos + 0.011 * Vector((2.2, -1.37, 35.62))
        kindle(tip, 0.093)
        light(tip + Vector((0, -0.078, 0.053)), 5.9, (1, 0.402, 0.109), 0.064)
        # High spray of abbey flowers beside the lateral place settings.
        x = s * 2.95
        lathe(
            (x, -0.655, 1.001),
            [
                (0, 0.067),
                (0.024, 0.077),
                (0.037, 0.046),
                (0.11, 0.069),
                (0.155, 0.041),
                (0.175, 0.055),
                (0.183, 0.043),
            ],
            brass,
        )
        place("foxglove", (x, -0.655, 1.15), 0.651, s * 0.93)
        for k in range(5):
            place("daisy", (x, -0.655, 1.15), rand.uniform(0.182, 0.28), k * 1.26, 0.45)
    place("instrument", (-2.653, -0.606, 1.002), 0.00146, 1.51)
    place("order", (1.337, -0.565, 1.002), 0.0116, 0.132)

    # The spring garland runs along the lip of the table, below the cups.
    for i in range(-13, 14):
        x = 0.277 * i
        z = 0.901 - 0.061 * (1 - cos(x * 3.85))
        place("fern", (x, -1.529, z), rand.uniform(0.025, 0.033), rand.uniform(-0.37, 0.18), 1.51)
        if i % 3 == 0:
            for j in [-1, 0, 1]:
                place("daisy", (x, -1.587, z), rand.uniform(0.13, 0.18), 0.43 * j, rand.uniform(0.86, 1.49))
        if i % 6 == 0:
            orb((x, -1.643, z + 0.008), (0.042, 0.024, 0.042), brass)
    light((0, -3.25, 0.85), 68, (1, 0.82, 0.57), 3.9, (0, -1.55, 0.81))
