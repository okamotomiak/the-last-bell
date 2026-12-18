"""Separate cinematic wardrobe and deformation, never touches the playable mesh."""

from math import cos, pi, sin, sqrt, tau
import numpy as np
from performance import act, drop, pulse, timing
from workshop import (
    V,
    black,
    block,
    brass,
    cream,
    ease,
    garnet,
    gold,
    jade,
    lathe,
    leather,
    material,
    model,
    obj,
    orb,
    ring,
    rng,
    rot,
    shell,
    smooth,
    steel,
    tube,
    wine,
)
from faces import Face
from hall import goblet

silver = material("Ash blond", (0.214, 0.143, 0.085), 0.81, 0, 142)
white = material("Pale locks", (0.46, 0.365, 0.275), 0.79, 0, 212)
dark = material("Raven hair", (0.004, 0.0021, 0.0009), 0.67, 0, 140)
umber = material("Chestnut", (0.122, 0.047, 0.013), 0.73, 0, 119)


def dye(kind, nt, bs, tex):
    def node(k):
        return nt.nodes.new("ShaderNode" + k)

    def feed(v, slot):
        if isinstance(v, (float, int)):
            slot.default_value = v
        elif isinstance(v, tuple):
            slot.default_value = (*v, 1)
        else:
            nt.links.new(v, slot)

    def op(k, a, b=0):
        o = node("Math")
        o.operation = k
        feed(a, o.inputs[0])
        feed(b, o.inputs[1])
        return o.outputs[0]

    def tint(base, target, weight, mode="MIX"):
        o = node("MixRGB")
        o.blend_type = mode
        feed(weight, o.inputs[0])
        feed(base, o.inputs[1])
        feed(target, o.inputs[2])
        return o.outputs[0]

    color = tex.outputs[0]
    xyz = node("SeparateXYZ")
    nt.links.new(node("TexCoord").outputs["Generated"], xyz.inputs[0])
    X, Y, Z = xyz.outputs
    rc = node("SeparateColor")
    nt.links.new(color, rc.inputs[0])
    R, G, B = rc.outputs[:3]

    def fade(a, lo, hi):
        return op("MINIMUM", 1, op("MAXIMUM", 0, op("MULTIPLY", op("SUBTRACT", a, lo), 1 / (hi - lo))))

    if kind == "axeman":
        lower = fade(Z, 0.925, 0.898)
        cheek = fade(op("ABSOLUTE", op("SUBTRACT", X, 0.5)), 0.045, 0.071)
        # Hold the mid-face warm and lift dark facial hair towards pearl.
        mask = op("MAXIMUM", fade(Z, 0.952, 0.972), op("MAXIMUM", cheek, lower))
        hair = op(
            "MULTIPLY",
            op("MULTIPLY", fade(Z, 0.855, 0.894), fade(op("ABSOLUTE", op("SUBTRACT", X, 0.5)), 0.113, 0.087)),
            op("MULTIPLY", mask, op("MINIMUM", 1, op("MAXIMUM", 0, op("MULTIPLY", op("SUBTRACT", 0.32, R), 7)))),
        )
        ash = tint(op("POWER", R, 0.46), (0.79, 0.69, 0.6), 1, "MULTIPLY")
        color = tint(color, ash, hair)
        color = tint(
            color,
            (1.5, 0.32, 0.32),
            op("MULTIPLY", fade(Z, 0.758, 0.716), fade(op("ABSOLUTE", op("SUBTRACT", X, 0.5)), 0.253, 0.212)),
            "MULTIPLY",
        )
    if kind in ("archer", "villager"):
        cloth = op("GREATER_THAN", G, op("MULTIPLY", R, 1.18))
        color = tint(color, (0.36, 0.57, 1.55) if kind == "archer" else (0.27, 1.15, 0.7), cloth, "MULTIPLY")
    if kind == "ladder":
        cap = op("MULTIPLY", op("GREATER_THAN", Z, 0.934), op("GREATER_THAN", R, op("MULTIPLY", G, 3.18)))
        color = tint(color, (0.082, 0.4, 0.25), cap, "MULTIPLY")
    nt.links.new(color, bs.inputs[0])
    noise = node("TexNoise")
    noise.inputs["Scale"].default_value = 288
    noise.inputs["Detail"].default_value = 2
    bump = node("Bump")
    bump.inputs["Strength"].default_value = 0.22
    bump.inputs["Distance"].default_value = 0.00043
    nt.links.new(noise.outputs[0], bump.inputs["Height"])
    nt.links.new(bump.outputs[0], bs.inputs["Normal"])


