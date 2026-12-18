"""Kingsbell film set. Blender 5, Z up, cameras south of the high table."""

import bpy
import bmesh
import json
import os
import random
import sys
import numpy as np
from math import cos, sin, tau
from mathutils import Vector, Euler

bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
if sys.platform == "darwin":
    prefs.compute_device_type = "METAL"
    prefs.refresh_devices()
    for device in prefs.devices:
        device.use = device.type == "METAL"
    if any(d.use for d in prefs.devices):
        s.cycles.device = "GPU"
s.cycles.samples = int(os.getenv("SPP", "5"))
s.cycles.max_bounces = 2
s.cycles.diffuse_bounces = 1
s.cycles.glossy_bounces = 2
s.cycles.sample_clamp_indirect = 1.6
s.cycles.use_denoising = True
s.view_settings.exposure = -0.87
s.cycles.denoising_use_gpu = True
s.cycles.denoising_prefilter = "FAST"
s.cycles.use_adaptive_sampling = False
s.cycles.use_light_tree = True
# Metal can lose a dynamic vertex color attribute when reusing render
# data over many frames. Default to clean render data for final delivery.
s.render.use_persistent_data = os.getenv("PERSIST", "0") == "1"
s.render.resolution_x = 1920
s.render.resolution_y = 1080
s.render.resolution_percentage = int(os.getenv("SCALE", "100"))
s.render.image_settings.file_format = "JPEG"
s.render.image_settings.quality = 97
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"
s.world = bpy.data.worlds.new("Night")
s.world.use_nodes = True
s.world.node_tree.nodes["Background"].inputs[0].default_value = (0.021, 0.033, 0.075, 1)
s.render.fps = 24
V = Vector
rng = random.Random(1257)


def smooth(t):
    x = min(1, max(0, t))
    return x * x * (3 - 2 * x)


def ease(t, a, b):
    return smooth((t - a) / (b - a))


def mix(a, b, u):
    return a + (b - a) * u


def rot(x=0, y=0, z=0):
    return Euler((x, y, z), "XYZ").to_matrix()


