// Plant the later cinematic sets in metres. Keep randomness independent of
// actors, weather, rocks and the campaign map's tree distribution.
import { rng } from './land.js';
import { plantBeds } from './foliage.ts';
import { meadow } from './meadow.ts';

export function roadside(scene, key, heightAt, atlas, low) {
  const winter = ['wolf', 'hut', 'stair', 'eyrie', 'vigil'].includes(key);
  const wet = key === 'moor';
  const spring = key === 'spring';
  const span = key === 'bridge' || key === 'ropes';
  const village = spring || key === 'ash';
  if (!winter && !wet && !village && !span && key !== 'camp' && key !== 'gates') return;
  const rand = rng(9472), beds = [], blades = [];
  const choices = winter ? [11, 11, 14, 8] : wet ? [7, 7, 15, 11] :
    spring ? [9, 10, 4, 12, 5, 15, 13] : key === 'ash' ? [11, 11, 12, 14] : [12, 14, 15, 8, 10];
  const patch = (cx, cz, radius, scale = 1, memorial = false) => {
    for (let i = 0; i < 52; ++i) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * radius;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r * 0.74;
      const y = heightAt(x, z), size = scale * (0.55 + rand() * 0.68);
      const tile = choices[Math.floor(rand() * choices.length)];
      const yaw = rand() * Math.PI;
      if (low && i % 2) continue;
      if (span && Math.abs(x) < 3.52) continue;
      if (!memorial && village && x > -1.97 && x < 1.28 && z > -1.04) continue;
      if (key === 'camp' && Math.abs(z + 1) < 0.94) continue;
      const dx = (heightAt(x + 0.2, z) - heightAt(x - 0.2, z)) / 0.4;
      const dz = (heightAt(x, z + 0.2) - heightAt(x, z - 0.2)) / 0.4;
      if (Math.abs(dx) + Math.abs(dz) > 0.45) continue;
      if (i < 8 && atlas) {
        const h = size * (tile === 8 ? 0.91 : tile === 7 ? 0.72 : tile === 11 ? 0.34 : 0.49);
        beds.push({ x, y: y - 0.023, z, tile, yaw, w: h * 1.16, h,
          tint: winter ? 0xa1b2b9 : key === 'ash' ? 0xc4ac91 : 0xe2e4cc });
      } else {
        blades.push({ x, y, z, dx, dz, height: size * (winter ? 0.7 : 1.43),
          kind: winter || key === 'ash' ? 'dry' : wet ? 'bank' : 'meadow',
          tint: winter ? 0xb5aa86 : wet ? 0x827942 : spring ? 0x799b41 : 0x827744 });
      }
    }
  };
  for (const side of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      const x = side * (2.9 + rand() * 5.5);
      patch(x, -2 - rand() * 6, 1.42, 1.34);
    }
    if (span) {
      for (let j = 0; j < 6; j++) patch(side * (4.12 + 1.94 * j), -12.44, 1.58, 1.45);
    } else if (key === 'gates') {
      for (let j = 0; j < 6; j++) patch(side * (3.13 + j * 0.63), 0.2 + j * 0.91, 1.16);
    } else if (key === 'camp') {
      patch(side * 3.82, 1.54, 1.16);
    } else {
      patch(side * 2.35, -1.83, 0.72, 0.78);
      patch(side * 2.66, 0.34, 0.92, 0.84);
    }
  }
  if (village) {
    patch(1.73, -0.63, 0.46);
    patch(-2.57, -0.38, 0.51);
    if (spring) {
      patch(2.65, -2.46, 1.09);
      patch(.89, -.84, .52, .78, true);
      patch(-2.24, -1.02, .6, .78);
      patch(.02, -.51, .27, .51, true);
    }
  }
  if (key === 'wolf') {
    patch(-0.21, -1.28, 0.32, 0.49);
    patch(0.94, -1.26, 0.48, 0.62);
  }
  const plants = atlas && plantBeds(scene, beds, atlas, !low);
  const grass = meadow(scene, blades, !low, low ? 11 : 20);
  return {
    tick(t, camera) {
      plants?.tick(t);
      grass.tick(t, camera.position);
    },
    dispose() {
      plants?.dispose();
      grass.dispose();
    },
  };
}
