// Where the JavaScript of a frame goes. Build with names kept (experimental.turbopackMinify: false) or the list is unreadable.
// node tools/graphics-bench/profile.mjs http://localhost:4700 men100,collapse [--frames 60] [--top 40] [--paused] [--first] [--in name,name] [--by name,name]
import { arg, browser, open } from './page.mjs';
const [url, names] = process.argv.slice(2), N = +arg('frames', 60), TOP = +arg('top', 40), paused = process.argv.includes('--paused'), b = await browser();
for (const name of names.split(',')) {
  const { S, p, net, warm, ctx, errors } = await open(b, url, name); await warm();
  const back = () => p.evaluate(t => { __probe.one(t); }, S.from - S.step), run = () => p.evaluate(([from, step, n, paused]) => { const a = []; for (let i = 0; i < n; i++) a.push(__probe.one(paused ? from : from + i * step)); return a; }, [S.from, S.step, N, paused]);
  for (let i = 0; i < (process.argv.includes('--first') ? 0 : 6); i++) await p.evaluate(t => { for (let k = 0; k < 30; k++) __probe.one(t); }, S.from); /* the first pictures of a battle practise what comes later, see readies() in headsman.ts */ await run(); await back(); await p.evaluate(() => gc()); await net.send('Profiler.enable'); await net.send('Profiler.setSamplingInterval', { interval: 200 });
  await net.send('Profiler.start'); const ms = await run(), { profile } = await net.send('Profiler.stop');
  await net.send('HeapProfiler.enable'); await net.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true }); await back(); await run(); const heap = (await net.send('HeapProfiler.stopSampling')).profile;
  const by = new Map(profile.nodes.map(n => [n.id, n])), self = new Map(), total = new Map(), key = f => `${f.functionName || '(anonymous)'}:${f.lineNumber}`, up = new Map(); for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id);
  profile.samples.forEach((id, i) => { const t = profile.timeDeltas[i] / 1000 / N, seen = new Set(); let n = by.get(id); const k = key(n.callFrame); self.set(k, (self.get(k) ?? 0) + t); for (; n; n = by.get(up.get(n.id))) { const k = key(n.callFrame); if (!seen.has(k)) total.set(k, (total.get(k) ?? 0) + t); seen.add(k); } });
  const list = m => [...m].sort((a, b) => b[1] - a[1]).slice(0, TOP), L = list(self), R = list(total), mem = new Map(); let bytes = 0;
  (function walk(n, path) { const s = n.selfSize; bytes += s; const k = key(n.callFrame); mem.set(k, (mem.get(k) ?? 0) + s / 1024 / N); for (const c of n.children) walk(c, path); })(heap.head);
  const A = list(mem), avg = ms.reduce((a, x) => a + x, 0) / N;
  console.log(`\n== ${name}${paused ? ' paused' : ''}: ${avg.toFixed(2)} ms a frame under the profiler, worst ${Math.max(...ms).toFixed(1)}, ${(bytes / 1024 / N).toFixed(0)} KB allocated a frame ${errors.join('|')}\n${'self ms'.padEnd(46)}${'total ms'.padEnd(46)}KB a frame`);
  for (let i = 0; i < TOP; i++) console.log([L, R, A].map(l => l[i] ? `${l[i][1].toFixed(2).padStart(6)} ${l[i][0]}`.slice(0, 44).padEnd(46) : ''.padEnd(46)).join('')); 
  // --in name,name: what those call, and which lines of them take the time
  for (const want of (arg('in', '') || '').split(',').filter(Boolean)) {
    const kids = new Map(), lines = new Map(); let all = 0; profile.samples.forEach((id, i) => { const t = profile.timeDeltas[i] / 1000 / N; let n = by.get(id), child = null, hit; for (; n; n = by.get(up.get(n.id))) { if (n.callFrame.functionName === want) hit = child ?? '(itself)'; child = key(n.callFrame); } if (hit) { kids.set(hit, (kids.get(hit) ?? 0) + t); all += t; } });
    for (const n of profile.nodes) if (n.callFrame.functionName === want) for (const l of n.positionTicks ?? []) lines.set(l.line, (lines.get(l.line) ?? 0) + l.ticks);
    const sum = [...lines.values()].reduce((a, x) => a + x, 0); console.log(`\n${want}: ${all.toFixed(2)} ms\n` + list(kids).map(([k, t]) => `  ${t.toFixed(2)} ${k}`).slice(0, 36).join('\n') + '\n  own lines of the built file: ' + list(lines).slice(0, 14).map(([l, t]) => `${l} ${(t / sum * 100).toFixed(0)}%`).join(', '));
  }
  // --by name,name: who has those allocate
  for (const want of (arg('by', '') || '').split(',').filter(Boolean)) {
    const who = new Map(); (function walk(n, path) { if (n.callFrame.functionName === want && n.selfSize) { const k = path.slice(-3).reverse().join(' < '); who.set(k, (who.get(k) ?? 0) + n.selfSize / 1024 / N); } for (const c of n.children) walk(c, [...path, key(n.callFrame)]); })(heap.head, []);
    console.log(`\n${want}, KB a frame, asked for by\n` + list(who).slice(0, 25).map(([k, t]) => `  ${t.toFixed(1)} ${k}`).join('\n'));
  }
  await ctx.close();
}
await b.close();
