// The milliseconds the script of a frame takes in two builds, turn and turn about on the same machine, with the drawing switched off.
// node tools/graphics-bench/paces.mjs http://localhost:4700 http://localhost:4800 men50,men100 [--rounds 5] [--frames 60]
// first: the first forty pictures. steady: once everything has been practised. paused: the game paused for a second or more, with the camera at rest. jump: the picture after a jump. worst: the slowest picture of the battle played through once.
import { arg, browser, open, SCENES } from './page.mjs';
const [one, two, names] = process.argv.slice(2), N = +arg('frames', 60), R = +arg('rounds', 5), b = await browser(), avg = a => a.reduce((s, x) => s + x, 0) / a.length, mid = a => [...a].sort((x, y) => x - y)[a.length >> 1], r1 = x => x.toFixed(1);
const say = (what, A, B) => console.log(`  ${what.padEnd(8)}${r1(mid(A)).padStart(7)} (${r1(Math.min(...A))}-${r1(Math.max(...A))})`.padEnd(32), `${r1(mid(B)).padStart(7)} (${r1(Math.min(...B))}-${r1(Math.max(...B))})`.padEnd(24), `${((mid(B) / mid(A) - 1) * 100).toFixed(0)}%`);
for (const name of names.split(',')) {
  const S = SCENES[name], got = [{}, {}], pages = []; for (const u of [one, two]) { const o = await open(b, u, name); await o.warm(); await o.p.evaluate(() => gc()); pages.push(o); }
  const run = (o, ticks) => o.p.evaluate(ticks => ticks.map(t => __probe.one(t)), ticks), each = async (what, f) => { for (const i of [0, 1]) (got[i][what] ??= []).push(await f(pages[i])); }, last = await pages[0].p.evaluate(() => lb.useGame.getState().rec.frames.at(-1).tick);
  const line = (n, step = S.step, from = S.from) => Array.from({ length: n }, (_, i) => Math.min(last, from + i * step));
  await each('first', async o => avg(await run(o, line(40)))); for (const o of pages) for (let i = 0; i < 21; i++) await run(o, Array(30).fill(S.from));
  for (let k = 0; k < R; k++) { await each('steady', async o => { await run(o, [S.from, S.from]); await o.p.evaluate(() => gc()); return avg(await run(o, line(N))); }); await each('paused', async o => { const play = on => o.p.evaluate(on => lb.useGame.setState({ playing: on }), on); await play(false); await run(o, Array(60).fill(S.from)); const t = avg(await run(o, Array(30).fill(S.from))); await play(true); return t; }); await each('jump', async o => { await run(o, [20, 21]); await o.p.evaluate(() => { lb.player.jumped++; }); return (await run(o, [Math.floor(last * (.4 + .1 * k))]))[0]; }); }
  if (process.argv.includes('--worst')) for (let k = 0; k < 3; k++) await each('worst', async o => Math.max(...(await run(o, line(Math.floor(last / 3) - 8, 3, 20))).slice(2)));
  console.log(`${name.padEnd(10)}${'before'.padEnd(23)}${'after'.padEnd(24)} median of rounds (least-most), ms`); for (const k of Object.keys(got[0])) say(k, got[0][k], got[1][k]); for (const o of pages) { if (o.errors.length) console.log(o.errors.join('|')); await o.ctx.close(); }
}
await b.close();
