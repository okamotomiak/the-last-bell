import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Group, Matrix4, Vector3 } from 'three';
import { pen } from '../src/game/view/batch.ts';
import { ORCS, actorName } from '../src/game/view/cast.ts';
import { Column } from '../src/game/view/column.ts';
import { PeopleArt, newWalk } from '../src/game/view/people.ts';
import { carts } from '../src/sim/campaign.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { ANIM } from '../src/sim/tune.ts';

// Load the shipped models the way the game does, with a blank picture for the texture.
const web = globalThis.fetch;
Object.assign(globalThis, {
  self: globalThis, ProgressEvent: globalThis.ProgressEvent ?? class {}, createImageBitmap: async () => ({ width: 1, height: 1, close() {} }),
  window: globalThis,
  fetch: (r: Request | string, o?: RequestInit) => {
    const url = typeof r === 'string' ? r : r.url, name = /actors\/(\w+)\.glb/.exec(url)?.[1];
    return name ? Promise.resolve(new Response(readFileSync(new URL(`../public/actors/${name}.glb`, import.meta.url)))) : web(r, o);
  },
  Request: class extends Request { constructor(u: string | URL | Request, o?: RequestInit) { super(typeof u === 'string' && u[0] === '/' ? 'http://game' + u : u, o); } },
});
const art = new PeopleArt(), actors = art['actors'], SEED = .3;
type Kind = Parameters<PeopleArt['draw']>[0];
const kinds = ['archer', 'crossbow', 'guard', 'knight', 'mason', 'footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain', 'crew', 'torch', 'orc', 'orcbow', 'zombie', 'troll'] as Kind[];
for (const name of new Set(['villager', 'goodwife', ...ORCS, ...kinds.map(k => actorName(k, SEED)!)]) as Set<keyof typeof actors>) await actors[name]['load'](name as string);

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const at = new Matrix4(), V = new Vector3(), M = new Matrix4();
const slot = (kind: Kind, i: number) => M.fromArray(actors[actorName(kind, SEED)!]['poses'].value.image.data as Float32Array, i * 16);
/** Where the soles are, as drawn. */
function soles(kind: Kind) {
  const actor = actors[actorName(kind, SEED)!], { position, _bones: b, _blend: w } = actor.mesh.geometry.attributes, out: Vector3[] = [];
  const poses = Array.from({ length: 28 }, (_, i) => slot(kind, i).clone());
  for (let i = 0; i < position.count; i++) if (position.getY(i) < .03) {
    const p = new Vector3();
    for (let k = 0; k < 4; k++) if (w.getComponent(i, k)) p.addScaledVector(V.fromBufferAttribute(position as never, i).applyMatrix4(poses[b.getComponent(i, k)]), w.getComponent(i, k));
    out.push(p);
  }
  return out;
}
/** Ground covered by whichever part of the soles moves least on the ground, over the whole course. */
function slid(kind: Kind, ticks: number, each: (t: number, walk: ReturnType<typeof newWalk>) => number, back = false) {
  const walk = newWalk();
  let last: Vector3[] | undefined, far = 0, low = 0;
  for (let t = 0; t < ticks; t++) {
    const speed = each(t, walk);
    for (const b of art.all) b.begin();
    pen.reset();
    art.draw(kind, at, ANIM.move, 0, speed, walk, t / 60, 1 / 60, SEED, 1, 0, 0, 1, [], back ? 999 - t : t);
    const now = soles(kind);
    let best = Infinity;
    if (last && t > 60) now.forEach((p, i) => { const q = last![i]; low = Math.min(low, p.y); if (p.y < .02 && q.y < .02) best = Math.min(best, Math.hypot(p.x - q.x, p.z - q.z)); });
    if (best < Infinity) far += best;
    last = now;
  }
  return { far, low };
}

