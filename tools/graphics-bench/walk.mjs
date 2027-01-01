// Walks one page through ten maps and the title, over and over, and counts what stays: does the game give back what it no longer shows?
// `long` begins a new Long Siege each time, which goes on by itself, so its heap is not the same twice.
//   node tools/graphics-bench/walk.mjs URL [--rounds 3] [--maps timber,edrun-ford,…] [--shots folder] [--size 480x270]
// textures, buffers, programs: what the canvas holds, counted where WebGL makes and deletes them. geometries: three.js's own count is not reachable, buffers stand for them. heap: after a collection.
import fs from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const url = process.argv[2], rounds = +arg('rounds', 3), shots = arg('shots'), [width, height] = arg('size', '480x270').split('x').map(Number);
const maps = arg('maps', 'sandbox,edrun-postern,castle:frost,lantern,edrun-ford,title,narrows,edrun-tower,edrun-stair,moat,long,title').split(',');
const b = await chromium.launch({ ...(fs.existsSync('/opt/pw-browsers/chromium') && { executablePath: '/opt/pw-browsers/chromium' }), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width, height } })).newPage(), cdp = await p.context().newCDPSession(p); p.setDefaultTimeout(60000); if (shots) fs.mkdirSync(shots, { recursive: true });
p.on('pageerror', e => { console.log('ERROR', e.message.slice(0, 200)); process.exit(1); }); let open = 0, last = Date.now(); p.on('request', () => { open++; }); for (const k of ['requestfinished', 'requestfailed']) p.on(k, () => { open--; last = Date.now(); });
await p.addInitScript({ path: new URL('probe.js', import.meta.url).pathname }); await p.addInitScript(() => {
  // everything is counted by the canvas it belongs to, as a canvas that is given up takes all it holds with it
  const G = WebGL2RenderingContext.prototype, W = window.__walk = { on: false, all: [] }, of = new WeakMap(), own = c => { let o = of.get(c); if (!o) { of.set(c, o = { c: new WeakRef(c), texture: 0, buffer: 0, program: 0 }); W.all.push(o); } return o; };
  W.sum = () => W.all.filter(o => o.c.deref()?.isContextLost() === false).reduce((s, o) => ({ texture: s.texture + o.texture, buffer: s.buffer + o.buffer, program: s.program + o.program, contexts: s.contexts + 1 }), { texture: 0, buffer: 0, program: 0, contexts: 0 });
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const f = G[k]; G[k] = function (...a) { if (W.on) f.apply(this, a); }; }
  for (const k of ['Texture', 'Buffer', 'Program']) { const make = G['create' + k], drop = G['delete' + k], live = new WeakSet(), n = k.toLowerCase(); G['create' + k] = function () { const o = make.call(this); if (o) { live.add(o); own(this)[n]++; } return o; }; G['delete' + k] = function (o) { if (o && live.delete(o)) own(this)[n]--; return drop.call(this, o); }; }
});
await p.goto(url + '/?debug'); await p.waitForFunction(() => window.lb?.useGame.getState().loaded);
await p.evaluate(() => { const g = lb.useGame.getState(); lb.useGame.setState({ journey: { ...g.journey, wins: 99, abbey: true } }); });
for (let r = 1; r <= rounds; r++) for (const [i, m] of maps.entries()) {
  await p.evaluate(async m => { __walk.on = false; const g = () => lb.useGame.getState(), [id, place] = m.split(':'); if (m === 'title') return g().set({ screen: 'title' }); if (m === 'long') { g().beginLong('normal'); const T = Date.now(); while ((g().screen !== 'play' || g().sid !== 'long' || g().entering) && Date.now() - T < 20000) await new Promise(r => setTimeout(r, 100)); return; } if (place) { await g().open('sandbox'); await g().setLocation(place); } else { if (id === 'sandbox' && g().siege.location !== 'yard') await g().setLocation('yard'); await g().open(id); } }, m);
  const T = Date.now(); await p.waitForTimeout(700); while (Date.now() - T < 15000 && (open > 0 || Date.now() - last < 900 || await p.evaluate(() => !!lb.useGame.getState().entering))) await p.waitForTimeout(100);
  if (shots && r === 1) { await p.evaluate(() => new Promise(done => { __walk.on = true; let n = 0; const f = () => ++n > 3 ? done() : requestAnimationFrame(f); requestAnimationFrame(f); })); const hide = await p.addStyleTag({ content: 'body *{visibility:hidden!important}canvas{visibility:visible!important}' }); await p.screenshot({ path: `${shots}/${i}-${m.replace(':', '-')}.png` }); await hide.evaluate(e => e.remove()); }
  await cdp.send('HeapProfiler.collectGarbage'); const heap = (await cdp.send('Runtime.getHeapUsage')), w = await p.evaluate(() => ({ ...__walk.sum(), mb: __probe.n.tex / 1e6 }));
  console.log(`${r} ${m.padEnd(18)} textures ${w.texture} (${w.mb.toFixed(0)} MB) buffers ${w.buffer} programs ${w.program} contexts ${w.contexts} heap ${(heap.usedSize / 1e6).toFixed(0)} MB arrays ${((heap.backingStorageSize ?? 0) / 1e6).toFixed(0)} MB  ${((Date.now() - T) / 1000).toFixed(1)} s`);
}
await b.close();
