import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { pen } from '../src/game/view/batch.ts';
import { actorName } from '../src/game/view/cast.ts';
import { PeopleArt, newWalk, GP, GW, GY, LE, RE, SR, SYY, SZ } from '../src/game/view/people.ts';
import { stepOf } from '../src/game/view/gait.ts';
import { LOCK, LOCKED } from '../src/sim/shields.ts';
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
const art = new PeopleArt(), actors = art['actors'];
type Kind = Parameters<PeopleArt['draw']>[0];
const SEEDS = [.07, .23, .41, .58, .76, .91], DEG = 180 / Math.PI;
for (const name of new Set((['footman', 'orc', 'zombie'] as Kind[]).flatMap(k => SEEDS.map(s => actorName(k, s)!))) as Set<keyof typeof actors>) await actors[name]['load'](name as string);

/** One person going straight on. Per tick: the chest's lean and turn against the hips, where the wrists and boots are, and the ground a standing boot slid. */
function go(kind: Kind, seed: number, ticks: number, pace: (t: number) => number) {
  const walk = newWalk(), at = new Matrix4(), actor = actors[actorName(kind, seed)!], out = [];
  let z = 0, last: number[][] | undefined;
  const { position, _bones: b, _blend: w } = actor.mesh.geometry.attributes, soles = Array.from({ length: position.count }, (_, i) => i).filter(i => position.getY(i) < .03);
  for (let t = 1; t < ticks; t++) {
    const speed = pace(t); walk.d = z += speed / 60;
    for (const x of art.all) x.begin();
    pen.reset();
    art.draw(kind, at.makeTranslation(0, 0, z), ANIM.move, 0, speed, walk, t / 60, 1 / 60, seed, 1, 0, 0, 1, [], t);
    const poses = Array.from({ length: 28 }, (_, i) => new Matrix4().fromArray(actor['poses'].value.image.data as Float32Array, i * 16));
    const turn = (i: number) => poses[i].clone().multiply(actor['binds'][i].clone().invert()), chest = turn(0).elements, hip = [4, 8].map(i => new Vector3().setFromMatrixPosition(turn(i))), arm = (i: number) => { const e = turn(i).elements; return Math.atan2(-e[6], e[5]) * DEG; };
    const boots: number[][] = [];
    for (const i of soles) {
      const p = new Vector3(), v = new Vector3();
      for (let k = 0; k < 4; k++) if (w.getComponent(i, k)) p.addScaledVector(v.fromBufferAttribute(position as never, i).applyMatrix4(poses[b.getComponent(i, k)]), w.getComponent(i, k));
      boots.push([p.x, p.y, p.z, position.getX(i)]);
    }
    // the least any part of the lower boot moved while it was on the ground
    const slip = [-1, 1].map(s => Math.min(...boots.map((p, i) => { const q = last?.[i]; return q && p[3] * s > 0 && p[1] < .012 && q[1] < .012 ? Math.hypot(p[0] - q[0], p[2] - q[2]) : Infinity; }))).reduce((n, x) => n + (x < 1 ? x : 0), 0);
    const mid = (s: number, k: number) => { const own = boots.filter(p => p[3] * s > 0); return own.reduce((n, p) => n + p[k], 0) / own.length; };
    last = boots;
    out.push({ lean: Math.asin(chest[6] / Math.hypot(chest[4], chest[5], chest[6])) * DEG, twist: (Math.atan2(chest[8], chest[10]) - Math.atan2(hip[0].z - hip[1].z, hip[1].x - hip[0].x)) * DEG, arms: [arm(2), arm(6)], nods: arm(1) - arm(0), slip,
      apart: Math.abs(mid(-1, 0) - mid(1, 0)), ahead: Math.max(mid(-1, 2), mid(1, 2)) - z, hips: (hip[0].y + hip[1].y) / 2 });
  }
  return out;
}
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length, wide = (v: number[]) => Math.max(...v) - Math.min(...v);

test('footmen lean into a run, wind their shoulders against their hips, and no two alike', () => {
  const men = SEEDS.map(s => go('footman' as Kind, s, 200, () => 2.2).slice(90)), leans = men.map(m => mean(m.map(x => x.lean))), winds = men.map(m => wide(m.map(x => x.twist)));
  assert.ok(Math.min(...leans) > 7.5, `lean ${leans}`); assert.ok(wide(leans) > 2, `all lean alike ${leans}`);
  assert.ok(Math.min(...winds) > 20, `shoulders wind ${winds}`); assert.ok(wide(winds) > 3, `all wind alike ${winds}`);
});

