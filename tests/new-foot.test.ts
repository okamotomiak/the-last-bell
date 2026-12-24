// How the giant, the grappler, the goblin, the necromancer and those he calls up move with their whole body.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { newRecording } from '../src/game/recording.ts';
import { pen } from '../src/game/view/batch.ts';
import { deathSounds } from '../src/game/view/deaths.ts';
import { joint } from '../src/game/view/engines.ts';
import { choose, newShares, stepOf, strideOf } from '../src/game/view/gait.ts';
import { GP, GW, GX, GY, GZ, HP, HW, HY, J, LE, LH, LK, LX, LY, LZ, OW, OX, OZ, PeopleArt, RE, RH, RK, RX, RY, RZ, TP, TR, TY, newWalk } from '../src/game/view/people.ts';
import { special } from '../src/game/view/reinforcePoses.ts';
import { ANIM, QP, QQ, STRIDE, type BodyMeta } from '../src/sim/tune.ts';

const HIP = .84, act = (type: string, code: number, p: number, time = 1) => { J.fill(0); special(type, code, p, 0, 0, time, .3); };
/** How high the hips are: said by the pose, or else by the longer leg. */
const hips = () => J[HY] ? HIP + J[HY] : .107 + Math.max(...[[RH, RK], [LH, LK]].map(([h, k]) => .41 * Math.cos(J[h]) + .333 * Math.cos(J[h] + J[k])));
const chest = () => joint(new Matrix4(), new Matrix4(), J[OX], hips(), J[OZ], J[TP], J[TY], J[TR]);
/** Lengths of the body from between his soles, as posed. */
function hand(right: boolean) { const m = joint(new Matrix4(), chest(), right ? -.25 : .25, .48, 0, J[right ? RX : LX], J[right ? RY : LY], J[right ? RZ : LZ]); return new Vector3(0, -.255, 0).applyMatrix4(joint(m, m.clone(), 0, -.27, 0, J[right ? RE : LE])); }
function ankle(right: boolean) { const m = joint(new Matrix4(), new Matrix4(), right ? -.105 : .105, hips(), J[OZ], J[right ? RH : LH]); return new Vector3(0, -.333, 0).applyMatrix4(joint(m, m.clone(), 0, -.41, 0, J[right ? RK : LK])); }
const head = () => new Vector3(0, .62, 0).applyMatrix4(chest());

