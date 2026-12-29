import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Line3, Matrix4, Vector3 } from 'three';
import { pen } from '../src/game/view/batch.ts';
import { actorName } from '../src/game/view/cast.ts';
import { newRecording, type Recording } from '../src/game/recording.ts';
import { Painter } from '../src/game/view/painter.ts';
import { Simulation } from '../src/sim/sim.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { D } from './designs.ts';
import { RAPIER } from './lab.ts';
import { Hold } from '../src/game/view/ladder-grips.ts';
import { GX, GY, GZ, PeopleArt, newWalk } from '../src/game/view/people.ts';
import { WorkPose } from '../src/game/view/work.ts';
import { ANIM } from '../src/sim/tune.ts';
import * as aim from '../src/game/view/shooting.ts';
const { ARCHER, LOOSE, ORC, SPAN, shoot, tempo } = aim;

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
for (const kind of ['archer', 'longbow', 'bowman', 'orcbow', 'crossbow', 'villager', 'mason', 'ladder', 'crew'] as Kind[]) { const name = actorName(kind, SEED)!; await actors[name]['load'](name as string); }

const bone = (kind: Kind, i: number) => { const a = actors[actorName(kind, SEED)!]; return new Matrix4().fromArray(a['poses'].value.image.data as Float32Array, i * 16).multiply(a['binds'][i].clone().invert()); };
const palm = (kind: Kind, right: boolean) => new Vector3(0, -.255, 0).applyMatrix4(bone(kind, right ? 3 : 7));
function item(name: string, i = 0) { const b = art['b'][name as 'bow'], m = new Matrix4(); if (b.n <= i) return; b.mesh.getMatrixAt(i, m); return m; }
const on = (m: Matrix4, x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m);
/** The middle of the front of the left boot, as drawn. */
function toe(kind: Kind) {
  const a = actors[actorName(kind, SEED)!], { position, _bones: b, _blend: w } = a.mesh.geometry.attributes, sum = new Vector3(), v = new Vector3(); let n = 0;
  const m = new Matrix4().fromArray(a['poses'].value.image.data as Float32Array, 27 * 16);
  for (let i = 0; i < position.count; i++) for (let k = 0; k < 4; k++) if (b.getComponent(i, k) === 27 && w.getComponent(i, k) > .9) { sum.add(v.fromBufferAttribute(position as never, i).applyMatrix4(m)); n++; }
  assert.ok(n > 5);
  return sum.divideScalar(n);
}
/** Two shots on end, drawn every tick, from a second of standing to a second after. p is undefined while standing. */
function shots(kind: Kind, every: number, see: (p: number | undefined, t: number) => void) {
  const walk = newWalk();
  for (let t = 0; t < 120 + every * 2; t++) {
    const u = t - 60, p = u >= 0 && u < every * 2 ? u % every / every : undefined;
    for (const b of art.all) b.begin(); pen.reset();
    art.draw(kind, new Matrix4(), p === undefined ? ANIM.move : ANIM.shoot, p ?? 0, 0, walk, t / 60, 1 / 60, SEED, 1, 0, 0, 1, [], t + 1);
    if (t > 3) see(p, t);
  }
}
/** The furthest a point goes between two ticks. */
function leaps() { const last: Record<string, Vector3> = {}, far: Record<string, number> = {}; return { far, see(n: string, p?: Vector3) { if (p && last[n]) far[n] = Math.max(far[n] ?? 0, p.distanceTo(last[n])); if (p) last[n] = p; else delete last[n]; } }; }