def material(name, color, rough=0.56, metal=0, grain=0, emission=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    link = m.node_tree.links.new
    bs = nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = (*color, 1)
    bs.inputs["Roughness"].default_value = rough
    bs.inputs["Metallic"].default_value = metal
    if emission:
        bs.inputs["Emission Color"].default_value = (*color, 1)
        bs.inputs["Emission Strength"].default_value = emission
        m.cycles.emission_sampling = "NONE"
    if grain:
        coord = nodes.new("ShaderNodeTexCoord")
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = grain
        noise.inputs["Detail"].default_value = 3
        link(coord.outputs["Object"], noise.inputs["Vector"])
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.33
        bump.inputs["Distance"].default_value = 0.14 / grain
        link(noise.outputs[0], bump.inputs["Height"])
        link(bump.outputs[0], bs.inputs["Normal"])
        shades = nodes.new("ShaderNodeValToRGB")
        for stop, factor in zip(shades.color_ramp.elements, [0.38, 1.38]):
            stop.color = (*(x * factor for x in color), 1)
        link(noise.outputs[0], shades.inputs[0])
        link(shades.outputs[0], bs.inputs["Base Color"])
    return m


def obj(name, data, pos=(0, 0, 0), parent=None, mat=None):
    a = bpy.data.objects.new(name, data)
    s.collection.objects.link(a)
    a.parent = parent
    a.location = pos
    if mat:
        data.materials.append(mat)
    return a


def mesh(name, vs, fs, mat=None, pos=(0, 0, 0), parent=None, soft=True):
    m = bpy.data.meshes.new(name)
    m.from_pydata(vs, [], fs)
    if soft:
        m.polygons.foreach_set("use_smooth", np.ones(len(fs), dtype=bool))
    return obj(name, m, pos, parent, mat)


def bevel(a, d, steps=2):
    if d:
        mod = a.modifiers.new("Cut edge", "BEVEL")
        mod.width = d
        mod.segments = steps
        mod.harden_normals = True
    return a


def block(pos, dims, mat, edge=0, parent=None):
    x, y, z = (v * 0.5 for v in dims)
    vs = [(i * x, j * y, k * z) for k in (-1, 1) for j in (-1, 1) for i in (-1, 1)]
    fs = [(2, 3, 1, 0), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
    return bevel(mesh("Carving", vs, fs, mat, pos, parent, False), edge)


def shell(vs, width, mat, parent=None, closed=True, name="Mesh"):
    fs = []
    for start in range(0, len(vs) - width, width):
        for i in range(width if closed else width - 1):
            a = start + i
            b = start + (i + 1) % width
            fs.append((a, b, b + width, a + width))
    return mesh(name, vs, fs, mat, parent=parent)


def lathe(pos, profile, mat, parent=None, n=40):
    a = shell(
        [(r * cos(i * tau / n), r * sin(i * tau / n), z) for z, r in profile for i in range(n)], n, mat, parent
    )
    a.location = pos
    return a


def tube(pts, r, mat, parent=None, ends=None, cyclic=False):
    c = bpy.data.curves.new("Inlay", "CURVE")
    c.dimensions = "3D"
    c.bevel_depth = r
    c.bevel_resolution = 2
    c.use_fill_caps = True
    l = c.splines.new("POLY")
    l.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        l.points[i].co = (*p, 1)
        if ends is not None:
            l.points[i].radius = ends[i]
    l.use_cyclic_u = cyclic
    return obj("Inlay", c, parent=parent, mat=mat)


def ring(pos, r, th, mat, parent=None, n=48):
    a = tube([(r * cos(tau * i / n), r * sin(tau * i / n), 0) for i in range(n)], th, mat, parent, cyclic=True)
    a.location = pos
    return a


def orb(pos, d, mat, parent=None, n=16):
    key = (mat.name, n)
    if key not in balls:
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=n // 2, radius=1)
        data = bpy.data.meshes.new("Pearl")
        bm.to_mesh(data)
        bm.free()
        data.materials.append(mat)
        for p in data.polygons:
            p.use_smooth = True
        balls[key] = data
    a = obj("Pearl", balls[key], pos, parent)
    a.scale = (d,) * 3 if isinstance(d, (int, float)) else d
    return a


balls = {}


def light(pos, power, c, size, target=None):
    l = bpy.data.lights.new("Pool", "AREA" if target else "POINT")
    a = obj("Lamp", l, pos)
    l.energy = power
    l.color = c
    if target:
        l.shape = "DISK"
        l.size = size
        a.rotation_euler = (V(target) - V(pos)).to_track_quat("-Z", "Y").to_euler()
    else:
        l.shadow_soft_size = size
    return l


def model(name):
    xyz, uv, idx = json.load(open("data/" + name + ".json"))
    a = mesh(name, xyz, list(zip(*[iter(idx)] * 3)))
    m = a.data
    layer = m.uv_layers.new()
    arr = np.array(uv, dtype=np.float32).reshape(-1, 2)
    arr[:, 1] = 1 - arr[:, 1]
    layer.data.foreach_set("uv", arr[idx].flatten())
    bm = bmesh.new()
    bm.from_mesh(m)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.000002)
    bm.to_mesh(m)
    bm.free()
    m.update()
    mat = material(name, (1, 1, 1), 0.69)
    m.materials.append(mat)
    nt = mat.node_tree
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(os.path.abspath("data/" + name + ".jpg"))
    bs = nt.nodes.get("Principled BSDF")
    nt.links.new(tex.outputs[0], bs.inputs[0])
    return a, nt, bs, tex


gold = material("Hammered gilt", (0.69, 0.328, 0.071), 0.29, 0.88, 185)
brass = material("Antique bronze", (0.46, 0.203, 0.049), 0.355, 0.76, 103)
steel = material("Steel", (0.19, 0.233, 0.281), 0.33, 0.84, 201)
black = material("Oxidised iron", (0.047, 0.046, 0.053), 0.4, 0.71, 153)
garnet = material("Garnet", (0.36, 0.009, 0.013), 0.16, 0.43)
jade = material("Malachite", (0.006, 0.198, 0.165), 0.18, 0.38)
cream = material("Ivory", (0.67, 0.54, 0.33), 0.42)
wine = material("Claret velvet", (0.235, 0.012, 0.027), 0.69, 0, 38)
indigo = material("Indigo velvet", (0.017, 0.056, 0.156), 0.7, 0, 36)
leather = material("Hide", (0.071, 0.027, 0.012), 0.56, 0, 87)
