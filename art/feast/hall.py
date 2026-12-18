"""Great hall at Kingsbell. Coordinates in metres."""

from math import cos, pi, sin, sqrt, tau
from workshop import (
    black,
    block,
    brass,
    cream,
    gold,
    indigo,
    lathe,
    light,
    material,
    mesh,
    model,
    obj,
    orb,
    ring,
    rng,
    shell,
    tube,
    wine,
)

oak = material("Oak", (0.147, 0.054, 0.019), 0.47, 0, 43)
oakdark = material("Bog oak", (0.048, 0.017, 0.008), 0.55, 0, 11)
stone = [material("Limestone", (g, g * 0.86, g * 0.7), 0.82, 0, 24) for g in [0.22, 0.27, 0.19, 0.25, 0.24]]
wax = material("Beeswax", (0.88, 0.63, 0.35), 0.6)
flame = material("Flame", (1, 0.43, 0.079), 0.48, 0, 13, 21)
heart = material("Flame centre", (1, 0.85, 0.57), 0.4, 0, 0, 43)
burnished = material("Old gold thread", (0.75, 0.405, 0.107), 0.52, 0.35, 130)
window = material("Moonlight", (0.09, 0.24, 0.53), 0.56, 0, 0, 1.62)
pane = material("Azure glass", (0.021, 0.087, 0.29), 0.5, 0, 0, 1.8)
lead = material("Lead cames", (0.035, 0.042, 0.052), 0.63, 0.64)
bread = material("Oat crust", (0.56, 0.203, 0.038), 0.74, 0, 73)
grapes = [material("Grape", c, 0.28) for c in [(0.079, 0.012, 0.04), (0.144, 0.019, 0.038), (0.084, 0.009, 0.013)]]
apples = [material("Apple", c, 0.31, 0, 65) for c in [(0.45, 0.031, 0.011), (0.69, 0.26, 0.019)]]
drink = material("Wine", (0.078, 0.0018, 0.004), 0.116, 0.4)
flicker = []


def candle(x, y, z, h, fire=False):
    lathe(
        (x, y, z),
        [
            (0, 0.001),
            (0, 0.084),
            (0.012, 0.088),
            (0.017, 0.072),
            (0.027, 0.051),
            (0.044, 0.026),
            (0.062, 0.027),
            (0.105, 0.015),
            (0.13, 0.021),
            (0.153, 0.034),
            (0.16, 0.06),
            (0.17, 0.056),
            (0.167, 0),
        ],
        brass,
        n=24,
    )
    z += 0.168
    lathe(
        (x, y, z),
        [(0, 0.024), (0.003, 0.031), (h - 0.012, 0.029), (h, 0.027), (h - 0.009, 0.01), (h - 0.007, 0)],
        wax,
        n=20,
    )
    for k in range(3):
        a = rng.random() * tau
        orb(
            (x + 0.029 * cos(a), y + 0.029 * sin(a), z + h - 0.024),
            (0.004, 0.004, rng.uniform(0.013, 0.03)),
            wax,
            n=8,
        )
    stem = obj("Light", None, (x, y, z + h))
    lathe((0, 0, 0), [(0.003, 0.001), (0.016, 0.011), (0.033, 0.008), (0.073, 0.0006)], flame, stem, 12)
    orb((0, -0.004, 0.019), (0.008, 0.009, 0.018), heart, stem, n=10)
    lamp = light((x, y, z + h + 0.058), 4.8, (1, 0.421, 0.145), 0.094) if fire else None
    flicker.append((stem, lamp, rng.uniform(0, 7)))


def goblet(pos):
    cup = obj("Chased goblet", None, pos)
    lathe(
        (0, 0, 0),
        [
            (0, 0.001),
            (0, 0.067),
            (0.006, 0.071),
            (0.013, 0.052),
            (0.024, 0.033),
            (0.042, 0.014),
            (0.107, 0.013),
            (0.116, 0.027),
            (0.131, 0.036),
            (0.159, 0.063),
            (0.203, 0.078),
            (0.24, 0.079),
            (0.247, 0.084),
            (0.25, 0.08),
            (0.248, 0.076),
            (0.205, 0.071),
            (0.156, 0.039),
            (0.15, 0),
        ],
        brass,
        cup,
    )
    for z, r in [
        (0.009, 0.064),
        (0.05, 0.016),
        (0.104, 0.016),
        (0.121, 0.029),
        (0.212, 0.078),
        (0.235, 0.08),
        (0.248, 0.082),
    ]:
        ring((0, 0, z), r, 0.0026, gold, cup)
    orb((0, 0, 0.076), (0.023, 0.023, 0.031), gold, cup)
    for i in range(18):
        a = tau * i / 18
        tube(
            [
                (cos(a) * r, sin(a) * r, z)
                for z, r in [(0.137, 0.043), (0.159, 0.063), (0.189, 0.075), (0.206, 0.078)]
            ],
            0.0022,
            gold,
            cup,
        )
    lathe((0, 0, 0.216), [(0, 0.073), (0, 0.001)], drink, cup)
    return cup