test('a bow stays in the hand and turns without a snap, and its arrow comes out of the quiver in the fingers', () => {
  for (const [kind, every] of [['archer', 173], ['bowman', 190], ['orcbow', 190]] as [Kind, number][]) {
    const leap = leaps(); let first = 1, last = 0, bend = 0;
    shots(kind, every, p => {
      const bow = item('bow')!, arrow = item('arrow');
      assert.ok(palm(kind, false).distanceTo(on(bow, 0, -.07, 0)) < .02, `${kind} lost the bow at ${p}`);
      leap.see('bow tip', on(bow, 0, .13, .66)); leap.see('left hand', palm(kind, false)); leap.see('right hand', palm(kind, true)); leap.see('arrow', arrow && on(arrow, 0, -.8, 0));
      if (p === undefined) return assert.ok(!arrow);
      assert.equal(!!arrow, p >= .085 && p < .55, `${kind} arrow at ${p}`);
      if (!arrow) return;
      first = Math.min(first, p); last = Math.max(last, p);
      assert.ok(on(arrow, 0, -.8, 0).distanceTo(palm(kind, true)) < .01, `${kind} arrow away from the fingers at ${p}`);
    });
    assert.ok(first < .1 && last > .54);
    for (const [what, d] of Object.entries(leap.far)) assert.ok(d < .19, `${kind} ${what} jumps ${d}`);
  }
});

test('an archer shifts his weight over boots that stay put, bends the bow, and carries the arrow where it can be seen', () => {
  for (const [kind, every] of [['archer', 173], ['orcbow', 190]] as [Kind, number][]) {
    const sole = (i: number) => new Vector3(0, -.333, 0).applyMatrix4(bone(kind, i)), hips: Record<string, number> = {}, first: Vector3[] = [];
    let slid = 0, ahead = 1, rest = 0, bent = 0;
    shots(kind, every, (p, t) => {
      if (p === undefined || t < 60 + every) return;
      const boots = [sole(5), sole(9)], z = new Vector3().setFromMatrixPosition(bone(kind, 4)).add(new Vector3().setFromMatrixPosition(bone(kind, 8))).z / 2;
      if (!first.length) first.push(...boots);
      boots.forEach((b, i) => { slid = Math.max(slid, Math.hypot(b.x - first[i].x, b.z - first[i].z)); });
      for (const [name, at] of [['nock', .235], ['drawn', .52], ['gone', .64]] as const) if (Math.abs(p - at) < .5 / every + 1e-6) hips[name] = z;
      if (p > .175 && p < .235) { const a = item('arrow')!; ahead = Math.min(ahead, on(a, 0, 0, 0).z - on(a, 0, -.8, 0).z); }
      // How far behind the grip the ends of the string are.
      const m = new Matrix4(); art['cord'].mesh.getMatrixAt(0, m);
      const back = Math.max(...[-.5, .5].map(y => on(m, 0, y, 0).applyMatrix4(item('bow')!.invert())).filter(v => Math.abs(v.z) > .3).map(v => v.y));
      if (p < .2) rest = back; else if (p > .5 && p < .54) bent = Math.max(bent, back - rest);
    });
    assert.ok(slid < .015, `${kind} boots slide ${slid}`);
    assert.ok(hips.nock - hips.drawn > .15 && hips.gone - hips.drawn > .07, `${kind} hips ${JSON.stringify(hips)}`);
    assert.ok(ahead > .3, `${kind} holds the point ${ahead} ahead of the hand`);
    assert.ok(bent > (kind === 'archer' ? .16 : .12), `${kind} bends the bow ${bent}`);
  }
});

test('a crossbow is spanned with a boot in the stirrup and both hands on the string, and the bolt comes from the hip', () => {
  const leap = leaps(); let hauled = 0;
  shots('crossbow', 252, p => {
    const stock = item('crossbow')!, bolt = item('quarrel');
    leap.see('stock', on(stock, 0, 0, 0)); leap.see('right hand', palm('crossbow', true)); leap.see('left hand', palm('crossbow', false));
    leap.see('bolt', p !== undefined && p > .55 && bolt ? on(bolt, 0, 0, 0) : undefined);
    if (p === undefined || p < .685 || p > .775) return;
    hauled++;
    const boot = toe('crossbow');
    assert.ok(boot.distanceTo(on(stock, 0, 0, .545)) < .1, `boot is ${boot.distanceTo(on(stock, 0, 0, .545))} from the stirrup at ${p}`);
    for (const right of [true, false]) {
      const hand = palm('crossbow', right); let near = 1;
      // The string is two straight pieces of cord, from either end of the steel to the nut.
      for (let i = 0; i < art['cord'].n; i++) { const m = new Matrix4(); art['cord'].mesh.getMatrixAt(i, m); near = Math.min(near, new Line3(on(m, 0, -.5, 0), on(m, 0, .5, 0)).closestPointToPoint(hand, true, new Vector3()).distanceTo(hand)); }
      assert.ok(near < .02, `${right ? 'right' : 'left'} hand is ${near} from the string at ${p}`);
    }
  });
  assert.ok(hauled > 40);
  for (const [what, d] of Object.entries(leap.far)) assert.ok(d < .15, `${what} jumps ${d}`);
});

