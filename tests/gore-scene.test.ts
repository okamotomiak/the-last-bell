// What the eye catches in the ways to die, on every tick of the staged ones and of real battles.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Color, DoubleSide, Line3, Matrix4, Quaternion, Raycaster, Vector3, type Material, type Mesh } from 'three';
import { loader } from '../src/game/view/gltf.ts';
import { POSE, frameAt, indexOf, pose, type Recording } from '../src/game/recording.ts';
import { deathSounds, snapped } from '../src/game/view/deaths.ts';
import { roofOver } from '../src/game/view/crush.ts';
import { cableRoute } from '../src/game/view/cableArt.ts';
import { drawLine } from '../src/game/view/ropeBreak.ts';
import { STUMPS, fateAt, tossed } from '../src/game/view/gore.ts';
import { Particles } from '../src/game/view/particles.ts';
import { pushOut, type Trunks } from '../src/game/view/overlog.ts';
import { ANIM, QP, QS, STRIDE } from '../src/sim/tune.ts';
import { outfits, seedOf, villagerIndex } from '../src/game/view/cast.ts';
import { battle, depthIn, staged, studio } from './gore.lab.ts';

const WEAPON = /^(sword|longsword|axe|spear|bow|club|hammer|cleaver)$/;
const fallen = (r: Recording) => [...indexOf(r).down].filter(([id, t]) => r.bodies[indexOf(r).slot.get(id)!]?.kind === 'unit' && fateAt(r, id, t + 1));

for (const [name, make, step] of [...Array.from({ length: 10 }, (_, i) => [`staged ${i}`, () => staged(i), 1] as const), ['log-road', () => battle('log-road', 1500), 2] as const, ['deck-road', () => battle('deck-road', 1500), 2] as const])
  test(`${name}: a weapon that is let go flies clear of what hits its owner and comes to lie flat, pointing away`, async () => {
    const r = make(), s = await studio(r), downs = fallen(r), heavy = r.bodies.filter(b => b && (b.kind === 'boulder' || (name === 'deck-road' ? /plank-1/ : /beam/).test(b.id))); let seen = 0;
    for (let t = Math.min(...downs.map(d => d[1])); t <= Math.max(...downs.map(d => d[1])) + 150; t += step) {
      if (!downs.some(([, d]) => t >= d && t <= d + 150)) continue; const drawn = s.at(t), inside = heavy.map(b => [b.id, depthIn(r, b, t)] as const);
      for (const [id, d] of downs) for (const [k, m] of drawn) {
        const [who, shape] = k.split(' '); if (who !== id || !WEAPON.test(shape) || t < d || t > d + 150) continue;
        const pts = s.points(shape, m), f = fateAt(r, id, t)!, by = (t - d) / 60; seen++;
        for (const [what, deep] of inside) { const most = Math.max(...pts.map(deep)); if (most >= .03) assert.fail(`${id}'s ${shape} is ${most.toFixed(2)} m inside ${what} ${by.toFixed(2)} s after the hit`); }
        if (t - d <= 148 || f.hung) continue; const lo = Math.min(...pts.map(p => p.y)), hi = Math.max(...pts.map(p => p.y)), ax = new Vector3().setFromMatrixColumn(m, 2).normalize();
        assert.ok(hi - lo < .15 && Math.abs(ax.y) < .05, `${id}'s ${shape} lies ${(Math.asin(ax.y) * 57.3).toFixed(0)} degrees off flat, ${(hi - lo).toFixed(2)} m high`);
      }
    }
    assert.ok(seen > 60); s.painter.dispose();
  });