def banner(x, y, base):
    # Sewn split-tail hanging with the twin ropes and bell of the house.
    def cloth(u, v):
        return (
            x + u,
            y + 0.047 * sin(12 * u + 0.55 * v) + 0.02 * cos(25 * u + v),
            5.65 - v - 0.31 * (1 - abs(u) / 0.83) * max(0, v - 3),
        )

    shell([cloth(i * 0.0415, 4 * j / 40) for j in range(41) for i in range(-20, 21)], 41, base, closed=False)

    def seam(points, r=0.015):
        tube([(X, Y - 0.015, Z) for X, Y, Z in (cloth(u, v) for u, v in points)], r, burnished)

    for sign in [-1, 1]:
        for U in [0.68, 0.764]:
            seam([(sign * U, t * 0.05) for t in range(80)])
        seam([(sign * 0.19, v * 0.04) for v in range(44)])
        seam(
            [
                (sign * u, v)
                for u, v in [
                    (0, 1.59),
                    (0.18, 1.69),
                    (0.27, 1.88),
                    (0.34, 2.28),
                    (0.45, 2.41),
                    (0.45, 2.46),
                    (0, 2.46),
                ]
            ],
            0.043,
        )
        seam([(sign * 0.58 * sin(i * pi / 60), 2.08 + 0.76 * cos(i * pi / 60)) for i in range(61)], 0.015)
        seam([(sign * (0.024 + 0.52 * t / 20), 3.39 + 0.38 * sin(pi * t / 20)) for t in range(21)], 0.023)
    seam([(0.09 * cos(i * tau / 20), 2.58 + 0.09 * sin(i * tau / 20)) for i in range(21)], 0.036)