test('hands travel to a tool, a load or a rail and away from it again instead of jumping there', () => {
  const rail = new Matrix4().makeBasis(new Vector3(1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, -1, 0));
  const jobs = [['villager', ANIM.work, 'lumber'], ['villager', ANIM.work, 'quarry'], ['villager', ANIM.work, 'farm'], ['villager', ANIM.work], ['villager', ANIM.carry], ['villager', ANIM.water], ['villager', ANIM.repair], ['mason', ANIM.repair],
    ['ladder', ANIM.carry, 1.71], ['ladder', ANIM.climb, 1.32], ['crew', ANIM.push, 1.08], ['crew', ANIM.crank, 1]] as [Kind, number, (string | number)?][];
  for (const [kind, code, what] of jobs) {
    const walk = newWalk(), leap = leaps();
    for (let t = 0; t < 160; t++) {
      const busy = t >= 60 && t < 110;
      for (const b of art.all) b.begin(); pen.reset();
      art.draw(kind, new Matrix4(), busy ? code : ANIM.move, busy ? (t - 60) / 80 : 0, 0, walk, t / 60, 1 / 60, SEED, 1, 0, 0, 1, [], t + 1, undefined, undefined,
        busy && typeof what === 'number' ? rail.clone().setPosition(0, what, code === ANIM.carry ? .1 : .32) : undefined, undefined, undefined, busy && typeof what === 'string' ? new WorkPose().sample(what as 'farm', (t - 60) / 80) : undefined);
      if (t > 3) for (const right of [true, false]) leap.see(right ? 'right' : 'left', palm(kind, right));
    }
    for (const [hand, d] of Object.entries(leap.far)) assert.ok(d < .2, `${kind} ${code} ${what ?? ''} ${hand} hand jumps ${d}`);
  }
});

test('after a jump in the recording a bearer has hold of the ladder in the first picture', () => {
  const rail = new Matrix4().makeBasis(new Vector3(1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, -1, 0)).setPosition(0, 1.71, .1), walk = newWalk();
  const draw = (t: number, bar?: Matrix4) => { for (const b of art.all) b.begin(); pen.reset(); art.draw('ladder', new Matrix4(), ANIM.carry, 0, 0, walk, t / 60, 1 / 60, SEED, 1, 0, 0, 1, [], t, undefined, undefined, bar); };
  // The painter walks the last moments again without the ladder.
  art.rehearsing = true; for (let t = 0; t < 60; t++) draw(t); art.rehearsing = false;
  draw(60, rail);
  for (const right of [true, false]) assert.ok(Math.abs(palm('ladder', right).y - 1.71) < .03, `hand at ${palm('ladder', right).y}`);
});

test('draw stays small enough to be sped up', () => {
  // V8 never optimizes a function of more than 60 KB of bytecode, and then every person costs about two and a half times as much.
  const url = (f: string) => JSON.stringify(new URL(f, import.meta.url).href);
  const code = `const { PeopleArt, newWalk } = await import(${url('../src/game/view/people.ts')}); const { Matrix4 } = await import('three'); const a = new PeopleArt(); for (const b of a.all) b.begin(); a.draw('archer', new Matrix4(), 2, .4, 0, newWalk(), 0, 1 / 60, .3, 1, 0, 0, 1, [], 1);`;
  const out = execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--print-bytecode', '--print-bytecode-filter=draw', '--input-type=module', '-e', code], { cwd: new URL('..', import.meta.url), maxBuffer: 1 << 28 }).toString();
  const sizes = [...out.matchAll(/^Bytecode length: (\d+)/gm)].map(m => +m[1]);
  assert.ok(sizes.length && Math.max(...sizes) > 20000, 'draw was compiled');
  assert.ok(Math.max(...sizes) < 60 * 1024, `draw is ${Math.max(...sizes)} bytes`);
});