def circlet(parent, kind):
    king = kind == "axeman"
    radius = {"villager": 0.062, "ladder": 0.058, "axeman": 0.058}[kind]
    crown = obj(
        "Crown",
        None,
        (0, {"villager": 0.002, "ladder": -0.009, "axeman": -0.018}[kind], 0.964 if king else 0.961),
        parent,
    )
    r = radius
    h = 0.017 if king else 0.009
    mat = steel if kind == "ladder" else gold
    lathe(
        (0, 0, 0),
        [(-h / 2, r - 0.003), (-h / 2, r), (h / 2, r + 0.001), (h / 2, r - 0.002), (-h / 2, r - 0.003)],
        mat,
        crown,
        80,
    )
    for z in [-h / 2, h / 2]:
        ring((0, 0, z), r + 0.00067, 0.0014, brass if kind != "ladder" else gold, crown)
    for i in range(16):
        a = i * tau / 16
        point = obj("Bezel", None, (r * sin(a), -r * cos(a), 0), crown)
        point.rotation_euler.z = a
        if king:
            peak = 0.023 if i % 2 else 0.033
            for side in [-1, 1]:
                tube(
                    [(0, 0, peak), (0.004 * side, 0, peak * 0.62), (0.011 * side, 0.001, 0.009)],
                    0.00143,
                    gold,
                    point,
                )
                orb((0.0035 * side, -0.001, 0.015), (0.002, 0.002, 0.006), brass, point).rotation_euler.y = (
                    side * 0.44
                )
            orb((0, 0, peak), 0.0022, gold, point)
        if i % 2 == 0:
            block((0, -0.0015, 0), (0.009, 0.003, 0.009), brass, 0.0007, point).rotation_euler.y = pi / 4
            orb((0, -0.003, 0), (0.0037, 0.00195, 0.0049), garnet if kind == "ladder" else jade, point)
        else:
            orb((0, -0.0015, 0), 0.00191, cream, point)


def lock_curve(pts, r, mat, parent, ends):
    # Interpolate the centre line and taper together, to soften the silhouette.
    values = np.array([(*pt, k) for pt, k in zip(pts, ends)])
    dense = []
    for i in range(len(pts) - 1):
        a, b, c, d = values[[max(0, i - 1), i, i + 1, min(i + 2, len(pts) - 1)]]
        for t in (0, 0.25, 0.5, 0.75):
            dense.append(
                0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3)
            )
    dense.append(values[-1])
    return tube([p[:3] for p in dense], r, mat, parent, [max(0.003, p[3]) for p in dense])


