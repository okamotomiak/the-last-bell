"""Campaign cast fitted to the five high-table shots. Blender Z is up."""
from math import sin, sqrt
import numpy as np
from viseme import controls
from performance import act, drop, pulse, timing
from workshop import V, black, brass, ease, lathe, leather, model, obj, orb, ring, rot, steel, tube
from linen import fit as fit_cloth
from faces import Face, landmarks
from hall import goblet


def detail(nt, bs):
    # Preserve the source albedo and give the woven surfaces a fine grain.
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 288
    noise.inputs["Detail"].default_value = 2
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.22
    bump.inputs["Distance"].default_value = 0.00043
    nt.links.new(noise.outputs[0], bump.inputs["Height"])
    nt.links.new(bump.outputs[0], bs.inputs["Normal"])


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
        detail(nt, bs)
        vs = self.mesh.data.vertices
        self.rest = np.empty(len(vs) * 3, dtype=np.float32)
        vs.foreach_get("co", self.rest)
        self.rest = self.rest.reshape(-1, 3)
        X, Y, Z = self.rest.T
        self.face = Face(kind, self.head, self.mesh, self.rest) if hero else None

        def weight(v):
            v = np.clip(v, 0, 1)
            return (v * v * (3 - 2 * v))[:, None]

        # The one unnamed guard uses the original field proportions.
        fit = landmarks.get(kind, {
            "shoulder": (0.115, 0.771, -0.009), "elbow": (0.196, 0.649, 0.026),
            "palm": (0.273, 0.534, 0.052), "neck": 0.855, "pit": 0.13, "edge": 0.20,
        })
        self.neck = V((0, -fit.get("neckZ", 0), fit["neck"]))
        self.head_weight = weight((Z - self.neck.z + 0.032) / 0.054) * weight((0.105 - np.abs(X)) / 0.032)
        self.arms = []
        for side in [-1, 1]:
            def joint(name):
                x, y, z = fit[name]
                return V((side * x, -z, y))

            shoulder, elbow, palm = joint("shoulder"), joint("elbow"), joint("palm")
            grip = side == -1 and kind == "varen"
            u = np.clip((0.741 - Z) / 0.175, 0, 1)
            border = fit["pit"] + (fit["edge"] - fit["pit"]) * u * u * (3 - 2*u)
            arm = (weight((side * X - border + 0.019) / 0.038) * weight((Z - 0.365) / 0.046)
                   * weight((0.868 - Z) / 0.089) * weight((0.079 - Y) / 0.053))
            lower = weight((elbow.z + 0.033 - Z) / 0.066)
            if grip:
                # The hidden fingers close inside a fitted replacement gauntlet.
                self.rest[:] += arm * weight((palm.z + 0.044 - Z) / 0.035) * (np.array(palm) - self.rest) * 0.975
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
        self.cloth = fit_cloth(self.rest, self.arms) if hero else None

    def pose(self, f):
        t = f / 24
        c, elapsed, u = timing(f)
        yaw, pitch, roll, gaze, brow, smile, lean, blink, op, rounding, wide = act(self.kind, f)
        # The beard flows into the collar. Share the king’s turn with his shoulders.
        shoulder_turn = 0.47 if self.kind == "aldwyn" else 0.17
        self.body.rotation_euler = (lean, 0, shoulder_turn * yaw)
        yaw *= 1.17 - shoulder_turn
        self.body.location = (0, lean * 0.61, 0)
        points = self.rest.copy()
        if self.cloth:
            self.cloth(points, f, yaw)
        if self.face:
            dental = None
            # Drive only the lips with shot-local time.
            if (self.kind == "aldwyn" and c in (0, 1, 4)) or (self.kind == "teodor" and c == 2):
                op, rounding, wide, teeth, tongue = controls(c, elapsed)
                dental = (teeth, tongue)
            self.face.pose(points, gaze, brow, smile, blink, op, rounding, wide, dental)
        R = rot(pitch, roll, yaw)
        move = self.neck - R @ self.neck
        self.head.location = move
        self.head.rotation_euler = R.to_euler()
        points += (points @ np.asarray(R).T + move[:] - points) * self.head_weight
        for side, S, E, P, grip, arm, lower in self.arms:
            rest = E - S
            give = 0.008 * sin(1.9 * t + side)
            dest = V((side * (0.023 + give), -0.023, -0.15))
            if self.kind == "teodor" and c == 2:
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
            elif self.kind == "aldwyn":
                emphasis = pulse(t, 4, 2.8) + pulse(t, 9.4, 2.1)
                distal = V((side * (-0.09 + 0.092 * emphasis), -0.165, -0.078 + 0.129 * emphasis))
            elif self.kind == "teodor" and c == 2:
                distal = V((0.022 * side, -0.19, 0.08 * pulse(elapsed, 1.87, 2.06) - 0.041))
            b = (P - E).rotation_difference(distal).to_matrix()
            A = points @ np.asarray(a).T + tuple(S - a @ S)
            B = points @ np.asarray(b).T + tuple(elbow - b @ E)
            points += ((1 - lower) * A + lower * B - points) * arm
        self.mesh.data.vertices.foreach_set("co", points.ravel())
        self.mesh.data.update()