test('the hand that let the string go sinks to the thigh, a crossbow kicks, and neighbours do not keep time', () => {
  for (const kind of ['archer', 'orcbow'] as Kind[]) shots(kind, 190, (p, t) => {
    if (p === undefined || t < 250 || p < .82 || p > .88) return;
    const hand = palm(kind, true), elbow = new Vector3().setFromMatrixPosition(bone(kind, 3));
    assert.ok(elbow.y - hand.y > .15, `${kind} holds the forearm level at ${p}`);
  });
  let still = 0, kick = 0, held = 0, back = 0;
  shots('crossbow', 252, p => { if (p === undefined) return; const m = item('crossbow')!, up = on(m, 0, 0, 1).y - on(m, 0, 0, 0).y; if (p > .5 && p < .55) { still = up; held = on(m, 0, 0, 0).z; } else if (p > .55 && p < .59) { kick = Math.max(kick, up - still); back = Math.max(back, held - on(m, 0, 0, 0).z); } });
  assert.ok(kick > .06 && kick < .2, `the nose goes up by ${kick}`);
  assert.ok(back > .07, `it kicks back by ${back}`);
  for (const seed of [.1, .37, .82]) { let last = 0; for (let p = 0; p <= 1; p += .005) { const now = tempo(p, seed); assert.ok(now >= last); last = now; } for (const p of [0, LOOSE, 1]) assert.ok(Math.abs(tempo(p, seed) - p) < 1e-6); }
  assert.ok(Math.abs(tempo(.25, .37) - tempo(.25, .1)) > .02);
});

test('an archer looks down at the nock, an orc lets his elbow sink after the shot, and a crossbow throws its man back', () => {
  for (const kind of ['archer', 'orcbow'] as Kind[]) {
    let down = 0, high = 0;
    shots(kind, 190, (p, t) => {
      if (p === undefined || t < 250) return;
      if (p > .2 && p < .23) down = Math.max(down, -Math.asin(new Vector3().setFromMatrixColumn(bone(kind, 1), 2).normalize().y));
      if (p > .69 && p < .7) high = palm(kind, true).y;
    });
    if (process.env.SHOW) console.log(kind, down, high);
    assert.ok(down > .55, `${kind} bows his head by ${down}`);
    if (kind === 'orcbow') assert.ok(high < .95, `his hand is still up at ${high}`);
  }
  let before = 0, after = 0, long = 0;
  shots('crossbow', 252, p => { if (p === undefined) return; const z = new Vector3().setFromMatrixPosition(bone('crossbow', 1)).z; if (p > .53 && p < .55) before = z; else if (p > .55 && p < .61) { after = Math.max(after, before - z); if (before - z > .04) long++; } });
  if (process.env.SHOW) console.log(after, long);
  assert.ok(after > .06 && long > 5, `his head goes back by ${after}, for ${long} ticks`);
});

test('the elbow of the hand that let go comes down without a whip', () => {
  for (const kind of ['archer', 'orcbow'] as Kind[]) {
    const { far, see } = leaps();
    shots(kind, 190, p => see('elbow', p !== undefined && p > .56 && p < .9 ? new Vector3().setFromMatrixPosition(bone(kind, 3)) : undefined));
    assert.ok(far.elbow < .1, `${kind}: the elbow goes ${far.elbow} m in one tick`);
  }
});

