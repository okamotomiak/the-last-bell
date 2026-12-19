"""The mesh is already posed in body space. Bind the whole groom there, with a light tangential response at the tips."""

import os

import bpy
import numpy as np
from performance import act, timing
from workshop import material, obj


class BoundGroom:
    def __init__(self, king, bindings):
        self.king = king
        lib = np.load(bindings / "bound.npz")
        self.q, self.wt, self.off, self.normal, self.kind = (
            lib[k] for k in ["q", "wt", "off", "normal", "kind"]
        )
        if not np.array_equal(lib["ref"], king.rest):
            raise ValueError("Aldwyn mesh changed. Rebuild attachment data for this topology.")
        self.live = np.empty_like(king.rest)
        self.pull = np.load(bindings / "recess.npy") * float(os.getenv("RECESS", "1"))
        self.original = self.live.copy()
        self.sw = king.head_weight.astype("f")
        n, m = self.q.shape[:2]
        self.T = np.linspace(0, 1, m, dtype="f")[None, :]
        self.amount = np.choose(self.kind, [1.0, 0.48, 0.085]).astype("f")[:, None]
        self.blend = (king.head_weight[:, 0][self.q] * self.wt).sum(-1)[:, :, None].astype("f")
        self.bOne = 1 - self.blend
        rs = np.random.default_rng(539)
        self.phase = rs.uniform(-0.29, 0.29, (n, 1)).astype("f")
        self.weight = (self.T**2.6 * self.amount * (0.6 + rs.random((n, 1)) * 0.4)).astype("f")
        self.wave = (self.T * 1.67 + self.phase).astype("f")
        self.h = bpy.data.hair_curves.new("Silver | surface bound")
        self.h.add_curves([m] * n)
        self.lock = obj("Aldwyn | hair and beard", self.h, parent=king.body)
        u = self.T
        w = (
            (0.000078 + 0.000062 * rs.random((n, 1)))
            * (1 - 0.88 * u**2.5)
            * (0.24 + 0.76 * np.clip(u * 4.8, 0, 1) ** 0.85)
        )
        w *= np.choose(self.kind, [1.0, 0.94, 0.78])[:, None]
        a = self.h.attributes.new("radius", "FLOAT", "POINT")
        a.data.foreach_set("value", w.astype("f").ravel())
        mat = material("Silver", (0.57, 0.48, 0.385), 0.62)
        nt = mat.node_tree
        ns = nt.nodes
        l = nt.links.new
        hair = ns.new("ShaderNodeHairInfo")
        grad = ns.new("ShaderNodeValToRGB")
        grad.color_ramp.elements[0].color = (0.269, 0.196, 0.139, 1)
        grad.color_ramp.elements[1].color = (0.92, 0.85, 0.73, 1)
        l(hair.outputs["Random"], grad.inputs[0])
        l(grad.outputs[0], ns["Principled BSDF"].inputs[0])
        ns["Principled BSDF"].inputs["Sheen Weight"].default_value = 0.2
        self.h.materials.append(mat)

    def pose(self, frame):
        k = self.king
        T = self.T
        k.mesh.data.vertices.foreach_get("co", self.live.ravel())
        self.original[:] = self.live
        R = np.asarray(k.head.rotation_euler.to_matrix(), dtype="f")
        pull = self.pull * (1 - self.sw) + (self.pull @ R.T) * self.sw
        self.live -= pull
        k.mesh.data.vertices.foreach_set("co", self.live.ravel())
        k.mesh.data.update()
        surface = np.einsum("ijk,ijkl->ijl", self.wt, self.live[self.q])
        under = np.einsum("ijk,ijkl->ijl", self.wt, pull[self.q])
        t = frame / 24
        # Let the surface carry every strand. Only move tips along their local tangent for the draft.
        start = frame - round(timing(frame)[1] * 24)

        def turn(f):
            return act("aldwyn", max(start, f))[0]

        lag = (turn(frame - 5) + 2 * turn(frame - 4) + turn(frame - 3)) * 0.25 - turn(frame)
        local = np.empty_like(surface)
        local[:, :, 0] = self.weight * (
            0.00145 * np.sin(3.32 * t - self.wave) + 0.00062 * np.sin(1.94 * t + self.phase) + 0.016 * lag
        )
        local[:, :, 1] = self.weight * (0.00103 * np.cos(3.32 * t - self.wave) + 0.00065 * lag)
        local[:, :, 2] = self.weight * (0.00046 * np.sin(3.32 * t + self.wave) + 0.00042 * abs(lag))
        local -= self.normal * np.sum(local * self.normal, axis=2, keepdims=True)
        local += self.off
        R = np.asarray(k.head.rotation_euler.to_matrix(), dtype="f")
        shift = local * self.bOne + (local @ R.T) * self.blend
        result = surface + shift + under * (1 - (1 - T) ** 10)[:, :, None]
        self.h.position_data.foreach_set("vector", result.ravel())
        self.h.update_tag()
        return result, surface