test('a rock that comes down on somebody stays on him all the way: no air between it and his head until he is under it', async () => {
  const r = staged(0), [id, d] = fallen(r)[0], s = await studio(r), rock = r.bodies.find(b => b?.kind === 'boulder')!;
  for (let t = d + 1; t <= d + 6 /* it is on the ground a tick or two later, and he is flat beside its middle */; t++) { const deep = depthIn(r, rock, t)(new Vector3(0, .13, .02).applyMatrix4(s.at(t).get(`${id} #1`)!)) + .14; assert.ok(deep > -.2 && deep < .13, `${t - d} ticks after the hit the rock is ${(-deep).toFixed(2)} m off his head`); }
  s.painter.dispose();
});
test('a log breaks one shin and one arm so that it shows: two short bones at different angles, up and clear of the ground, still there at the end', async () => {
  const r = staged(3), [id, d] = fallen(r)[0], s = await studio(r), log = r.bodies.find(b => b?.id === 'post-7')!;
  for (let t = d; t < d + 180; t++) { const inside = depthIn(r, log, t); for (const [k, m] of s.at(t)) if (k.includes('shard')) for (const p of s.points('shard', m)) assert.ok(inside(p) < .06, `a bone is ${inside(p).toFixed(2)} m in the log ${t - d} ticks after the hit`); }
  for (const t of [70, 150, 200]) {
    const bones = [...s.at(d + t)].filter(([k]) => k.includes('shard')).map(([, m]) => new Vector3().setFromMatrixColumn(m, 1).normalize().negate()); assert.equal(bones.length, 2, `${bones.length} bones ${t} ticks after the hit`);
    for (const b of bones) assert.ok(b.y > .35, `a bone points at the ground: ${b.y.toFixed(2)}`); assert.ok(bones[0].angleTo(bones[1]) > .4, 'side by side like candles');
  }
  s.painter.dispose();
});
test('no leg whips round as somebody goes over a log', async () => {
  const r = staged(3), [id, d] = fallen(r)[0], s = await studio(r), log = r.bodies.find(b => b?.id === 'post-7')!, was: Record<string, Vector3[]> = {};
  for (let t = d; t < d + 60; t++) { const seen = s.at(t), inside = depthIn(r, log, t); for (const k of ['5', '9']) {
    const m = seen.get(`${id} #${k}`)!, at = new Vector3().setFromMatrixPosition(m), w = was[k] ??= []; w.push(at); const n = w.length; if (n > 2) { const jerk = at.clone().add(w[n - 3]).addScaledVector(w[n - 2], -2).length(); assert.ok(jerk < .2, `a knee is thrown ${jerk.toFixed(2)} m aside in one tick, ${t - d} after the hit`); }
    for (const y of [0, -.2, -.36]) assert.ok(inside(new Vector3(0, y, 0).applyMatrix4(m)) < .03, `a shin is in the log ${t - d} ticks after the hit`);
  } }
  s.painter.dispose();
});
test('a warg closes its jaws on the shin it bites, keeps hold of it in one place and carries it off between its teeth', async () => {
  const r = staged(8), [id] = fallen(r)[0], s = await studio(r), f = fateAt(r, id, 1e6)!, warg = f.maul!.by, teeth = s.people.jaws as Map<string, Matrix4>;
  for (let t = f.maul!.from + 16; t < f.tick + 80; t++) {
    const seen = s.at(t), head = seen.get(`${warg} #1`)!, jaw = seen.get(`${warg} #3`)!, open = new Matrix4().copy(head).invert().multiply(jaw).elements;
    const gape = Math.atan2(-open[9], open[10]); assert.ok(gape < 0, `the lower jaw hangs open by ${gape.toFixed(2)}, ${t - f.tick} ticks after the leg came off`);
    if (t < f.tick) { const y = new Vector3().setFromMatrixPosition(teeth.get(warg)!).applyMatrix4(seen.get(`${id} #9`)!.clone().invert()).y; assert.ok(Math.abs(y + .25) < .07, `the teeth slide along the shin to ${y.toFixed(2)}`); }
    else if (t > f.tick + 3) assert.ok(new Vector3(0, -.2, 0).applyMatrix4(seen.get(`${id}~ #9`)!).distanceTo(new Vector3().setFromMatrixPosition(teeth.get(warg)!)) < .06, 'the leg hangs beside the mouth');
  }
  s.painter.dispose();
});
test('the sword that cuts someone in half goes up over the shoulder once and comes down and across once', async () => {
  const r = staged(5), [, T] = fallen(r)[0], s = await studio(r), ups: number[] = [];
  for (let t = T - 34; t <= T; t++) ups.push(new Vector3().setFromMatrixColumn([...s.at(t)].find(([k]) => k.endsWith(' longsword'))![1], 2).normalize().y);
  const top = ups.indexOf(Math.max(...ups)); for (let i = top + 1; i < ups.length; i++) assert.ok(ups[i] < ups[i - 1] + .01, `the blade goes up again ${ups.length - 1 - i} ticks before it lands`); assert.ok(ups.at(-8)! > .6, 'it is over the shoulder till it comes');
  s.painter.dispose();
});
test('whoever a club takes the head off does not roll on and on over flat grass: he slides to a stop on his chest', async () => {
  const r = battle('club-yard', 1240, 8), [who, T] = [...indexOf(r).down].find(([id, d]) => { const f = d < 1140 ? fateAt(r, id, d + 100) : null; return f?.off === 'head' && f.landed && !f.hung; })!, f = fateAt(r, who, T + 100)!, s = await studio(r); assert.equal(f.off, 'head'); let up: Vector3 | undefined, front = new Vector3(), rolled = 0;
  for (let t = f.landed!; t < f.landed! + 100; t++) {
    const m = s.at(t).get(`${who} #0`)!, u = new Vector3().setFromMatrixColumn(m, 1).normalize(), z = new Vector3().setFromMatrixColumn(m, 2).normalize();
    if (up) { front.applyQuaternion(new Quaternion().setFromUnitVectors(up, u)); rolled += Math.atan2(front.clone().cross(z).dot(u), front.dot(z)); } up = u; front = z;
  }
  assert.ok(Math.abs(rolled) < Math.PI, `he rolls ${rolled.toFixed(1)} radians after he is down`); assert.ok(front.y < -.5, `he does not lie on his chest: ${front.y.toFixed(2)}`);
  s.painter.dispose();
});
test('nobody whom a thick log runs down has a shin left standing in it', async () => {
  const r = battle('log-road', 520), s = await studio(r), log = r.bodies.find(b => b?.id === 'beam-1')!, down = indexOf(r).down, stuck = new Map<string, number>(); let worst = 0;
  for (let t = 385; t < 500; t++) { const seen = s.at(t), inside = depthIn(r, log, t); for (const [id, d] of down) if (t >= d) for (const k of [5, 9]) {
    const m = seen.get(`${id} #${k}`); if (!m) continue; const key = id + k, deep = Math.max(...[0, -.2, -.36].map(y => inside(new Vector3(0, y, 0).applyMatrix4(m)))); stuck.set(key, deep > .1 ? (stuck.get(key) ?? 0) + 1 : 0); worst = Math.max(worst, stuck.get(key)!);
  } }
  assert.ok(worst < 9, `a shin is in the log for ${worst} ticks`); s.painter.dispose();
});
test('nothing sticks in the dead or stands up out of them that is not there: weapon, sheath and stains', async () => {
  for (const n of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    const r = staged(n), [id, d] = fallen(r)[0], s = await studio(r), land = fateAt(r, id, d + 200)!.landed ?? d; let seen = s.at(d); const line = new Line3(), near = new Vector3();
    for (let t = d; t <= d + 160; t++) {
      seen = s.at(t); if (t < land + 7) continue; const trunk = seen.get(`${id} #0`)!; line.set(new Vector3().applyMatrix4(trunk), new Vector3(0, fateAt(r, id, t)!.off === 'head' || fateAt(r, id, t)!.burst ? .45 : .7, 0).applyMatrix4(trunk));
      for (const [k, m] of seen) if (k.startsWith(id + ' ') && WEAPON.test(k.split(' ')[1])) { const gap = Math.min(...s.points(k.split(' ')[1], m).map(p => line.closestPointToPoint(p, true, near).distanceTo(p))); assert.ok(gap > (t === d + 160 ? .3 : n === 4 ? .15 : .05), `staged ${n}: ${k} is ${gap.toFixed(2)} m from the middle of him ${t - d} ticks after the hit`); }
    }
    const sheath = seen.get(`${id} scabbard`); if (sheath) { const up = new Vector3().setFromMatrixColumn(sheath, 2).normalize().y; assert.ok(up < .35, `staged ${n}: his sheath stands up out of him, ${(Math.asin(up) * 57.3).toFixed(0)} degrees`); }
    if (n === 9) for (const [k, m] of seen) if (k.includes('stain')) assert.fail(`a stain hangs at ${m.elements[13].toFixed(2)} m over the open waist`);
    s.painter.dispose();
  }
});
test('a falling deck bursts only the heads that are under it, and only as it comes down on whoever holds it up', async () => {
  // Chance has a say in whose head goes, and the deck may slide off over the very one whose would: with the seed of the yard it does. So more than one fall is looked at, each for as long as it takes.
  let burst = 0;
  for (const seed of [undefined, 1, 2, 3, 4, 5, 6, 7]) {
    const r = battle('deck-road', 640, seed), P = new Float32Array(POSE), hit = [...indexOf(r).down].filter(([id]) => id.startsWith('shield')), T = hit[0][1], end = r.frames.at(-1)!.tick, slot = indexOf(r).slot.get('plank-1')!, { dims } = r.bodies[slot], boards = r.bodies.filter(b => b?.kind === 'board'), name = `seed ${seed ?? 'of the yard'}:`;
    const gone = hit.flatMap(([id, d]) => { for (let t = d; t <= end; t++) if (fateAt(r, id, t)!.burst) return [[id, t] as const]; return []; }); if (!gone.length) continue;
    const s = await studio(r), top = (id: string, t: number) => new Vector3(0, .12, 0).applyMatrix4(s.at(t).get(`${id} #1`)!), low = (at: Vector3, t: number) => { const inside = boards.map(b => depthIn(r, b, t)); for (let y = 0; y < 3; y += .05) if ([[0, 0], [.25, 0], [-.25, 0], [0, .25], [0, -.25]].some(([x, z]) => inside.some(d => d(new Vector3(at.x + x, y, at.z + z)) > -.03))) return y; return Infinity; };
    pose(r, slot, T - 1, frameAt(r, T - 1), P); const deck = new Matrix4().compose(new Vector3(P[0], P[1], P[2]), new Quaternion(P[3], P[4], P[5], P[6]), new Vector3(1, 1, 1)).invert();
    for (const [id, t] of gone) {
      burst++; const head = top(id, T - 1).applyMatrix4(deck), last = top(id, t - 1), chest = new Vector3().setFromMatrixPosition(s.at(t - 1).get(`${id} #0`)!), wood = Math.min(low(last, t), low(chest, t));
      assert.ok(Math.abs(head.x) < dims[0] / 2 + .1 && Math.abs(head.z) < dims[2] / 2 + .1, `${name} ${id} bursts ${(Math.abs(head.z) - dims[2] / 2).toFixed(2)} m in front of the deck`);
      assert.ok(wood < 1.3, `${name} ${id} bursts while the deck hangs ${wood.toFixed(2)} m over the ground, ${t - T} ticks on`);
      assert.ok(last.y > .5, `${name} ${id} bursts ${t - T} ticks on, when he lies on the ground already with his head ${last.y.toFixed(2)} m up`);
    }
    s.painter.dispose();
  }
  assert.ok(burst > 0, `${burst} heads burst`);
});

