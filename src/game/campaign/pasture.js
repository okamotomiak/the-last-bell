import { noise, road, rng, ss } from './land.js';

// Gather in irregular drifts. Leave the stone courts, the abbey entrance,
// road centre, crop plots and the blackened ground free of new grass.
export function pasture(h, low, farms, burned) {
  const next = rng(9667),
    out = [];
  const pitch = low ? 0.37 : 0.238;
  for (let u = -51; u < 51; u += pitch)
    for (let v = -34; v < 34; v += pitch) {
      const x = u + next() * pitch,
        z = v + next() * pitch;
      if (
        (Math.abs(x) < 8.6 && z > 9 && z < 21.2) ||
        (x < -34 && Math.abs(x + 39) < 0.59 && z > 18 && z < 21.53) ||
        (x < -41 && Math.abs(z + 20) < 5)
      )
        continue;
      const y = h(x, z);
      if (y < 0.19 || y > 7.4) continue;
      const d = road(x, z);
      if (d < 0.99) continue;
      const dx = (h(x + 0.15, z) - h(x - 0.15, z)) / 0.3,
        dz = (h(x, z + 0.15) - h(x, z - 0.15)) / 0.3;
      if (dx * dx + dz * dz > 0.28) continue;
      if (farms.some(([a, b]) => Math.abs(x - a) < 1.3 && Math.abs(z - b) < 1.02)) continue;
      const moisture = noise(0.44 * x, 0.47 * z) + noise(1.8 * x, 1.8 * z) * 0.42;
      const edge = ss(0.99, 1.7, d),
        density = 0.91 + moisture * 0.28;
      if (next() > density * (0.46 + 0.54 * edge)) continue;
      const dry = moisture < -0.57 && (z < 14 || x > -32);
      const kind = d < 1.37 ? 'lawn' : y < 0.85 ? 'bank' : dry ? 'dry' : 'meadow';
      const height = (0.62 + next() * 0.78) * (0.93 + 0.22 * moisture) * (0.53 + 0.47 * edge);
      const tint = kind === 'bank' ? 0x5b822c : dry ? 0xa5a041 : moisture > 0.31 ? 0x598431 : 0x759437;
      // Cull after sampling so a burned plot never reshuffles another meadow.
      if (burned.some(([a, , b]) => (x - a) ** 2 + (z - b) ** 2 < 5)) continue;
      if (x > -33.5 && x < -26.5 && z > 8.34 && z < 10) continue;
      const wheels = (x > -42 && x < -34 && Math.abs(z - 21.9) < 0.57) || (x > -26 && x < -17 && Math.abs(z - 15) < 0.7);
      out.push({ x, y, z, dx, dz, kind: wheels ? 'lawn' : kind, height: wheels ? 0.48 : height, tint });
    }
  // Tall, pale reeds at the marsh crossing, clear of its wooden span.
  for (let j = 0; j < 68; j++) {
    const x = 1 + Math.sin(j * 14.31) * 5.88,
      z = -29 + Math.cos(j * 27.39) * 4.21,
      y = h(x, z);
    if (y < 0.015 || y > 0.274 || Math.abs(z + 29) < 1.14) continue;
    out.push({ x, y, z, dx: 0, dz: 0, height: 1.65, tint: 0xb6ab59, kind: 'bank' });
  }
  return out;
}
