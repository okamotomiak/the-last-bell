// Proof that a change of code changed no picture: two builds, the same battles, and everything each draw call is made of compared bit for bit (witness.js), played, jumped to and with the camera turned away and back.
// node tools/graphics-bench/same.mjs http://localhost:4700 http://localhost:4800 men50,collapse [--frames 120] [--from tick] [--step 2]
import { arg, browser, open, SCENES } from './page.mjs';
const [one, two, names] = process.argv.slice(2), N = +arg('frames', 120), b = await browser(); let wrong = 0;
const run = async (url, name) => {
  const { S, p, warm, quiet, ctx, errors } = await open(b, url, name, { witness: true, q: arg('q', 'high') }); await warm(); const from = +arg('from', S.from), step = +arg('step', S.step), last = await p.evaluate(() => lb.useGame.getState().rec.frames.at(-1).tick);
  const see = async t => { await p.evaluate(t => { lb.player.jumped++; for (let i = 0; i < 3; i++) __probe.one(t); }, t); await quiet(); }; for (let t = last % 97; t <= last; t += 97) await see(t); // whoever comes on later has to have been fetched by then
  // the first pictures of a battle practise what comes later, see readies() in headsman.ts. Both have to be through with that
  const plan = [['settle', Array(170).fill(from)], ['play', Array.from({ length: N }, (_, i) => Math.min(last, from + i * step))], ['back', [from, from, from + 1]], ...[.9, .15, .55, .3, .75].flatMap(u => { const t = Math.floor(last * u); return [['jump', [t, t, t + 2]]]; }),
    ['away', Array.from({ length: 24 }, (_, i) => Math.min(last, from + i * step)), true], ['again', Array.from({ length: 24 }, (_, i) => Math.min(last, from + (24 + i) * step))]];
  const out = []; for (const [what, ticks, away] of plan) out.push([what, ticks, await p.evaluate(([what, ticks, away, cam]) => { const P = __probe, X = __witness; if (what !== 'play' && what !== 'again') lb.player.jumped++; P.view = away ? [cam[0], cam[1], cam[2], 2 * cam[0] - cam[3], cam[4], 2 * cam[2] - cam[5]] : cam; const all = []; for (const t of ticks) { X.on = what !== 'settle'; X.take(); P.one(t); all.push(X.take()); } return all; }, [what, ticks, away, S.cam ?? [3, 3, 6, 0, 1, 0]])]);
  const again = (what, k) => p.evaluate(([plan, what, k, cam]) => { const P = __probe, X = __witness; let got; for (const [w, ticks, away] of plan) { if (w !== 'play' && w !== 'again') lb.player.jumped++; P.view = away ? [cam[0], cam[1], cam[2], 2 * cam[0] - cam[3], cam[4], 2 * cam[2] - cam[5]] : cam; for (let i = 0; i < ticks.length; i++) { X.on = true; P.one(ticks[i]); got = X.take(true); if (w === what && i === k) return got; } } }, [plan.slice(1), what, k, S.cam ?? [3, 3, 6, 0, 1, 0]]);
  return { out, again, errors, close: () => ctx.close() };
};
for (const name of names.split(',')) {
  const [A, B] = await Promise.all([run(one, name), run(two, name)]); let pictures = 0, draws = 0, bad = null, off = 0;
  A.out.forEach(([what, ticks, all], i) => { if (what === 'settle') return; all.forEach((l, k) => { const m = B.out[i][2][k]; pictures++; draws += l.length; const a = [...l].sort(), c = [...m].sort(); /* which of two solid things is drawn first depends on which model happened to load first */ if (a.length !== c.length || a.some((x, j) => x !== c[j])) { off++; bad ??= { what, tick: ticks[k], k, i }; } }); });
  console.log(`${name.padEnd(9)} ${pictures} pictures, ${draws} draw calls: ${off ? `${off} PICTURES DIFFER, first ${bad.what} at tick ${bad.tick}` : 'every one the same'}`, [...A.errors, ...B.errors].join(' | '));
  if (off) { // the same once more up to that picture, with names this time
    wrong++; const [x, y] = await Promise.all([A.again(bad.what, bad.k), B.again(bad.what, bad.k)]), key = o => JSON.stringify(Object.entries(o).sort()), only = (l, m) => { const left = m.map(key); return l.filter(o => { const i = left.indexOf(key(o)); if (i >= 0) left.splice(i, 1); return i < 0; }); }, u = only(x, y), v = only(y, x);
    console.log(`  ${x.length} and ${y.length} draws, ${u.length} of them not the same`); for (const o of u.slice(0, 10)) { const near = v.map(q => [q, Object.keys(o).filter(k => o[k] !== q[k])]).sort((a, c) => a[1].length - c[1].length)[0]; console.log('  ', o.draw, near ? `differs in ${near[1].join(' ')}` : 'is missing'); }
  }
  await A.close(); await B.close();
}
await b.close(); process.exit(wrong ? 1 : 0);
