// node tools/graphics-bench/film.mjs http://localhost:4700 folder [shot,shot…] [--stills 4] [--q high]
// Draws the same moments of the recorded battles from the same moving cameras, picture by picture, so two builds can be shown side by side. Thirty pictures a second of battle time.
import fs from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const [url, out, names] = process.argv.slice(2), here = n => new URL(n, import.meta.url).pathname, CACHE = process.env.BENCH_CACHE ?? here('cache'), stills = +arg('stills', 0), Q = arg('q', 'high'), FPS = 30;
// keys: when (0 to 1), eye x y z, looked at x y z. With `who` both are measured from that fighter, who is followed smoothly.
export const SHOTS = {
  army:     { play: 'men200', from: 420, s: 8, keys: [[0, 13, 15, 26, 0, .5, 4], [.35, 9, 9, 19, 0, .8, 5], [1, 6, 3.6, 13, 0, 1, 5]] },
  melee:    { play: 'men100', from: 520, s: 5, keys: [[0, 4.5, 2.4, 9, 0, 1, 4.5], [1, 5.6, 2.6, 7.4, .4, 1, 3.6]] },
  giants:   { play: 'giants', from: 420, s: 7, who: 'siegeGiant', keys: [[0, 5.5, 2.2, 6, 0, 1.6, 0], [1, 3.4, 1.4, 3.6, 0, 1.9, 0]] },
  towers:   { play: 'towers', from: 480, s: 5, keys: [[0, -17, 9, 22, 1, 2.5, 7], [1, -14, 5, 15, 1, 2.8, 6]] },
  collapse: { play: 'collapse', from: 170, s: 5, keys: [[0, 7, 4, 10, 0, 1.6, -1.5], [1, 4.5, 2.4, 6.5, 0, 1.3, -1.5]] },
  fire:     { play: 'fire', from: 760, s: 5, keys: [[0, 2, 4, -7, -5, 1, 0], [1, -2.4, 2.3, -4.6, -7, 1.2, .2]] },
  water:    { play: 'water', from: 420, s: 5, keys: [[0, 7, 5, 12, 0, 0, 2], [1, 4, 2.4, 8.5, -.5, .3, 2]] },
  castle:   { play: 'castle', from: 900, s: 5, keys: [[0, 18, 16, 24, 0, 2, -8], [1, 9, 9, 12, 0, 3, -9]] },
};
const b = await chromium.launch({ ...(fs.existsSync('/opt/pw-browsers/chromium') && { executablePath: '/opt/pw-browsers/chromium' }), args: process.env.GPU ? ['--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ease = u => u * u * (3 - 2 * u), camAt = (K, u) => { let i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++; const a = K[i], c = K[i + 1], k = ease(Math.min(1, Math.max(0, (u - a[0]) / (c[0] - a[0])))); return a.slice(1).map((v, j) => v + (c[j + 1] - v) * k); };
for (const name of names && !names.startsWith('--') ? names.split(',') : Object.keys(SHOTS)) {
  const S = SHOTS[name], N = S.s * FPS, dir = `${out}/${name}`; fs.mkdirSync(dir, { recursive: true });
  const p = await (await b.newContext({ viewport: { width: +arg('width', 960), height: +arg('width', 960) * 9 / 16 }, deviceScaleFactor: 1 })).newPage(); p.setDefaultTimeout(240000); p.on('pageerror', e => console.log(name, 'ERROR', e.message.slice(0, 200)));
  let open = 0, last = Date.now(); const counts = r => !/worker/.test(r.url()); /* the end of a worker's script is never told */ p.on('request', r => { if (counts(r)) open++; last = Date.now(); }); for (const e of ['requestfinished', 'requestfailed']) p.on(e, r => { if (counts(r)) open--; last = Date.now(); });
  const quiet = async () => { const T = Date.now(); while (Date.now() - T < 60000 && Date.now() - last < (open > 0 ? 6000 : 1500)) await p.waitForTimeout(200); };
  await p.addInitScript({ path: here('probe.js') }); await p.goto(`${url}/?bench&play&q=${Q}&t=${S.from}`); await p.evaluate(t => __probe.give(t), fs.readFileSync(`${CACHE}/${S.play}.json`, 'utf8')); await p.waitForFunction(() => __probe.gl && window.lb);
  await p.addStyleTag({ content: 'main{position:fixed!important;inset:0!important} main *:has(canvas),main canvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important}' });
  // where the followed fighter is, averaged over a second so the camera does not shake with every step
  const path = S.who && await p.evaluate(({ who, from, N }) => { const r = lb.useGame.getState().rec, b = r.bodies.find(b => b.kind === 'unit' && b.type === who && b.died > from + N * 2) ?? r.bodies.find(b => b.type === who), at = t => { const f = r.frames.findLast(f => f.tick <= t); return [f.xf[b.slot * 10] / 500, 0, f.xf[b.slot * 10 + 2] / 500]; }; return Array.from({ length: N }, (_, i) => { const s = [0, 0, 0]; for (let k = -6; k <= 6; k++) at(from + i * 2 + k * 10).forEach((v, j) => { s[j] += v / 13; }); return s; }); }, { who: S.who, from: S.from, N });
  await p.evaluate(() => { lb.live.clean = true; /* a film steps thirty times a second, which the game would take for a slow machine and lower its settings */ const { set } = lb.useGame.getState(); lb.useGame.setState({ cinema: true, auto: false, set: o => 'quality' in o ? undefined : set(o) }); let t = lb.player.cursor; Object.defineProperty(lb.player, 'cursor', { get: () => t, set: () => {}, configurable: true }); __probe.seek = v => { t = v; }; }); await quiet(); await p.evaluate(() => { __probe.free = false; }); await p.waitForTimeout(300);
  const one = (i, ms, keep) => { const v = camAt(S.keys, i / (N - 1)), o = path?.[i] ?? [0, 0, 0]; return p.evaluate(([v, t, ms, keep]) => { __probe.view = v; __probe.seek(t); __probe.tick(ms); const c = __probe.gl.domElement; return keep ? c.toDataURL('image/jpeg', .94) : (__probe.gl.getContext().readPixels(0, 0, 1, 1, 6408, 5121, new Uint8Array(4)), null); }, [v.map((x, j) => x + o[j % 3]), S.from + i * 2, ms, keep]); };
  const list = stills ? Array.from({ length: stills }, (_, i) => Math.round(i * (N - 1) / (stills - 1))) : Array.from({ length: N }, (_, i) => i), save = i => `${dir}/${String(i).padStart(4, '0')}.jpg`;
  for (let i = 0; i < 6; i++) await one(list[0], 16); await quiet(); for (let i = 0; i < 4; i++) await one(list[0], 16);
  // the held clock lets a yard load for ever: go on until the game says that it is complete (builds without that mark draw it as it comes)
  const ready = () => p.evaluate(() => performance.getEntriesByName('yard-ready').length || !performance.getEntriesByName('yard-begun').length); for (let i = 0; i < 400 && !await ready(); i++) { await one(list[0], 16); if (i % 10 === 9) await p.waitForTimeout(200); }
  if (!await ready()) throw Error(name + ': the yard never became complete');
  let fresh = true; // where it goes on, the second before is drawn as well, so that smoke and dust are in the air already
  for (const i of list) { if (fs.existsSync(save(i)) && !stills) { fresh = true; continue; } if (fresh && !stills) for (let k = Math.max(0, i - 24); k < i; k++) await one(k, 1000 / FPS); fresh = false; if (stills) { await p.evaluate(() => { lb.player.jumped++; }); await one(i, 16); await quiet(); await one(i, 16); } fs.writeFileSync(save(i), Buffer.from((await one(i, 1000 / FPS, true)).split(',')[1], 'base64')); }
  console.log(name, 'done', list.length); await p.context().close();
}
await b.close();