test('everybody walks on boots that stay where they are put', () => {
  for (const kind of kinds) {
    const { far, low } = slid(kind, 180, (t, w) => { w.d = t * 1.1 / 60; at.makeTranslation(0, 0, w.d); return 1.1; });
    // Two metres of walking. The formula steps slid more than one of them.
    assert.ok(far < .06, `${kind} slides ${far}`);
    assert.ok(low > -.02, `${kind} sinks ${low}`);
  }
});

test('the dead stay up on their legs, and limp on into a blow without a jump of the hips', () => {
  const hips = new Vector3(), last = new Vector3();
  for (const speed of [1.1, 2.2]) for (let late = 0; late < 60; late += 6) {
    const walk = newWalk(), go = 100 + late;
    for (let t = 0; t < go + 20; t++) {
      walk.d = Math.min(t, go) * speed / 60;
      for (const b of art.all) b.begin();
      pen.reset();
      art.draw('zombie', at.makeTranslation(0, 0, walk.d), t < go ? ANIM.move : ANIM.strike, t < go ? 0 : (t - go) / 60, t < go ? speed : 0, walk, t / 60, 1 / 60, .13, 1, 0, 0, 1, [], t);
      hips.setFromMatrixPosition(slot('zombie', 0).multiply(actors[actorName('zombie', .13)!]['binds'][0].clone().invert())); hips.z -= walk.d;
      if (t > 60) assert.ok(hips.y > .6, `the hips sink to ${hips.y} at ${speed} m/s`);
      if (t >= go) assert.ok(hips.distanceTo(last) < .06, `the hips jump ${hips.distanceTo(last)} at ${speed} m/s, ${t - go} ticks into a blow`);
      last.copy(hips);
    }
  }
});

test('whoever goes past an enemy he faces takes short steps and does not straddle', () => {
  for (const kind of ['zombie', 'knight', 'orc'] as Kind[]) {
    let most = 0;
    slid(kind, 160, (t, walk) => { walk.d = t * 2.2 / 60; at.makeRotationY(1.35 * clamp01((t - 80) / 25)).setPosition(0, 0, walk.d); if (t > 100) { const p = soles(kind), a = p.reduce((n, v) => Math.min(n, v.z), 9e9), b = p.reduce((n, v) => Math.max(n, v.z), -9e9); most = Math.max(most, b - a); } return 2.2; });
    assert.ok(most < 1.02, `${kind} straddles ${most} m`);
  }
});

test('somebody turning on the spot picks up the feet', () => {
  for (const kind of kinds) {
    const { far } = slid(kind, 180, t => { at.makeRotationY(Math.max(0, t - 60) * .02); return 0; });
    assert.ok(far < .05, `${kind} swivels ${far}`);
  }
});

test('a held weapon is carried along with the chest, and never jumps to another place in the hand', () => {
  for (const kind of ['footman', 'guard', 'axeman', 'orc'] as Kind[]) {
    const walk = newWalk(), hand = new Vector3(), last = new Vector3(), reach: number[] = [];
    let jump = 0;
    for (let t = 0; t < 200; t++) {
      walk.d = t * 1.1 / 60;
      for (const b of art.all) b.begin();
      pen.reset();
      art.draw(kind, at.makeTranslation(0, 0, walk.d), t < 150 ? ANIM.move : t < 170 ? ANIM.strike : ANIM.move, t < 150 ? 0 : (t - 150) / 60, 1.1, walk, t / 60, 1 / 60, SEED, 1, 0, 0, 1, [], t);
      hand.setFromMatrixPosition(slot(kind, 10).multiply(actors[actorName(kind, SEED)!]['binds'][10].clone().invert()));
      hand.z -= walk.d;
      if (t > 80 && t < 150) reach.push(hand.z);
      if (t >= 168 && t < 175) jump = Math.max(jump, hand.distanceTo(last));
      last.copy(hand);
    }
    assert.ok(Math.max(...reach) - Math.min(...reach) > .025, `${kind} holds it stiffly`);
    // A sword held overhead has a long way to come down. A shaft in both hands has not.
    if (kind === 'axeman' || kind === 'orc') assert.ok(jump < .16, `${kind} hand jumps ${jump} after a blow broken off`);
  }
});