test('the shield of a running footman sinks and swings with every step', () => {
  for (const seed of SEEDS) {
    const walk = newWalk(), high: number[] = [], out: number[] = [];
    for (let t = 1; t < 160; t++) {
      walk.d = t * 2.2 / 60; for (const x of art.all) x.begin(); pen.reset();
      art.draw('footman' as Kind, new Matrix4().makeTranslation(0, 0, walk.d), ANIM.move, 0, 2.2, walk, t / 60, 1 / 60, seed, 1, 0, 0, 1, [], t);
      if (t > 90) { high.push(walk.pose[SYY]); out.push(walk.pose[SZ]); }
    }
    assert.ok(wide(high) > .04 && wide(out) > .07, `${seed}: ${wide(high)} up and down, ${wide(out)} to and fro`);
  }
});

test('runners stand tall over the pushing leg, the sword arm swings, and the axe rises and sinks with every step', () => {
  const men = SEEDS.map(s => go('footman' as Kind, s, 200, () => 2.2).slice(90)), hips = mean(men.map(m => mean(m.map(x => x.hips)))), arms = mean(men.map(m => wide(m.map(x => x.arms[0]))));
  const orcs = SEEDS.map(s => go('orc' as Kind, s, 200, () => 2.4).slice(90)), low = mean(orcs.map(m => mean(m.map(x => x.hips))));
  const walk = newWalk(), high: number[] = [];
  for (let t = 1; t < 160; t++) {
    walk.d = t * 2.4 / 60; for (const x of art.all) x.begin(); pen.reset();
    art.draw('orc' as Kind, new Matrix4().makeTranslation(0, 0, walk.d), ANIM.move, 0, 2.4, walk, t / 60, 1 / 60, .41, 1, 0, 0, 1, [], t);
    if (t > 90) high.push(walk.pose[GY]);
  }
  assert.ok(hips > .815 && low > .765, `hips of footmen at ${hips}, of orcs at ${low}`);
  if (process.env.SHOW) console.log(arms); assert.ok(arms > 38, `the sword arm swings ${arms}`);
  assert.ok(wide(high) > .06, `the axe goes up and down ${wide(high)}`);
  // With a ladder on the shoulder they once took steps so short that their legs seemed to spin.
  assert.ok(stepOf(.5, 'ladder') >= stepOf(.5));
});

test('an axeman’s axe sways with his steps, a dead forearm dangles after its elbow, and a shield turns with the shoulder', () => {
  const moves = (kind: Kind, slot: number, pace: number, seed: number) => {
    const walk = newWalk(), v: number[] = [];
    for (let t = 1; t < 160; t++) {
      walk.d = t * pace / 60; for (const x of art.all) x.begin(); pen.reset();
      art.draw(kind, new Matrix4().makeTranslation(0, 0, walk.d), ANIM.move, 0, pace, walk, t / 60, 1 / 60, seed, 1, 0, 0, 1, [], t);
      if (t > 90) v.push(walk.pose[slot]);
    }
    return wide(v);
  };
  for (const seed of SEEDS) {
    const axe = [GY, GW].map(k => moves('axeman' as Kind, k, 2.1, seed)), arm = moves('zombie' as Kind, seed * 997 % 1 > .5 ? LE : RE, 2.5, seed), board = moves('footman' as Kind, SR, 2.2, seed);
    if (process.env.SHOW) console.log(axe, arm, board);
    assert.ok(axe[0] > .05 && axe[1] > .2, `${seed}: the axe moves by ${axe}`); assert.ok(arm > .3, `${seed}: the forearm by ${arm}`); assert.ok(board > .25, `${seed}: the shield by ${board}`);
  }
  const club = moves('troll' as Kind, GP, 2.4, .41); assert.ok(club > .3, `a troll's club swings by ${club}`);
});

test('an orc charges bent low on wide feet', () => {
  const orc = go('orc' as Kind, .41, 200, () => 2.4).slice(90), man = go('footman' as Kind, .41, 200, () => 2.4).slice(90);
  assert.ok(mean(orc.map(x => x.lean)) > mean(man.map(x => x.lean)) + 10, `leans ${mean(orc.map(x => x.lean))} beside ${mean(man.map(x => x.lean))}`);
  assert.ok(mean(orc.map(x => x.apart)) > mean(man.map(x => x.apart)) + .08, `feet ${mean(orc.map(x => x.apart))} apart beside ${mean(man.map(x => x.apart))}`);
});

test('the arms of the dead hang and reach each in their own way', () => {
  const arms = SEEDS.map(s => { const m = go('zombie' as Kind, s, 200, () => 2.5).slice(90); return [0, 1].map(i => mean(m.map(x => x.arms[i]))); }), all = arms.flat(), m = mean(all);
  const spread = Math.sqrt(mean(all.map(x => (x - m) ** 2)));
  assert.ok(spread > 15, `arms within ${spread} degrees`); assert.ok(mean(arms.map(a => Math.abs(a[0] - a[1]))) > 20, `both arms alike ${arms}`);
});

