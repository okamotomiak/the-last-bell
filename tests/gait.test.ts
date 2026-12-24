import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { pen } from '../src/game/view/batch.ts';
import { loader } from '../src/game/view/gltf.ts';
import { choose, hold, newFoot, newLeg, newShares, own, refine, RIDERS, strideOf } from '../src/game/view/gait.ts';
import { PeopleArt, newWalk } from '../src/game/view/people.ts';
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
const art = new PeopleArt();
const actors = art['actors'];
const people = [['villager', 0], ['goodwife', 1.2 / 997]] as const;
for (const [name] of people) await actors[name]['load'](name);

const V = new Vector3(), M = new Matrix4();
/** Boots stand still in the world, so whoever walks has to get somewhere. The skin is then measured from where they are. */
let here = 0;
const at = (walk: ReturnType<typeof newWalk>, turn = new Matrix4()) => turn.setPosition(0, 0, here = walk.d);
function draw(seed: number, code: number, prog: number, speed: number, walk = newWalk(), dt = 1 / 60, classic = false) {
  for (const b of art.all) b.begin();
  pen.reset();
  art.recorded = !classic;
  art.draw('villager', at(walk), code, prog, speed, walk, 0, dt, seed, 1, 0, 0, 1);
}
const slot = (name: 'villager' | 'goodwife', i: number) => M.fromArray(actors[name]['poses'].value.image.data as Float32Array, i * 16).clone();
function skin(name: 'villager' | 'goodwife', keep?: (y: number) => boolean, world = false) {
  const { position, _bones: b, _blend: w } = actors[name].mesh.geometry.attributes, out: Vector3[] = [];
  const poses = Array.from({ length: 28 }, (_, i) => slot(name, i));
  for (let i = 0; i < position.count; i++) {
    if (keep && !keep(position.getY(i))) continue;
    const p = new Vector3();
    for (let k = 0; k < 4; k++) if (w.getComponent(i, k)) p.addScaledVector(V.fromBufferAttribute(position as never, i).applyMatrix4(poses[b.getComponent(i, k)]), w.getComponent(i, k));
    if (!world) p.z -= here;
    out.push(p);
  }
  return out;
}

test('the finer skeleton leaves every other villager pose where it was', () => {
  for (const [name, seed] of people) {
    assert.ok(actors[name].fine, name);
    const { _bones: b, _blend: w, position } = actors[name].mesh.geometry.attributes;
    for (const code of [ANIM.move, ANIM.work, ANIM.carry, ANIM.water, ANIM.cower]) {
      draw(seed, code, .4, 0);
      // Every added joint must match the joint it was split from, so folding them back changes nothing.
      const poses = Array.from({ length: 28 }, (_, i) => slot(name, i));
      const from = (i: number) => i >= 18 && i <= 23 ? 0 : i === 24 ? 3 : i === 25 ? 7 : i === 26 ? 14 : i === 27 ? 15 : i;
      poses.forEach((m, i) => m.elements.forEach((e, k) => assert.ok(Math.abs(e - poses[from(i)].elements[k]) < 1e-6, `${name} pose ${code} joint ${i}`)));
    }
    for (let i = 0; i < position.count; i++) {
      const sum = Math.round(255 * (w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)));
      assert.equal(sum, 255);
      for (let k = 0; k < 4; k++) assert.ok(b.getComponent(i, k) < 28);
    }
  }
});