/** Where the two boots are, of whoever was drawn last as this actor. */
function boots(name: string) {
  const actor = actors[name], data = actor['poses'].value.image.data as Float32Array, out: Vector3[] = [];
  for (const [bone, side] of [[14, -1], [15, 1]]) out.push(new Vector3(side * .1, .03, 0).applyMatrix4(M.fromArray(data, ((actor['n'] - 1) * actor['joints'] + bone) * 16)));
  return out;
}
const heading = (kind: Kind) => { const e = slot(kind, 0).elements; return Math.atan2(e[8], e[10]); };
const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

test('whoever pushes a cart walks from the first second, with or without a clock', async () => {
  const scenario = Object.values(SCENARIOS).find(s => s.convoy && carts(s, 0).wagons[0].visible)!;
  for (const clock of [true, false]) {
    const column = new Column(scenario);
    for (let i = 0; i < scenario.convoy!; i++) column['carts'].push({ body: new Group(), axle: new Group(), walk: newWalk() });
    let last: Vector3[] | undefined, worst = 0, far = 0;
    for (let t = 0; t < 300; t++) {
      for (const b of art.all) b.begin();
      column.update(t / 60);
      let now: Vector3[] | undefined;
      column.draw({ draw(...a: Parameters<PeopleArt['draw']>) {
        if (now) return;
        if (!clock) { a[5].fresh = true; a[7] = 0; a[14] = 0; }
        art.draw(...a);
        now = boots(actorName(a[0], a[8])!);
      } } as PeopleArt);
      // Without a clock nobody can ease from standing into the first step.
      if (last && now && (clock || t > 1)) for (let i = 0; i < 2; i++) { const d = now[i].distanceTo(last[i]); worst = Math.max(worst, d); far += d; }
      last = now;
    }
    assert.ok(far > 4, `boots only covered ${far}`);
    assert.ok(worst < .13, `a boot jumps ${worst} in one picture, ${clock ? 'with' : 'without'} a clock`);
  }
});

test('boots stay put when a replay runs backwards', () => {
  for (const kind of kinds) {
    const { far } = slid(kind, 180, (t, w) => { w.d = 9 - t * 1.1 / 60; w.fresh = true; at.makeTranslation(0, 0, w.d); return 1.1; }, true);
    assert.ok(far < .06, `${kind} slides ${far}`);
  }
});

test('letting go of a load does not swing the body to an old heading', () => {
  const walk = newWalk(), bar = new Matrix4();
  let last = 0, snap = 0;
  for (let t = 1; t < 160; t++) {
    const held = t > 40 && t < 120, yaw = clamp01((t - 45) / 60) * Math.PI / 2;
    for (const b of art.all) b.begin();
    pen.reset();
    at.makeRotationY(yaw);
    art.draw('crew' as Kind, at, held ? ANIM.push : ANIM.move, 0, 0, walk, t / 60, 1 / 60, SEED, 1, 0, 0, 1, [], t, undefined, undefined, held ? bar.copy(at).multiply(M.makeTranslation(0, 1, .4)) : undefined);
    const now = heading('crew' as Kind);
    if (t >= 119) snap = Math.max(snap, turn(now, last));
    last = now;
  }
  assert.ok(snap < 10 * Math.PI / 180, `turns ${snap}`);
});

test('a fighter comes round to a new opponent instead of snapping, and is there when the blow lands', () => {
  for (const kind of ['footman', 'orc', 'zombie'] as Kind[]) {
    const walk = newWalk(), steady = newWalk();
    let last = 0, snap = 0, off = 0;
    for (let t = 1; t < 160; t++) {
      const prog = t < 60 ? 0 : (t - 60) / 90 % 1, face = t < 66 ? 0 : 1.2, yaw: number[] = [];
      for (const [w, a] of [[steady, 1.2], [walk, face]] as const) {
        for (const b of art.all) b.begin();
        pen.reset();
        art.draw(kind, at.makeRotationY(a), t < 60 ? ANIM.move : ANIM.strike, prog, 0, w, t / 60, 1 / 60, SEED, 1, 0, 0, 1, [], t);
        yaw.push(heading(kind));
      }
      if (t === 66) snap = turn(yaw[1], last);
      if (prog >= .5 && prog <= .6) off = Math.max(off, turn(yaw[0], yaw[1]));
      last = yaw[1];
    }
    assert.ok(snap < .3, `${kind} snaps ${snap}`);
    assert.ok(off < .02, `${kind} strikes ${off} beside the mark`);
  }
});

