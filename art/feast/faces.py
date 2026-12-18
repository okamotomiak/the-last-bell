"""Fitted facial performance for the high-resolution originals.
All landmarks are in unit-height rest space. The fitted surfaces take their
depth from the original mesh and travel with the head, including on reverses.
"""

from math import pi
from mathutils.bvhtree import BVHTree
import numpy as np
from workshop import material, shell, tube

import json
from pathlib import Path

landmarks = json.loads(Path(__file__).with_name("landmarks.json").read_text())


def grid(name, cols, rows, parent, rough):
    m = material(name, (1, 1, 1), rough)
    nt = m.node_tree
    attr = nt.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Paint"
    nt.links.new(attr.outputs[0], nt.nodes.get("Principled BSDF").inputs[0])
    a = shell([(0, 0, 0)] * (cols * rows), cols, m, parent, False, name)
    a.data.color_attributes.new(name="Paint", type="FLOAT_COLOR", domain="POINT")
    return a


def paint(a, x, y, z, rgb):
    a.data.vertices.foreach_set("co", np.column_stack([x, y, z]).astype(np.float32).ravel())
    colors = np.column_stack([rgb, np.ones(len(x))]).astype(np.float32).ravel()
    a.data.color_attributes["Paint"].data.foreach_set("color", colors)
    a.data.update()


def profile(tree, x, z, width):
    depths = []
    for u in np.linspace(-1, 1, 49):
        hit = tree.ray_cast((float(x + width * u), -0.15, z), (0, 1, 0))[0]
        depths.append(hit.y if hit else -0.05)
    return np.array(depths)


def blend(c, d, w):
    return c + (d - c) * np.clip(w, 0, 1)[:, None]


def uvgrid(w, h):
    a, b = np.meshgrid(np.linspace(-1, 1, w), np.linspace(0, 1, h))
    return a.ravel(), b.ravel()