test('the arm under a ladder bends the same way as its hand passes in front of the face', () => {
  const rail = new Matrix4().makeBasis(new Vector3(1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, -1, 0)).setPosition(0, 1.71, .1), walk = newWalk(), { far, see } = leaps();
  for (let t = 1; t < 60; t++) {
    const u = Math.min(1, Math.max(0, (t - 20) / 30)), hold = new Hold();
    hold.grasp = (side, into) => { into.set(side ? .22 - .35 * u : -.22, side ? 1.86 - .1 * u : 1.88, .2 + .1 * u); return 1; };
    for (const b of art.all) b.begin(); pen.reset(); art.grasp = hold;
    art.draw('ladder', new Matrix4(), ANIM.carry, 0, 0, walk, t / 60, 1 / 60, SEED, 1, 0, 0, 1, [], t, undefined, undefined, rail);
    if (t > 5) see('elbow', new Vector3().setFromMatrixPosition(bone('ladder', 7)));
  }
  assert.ok(far.elbow < .03, `the elbow goes ${far.elbow} m in one tick`);
});

test('after a jump in the replay an archer is as far with the shot as when it is played', () => {
  const bp = D('sandbox', []); bp.units = [-2, 0, 2].map((x, i) => ({ id: 'archer-' + (i + 1), kind: 'archer', x, y: 0, z: -4, yaw: 0 }));
  const sc = { ...SCENARIOS.sandbox, groups: [], engines: [], impacts: [], duration: 20 }, sim = new Simulation(RAPIER, bp, sc, {});
  let r: Recording;
  try { for (let i = 0; i < 700; i++) { if (i === 60) for (const x of [-2, 0, 2]) sim.units.recruit('orc', x, 9); sim.step(); } r = Object.assign(newRecording(1, bp, sc), sim.drain()) as Recording; } finally { sim.free(); }
  const show = () => {
    const p = new Painter(), draw = p.people.draw.bind(p.people), arms = new Map<string, number[]>();
    p.people.draw = ((...a: Parameters<typeof draw>) => { draw(...a); if (p.people.rehearsing || a[0] !== 'archer' || a[2] !== ANIM.shoot) return; arms.set(String(a[8]), [...a[5].pose]); }) as typeof draw;
    return { p, at: (tick: number) => { arms.clear(); p.paint({ tick, time: tick / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null }); return new Map(arms); } };
  };
  const played = show(), jumped = show(); let n = 0, off = 0;
  for (let t = 1; t < 700; t++) {
    const a = played.at(t); if (t < 200 || t % 9) continue;
    jumped.at(5); const b = jumped.at(t);
    for (const [who, pose] of a) { n++; for (const i of [GX, GY, GZ]) off = Math.max(off, Math.abs(pose[i] - b.get(who)![i])); }
  }
  played.p.dispose(); jumped.p.dispose();
  if (process.env.SHOW) console.log(n, off);
  assert.ok(n > 20 && off < .03, `${off} m off in ${n} pictures`);
});

test('a crossbowman takes his time to bend down and to stand up, and an orc hauls the string to his jaw from a narrow stance', () => {
  const m = SPAN.length / 201, LEAN = 3, second = 1 / 200 * 4.2; let down = 0, up = 0;
  for (let i = 110; i < 200; i++) { const l = SPAN[i * m + LEAN]; if (i < 136 ? l > .02 && l < .98 : i > 161 && i < 186 && l > .05) { if (i < 136) down++; else up++; } }
  assert.ok(down * second > .32 && up * second > .3, `down in ${down * second} s, up in ${up * second} s`);
  let wide = 0, jaw = 9;
  shots('orcbow', 190, (p, t) => {
    if (p === undefined || t < 250) return;
    const boots = [5, 9].map(i => new Vector3(0, -.333, 0).applyMatrix4(bone('orcbow', i))); wide = Math.max(wide, boots[0].distanceTo(boots[1]));
    if (p > .48 && p < .54) { const head = new Vector3().setFromMatrixPosition(bone('orcbow', 1)); jaw = Math.min(jaw, Math.abs(palm('orcbow', true).y - head.y)); }
  });
  if (process.env.SHOW) console.log(down * second, up * second, wide, jaw);
  assert.ok(wide < .6, `the orc's boots are ${wide} apart`);
  assert.ok(jaw < .12, `the hand is ${jaw} from the jaw`);
});

