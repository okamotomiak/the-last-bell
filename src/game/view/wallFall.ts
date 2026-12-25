/** Off the front of a wall 3.5 m high, seconds after he was hit: he tips over the edge on his feet, turns head down in the air, lands on his neck, the head on the ground and not in it, and falls over from there. How far he has tipped, how high his middle is and how far in front of the edge. */
export function topple(s: number): [number, number, number] {
  const f = Math.min(Math.max(0, s - 0.4), 0.6), th = s < 0.4 ? 0.8 * (s / 0.4) ** 2 : 0.8 + 1.6 * (1 - Math.exp(-f / 0.4)), d = Math.min(1, Math.max(0, s - 1) / 0.28), lie = th + (1.5 - th) * d * d;
  return [lie, s < 0.4 ? 3.5 + 0.87 * Math.cos(th) : f < 0.6 ? 4.106 - 2.5 * f - 4.9 * f * f : 0.27 + 0.6 * Math.abs(Math.cos(lie)) + 0.29 * (1 - d) + 0.16 * Math.sin(Math.PI * Math.min(1, Math.max(0, s - 1) / 0.22)) /* he comes down hard enough to bounce */, -1.4 + 0.87 * Math.sin(Math.min(0.8, th)) + 0.95 * f];
}
