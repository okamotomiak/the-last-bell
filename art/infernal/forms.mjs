// Pack the existing game sculpts into a shared UV atlas. The right half holds
// eight dyed hides. Keep the left half for the new faces, equipment and wings.
import { read } from '../tripo-source.mjs';
import fs from 'node:fs';
import sharp from 'sharp';

const cache = 'build/infernal';
fs.mkdirSync(cache + '/legacy', { recursive: true });
const tiles = [{ input: 'art/infernal/materials.jpg', left: 0, top: 0 }];
const forms = [
  ['troll', [1.28, .61, .53]], ['orc', [1.33, .53, .46]],
  ['necromancer', [.78, .75, .87]], ['warg', [.66, .7, .76]],
  ['troll', [.58, .5, .49]], ['orc', [1.15, 1.14, 1.11]],
  ['powderGoblin', [1.1, .45, .36]], ['orc', [.92, .65, .64]],
];
for (const [tile, [name, dye]] of forms.entries()) {
  const path = 'public/actors/' + name + '.glb', mesh = read(path)[0];
  if (forms.findIndex(([n]) => n === name) === tile) {
    const glb = fs.readFileSync(path);
    const { joints } = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12))).nodes[0].extras;
    fs.writeFileSync(cache + '/' + name + '.json', JSON.stringify({
      joints, p: [...mesh.p], uv: Array.from(mesh.uv, u => mesh.uv instanceof Uint16Array ? u/65535 : u),
      idx: [...mesh.idx], bones: [...mesh.bones], blend: [...mesh.blend],
    }));
  }
  const rgb = sharp(mesh.tex).resize(512, 512).removeAlpha().toColourspace('srgb');
  if (tile === 5 || tile === 4) rgb.modulate({saturation: .08, brightness: tile === 5 ? 1.68 : 1});
  const input = await rgb.linear(dye, [0,0,0]).png().toBuffer();
  tiles.push({input, left: 1024 + tile % 2 * 512, top: Math.floor(tile/2)*512});
}
await sharp({create:{width:2048, height:2048, channels:3, background:'#321a11'}})
  .composite(tiles).webp({quality:91}).toFile(cache + '/legacy/host.webp');