test('knees give in the draw, the orc draws to the jaw, and a crossbow is hauled up slowly until it clicks', () => {
  const at = (keys: Float32Array, slots: number, p: number) => { const out = new Float32Array(slots); shoot(out, Array.from({ length: slots }, (_, i) => i), p, keys); return out; }, n = ARCHER.length / 201, KNEE = 7, Y = 11;
  for (const [who, keys] of [['archer', ARCHER], ['orc', ORC]] as const) assert.ok(Math.abs(at(keys, n, .5)[KNEE] - at(keys, n, .28)[KNEE]) > .15, `${who} stands on a stiff leg`);
  // The last of the way is the slow one, and the string still comes back until just before it goes.
  for (const [who, keys] of [['archer', ARCHER], ['orc', ORC]] as const) { const PULL = 16, all = at(keys, n, .54)[PULL], half = at(keys, n, .43)[PULL]; assert.ok(half < all * .9 && half > all * .6, `${who} has ${half} of ${all} half way`); }
  assert.ok(at(ORC, n, .5)[Y] > 1.22, `the orc draws at ${at(ORC, n, .5)[Y]}`);
  const m = SPAN.length / 201, string = 17; let hauled = 0; for (let i = 110; i < 200; i++) { const s = SPAN[i * m + string]; if (s > .02 && s < .98) hauled++; }
  assert.ok(hauled / 200 * 4.2 > .5, `spanned in ${hauled / 200 * 4.2} s`);
  let snap = 0; for (let i = 110; i < 165; i++) snap = Math.max(snap, (SPAN[(i + 1) * m + string] - SPAN[i * m + string]) * 200 / 4.2); assert.ok(snap < 3.2, `the string comes up at ${snap} of its way a second`);
  const click = Array.from({ length: 200 }, (_, i) => aim.heard(true, i / 200, (i + 1) / 200)).findIndex(x => x === 'latch');
  assert.ok(click > 0 && SPAN[(click + 1) * m + string] > .98, 'it clicks when the string is home');
});

test('while a crossbowman hauls the string up, his face and chest stay clear of the stock', () => {
  const a = actors[actorName('crossbow', SEED)!], { position, _bones: b, _blend: w } = a.mesh.geometry.attributes, v = new Vector3(); let seen = 0;
  shots('crossbow', 252, p => {
    if (p === undefined || p < .665 || p > .78) return; seen++;
    const from = item('crossbow')!.clone().invert(), near = [0, 1].map(i => from.clone().multiply(new Matrix4().fromArray(a['poses'].value.image.data as Float32Array, i * 16)));
    for (let i = 0; i < position.count; i++) {
      const part = b.getComponent(i, 0); if (part > 1 || w.getComponent(i, 0) < .9) continue;
      v.fromBufferAttribute(position as never, i).applyMatrix4(near[part]);
      assert.ok(Math.abs(v.x) > .024 || v.y > 0 || v.y < -.087 || v.z < -.253 || v.z > .3, `the stock is in his ${part ? 'face' : 'chest'} at ${p}`);
    }
  });
  assert.ok(seen > 40);
});

test('the hand that lets the string go flies straight back along the arrow before it sinks', () => {
  for (const kind of ['archer', 'orcbow'] as Kind[]) {
    const at = new Vector3(); let back = 0, down = 9;
    shots(kind, 190, (p, t) => {
      if (p === undefined || t < 250) return; const h = palm(kind, true);
      if (p < LOOSE) at.copy(h); else if (p < .625) { back = Math.max(back, at.z - h.z); down = Math.min(down, h.y - at.y); }
    });
    if (process.env.SHOW) console.log(kind, back, down);
    assert.ok(back > .2 && down > -.16, `${kind}: ${back} back, ${down} up`);
  }
});

test('a crossbowman breathes in and half out before he shoots, and is still when he does', () => {
  let low = 9, high = -9, last = [9, -9]; const at = new Vector3();
  shots('crossbow', 252, (p, t) => { if (p === undefined || t < 260 || p < .27 || p > .54) return; const z = at.setFromMatrixPosition(bone('crossbow', 1)).z; if (p < .45) { low = Math.min(low, z); high = Math.max(high, z); } else if (p > .5) last = [Math.min(last[0], z), Math.max(last[1], z)]; });
  assert.ok(high - low > .035 && last[1] - last[0] < .01, `his head goes ${(high - low).toFixed(3)} m as he breathes and ${(last[1] - last[0]).toFixed(3)} m as he shoots`);
});

