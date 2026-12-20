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
// flat slate backdrop to alpha: flood fill from the edges, soft fringe so dark iron that touches it survives
async function unbg(n, img = src(n)) {
  const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true }), W = info.width, H = info.height;
  const bg = [0, 1, 2].map(k => data[k]), d = i => Math.hypot(data[i] - bg[0], data[i + 1] - bg[1], data[i + 2] - bg[2]);
  const seen = new Uint8Array(W * H), q = [];
  for (let x = 0; x < W; x++) q.push(x, (H - 1) * W + x); for (let y = 0; y < H; y++) q.push(y * W, y * W + W - 1);
  while (q.length) { const p = q.pop(); if (seen[p]) continue; seen[p] = 1; const dist = d(p * 4); if (dist > 34) continue;
    data[p * 4 + 3] = dist < 18 ? 0 : Math.round((dist - 18) / 16 * 255); if (dist >= 18) continue;
    const x = p % W; if (x > 0) q.push(p - 1); if (x < W - 1) q.push(p + 1); if (p >= W) q.push(p - W); if (p < W * (H - 1)) q.push(p + W); }
  return sharp(data, { raw: info });
}
for (const f of fs.readdirSync(A).filter(f => /^ico_.*\.png$/.test(f))) await sharp(await (await unbg(f.slice(0, -4))).png().toBuffer()).resize(128, 128).webp({ quality: 80, alphaQuality: 90 }).toFile(`${out}icons/${f.slice(4, -4)}.webp`);
const has = n => fs.existsSync(`${A}/${n}.png`), states = ['', '_on', '_hover']; // plain, selected, hover
for (const g of ['Structure', 'Bracing', 'Access', 'Defenses', 'Units']) for (const t of states) if (has(`med${g}${t}`)) {
  const b = await src(`med${g}${t}`).trim({ threshold: 30 }).resize(96, 96).ensureAlpha().composite([{ input: round(96), blend: 'dest-in' }]).png().toBuffer();
  await sharp(b).webp({ quality: 82 }).toFile(`${out}medals/${g}${t}.webp`);
}
await src('dock').resize(1086, 362).webp({ quality: 80 }).toFile(`${out}dock.webp`);
for (const t of states.filter(t => has('tileframe' + t))) await src('tileframe' + t).resize(256, 256).webp({ quality: 82 }).toFile(`${out}tile${t}.webp`);
// bronze buttons: the black left in the cut corners goes transparent
for (const t of states.filter(t => has('button' + t))) await sharp(await (await unbg(null, sharp(await src('button' + t).trim({ threshold: 30 }).resize(600, 170, { fit: 'fill' }).png().toBuffer()))).png().toBuffer()).webp({ quality: 82, alphaQuality: 90 }).toFile(`${out}button${t}.webp`);
for (const t of states.filter(t => has('plaque' + t))) await sharp(await (await keyed('plaque' + t)).png().toBuffer()).trim().resize(600, 160, { fit: 'fill' }).webp({ quality: 82, alphaQuality: 90 }).toFile(`${out}plaque${t}.webp`);
await sharp(await (await keyed('paper')).png().toBuffer()).trim().resize(512, 768, { fit: 'fill' }).webp({ quality: 80, alphaQuality: 90 }).toFile(`${out}paper.webp`);
for (const n of ['sign', 'sign_red'].filter(has)) await sharp(await (await keyed(n)).png().toBuffer()).trim().resize(480, 120, { fit: 'fill' }).webp({ quality: 82, alphaQuality: 90 }).toFile(`${out}${n}.webp`);
console.log('cut');