def hair(parent, kind):
    # Directional tapered locks. The king's temples frame the longer beard.
    for side in [-1, 1]:
        for j in range(19):
            f = j / 18
            start = -0.038 + 0.075 * f
            q = 0.044 + 0.011 * sin(pi * f)
            color = (silver if j % 3 else white) if kind == "axeman" else (dark if j % 4 else umber)
            low = 0.826 + rng.uniform(-0.017, 0.025)
            pts = [
                (0.038 * side, start * 0.72, 0.979),
                (q * side, start - 0.002, 0.958),
                ((q + 0.004) * side, start, 0.937),
                ((q + 0.007) * side, start + 0.003, 0.908),
                ((q + 0.004) * side, start + 0.017, 0.879),
                ((q + 0.012) * side, start + 0.023, 0.85),
                ((q + 0.008) * side, start + 0.035, low),
            ]
            for h in range(3, 7):
                xx, yy, zz = pts[h]
                pts[h] = (
                    xx + side * (0.006 * sin(h * 1.5 + j * 0.2) + rng.uniform(-0.003, 0.003)),
                    yy + rng.uniform(-0.004, 0.004),
                    zz + rng.uniform(-0.012, 0.012),
                )
            lock_curve(pts, 0.0082, color, parent, [0.02, 0.53, 1, 0.89, 0.79, 0.51, 0.04])
    if kind == "axeman":
        for i in range(-24, 25):
            x = i * 0.00159
            h = abs(i) / 24
            Y = -0.091 + 0.028 * h * h
            pts = [
                (x, Y + 0.006, 0.889 + 0.019 * h),
                (x, Y, 0.879 + 0.018 * h),
                (x * 0.96, Y + 0.004, 0.863 + 0.014 * h),
                (x * 0.88, Y + 0.006, 0.844 + 0.02 * h),
                (x * 0.69, Y + 0.013, 0.817 + 0.035 * h + rng.uniform(-0.005, 0.005)),
            ]
            pts = [
                (
                    0.8 * X + 0.2 * pts[max(0, k - 1)][0] + 0.0022 * sin(k * 1.78 + i * 0.3),
                    Y - 0.0017 * cos(i * 0.87 + k * 0.81),
                    Z + rng.uniform(-0.002, 0.002),
                )
                for k, (X, Y, Z) in enumerate(pts)
            ]
            lock = lock_curve(pts, 0.0051, white if i % 3 else silver, parent, [0.1, 0.85, 1, 0.7, 0.025])
            lock["jaw"] = 1 - h * 0.84
            for offset in [-0.0014, 0.0014]:
                strand = lock_curve(
                    [(x + offset, y - 0.00428, z + 0.002) for x, y, z in pts],
                    0.00039,
                    silver,
                    parent,
                    [0.01, 0.76, 1, 0.6, 0.01],
                )
                strand["jaw"] = lock["jaw"]
        for side in [-1, 1]:
            for k in range(5):
                lock_curve(
                    [
                        (-0.001 * side, -0.084, 0.913 + k * 0.00034),
                        (0.01 * side, -0.086, 0.911 + k * 0.00065),
                        (0.019 * side, -0.084, 0.903 + k * 0.00085),
                        (0.027 * side, -0.081, 0.889 + k * 0.001),
                    ],
                    0.0035,
                    silver if k % 3 == 1 else white,
                    parent,
                    [0.54, 1, 0.72, 0.001],
                )
    else:
        for i in range(-12, 13):
            x = i * 0.0039
            orb(
                (
                    x * 0.73,
                    -0.035 + 0.013 * abs(i) / 12,
                    0.979 + 0.008 * (1 - abs(i) / 12) + rng.uniform(-0.002, 0.002),
                ),
                (0.01, 0.022, 0.013),
                dark,
                parent,
            )
            tube(
                [
                    (x * 0.7 - 0.006, -0.039, 0.98),
                    (x * 0.78, -0.047, 0.973),
                    (x * 0.91, -0.053 + 0.018 * abs(i) / 12, 0.964),
                    (x + 0.003, -0.062 + 0.024 * abs(i) / 12, 0.946 + rng.uniform(-0.003, 0.008)),
                ],
                0.0068,
                dark,
                parent,
                [0.35, 1, 0.84, 0.02],
            )


def wardrobe(kind, body, head):
    if kind in ("axeman", "villager", "ladder"):
        circlet(head, kind)
    if kind in ("axeman", "ladder"):
        hair(head, kind)
    if kind in ["axeman", "ladder", "archer"]:
        for side in [-1, 1]:
            cx = side * 0.097
            if kind == "ladder":
                # Articulated shoulder plates with turned gold edge and rivets.
                for j in range(3):
                    pt = (side * (0.126 + 0.012 * j), 0.006, 0.79 - j * 0.031)
                    obj1 = lathe(
                        pt,
                        [(-0.008, 0.064), (0.002, 0.072), (0.031, 0.061), (0.049, 0.036), (0.052, 0.001)],
                        black if j == 1 else steel,
                        body,
                        28,
                    )
                    obj1.rotation_euler.y = side * 0.17
                    ring((0, 0, 0.002), 0.072, 0.0023, gold, obj1)
                    for k in range(5):
                        a = -0.71 + k * 0.36
                        orb((0.067 * sin(a), -0.067 * cos(a), 0.012), 0.0034, brass, obj1)
            if kind == "axeman" or (kind == "ladder" and side == 1):

                def pleat(i, j):
                    u = i / 18
                    v = j / 21
                    return (
                        side * (0.063 + u * 0.107 + v * 0.035),
                        -0.076 + 0.091 * smooth(u) + 0.015 * v + 0.012 * sin(u * 18 + v * 2),
                        0.826 - 0.135 * (u - 0.27) ** 2 - 0.39 * v,
                    )

                shell([pleat(i, j) for j in range(22) for i in range(19)], 19, wine, body, False)
                for i in [0, 1, 17]:
                    tube([pleat(i, j) for j in range(22)], 0.0016, gold, body)
            if kind != "archer":
                p = obj("Seal", None, (cx, -0.097 if kind == "axeman" else -0.075, 0.773), body)
                orb((0, 0, 0), (0.019, 0.007, 0.019), brass, p)
                ring((0, -0.005, 0), 0.015, 0.002, gold, p).rotation_euler.x = pi / 2
                orb((0, -0.008, 0), (0.007, 0.003, 0.008), garnet if kind == "ladder" else jade, p)
        if kind != "archer":
            for i in range(35):
                x = i / 34 * 2 - 1
                y = -0.099 if kind == "axeman" else -0.087
                a = ring((0.097 * x, y, 0.741 + 0.032 * x * x), 0.00345, 0.00096, gold, body, 12)
                a.rotation_euler.x = 1.57 if i % 2 else 0.67