test('every one of the dead stoops, and one arm at least does not swing like a runner’s', () => {
  for (const seed of SEEDS) {
    const m = go('zombie' as Kind, seed, 200, () => 2.5).slice(90), lean = mean(m.map(x => x.lean)), still = Math.min(...[0, 1].map(i => wide(m.map(x => x.arms[i]))));
    assert.ok(lean > 18, `${seed} goes upright, ${lean} degrees`); assert.ok(still < 48, `${seed} pumps both arms, ${still} degrees`);
  }
});

test('the heads of the dead drop loosely after every step', () => {
  const nods = SEEDS.map(s => wide(go('zombie' as Kind, s, 200, () => 1.6).slice(90).map(x => x.nods)));
  assert.ok(Math.min(...nods) > 32, `the heads nod ${nods.map(n => n.toFixed(0))} degrees`);
});

/** Set off, run, and pull up hard, late ticks after the usual moment so that the stop meets the stride in different places. */
const stop = (kind: Kind, seed: number, late: number) => go(kind, seed, 200 + late, t => t < 30 ? 0 : t < 130 + late ? Math.min(2.2, (t - 30) * .15) : Math.max(0, 2.2 - (t - 130 - late) * .1));

test('setting off and pulling up do not skate', () => {
  for (const kind of ['footman', 'orc', 'zombie'] as Kind[]) {
    const slip = mean(SEEDS.slice(0, 3).map(s => stop(kind, s, 0).slice(20).reduce((n, x) => n + x.slip, 0)));
    assert.ok(slip < .33, `${kind} skates ${slip}`);
  }
});

test('whoever pulls up puts a boot out ahead and sinks onto it', () => {
  const ways = SEEDS.flatMap(s => [0, 6, 12, 18, 24].map(late => stop('footman' as Kind, s, late).slice(131 + late, 158 + late)));
  const ahead = mean(ways.map(w => Math.max(...w.map(x => x.ahead)))), hips = mean(ways.map(w => Math.min(...w.map(x => x.hips))));
  assert.ok(ahead > .3, `boot only ${ahead} ahead`);
  assert.ok(hips < .76, `hips stay at ${hips}`);
});

test('a man running round a bend banks into it', () => {
  const lean = (way: number) => {
    const walk = newWalk(), at = new Matrix4(), actor = actors[actorName('footman' as Kind, .41)!], R = 5, tilt = new Float32Array([2.2 * .042, -way * .09, 0]); // as momentum() tells it
    let sum = 0;
    for (let t = 1; t < 160; t++) {
      const a = t * 2.2 / 60 / R; walk.d = a * R;
      for (const x of art.all) x.begin();
      pen.reset();
      at.makeRotationY(way * a).setPosition(way * R * (1 - Math.cos(a)), 0, R * Math.sin(a));
      art.draw('footman' as Kind, at, ANIM.move, 0, 2.2, walk, t / 60, 1 / 60, .41, 1, 0, 0, 1, [], t, tilt);
      const chest = new Matrix4().fromArray(actor['poses'].value.image.data as Float32Array, 0).multiply(actor['binds'][0].clone().invert()).premultiply(at.clone().invert()).elements;
      if (t > 90) sum += Math.atan2(chest[4], chest[5]) * DEG / 69;
    }
    return sum;
  };
  const bank = (lean(1) - lean(-1)) / 2;
  assert.ok(bank > 8, `leans only ${bank} degrees into the bend`);
});

test('at a run a sword points at the ground ahead, a charging orc stops against a boot, and the dead take their time', () => {
  const walk = newWalk(), m = new Matrix4(), dips: number[] = [];
  for (let t = 1; t < 140; t++) {
    walk.d = t * 2.2 / 60;
    for (const x of art.all) x.begin();
    pen.reset();
    art.draw('footman' as Kind, new Matrix4().makeTranslation(0, 0, walk.d), ANIM.move, 0, 2.2, walk, t / 60, 1 / 60, .41, 1, 0, 0, 1, [], t);
    if (t > 90) { art['b'].sword.mesh.getMatrixAt(0, m); dips.push(new Vector3(0, 0, 1).applyMatrix4(m).y - new Vector3().setFromMatrixPosition(m).y); }
  }
  assert.ok(Math.max(...dips) < 0, `the blade rises by ${Math.max(...dips)}`);
  const ways = SEEDS.flatMap(s => [0, 6, 12, 18, 24].map(late => { const run = stop('orc' as Kind, s, late); return mean(run.slice(100, 130).map(x => x.hips)) - Math.min(...run.slice(131 + late, 158 + late).map(x => x.hips)); }));
  assert.ok(mean(ways) > .025, `sinks only ${mean(ways)} into the stop`);
  // How often the hips of the dead rise and fall beside those of a soldier, over the same ground.
  const beats = (kind: Kind) => mean(SEEDS.map(s => { let n = 0, last = 0; const walk = newWalk(); for (let t = 1; t < 240; t++) { walk.d = t * 2.2 / 60; for (const x of art.all) x.begin(); pen.reset(); art.draw(kind, new Matrix4().makeTranslation(0, 0, walk.d), ANIM.move, 0, 2.2, walk, t / 60, 1 / 60, s, 1, 0, 0, 1, [], t); if (t === 60) last = walk.phase; if (t === 239) n = walk.phase - last; } return n; }));
  const dead = beats('zombie' as Kind), man = beats('footman' as Kind);
  assert.ok(dead < man * .85, `strides ${dead} beside ${man}`);
});