test('the giant goes down on his hams for the stone, takes it up past his face and not through it, and steps into the throw', () => {
  act('siegeGiant', ANIM.wall, .3); assert.ok(J[RK] > 1.5 && J[LK] > 1.5, `his knees bend ${J[RK].toFixed(2)} and ${J[LK].toFixed(2)}`);
  for (let p = .14; p < .5; p += .02) { act('siegeGiant', ANIM.roof, p); const far = head().distanceTo(new Vector3(J[GX], J[GY], J[GZ])); assert.ok(far > .3, `the stone is ${far.toFixed(2)} from his head at ${p.toFixed(2)}`); }
  act('siegeGiant', ANIM.roof, .3); const back = ankle(true).z; act('siegeGiant', ANIM.roof, .62); assert.ok(ankle(true).z - back > .5, `the foot comes ${(ankle(true).z - back).toFixed(2)} through`); assert.ok(J[TP] > .4, 'and his back goes after the stone');
});
test('his hand sweeps from beyond the one hip to beyond the other, low, while the foot he struck from stands', () => {
  act('siegeGiant', ANIM.strike, .42); const from = hand(true); act('siegeGiant', ANIM.strike, .7); const to = hand(true); assert.ok(to.x - from.x > 1, `sweeps ${(to.x - from.x).toFixed(2)}`);
  const feet = [.48, .52, .55, .6, .65, .7].map(p => { act('siegeGiant', ANIM.strike, p); return ankle(false); }); for (const f of feet.slice(1)) assert.ok(f.distanceTo(feet[0]) < .09, `the foot goes ${f.distanceTo(feet[0]).toFixed(2)}`);
});
test('the grappler turns over in a ball, and lands deep with a hand on the ground', () => {
  const turned = [], knees = []; for (let p = 0; p < .5; p += .01) { act('stealthGrappler', ANIM.leap, p); turned.push(J[TP]); knees.push(J[RK]); } assert.ok(Math.max(...turned) - Math.min(...turned) > 5.5, 'once round'); assert.ok(Math.max(...knees) > 2, 'her knees are drawn up');
  let low = 9; for (let p = .5; p < 1; p += .02) { act('stealthGrappler', ANIM.leap, p); low = Math.min(low, hand(true).y); } assert.ok(low < .12, `the hand gets no nearer than ${low.toFixed(2)}`);
});
test('all three of her knives go over the shoulder: out of the belt, from behind the ear, hips before shoulders before hand', async () => {
  const { thrower } = await import('../src/game/view/footPoses.ts'); for (const left of [3, 2, 1]) { const at = (p: number) => { thrower.left = left; act('stealthGrappler', ANIM.crank, p); const o = new Vector3(J[OX], 0, J[OZ]); /* the hips are turned as well */ return { hand: hand(true).sub(o).applyAxisAngle(new Vector3(0, 1, 0), J[OW]).add(o), turn: J[TY] + J[OW] }; };
    const belt = at(.13), back = at(.42), mid = at(.5), gone = at(.55), after = at(.68); assert.ok(belt.hand.y < .95, `belt ${belt.hand.y.toFixed(2)}`); assert.ok(back.hand.y > 1.4 && back.hand.z < -.1, `cocked at ${back.hand.toArray().map(x => x.toFixed(2))}, knife ${left}`); assert.ok(mid.turn - back.turn > .3 && mid.hand.y > 1.4, 'the shoulders are round before the hand comes down'); assert.ok(gone.hand.z > .5 && after.hand.y < .8 && after.turn - back.turn > .8, 'and all of her goes after it'); }
  thrower.left = 3;
});
test('the goblin points the torch back to the fuse as it is lit, jumps, and holds its ears', () => {
  act('powderGoblin', ANIM.wall, .3); const back = Math.cos(J[GW]) * Math.cos(J[GP]); assert.ok(back < -.6 && J[GY] > 1, `it points ${back.toFixed(2)}, ${J[GY].toFixed(2)} up`); act('powderGoblin', ANIM.wall, .8); for (const at of [new Vector3(J[GX], J[GY], J[GZ]), hand(false)]) assert.ok(at.distanceTo(head()) < .3, `${at.distanceTo(head()).toFixed(2)} from its head`);
});
test('the necromancer rings out of his shoulders', () => {
  const s = []; for (let p = .25; p < .72; p += .01) { act('necromancer', ANIM.wall, p); s.push(J[TY]); } assert.ok(Math.max(...s) - Math.min(...s) > .9, `they turn ${(Math.max(...s) - Math.min(...s)).toFixed(2)}`);
});

const web = globalThis.fetch;
Object.assign(globalThis, {
  self: globalThis, ProgressEvent: globalThis.ProgressEvent ?? class {}, createImageBitmap: async () => ({ width: 1, height: 1, close() {} }), window: globalThis,
  fetch: (r: Request | string, o?: RequestInit) => { const url = typeof r === 'string' ? r : r.url, name = /actors\/(\w+)\.glb/.exec(url)?.[1]; return name ? Promise.resolve(new Response(readFileSync(new URL(`../public/actors/${name}.glb`, import.meta.url)))) : web(r, o); },
  Request: class extends Request { constructor(u: string | URL | Request, o?: RequestInit) { super(typeof u === 'string' && u[0] === '/' ? 'http://game' + u : u, o); } },
});
test('he goes past his staff, and its foot stays where he set it down', async () => {
  const art = new PeopleArt(), tips: Vector3[] = []; await (art['actors'] as never as Record<string, { load(n: string): Promise<void> }>).necromancer.load('necromancer');
  art['put'] = ((s: string, m: Matrix4) => { if (s === 'staff') tips.push(new Vector3(0, 0, -1).applyMatrix4(m)); }) as never;
  const walk = newWalk(), at = new Matrix4(); let z = 0; for (let t = 1; t < 420; t++) { walk.d = z += 1.1 / 60; for (const x of art.all) x.begin(); pen.reset(); art.draw('necromancer', at.makeTranslation(0, 0, z), ANIM.move, 0, 1.1, walk, t / 60, 1 / 60, .41, 1, 0, 0, 1, [], t); }
  let still = 0, most = 0, run = 0; const seen = tips.slice(150); for (let i = 1; i < seen.length; i++) { const d = Math.abs(seen[i].z - seen[i - 1].z) * 60; if (d < .35) { still++; run++; most = Math.max(most, run); } else run = 0; } if (process.env.SHOW) console.log(still / seen.length, most, seen.map(v => `${v.z.toFixed(2)},${v.y.toFixed(2)}`).join(' '));
  assert.ok(still / seen.length > .45, `it stands ${(100 * still / seen.length).toFixed()} % of the way`);
});