test('the dead and the orcs keep their own way of moving at speed', () => {
  const stride = (kind: Kind, speed: number) => {
    const walk = newWalk(), top = [0, 0], back = [0, 0], name = actorName(kind, SEED)!;
    for (let t = 1; t < 240; t++) {
      walk.d = t * speed / 60;
      for (const b of art.all) b.begin();
      pen.reset();
      art.draw(kind, at.makeTranslation(0, 0, walk.d), ANIM.move, 0, speed, walk, t / 60, 1 / 60, SEED, 1, 0, 0, 1, [], t);
      if (t > 90) boots(name).forEach((p, i) => { top[i] = Math.max(top[i], p.y); back[i] = Math.min(back[i], p.z - walk.d); });
    }
    return { top: Math.max(...top), uneven: Math.abs(back[0] - back[1]) };
  };
  const dead = stride('zombie' as Kind, 2.04), soldier = stride('footman' as Kind, 1.8), orc = stride('orc' as Kind, 1.8);
  assert.ok(dead.uneven > .03 && soldier.uneven < .02, `the dead run as evenly as a soldier: ${dead.uneven} ${soldier.uneven}`);
  assert.ok(orc.top > soldier.top * 1.1, `an orc throws its heels up ${orc.top} like a soldier ${soldier.top}`);
});

test('arriving by a jump along the time line shows what playing up to there shows', async () => {
  const { D, RAPIER, Simulation, yard } = await import('./people.lab.ts');
  const { newRecording } = await import('../src/game/recording.ts');
  const { Painter } = await import('../src/game/view/painter.ts');
  const scenario = yard([{ t: 0, type: 'footman', count: 3 }, { t: 1, type: 'orc', count: 2 }, { t: 2, type: 'zombie', count: 3 }], { duration: 20 });
  const plan = D('timber', []), sim = new Simulation(RAPIER, plan, scenario, {}), rec = newRecording(1, plan, scenario) as unknown as Record<string, unknown[]>;
  for (let i = 0; i < 420; i++) sim.step();
  const out = sim.drain() as unknown as Record<string, unknown[]>;
  for (const b of out.bodies as { slot: number }[]) rec.bodies[b.slot] = b;
  for (const k of ['frames', 'events', 'notes', 'aims', 'shots', 'wounds']) if (out[k]) (rec[k] ??= []).push(...out[k]);
  sim.free();
  const screen = () => {
    const painter = new Painter(), people = painter['people'], own = people.draw.bind(people), seen = new Map<unknown, Vector3[]>();
    for (const n in people['actors']) people['actors'][n as 'orc'] = actors[n];
    people.draw = (...a) => { own(...a); const name = actorName(a[0], a[8]); if (name && !people['rehearsing']) seen.set(a[5], boots(name)); };
    return (tick: number) => {
      seen.clear();
      painter.paint({ tick, time: tick / 60, dt: 1 / 60, rec, still: [], ghosts: [], blueprint: plan, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null } as never);
      return [...seen.values()];
    };
  };
  const played = screen(), jumped = screen(), off: number[] = [];
  const want = new Map<number, Vector3[][]>();
  for (let t = 1; t <= 400; t++) { const now = played(t); if (t === 280 || t === 390) want.set(t, now); }
  for (const to of [280, 390]) {
    jumped(1);
    for (let t = to - 30; t <= to; t++) { const now = jumped(t); if (t === to) { assert.equal(now.length, want.get(to)!.length); now.forEach((p, i) => p.forEach((q, j) => off.push(q.distanceTo(want.get(to)![i][j])))); } }
  }
  assert.ok(off.length > 20, `only ${off.length} boots`);
  assert.ok(Math.max(...off) < .03, `a boot is ${Math.max(...off)} away`);
});