test('an arm comes to rest with the legs when someone stops, without a snap', () => {
  for (const s of SEEDS) {
    const arms = go('footman' as Kind, s, 200, t => t < 100 ? 2.2 : 0).slice(98).map(x => x.arms[0]);
    const jerk = Math.max(...arms.slice(2).map((a, i) => Math.abs(a - 2 * arms[i + 1] + arms[i])));
    assert.ok(jerk < 6, `the arm jerks by ${jerk} degrees`);
  }
});

test('one of the dead goes almost upright, another bent double, and they limp more than they bounce', () => {
  const dead = [.05, .13, .29, .41, .57, .68, .83, .95].map(x => go('zombie' as Kind, x, 260, () => 2.04).slice(90)), leans = dead.map(m => mean(m.map(x => x.lean)));
  // What both steps of a stride have in common is a bounce, where they differ is a limp.
  const parts = dead.map(m => {
    const h = m.map(x => x.hips), off = (T: number) => mean(h.slice(0, 80).map((x, i) => Math.abs(x - h[i + T]))); let T = 30; for (let n = 30; n < 88; n++) if (off(n) < off(T)) T = n;
    const half = T >> 1, pair = h.slice(0, T).map((x, i) => [x + h[i + half], x - h[i + half]]); return [wide(pair.map(x => x[0])) / 2, wide(pair.map(x => x[1])) / 2];
  }), bounce = mean(parts.map(x => x[0])), limp = mean(parts.map(x => x[1]));
  assert.ok(wide(leans) > 15, `leans ${leans}`); assert.ok(limp > .12 && bounce < .07 && limp > 2 * bounce, `limps ${limp} and bounces ${bounce}`);
});
test('shields locked together stay edge to edge while the bearers walk: the board does not turn with the chest', () => {
  for (const lock of ['front', 'left', 'right'] as const) {
    const walk = newWalk(), put = art['put'], yaws: number[] = []; let board: Matrix4 | undefined; art['put'] = function (this: PeopleArt, ...x: Parameters<typeof put>) { if (x[0] === 'tower') board = x[1].clone(); put.apply(this, x); };
    for (let t = 0; t < 240; t++) { walk.d += 1.2 / 60; for (const x of art.all) x.begin(); art.draw('shield' as Kind, new Matrix4().makeTranslation(0, 0, walk.d), ANIM.wall, LOCK[lock], 1.2, walk, t / 60, 1 / 60, .41, 1, 0, 0, 1, [], t); if (t > 120) yaws.push(Math.atan2(board!.elements[8], board!.elements[10])); }
    art['put'] = put;
    assert.ok(Math.max(...yaws) - Math.min(...yaws) < .03 && Math.abs(yaws[0] - LOCKED[lock][3]) < .03, `${lock}: turned from ${Math.min(...yaws).toFixed(2)} to ${Math.max(...yaws).toFixed(2)}, its place is ${LOCKED[lock][3].toFixed(2)}`);
  }
});
test('after a jump in the film the board is where the new moment has it, and not still on its way out of the block', async () => {
  const name = actorName('shield', .41)! as keyof typeof actors; await actors[name]['load'](name as string);
  const put = art['put'], at = (jump: boolean) => {
    const walk = newWalk(); let board = new Matrix4(); art['put'] = function (this: PeopleArt, ...x: Parameters<typeof put>) { if (x[0] === 'tower') board = x[1].clone(); put.apply(this, x); };
    const draw = (t: number, code: number, prog: number) => { for (const x of art.all) x.begin(); art.draw('shield' as Kind, new Matrix4(), code, prog, 0, walk, t / 60, 1 / 60, .41, 1, 0, 0, 1, [], t); };
    if (jump) { for (let t = 0; t < 60; t++) draw(t, ANIM.wall, LOCK.left); walk.fresh = true; art.rehearsing = true; for (let t = 880; t < 900; t++) draw(t, ANIM.move, 0); art.rehearsing = false; }
    draw(900, ANIM.move, 0); art['put'] = put; return new Vector3().setFromMatrixPosition(board);
  };
  assert.ok(at(true).distanceTo(at(false)) < .02, `${at(true).distanceTo(at(false)).toFixed(2)} m off`);
});
