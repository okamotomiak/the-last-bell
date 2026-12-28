// kills.ts <battle>: every footman killed by a knight over 48 seeds of one battle, out of the recording alone. Writes kills-<battle>.json.
import { readFileSync, writeFileSync } from 'node:fs';
const G = new URL('../../../', import.meta.url).pathname.replaceAll('%20', ' '), D = new URL('./', import.meta.url).pathname.replaceAll('%20', ' ');
const { newRecording, indexOf, pose, frameAt, hpAt } = await import(G + 'src/game/recording.ts'), { fateAt } = await import(G + 'src/game/view/gore.ts'), { Simulation } = await import(G + 'src/sim/sim.ts'), { RAPIER } = await import(G + 'tests/lab.ts');
const base = JSON.parse(readFileSync(G + 'tests/duel-yard.json', 'utf8')), name = process.argv[2]!, N = +(process.argv[3] ?? 48), g = (t: number, count: number, type: string) => ({ t, count, type });
const five = [-3, -1.5, 0, 1.5, 3].map((x, i) => ({ id: 'knight-0' + (i + 1), kind: 'knight', x, y: 0, z: -2 - (i % 2), yaw: 0 }));
export const GROUPS: any = { yard: base.scenario.groups, foot: [g(0, 12, 'footman')], mix: [g(0, 6, 'footman'), g(3, 4, 'axeman'), g(6, 4, 'footman')] };
const CODE = ['move', 'strike', 'shoot', 'climb', 'push', 'capture', 'carry', 'repair', 'shield', 'down', 'throw', 'crank', 'cower', 'hide', 'work', 'water', 'leap', 'sweep', 'pull', 'wall', 'roof', 'vault'];
const P = new Float32Array(11), round = (v: number) => Math.round(v * 100) / 100, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), deg = (a: number) => Math.round(wrap(a) * 180 / Math.PI);
const out: any[] = [], tot = { battles: 0, footmen: 0, footmenDown: 0, byKnight: 0, ended: 0 };
for (let s = 0; s < N; s++) {
  const seed = 8468 + s * 101, bp = { ...base.bp, seed, ...(name !== 'yard' && { units: five }) }, sc = { ...base.scenario, groups: GROUPS[name], seed }, sim = new Simulation(RAPIER, bp, sc, {});
  for (let i = 0; i < 2400 && !sim.ended; i++) sim.step(); tot.battles++; if (sim.ended) tot.ended++;
  const r = Object.assign(newRecording(1, bp, sc), sim.drain()); r.bodies = r.bodies.reduce((a: any[], b: any) => (a[b.slot] = b, a), []) /* a body that is cleared away is told of again */; sim.free(); const ix = indexOf(r), B = r.bodies;
  const at = (slot: number, t: number) => { if (!B[slot] || B[slot].born > t || !pose(r, slot, t, frameAt(r, t), P)) return; const [x, y, z, a, b, c, d] = P; return { x: round(x), y: round(y), z: round(z), yaw: Math.atan2(2 * (a * c + d * b), 1 - 2 * (a * a + b * b)), up: 1 - 2 * (a * a + c * c), code: CODE[Math.floor(P[8] + 1e-3)], phase: round(P[8] % 1) }; };
  for (const b of B) if (b?.type === 'footman') { tot.footmen++; const T = ix.down.get(b.id); if (T === undefined) continue; tot.footmenDown++;
    const w = ix.wounds.get(b.id)?.findLast((w: any) => w.last), k = ix.slot.get(w?.by ?? ''); if (k === undefined || B[k].type !== 'knight') continue; tot.byKnight++;
    const f = fateAt(r, b.id, T + 5), me = at(b.slot, T)!, kn = at(k, T)!, was = at(b.slot, T - 4), b16 = at(b.slot, T - 16), k16 = at(k, T - 16), kd = ix.down.get(B[k].id);
    const kind = !f ? 'none' : f.off === 'head' ? 'head off' : f.half ? 'cut in two' : f.off?.startsWith('arm') ? 'arm off' : f.off?.startsWith('leg') ? 'leg off' : w.part === 'head' ? 'head cut, stays on' : w.part === 'body' ? 'body cut, whole' : 'limb cut, stays on';
    const ex = ix.exchanges.filter((e: any) => e.tick >= T - 90 && e.tick <= T), on = ex.filter((e: any) => e.to === b.slot && e.tick < T && e.result !== 'windup'), own = ex.filter((e: any) => e.from === b.slot), wind = ex.findLast((e: any) => e.from === k && e.tick < T && e.result === 'windup');
    const near = B.filter((o: any) => o?.kind === 'unit' && o.slot !== k && o.slot !== b.slot && o.died > T).map((o: any) => { const p = at(o.slot, T); return p && { id: o.id, x: p.x, z: p.z, down: (ix.down.get(o.id) ?? Infinity) <= T }; }).filter((p: any) => p && Math.hypot(p.x - me.x, p.z - me.z) < 14);
    const to = Math.atan2(kn.x - me.x, kn.z - me.z);
    out.push({ battle: name, seed, tick: T, footman: b.id, knight: B[k].id, kind, part: w.part, how: w.how, woundYaw: round(w.yaw), hitTick: ex.some((e: any) => e.tick === T && e.from === k && e.to === b.slot && e.result === 'hit'), windup: wind ? T - wind.tick : null, windupSameMan: wind?.to === b.slot,
      at: [me.x, me.z], from: [kn.x, kn.z], y: [me.y, kn.y], apart: round(Math.hypot(kn.x - me.x, kn.z - me.z)), apart16: b16 && k16 && round(Math.hypot(k16.x - b16.x, k16.z - b16.z)), moved16: b16 && round(Math.hypot(me.x - b16.x, me.z - b16.z)), kmoved16: k16 && round(Math.hypot(kn.x - k16.x, kn.z - k16.z)),
      facing: deg(to - me.yaw) /* 0: he looks at the knight, 180: his back is to him, + the knight is on his left */, knightFacing: deg(to + Math.PI - kn.yaw), pose: was?.code, phase: was?.phase, pose16: b16?.code, pose8: at(b.slot, T - 8)?.code, knightPose: at(k, T - 4)?.code, knightPose16: k16?.code, upright: round(was?.up ?? 1), hpBefore: round(hpAt(r, b.slot, T - 3)), wounds: ix.wounds.get(b.id).filter((w: any) => w.tick < T).length,
      struckAt: on.map((e: any) => [e.tick - T, e.result, B[e.from]?.type]), own: own.map((e: any) => [e.tick - T, e.result, e.to === k]), near2: near.filter((p: any) => !p.down && Math.hypot(p.x - me.x, p.z - me.z) < 2.5).length, near, knightDies: kd === undefined ? null : kd - T, left: (r.frames.at(-1).tick) - T });
  }
}
if (process.argv[2]) writeFileSync(D + `kills-${name}.json`, JSON.stringify({ tot, kills: out })); console.log(name, JSON.stringify(tot), out.length);
