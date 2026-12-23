// stills.mjs <port> <out dir> "<gallery scene query>" <unit id or type> <tick,tick,...> [size of the unit in m, default 2]
// For machines without a graphics card: one small picture per tick from the side, front and back, named t0100-side.png.
//   node stills.mjs 3000 /tmp/st "zombear&only=attack" zombear 60,66,72,78,84 2.4
// SIZE=640x360 and DETAIL=low by default. GL=metal on a Mac.
import fs from 'node:fs'; import { init, style, launch } from './film.mjs';
const [port, out, scene, who, list, big = '2'] = process.argv.slice(2), [width, height] = (process.env.SIZE ?? '640x360').split('x').map(Number), D = +big;
fs.mkdirSync(out, { recursive: true }); const b = await launch(), p = await b.newPage({ viewport: { width, height } }), W = { timeout: 600000, polling: 500 }; p.setDefaultTimeout(600000);
p.on('pageerror', e => console.log('page error', e.message)); await p.addInitScript(init);
const go = () => p.goto(`http://localhost:${port}/?gallery&gore&t=0.5&q=${process.env.DETAIL ?? 'low'}&scene=${scene}`);
await go(); await p.waitForFunction(() => window.lb?.useGame?.getState().rec && window.lb.camera, null, W); await p.addStyleTag({ content: style + 'body *{visibility:hidden} canvas{visibility:visible!important}' });
await p.waitForLoadState('networkidle').catch(() => {});
await p.evaluate(() => { let t = lb.player.cursor; Object.defineProperty(lb.player, 'cursor', { get: () => t, set: () => {}, configurable: true }); window.__seek = v => { t = v; }; window.__film = true; window.__hold(lb.camera); });
const draw = (t, v) => p.evaluate(async ([t, v]) => { window.__view = v; (lb.live ??= {}).shake = 0; window.__seek(t); lb.player.jumped++; for (let i = 0; i < 3; i++) await new Promise(r => requestAnimationFrame(r)); }, [t, v]);
const ticks = list.split(',').map(Number), at = await p.evaluate(([who, ticks]) => { const r = lb.useGame.getState().rec, u = r.bodies.find(x => x?.id === who) ?? r.bodies.find(x => x?.type === who || x?.animal === who), S = r.frames[0].xf.length / r.frames[0].n;
  if (!u) return { none: r.bodies.map(x => x?.id).join(' ') };
  const pos = t => { const f = r.frames.findLast(f => f.tick <= t) ?? r.frames[0], o = u.slot * S; return u.slot < f.n ? [f.xf[o] / 500, f.xf[o + 1] / 500, f.xf[o + 2] / 500] : null; };
  return { from: r.frames[0].tick, to: r.frames.at(-1).tick, pos: ticks.map(pos), first: pos(ticks[0]), last: pos(ticks.at(-1)) }; }, [who, ticks]);
if (at.none !== undefined) { console.log('nobody called', who, 'here are:', at.none); await b.close(); process.exit(1); }
const dx = at.last[0] - at.first[0], dz = at.last[2] - at.first[2], face = Math.hypot(dx, dz) > .2 ? Math.atan2(dx, dz) : 0; let q0 = at.first;
await draw(ticks[0], [0, 3, 8, 0, 1, 0]); await p.waitForTimeout(4000); const t0 = Date.now(); let n = 0;
for (const [i, t] of ticks.entries()) { const q = q0 = at.pos[i] ?? q0; for (const [name, a] of [['side', face + 1.45], ['front', face + .35], ['back', face + 2.9]]) {
  await draw(t, [q[0] + Math.sin(a) * D * 1.9, q[1] + D * .45, q[2] + Math.cos(a) * D * 1.9, q[0], q[1], q[2]]); await p.screenshot({ path: `${out}/t${String(t).padStart(4, '0')}-${name}.png` }); n++; } }
console.log(`ticks ${at.from} to ${at.to}; ${n} pictures, ${((Date.now() - t0) / 1000 / n).toFixed(1)} s each`); await b.close();
