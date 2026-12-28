/** Off the front of a wall 3.5 m high, seconds after he was hit: he goes over the edge about his boots, hips out in front of them before they leave the stone, drops upright enough to come down on his shins, and only then is slammed over on his chest and neck, and comes up off the ground once. How far he has tipped, how high his middle is and how far in front of the edge. */
export function topple(s: number): [number, number, number] {
  const f = Math.min(Math.max(0, s - 0.4), 0.7), th = s < 0.4 ? 0.55 * (s / 0.4) ** 2 : 0.55 + 0.45 * (1 - Math.exp(-f / 0.16)), d = Math.min(1, Math.max(0, s - 1.1) / 0.09), lie = th + (1.5 - th) * d;
  return [lie, s < 0.4 ? 3.5 + 0.87 * Math.cos(th) : f < 0.7 ? 4.242 - 1.94 * f - 4.9 * f * f : 0.27 + 0.6 * Math.abs(Math.cos(lie)) - 0.11 * (1 - d) + 0.13 * Math.sin(Math.PI * Math.min(1, Math.max(0, s - 1.19) / 0.24)), -1.4 + 0.87 * Math.sin(Math.min(0.55, th)) + 1.7 * f + 0.3 * d];
}
