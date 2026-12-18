// Only the circlet still needs conversion. The other film props are read
// directly from the same tableware GLB as the live scene. Positions
// transform from Y-up to Blender's Z-up without reversing face winding.
import { writeFileSync, mkdirSync } from 'node:fs';
import { regalia } from '../../src/game/campaign/regalia.js';

const output = { crown: {} };
const { crown } = regalia(true, { accentsOnly: true });
for (const [finish, geometry] of Object.entries(crown)) {
  geometry.rotateX(Math.PI / 2);
  const { position, normal } = geometry.attributes;
  output.crown[finish] = {
    points: Array.from(position.array),
    normals: Array.from(normal.array),
    faces: Array.from(geometry.index.array),
  };
}
mkdirSync('data', { recursive: true });
writeFileSync('data/table.json', JSON.stringify(output));
