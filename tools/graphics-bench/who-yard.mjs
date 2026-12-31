// node tools/graphics-bench/who-yard.mjs http://localhost:4700 scene[,scene…] [--top 25] [--q high] [--out who.json]: who draws what at one moment, split into the main view, the sun's shadow map and everything else.
import fs from 'node:fs'; import { createRequire } from 'node:module'; import { BUILD, SCENES } from './scenes.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; }, here = n => new URL(n, import.meta.url).pathname, CACHE = process.env.BENCH_CACHE ?? here('cache');
const [url, names] = process.argv.slice(2), top = +arg('top', 25), out = arg('out'), all = {};
const b = await chromium.launch({ ...(fs.existsSync('/opt/pw-browsers/chromium') && { executablePath: '/opt/pw-browsers/chromium' }), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const name of names.split(',')) {
  const S = SCENES[name], ctx = await b.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 }), p = await ctx.newPage(); p.setDefaultTimeout(240000); p.on('pageerror', e => console.log('  !', e.message.slice(0, 200)));
  let open = 0, last = Date.now(); p.on('request', () => { open++; }); const done = () => { open--; last = Date.now(); }; p.on('requestfinished', done); p.on('requestfailed', done);
  // nothing is really drawn: only counted, so this is quick on a machine without a graphics card
  await p.addInitScript(() => { const W = WebGL2RenderingContext.prototype; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) W[k] = () => {}; });
  await p.addInitScript({ path: here('probe.js') }); await p.goto(`${url}/?bench&play&q=${arg('q', 'high')}&t=${S.from}`); await p.evaluate(t => __probe.give(t), fs.readFileSync(`${CACHE}/${S.play}.json`, 'utf8')); await p.waitForFunction(() => __probe.gl);
  await p.addStyleTag({ content: 'main{position:fixed!important;inset:0!important} main *:has(canvas),main canvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important}' });
  await p.evaluate(v => { if (v) __probe.view = v; }, S.cam); if (S.build) await p.evaluate(BUILD); const quiet = async () => { const T = Date.now(); while (Date.now() - T < 60000 && Date.now() - last < (open > 0 ? 6000 : 1500)) await p.waitForTimeout(200); }; await quiet();
  all[name] = await p.evaluate(S => {
    // the battle goes on meanwhile, up to the moment looked at: what stands still in it is a different matter from a picture that stands still
    let at = S.from; Object.defineProperty(lb.player, 'cursor', { get: () => at, set: () => {}, configurable: true }); const N = 60;
    const P = __probe, gl = P.gl, r = gl.renderBufferDirect, rows = new Map(), vp = () => { const t = gl.getRenderTarget(); return t?.depthTexture?.compareFunction ? 'sun' : !t || t.width === gl.domElement.width ? 'main' : 'other'; };
    P.free = false; const wait = ms => new Promise(f => setTimeout(f, ms));
    return wait(300).then(() => { for (let i = 0; i < N; i++) { at = Math.max(0, S.from + (i + 1 - N) * S.step); P.tick(); } at = S.from + S.step;
      gl.renderBufferDirect = function (cam, sc, g, m, o, gr) { const T = { ...P.n }; r.apply(this, arguments); const where = vp(), c = P.n.calls - T.calls, t = P.n.tris - T.tris, path = []; for (let q = o; q && q.parent; q = q.parent) if (q.name) path.push(q.name); const at = o.boundingSphere ?? g.boundingSphere, key = [path.reverse().join('/') || o.type, m.name || m.type.replace('Mesh', '').replace('Material', ''), g.uuid.slice(0, 4), o.isInstancedMesh ? 'x' + o.count : o.isSkinnedMesh ? 'skin' : ''].join(' '), e = rows.get(key) ?? { key, sun: [0, 0], main: [0, 0], other: [0, 0], each: (g.index?.count ?? g.attributes.position?.count ?? 0) / 3, culled: o.frustumCulled }; e[where][0] += c; e[where][1] += t; rows.set(key, e); };
      P.zero(); P.tick(); gl.renderBufferDirect = r; const upload = P.n.upload; return { rows: [...rows.values()], upload, buf: P.n.buf, tex: P.n.tex }; });
  }, S);
  const { rows, upload, buf, tex } = all[name]; all[name] = rows; const sum = (k, i) => all[name].reduce((s, e) => s + e[k][i], 0), K = v => (v / 1e3).toFixed(0).padStart(6) + 'k';
  console.log(`== ${name}: ` + ['main', 'sun', 'other'].map(k => `${k} ${sum(k, 0)} calls${K(sum(k, 1))}`).join(', ') + `, uploads ${(upload / 1024).toFixed(0)}K, buffers ${(buf / 1048576).toFixed(1)} MB, textures ${(tex / 1048576).toFixed(1)} MB`);
  for (const e of all[name].toSorted((a, b) => b.main[1] + b.sun[1] + b.other[1] - a.main[1] - a.sun[1] - a.other[1]).slice(0, top)) console.log(`${K(e.main[1])}${K(e.sun[1])}${K(e.other[1])} ${String(e.main[0]).padStart(3)}${String(e.sun[0]).padStart(3)} ${e.culled ? 'c' : ' '} ${e.each.toFixed(0).padStart(6)} ${e.key.slice(0, 100)}`);
  await ctx.close();
}
if (out) fs.writeFileSync(out, JSON.stringify(all)); await b.close();