/** Middle of the skin each joint moves, in the model's own space. */
const middle = Object.fromEntries(people.map(([name]) => {
  const { position, _bones: b, _blend: w } = actors[name].mesh.geometry.attributes, sum = Array.from({ length: 28 }, () => new Vector3()), n = Array(28).fill(0);
  for (let i = 0; i < position.count; i++) for (let k = 0; k < 4; k++) {
    const j = b.getComponent(i, k), f = w.getComponent(i, k);
    sum[j].addScaledVector(V.fromBufferAttribute(position as never, i), f); n[j] += f;
  }
  return [name, sum.map((v, j) => n[j] > 1 ? v.divideScalar(n[j]) : undefined)];
}));
function walkOut(name: 'villager' | 'goodwife', seed: number, pace: (t: number) => number, ticks: number, classic = false) {
  const walk = newWalk(), frames: Vector3[][] = [], joints: Vector3[][] = [];
  let z = 0;
  for (let t = 0; t < ticks; t++) {
    const speed = pace(t);
    z += speed / 60;
    walk.d = z;
    draw(seed, ANIM.move, 0, speed, walk, 1 / 60, classic);
    frames.push(skin(name, y => y < .03, true));
    joints.push(middle[name].flatMap((c, i) => c ? [c.clone().applyMatrix4(slot(name, i))] : []));
  }
  return { frames, joints };
}
/** Ground covered by the sole point nearest the floor, while it stays there. */
function slide(frames: Vector3[][]) {
  let slid = 0, down = 0, low = 0;
  for (let t = 1; t < frames.length; t++) {
    let best = Infinity;
    frames[t].forEach((p, i) => {
      const q = frames[t - 1][i];
      low = Math.min(low, p.y);
      if (p.y < .02 && q.y < .02) best = Math.min(best, Math.hypot(p.x - q.x, p.z - q.z));
    });
    if (best < Infinity) { slid += best; down++; }
  }
  return { perTick: slid / down, low, down: down / frames.length };
}

test('planted boots hold their ground at every pace, without sinking', () => {
  for (const [name, seed] of people) for (const speed of [.8, 1.27, 1.7, 2.1, 2.48]) {
    const now = slide(walkOut(name, seed, () => speed, 120).frames), old = slide(walkOut(name, seed, () => speed, 120, true).frames);
    console.log(name, speed, 'cm of slip per second of contact: recorded', (now.perTick * 6000).toFixed(1), 'classic', (old.perTick * 6000).toFixed(1), 'lowest', (now.low * 100).toFixed(1), (old.low * 100).toFixed(1), 'down', now.down.toFixed(2));
    assert.ok(now.perTick * 6000 < 20, `${name} at ${speed} slides`);
    assert.ok(now.low > -.03, `${name} at ${speed} sinks ${now.low}`);
  }
});

test('setting off, changing pace and stopping never jolt a joint', () => {
  const pace = (t: number) => t < 20 ? 0 : t < 100 ? Math.min(1.3, (t - 20) * .11) : t < 180 ? Math.min(2.4, 1.3 + (t - 100) * .05) : Math.max(0, 2.4 - (t - 180) * .2);
  const jolt = (joints: Vector3[][]) => {
    let worst = 0, when = '';
    for (let t = 2; t < joints.length; t++) joints[t].forEach((p, i) => {
      const d = V.copy(p).addScaledVector(joints[t - 1][i], -2).add(joints[t - 2][i]).length();
      if (d > worst) { worst = d; when = `part ${i} tick ${t}`; }
    });
    return { worst, when };
  };
  for (const [name, seed] of people) {
    const now = jolt(walkOut(name, seed, pace, 230).joints), old = jolt(walkOut(name, seed, pace, 230, true).joints), even = jolt(walkOut(name, seed, () => 2.4, 120).joints);
    console.log(name, 'worst jolt cm: recorded', (now.worst * 100).toFixed(1), now.when, 'classic', (old.worst * 100).toFixed(1), old.when, 'steady jog', (even.worst * 100).toFixed(1), even.when);
    assert.ok(now.worst < .05, `${name} ${now.worst} ${now.when}`);
  }
});

test('splitting a joint never changes its share of any corner', async () => {
  for (const [name] of people) {
    const { scene } = await loader.loadAsync('/actors/' + name + '.glb');
    const part = scene.children[0] as import('three').Mesh, before = part.geometry.attributes, g = part.geometry.clone();
    refine(g, part.userData.inverseBind.map((m: number[]) => new Matrix4().fromArray(m)));
    const home = (j: number) => +(Object.keys(RIDERS).find(k => RIDERS[+k].includes(j)) ?? j);
    for (let i = 0; i < before.position.count; i++) {
      const share = Array(28).fill(0);
      for (let k = 0; k < 4; k++) {
        share[before._bones.getComponent(i, k)] += before._blend.getComponent(i, k);
        share[home(g.attributes._bones.getComponent(i, k))] -= g.attributes._blend.getComponent(i, k);
      }
      assert.ok(Math.max(...share.map(Math.abs)) < .009, `${name} corner ${i}`);
    }
  }
});

