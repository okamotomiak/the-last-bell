// Does anything jump when the camera moves smoothly? Draws one held moment from sixty places on a straight way out from what is looked at, in two builds.
//   node tools/graphics-bench/pops.mjs URL-before URL-now men,beasts,siege,yard,ruins --shots folder [--n 60] [--far 4] [--q high] [--from-disk]
// Each picture is laid over the one before, made smaller by just what the step makes it smaller, so that what stands near the point looked at cancels out. What is left in each
// block of 16 pixels is compared with the pictures around it: a level that changes shows as one step that stands out from its neighbours. What stands out in the old build too is taken off.
import fs from 'node:fs'; import { createRequire } from 'node:module'; const require = createRequire(import.meta.url), { chromium } = require('playwright'), here = n => new URL(n, import.meta.url).pathname, CACHE = process.env.BENCH_CACHE ?? here('cache');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; }, [A, B, names] = process.argv.slice(2), N = +arg('n', 60), FAR = +arg('far', 4), Q = arg('q', 'high'), out = arg('shots', 'pops'), W = 960, H = 540;
/** play and tick as in scenes.mjs. at: what is looked at. dir: where from. near: how far off the first picture is. */
export const WAYS = {
  men:    { play: 'men100', tick: 420, at: [0, 1, 4], dir: [.45, .3, 1], near: 3.2 },
  beasts: { play: 'beasts', tick: 330, at: [0, 1.4, 6], dir: [.45, .3, 1], near: 5 },
  siege:  { play: 'towers', tick: 640, at: [0, 2.4, 6], dir: [.5, 1, .8], near: 6 /* over the towers, not through one */ },
  yard:   { play: 'castle', tick: 940, at: [0, 2, -8], dir: [.7, .45, 1], near: 6 },
  ruins:  { play: 'collapse', tick: 230, at: [0, 1, -1], dir: [.6, .4, 1], near: 4 },
};
const b = await chromium.launch({ ...(fs.existsSync('/opt/pw-browsers/chromium') && { executablePath: '/opt/pw-browsers/chromium' }), args: process.env.GPU ? ['--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const step = FAR ** (1 / (N - 1)), file = (v, n, i) => `${out}/${n}-${v}/${String(i).padStart(2, '0')}.png`;
async function draw(url, v, name) {
  const S = WAYS[name], p = await (await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage(); p.setDefaultTimeout(240000); p.on('pageerror', e => console.log(name, v, 'ERROR', e.message.slice(0, 200))); fs.mkdirSync(`${out}/${name}-${v}`, { recursive: true });
  let open = 0, last = Date.now(); const counts = r => !/worker/.test(r.url()); /* the end of a worker's script is never told */ p.on('request', r => { if (counts(r)) open++; last = Date.now(); }); for (const e of ['requestfinished', 'requestfailed']) p.on(e, r => { if (counts(r)) open--; last = Date.now(); }); const quiet = async () => { const T = Date.now(); while (Date.now() - T < 60000 && Date.now() - last < (open > 0 ? 6000 : 1500)) await p.waitForTimeout(200); };
  await p.addInitScript({ path: here('probe.js') }); await p.addInitScript(() => { window.__fill = false; const G = WebGL2RenderingContext.prototype, port = G.viewport; let shadow = false; G.viewport = function (x, y, w, h) { shadow = w === h; port.call(this, x, y, w, h); }; /* shadows are drawn all the same, since they are kept */ for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const f = G[k]; G[k] = function (...a) { if (window.__fill || shadow) f.apply(this, a); }; } });
  await p.goto(`${url}/?bench&play&q=${Q}&t=${S.tick}`); await p.evaluate(t => __probe.give(t), fs.readFileSync(`${CACHE}/${S.play}.json`, 'utf8')); await p.waitForFunction(() => __probe.gl && window.lb);
  await p.addStyleTag({ content: 'main{position:fixed!important;inset:0!important} main *:has(canvas),main canvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important}' });
  await p.evaluate(() => { lb.live && (lb.live.clean = true); lb.useGame.setState({ cinema: true, auto: false /* no easing for a slow machine, which would change levels at any picture */ }); const t = lb.player.cursor; Object.defineProperty(lb.player, 'cursor', { get: () => t, set: () => {}, configurable: true }); });
  // the clock barely moves, so flames, grass and water hold still and only the camera is left
  const l = Math.hypot(...S.dir), one = (i, keep) => p.evaluate(([v, keep]) => { __probe.view = v; __probe.tick(.01); return keep ? __probe.gl.domElement.toDataURL('image/png') : (__probe.gl.getContext().readPixels(0, 0, 1, 1, 6408, 5121, new Uint8Array(4)), null); }, [[...S.at.map((x, k) => x + S.dir[k] / l * S.near * step ** i), ...S.at], keep]);
  await p.evaluate(v => { __probe.view = v; }, [...S.at.map((x, k) => x + S.dir[k] / l * S.near), ...S.at]); await quiet(); await p.evaluate(() => { __probe.free = false; }); await p.waitForTimeout(300);
  // nothing is drawn until everything has come
  // the detailed models come one at a time, each with its own twelve pictures of mixing in
  for (let k = 0; k < 9; k++) { for (let i = 0; i < 5; i++) await one(0); await quiet(); } for (let i = 0; i < 14; i++) await one(0); await p.evaluate(() => { window.__fill = true; }); for (let i = 0; i < 3; i++) await one(0);
  for (let i = 0; i < N; i++) fs.writeFileSync(file(v, name, i), Buffer.from((await one(i, true)).split(',')[1], 'base64'));
  // and back at the start again: levels must not remember where the camera has been
  fs.writeFileSync(`${out}/${name}-${v}/back.png`, Buffer.from((await one(0, true)).split(',')[1], 'base64')); await p.context().close();
}
// sixty pictures are too much for one message, so the page that compares them asks for each
const page = await (await b.newContext()).newPage(), link = f => 'http://pops/' + encodeURIComponent(f); await page.route('http://pops/**', r => { const f = decodeURIComponent(new URL(r.request().url()).pathname.slice(1)); return f ? r.fulfill({ path: f, contentType: 'image/png' }) : r.fulfill({ body: '<title>pops</title>', contentType: 'text/html' }); }); await page.goto('http://pops/');
/** For each step and block: how much is left when the picture before is laid over this one. */
const left = async (v, name) => page.evaluate(async ([urls, W, H, step]) => {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; const load = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
  const luma = (img, k) => { g.drawImage(img, W / 2 * (1 - k), H / 2 * (1 - k), W * k, H * k); const d = g.getImageData(0, 0, W, H).data, L = new Float32Array(W * H); for (let i = 0; i < L.length; i++) L[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11; return L; };
  const bw = W / 16, bh = Math.floor(H / 16), rows = []; let was = await load(urls[0]);
  for (let n = 1; n < urls.length; n++) { const img = await load(urls[n]), a = luma(was, 1 / step), z = luma(img, 1), r = new Array(bw * bh).fill(0); for (let y = 8; y < bh * 16; y++) for (let x = 0; x < W; x++) r[(y >> 4) * bw + (x >> 4)] += Math.abs(a[y * W + x] - z[y * W + x]) / 256; rows.push(r); was = img; }
  return rows;
}, [Array.from({ length: N }, (_, i) => link(file(v, name, i))), W, H, step]);
for (const name of names && !names.startsWith('--') ? names.split(',') : Object.keys(WAYS)) {
  if (!process.argv.includes('--from-disk')) await Promise.all([draw(A, 'before', name), draw(B, 'now', name)]);
  const D = { before: await left('before', name), now: await left('now', name) }, bw = W / 16, mean = {}, stands = v => D[v].map((r, i) => r.map((x, k) => { const o = [D[v][i - 2]?.[k], D[v][i - 1]?.[k], D[v][i + 1]?.[k], D[v][i + 2]?.[k]].filter(q => q !== undefined).sort((a, b) => a - b); return x - o[Math.floor(o.length / 2)]; }));
  const a = stands('before'), z = stands('now'), hits = []; for (const v of ['before', 'now']) mean[v] = D[v].flat().reduce((s, x) => s + x, 0) / D[v].flat().length;
  // the same thing may stand out a picture earlier or later in the old build
  const worst = (m, i, k) => { let w = 0; for (let d = -1; d <= 1; d++) for (const o of [0, -1, 1, -bw, bw]) w = Math.max(w, m[i + d]?.[k + o] ?? 0); return w; };
  z.forEach((r, i) => r.forEach((x, k) => { const more = x - worst(a, i, k); if (more > 3) hits.push({ picture: i + 1, x: k % bw * 16, y: Math.floor(k / bw) * 16, by: +x.toFixed(1), more: +more.toFixed(1) }); })); const old = a.reduce((s, r, i) => s + r.filter((x, k) => x - worst(z, i, k) > 3).length, 0);
  const back = v => page.evaluate(async ([a, b]) => { const px = async u => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; }; const [p, q] = [await px(a), await px(b)]; let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 12) n++; return n; }, [file(v, name, 0), `${out}/${name}-${v}/back.png`].map(link));
  hits.sort((p, q) => q.more - p.more); console.log(`${name.padEnd(7)} left over a block: before ${mean.before.toFixed(2)} now ${mean.now.toFixed(2)} of 255 | blocks that jump only now ${hits.length}, only before ${old}, of ${D.now.length * D.now[0].length} | pixels that differ back at the start: before ${await back('before')} now ${await back('now')}`);
  // the worst of each place, so that one who passes close to the camera does not fill the list
  const told = []; for (const h of hits) if (told.length < 24 && !told.some(o => Math.abs(o.x - h.x) < 65 && Math.abs(o.y - h.y) < 65)) told.push(h); for (const h of told) console.log('   ', JSON.stringify(h));
}
await b.close();
