// node tools/graphics-bench/load.mjs http://localhost:4700 out.json [title,sandbox,battle,campaign] [--mbit 40] [--ms 30] [--q high] [--shots folder] [--size 640x360] [--wait 45] [--dwell 0] [--all]
// How long a visit with an empty cache takes until the yard can be played, over a network held to one speed. Every scene gets a browser of its own, one after another.
// firstMs: the first picture of the yard. doneMs: from here on the picture only changes as it still does at the end, so all that is in view is there, counted once that picture has been drawn to the end and not when drawing it began. readyMs: when the game itself says so (the mark 'yard-ready', on builds that set it). quietMs: the last byte, or the last visible change.
// The camera is held, and only a picture every --every ms is really drawn (the others skip their draw calls), as a processor that draws every picture would do little else and hide what loading costs.
// Bytes are exact. Times on SwiftShader include drawing by the processor: compare them only between builds on the same quiet machine.
import fs from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const [url, out, names] = process.argv.slice(2), here = n => new URL(n, import.meta.url).pathname, CACHE = process.env.BENCH_CACHE ?? here('cache');
const [vw, vh] = arg('size', '640x360').split('x').map(Number), MBIT = +arg('mbit', 40), MS = +arg('ms', 30), Q = arg('q', 'high'), shots = arg('shots'), WAIT = +arg('wait', 45) * 1000, TAIL = +arg('tail', 5), ALL = process.argv.includes('--all'), EVERY = +arg('every', 700);
/** What a visitor does once the title answers. The press comes first, as a click also starts whatever waits for one. */
const press = `lb.useGame.setState({ auto: false }); dispatchEvent(new PointerEvent('pointerdown'))`; // and no setting is lowered on the way, as every machine that draws in software is too slow
const SCENES = {
  title: { at: '/?debug' },
  sandbox: { at: '/?debug', go: `${press}; lb.useGame.getState().open('sandbox')` },
  battle: { at: `/?bench&play&t=400&q=${Q}`, play: 'men50' },
  campaign: { at: '/?debug', go: `${press}; lb.useGame.getState().open('edrun-postern')` },
};
const list = names && !names.startsWith('--') ? names.split(',') : Object.keys(SCENES), all = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out)) : {};
// In the page: a small copy of what the canvas shows, read back without holding up the page, and how long the page was held.
const watch = ([every, title]) => {
  const W = window.__load = { title, shots: [], tasks: [], opened: 0 }, raf = window.requestAnimationFrame.bind(window), C = 48, R = 27; const drew = new Set(), all = []; let seen = 0, busy = false, at = -1e9, skip = false;
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = WebGL2RenderingContext.prototype[k]; WebGL2RenderingContext.prototype[k] = function (...a) { drew.add(this); if (!skip) return o.apply(this, a); }; }
  // clouds, flames, flags and water stand still, so that what changes is what has just arrived
  const G = WebGL2RenderingContext.prototype, clocks = new WeakSet(), { getUniformLocation, uniform1f } = G; G.getUniformLocation = function (p, n) { const l = getUniformLocation.call(this, p, n); if (l && /time$|clock$/i.test(n)) clocks.add(l); return l; }; G.uniform1f = function (l, v) { return uniform1f.call(this, l, l && clocks.has(l) ? 10 : v); };
  new PerformanceObserver(l => { for (const e of l.getEntries()) W.tasks.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true });
  window.requestAnimationFrame = f => raf(t => {
    skip = !W.all && !!window.__probe?.gl && (busy || performance.now() - at < every); drew.clear(); f(t); if (skip) { skip = false; return; } const P = window.__probe, own = P?.gl?.getContext(), gl = title ? W.gl ??= own : own /* a yard may be got ready behind the title */, n = P?.n.calls; if (!gl || n === seen || busy || !drew.has(gl)) return; if (!all.includes(gl)) all.push(gl); const which = all.indexOf(gl); seen = n; busy = true; at = performance.now();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = gl.createBuffer(), fb = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), was = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING), time = at;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.bufferData(gl.PIXEL_PACK_BUFFER, w * h * 4, gl.STREAM_READ); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, was); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb);
    const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    const poll = () => { if (gl.clientWaitSync(s, 0, 0) === gl.TIMEOUT_EXPIRED) return setTimeout(poll, 15); const over = performance.now(); gl.deleteSync(s); const px = new Uint8Array(w * h * 4), p = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, p); gl.deleteBuffer(b);
      const o = new Float32Array(C * R * 3), c = new Float32Array(C * R); for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const i = Math.floor(y * R / h) * C + Math.floor(x * C / w), k = (y * w + x) * 4; c[i]++; for (let j = 0; j < 3; j++) o[i * 3 + j] += px[k + j]; }
      W.shots.push([Math.round(time), Array.from(o, (v, i) => Math.round(v / c[i / 3 | 0])), Math.round(over), which]); busy = false; }; setTimeout(poll, 15);
  });
};
for (const name of list) {
  const S = SCENES[name], b = await chromium.launch({ ...(fs.existsSync('/opt/pw-browsers/chromium') && { executablePath: '/opt/pw-browsers/chromium' }), args: process.env.GPU ? ['--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 }), p = await ctx.newPage(), errors = []; p.setDefaultTimeout(120000); p.on('pageerror', e => errors.push(e.message.slice(0, 200)));
  const net = await ctx.newCDPSession(p), R = new Map(); let last = Date.now(), open = 0, zero = null;
  net.on('Network.requestWillBeSent', e => { if (!e.request.url.startsWith('http')) return; zero ??= e; if (!R.has(e.requestId)) open++; R.set(e.requestId, { url: e.request.url.replace(url, ''), from: e.timestamp }); last = Date.now(); });
  const end = e => { const r = R.get(e.requestId); if (r && !r.to) { r.to = e.timestamp; r.bytes = e.encodedDataLength ?? 0; open--; last = Date.now(); } }; net.on('Network.loadingFinished', end); net.on('Network.loadingFailed', end);
  await net.send('Network.enable'); await net.send('Network.emulateNetworkConditions', { offline: false, latency: MS, downloadThroughput: MBIT * 125000, uploadThroughput: MBIT * 31250 });
  await p.addInitScript({ path: here('probe.js') }); await p.addInitScript(watch, [EVERY, !S.go && !S.play]); await p.addInitScript(() => { window.__probe.view = [3.6, 9.4, 14.2, 0, 0, 0]; });
  await p.goto(url + S.at, { waitUntil: 'commit' });
  if (S.play) await p.evaluate(t => __probe.give(t), fs.readFileSync(`${CACHE}/${S.play}.json`, 'utf8')); else await p.waitForFunction(() => window.lb?.useGame.getState().loaded, null, { polling: 20 });
  if (S.go && +arg('dwell', 0)) await p.waitForTimeout(+arg('dwell', 0)); // somebody who looks at the title first
  if (S.go) await p.evaluate(go => { __load.opened = Math.round(performance.now()); (0, eval)(go); }, S.go);
  // a build that marks 'yard-ready' is watched for TAIL pictures after that (with --all until it has fetched the rest too), an older one until nothing has come for so long
  const T = Date.now(); let count = -1; while (Date.now() - T < WAIT) { await p.waitForTimeout(250); const { n, r } = await p.evaluate(() => { const r = __load.title ? undefined : performance.getEntriesByName('yard-ready').find(e => e.startTime > (__load.opened ?? 0))?.startTime /* a yard got ready behind the title was marked before that */; return { n: __load.shots.length, r: r ? __load.shots.filter(s => s[0] > r).length : -1 }; }); if (!ALL && r >= TAIL) break; if (open > 0 || Date.now() - last < 1500 || count < 0) { count = open > 0 || Date.now() - last < 1500 ? -1 : n; } else if (n >= count + TAIL) break; }

  const D = await p.evaluate(() => ({ ...__load, origin: performance.timeOrigin, first: __probe.first && Math.round(__probe.first), n: __probe.n, paint: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0), ready: (!__load.title && Math.round(performance.getEntriesByName('yard-ready').at(-1)?.startTime ?? 0)) || null, heap: performance.memory?.usedJSHeapSize }));
  const ms = t => Math.round((t - zero.timestamp) * 1000 + zero.wallTime * 1000 - D.origin), got = [...R.values()].filter(r => r.to).map(r => ({ url: r.url, from: ms(r.from), to: ms(r.to), kb: +(r.bytes / 1024).toFixed(1) })).sort((a, c) => a.from - c.from);
  const by = t => { const l = got.filter(r => r.to <= t); return { mb: +(l.reduce((s, r) => s + r.kb, 0) / 1024).toFixed(2), requests: l.length }; };
  // a cell of the picture is as it stays once it is within what it still does at the end, and the scene is done when 98 of 100 cells are
  const tail = (D.ready ? D.shots.filter(s => s[0] > D.ready).slice(0, TAIL) : D.shots.slice(-TAIL)).map(s => s[1]), lo = [], hi = []; for (let i = 0; i < (tail[0]?.length ?? 0); i++) { lo.push(Math.min(...tail.map(t => t[i])) - 12); hi.push(Math.max(...tail.map(t => t[i])) + 12); }
  const off = a => { let n = 0; for (let i = 0; i < a.length; i += 3) if ([0, 1, 2].some(k => !(a[i + k] >= lo[i + k] && a[i + k] <= hi[i + k]))) n++; return n / (a.length / 3); };
  let done = null; const at = D.ready ? Math.max(0, D.shots.findLastIndex(s => s[0] <= D.ready)) : 0; /* the last one drawn under the cover may be the finished one, which then shows as the cover goes */ const fits = i => off(D.shots[i][1]) <= .02; let i = D.ready ? at : Math.max(0, D.shots.findIndex(s => s[0] >= D.opened)); while (i < D.shots.length && !fits(i)) i++; /* the first that fits: later ones may flicker */ if (D.shots[i]) done = Math.max(D.shots[i][2], D.ready ?? 0); done ??= D.ready;
  if (shots) { fs.mkdirSync(shots, { recursive: true }); await p.evaluate(() => new Promise(r => { __load.all = true; let n = 0; const go = () => ++n > 3 ? r() : requestAnimationFrame(go); go(); })); await p.screenshot({ path: `${shots}/${name}.png` }); }
  // the first picture of the place itself that is not one plain colour: on the title its tower, else what is on the canvas of the yard
  const place = D.shots.at(-1)?.[3], shown = D.shots.find(s => s[3] === place && s[2] >= D.opened && Math.max(...s[1]) - Math.min(...s[1]) > 24)?.[2] ?? null;
  const start = D.opened, o = all[name] = { shownMs: shown, mbit: MBIT, ms: MS, q: Q, size: [vw, vh], paintMs: D.paint, openedMs: start, firstMs: D.first ?? null, first: D.first ? by(D.first) : null, doneMs: done, done: done ? by(done) : null, readyMs: D.ready, ready: D.ready ? by(D.ready) : null, quietMs: Math.max(done ?? 0, ...got.map(r => r.to)), total: by(Infinity), stallMs: Math.max(0, ...D.tasks.map(t => t[1])), blockedMs: D.tasks.reduce((s, t) => s + t[1] - 50, 0), texMB: +(D.n.tex / 1048576).toFixed(1), bufMB: +(D.n.buf / 1048576).toFixed(1), programs: D.n.programs, timedOut: Date.now() - T >= WAIT, errors: errors.slice(0, 4), tasks: D.tasks.filter(t => t[1] > 200), pictures: D.shots.map(s => [s[0], +off(s[1]).toFixed(3)]), requests: got };
  fs.writeFileSync(out, JSON.stringify(all, null, 1)); const f = v => (v ? `${v.mb} MB in ${v.requests}` : '-');
  console.log(`${name.padEnd(9)} opened ${o.openedMs} paint ${o.paintMs} | shown ${o.shownMs} | first ${o.firstMs} (${f(o.first)}) | done ${o.doneMs} (${f(o.done)}) | ready ${o.readyMs} (${f(o.ready)}) | quiet ${o.quietMs} (${f(o.total)}) | stall ${o.stallMs} blocked ${o.blockedMs} | tex ${o.texMB} buf ${o.bufMB} prog ${o.programs}${o.timedOut ? ' | TIMED OUT' : ''} ${o.errors.join(' | ')}`); await b.close();
}
