import os

import bpy
from mathutils import Vector


def studio():
    os.makedirs("tiles", exist_ok=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples = int(os.getenv("SPP", "6"))
    s.cycles.max_bounces = 3
    s.cycles.transparent_max_bounces = 26
    s.cycles.use_denoising = True
    s.render.film_transparent = True
    s.render.resolution_x = s.render.resolution_y = int(os.getenv("RES", "600"))
    s.render.resolution_percentage = 100
    s.render.image_settings.file_format = "PNG"
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = "AgX - Medium High Contrast"
    s.world = bpy.data.worlds.new("Overcast")
    s.world.color = (0.52, 0.62, 0.73)

    def sun(p, e, c):
        bpy.ops.object.light_add(type="SUN", location=p)
        a = bpy.context.object
        a.data.color = c
        a.data.energy = e
        a.data.angle = 0.22
        a.rotation_euler = Vector(p).to_track_quat("Z", "Y").to_euler()

    sun((-3, -3.6, 6), 4.3, (1, 0.89, 0.65))
    sun((2, 3.1, 4), 3.8, (1, 0.96, 0.76))
    bpy.ops.object.camera_add()
    s.camera = bpy.context.object
    s.camera.data.type = "ORTHO"
    return s


def expose(s, n, p, at, w):
    s.camera.location = p
    s.camera.rotation_euler = (Vector(at) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
    s.camera.data.ortho_scale = w
    s.render.filepath = os.path.abspath(f"tiles/{n:02d}.png")
    bpy.ops.render.render(write_still=True)