const biggest = (a: Vector3[], b: Vector3[]) => a.reduce((n, p, i) => Math.max(n, p.distanceTo(b[i])), 0);
test('a replay runs backwards as smoothly as forwards', () => {
  for (const [name, seed] of people) for (const back of [false, true]) {
    const walk = newWalk();
    let last: Vector3[] | undefined, worst = 0;
    walk.d = 60;
    for (let t = 0; t < 90; t++) {
      const speed = 1.3 + .06 * Math.sin(t * .7);
      walk.d += speed / 60 * (back ? -1 : 1);
      if (back) walk.fresh = true; // what the painter does when time runs back
      draw(seed, ANIM.move, 0, speed, walk);
      const now = skin(name, y => y < .3);
      if (last && t > 5) worst = Math.max(worst, biggest(now, last));
      last = now;
    }
    assert.ok(worst < .11, `${name} ${back ? 'back' : 'on'} ${worst}`);
  }
});

test('neighbours stay out of step even when their model arrives after they are first drawn', () => {
  const phases = [0, 4 / 997, 8 / 997].map(seed => {
    const walk = newWalk(), actor = actors.villager, binds = actor['binds'];
    actor['binds'] = [];
    for (let t = 0; t < 20; t++) draw(seed, ANIM.move, 0, 0, walk);
    actor['binds'] = binds;
    for (let t = 0; t < 60; t++) { walk.d += 1.3 / 60; draw(seed, ANIM.move, 0, 1.3, walk); }
    return walk.phase;
  });
  assert.ok(Math.abs(phases[0] - phases[1]) > .01 && Math.abs(phases[1] - phases[2]) > .01, String(phases));
});

test('putting a load down and walking on keeps the same foot forward and both boots out of the ground', () => {
  for (const [name, seed] of people) for (let start = 0; start < 1.4; start += .17) {
    const walk = newWalk();
    let last: Vector3[] | undefined, worst = 0, low = 0;
    walk.d = start;
    for (let t = 0; t < 80; t++) {
      walk.d += 1.6 / 60;
      draw(seed, t < 40 ? ANIM.carry : ANIM.move, 0, 1.6, walk);
      const now = skin(name, y => y < .2);
      if (last && t >= 38) { worst = Math.max(worst, biggest(now, last)); low = Math.min(low, ...now.map(p => p.y)); }
      last = now;
    }
    assert.ok(low > -.03, `${name} from ${start} sinks ${low}`);
    assert.ok(worst < .16, `${name} from ${start} jumps ${worst}`);
  }
});

/** Largest step of any skin point between two frames of a walk drawn by hand. */
function course(name: 'villager' | 'goodwife', seed: number, classic: boolean, frames: number, frame: (t: number, walk: ReturnType<typeof newWalk>) => Parameters<PeopleArt['draw']>, from: number) {
  const walk = newWalk();
  let last: Vector3[] | undefined, worst = 0;
  for (let t = 0; t < frames; t++) {
    for (const b of art.all) b.begin();
    pen.reset();
    art.recorded = !classic;
    art.draw(...frame(t, walk));
    const now = skin(name);
    if (last && t >= from) worst = Math.max(worst, biggest(now, last));
    last = now;
  }
  return worst;
}

test('a walker who is knocked over goes down without a jump', () => {
  for (const [name, seed] of people) for (const way of [-1, 1]) {
    const fall = (classic: boolean) => course(name, seed, classic, 110, (t, walk) => {
      const tip = Math.min(1.5, Math.max(0, t - 40) * .035) * way, upright = Math.cos(tip);
      if (t < 40) walk.d += 1.6 / 60;
      return ['villager', at(walk, new Matrix4().makeRotationX(tip)), ANIM.move, 0, t < 40 ? 1.6 : 0, walk, 0, 1 / 60, seed, 1, Math.min(1, Math.max(0, (.85 - upright) / .35)), 0, 1];
    }, 40);
    const now = fall(false), old = fall(true);
    assert.ok(now < Math.max(.1, old * 1.35), `${name} ${way} ${now} against ${old}`);
  }
});