def hall():
    # Deep window reveals and clustered columns break up the rear wall.
    block((0, 5.16, 2.95), (12, 0.19, 6.33), stone[2])
    block((0, 4.77, 2.98), (4.25, 0.1, 6.14), stone[3])
    block((0, 0, -0.1), (16, 13, 0.2), stone[2])
    # A lower table, close enough to catch defocused flames on the approach.
    block((0, -3.39, 0.94), (7, 0.82, 0.137), oakdark, 0.014)
    for x in (-2.21, -1.92, 1.68, 1.99):
        candle(x, -3.28, 0.99, 0.72 if abs(x) < 1.95 else 0.51)
    for side in [-1, 1]:
        x = side * 3.32
        block((side * 5.73, 0, 3), (0.42, 13, 7), stone[2])
        for row in range(16):
            a = -5.7 if side < 0 else 0
            b = 0 if side < 0 else 5.7
            for i in range(9):
                X = a + i * 0.8 - 0.39 * (row % 2)
                if X > b or (row > 1 and abs(abs(X) - 3.32) < 1.69):
                    continue
                block(
                    (X, 4.7, 0.19 + row * 0.39), (0.793, rng.uniform(0.36, 0.48), 0.38), rng.choice(stone), 0.014
                )
        block((x, 4.98, 2.99), (2.58, 0.15, 4.66), window)
        for edge in [-1, 1]:
            block((x + edge * 1.39, 4.65, 3.3), (0.61, 0.5, 5.14), stone[2], 0.016)
        for j in range(-2, 3):
            X = x + j * 0.497
            block((X, 4.76, 2.93), (0.062, 0.18, 4.52), stone[2], 0.009)
            for k in range(10):
                Z = 1.02 + 0.41 * k
                if j < 2:
                    vs = [
                        (X + 0.2485, 4.86, Z + 0.205),
                        (X, 4.86, Z),
                        (X + 0.2485, 4.86, Z - 0.205),
                        (X + 0.497, 4.86, Z),
                    ]
                    mesh("Leadlight", vs, [(0, 1, 2, 3)], pane)
                    tube(vs, 0.014, lead, cyclic=True)
            for sign in [-1, 1]:
                tube(
                    [
                        (X + sign * 0.53 * (1 - cos(t * pi / 22)), 4.51, 3.62 + sin(t * pi / 22) * 0.91)
                        for t in range(12)
                    ],
                    0.044,
                    stone[0],
                )
        for X in [1.99 * side, 4.66 * side]:
            lathe(
                (X, 4.24, 0),
                [
                    (0, 0.42),
                    (0.38, 0.42),
                    (0.46, 0.29),
                    (0.55, 0.25),
                    (3.62, 0.25),
                    (3.76, 0.32),
                    (3.84, 0.325),
                    (3.99, 0.395),
                    (4.07, 0.395),
                    (4.13, 0.28),
                    (6, 0.28),
                ],
                stone[1],
                n=16,
            )
            for i in [-1, 0, 1]:
                lathe(
                    (X + 0.158 * i, 4.02, 0),
                    [(0.32, 0.089), (0.57, 0.083), (0.66, 0.069), (3.62, 0.071), (3.71, 0.09)],
                    stone[3],
                    n=14,
                )
            for z in [0.48, 3.82, 3.98]:
                ring((X, 4.24, z), 0.336, 0.025, brass)
            for side2 in [-1, 1]:
                tube(
                    [
                        (X + side2 * 1.63 * (1 - cos(t * pi / 52)), 4.22, 4 + 1.72 * sin(t * pi / 52))
                        for t in range(25)
                    ],
                    0.14,
                    stone[2],
                )
        banner(side * 1.16, 3.88, indigo if side == -1 else wine)
        for u in [2.1, 4.58]:
            for i in [-1, 0, 1]:
                candle(side * u + i * 0.185, 3.64, 1.72, 0.24 + 0.2 * (1 - abs(i)), i == 0)
            block((side * u, 3.86, 1.64), (0.69, 0.58, 0.17), oakdark, 0.033)
        block((side * 1.54, 1.82, 2.07), (0.24, 0.26, 4.14), oak, 0.026)
        for j in [-1, 1]:
            block((side * 1.54 + 0.09 * j, 1.68, 2.08), (0.027, 0.032, 4.12), brass, 0.006)
        for z in [0.3, 1.92, 3.62, 3.89]:
            block((side * 1.54, 1.82, z), (0.306, 0.31, 0.09), brass, 0.008)
        beam = block((side * 1.18, 1.82, 3.69), (0.173, 0.19, 1.22), oakdark, 0.013)
        beam.rotation_euler.y = -side * 0.79
        for j in range(3):
            # Twisted bell ropes lit by the windows.
            tube(
                [
                    (
                        side * 0.815 + 0.009 * cos(k * 0.847 + j * tau / 3),
                        1.55 + 0.009 * sin(k * 0.847 + j * tau / 3),
                        0.31 + 0.018 * k,
                    )
                    for k in range(216)
                ],
                0.0105,
                cream,
            )
        # The twin lines return to low cleats, taking the load off the clapper.
        tube(
            [
                (side * 0.815, 1.55, 0.313),
                (side * 0.832, 1.57, 0.268),
                (side * 0.864, 1.60, 0.25),
                (side * 1.5, 1.82, 0.301),
            ],
            0.018,
            cream,
        )
    block((0, 1.82, 4.165), (3.86, 0.43, 0.33), oak, 0.033)
    block((0, 1.55, 4.176), (3.9, 0.052, 0.048), brass, 0.009)
    bell, nt, bs, tex = model("cathedral-bell")
    bell.location = (0, 1.8, 2.27)
    bell.scale = (1.8,) * 3
    bs.inputs["Metallic"].default_value = 0.81
    bs.inputs["Roughness"].default_value = 0.32
    orb((0, 1.8, 2.29), (0.117, 0.117, 0.158), brass)
    block((0, 1.8, 3.99), (0.27, 0.3, 0.37), black, 0.015)
    # Oiled plank table, runner, candles and supper.
    for i in range(6):
        block((0, -0.49 - 0.198 * i, 0.939), (8, 0.196, 0.118), oak, 0.008)
    block((0, -0.98, 1.002), (7.99, 0.56, 0.009), wine, 0.003)
    for y in [-1.236, -1.211, -0.76, -0.738]:
        tube([(-4, y, 1.009), (4, y, 1.009)], 0.005, burnished)
    for x in [-3.12, -2.04, -0.83, 0.20, 1.98, 3.2]:
        for k in [-1, 0, 1]:
            candle(
                x + 0.132 * k,
                -1.27 + 0.149 * abs(k),
                1.01,
                rng.uniform(0.08, 0.15) + (0.19 if k == 0 else 0),
                k == 0,
            )
    for x in [-3.41, -1.68, 1.68, 3.41]:
        lathe(
            (x, -1.22, 0),
            [
                (0, 0.124),
                (0.093, 0.15),
                (0.17, 0.11),
                (0.22, 0.082),
                (0.57, 0.1),
                (0.7, 0.144),
                (0.81, 0.115),
                (0.95, 0.12),
            ],
            oak,
        )
    block((0, -1.32, 0.783), (7.86, 0.14, 0.236), oakdark, 0.025)
    block((0, -1.402, 0.773), (7.84, 0.025, 0.023), brass, 0.006)

    def front(j, k):
        u = j / 128
        return (
            u * 8 - 4,
            -1.494 - 0.031 * sin(45 * pi * u) * k / 8,
            0.975 - 0.079 * k + 0.052 * sin(u * pi * 9) * k / 8,
        )

    shell([front(j, k) for k in range(9) for j in range(129)], 129, wine, closed=False)
    for k in (7, 7.72):
        tube([front(j, k) for j in range(129)], 0.008, burnished)
    for i, x in enumerate([-2.54, -1.33, -0.037, 1.26, 2.52]):
        lathe(
            (x, -0.956, 1.009), [(0, 0.004), (0.008, 0.199), (0.039, 0.233), (0.037, 0.19), (0.023, 0.001)], brass
        )
        ring((x, -0.956, 1.047), 0.227, 0.006, gold)
        if i % 2:
            for k in range(19):
                a = tau * k / 19
                orb(
                    (x + 0.128 * cos(a), -0.96 + 0.111 * sin(a), 1.087 + 0.041 * abs(cos(a * 2))),
                    0.041,
                    grapes[k % 3],
                )
            for j in [-1, 1]:
                orb((x + j * 0.06, -0.955, 1.159), (0.063, 0.057, 0.061), apples[i % 2])
        else:
            orb((x, -0.96, 1.072), (0.185, 0.14, 0.107), bread, n=36)
            for k in (-1, 0, 1):
                tube(
                    [
                        (
                            x + 0.064 * k + 0.0018 * j,
                            -0.96 + j * 0.009,
                            1.073
                            + 0.107
                            * sqrt(max(0, 1 - ((0.064 * k + 0.0018 * j) / 0.185) ** 2 - (0.009 * j / 0.14) ** 2)),
                        )
                        for j in range(-9, 10)
                    ],
                    0.007,
                    cream,
                )
    for X in [-2.17, -1.51, -0.36, 0.391, 2.26]:
        goblet((X, -0.555, 1.001))
    light((-1.1, -1.96, 2.86), 82, (1, 0.66, 0.37), 1.46, (0, 0, 1.57))
    light((-3.3, -1.23, 2.75), 62, (1, 0.57, 0.28), 1.8, (-0.54, 0, 1.33))
    light((2.98, -1.16, 2.83), 41, (1, 0.535, 0.288), 1.53, (1, 0, 1.4))
    light((0, 1.11, 4.45), 125, (1, 0.51, 0.194), 1, (0, 1, 1.36))
    light((-0.69, -0.48, 3.1), 38, (1, 0.58, 0.243), 1.1, (0, 1.79, 3.05))
    for side in [-1, 1]:
        light((side * 3.2, 2.97, 3.27), 485, (0.256, 0.496, 1), 2, (side * 0.87, 0.13, 1.46))
    # A small pool on each face, like reflected light off the table linen.
    light((1.35, -1.02, 1.99), 9, (1, 0.68, 0.33), 0.54, (1.2, -0.12, 1.57))
    light((-0.231, -0.93, 1.77), 5.5, (1, 0.76, 0.49), 0.51, (0, 0, 1.68))
    light((0, -1.62, 1.4), 7, (1, 0.52, 0.23), 1.12, (0, 0, 1.4))


def animate_flames(t):
    for wick, l, p in flicker:
        a = t * 7 + p
        wick.scale.z = 1 + 0.116 * sin(1.3 * a) + 0.074 * cos(2.4 * a)
        wick.rotation_euler.y = 0.18 * sin(a) + 0.064 * sin(2.11 * a)
        if l:
            l.energy = 4.8 + 0.41 * sin(a) + 0.24 * cos(2.8 * a)
