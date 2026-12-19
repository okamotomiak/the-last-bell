"""The approved Kingsbell look. Source libraries and dense bindings stay offline."""

import bpy
import numpy as np
from hall import flicker
from performance import act
from workshop import light, obj, s

from .locks import Locks, palette
from .motion import BoundGroom
from .shader import HairFill


def library(sources, key, obs=False):
    with bpy.data.libraries.load(str(sources / "lib" / (key + ".blend"))) as (a, b):
        if obs:
            b.objects = a.objects
        b.materials = a.materials
    return b


def face_skin(king, sources):
    mat = king.mesh.active_material
    nt = mat.node_tree
    ns = nt.nodes
    l = nt.links.new
    group = library(sources, "skin").materials[0].node_tree.nodes["Group"]
    g = ns.new("ShaderNodeGroup")
    g.node_tree = group.node_tree
    tex = next(n for n in ns if n.type == "TEX_IMAGE")
    x, y, z = king.rest.T
    f = np.clip
    # Interpolate the free skin graph with the original complexion only on the face.
    mask = (
        f((-y - 0.022) * 85, 0, 1)
        * f((z - 0.892) * 140, 0, 1)
        * f((0.966 - z) * 300, 0, 1)
        * f((0.046 - abs(x)) / 0.009, 0, 1)
    )
    col = king.mesh.data.attributes.new("cheeks", "FLOAT", "POINT")
    col.data.foreach_set("value", np.asarray(0.55 * mask, dtype="f"))
    masknode = ns.new("ShaderNodeAttribute")
    masknode.attribute_name = "cheeks"
    for a, val in [("A", (0.91, 1.085, 1.12, 1)), ("B", (0.91, 1.0, 1.09, 1))]:
        m = ns.new("ShaderNodeMixRGB")
        m.blend_type = "MULTIPLY"
        m.inputs[0].default_value = 1
        m.inputs[2].default_value = val
        l(tex.outputs[0], m.inputs[1])
        l(m.outputs[0], g.inputs[a])
    for i, value in enumerate([492, 0.23, 288, 0.125, 97, 0.075], 2):
        g.inputs[i].default_value = value
    inner = g.node_tree.nodes.get("Principled BSDF")
    if inner:
        for k, v in [("Subsurface Weight", 0.24), ("Subsurface Scale", 0.00165), ("Roughness", 0.50)]:
            if not inner.inputs[k].is_linked:
                inner.inputs[k].default_value = v
    for b in g.node_tree.nodes:
        if b.type == "BUMP":
            b.inputs["Distance"].default_value = 0.00052
    mix = ns.new("ShaderNodeMixShader")
    l(masknode.outputs["Fac"], mix.inputs[0])
    l(ns["Principled BSDF"].outputs[0], mix.inputs[1])
    l(g.outputs[0], mix.inputs[2])
    l(mix.outputs[0], ns.get("Material Output").inputs[0])


def candles(sources):
    lib = library(sources, "wax", True)
    src = next(o for o in lib.objects if o.name == "Flame")
    bs = src.data.materials[0].node_tree.nodes.get("Principled BSDF")
    bs.inputs["Emission Strength"].default_value = 45
    print(
        "candle shader",
        [(i.name, i.is_linked) for i in bs.inputs if "Emission" in i.name or "Alpha" in i.name],
        list(src.bound_box[0]),
        flush=True,
    )
    for stem, lamp, _ in flicker:
        if stem.location.y < 1.15:
            continue
        for c in stem.children:
            c.hide_render = True
        fl = obj("NOVA • dancing flame", src.data, (0, 0, 0.001), stem)
        fl.scale = (1.51, 1.51, 2.39)
    return light((0.41, -0.54, 1.36), 3.10, (1, 0.52, 0.24), 0.195, (0, -0.03, 1.74))


class Portraits:
    def __init__(self, sources, cast):
        self.king = cast[0]
        face_skin(self.king, sources)
        self.groom = BoundGroom(self.king, sources / "aldwyn-v2")
        # Camera-visible flames can move independently of the portrait lights.
        self.key = candles(sources)
        self.rim = light((0.53, 0.76, 2.185), 29, (0.49, 0.73, 1), 0.46, (0, 0, 1.75))
        self.fill = HairFill(self.groom)
        self.locks = {a: Locks(a) for a in cast if a.kind in palette}
        s.cycles.use_animated_seed = False
        s.cycles.seed = 0
        iris = bpy.data.images.load(str(sources / "assets" / "iris.png"))
        im = np.empty(iris.size[0] * iris.size[1] * 4, dtype="f")
        iris.pixels.foreach_get(im)
        self.iris = im.reshape(iris.size[1], iris.size[0], 4)[:, :, :3]

    def pose(self, actor, f):
        if actor in self.locks:
            self.locks[actor].pose(f)
        if actor.face:
            eyes(actor, f, self.iris)
        if actor is self.king:
            self.groom.pose(f)
            self.fill.update()


def eyes(king, f, im):
    gaze = act(king.kind, f)[3]
    blink = act(king.kind, f)[7]
    raise_brow = act(king.kind, f)[4]
    for lid, brow, cx, side, half, depths, bdepth in king.face.eyes:
        raw = np.empty(49 * 21 * 4, dtype="f")
        colors = lid.data.color_attributes["Paint"].data
        colors.foreach_get("color", raw)
        rgb = raw.reshape(-1, 4)[:, :3]
        pos = np.empty(49 * 21 * 3, dtype="f")
        lid.data.vertices.foreach_get("co", pos)
        x, y, z = pos.reshape(-1, 3).T
        u = (x - cx) / half
        v = np.repeat(np.linspace(0, 1, 21), 49)
        ax = (x - cx - gaze * 0.004 + side * 0.00032) / 0.00342
        az = (z - king.face.eyez + 0.00013) / 0.00343
        rad = (ax**2 + az**2) ** 0.5
        lookup = lambda a: np.clip(np.rint((0.5 + a * 0.253) * im.shape[0]), 0, im.shape[0] - 1).astype(int)
        ir = im[lookup(az), lookup(ax)].copy()
        ir = (
            ir * np.array([0.11, 0.16, 0.20] if king.kind in ("aldwyn", "teodor") else [0.16, 0.082, 0.045])
            + 0.003
        )
        ir[rad < 0.51] *= 0.09
        ir *= np.clip(0.98 - 0.5 * v, 0.25, 1)[:, None]
        ir[(ax + 0.35) ** 2 + (az - 0.15) ** 2 < 0.018] = [2.5, 1.93, 1.28]
        upper = 0.85 - 0.81 * blink + 0.035 * raise_brow
        w = (
            np.clip((upper - 0.028 - v) / 0.043, 0, 1)
            * np.clip((v - 0.08) / 0.07, 0, 1)
            * np.clip((1.1 - rad) / 0.11, 0, 1)
            * (1 - blink)
        )
        rgb[:] = rgb * (1 - w[:, None]) + ir * w[:, None]
        rgb[(v < upper - 0.04) & (rad > 1.06) & (v > 0.13)] *= 0.77
        colors.foreach_set("color", raw)
        lid.data.update()
        lid.data.materials[0].node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.19