def gauntlet(wrist):
    orb((0, 0, 0.017), (0.029, 0.029, 0.034), leather, wrist)
    for j in range(3):
        lathe((0, 0, 0.018 + 0.019 * j), [(-0.016, 0.032), (-0.012, 0.034), (0.01, 0.03)], steel, wrist, 20)
        ring((0, 0, 0.006 + 0.019 * j), 0.034, 0.0017, brass, wrist)


class Actor:
    def __init__(self, kind, x, y, height, yaw, hero=True):
        self.kind = kind
        self.base = obj(kind, None, (x, y, 0))
        self.base.rotation_euler.z = yaw
        self.base.scale = (height,) * 3
        self.body = obj("Spine", None, parent=self.base)
        self.head = obj("Neck", None, parent=self.body)
        self.mesh, nt, bs, tex = model(kind)
        self.mesh.parent = self.body
        dye(kind, nt, bs, tex)
        vs = self.mesh.data.vertices
        self.rest = np.empty(len(vs) * 3, dtype=np.float32)
        vs.foreach_get("co", self.rest)
        self.rest = self.rest.reshape(-1, 3)
        X, Y, Z = self.rest.T
        self.face = Face(kind, self.head, self.mesh, self.rest) if hero else None

        def weight(v):
            v = np.clip(v, 0, 1)
            return (v * v * (3 - 2 * v))[:, None]

        self.neck = V((0, 0, 0.855 if kind != "captain" else 0.813))
        self.head_weight = weight((Z - self.neck.z + 0.041) / 0.056) * weight((0.111 - np.abs(X)) / 0.04)
        self.arms = []
        for side in [-1, 1]:
            shoulder = V((side * 0.115, 0.009, 0.771))
            ax = kind == "axeman"
            elbow = V((side * (0.219 if ax else 0.196), -0.026, 0.649))
            palm = V((side * (0.281 if ax else 0.273), -0.077 if ax else -0.052, 0.534))
            grip = side == -1 and kind == "ladder"
            arm = weight((side * X - 0.104 - 0.07 * np.clip((0.68 - Z) / 0.142, 0, 1)) / 0.058)
            lower = weight((0.671 - Z) / 0.065)
            if grip:
                # The hidden fingers close inside a fitted replacement gauntlet.
                self.rest[:] += arm * weight((0.571 - Z) / 0.04) * (np.array(palm) - self.rest) * 0.975
                self.wrist = obj("Bracer", None, parent=self.body)
                gauntlet(self.wrist)
                self.cup = goblet((0, 0, 0))
                self.cup.parent = self.base
                self.grip = obj("Articulated glove", None, parent=self.base)
                self.grip.scale = (1 / height,) * 3
                self.cup.scale = (1 / height,) * 3
                orb((-0.027, 0.008, 0.077), (0.034, 0.038, 0.055), leather, self.grip)
                self.fingers = []
                for k in range(4):
                    z = 0.05 + k * 0.016
                    finger = obj("Finger", None, parent=self.grip)
                    self.fingers.append(finger)
                    tube(
                        [
                            (-0.04, 0.004, z),
                            (-0.025, -0.023, z),
                            (-0.006, -0.026, z),
                            (0.014, -0.019, z),
                            (0.019, 0.002, z),
                        ],
                        0.0091,
                        steel,
                        finger,
                    )
                    for px, py in [(-0.024, -0.023), (-0.007, -0.026), (0.012, -0.02)]:
                        orb((px, py, z), (0.0094, 0.0096, 0.0093), black, finger, n=10)
                    orb((-0.013, -0.034, z), (0.004, 0.001, 0.0035), brass, finger, n=8)
                tube(
                    [(-0.036, 0.031, 0.086), (-0.02, 0.016, 0.106), (0.006, 0.009, 0.105)], 0.014, steel, self.grip
                )
            self.arms.append((side, shoulder, elbow, palm, grip, arm, lower))
        wardrobe(kind, self.body, self.head)
        self.chin = [(child, child["jaw"]) for child in self.head.children if "jaw" in child]

    def pose(self, f):
        t = f / 24
        c, elapsed, u = timing(f)
        yaw, pitch, roll, gaze, brow, smile, lean, blink, op, rounding, wide = act(self.kind, f)
        self.body.rotation_euler = (lean, 0, 0.17 * yaw)
        self.body.location = (0, lean * 0.61, 0)
        points = self.rest.copy()
        for lock, w in self.chin:
            lock.location = (0, 0.0006 * op * w, -0.0037 * op * w)
        if self.face:
            self.face.pose(points, gaze, brow, smile, blink, op, rounding, wide)
        R = rot(pitch, roll, yaw)
        move = self.neck - R @ self.neck
        self.head.location = move
        self.head.rotation_euler = R.to_euler()
        points += (points @ np.asarray(R).T + move[:] - points) * self.head_weight
        for side, S, E, P, grip, arm, lower in self.arms:
            rest = E - S
            give = 0.008 * sin(1.9 * t + side)
            dest = V((side * (0.023 + give), -0.023, -0.15))
            if self.kind == "archer" and c == 2:
                dest.y -= 0.079 * pulse(elapsed, 1.02 + side * 0.53, 1.7)
            a = rest.rotation_difference(dest).to_matrix()
            elbow = S + a @ rest
            distal = V((-side * 0.046, -0.079, -0.154))
            if grip:
                h = drop(f)
                cup = V((-0.112, -0.292 + 0.069 * (1 - h), 1.001 / 1.903 + 0.108 * (1 - h)))
                self.cup.location = cup
                # World-space contact at the top of the plank, independent of lean.
                release = ease(t, 20.04, 20.6)
                self.grip.location = cup + V((-0.056 * release, 0.053 * release**3, 0.018 * release))
                for j, finger in enumerate(self.fingers):
                    finger.rotation_euler.z = -(0.28 + 0.026 * j) * ease(t, 19.98, 20.31)
                wrist = self.grip.location + V((-0.023, 0.018, 0.041))
                goal = self.body.rotation_euler.to_matrix().inverted() @ (wrist - self.body.location)
                d = (S - goal).length
                r = (S - E).length
                q = (E - P).length
                vec = (goal - S).normalized()
                projection = (d * d + r * r - q * q) / (2 * d)
                axis = V((-0.77, 0.23, -0.53))
                axis = (axis - vec * axis.dot(vec)).normalized()
                elbow = S + vec * projection + axis * sqrt(max(0.00002, r * r - projection**2))
                a = rest.rotation_difference(elbow - S).to_matrix()
                distal = goal - elbow
                self.wrist.location = goal
                self.wrist.rotation_euler = (-distal).to_track_quat("Z", "Y").to_euler()
            elif self.kind == "axeman":
                emphasis = pulse(t, 4, 2.8) + pulse(t, 9.4, 2.1)
                distal = V((side * (-0.09 + 0.092 * emphasis), -0.165, -0.078 + 0.129 * emphasis))
            elif self.kind == "archer" and c == 2:
                distal = V((0.022 * side, -0.19, 0.08 * pulse(elapsed, 1.87, 2.06) - 0.041))
            b = (P - E).rotation_difference(distal).to_matrix()
            A = points @ np.asarray(a).T + tuple(S - a @ S)
            B = points @ np.asarray(b).T + tuple(elbow - b @ E)
            points += ((1 - lower) * A + lower * B - points) * arm
        self.mesh.data.vertices.foreach_set("co", points.ravel())
        self.mesh.data.update()
