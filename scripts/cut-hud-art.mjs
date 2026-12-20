// Cuts the generated HUD art (scratch PNGs) into the small webp files the game serves. Run: node scripts/cut-hud-art.mjs <art dir>
import sharp from 'sharp'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
const A = process.argv[2], out = fileURLToPath(new URL('../public/ui/', import.meta.url)), src = n => sharp(`${A}/${n}.png`, { failOn: 'none' });
// pure green background to alpha, with the green fringe pulled back
async function keyed(n) {
  const { data, info } = await src(n).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) { const [r, g, b] = data.subarray(i, i + 3), m = Math.max(r, b), k = g - m; if (k > 30) { data[i + 3] = Math.max(0, 255 - (k - 30) * 5); data[i + 1] = m; } }
  return sharp(data, { raw: info });
}
const round = s => Buffer.from(`<svg width="${s}" height="${s}"><circle cx="${s / 2}" cy="${s / 2}" r="${s / 2 - 1}"/></svg>`);
for (const f of fs.readdirSync(A).filter(f => /^ico_.*\.png$/.test(f))) await src(f.slice(0, -4)).resize(128, 128).webp({ quality: 80 }).toFile(`${out}icons/${f.slice(4, -4)}.webp`);
for (const g of ['Structure', 'Bracing', 'Access', 'Defenses', 'Units']) if (fs.existsSync(`${A}/med${g}.png`)) {
  const b = await src('med' + g).trim({ threshold: 30 }).resize(96, 96).ensureAlpha().composite([{ input: round(96), blend: 'dest-in' }]).png().toBuffer();
  await sharp(b).webp({ quality: 82 }).toFile(`${out}medals/${g}.webp`);
}
await src('dock').resize(1086, 362).webp({ quality: 80 }).toFile(`${out}dock.webp`);
await src('tileframe').resize(256, 256).webp({ quality: 82 }).toFile(`${out}tile.webp`);
await src('button').trim({ threshold: 30 }).resize(600, 170, { fit: 'fill' }).webp({ quality: 82 }).toFile(`${out}button.webp`);
await sharp(await (await keyed('plaque')).png().toBuffer()).trim().resize(600, 160, { fit: 'fill' }).webp({ quality: 82, alphaQuality: 90 }).toFile(`${out}plaque.webp`);
await sharp(await (await keyed('paper')).png().toBuffer()).trim().resize(512, 768, { fit: 'fill' }).webp({ quality: 80, alphaQuality: 90 }).toFile(`${out}paper.webp`);
console.log('cut');
