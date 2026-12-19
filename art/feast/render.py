"""Render numbered frames or a preview selection from a prepared working directory."""

import sys, os

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from pathlib import Path
from cast import Actor
from performance import timing
from workshop import V, ease, obj, s, smooth
from hall import hall, animate_flames
from linen import sway

hall()
cast = [
    Actor("aldwyn", 0, 0.14, 1.934, -0.03),
    Actor("teodor", -1.35, -0.033, 1.81, 0.50),
    Actor("varen", 1.41, -0.09, 1.903, -0.50),
    Actor("ilse", -2.099, 0.185, 1.718, 0.79),
    Actor("brannoc", 2.38, 0.565, 1.92, -0.84, False),
    Actor("footman", -2.68, 0.92, 1.81, 0.54, False),
]
cam = obj("Feast", bpy.data.cameras.new("Lens"))
s.camera = cam
cam.data.dof.use_dof = True
cam.data.dof.aperture_blades = 8


def camera(f):
    c, t, u = timing(f)

    def setshot(origin, target, lens, iris=3.2, distance=0):
        cam.location = origin
        cam.rotation_euler = (V(target) - V(origin)).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = lens
        cam.data.dof.aperture_fstop = iris
        cam.data.dof.focus_distance = distance or (V(target) - V(origin)).length

    if c == 0:
        k = smooth(u)
        setshot(
            (-0.97 + 0.96 * k, -6.61 + 1.49 * k, 2.53 - 0.72 * k), (0, 0.36, 2.013 - 0.25 * k), 33 + k * 1.3, 4.3
        )
    elif c == 1:
        setshot((1.05 - 0.62 * u, -2.182 + 0.495 * u, 1.722 + 0.066 * u), (0.014, 0.021, 1.729), 66 + u * 2, 2.9)
    elif c == 2:
        setshot((-0.697 + 0.33 * u, -1.957 + 0.266 * u, 1.663), (-1.253, -0.083, 1.603), 63, 3.3)
    elif c == 3:
        k = ease(t, 0.92, 1.82)
        setshot(
            (1.217 - 0.824 * k, -1.87 - 0.245 * k, 1.414 + 0.225 * k),
            (0.977 + 0.365 * k, -0.365 + 0.211 * k, 1.164 + 0.516 * k + 0.156 * (1 - ease(t, 0.05, 0.79))),
            55 + 6 * k,
            3,
        )
    elif c == 4:
        setshot((-0.643 - 0.077 * u, -1.82 + 0.143 * u, 1.784), (-0.096, 0.044, 1.744), 68, 3.1)


portraits = None
if os.getenv("BLENDKIT_DIR"):
    from blendkit.portraits import Portraits
    portraits = Portraits(Path(os.environ["BLENDKIT_DIR"]).resolve(), cast)


def pose(actor, f):
    actor.pose(f)
    if portraits:
        portraits.pose(actor, f)


def render(f):
    s.frame_set(f)
    # Do not invalidate the acceleration structures for off-camera actors.
    cut, _, _ = timing(f)
    for i, actor in enumerate(cast):
        if i in ((0, 1, 2, 3, 4, 5), (0,), (1, 3, 5), (0, 2, 4), (0,))[cut]:
            pose(actor, f)
    animate_flames(f / 24)
    sway(f)
    camera(f)
    s.render.filepath = os.path.abspath(os.getenv("DEST", "frames") + "/%04d.jpg" % f)
    bpy.ops.render.render(write_still=True)


# Restore the last visible poses when a render job starts mid-sequence.
# This keeps the background cast, reflections and indirect light identical.
first = int(sys.argv[sys.argv.index("--") + 1].split(":")[0])
if first >= 156:
    for actor in cast:
        pose(actor, 155)
if first >= 334:
    pose(cast[0], 333)
if first >= 459:
    for i in (1, 3, 5):
        pose(cast[i], 458)
if first >= 516:
    for i in (0, 2, 4):
        pose(cast[i], 515)
for arg in sys.argv[sys.argv.index("--") + 1 :]:
    for f in range(*map(int, arg.split(":"))) if ":" in arg else [int(arg)]:
        render(f)
