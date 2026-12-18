// Build the exact same table props used by the WebGL scene. Positions
// transform from Y-up to Blender's Z-up without reversing face winding.
import { writeFileSync, mkdirSync } from 'node:fs';
import { regalia } from '../../src/game/campaign/regalia.js';

const output = {};
for (const [prop, parts] of Object.entries(regalia())) {
  output[prop] = {};
  for (const [finish, geometry] of Object.entries(parts)) {
    geometry.rotateX(Math.PI / 2);
    const { position, normal } = geometry.attributes;
    output[prop][finish] = {
      points: Array.from(position.array),
      normals: Array.from(normal.array),
      faces: Array.from(geometry.index.array),
    };
  }
}
mkdirSync('data', { recursive: true });
writeFileSync('data/table.json', JSON.stringify(output));
