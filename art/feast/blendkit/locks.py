"""Render the princes' and attendants' live comb paths as individual fibres."""

import json
from pathlib import Path

import bpy
import numpy as np
from mathutils.kdtree import KDTree
from workshop import material, obj

palette = {
    "teodor": ((0.032, 0.012, 0.007), (0.246, 0.096, 0.036)),
    "varen": ((0.012, 0.007, 0.005), (0.13, 0.064, 0.031)),
    "ilse": ((0.134, 0.044, 0.02), (0.52, 0.24, 0.079)),
    "brannoc": ((0.059, 0.04, 0.028), (0.51, 0.402, 0.283)),
}


class Locks:
    def __init__(self, actor):
        name = actor.kind
        self.actor = actor
        root = Path(__file__).resolve().parents[3] / "public/campaign/cinema"
        data = np.fromfile(root / ("locks.bin" if name == "teodor" else name + ".bin"), "<f4").reshape(-1, 190)
        data = data[data[:, 0] == 1]
        rows = data[:, 6:].reshape(-1, 23, 8)
        # Welded Cycles vertices use Z up. Resolve the UV seam indices once.
        verts = np.array(json.loads(Path("data", name + ".json").read_text())[0])
        tree = KDTree(len(actor.rest))
        for i, v in enumerate(actor.rest):
            tree.insert(v, i)
        tree.balance()
        index = rows[:, :, :3].astype(int)
        unique, inv = np.unique(index, return_inverse=True)
        match = [tree.find(verts[i]) for i in unique]
        if max(v[2] for v in match) > 1e-5:
            raise ValueError("Stale hair binding for " + name)
        self.indices = np.array([v[1] for v in match])[inv].reshape(index.shape)
        self.weights = np.concatenate([1 - rows[:, :, 3:5].sum(-1, keepdims=True), rows[:, :, 3:5]], axis=2)
        self.rest = np.empty_like(actor.rest)
        axis = data[:, 1, None]
        width = data[:, 3, None, None]
        normals = np.column_stack([data[:, 2] * (1 - data[:, 1]), np.zeros(len(data)), data[:, 1]])
        self.normals = normals[:, None, :]
        u = np.linspace(0, 1, 23)[None, None, :]
        self.u = u
        seed = np.random.default_rng(63)
        n = 44
        spread = seed.uniform(-1.0, 1.0, (len(data), n, 1))
        phase = seed.random((len(data), n, 1)) * 6.28
        self.offset = np.clip(rows[:, :, [5, 7, 6]] * [1, -1, 1], -0.003, 0.003)
        self.offset[:, :1] = 0
        self.width = width * (spread + 0.095 * np.sin(4 * u + phase)) * (0.09 + 0.91 * np.sin(u * 2.76))
        self.height = (0.0002 + 0.0012 * seed.random((len(data), n, 1))) * np.sin(u * 2.74)
        self.phase = phase
        self.hair = bpy.data.hair_curves.new(name + " temple locks")
        self.hair.add_curves([23] * (len(data) * n))
        obj(name + " groom", self.hair, parent=actor.body)
        radius = (
            (0.000045 + 0.000055 * seed.random((len(data), n, 1)))
            * (1 - 0.95 * u**2)
            * (0.4 + 0.6 * np.minimum(1, 5 * u))
        )
        self.hair.attributes.new("radius", "FLOAT", "POINT").data.foreach_set(
            "value", radius.astype("f").ravel()
        )
        mat = material(name + " satin", palette[name][0], 0.77)
        graph = mat.node_tree
        ramp = graph.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].color = (*palette[name][0], 1)
        ramp.color_ramp.elements[1].color = (*palette[name][1], 1)
        bs = graph.nodes["Principled BSDF"]
        bs.inputs["Specular IOR Level"].default_value = 0.23
        graph.links.new(graph.nodes.new("ShaderNodeHairInfo").outputs["Random"], ramp.inputs[0])
        graph.links.new(ramp.outputs[0], bs.inputs[0])
        self.hair.materials.append(mat)

    def pose(self, frame):
        actor = self.actor
        actor.mesh.data.vertices.foreach_get("co", self.rest.ravel())
        rotation = np.array(actor.head.rotation_euler.to_matrix())
        path = np.einsum("ijk,ijkl->ijl", self.weights, self.rest[self.indices]) + self.offset @ rotation.T
        normal = self.normals @ rotation.T
        across = np.cross(np.gradient(path, axis=1), normal)
        across /= np.maximum(np.linalg.norm(across, axis=-1, keepdims=True), 1e-9)
        height = self.height + 0.00037 * self.u**2 * np.sin(self.phase + frame / 8 - self.u)
        points = (
            path[:, None, :, :]
            + self.width[:, :, :, None] * across[:, None, :, :]
            + height[:, :, :, None] * normal[:, None, :, :]
        )
        self.hair.position_data.foreach_set("vector", points.astype("f").ravel())
        self.hair.update_tag()