test('the elbow of an orc is well below his shoulders soon after the shot, not out level beside them', () => {
  let under = 9; const at = new Vector3(), neck = new Vector3();
  shots('orcbow', 190, (p, t) => { if (p === undefined || t < 250 || p < .62 || p > .64) return; under = Math.min(under, neck.setFromMatrixPosition(bone('orcbow', 1)).y - at.setFromMatrixPosition(bone('orcbow', 3)).y); });
  if (process.env.SHOW) console.log('under', under);
  assert.ok(under < 9 && under > .19, `it is ${under.toFixed(2)} m below his head`);
});

test('after the loose the elbow stays bent and the hand ends behind the ear, and two orcs do not work in step', () => {
  for (const kind of ['archer', 'orcbow'] as Kind[]) {
    let far = 0;
    shots(kind, 190, (p, t) => { if (p === undefined || t < 250 || p < .57 || p > .625) return; const l = palm(kind, true).applyMatrix4(bone(kind, 1).invert()); far = Math.max(far, Math.hypot(l.x, l.y - .1, l.z)); });
    if (process.env.SHOW) console.log(kind, far);
    assert.ok(far < .35, `${kind}: his hand flies out ${far.toFixed(2)} m from his ear`);
  }
  assert.ok(Math.abs(tempo(.25, .37) - tempo(.25, .1)) > .05 && Math.abs(tempo(.75, .37) - tempo(.75, .1)) > .03);
});

test('at full draw the hand is at the jaw and the forearm lies under the eyes, with the elbow behind it', () => {
  for (const kind of ['archer', 'orcbow'] as Kind[]) {
    let top = -9, dip = 0;
    shots(kind, 190, (p, t) => { if (p === undefined || t < 250 || p < .46 || p > .54) return; const h = palm(kind, true), e = new Vector3().setFromMatrixPosition(bone(kind, 3)), face = bone(kind, 1).invert(); dip = Math.max(dip, Math.abs(h.y - e.y)); for (const u of [0, .5, 1]) top = Math.max(top, h.clone().lerp(e, u).applyMatrix4(face).y); });
    assert.ok(top < .07 && dip < .05, `${kind}: the arm is ${top.toFixed(2)} m up his face, ${dip.toFixed(2)} m off level`);
  }
});

test('the last of the way back is the hard one for a crossbowman: he trembles, and is still bent over it a moment after it clicks', () => {
  const m = SPAN.length / 201, at = (p: number, c: number) => SPAN[Math.round(p * 200) * m + c], LEAN = 3, NOD = 5, STRING = 17; let turns = 0;
  for (let i = 146; i < 163; i++) { const d = (j: number) => SPAN[(j + 1) * m + NOD] - SPAN[j * m + NOD]; if (d(i) * d(i + 1) < 0) turns++; }
  if (process.env.SHOW) console.log(at(.74, STRING), turns, at(.835, LEAN));
  assert.ok(at(.74, STRING) > .54, `half of the time has brought it ${at(.74, STRING)} of the way`);
  assert.ok(turns >= 5, `his head shakes ${turns} times`); assert.ok(at(.835, LEAN) > .65, `he has come up to ${at(.835, LEAN)} already`);
});

test('A longbowman raises the shaft for a volley while keeping the string in hand', () => {
  try {
    art.plunging = true;
    let releases = 0;
    shots('longbow', 204, p => {
      if (p === undefined || p < .54 || p >= .55) return;
      const arrow = item('arrow')!, bow = item('bow')!;
      const nock = on(arrow, 0, -.8, 0), shaft = on(arrow, 0, 0, 0).sub(nock).normalize();
      const degrees = Math.asin(shaft.y) * 180 / Math.PI;
      assert.ok(degrees >= 35 && degrees <= 46, String(degrees));
      assert.ok(nock.distanceTo(palm('longbow', true)) < .01);
      assert.ok(palm('longbow', false).distanceTo(on(bow, 0, -.07, 0)) < .02);
      releases++;
    });
    assert.ok(releases);
  } finally {
    art.plunging = false;
  }
});

