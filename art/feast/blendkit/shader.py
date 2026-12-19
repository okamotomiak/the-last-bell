"""Directional, low-variance fill for tiny camera-visible fibres. Keep the actual lamp response and normal shadows."""

import numpy as np


class HairFill:
    def __init__(self, g):
        self.g = g
        self.surface = g.h.attributes.new("hairDiffuse", "FLOAT_COLOR", "POINT")
        self.tint = np.ones((*g.q.shape[:2], 4), dtype="f")
        self.yaw = g.king.base.rotation_euler.z
        h = g.h.materials[0]
        h.cycles.emission_sampling = "NONE"
        n = h.node_tree.nodes
        link = h.node_tree.links.new
        bs = n.get("Principled BSDF")
        bs.inputs["Roughness"].default_value = 0.72
        bs.inputs["Specular IOR Level"].default_value = 0.32
        bs.inputs["Sheen Weight"].default_value = 0.14
        bs.inputs["Emission Strength"].default_value = 1.0
        path = n.new("ShaderNodeLightPath")
        a = n.new("ShaderNodeAttribute")
        a.attribute_name = "hairDiffuse"
        grad = bs.inputs[0].links[0].from_socket
        tone = n.new("ShaderNodeMixRGB")
        tone.blend_type = "MULTIPLY"
        tone.inputs[0].default_value = 1
        link(a.outputs[0], tone.inputs[1])
        link(grad, tone.inputs[2])
        # Retain the same shadow/indirect response, and keep this contribution out of indirect lighting.
        gate = n.new("ShaderNodeMixRGB")
        gate.inputs[1].default_value = (0, 0, 0, 1)
        link(path.outputs["Is Camera Ray"], gate.inputs[0])
        link(tone.outputs[0], gate.inputs[2])
        link(gate.outputs[0], bs.inputs["Emission Color"])
        base = n.new("ShaderNodeMixRGB")
        base.blend_type = "MULTIPLY"
        base.inputs[2].default_value = (0.44, 0.44, 0.44, 1)
        link(path.outputs["Is Camera Ray"], base.inputs[0])
        link(grad, base.inputs[1])
        link(base.outputs[0], bs.inputs[0])
        self.ramp = (0.80 + 0.22 * np.sin(np.pi * g.T * 0.8) + 0.13 * g.T).astype("f")

    def update(self):
        g = self.g
        k = g.king
        B = k.base.rotation_euler.to_matrix() @ k.body.rotation_euler.to_matrix()
        R = np.asarray(B, dtype="f")
        S = np.asarray(B @ k.head.rotation_euler.to_matrix(), dtype="f")
        N = (g.normal @ S.T) * g.blend + (g.normal @ R.T) * g.bOne
        x, y, z = N.transpose(2, 0, 1)
        broad = np.clip(-0.74 * y - 0.37 * x + 0.56 * z + 0.01, 0, 1)
        cool = np.clip(0.78 * x + 0.50 * y + 0.32 * z, 0, 1)
        amber = np.clip(0.78 * x - 0.61 * y - 0.12 * z, 0, 1)
        # Warm bounced light under the jaw, cooler at the window, with a soft root falloff.
        self.tint[:, :, 0] = (0.25 + 0.76 * broad + 0.31 * amber + 0.13 * cool) * self.ramp
        self.tint[:, :, 1] = (0.15 + 0.48 * broad + 0.16 * amber + 0.23 * cool) * self.ramp
        self.tint[:, :, 2] = (0.089 + 0.255 * broad + 0.088 * amber + 0.36 * cool) * self.ramp
        self.surface.data.foreach_set("color", self.tint.ravel())
        g.h.update_tag()