test('each step of the giant is marked where his foot comes down, one after the other', async () => {
  const art = new PeopleArt(), walk = newWalk(), at = new Matrix4(), steps: number[][] = []; await (art['actors'] as never as Record<string, { load(n: string): Promise<void> }>).siegeGiant.load('siegeGiant');
  let z = 0; for (let t = 1; t < 600; t++) { walk.d = z += 1.24 / 60; for (const x of art.all) x.begin(); pen.reset(); art.draw('siegeGiant', at.makeTranslation(0, 0, z), ANIM.move, 0, 1.24, walk, t / 60, 1 / 60, .41, 1, 0, 0, 2.36, [], t); for (const p of art.trod ?? []) if (!steps.includes(p)) steps.push(p); }
  const last = steps.slice(-5); assert.ok(last.length === 5, `${steps.length} steps`); for (let i = 1; i < 5; i++) { const far = last[i][2] - last[i - 1][2]; assert.ok(far > .8 && far < 2.4 && (last[i][0] > 0) !== (last[i - 1][0] > 0), `${far.toFixed(2)} m on`); }
});

/** One body, tipped over by the battle from `down` on. */
function record(type: string, down: number, ticks: number) {
  const r = newRecording(1, {} as never, { moats: [] } as never); r.bodies = [{ slot: 0, id: 'a', kind: 'unit', type, dims: [.25, .6, .25], born: 0, died: Infinity } as BodyMeta];
  for (let tick = 0; tick <= ticks; tick += 3) { const a = Math.min(1.57, Math.max(0, tick - down) * .028), xf = new Int16Array(STRIDE); xf[1] = (.25 + .6 * Math.cos(a)) * QP; xf[3] = Math.sin(a / 2) * QQ; xf[6] = Math.cos(a / 2) * QQ; xf[8] = tick < down ? 0 : ANIM.down; r.frames.push({ tick, n: 1, xf }); }
  r.events = [{ tick: down, type: 'down', id: 'a', contacts: [], observed: '', inferred: 'Struck', pos: [0, 0, 0] }]; r.wounds = []; return r;
}
test('the necromancer folds over the wound and goes down one way, on to his knees and over, and his staff leaves his fist and falls by itself', async () => {
  const { StaffFall } = await import('../src/game/view/staffFall.ts'), at = (t: number) => {
    const a = Math.min(1.57, t * 1.65), turn = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), a), up = new Vector3(0, 1, 0).applyQuaternion(turn), place = new Vector3(0, .12 + .73 * Math.cos(a), 0).addScaledVector(up, -.85), f = new StaffFall().at(t, place, turn, new Vector3(), 0, 1, 0); J.fill(0); f.apply(J);
    const root = new Matrix4().compose(place, turn, new Vector3(1, 1, 1)), pole = new Vector3(0, 0, 1).transformDirection(f.staff); return { hands: [hand(true), hand(false)].map(h => h.applyMatrix4(root)), hips: new Vector3(J[OX], HIP + J[HY], J[OZ]).applyMatrix4(root), pole, foot: new Vector3(0, 0, -1).applyMatrix4(f.staff), head: head().applyMatrix4(root) };
  };
  const off = (h: Vector3, s: ReturnType<typeof at>) => h.clone().sub(s.foot).cross(s.pole).length(), heels = (t: number) => { at(t); return [[J[LH], J[LK]], [J[RH], J[RK]]].map(([h, k]) => -.41 * Math.sin(h) - .333 * Math.sin(h + k)); };
  for (let t = .03; t < .5; t += .03) { const a = at(t), b = at(t + .03), feet = heels(t); assert.ok(b.hips.z > a.hips.z - .005 && b.head.z > a.head.z - .005, `he goes backwards at ${t.toFixed(2)}`); assert.ok(Math.min(...feet) < .08, `he sits on nothing at ${t.toFixed(2)}: his feet are ${feet.map(z => z.toFixed(2))} before his hips`); }
  assert.ok(off(at(.12).hands[0], at(.12)) < .12, 'he holds the staff as he is hit'); for (const t of [.5, .8, 1.2, 2.4]) { const s = at(t); assert.ok(off(s.hands[0], s) > .15 && off(s.hands[1], s) > .15, `a hand is still on the staff at ${t}`); }
  assert.ok(at(.55).hips.y < .5 && at(.55).pole.y > .9, 'on his knees, and the staff still stands'); assert.ok(at(1.1).head.y < .4, 'and he lies a second after the arrow');
  const lies = at(2.4); assert.ok(lies.head.y < .4 && Math.abs(lies.pole.y) < .1, 'both lie'); assert.ok(at(.6).foot.distanceTo(at(.3).foot) < .02 && lies.foot.distanceTo(at(.3).foot) > .2, 'its foot stands until it leans too far, and slides away');
  let was = at(.02); for (let t = 1 / 30; t < 2.4; t += 1 / 60) { const now = at(t); assert.ok(now.head.distanceTo(was.head) < .13 && now.hips.distanceTo(was.hips) < .08, `jumps at ${t.toFixed(2)}`); was = now; }
  const r = record('necromancer', 60, 330); assert.ok(deathSounds(r, 120, 135).some(s => s.name === 'knell')); assert.equal(deathSounds(r, 100, 330).filter(s => s.name === 'fall').length, 1);
});
test('the dead get up by their hands and a knee, on their feet by the time they turn, whichever way they lay', async () => {
  const { Rises, RISE } = await import('../src/game/view/rises.ts');
  for (const down of [true, false]) {
    const lay = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), down ? Math.PI / 2 : -Math.PI / 2).toArray(), at = (t: number) => { const r = new Rises(), yaw = r.at(t, lay, 0, 2); J.fill(0); r.apply(J); return { yaw, hips: HIP + J[HY], head: head(), hands: [hand(true), hand(false)] }; };
    assert.ok(at(0).head.y < .3 && at(0).hips < .2, 'it lies'); assert.ok(at(0).head.clone().applyAxisAngle(new Vector3(0, 1, 0), at(0).yaw).z * (down ? 1 : -1) > .4, 'as it lay in the battle'); for (const t of [20, 40, 50]) { const h = at(t).hands.map(h => h.y); assert.ok(Math.min(...h) < .12, `pushes on its hands, ${h.map(y => y.toFixed(2))} up at ${t}`); }; assert.ok(at(RISE).hips > .75 && at(RISE).head.y > 1.2, 'stands');
    let was = at(0); for (let t = 1; t < RISE; t++) { const now = at(t); assert.ok(now.head.distanceTo(was.head) < .1, `the head goes ${now.head.distanceTo(was.head).toFixed(2)} at ${t}`); was = now; }
  }
});
test('each act is heard once, when it happens', async () => {
  const { actSounds } = await import('../src/game/view/acts.ts'), r = record('siegeGiant', 9999, 300), all = (type: string, code: number) => { r.bodies[0]!.type = type as never; for (const f of r.frames) f.xf[8] = f.tick < 60 || f.tick > 160 ? 0 : (code + (f.tick - 60) / 101) * 1500; const out = []; for (let t = 0; t < 300; t += 2) out.push(...actSounds(r, t, t + 2)); return out.map(s => s.name); };
  assert.deepEqual(all('siegeGiant', ANIM.wall), ['heft', 'boulder', 'heft']); assert.deepEqual(all('powderGoblin', ANIM.wall).slice(0, 2), ['whoosh', 'fuse']); assert.equal(all('necromancer', ANIM.wall).filter(n => n === 'knell').length, 5); assert.deepEqual(all('orc', ANIM.strike), []);
});
test('her head goes round with her back, and stays on her shoulders', () => {
  for (let p = 0; p < 1; p += .01) { act('stealthGrappler', ANIM.leap, p); const bent = J[HP] - J[TP] * .5; assert.ok(Math.abs(bent) < 1.5, `the neck is bent ${bent.toFixed(2)} at ${p.toFixed(2)}`); }
});
test('between two throws she stands easy, and has sunk into the next one with the knife before her when it begins', async () => {
  const { thrower } = await import('../src/game/view/footPoses.ts'), bent = (since?: number) => { Object.assign(thrower, { up: true, left: 2, since }); act('stealthGrappler', ANIM.move, 0, 1); return Math.max(J[RK], J[LK]); };
  assert.ok(bent(100) > bent(50) + .2 && bent(100) > bent() + .2, [50, 100, undefined].map(n => bent(n).toFixed(2)).join(' ')); bent(100); assert.ok(thrower.armed);
  const waits = Float32Array.from(J); act('stealthGrappler', ANIM.crank, .001); for (let i = 0; i < 24; i++) assert.ok(Math.abs(J[i] - waits[i]) < .12, `joint ${i} goes from ${waits[i].toFixed(2)} to ${J[i].toFixed(2)} as the throw begins`); Object.assign(thrower, { up: false, left: 3, since: undefined });
});
test('her eyes stay on the man she throws at, from the wind-up until she has recovered', async () => {
  const { thrower } = await import('../src/game/view/footPoses.ts'); let worst = 0;
  for (const left of [3, 2, 1]) for (let p = 0; p < 1; p += .02) { thrower.left = left; act('stealthGrappler', ANIM.crank, p); const chest = joint(new Matrix4(), new Matrix4(), 0, 0, 0, J[TP], J[TY] + J[OW], J[TR]), face = new Vector3().setFromMatrixColumn(joint(new Matrix4(), chest, 0, 0, 0, J[HP] - J[TP] * .5, J[HW]), 2); worst = Math.max(worst, Math.acos(face.dot(new Vector3(0, -.08, 1).normalize())) * 57.3); }
  assert.ok(worst < 15, `${worst.toFixed(0)} degrees off him`); thrower.left = 3;
});
test('the goblin runs under its keg at a pace the eye can follow', () => {
  const w = newShares(), K = .4 /* as he is drawn in a battle */, speed = 3.6; choose(w, 1, 'powderGoblin', speed / K); const turns = speed / (strideOf(w, speed / K) * stepOf(.5, 'powderGoblin') * K); assert.ok(turns < 5.1, `${turns.toFixed(1)} strides a second`);
});
test('the staff does not swing as the necromancer is hit: it goes on from where he held it', async () => {
  const { StaffFall } = await import('../src/game/view/staffFall.ts'), art = new PeopleArt(), poles: Vector3[] = [], feet: Vector3[] = []; await (art['actors'] as never as Record<string, { load(n: string): Promise<void> }>).necromancer.load('necromancer');
  art['put'] = ((s: string, m: Matrix4) => { if (s === 'staff') { poles.push(new Vector3(0, 0, 1).transformDirection(m)); feet.push(new Vector3(0, 0, -1).applyMatrix4(m)); } }) as never;
  const walk = newWalk(), at = new Matrix4(), hit = 90; for (let t = 1; t < hit + 40; t++) { const e = t - hit, down = e >= 0; art.low = down ? new StaffFall().at(e / 60, new Vector3(), new Quaternion(), new Vector3(), 0, 1, 0) as never : undefined; for (const x of art.all) x.begin(); pen.reset(); art.draw('necromancer', at, down ? ANIM.down : ANIM.move, down ? e / 60 : 0, 0, walk, t / 60, 1 / 60, .41, 1, 0, 0, 1, [], t); }
  const swing = poles.slice(60).map((p, i, a) => i ? p.angleTo(a[i - 1]) : 0); if (process.env.SHOW) console.log(swing.map(s => s.toFixed(2)).join(' ')); assert.ok(Math.max(...swing) < .2, `it swings ${Math.max(...swing).toFixed(2)} in one tick`);
  const slid = Math.max(...feet.slice(60).map(f => f.distanceTo(feet[60]))); assert.ok(slid < .06, `its foot slides ${slid.toFixed(2)}`);
});
test('the rope lies over the top of the wall and never goes through the stone, whether somebody hangs on it or not', async () => { const { ropeOver } = await import('../src/game/view/rope.ts');
  for (const feet of [undefined, 0, 1, 2, 2.6, 3.2]) { const way = ropeOver(3.85, .26, .1, feet); for (let i = 1; i < way.length; i++) for (let k = 0; k <= 1; k += .05) { const out = way[i - 1][0] + (way[i][0] - way[i - 1][0]) * k, y = way[i - 1][1] + (way[i][1] - way[i - 1][1]) * k; assert.ok(y > 3.99 || out > .26, `${out.toFixed(2)} out at ${y.toFixed(2)}, feet at ${feet}`); } }
  // it bends at the hand that has hold of it, and at no moment jumps or goes into the wall
  const { holdsAt } = await import('../src/game/view/ropework.ts'); let was: number[][] = [], bent = 0; for (let e = 3.7; e > 1.05; e -= .0182) {
    const way = ropeOver(3.85, .26, .1, 3.88 - e * .96, holdsAt(e), -e), hands = way.slice(2, 4); assert.ok(way.every(([out, y], i) => i < 2 || out >= .29 && y >= .1 && y <= way[i - 1][1]), `in the stone, ${e.toFixed(2)} to go`); bent = Math.max(bent, ...hands.map(h => Math.abs(h[2])));
    was.forEach((o, i) => { if (i < 2 || i > 3) assert.ok(Math.hypot(...o.map((v, k) => v - way[i][k])) < .12, `the rope jumps, ${e.toFixed(2)} to go`); }); was = way; } assert.ok(bent > .04, `${bent.toFixed(3)} to the side`);
});
test('one who is called up starts from the very pose he lay dead in, whether it is played or looked up, and goes pale over a moment', async () => {
  const { watch } = await import('./over-wall.lab.ts'), r = record('orc', 30, 330); Object.assign(r, { scenario: { moats: [], groups: [], engines: [], solids: [], structures: [] }, blueprint: { pieces: [], fastenings: [], units: [], rubble: [], seed: 1 } }); r.bodies[0]!.died = 202; r.bodies.push({ ...r.bodies[0]!, slot: 1, id: 'z', type: 'zombie', born: 201, died: Infinity });
  for (const f of r.frames) { const xf = new Int16Array(2 * STRIDE); f.xf[8] = f.tick < 30 ? 0 : ANIM.down * 1500; xf.set(f.xf); xf.set(f.xf, STRIDE); xf[STRIDE + 8] = 0; f.n = 2; f.xf = xf; }
  const lies = async (id: string) => { const w = await watch(r, id), people = w.painter.people; people.gore = true; return (t: number) => { const d = w.see(t); return d && people['actors'][d.kind].lies(d.at).slice(0, 12).map(m => new Vector3().setFromMatrixPosition(m!)); }; };
  const dead = (await lies('a'))(201)!, one = await lies('z'), first = one(201)!, far = first.map((v, i) => v.distanceTo(dead[i])); assert.ok(Math.max(...far) < .02, `a joint is ${Math.max(...far).toFixed(2)} m from where it lay`);
  let was = first; for (let t = 202; t < 290; t++) { const now = one(t)!; for (const i of [5, 9]) assert.ok(now[i].distanceTo(was[i]) < .1, `a shin jumps ${now[i].distanceTo(was[i]).toFixed(2)} m at ${t}`); was = now; }
  const played = await lies('z'); let last; for (let t = 201; t <= 225; t++) last = played(t); (await lies('z'))(225)!.forEach((v, i) => assert.ok(v.distanceTo(last![i]) < .01, 'the same from cold'));
  assert.ok((await lies('a'))(208), 'the dead man is still to be seen, fading'); assert.ok(!(await lies('a'))(250), 'and then he is not');
});
test('an arrow does not sit the necromancer down on nothing: struck and alive he stays over his feet', async () => {
  const { watch } = await import('./over-wall.lab.ts'), r = record('necromancer', 200, 120); Object.assign(r, { scenario: { moats: [], groups: [], engines: [], solids: [], structures: [] }, blueprint: { pieces: [], fastenings: [], units: [], rubble: [], seed: 1 } });
  r.events = [{ tick: 60, type: 'hurt', id: 'a', contacts: [], observed: '', inferred: 'Struck', pos: [0, 0, 0] }]; const w = await watch(r, 'a'); let stood = 0, back = 0; for (let t = 40; t < 90; t++) { const { z } = w.see(t)!.hips; if (t === 60) stood = z; else if (t > 60) back = Math.max(back, stood - z); }
  assert.ok(back > .02 && back < .1, `his hips go back ${back.toFixed(2)} m`);
});
