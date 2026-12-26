// Cuts the pictures of broken ground out of art/earth/sheet.jpg and packs the ones the game uses, one below the other:
//   public/fx/earth.jpg         colour
//   public/fx/earth-relief.jpg  red and green how the surface leans, blue how high it is
// Layers: 0 loose topsoil, 1 shattered rock, 2 chunky rubble in soil, 3 crater, 4 burnt crater. The first three repeat without a seam.
// node scripts/pack-earth.mjs
import sharp from 'sharp';

const N = 512, SHEET = 'art/earth/sheet.jpg', X = [25, 272, 520, 767], Y = [51, 294, 537, 780], W = 232, H = 219;
const LAYERS = [{ at: [3, 2], tile: true, bump: 2.2 }, { at: [0, 1], tile: true, bump: 2.6 }, { at: [0, 0], tile: true, bump: 2.6 }, { at: [2, 0], bump: 3 }, { at: [1, 3], bump: 3 }];
const wrap = (i) => (i + N) % N, ease = (t) => t * t * (3 - 2 * t);

/** Fades each edge into the middle of the same picture, moved by half. Contrast lost in the mix is put back. */
function seamless(p) {
  const out = new Float32Array(p.length), mean = [0, 0, 0]; for (let i = 0; i < p.length; i++) mean[i % 3] += p[i] / (N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.min(x, y, N - 1 - x, N - 1 - y) / (N * .14), a = ease(Math.min(1, d)), b = 1 - a, k = 1 / Math.hypot(a, b), i = (y * N + x) * 3, j = (((y + N / 2) % N) * N + (x + N / 2) % N) * 3;
    for (let c = 0; c < 3; c++) out[i + c] = mean[c] + ((p[i + c] - mean[c]) * a + (p[j + c] - mean[c]) * b) * k;
  }
  return out;
}
function blur(h, r) {
  let a = h; for (const step of [1, N]) { const o = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (let k = -r; k <= r; k++) s += step === 1 ? a[y * N + wrap(x + k)] : a[wrap(y + k) * N + x]; o[y * N + x] = s / (2 * r + 1); } a = o; }
  return a;
}
const colour = Buffer.alloc(N * N * 3 * LAYERS.length), relief = Buffer.alloc(N * N * 3 * LAYERS.length);
for (const [l, { at: [i, j], tile, bump }] of LAYERS.entries()) {
  const raw = await sharp(SHEET).extract({ left: X[i] + 2, top: Y[j] + 2, width: W - 4, height: H - 4 }).resize(N, N, { fit: 'fill', kernel: 'lanczos3' }).sharpen({ sigma: 1.4 }).removeAlpha().raw().toBuffer();
  const p = tile ? seamless(raw) : Float32Array.from(raw), light = new Float32Array(N * N); for (let k = 0; k < N * N; k++) light[k] = (p[k * 3] * .3 + p[k * 3 + 1] * .59 + p[k * 3 + 2] * .11) / 255;
  // light parts stand up, dark ones are the gaps between them; the wide differences are paint, not shape
  const near = blur(light, 2), wide = blur(blur(light, 40), 40), high = near.map((v, k) => Math.min(1, Math.max(0, .5 + 1.5 * (v - wide[k]))));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = y * N + x, o = (l * N * N + k) * 3, e = (a, b) => high[wrap(b) * N + wrap(a)], dx = (e(x + 1, y) - e(x - 1, y)) * bump * 5, dy = (e(x, y + 1) - e(x, y - 1)) * bump * 5, q = Math.hypot(dx, dy, 1);
    for (let c = 0; c < 3; c++) colour[o + c] = Math.min(255, Math.max(0, p[k * 3 + c])); relief[o] = 127.5 * (1 - dx / q); relief[o + 1] = 127.5 * (1 - dy / q); relief[o + 2] = 255 * high[k];
  }
}
const strip = { raw: { width: N, height: N * LAYERS.length, channels: 3 } };
await sharp(colour, strip).jpeg({ quality: 82, mozjpeg: true }).toFile('public/fx/earth.jpg');
await sharp(relief, strip).jpeg({ quality: 84, chromaSubsampling: '4:4:4' }).toFile('public/fx/earth-relief.jpg');