test('those under a hanging deck hold it up: nobody lies flat under wood that is high over him, and it goes through nobody', async () => {
  const r = battle('deck-road', 500, 21 /* most falls pass a limit by a hair, with any seed */), s = await studio(r), ix = indexOf(r), hit = [...ix.down].filter(([id]) => id.startsWith('shield')), T = hit[0][1], boards = r.bodies.filter(b => b?.kind === 'board'), last = new Map<string, number>();
  for (let t = T - 20; t < T + 160; t++) {
    const seen = s.at(t), inside = boards.map(b => depthIn(r, b, t)); if (t <= T) continue;
    for (const [id] of hit) {
      const chest = seen.get(`${id} #0`)!, at = (j: number, y: number) => new Vector3(0, y, 0).applyMatrix4(seen.get(`${id} #${j}`)!), o = roofOver(r, ix.slot.get(id)!, 'plank-1', T, t), whole = !fateAt(r, id, t)!.burst;
      for (const [j, y] of [[0, 0], [0, .42], [5, 0], [5, -.42], [9, 0], [9, -.42], ...(whole ? [[1, .24]] : [])]) for (const d of inside) { const p = at(j, y); if (p.y > .3) assert.ok(d(p) < .06, `bone ${j} of ${id} is ${d(p).toFixed(2)} m in the wood ${t - T} ticks on`); }
      const high = Math.max(chest.elements[13], at(0, .42).y); if (o && !o.gone && o.over > high + .5 + .35) assert.ok(high > .55, `${id} lies ${high.toFixed(2)} m high under wood at ${o.over.toFixed(2)}, ${t - T} ticks on`);
      const x = Math.hypot(chest.elements[12], chest.elements[14]); if (last.has(id)) assert.ok(Math.abs(x - last.get(id)!) < .16, `${id} jumps ${Math.abs(x - last.get(id)!).toFixed(2)} m at ${t - T}`); last.set(id, x);
    }
  }
  s.painter.dispose();
});
test('a neck breaks within two ticks of the crack', () => {
  const r = staged(2), [id, d] = [...indexOf(r).down][0], f = fateAt(r, id, d + 60)!; assert.ok(snapped(new Matrix4(), f.neck! + 2, f, .2).by > .45 && snapped(new Matrix4(), f.neck!, f, .2).by > .05, `${snapped(new Matrix4(), f.neck! + 2, f, .2).by}`);
});
test('the axe of a beheaded man lies beside him and not beside his head', async () => {
  const r = staged(6), [id, d] = [...indexOf(r).down][0], s = await studio(r), w = s.at(d + 120), at = (k: string) => new Vector3().setFromMatrixPosition(w.get(`${id}${k}`)!), axe = at(' axe'), head = at('~ #1'), on = new Vector3();
  // It leaves his hand behind him and the head flies that way too: both lie there, well apart, and grass shows all round the axe.
  const m = w.get(`${id} axe`)!, all = new Line3(new Vector3(0, 0, -.23).applyMatrix4(m), new Vector3(0, 0, .84).applyMatrix4(m)), trunk = w.get(`${id} #0`)!, clear = (p: Vector3) => all.closestPointToPoint(p, true, on).distanceTo(p); assert.ok(axe.distanceTo(head) > 1.2 && clear(head) > .9, `${axe.distanceTo(head)} m from his head, ${clear(head)} at the nearest`); for (const y of [0, .3, .6]) assert.ok(clear(new Vector3(0, y, 0).applyMatrix4(trunk)) > .6, `${clear(new Vector3(0, y, 0).applyMatrix4(trunk))} m from his back`); assert.ok(head.y > .11, `his head lies ${head.y} m up`); s.painter.dispose();
});
test('a weapon that a swinging log knocks from a hand towards a canal lies on the bank or sinks, and never sticks out over the water', () => {
  const moats = [{ x0: -20, x1: 20, z0: 3, z1: 8 }];
  for (let tick = 300; tick < 340; tick++) for (let near = .2; near < 2.6; near += .3) {
    const t = tossed({ tick, yaw: .1, at: [0, 0, near, 0], moats, hung: true }, tick + 200, 1, 1, 71); assert.ok(t.wet ? t.z > 3.5 : t.z < 2.15, `${t.wet ? 'in the water' : 'dry'} ${(3 - t.z).toFixed(2)} m from the edge`);
  }
});
test('a log does not press the legs of somebody who lies lower than its middle into the ground', () => {
  const logs: Trunks = { n: 1, list: [{ x: 0, y: .25, z: 0, ax: 1, ay: 0, az: 0, nx: 0, nz: -1, half: 2, r: .25 }], tick: 0, slots: [], bodies: 0 }, flat = (z: number) => new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, .1, z), thigh = flat(.55), shin = flat(.14), s = new Float32Array(12);
  pushOut(thigh, shin, undefined, logs, s, 0, 1, 1, true); const ends = [new Vector3().setFromMatrixPosition(shin).y, new Vector3(0, -.36, 0).applyMatrix4(shin).y]; assert.ok(Math.min(...ends) > .05, `knee and ankle at ${ends.map(y => y.toFixed(2))}`);
});
test('the captain banner falls with its pole and stays on the ground: it is never gone from one tick to the next', async () => {
  const r = battle('log-road', 700), id = 'captain-1', T = indexOf(r).down.get(id)!, s = await studio(r); let rest: Matrix4 | undefined, was: Vector3 | undefined;
  for (let t = T - 4; t < T + 160; t++) { const m = s.at(t).get(`${id} banner`); assert.ok(m, `no banner ${t - T} ticks after he is hit`); const at = new Vector3().setFromMatrixPosition(m!); if (was) assert.ok(at.distanceTo(was) < .8, `the banner jumps ${at.distanceTo(was).toFixed(2)} m at +${t - T}`); was = at; rest = m!.clone(); }
  { let old: Vector3 | undefined, least = 9; for (let t = T; t < T + 50; t++) { const up = new Vector3(0, 1, 0).transformDirection(s.at(t).get(`${id} bannerPole`)!); if (old) assert.ok(up.angleTo(old) < .12, `the pole turns ${up.angleTo(old).toFixed(2)} radians in a tick at +${t - T}`); old = up; least = Math.min(least, up.y); } assert.ok(least > -.1 && Math.abs(old!.y) < .05, `it falls through the ground: ${least.toFixed(2)}`); }
  const ys = s.points('banner', rest!).map(p => p.y); assert.ok(Math.min(...ys) > -.25 && Math.max(...ys) < .5, `it lies from ${Math.min(...ys).toFixed(2)} to ${Math.max(...ys).toFixed(2)} m`); s.painter.dispose();
});
test('a rope round a log lies on the bark, and its loose end over it: none of it stands off or goes through the wood', async () => {
  // the beam as it is drawn is hewn far from round
  (globalThis as { self?: unknown }).self ??= globalThis; const kit = readFileSync(new URL('../public/field-kit.glb', import.meta.url)), beam = (await loader.parseAsync(Uint8Array.from(kit).buffer, '')).scene.getObjectByName('body_beam') as Mesh, ray = new Raycaster(); (beam.material as Material).side = DoubleSide; const back = new Quaternion();
  const wood = (p: Vector3) => { const way = p.clone().setY(0).normalize(); ray.set(way.clone().multiplyScalar(3), way.clone().negate()); return .36 * (3 - ray.intersectObject(beam)[0].distance); };
  const r = battle('log-road', 700), pieces = new Map(r.blueprint.pieces.map(p => [p.id, p])), f = r.blueprint.fastenings.find(f => f.cable)!, route = cableRoute(f, pieces.get(f.a)!, pieces)!, cut = r.events.find(e => e.type === 'release')!, slot = indexOf(r).slot.get('beam-1')!, P = new Float32Array(16); let n = 0;
  for (let t = cut.tick + 2; t < cut.tick + 260; t += 9) {
    pose(r, slot, t, frameAt(r, t), P); const c = new Vector3(P[0], P[1], P[2]), axis = new Vector3(0, 1, 0).applyQuaternion(back.set(P[3], P[4], P[5], P[6])), off = (p: Vector3) => p.clone().sub(c).projectOnPlane(axis).length(); back.invert();
    drawLine(route, r, t, cut, (a, b, w) => { if (w !== .054 || Math.abs(a.clone().sub(c).dot(axis)) > .02) return; n++; const p = a.clone().add(b).multiplyScalar(.5), mid = off(p) - wood(p.sub(c).applyQuaternion(back)); assert.ok(mid > -.04 && mid < (a.distanceTo(b) > .115 ? .04 : 9), `${t - cut.tick}: ${mid.toFixed(2)} m off the wood`); }, 'red');
  }
  assert.ok(n > 300, `${n} pieces of rope`);
});
test('a man who falls into the water throws up white water higher than his knee, a sword does not', () => {
  const top = (power: number) => { let y = 0; const fx = Object.assign(Object.create(Particles.prototype), { density: 1, reduced: false, rippleCount: 0, ripples: new Float32Array(16), put(_t: number, _x: number, py: number, _z: number, size: number, c: { r: number }) { if (c.r > .7 && size > .02) y = Math.max(y, py); } }); for (let s = .05; s < .9; s += .05) fx.splash([0, 0, 0], s, 7, power); return y; };
  assert.ok(top(1) > .5, `${top(1).toFixed(2)} m`); assert.ok(top(.36) < .1);
});
test('the log breaks the arm as it goes under them, and the legs drop as soon as it has rolled off', async () => {
  const r = staged(3), [id, d] = fallen(r)[0], f = fateAt(r, id, d + 90)!, s = await studio(r), log = indexOf(r).slot.get('post-7')!, P = new Float32Array(POSE); const arm = f.broken.armL ?? f.broken.armR!;
  assert.ok(arm - f.pressed! <= 2 && f.cues.some(c => c[0] === arm && c[1] === 'bone'), `the arm breaks ${arm - f.pressed!} ticks after the log had them`);
  for (let t = d + 2; t < d + 80; t++) { const seen = s.at(t); if (t < d + 24) continue; pose(r, log, t, frameAt(r, t), P); for (const k of ['#5', '#9']) for (const y of [0, -.4]) { const p = new Vector3(0, y, 0).applyMatrix4(seen.get(`${id} ${k}`)!), gap = Math.hypot(p.y - P[1], p.z - P[2]) - .2; if (gap > .3) assert.ok(p.y < .16, `a leg hangs ${p.y.toFixed(2)} m up, ${gap.toFixed(2)} m behind the log at +${t - d}`); } }
  s.painter.dispose();
});
test('blood stays on the boulder: where it lay on them, and where the neck beside it sprays; and the helmet stays near', async () => {
  for (const n of [0, 1]) {
    const r = staged(n), [id, d] = fallen(r)[0], s = await studio(r), rock = r.bodies.find(b => b?.kind === 'boulder')!, P = new Float32Array(POSE), people = s.painter.people as any, put = people.b.stain.put, smears = people.smears; let on = false, marks: Vector3[] = [];
    people.smears = function (...a: unknown[]) { on = true; smears.apply(this, a); on = false; }; people.b.stain.put = function (m: Matrix4) { if (on) marks.push(new Vector3().setFromMatrixPosition(m)); return put.apply(this, arguments); };
    for (let t = d; t <= d + 150; t++) { marks = []; const seen = s.at(t); if (t < d + 150) continue;
      pose(r, rock.slot, t, frameAt(r, t), P); const c = new Vector3(P[0], P[1], P[2]), off = marks.map(m => m.distanceTo(c) / rock.dims[0]); assert.ok(marks.length > 20 && Math.min(...off) > .8 && Math.max(...off) < 1.2, `staged ${n}: ${marks.length} stains, ${Math.min(...off).toFixed(2)} to ${Math.max(...off).toFixed(2)} of its radius out`);
      if (n === 1) { const neck = new Vector3().setFromMatrixPosition(seen.get(`${id} #0`)!).sub(c).setY(0).normalize(); assert.ok(marks.filter(m => m.clone().sub(c).setY(0).normalize().dot(neck) > .6).length > 15, 'nothing where the neck sprays on it'); const cap = new Vector3().setFromMatrixPosition(seen.get(`${id} skullcap`)!), at = fateAt(r, id, t)!.at!; assert.ok(Math.hypot(cap.x - at[0], cap.z - at[2]) < 1.8, 'the helmet flew off'); } }
    s.painter.dispose();
  }
});
test('a shield held up against a deck is not heard to fall before it does', () => {
  for (const step of [3, 200]) { const r = battle('deck-road', 640); let held = 0, fell = 0;
  for (const [id, d] of fallen(r)) { const slot = indexOf(r).slot.get(id)!, by = indexOf(r).wounds.get(id)!.findLast(w => w.last)!.by!; for (let t = d; t < d + 200; t += step) fateAt(r, id, t); const o = roofOver(r, slot, by, d, d + 200), knocks = fateAt(r, id, d + 200)!.cues.filter(c => c[1] === 'knock' && c[0] > d + 1).map(c => c[0]); if (!o) continue;
    held++; if (o.crushed === undefined && o.gone !== undefined) { fell++; assert.deepEqual(knocks, [o.gone + 22], id); } else assert.deepEqual(knocks, [], `${id} at ${knocks.map(t => t - d)}, crushed ${o.crushed! - d}`); }
  assert.ok(held > 2, `${held} held, ${fell} fell`); }
});
test('an empty helmet comes to lie on its open side and does not stand on its rim, on the ground and not in it, and does not bleed', async () => {
  const r = staged(1), [id, d] = fallen(r)[0], s = await studio(r); let pool = 9, was: Matrix4 | undefined, turn = 0;
  const m = s.at(d + 200).get(`${id} skullcap`)!.clone(), low = Math.min(...s.points('skullcap', m).map(p => p.y)), up = new Vector3().setFromMatrixColumn(m, 1).normalize().y;
  assert.ok(up > .85, `its crown points ${up} up`); assert.ok(Math.abs(low) < .02, `it is ${low} m from the ground`);
  const fx = Object.assign(Object.create(Particles.prototype), { density: 1, gore: true, buf: new Float32Array(16), trails: new Map(), tone: { copy() { return this; }, lerp() { return this; } }, spurts() { }, losses() { }, put(_k: number, x: number, _y: number, z: number, size: number) { if (size > .16) pool = Math.min(pool, Math.hypot(x - m.elements[12], z - m.elements[14])); } }); fx.blood(r, d + 200);
  assert.ok(pool > .45, `a pool ${pool} m from it`);
  for (let t = d + 30; t < d + 90; t++) { const now = s.at(t).get(`${id} skullcap`)!.clone(); if (was) turn = Math.max(turn, new Vector3().setFromMatrixColumn(now, 1).angleTo(new Vector3().setFromMatrixColumn(was, 1))); was = now; }
  assert.ok(turn < .35, `it turns ${turn} rad in a tick`);
});
test('the leg they dig in with is under them before they roll over: its knee never goes into the ground', async () => {
  const r = battle('warg-yard', 700, 12), d = indexOf(r).down.get('archer-03')!; const leg = { legL: '#5', legR: '#9' }[fateAt(r, 'archer-03', d + 90)!.maul!.part as string]; assert.ok(leg);
  for (const from of [d - 20, d /* jumped to */]) { const s = await studio(r); let low = 9, far = 0, was: Vector3 | undefined;
  for (let t = from; t < d + 40; t++) { const knee = new Vector3(0, -.42, 0).applyMatrix4(s.at(t).get(`archer-03 ${leg}`)!); if (t >= d) low = Math.min(low, knee.y); if (was) far = Math.max(far, knee.distanceTo(was)); was = knee; }
  assert.ok(low > -.03, `a joint is ${-low} m under the ground`); assert.ok(far < .35, `it jumps ${far} m in one tick`); s.painter.dispose(); }
});
test('with one leg in the jaws they dig the other heel in and kick with it, and it is never left standing in the air', async () => {
  const r = battle('warg-yard', 700, 11 /* it holds him long enough */), [id, d] = [...indexOf(r).down].find(([k]) => k === 'archer-02')!, f = fateAt(r, id, d + 90)!, s = await studio(r), free = f.maul!.part === 'legR' ? '#9' : '#5', heel = (t: number) => new Vector3(0, -.4, 0).applyMatrix4(s.at(t).get(`${id} ${free}`)!).y; let up = 0, most = 0, down = 0, kicks = 0;
  for (let t = d; t < f.tick + 60; t++) { const y = heel(t); if (t < d + 24) continue; if (y > .3) { if (!up++) kicks++; most = Math.max(most, up); } else { up = 0; if (y < .2) down++; } }
  assert.ok(most < 14, `the foot is up in the air for ${most} ticks`); assert.ok(kicks && down > 40, `${kicks} kicks, on the ground for ${down} ticks`); s.painter.dispose();
});
test('whoever a club leaves without a head does not lie there with both arms spread alike', async () => {
  const r = battle('club-yard', 1240, 8), s = await studio(r); let n = 0;
  for (const [id, d] of indexOf(r).down) { const f = fateAt(r, id, d + 80); if (!f?.flung || f.off !== 'head' || f.hung || d > 1140) continue; n++;
    const seen = s.at(d + 90), trunk = seen.get(`${id} #0`)!.clone().invert(), out = ['#2', '#6'].map(b => Math.abs(new Vector3(0, -1, 0).transformDirection(seen.get(`${id} ${b}`)!).transformDirection(trunk).x)); assert.ok(Math.abs(out[0] - out[1]) > .5, `${id}: ${out.map(v => v.toFixed(2))} out to the sides`); }
  assert.ok(n); s.painter.dispose();
});
test('a head rolls to a stop, a torn off arm lies flat, and a shield is only beaten down as the blade gets there', async () => {
  let r = staged(6), [[id, d]] = [...indexOf(r).down], s = await studio(r), way = 0, last: Vector3 | undefined; const crown = (t: number) => new Vector3(0, 1, 0).transformDirection([...s.at(t)].find(([k]) => k === `${id}~ #1`)![1]);
  const at = (t: number) => new Vector3(0, .12, 0).applyMatrix4([...s.at(t)].find(([k]) => k === `${id}~ #1`)![1]); let down = d + 6; while (down < d + 60 && !(at(down + 1).y > at(down).y - .01)) down++; // the tick it strikes the ground
  const lands = at(down).setY(0); for (let t = down; t < d + 76; t++) { const y = crown(t); if (last) way += y.angleTo(last); last = y; } const far = at(d + 76).setY(0).distanceTo(lands); assert.ok(way > 2 && way > .7 * far / .12 && way < 1.4 * far / .12, `it turns ${way.toFixed(1)} rad over ${far.toFixed(2)} m of ground`); assert.ok(crown(d + 110).angleTo(crown(d + 76)) < .01 && at(d + 110).distanceTo(at(d + 76)) < .005, 'it comes to rest'); s.painter.dispose();
  r = staged(7); [[id, d]] = [...indexOf(r).down]; s = await studio(r); const arm = s.at(d + 120).get(`${id}~ #11`)!, up = new Vector3(0, 1, 0).transformDirection(arm).y; assert.ok(Math.abs(up) < .1 && arm.elements[13] < .12, `the hand lies ${arm.elements[13].toFixed(2)} m up`); s.painter.dispose();
  r = staged(5); [[id, d]] = [...indexOf(r).down]; s = await studio(r); const high = (t: number) => s.at(t).get(`${id} round`)!.elements[13], seen = Array.from({ length: 16 }, (_, i) => high(d - 16 + i)), was = seen[3]; assert.ok(seen[7] > was - .06, 'the shield goes down before anything touches it'); assert.ok(seen[15] < was - .3, 'the cut goes through the shield'); s.painter.dispose();
});
test('as a warg tears a leg off, the blood starts at the stump and in the jaws, and falls', async () => {
  for (const [r, id] of [[staged(8), ''], [battle('warg-yard', 1400, 4), 'archer-05']] as const) {
    const [who] = fallen(r).find(([k]) => !id || k === id)!, f = fateAt(r, who, 1e6)!, s = await studio(r), jaws = s.people.jaws as Map<string, Matrix4>, drops: [Vector3, Vector3, number][] = []; assert.equal(f.off?.slice(0, 3), 'leg');
    const fx = Object.assign(Object.create(Particles.prototype), { density: 1, gore: true, buf: new Float32Array(POSE), trails: new WeakMap(), put() { }, dust() { }, splash() { }, chips(p: number[], sec: number, _k: number, n: number, _c: unknown, _v: number, _s: number, dx = 0, dy = 0, dz = 0) { if (n && sec >= 0) drops.push([new Vector3(...p), new Vector3(p[0] + dx * sec, p[1] + dy * sec - 13 * sec * sec, p[2] + dz * sec), sec]); } });
    for (let t = f.tick; t < f.tick + 24; t++) {
      s.at(t); drops.length = 0; fx.spurts({ ...r, events: r.events.filter(e => e.id === who) }, t); const ends = [STUMPS.get(who)!, new Vector3().setFromMatrixPosition(jaws.get(f.maul!.by)!)], off = (v: Vector3) => Math.min(...ends.map(e => v.distanceTo(e as Vector3)));
      for (const [from, now, sec] of drops) { if (sec < .01) assert.ok(off(from) < .45, `blood is born ${off(from).toFixed(2)} m from either end, ${t - f.tick} ticks after the tear`); if (sec > .16) assert.ok(now.y < .3 || from.y - now.y > .25, `a drop hangs ${now.y.toFixed(2)} m up, ${t - f.tick} ticks after the tear`); }
    }
    s.painter.dispose();
  }
});
test('the sword of someone cut in half goes out to the side, never through the trunk, and lies flat on the grass beside it', async () => {
  const r = staged(5), [[id, d]] = [...indexOf(r).down], s = await studio(r), spine = new Line3(), on = new Vector3(), at = (m: Matrix4, y: number, z = 0) => new Vector3(0, y, z).applyMatrix4(m); let near = 9, seen = s.at(d - 1);
  for (let t = d; t < d + 100; t++) { seen = s.at(t); const trunk = seen.get(`${id} #0`)!, sword = seen.get(`${id} sword`)!; spine.set(at(trunk, 0), at(trunk, .65)); for (let z = -.07; z < .72; z += .03) { const p = at(sword, 0, z); spine.closestPointToPoint(p, true, on); near = Math.min(near, on.distanceTo(p)); } }
  assert.ok(near > .27, `the blade is ${near.toFixed(2)} m from the spine`); const sword = seen.get(`${id} sword`)!; for (const z of [0, .7]) assert.ok(Math.abs(at(sword, 0, z).y - .05) < .03, `it lies ${at(sword, 0, z).y.toFixed(2)} m up`); s.painter.dispose();
});
test('whom a hanging log hits bleeds from the back it is at, not from where he stood', async () => {
  const r = battle('swing-road', 700), hung = fallen(r).filter(([id, d]) => fateAt(r, id, d + 60)?.hung), s = await studio(r), spine = new Line3(), on = new Vector3(); assert.ok(hung.length > 1);
  for (const [id, d] of hung) for (let t = d; t < d + 9; t++) {
    const m = s.at(t).get(`${id} #0`)!; spine.set(new Vector3(0, -.3, 0).applyMatrix4(m), new Vector3(0, .6, 0).applyMatrix4(m)); let born = 0;
    const fx = Object.assign(Object.create(Particles.prototype), { density: 1, gore: true, buf: new Float32Array(POSE), trails: new WeakMap(), tone: new Color(), put() { }, dust() { }, chips(p: number[], sec: number, _k: number, n: number) { if (!n || sec < 0 || sec > .001) return; born++; const v = new Vector3(...p); spine.closestPointToPoint(v, true, on); assert.ok(on.distanceTo(v) < .4, `${id} bleeds ${on.distanceTo(v).toFixed(2)} m away from himself at +${t - d}`); } });
    fx.blood({ ...r, wounds: r.wounds!.filter(w => w.id === id) }, t); if (t < d + 8) assert.ok(born, `${id} does not bleed at +${t - d}`);
  }
  s.painter.dispose();
});
test('shot off a wall: his boots stay out of the stone, and he is heard coming down once', async () => {
  const r = staged(4), s = await studio(r), [id, d] = fallen(r)[0], f = fateAt(r, id, d + 200)!, wall = r.bodies.filter(b => b?.id.startsWith('block')); let deep = -9;
  for (let t = d + 18 /* until then he goes over his toes on the edge */; t < f.landed! + 60; t++) { const seen = s.at(t), inside = wall.map(b => depthIn(r, b, t)); for (const shin of ['#5', '#9']) for (const z of [0, .15]) { const p = new Vector3(0, -.4, z).applyMatrix4(seen.get(`${id} ${shin}`)!); deep = Math.max(deep, ...inside.map(by => by(p))); } }
  assert.ok(deep < .01, `a boot goes ${deep.toFixed(2)} m into the wall`);
  for (let t = d + 14; t < f.landed!; t++) { const seen = s.at(t), way = new Vector3(0, 0, 1).transformDirection(seen.get(`${id} scabbard`)!), leg = new Vector3(0, -1, 0).transformDirection(seen.get(`${id} #8`)!); assert.ok(way.angleTo(leg) < .8, `the sheath stands ${way.angleTo(leg).toFixed(2)} radians off his thigh at +${t - d}`); }
  const head = (t: number) => new Vector3().setFromMatrixPosition(s.at(t).get(`${id} #1`)!).y; assert.ok(head(f.landed! - 6) > head(f.landed!) + .4 && Math.abs(head(f.landed! + 1) - head(f.landed!)) < .1, 'the crunch is on the tick the head meets the ground');
  assert.deepEqual(deathSounds(r, d - 1, d + 200, true).map(h => h.name), ['cry']); s.painter.dispose();
});
test('crushed under a rock: he looks up at it before it comes, and his sheath does not lie in his leg', async () => {
  const r = staged(0), s = await studio(r), [id, d] = fallen(r)[0], look = (t: number) => new Vector3(0, 0, 1).transformDirection(s.at(t).get(`${id} #1`)!).y;
  assert.ok(look(d - 1) > look(d - 20) + .35, `his face goes up by ${(look(d - 1) - look(d - 20)).toFixed(2)}`);
  const seen = s.at(d + 100), on = new Vector3(), bone = (n: string, y: number) => new Vector3(0, y, 0).applyMatrix4(seen.get(`${id} ${n}`)!), leg = [new Line3(bone('#8', 0), bone('#8', -.41)), new Line3(bone('#9', 0), bone('#9', -.4))];
  for (const z of [.5, .6, .7]) { const p = new Vector3(0, 0, z).applyMatrix4(seen.get(`${id} scabbard`)!); for (const l of leg) { l.closestPointToPoint(p, true, on); assert.ok(on.distanceTo(p) > .13, `the sheath is ${on.distanceTo(p).toFixed(2)} m from the middle of his leg`); } }
  s.painter.dispose();
});
test('run over by a log: the sheath lies along his leg, whichever side of him is up', async () => {
  const r = battle('log-road', 700), s = await studio(r); let n = 0;
  for (const [id, d] of fallen(r)) for (let t = d + 25; t < Math.min(d + 60, 700); t += 5) {
    const f = fateAt(r, id, t), seen = s.at(t), sheath = seen.get(`${id} scabbard`); if (!f?.flat || !sheath) continue; const hip = new Vector3().setFromMatrixPosition(seen.get(`${id} #8`)!), leg = new Vector3(0, -.2, 0).applyMatrix4(seen.get(`${id} #9`)!).sub(hip).normalize(), way = new Vector3().setFromMatrixColumn(sheath, 2).normalize(); n++;
    assert.ok(way.y - Math.max(leg.y, 0) < .2, `the sheath of ${id} stands up ${(Math.asin(way.y) * 57.3).toFixed(0)} degrees at +${t - d}`);
  }
  assert.ok(n > 10, `${n} seen`); s.painter.dispose();
});
test('thrown by a club: once he is down nothing cracks after him', () => {
  const r = staged(7), [id, d] = fallen(r)[0], f = fateAt(r, id, d + 200)!, late = f.cues.filter(c => c[0] > f.landed! && c[0] <= f.landed! + 20);
  assert.deepEqual(late, []); assert.ok(f.cues.some(c => c[1] === 'bone' && c[0] === f.landed)); assert.ok(f.cues.some(c => c[1] === 'sever' && c[0] > f.landed! + 20), 'the stump goes on pumping');
});
test('the sword of someone a bolt goes through lies across its way, not end on to it', async () => {
  const r = staged(9), s = await studio(r), [id, d] = fallen(r)[0], from = new Vector3().setFromMatrixPosition(s.at(d).get(`${id} sword`)!), m = s.at(d + 140).get(`${id} sword`)!, way = new Vector3().setFromMatrixPosition(m).sub(from).setY(0).normalize(), on = new Vector3().setFromMatrixColumn(m, 2).normalize();
  assert.ok(Math.abs(on.y) < .05 && Math.abs(on.dot(way)) < .5, `${on.dot(way).toFixed(2)} along the way it flew`); s.painter.dispose();
});
test('the arm the log does not break never folds up as it is thrown out ahead', async () => {
  const r = staged(3), s = await studio(r), [id, d] = fallen(r)[0], whole = fateAt(r, id, d + 60)!.broken.armL === undefined ? ['#6', '#7'] : ['#2', '#3'], up = (m: Matrix4) => new Vector3().setFromMatrixColumn(m, 1).normalize(); let most = 0;
  for (let t = d; t < d + 60; t++) { const seen = s.at(t); most = Math.max(most, up(seen.get(`${id} ${whole[0]}`)!).angleTo(up(seen.get(`${id} ${whole[1]}`)!)) * 57.3); }
  assert.ok(most < 100, `the elbow folds by ${most.toFixed(0)} degrees`); s.painter.dispose();
});
test('a warg that the battle has nearer than its neck is long is drawn a hand off whom it snaps at, until it bites', async () => {
  const r = staged(8), ix = indexOf(r), [id, d] = fallen(r)[0], v = ix.slot.get(id)! * STRIDE, by = r.wounds!.find(w => w.last)!.by, w = ix.slot.get(by)! * STRIDE;
  r.bodies[ix.slot.get(id)!].side = 'home';
  for (const { xf } of r.frames) { const x = xf[w] - xf[v], z = xf[w + 2] - xf[v + 2], k = Math.max(0, 1 - .52 * QP / Math.hypot(x, z)); xf[w] = xf[v] + x * k; xf[w + 2] = xf[v + 2] + z * k; }
  const s = await studio(r), at = (m: Matrix4) => new Vector3().setFromMatrixPosition(m), gap = (t: number) => { const m = s.at(t), a = at(m.get(`${by} #1`)!), b = at(m.get(`${id} #0`)!); return Math.hypot(a.x - b.x, a.z - b.z); };
  let near = 9; for (let t = d - 40; t <= d; t++) near = Math.min(near, gap(t)); assert.ok(near > .42, `its head comes to ${near.toFixed(2)} m of the middle of him`); assert.ok(gap(d + 12) < .75, 'and still it bites'); s.painter.dispose();
});
test('a woman cries with the voice of a woman, and a man with his', () => {
  const heard = (type: string, name: string, gore = true) => { const r = staged(3), [id, d] = fallen(r)[0], b = r.bodies.find(q => q?.id === id)!; Object.assign(b, { type, nameId: name }); return deathSounds(r, d - 1, d + 200, gore).map(h => h.name); };
  const names = Array.from({ length: 40 }, (_, i) => `villager-${i + 1}`), wife = names.find(n => !outfits[villagerIndex(seedOf(n))][2])!, man = names.find(n => outfits[villagerIndex(seedOf(n))][2])!;
  for (const [type, name, she] of [['archer', 'archer-1', true], ['villager', wife, true], ['villager', man, false], ['bowman', 'bowman-1', false], ['guard', 'guard-1', false]] as const) {
    const all = heard(type, name); assert.equal(all.includes('shriek'), she, `${type} ${name}: ${all}`); assert.equal(all.includes('cry'), !she); if (she) assert.ok(!all.includes('fall') && !heard(type, name, false).includes('shriek'), 'and without blood on that is not fetched');
  }
});
test('a warg that is killed as it snaps at somebody sinks down where it was drawn', async () => {
  const r = staged(8), ix = indexOf(r), [id, d] = fallen(r)[0], v = ix.slot.get(id)! * STRIDE, by = r.wounds!.find(w => w.last)!.by, slot = ix.slot.get(by)!, w = slot * STRIDE, T = d - 6;
  r.bodies[ix.slot.get(id)!].side = 'home'; ix.down.set(by, T);
  for (const { xf, tick } of r.frames) { const x = xf[w] - xf[v], z = xf[w + 2] - xf[v + 2], k = .7 * QP / Math.hypot(x, z); xf[w] = xf[v] + x * k; xf[w + 2] = xf[v + 2] + z * k; if (tick >= T) xf[w + 8] = ANIM.down * QS / 2; }
  const s = await studio(r), P = new Float32Array(POSE), off = (t: number) => { const m = s.at(t).get(`${by} #0`)!; pose(r, slot, t, frameAt(r, t), P); return Math.hypot(m.elements[12] - P[0], m.elements[14] - P[2]); };
  assert.ok(off(T + 1) > .2, `it jumps to where the battle has it, ${off(T + 1).toFixed(2)} m off`); assert.ok(off(T + 40) < .05, 'and it ends up where the battle has it'); s.painter.dispose();
});