test('a longbowman bends over his great bow and comes up into the draw, pulls further than an archer, and leans back under a high shot', () => {
  const pose = (kind: Kind, high: boolean) => {
    const at = new Map<number, { nose: Vector3; hips: Vector3; chest: Vector3; right: Vector3; left: Vector3; drawn: number }>(), far = leaps(); art.plunging = high;
    try { shots(kind, 204, p => { const [chest, head] = [bone(kind, 0), bone(kind, 1)], right = palm(kind, true), left = palm(kind, false); far.see('right', right); far.see('left', left); if (p !== undefined) at.set(Math.round(p * 204), { nose: on(head, 0, .1, .1), hips: on(chest, 0, 0, 0), chest: on(chest, 0, .45, 0), right, left, drawn: (art['b'].bow.mesh.geometry.getAttribute('iB').array as Float32Array)[2] + 150 }); }); } finally { art.plunging = false; }
    return { at: (p: number) => at.get(Math.round(p * 204))!, far: far.far };
  };
  const flat = pose('longbow', false), high = pose('longbow', true), archer = pose('archer', false), held = LOOSE - .02, span = (s: typeof flat) => s.at(held).drawn;
  const over = (s: typeof flat, p: number) => { const { nose, hips } = s.at(p); return nose.y - hips.y; };
  assert.ok(over(flat, held) - over(flat, .3) > .06, `he comes up ${over(flat, held) - over(flat, .3)} m into the draw`); assert.ok(flat.at(.05).hips.y - flat.at(.3).hips.y > .035, `he sinks ${flat.at(.05).hips.y - flat.at(.3).hips.y} m over the bow first`);
  assert.ok(span(flat) > span(archer) + .02, `he draws the string ${span(flat)} m and an archer ${span(archer)} m`); assert.ok(span(high) > .46, `for a high shot he draws the string only ${span(high)} m`);
  const tilt = (s: typeof flat) => { const { hips, chest } = s.at(held); return chest.z - hips.z; };
  assert.ok(tilt(high) < tilt(flat) - .05, `under a high shot his chest is ${tilt(flat) - tilt(high)} m further back`); assert.ok(high.at(held).left.y > flat.at(held).left.y + .15, 'the bow goes up');
  assert.ok(high.at(LOOSE + .06).left.y > high.at(held).left.y - .12, 'the bow drops the moment the arrow is gone');
  for (const s of [flat, high]) for (const [n, d] of Object.entries(s.far)) assert.ok(d < .24, `${n} hand jumps ${d} m in a tick`);
});

test('a mason and the crew of an engine swing a hammer with both soles on the ground and the free hand low', () => {
  for (const kind of ['mason', 'crew'] as Kind[]) {
    const walk = newWalk(); let apart = 9, high = 0;
    for (let t = 0; t < 130; t++) {
      for (const b of art.all) b.begin(); pen.reset(); const p = t < 60 ? undefined : (t - 60) / 70;
      art.draw(kind, new Matrix4(), p === undefined ? ANIM.move : ANIM.strike, p ?? 0, 0, walk, t / 60, 1 / 60, SEED, 1, 0, 0, 1, [], t + 1);
      if (p === undefined || p < .15 || p > .85) continue;
      const a = actors[actorName(kind, SEED)!], data = a['poses'].value.image.data as Float32Array, foot = [14, 15].map(j => new Matrix4().fromArray(data, j * 16));
      for (const m of foot) assert.ok(new Vector3().setFromMatrixColumn(m, 1).normalize().y > .93, `${kind} stands on his toes at ${p.toFixed(2)}: ${new Vector3().setFromMatrixColumn(m, 1).normalize().y}`);
      apart = Math.min(apart, on(bone(kind, 9), 0, -.35, 0).z - on(bone(kind, 5), 0, -.35, 0).z); high = Math.max(high, palm(kind, false).y);
    }
    assert.ok(apart > .1, `${kind}: his boots are ${apart} m apart`); assert.ok(high < 1.5, `${kind}: his empty hand goes up to ${high} m`);
  }
});