test('the legs settle gently on falling over or arriving at work, wherever in the stride it happens', () => {
  for (const [name, seed] of people) for (const falls of [true, false]) for (let k = 0; k < 8; k++) {
    const walk = newWalk();
    walk.d = k * .25;
    let last: Vector3[] | undefined, worst = 0;
    for (let t = 0; t < 70; t++) {
      const tip = falls ? Math.min(1.5, Math.max(0, t - 40) * .035) : 0;
      if (t < 40) walk.d += 2.4 / 60;
      for (const b of art.all) b.begin();
      pen.reset();
      art.recorded = true;
      art.draw('villager', at(walk, new Matrix4().makeRotationX(tip)), t < 40 || falls ? ANIM.move : ANIM.work, 0, t < 40 ? 2.4 : 0, walk, 0, 1 / 60, seed, 1,
        Math.min(1, Math.max(0, (.85 - Math.cos(tip)) / .35)), 0, 1);
      const now = skin(name, y => y < .06);
      if (last && t >= 40) worst = Math.max(worst, biggest(now, last));
      last = now;
    }
    // Boots cover up to 12 cm a frame in the jog itself; the steps before this recording jumped up to 16 on reaching work.
    assert.ok(worst < .09, `${name} ${falls ? 'falling' : 'to work'} from ${k}: ${worst}`);
  }
});

test('leaning into a turn does not jerk the head, though the lean is only known every third tick', () => {
  for (const [name, seed] of people) {
    const lean = new Float32Array(3), heads: Vector3[] = [], walk = newWalk();
    for (let t = 0; t < 120; t++) {
      walk.d += 1.6 / 60;
      if (t % 3 === 0) lean.set([.067, .1 * Math.sin(t * .12), 0]);
      for (const b of art.all) b.begin();
      art.recorded = true;
      art.draw('villager', at(walk), ANIM.move, 0, 1.6, walk, 0, 1 / 60, seed, 1, 0, 0, 1, [], t, lean);
      heads.push(middle[name][1]!.clone().applyMatrix4(slot(name, 1)));
    }
    let jerk = 0;
    for (let t = 60; t < 120; t++) jerk = Math.max(jerk, heads[t].clone().addScaledVector(heads[t - 1], -2).add(heads[t - 2]).length());
    assert.ok(jerk < .008, `${name} ${jerk}`);
  }
});

test('setting off keeps a boot on the ground, and a replay runs back through a hard stop', () => {
  for (const [name, seed] of people) {
    const walk = newWalk();
    let gap = 0;
    for (let t = 0; t < 90; t++) {
      const speed = Math.min(1.3, Math.max(0, t - 10) * .09);
      walk.d += speed / 60;
      draw(seed, ANIM.move, 0, speed, walk);
      gap = Math.max(gap, Math.min(...skin(name, y => y < .06).map(p => p.y)));
    }
    assert.ok(gap < .012, `${name} hops ${gap}`);
    const pace = (t: number) => t < 60 ? 2.3 : Math.max(0, 2.3 - (t - 60) * .2);
    const back = (classic: boolean) => course(name, seed, classic, 100, (i, w) => {
      const speed = pace(99 - i);
      w.d = i ? w.d - speed / 60 : 50; w.fresh = true;
      return ['villager', at(w), ANIM.move, 0, speed, w, 0, 1 / 60, seed, 1, 0, 0, 1];
    }, 2);
    const now = back(false), old = back(true);
    // The ordinary steps already pop as they leave a standstill backwards, before the recording has any real weight.
    // A boot whips through by 13 cm a frame in the villagers' own run, more while the walk still has a share in it.
    assert.ok(now < Math.max(.16, old * 1.1), `${name} back through a stop: ${now} against ${old}`);
  }
});

