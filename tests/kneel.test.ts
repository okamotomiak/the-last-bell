// Whoever is killed on his feet goes down on his knees and then over, drawn from real battles with the shipped models.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shotOf } from '../src/game/view/shot.ts';
import test from 'node:test';
import { frameAt, indexOf, newRecording, pose, POSE } from '../src/game/recording.ts';
import { fateAt } from '../src/game/view/gore.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { RAPIER } from './lab.ts';
import { watch } from './over-wall.lab.ts';

for (const yard of ['duel-yard', 'horde-yard'] as const) test(`${yard}: the dying kneel on the ground, not in it and not over it, and do not bob up again`, async () => {
  const { id, bp, scenario } = JSON.parse(readFileSync(new URL(`./${yard}.json`, import.meta.url), 'utf8')), sc = scenario ?? { ...SCENARIOS[id], weather: { sky: 'day', rain: 0, wind: [2, 1] } }, sim = new Simulation(RAPIER, bp, sc, {});
  for (let i = 0; i < 960; i++) sim.step(); const r = Object.assign(newRecording(1, bp, sc), sim.drain()); sim.free();
  let kneeling = 0, squats = 0, seated = 0, stiff = 0, deaths = 0;
  for (const [who, down] of indexOf(r).down) {
    if (down > 870 || r.bodies[indexOf(r).slot.get(who)!]?.kind !== 'unit') continue; const f = fateAt(r, who, down + 1); if (f?.half || f?.flat || f?.flung) continue;
    const w = await watch(r, who); w.painter.people.gore = true; let least = 9, upright = false; const over = shotOf(r, who)?.over, sank: number[] = [];
    for (let t = down - 20; t < down + 75; t++) {
      const d = w.see(t); if (!d || t <= down) continue; const low = Math.min(...d.knees.map(k => k.y), ...d.boots.map(b => b.y)), up = d.chest.elements[5]; if (t === down + 1) upright = d.hips.y > .6;
      assert.ok(low > -.075, `${who} is ${low.toFixed(2)} m in the ground at ${t}`); for (const h of d.hands) assert.ok(h.y > -.05, `${who} has a hand ${h.y.toFixed(2)} m in the ground at ${t}`); if (!upright) continue;
      assert.ok(d.hips.y - least < .16, `${who} comes up ${(d.hips.y - least).toFixed(2)} m again at ${t}`); least = Math.min(least, d.hips.y);
      // half a second after the blow he no longer holds his back up
      if (t === down + 30) deaths++; if (t >= down + 30 && up / Math.hypot(d.chest.elements[4], up, d.chest.elements[6]) > .97) stiff++;
      // hips down and the back upright: on his knees, unless he hangs over his heels
      // struck from the front he goes over backwards and sits down on the way: that is a fall, so he never stays at one height
      if (over) { sank.push(d.hips.y); const was = sank[sank.length - 7]; if (up > .7 && d.hips.y > .3 && d.hips.y < .52) { seated++; assert.ok(was - d.hips.y > .04, `${who} hangs over his heels at ${t}: ${was?.toFixed(2)} to ${d.hips.y.toFixed(2)} in six ticks`); } }
      else if (up > .7 && d.hips.y > .3 && d.hips.y < .52) if (Math.min(d.knees[0].y, d.knees[1].y) < .17) kneeling++; else squats++;
    }
    w.painter.dispose();
  }
  console.log(kneeling,squats,seated); assert.ok(kneeling > 2 * squats && kneeling + seated > 30, `${kneeling} ticks on the knees, ${squats} crouched on nothing, ${seated} sitting down backwards`);
  assert.ok(deaths > 0 && stiff < deaths, `${stiff} ticks bolt upright in ${deaths} deaths`);
});
test('a leg folded up under the falling is not thrown up in one tick as he comes to lie', async () => {
  const { id, bp, scenario } = JSON.parse(readFileSync(new URL('./orc-yard.json', import.meta.url), 'utf8')), sc = scenario ?? { ...SCENARIOS[id], weather: { sky: 'day', rain: 0, wind: [2, 1] } }, sim = new Simulation(RAPIER, bp, sc, {});
  for (let i = 0; i < 1400; i++) sim.step(); const r = Object.assign(newRecording(1, bp, sc), sim.drain()); sim.free();
  const w = await watch(r, 'orc-1'), down = indexOf(r).down.get('orc-1')!; w.painter.people.gore = true; let was: number[] | undefined; assert.ok(down < 1340);
  for (let t = down - 20; t < down + 40; t++) { const now = w.see(t)!.knees.map(k => k.y); if (was) for (const i of [0, 1]) assert.ok(Math.abs(now[i] - was[i]) < .12, `knee ${i} goes ${(now[i] - was[i]).toFixed(2)} m up at ${t - down}`); was = now; }
  w.painter.dispose();
});
test('whoever is knocked over alive sits down on giving knees, he does not fall like a plank', async () => {
  const { id, bp, scenario } = JSON.parse(readFileSync(new URL('./duel-yard.json', import.meta.url), 'utf8')), sc = scenario ?? { ...SCENARIOS[id], weather: { sky: 'day', rain: 0, wind: [2, 1] } }, sim = new Simulation(RAPIER, bp, sc, {});
  for (let i = 0; i < 960; i++) sim.step(); const r = Object.assign(newRecording(1, bp, sc), sim.drain()); sim.free(); const ix = indexOf(r), out = new Float32Array(POSE); let falls = 0;
  for (const b of r.bodies) {
    if (b?.kind !== 'unit') continue; const down = ix.down.get(b.id) ?? 960; let was = 1;
    for (let t = 1; t < Math.min(down, 960) - 1; t++) {
      if (!pose(r, b.slot, t, frameAt(r, t), out)) continue; const up = 1 - 2 * (out[3] ** 2 + out[5] ** 2), fell = was > .55 && up <= .55; was = up; if (!fell) continue;
      const w = await watch(r, b.id); let d; for (let s = t - 20; s <= t; s++) d = w.see(s); w.painter.dispose(); if (!d) continue;
      falls++; const c = d.chest.elements, back = c[5] / Math.hypot(c[4], c[5], c[6]); assert.ok(d.hips.y < .42 && back > up + .14, `${b.id} at ${t}: back ${back.toFixed(2)} upright in a fall of ${up.toFixed(2)}, hips ${d.hips.y.toFixed(2)}`);
    }
  }
  assert.ok(falls > 0, 'nobody was knocked over');
});
for (const yard of ['duel-yard', 'orc-yard'] as const) test(`${yard}: whoever goes over backwards alive sits down first: half way over his knees are bent and his seat is low`, async () => {
  const { id, bp, scenario } = JSON.parse(readFileSync(new URL(`./${yard}.json`, import.meta.url), 'utf8')), sc = scenario ?? { ...SCENARIOS[id], weather: { sky: 'day', rain: 0, wind: [2, 1] } }, sim = new Simulation(RAPIER, bp, sc, {});
  for (let i = 0; i < 960; i++) sim.step(); const r = Object.assign(newRecording(1, bp, sc), sim.drain()); sim.free(); const ix = indexOf(r), out = new Float32Array(POSE); let falls = 0;
  for (const b of r.bodies) {
    if (b?.kind !== 'unit' || b.animal || b.type === 'troll') continue; const down = ix.down.get(b.id) ?? 960; let was = 1;
    for (let t = 1; t < down - 1; t++) {
      if (!pose(r, b.slot, t, frameAt(r, t), out) || out[1] > 1.5) continue; const up = 1 - 2 * (out[3] ** 2 + out[5] ** 2), fell = was > .77 && up <= .77; was = up; if (!fell) continue;
      const w = await watch(r, b.id); for (let s = t - 20; s < Math.min(down, t + 30); s++) {
        const d = w.see(s); if (!d || s < t - 15 || Math.min(...d.boots.map(x => x.y)) > .4) continue; const e = d.chest.elements, k = Math.hypot(e[8], e[9], e[10]); if (e[5] / k > Math.SQRT1_2) continue; if (e[9] / k < .5) break;
        const bent = [0, 1].map(i => { const hip = d.hips.clone(), side = (i ? .105 : -.105) / k; hip.x += side * e[0]; hip.y += side * e[1]; hip.z += side * e[2]; return 180 - hip.sub(d.knees[i]).angleTo(d.boots[i].clone().sub(d.knees[i])) * 180 / Math.PI; });
        falls++; assert.ok(Math.min(...bent) > 50 && d.hips.y < .5, `${b.id} at ${s}: knees ${bent.map(x => x.toFixed(0))}, hips ${d.hips.y.toFixed(2)}`); break;
      } w.painter.dispose();
    }
  }
  assert.ok(falls > 0, 'nobody went over backwards');
});
test('whoever gets up again after a fall comes up bit by bit, not in the tick he is upright', async () => {
  const { id, bp, scenario } = JSON.parse(readFileSync(new URL('./orc-yard.json', import.meta.url), 'utf8')), sc = scenario ?? { ...SCENARIOS[id], weather: { sky: 'day', rain: 0, wind: [2, 1] } }, sim = new Simulation(RAPIER, bp, sc, {});
  for (let i = 0; i < 960; i++) sim.step(); const r = Object.assign(newRecording(1, bp, sc), sim.drain()); sim.free(); const ix = indexOf(r), out = new Float32Array(POSE); let rises = 0;
  for (const b of r.bodies) {
    if (b?.kind !== 'unit') continue; const down = ix.down.get(b.id) ?? 960; let low = false;
    for (let t = 1; t < Math.min(down, 960) - 1; t++) {
      if (!pose(r, b.slot, t, frameAt(r, t), out)) continue; const up = 1 - 2 * (out[3] ** 2 + out[5] ** 2); if (up < .6) low = true; if (!low || up < .84) continue; low = false;
      const w = await watch(r, b.id), y = [-2, -1, 0, 1].map(s => w.see(t + s)?.hips.y ?? NaN); w.painter.dispose(); if (y.some(isNaN)) continue; rises++;
      // The body itself comes up fast, but it must not make a last leap as his boots take over.
      const leap = Math.max(...[1, 2].map(i => Math.abs(y[i + 1] - 2 * y[i] + y[i - 1]))); if (process.env.SHOW) console.log(b.id, t, leap.toFixed(3)); assert.ok(leap < .1, `${b.id} leaps ${leap.toFixed(2)} m at ${t}`);
    }
  }
  assert.ok(rises > 0, 'nobody got up');
});
test('nobody kneels on upright: half a second after the knees touch the head is nearly down', async () => {
  let seen = 0;
  for (const yard of ['orc-yard', 'horde-yard', 'duel-yard'] as const) {
    const { id, bp, scenario } = JSON.parse(readFileSync(new URL(`./${yard}.json`, import.meta.url), 'utf8')), sc = scenario ?? { ...SCENARIOS[id], weather: { sky: 'day', rain: 0, wind: [2, 1] } }, sim = new Simulation(RAPIER, yard === 'horde-yard' ? { ...bp, seed: bp.seed + 1 } : bp, sc, { tune: { tiring: 0 } }); // the falls these yards were picked for
    for (let i = 0; i < 960; i++) sim.step(); const r = Object.assign(newRecording(1, bp, sc), sim.drain()); sim.free(); const ix = indexOf(r), end = new Float32Array(POSE);
    for (const [who, down] of ix.down) {
      const b = r.bodies[ix.slot.get(who)!], f = fateAt(r, who, down + 1); if (down > 840 || b?.kind !== 'unit' || !b.type || ['troll', 'golem', 'warg'].includes(b.type) || f?.half || f?.flung || f?.maul || fateAt(r, who, down + 60)?.flat) continue;
      // whoever comes to lie on something is left to that
      if (!pose(r, b.slot, down + 110, frameAt(r, down + 110), end) || end[1] > .5) continue;
      const w = await watch(r, who); w.painter.people.gore = true; let touch = 0, high = 0;
      for (let t = down - 20; t < down + 70; t++) { const d = w.see(t); if (!d || t <= down) continue; if (!touch && Math.min(d.knees[0].y, d.knees[1].y) < .1) { touch = t; high = d.head.y; } if (touch && t === touch + 25 && high > .8) { seen++; assert.ok(d.head.y < .6 * high, `${who} in ${yard}: head at ${d.head.y.toFixed(2)} of ${high.toFixed(2)} m`); } }
      w.painter.dispose();
    }
  }
  assert.ok(seen > 5, `only ${seen}`);
});
test('the empty sheath of a man on his knees does not go into the ground', async () => {
  const { id, bp, scenario } = JSON.parse(readFileSync(new URL('./duel-yard.json', import.meta.url), 'utf8')), sc = scenario ?? { ...SCENARIOS[id], weather: { sky: 'day', rain: 0, wind: [2, 1] } }, sim = new Simulation(RAPIER, bp, sc, {});
  for (let i = 0; i < 700; i++) sim.step(); const r = Object.assign(newRecording(1, bp, sc), sim.drain()); sim.free();
  const { Matrix4, Vector3 } = await import('three'), w = await watch(r, '-'), sheaths = (w.painter.people as unknown as { b: Record<string, { n: number; mesh: { getMatrixAt(i: number, m: unknown): void } }> }).b.scabbard, m = new Matrix4(), tip = new Vector3(); let low = 9, seen = 0;
  // The yard is level, and nobody in it stands lower than 0.
  for (let t = 100; t < 690; t += 5) { w.see(t); for (let i = 0; i < sheaths.n; i++) { sheaths.mesh.getMatrixAt(i, m); low = Math.min(low, tip.set(0, 0, .72).applyMatrix4(m).y); seen++; } }
  w.painter.dispose(); assert.ok(seen > 200 && low > -.12, `a sheath goes ${low.toFixed(2)} m down, ${seen} seen`);
});
test('whoever goes over and rolls on, so that he ends with his head at the other end, is not first laid the wrong way and then thrown across', async () => {
  const { id, bp, scenario } = JSON.parse(readFileSync(new URL('./log-road.json', import.meta.url), 'utf8')), sc = scenario ?? { ...SCENARIOS[id], weather: { sky: 'day', rain: 0, wind: [2, 1] } }, sim = new Simulation(RAPIER, bp, sc, {});
  for (let i = 0; i < 540; i++) sim.step(); const r = Object.assign(newRecording(1, bp, sc), sim.drain()); sim.free(); const down = indexOf(r).down.get('footman-6')!; assert.ok(down);
  const w = await watch(r, 'footman-6'); w.painter.people.gore = true; let last, most = 0, at = 0;
  for (let t = down + 5; t < down + 100; t++) { const head = w.see(t)!.head.clone(); if (last && head.distanceTo(last) > most) { most = head.distanceTo(last); at = t; } last = head; }
  w.painter.dispose(); assert.ok(most < .45, `his head jumps ${most.toFixed(2)} m at ${at}`);
});