test('each boot is heard once when it comes down, and only then', () => {
  const heard = (kind: Kind, speed: number) => {
    let left = 0, n = 0, z = 0;
    slid(kind, 240, (t, w) => { if (t > 60) for (const s of art.noises) { n++; left = Math.max(left, Math.abs(s.z - z)); } art.noises.length = 0; z = w.d = t * speed / 60; at.makeTranslation(0, 0, z); return speed; });
    return { n, left };
  };
  for (const kind of ['footman', 'archer', 'orc', 'zombie'] as Kind[]) for (const speed of [1.1, 2.4]) {
    const { n, left } = heard(kind, speed);
    // Three seconds: people take between one and four steps in each.
    assert.ok(n >= 4 && n <= 12, `${kind} at ${speed} is heard ${n} times`);
    assert.ok(left < .9, `${kind} is heard ${left} m away from the boot`);
  }
  assert.ok(heard('footman', 0).n <= 2, 'standing, they settle on their feet once and are quiet');
});

test('whoever walks up to a log on the ground lifts hip and knee over it, without a jerk', () => {
  const log = { x: 0, y: .15, z: 2, ax: 1, ay: 0, az: 0, nx: 0, nz: -1, half: 1.5, r: .15 }, walk = newWalk(); Object.assign(art, { logs: { n: 1, list: [log], tick: 0, slots: [], bodies: 0 } });
  let deep = 0, high = 0, jerk = 0; const last: Vector3[] = [], before: Vector3[] = [];
  try {
    for (let t = 0; t < 220; t++) {
      walk.d = t * 1.1 / 60; at.makeTranslation(0, 0, walk.d); for (const b of art.all) b.begin(); pen.reset(); art.draw('footman', at, ANIM.move, 0, 1.1, walk, t / 60, 1 / 60, SEED, 1, 0, 0, 1, [], t);
      for (const [i, bone] of [14, 15].entries()) {
        const boot = slot('footman', bone), sole = new Vector3(0, 0, 0).applyMatrix4(boot);
        for (const p of soles('footman').slice(0, 400)) { deep = Math.max(deep, .15 - Math.hypot(p.y - .15, p.z - 2)); high = Math.max(high, p.y); }
        const v = last[i]?.clone().sub(sole); if (v && before[i] && t > 40) jerk = Math.max(jerk, v.distanceTo(before[i])); if (v) before[i] = v; last[i] = sole;
      }
    }
  } finally { Object.assign(art, { logs: undefined }); }
  assert.ok(deep < .05, `a boot goes ${deep} m into the log`); assert.ok(high > .33, `the boots only rise ${high} m`); assert.ok(jerk < .09, `${jerk} m from one tick to the next`);
});

test('the look survives recorded gait, detached parts and growing a full pose texture', () => {
  const actor = actors.guard, at = new Matrix4();
  actor.begin();
  try {
    for (let i = 0; i < 35; i++) {
      assert.ok(actor.start('guard', undefined, i % 12));
      actor.shut(at.makeTranslation(i, 0, 0));
      actor.set(27, at, 0);
      actor.bone(0, at);
    }
    const { data, width } = actor['poses'].value.image;
    assert.ok(width > 28 * 4);
    for (let i = 0; i < 35; i++) {
      assert.equal(data![(width * (i + 1) - 4) * 4], i % 12);
      const last = new Matrix4().fromArray(data as Float32Array, i * width * 4 + 27 * 16);
      assert.deepEqual(last.elements, at.makeTranslation(i, 0, 0).multiply(actor['binds'][0]).elements.map(Math.fround));
    }
  } finally { actor.begin(); }
});