test('hands go straight to the tool or the load and are there a third of a second in, and a leg wound makes the walk uneven', () => {
  for (const [name, seed] of people) {
    for (const code of [ANIM.work, ANIM.carry, ANIM.water]) {
      const gap = (recorded: boolean, ticks = 20) => {
        const walk = newWalk();
        for (let t = 0; t < 60; t++) { walk.d += 2.3 / 60; draw(seed, ANIM.move, 0, 2.3, walk, 1 / 60, !recorded); }
        for (let t = 0; t < ticks; t++) draw(seed, code, .1, 0, walk, 1 / 60, !recorded);
        // Palms relative to the chest they hang from: the trunk may still be easing out of the stride.
        const hand = V.setFromMatrixPosition(slot(name, 10).multiply(actors[name]['binds'][10].clone().invert())).clone();
        hand.z -= here;
        return hand;
      };
      const d = gap(true).distanceTo(gap(false));
      // The load now rides along with the swaying chest, so it is a little off from where the stiff body had it.
      assert.ok(d < .12, `${name} ${code} hand is ${d} m off`);
      // On the way there they lag by less and less.
      for (let t = 1; t < 20; t += 3) { const off = gap(true, t).distanceTo(gap(false, t)); assert.ok(off < 1 - .045 * t, `${name} ${code} hand is ${off} m off after ${t} ticks`); }
    }
    const walk = newWalk();
    for (let t = 0; t < 60; t++) { walk.d += 1.3 / 60; draw(seed, ANIM.move, 0, 1.3, walk); }
    assert.ok(walk.gait > .9);
    const wound = [{ tick: 0, part: 'legL', how: 'arrow', at: 0, sev: .5 }] as never;
    for (let t = 0; t < 40; t++) {
      walk.d += 1.3 / 60;
      for (const b of art.all) b.begin();
      art.draw('villager', at(walk), ANIM.move, 0, 1.3, walk, 0, 1 / 60, seed, 1, 0, 0, 1, wound, 20 + t);
    }
    // The limping recording for a bad left leg has taken over, and it is still a recording.
    assert.ok(walk.gait > .9 && walk.shares[8] > .8, 'the wounded limp');
  }
});

test('a longer stride goes with a quicker one, work keeps its own steps, and loads are walked with', () => {
  const strideAt = (v: number) => { const w = newShares(); choose(w, 1, 'villager', v); return strideOf(w, v); };
  for (let v = .3; v < 2.5; v += .05) assert.ok(strideAt(v + .05) >= strideAt(v) && (v + .05) / strideAt(v + .05) > v / strideAt(v) * .85, String(v));
  const walk = newWalk();
  draw(0, ANIM.work, .3, 1.2, walk);
  assert.equal(walk.gait, 0);
  for (const code of [ANIM.carry, ANIM.water, ANIM.push]) {
    const walk = newWalk();
    draw(0, code, .3, 1.2, walk);
    assert.ok(walk.gait > .9, String(code));
  }
});

test('a boot swept along in a blow is off the ground, whatever the other one does', () => {
  const leg = newLeg(), f = newFoot(), other = newFoot();
  for (let t = 0; t < 12; t++) {
    leg.thigh.makeTranslation(0, .9, t * .06); leg.shin.makeTranslation(0, .5, t * .06); leg.heel.makeTranslation(0, .5, t * .06);
    hold(leg, f, other, 1, 0, 0, 0, 0, t ? 1 : 0, 0, .06, !t);
  }
  assert.ok(f.up > .02, `it is ${f.up} m up`);
});

test('whoever drags a leg has one boot on the ground: the second waits until the first is nearly down', () => {
  own.drag = 1; try {
    const leg = newLeg(), pull = (step: number) => { const f = newFoot(), other = newFoot(); for (let t = 0; t < 2; t++) { leg.heel.makeTranslation(t * .5, .5, 0); hold(leg, f, other, 1, 0, 1, 1, 0, t, 0, 0, !t); other.step = step; } return f.step; };
    assert.equal(pull(.2), 0, 'both are in the air'); assert.ok(pull(.9) > 0, 'and it never comes after');
  } finally { own.drag = 0; }
});
