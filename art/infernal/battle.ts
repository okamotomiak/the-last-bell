// Plays a real battle of the whole Host and lists the worst jumps of every unit: how much further a joint moved in one tick than in the tick before,
// in heights of the unit, in its own space, so turning and walking do not count. Over .3 is a snap one can see. Then the trace around the worst.
//   node --experimental-strip-types --no-warnings art/infernal/battle.ts [kind|all] [seed] [how many traces]
import { readFile } from 'node:fs/promises';
import * as T from 'three';
import { RAPIER } from '../../tests/lab.ts';
import { loader } from '../../src/game/view/gltf.ts';
import { animate, Look, skinned } from '../../src/game/view/infernalPlay.ts';
import { UNITS } from '../../src/game/view/infernal/units.ts';
import { newRecording, addBuilt, pose, frameAt, POSE } from '../../src/game/recording.ts';
import { Simulation } from '../../src/sim/sim.ts';
import { moveTo, siegeScenario, SIEGE0 } from '../../src/game/siege.ts';
import { LOCATION_GROUPS } from '../../src/game/sandboxMaps.ts';
import { HZ, ANIM } from '../../src/sim/tune.ts';
import { isInfernalKind } from '../../src/sim/roster.ts';
const site = LOCATION_GROUPS.flatMap(g => g.maps).find(m => m.id === 'infernal')!, x: any = moveTo(SIEGE0, 'infernal'); for (const k in x.people) if (x.people[k] === 1) x.people[k] = 2;
const only = process.argv[2] ?? 'all', seed = +(process.argv[3] ?? 1), traces = +(process.argv[4] ?? (only === 'all' ? 0 : 3)), sc: any = { ...siegeScenario(x), seed }, sim = new Simulation(RAPIER, site.starter as any, sc), r: any = newRecording(1, site.starter as any, sc);
const take = () => { const m = sim.drain(); for (const b of m.bodies) r.bodies[b.slot] = b; for (const k of ['frames','events','notes','aims','shots','wounds','moods','winds','commands'] as const) for (const q of (m as any)[k]) r[k].push(q); };
while (!sim.ended && sim.tick < 75 * HZ) { sim.step(); if (sim.tick % 6 === 0) take(); } take();
const names = Object.fromEntries(Object.entries(ANIM).map(([k, v]) => [v, k])), end = r.frames.at(-1).tick;
const rigs: any = {};
for (const b of r.bodies.filter((b: any) => b && isInfernalKind(b.type) && (only === 'all' || only === b.type))) {
  const g = rigs[b.type] ??= await (async () => { const q = await loader.parseAsync(Uint8Array.from(await readFile('public/actors/' + b.type + '.glb')).buffer, ''); return skinned(q.scene, q.animations); })(); if (!g) { continue; }
  const rig = g.rig, ev = r.events.filter((e: any) => e.id === b.id), js = rig.order.filter((j: any) => !/^(light|strip|prop|rider|link|tooth)/.test(j.name)); let walked = 0, last: any, hist: any[] = [], out: any[] = [];
  for (let t = b.born + 1; t < Math.min(end, b.died + 180); t++) {
    const a = new Float32Array(POSE); if (!pose(r, b.slot, t, frameAt(r, t), a)) break;
    if (last) walked += Math.hypot(a[0] - last[0], a[2] - last[2]); last = a;
    const l = new Look({ kind: b.type, body: b, rec: r, tick: t, time: t / HZ, speed: 0, walked, seats: 3, souls: 2, broken: false }, ev, a); animate(rig, l, UNITS[b.type as 'imp']);
    const ps = js.map((j: any) => new T.Vector3().setFromMatrixPosition(j.world)); hist.push(ps);
    if (hist.length > 2) { const [p, q, s] = hist.slice(-3); let w = 0, n = ''; js.forEach((j: any, i: number) => { const d = s[i].distanceTo(q[i]) - q[i].distanceTo(p[i]); if (d > w) { w = d; n = j.name; } }); out.push([w, n, t, names[l.code], l.state, b.id]); }
  }
  out.sort((a, b) => b[0] - a[0]); console.log(b.id.padEnd(17), out.slice(0, 4).map(o => `${o[0].toFixed(2)} ${o[1]} @${o[2]} ${o[3]}/${o[4]}`).join(' | '));
  let shown: number[] = [];
  for (const [w, n, t] of out) {
    if (shown.length >= traces || w < .2) break; if (shown.some(s => Math.abs(s - t) < 12)) continue; shown.push(t);
    const i = js.findIndex((j: any) => j.name === n); console.log(`  ${n} around ${t}`);
    for (let k = t - 4; k <= t + 4; k++) { const h = hist[k - b.born - 1], l = out.find(o => o[2] === k); if (h) console.log('   ', k, h[i].toArray().map((v: number) => v.toFixed(2)).join(' '), l?.[3] ?? '', l?.[4] ?? '', ev.filter((e: any) => e.tick === k).map((e: any) => e.infernal ?? e.type).join()); }
  }
}