class Face:
    def __init__(self, kind, root, body, points):
        self.kind = kind
        self.head = root
        tree = BVHTree.FromPolygons(
            points.tolist(), [p.vertices[:] for p in body.data.polygons], all_triangles=True
        )
        marks = landmarks[kind]
        left, right = marks["left"], marks["right"]
        self.eyez, self.x, self.z, self.width = marks["eyes"], marks["mouthX"], marks["lip"], marks["halfMouth"]
        self.centre = (left + right) / 2
        self.res = (95, 57) if kind in ("aldwyn", "teodor") else (45, 19)
        self.mouth = grid("Lip", *self.res, root, 0.54)
        self.mdepth = profile(tree, self.x, self.z, self.width * 1.26)
        self.eyes = []
        hair = material("Brow", (0.165, 0.101, 0.063) if kind == "aldwyn" else (0.051, 0.024, 0.015), 0.81)
        for i, cx in enumerate([left, right]):
            direction = i * 2 - 1
            eye = grid("Lid", 49, 21, root, 0.31)
            half = (right - left) * 0.255
            dep = profile(tree, cx, self.eyez, half)
            eyebrow = profile(tree, cx, self.eyez + 0.00665, 0.011)
            brow = tube([(0, 0, 0)] * 25, 0.00153, hair, root)
            self.eyes.append((eye, brow, cx, direction, half, dep, eyebrow))
        X, Y, Z = points.T
        self.mandible = (
            np.clip((self.z + 0.002 - Z) / 0.009, 0, 1)
            * np.clip((Z - self.z + 0.067) / 0.031, 0, 1)
            * np.clip((-Y - 0.003) / 0.026, 0, 1)
            * np.clip((0.047 - abs(X - self.x)) / 0.027, 0, 1)
        )
        self.cheek = np.exp(-(((abs(X) - 0.016) / 0.011) ** 2) - ((Z - self.z) / 0.009) ** 2) * np.clip(
            -Y / 0.024, 0, 1
        )
        self.forehead = np.exp(
            -(((abs(X) - 0.016) / 0.016) ** 2) - ((Z - self.eyez - 0.0065) / 0.006) ** 2
        ) * np.clip(-Y / 0.024, 0, 1)

    def pose(self, points, eye, raise_brow, smile, blink, op, rounded, wide, dental=None):
        points[:, 2] += (
            -self.mandible * op * 0.007 + self.cheek * smile * 0.0036 + self.forehead * raise_brow * 0.0021
        )
        points[:, 1] += self.mandible * (0.0016 * op - 0.0011 * rounded)
        u, v = uvgrid(*self.res)
        roundness = np.clip(1 - u * u, 0.003, 1) ** 0.69
        spread = 1 - 0.24 * rounded + 0.071 * wide + 0.108 * smile
        if dental is not None:
            spread += .10*wide - .14*rounded
            points[:,2] -= self.mandible * op * .0017
            points[:,1] -= self.mandible * rounded * .0009
        x = self.x + self.width * spread * u
        depth = np.interp((x - self.x) / self.width / 1.26, np.linspace(-1, 1, 49), self.mdepth)
        gap = (0.00048 + 0.0079 * op + 0.00051 * max(0, smile)) * roundness
        lip = 0.00192 * roundness
        if dental is not None:
            gap=(.00028+.0101*op+.00044*max(0,smile))*roundness**(1+.50*rounded)
            lip *= 1+.38*rounded-.10*wide
        t = self.z + 0.0037 * smile * u * u - 0.001 * u * u + 0.00117 * op * roundness
        z = t - gap - lip + (gap + 2 * lip) * v
        y = depth - 0.00055 - roundness * (0.0014 + 0.001 * rounded) + 0.00046 * op * (1 - v)
        base = np.array([0.183, 0.05, 0.036])
        if self.kind in ["teodor", "ilse"]:
            base = np.array([0.33, 0.113, 0.087])
        rgb = np.broadcast_to(base, (len(u), 3)) * (1.27 - 0.6 * v)[:, None]
        inside = (z < t) & (z > t - gap)
        rgb[inside] = [0.022, 0.003, 0.0025]
        teeth = inside & (z > t - np.minimum(0.0016, gap * 0.255)) & (gap > 0.0022) & (abs(u) < 0.76)
        rgb[teeth] = [0.46, 0.34, 0.245]
        if dental is not None:
            y -= .0017 * roundness * rounded
            tooth, tongue = dental
            rgb[inside] = [0.018,0.003,0.0028]
            # Soft falloff into the cheeks. The tooth line is narrower and
            # dimmer when the lips round forward.
            height=np.minimum(.00062+.0017*tooth,gap*(.13+.53*tooth))
            falloff=np.clip((height-(t-z))/.00030+.5,0,1)*np.clip((.83-.14*rounded-abs(u))/.16,0,1)
            falloff*=np.clip((gap-.00064)/.00084,0,1)*inside
            ivory=np.array([.47,.36,.27])*(1-.65*u**2-.24*rounded)[:,None]
            rgb=blend(rgb,ivory,falloff)
            tip=np.clip((t-gap+(.00042+.00199*tongue)*roundness-(z-.00026))/.00056,0,1)
            tip*=inside*(1-falloff)*np.clip((.66-abs(u))/.23,0,1)*np.clip((gap-.0011)/.0014,0,1)
            rgb=blend(rgb,np.array([.19,.044,.031])*(.38+.62*tongue),tip)
        paint(self.mouth, x, y, z, rgb)
        u, v = uvgrid(49, 21)
        aperture = np.maximum(0.007, 1 - u * u) ** 0.83
        iris = np.array([0.052, 0.089, 0.088] if self.kind in ["aldwyn", "teodor"] else [0.085, 0.041, 0.017])
        for lid, brow, cx, side, half, depths, bdepth in self.eyes:
            x = cx + u * half
            mid = self.eyez + 0.00042 * u * side
            z = mid + aperture * ((v - 0.5) * 0.0056 - 0.00045)
            y = np.interp(u, np.linspace(-1, 1, 49), depths) - 0.00067 - 0.00126 * aperture * np.sin(v * pi)
            ax = (x - cx - eye * 0.0031 + side * 0.00033) / 0.00321
            az = (z - self.eyez + 0.00006) / 0.00324
            rad = np.sqrt(ax**2 + az**2)
            rgb = np.broadcast_to([0.54, 0.429, 0.326], (len(u), 3)).copy()
            rgb = blend(rgb, iris, (1 - rad) * 12 + 1)
            rgb = blend(rgb, np.array([0.005, 0.003, 0.004]), (0.59 - rad) * 10)
            rgb *= np.clip(0.99 - v * 0.59, 0.21, 1)[:, None]
            rgb[(ax + 0.27) ** 2 + (az - 0.26) ** 2 < 0.026] = [1.9, 1.75, 1.43]
            upper = 0.85 - 0.81 * blink + 0.035 * raise_brow
            skin = np.array([0.43, 0.225, 0.14]) if self.kind == "teodor" else np.array([0.315, 0.144, 0.084])
            rgb = blend(rgb, skin, np.maximum((v - upper) * 16, (0.107 - v) * 13))
            rgb[abs(v - upper) < 0.045] = [0.042, 0.014, 0.008]
            rgb = blend(rgb, skin, blink * np.maximum((v - 0.15) * 11, 0))
            paint(lid, x, y, z, rgb)
            for i, p in enumerate(brow.data.splines[0].points):
                a = i / 12 - 1
                p.co = (
                    cx + 0.011 * a,
                    bdepth[i * 2] - 0.00068,
                    self.eyez
                    + 0.0058
                    + 0.0015 * side * a
                    + 0.0014 * (1 - a * a)
                    + 0.00235 * raise_brow * (1 - 0.44 * a * side),
                    1,
                )
                p.radius = 0.13 + 0.79 * (1 - a * a) ** 0.5
