// Proof that a change of code changed no picture: two builds, the same battles, and everything each draw call is made of compared bit for bit (witness.js), played, jumped to and with the camera turned away and back.
// node tools/graphics-bench/same.mjs http://localhost:4700 http://localhost:4800 men50,collapse [--frames 120] [--from tick] [--step 2]
import { arg, browser, open, SCENES } from './page.mjs';
const [one, two, names] = process.argv.slice(2), N = +arg('frames', 120), b = await browser(); let wrong = 0;
const run = async (url, name) => {
  const { S, p, warm, quiet, ctx, errors } = await open(b, url, name, { witness: true, q: arg('q', 'high') }); await warm(); const from = +arg('from', S.from), step = +arg('step', S.step), last = await p.evaluate(() => lb.useGame.getState().rec.frames.at(-1).tick);
  const see = async t => { await p.evaluate(t => { lb.player.jumped++; for (let i = 0; i < 3; i++) __probe.one(t); }, t); await quiet(); }; for (let t = last % 97; t <= last; t += 97) await see(t); // whoever comes on later has to have been fetched by then
  // the first pictures of a battle practise what comes later, see readies() in headsman.ts. Both have to be through with that
  const plan = [['settle', Array(+arg('settle', 330)).fill(from)], ['play', Array.from({ length: N }, (_, i) => Math.min(last, from + i * step))], ['back', [from, from, from + 1]], ['pause', Array(90).fill(from + 40)], ...[.9, .15, .55, .3, .75].flatMap(u => { const t = Math.floor(last * u); return [['jump', [t, t, t + 2]]]; }),
    ['away', Array.from({ length: 24 }, (_, i) => Math.min(last, from + i * step)), true], ['again', Array.from({ length: 24 }, (_, i) => Math.min(last, from + (24 + i) * step))]];
  const out = []; for (const [n, [what, ticks, away]] of plan.entries()) out.push([what, ticks, await p.evaluate(([what, ticks, away, cam, n]) => { const P = __probe, X = __witness; lb.useGame.setState({ playing: what !== 'pause' }); if (what !== 'play' && what !== 'again') lb.player.jumped++; P.view = away ? [cam[0], cam[1], cam[2], 2 * cam[0] - cam[3], cam[4], 2 * cam[2] - cam[5]] : cam; const all = []; for (const [i, t] of ticks.entries()) { X.on = what !== 'settle'; X.take(); if (what === 'play' && !i) X.raw = X.first = []; P.one(t); X.raw = undefined; all.push(X.take(X.on && n + ':' + i)); } return all; }, [what, ticks, away, S.cam ?? [3, 3, 6, 0, 1, 0], n])]);
  const again = (i, k) => p.evaluate(n => __witness.kept[n], i + ':' + k);
  const bones = () => p.evaluate(() => __witness.first);
  return { out, again, bones, errors, close: () => ctx.close() };
};
// Now and then a build differs from itself: one person's legs lie a fifth of a millimetre elsewhere for the whole run, by which model happened to load first. So a difference counts once it has come back in every one of a few tries.
for (const name of names.split(',')) for (let tries = +arg('tries', 4); tries--;) {
  const [A, B] = await Promise.all([run(one, name), run(two, name)]); let pictures = 0, draws = 0, bad = null, off = 0;
  A.out.forEach(([what, ticks, all], i) => { if (what === 'settle') return; all.forEach((l, k) => { const m = B.out[i][2][k]; pictures++; draws += l.length; const a = [...l].sort(), c = [...m].sort(); /* which of two solid things is drawn first depends on which model happened to load first */ if (a.length !== c.length || a.some((x, j) => x !== c[j])) { off++; bad ??= { what, tick: ticks[k], k, i }; } }); });
  console.log(`${name.padEnd(9)} ${pictures} pictures, ${draws} draw calls: ${off ? `${off} PICTURES DIFFER, first ${bad.what} at tick ${bad.tick}` : 'every one the same'}`, [...A.errors, ...B.errors].join(' | '));
  if (off) { // what the first of them is made of, by name
    if (!tries) wrong++; const [x, y] = await Promise.all([A.again(bad.i, bad.k), B.again(bad.i, bad.k)]), key = o => JSON.stringify(Object.entries(o).sort()), only = (l, m) => { const left = m.map(key); return l.filter(o => { const i = left.indexOf(key(o)); if (i >= 0) left.splice(i, 1); return i < 0; }); }, u = only(x, y), v = only(y, x);
    console.log(`  ${x.length} and ${y.length} draws, ${u.length} of them not the same`); for (const o of u.slice(0, 10)) { const near = v.map(q => [q, Object.keys(o).filter(k => o[k] !== q[k])]).sort((a, c) => a[1].length - c[1].length)[0]; console.log('  ', o.draw, near ? `differs in ${near[1].join(' ')}` : 'is missing'); }
  }
  if (off) { // and which bones, if it is so from the first picture on: person and joint, how many of its numbers, and the first of them in both
    const [x, y] = await Promise.all([A.bones(), B.bones()]); for (const [draw, w, n, v] of x) { const far = q => v.reduce((a, u, i) => a + !Object.is(u, q[3][i]), 0), o = y.filter(q => q[0] === draw && q[1] === w).sort((a, c) => far(a) - far(c))[0], at = new Map(); if (!o || !far(o)) continue; v.forEach((u, i) => { if (Object.is(u, o[3][i])) return; const k = `${Math.floor(i / w / 4)}:${Math.floor(i % (w * 4) / 16)}`, had = at.get(k); at.set(k, had ? [had[0] + 1, had[1]] : [1, `${u} ${o[3][i]}`]); }); console.log('  ', draw, [...at].slice(0, 12).map(([k, [n, t]]) => `${k} (${n}) ${t}`).join(' | ')); }
  }
  await A.close(); await B.close(); if (!off) break;
}
await b.close(); process.exit(wrong ? 1 : 0);
