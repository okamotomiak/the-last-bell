"""Shot times in frames. Speech controls are fitted to the four local recordings."""

from math import cos, sin
import numpy as np
from workshop import ease, mix

# The five original cues, cut on 24 fps boundaries.
lengths = (156, 178, 125, 57, 52)
starts = np.cumsum([0] + list(lengths))


def timing(frame):
    cut = min(4, int(np.searchsorted(starts, frame, side="right") - 1))
    return cut, (frame - starts[cut]) / 24, (frame - starts[cut]) / (lengths[cut] - 1)


def track(t, *keys):
    if t <= keys[0][0]:
        return keys[0][1]
    for a, b in zip(keys, keys[1:]):
        if t <= b[0]:
            return mix(a[1], b[1], ease(t, a[0], b[0]))
    return keys[-1][1]


# Envelope drives opening. Targeted closures and rounding on the actual syllables
# keep the lips together for plosives even when the room is still audible.
pcm = {i: np.fromfile("data/" + str(i) + ".pcm", np.float32) for i in (0, 1, 2, 4)}
seal = {0: [0.25, 1.045, 3.24, 3.72], 1: [0.56, 2.38, 5.68, 6.15], 2: [0.1, 2.05], 4: []}
rounded = {
    0: [0.13, 0.59, 0.84, 1.97, 2.42, 3.32, 4.39, 4.91],
    1: [0.08, 0.38, 0.99, 1.61, 1.92, 4.19, 5.25],
    2: [0.58, 1.15, 2.56, 3.72],
    4: [0.48],
}


def lips(c, t):
    t -= 0.26
    audio = pcm[c]
    if t < 0 or t >= len(audio) / 16000:
        return 0, 0, 0
    y = int(t * 16000)
    a = audio[max(y - 795, 0) : y + 795]
    freq = np.abs(np.fft.rfft(a * np.hanning(len(a)), 2048))
    body = np.sum(freq[30:110] ** 2) ** 0.5
    level = min(1, float(np.sqrt(np.mean(a * a))) * 5)
    hiss = min(1, np.linalg.norm(freq[460:895]) / 25)
    closed = max([0] + [1 - ease(abs(t - x), 0.016, 0.078) for x in seal[c]])
    lipround = max(1 - ease(abs(t - x), 0.02, 0.154) for x in rounded[c])
    opening = min(1, 0.14 * level + body / 150 + 0.13 * hiss) * (1 - closed)
    return opening, lipround * level * (1 - closed), min(1, level * 0.46 + hiss) * (1 - closed)


def pulse(t, when, width):
    return 1 - ease(abs(t - when), 0, width)


def act(kind, f):
    c, t, u = timing(f)
    T = f / 24
    phase = {"axeman": 1, "archer": 5, "ladder": 8, "villager": 2, "captain": 6, "footman": 4}[kind]
    breath = sin(phase + 2.14 * T)
    speak = kind == "axeman" and c in [0, 1, 4] or kind == "archer" and c == 2
    op, rou, wide = lips(c, t) if speak else (0, 0, 0)
    yaw, pitch, roll, eye, brow, smile, lean = 0, 0, 0, 0, 0, 0, 0
    if kind == "axeman":
        if c == 0:
            yaw = track(t, (0, 0.01), (1.4, -0.1), (2.4, 0.47), (3.32, 0.51), (4.9, -0.35), (6.5, -0.18))
            pitch = 0.048 * cos(t * 2.6) + 0.09 * pulse(t, 4, 1)
        elif c == 1:
            yaw = track(
                t,
                (0, -0.19),
                (0.92, 0.28),
                (1.65, 0.28),
                (2.35, -0.37),
                (3.56, -0.38),
                (4.25, 0.06),
                (6.5, 0.17),
                (7.43, 0.27),
            )
            pitch = track(
                t,
                (0, 0.01),
                (0.83, -0.086),
                (1.52, 0.075),
                (2, -0.07),
                (3.1, 0.047),
                (4.19, -0.05),
                (5, 0.04),
                (6.21, -0.092),
                (6.8, 0.127),
                (7.36, 0.067),
            )
            brow = 0.63 * pulse(t, 0.72, 0.55) + 0.55 * pulse(t, 4.59, 0.8) - 0.21 * pulse(t, 6, 0.48)
            smile = 0.37 * pulse(t, 2.6, 1.2)
            eye = 0.28 * sin(2.07 * t)
            roll = -0.05 * cos(t * 1.5)
        elif c == 4:
            yaw = track(t, (0, 0.1), (0.42, -0.66), (1.21, -0.71), (2.2, -0.57))
            pitch = track(t, (0, 0.012), (0.53, 0.12), (1, -0.012), (1.87, 0.088))
            eye = -0.46 + 0.35 * ease(t, 0.68, 1.4)
            brow = -0.37 * ease(t, 0, 0.31)
            roll = 0.061
        else:
            yaw = 0.14 - 0.69 * pulse(T, 16, 3)
    elif kind == "archer":
        yaw = 0.3 + 0.083 * cos(T)
        if c == 2:
            yaw = track(t, (0, -0.15), (0.74, 0.065), (1.85, 0.08), (2.39, 0.46), (4.29, 0.57), (5.22, 0.28))
            pitch = track(
                t,
                (0, 0.016),
                (0.47, -0.076),
                (1.07, 0.05),
                (1.53, -0.042),
                (2.46, 0.032),
                (3.14, -0.071),
                (3.98, 0.048),
                (4.56, -0.04),
                (5.2, 0.001),
            )
            smile = track(t, (0, 0.54), (1, 0.84), (1.77, 0.9), (2.7, 0.5), (4.43, 0.95), (5.2, 0.64))
            brow = 0.56 * cos(t * 2.77) + 0.31
            roll = -0.088 * sin(t * 2.38)
            eye = track(t, (0, -0.56), (1.59, -0.33), (1.93, 0.87), (3, 0.42), (4.4, 0.63), (5.18, -0.42))
            lean = 0.05 * sin(t * 1.54)
    elif kind == "ladder":
        yaw = -0.24 - 0.077 * cos(T)
        if c == 3:
            yaw = -0.38 + 0.32 * ease(t, 0.07, 0.76) - 0.26 * ease(t, 1.09, 2.24)
            pitch = 0.26 * ease(t, 0.08, 0.69) - 0.216 * ease(t, 0.91, 1.59)
            eye = -0.09 - 0.73 * ease(t, 0.97, 1.27)
            brow = -0.7
            smile = -0.4
            lean = 0.05 * pulse(t, 0.72, 0.55)
    else:
        yaw = 0.1 * cos(T + phase)
        pitch = 0.065 * sin(T * 1.82 + phase) + (
            0.158 * sin(14 * T) * pulse(T, 18.8, 0.92) if kind == "footman" else 0
        )
        if kind == "villager" and c == 2:
            smile = 0.82 * pulse(t, 1.78, 1.5) - 0.25 * ease(t, 3, 4)
    beat = 1 if speak else 0.35
    pitch += 0.013 * sin(T * 5 + phase) * beat
    roll += 0.018 * breath
    lean += 0.007 * breath
    blink = max(
        pulse(T, k + 0.17 * phase, 0.123)
        for k in [1.15, 4.32, 8.08, 10.18, 13.08, 14.86, 17.66, 19.11, 20.92, 23.4]
    )
    return (yaw, pitch, roll, eye, brow, smile, lean, blink, op, rou, wide)


def drop(f):
    return ease(f / 24 - starts[3] / 24, 0.12, 0.82)
