import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loader } from '../src/game/view/gltf.ts';
import { animate, Look, skinned, stand } from '../src/game/view/infernalPlay.ts';
import { UNITS } from '../src/game/view/infernal/units.ts';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { D, RAPIER, Simulation, yard } from './people.lab.ts';
import { ANIM, HZ } from '../src/sim/tune.ts';
import { CLUBS, LOWER, RELEASE, UPROOTS } from '../src/sim/clubs.ts';
import { frameAt, indexOf, newRecording, pose, POSE } from '../src/game/recording.ts';
import { GX, GY, GZ, J, LA, LH, LK, OZ, RA, RH, RK, TP } from '../src/game/view/people.ts';
import { pryTimber } from '../src/game/view/breachMotion.ts';
import { holdTimber, onTimber, timberGrip } from '../src/game/view/timberGrip.ts';
import { rip, rises } from '../src/game/view/uproot.ts';
import { TornEarth } from '../src/game/view/tornEarth.ts';
import { beforePickup, club, clubPose, clubs, inHands, liftTimber, reachForBell, ringStance, ripping, takesClub } from '../src/game/view/clubwork.ts';
import { cutsIn, roomInCut } from '../src/game/view/notch.ts';
import { atWall, blow, strikeWith, wallStance } from '../src/game/view/wallBlow.ts';

const close = (a: number, b: number, tolerance = 1e-5) => assert.ok(Math.abs(a - b) < tolerance, `${a} vs ${b}`);
const body = (x: number, y: number, z: number, q = new Quaternion()) => new Float32Array([x, y, z, ...q.toArray()]);
function soles() {
  close(J[RA] + J[RH] + J[RK], 0);
  close(J[LA] + J[LH] + J[LK], 0);
}

test('both hands keep their places on moving timber and release in sequence as it breaks free', () => {
  const rest = body(0, 1.2, 0), actor = body(0, 1.75, 1.1);
  holdTimber(actor, actor, rest, rest, 2, .3, 2.4);
  const left = timberGrip.left.clone(), right = timberGrip.right.clone();
  assert.ok(left.y > right.y && left.x * right.x < 0);
  close(Math.hypot(left.x, left.z), .338, .002);
  close(onTimber(.55, true), 1); close(onTimber(.55, false), 1);
  pryTimber(.7, false); soles();
  const braced = J[OZ], lean = J[TP];
  const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), .42);
  const moved = body(.52, .85, -.2, turn);
  holdTimber(actor, body(.1, 1.7, 1), rest, moved, 2, .3, 2.4);
  const follow = (p: Vector3) => p.sub(new Vector3().fromArray(rest)).applyQuaternion(turn).add(new Vector3().fromArray(moved));
  close(timberGrip.left.distanceTo(follow(left)), 0);
  close(timberGrip.right.distanceTo(follow(right)), 0);
  assert.ok(onTimber(.65, false) < onTimber(.65, true));
  pryTimber(.7, false); soles();
  assert.ok(J[OZ] < braced - .1 && J[TP] < lean - .25);
  close(onTimber(.87, true), 0);
});

test('hands spread along a crossbar even if it was built end for end', () => {
  const actor = body(0, 1.8, 1);
  const grip = (sign: number) => {
    const bar = body(0, 1.25, 0, new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), sign * Math.PI / 2));
    holdTimber(actor, actor, bar, bar, 2, .2, 2.4);
    assert.ok(Math.abs(timberGrip.left.x - timberGrip.right.x) > .7);
    return timberGrip.left.clone();
  };
  close(grip(1).distanceTo(grip(-1)), 0);
});

// Play the real attack so the contact checks follow the simulation's
// chosen target, attack cadence and pickup event, even across a rewind.
type Attacker = 'axeman' | 'siegeGiant' | 'pitLord' | 'chainFiend' | 'hellsmith';
function startSiege(kind: 'rope' | 'iron', type: Attacker) {
  const bp = D('timber', [], null);
  for (let i = -4; i <= 4; i++) {
    const id = 'post-' + (i + 5);
    bp.pieces.push({ id, kind: 'post', x: .655 * i, y: 1.2, z: -2.4, yaw: 0, cut: [.6, 2.4, .6] });
    bp.fastenings.push({ id: 'f-' + (i + 5), a: id, b: 'ground', kind });
  }
  const sc = yard([{ type, t: 0, count: 1 }]), r = newRecording(1, bp, sc);
  return { sim: new Simulation(RAPIER, bp, sc), r };
}

function siege(kind: 'rope' | 'iron', type: Attacker = 'siegeGiant', limit = 1120) {
  const { sim, r } = startSiege(kind, type);
  try {
    while (sim.tick < limit && !sim.ended) sim.step();
    for (const d of sim.drains()) {
      for (const b of d.bodies) r.bodies[b.slot] = b;
      r.frames.push(...d.frames); r.events.push(...d.events); r.notes.push(...d.notes);
    }
  } finally { sim.free(); }
  return { r, idx: indexOf(r), actor: r.bodies.find(b => b.type === type)! };
}

test('a post torn out of the ground goes on from where it stood, including after a seek', () => {
  const { r, idx, actor: giant } = siege('rope');
  const grab = r.events.find(e => e.club === 'takes' && e.id === giant.id)!;
  assert.ok(grab);
  const log = r.bodies[idx.slot.get(grab.other!)!], t = grab.tick;
  assert.ok(grab.uproots && idx.ripped.includes(grab));
  const before = new Float32Array(POSE), stood = new Float32Array(POSE);
  pose(r, log.slot, t - 120, frameAt(r, t - 120), stood);
  pose(r, log.slot, t - .1, frameAt(r, t - .1), before);
  beforePickup(r, idx, log, t - .1, before);
  assert.ok(before[1] > stood[1] + .1, 'it has worked loose by then');
  assert.ok(Math.hypot(before[0] - stood[0], before[2] - stood[2]) < .03, 'but it has not left its place');
  const check = () => {
    takesClub(r, idx, giant, t - .1, ANIM.haul);
    assert.ok(!club.on && !rip.on && timberGrip.upright);
    assert.ok(!ripping(idx, giant, t - .1, ANIM.haul) && ripping(idx, giant, t, ANIM.haul), 'the recording of him still says he is pulling');
    takesClub(r, idx, giant, t, ANIM.uproot);
    assert.ok(club.on && rip.on && !club.fetching);
    const shaft = new Matrix4().makeScale(2.36, 2.36, 2.36);
    liftTimber(shaft);
    const held = clubPose(r, shaft, t)!;
    assert.equal(held.meta, log);
    assert.ok(new Vector3().fromArray(held.pose).distanceTo(new Vector3().fromArray(before)) < .01);
    assert.ok(Math.abs(new Quaternion().fromArray(held.pose, 3).dot(new Quaternion().fromArray(before, 3))) > .9999);
    // and all the way to his shoulder there is no jump in it
    const was = new Vector3(); let most = 0;
    for (let k = 0; k <= UPROOTS; k++) { takesClub(r, idx, giant, t + k, k < UPROOTS ? ANIM.uproot : ANIM.move); if (k < UPROOTS) rises(rip.p); if (k) most = Math.max(most, Math.hypot(J[GX] - was.x, J[GY] - was.y, J[GZ] - was.z)); was.set(J[GX], J[GY], J[GZ]); }
    assert.ok(most < .08, `the grip moves ${most} in a tick`);
  };
  check();
  takesClub(r, idx, giant, t + 50, ANIM.move);
  assert.ok(club.on && !club.fetching);
  check();
  takesClub(null, null, giant, 0, ANIM.move);
  assert.ok(!club.on && !club.fetching && !timberGrip.radius && !blow.tool);
});

test('the giant alternates hands at the recorded cut on a standing post and braces with the other palm', () => {
  const { r, idx, actor: giant } = siege('iron');
  const hits = r.frames.flatMap(f => f.exchanges ?? []).filter(x => x.from === giant.slot && x.result === 'chop');
  assert.ok(hits.length >= 2);
  let last;
  for (const hit of hits.slice(0, 2)) {
    takesClub(r, idx, giant, hit.tick, CLUBS.pound);
    assert.equal(blow.tool, 'fist');
    if (last !== undefined) assert.notEqual(blow.alternate, last);
    last = blow.alternate;
    wallStance(.55); soles();
    const fist = new Vector3(), palm = new Vector3();
    close(atWall(fist, .55, !last), 1); close(atWall(palm, .55, last), 1);
    close(fist.y, hit.pos[1] + .07);
    assert.ok(palm.y > fist.y + .8 && palm.y <= 2.4);
    close(blow.at.distanceTo(new Vector3(...hit.pos)), .3);
  }
  takesClub(r, idx, giant, hits[0].tick, ANIM.strike);
  assert.equal(blow.tool, undefined, 'duels never inherit a breach contact');
});

test('an axeman cuts the face he stands at and reaches deeper on each blow, also after seeking back', () => {
  const { r, idx, actor } = siege('iron', 'axeman');
  const hits = idx.exchanges.filter(e => e.from === actor.slot && e.result === 'chop');
  assert.ok(hits.length >= 4);
  const post = r.bodies[hits[0].to], a = new Float32Array(POSE);
  const tip = (i: number) => {
    const hit = hits[i];
    assert.equal(hit.to, post.slot);
    takesClub(r, idx, actor, hit.tick, ANIM.strike);
    assert.equal(blow.tool, 'axe');
    assert.ok(pose(r, post.slot, hit.tick + 3, frameAt(r, hit.tick + 3), a));
    const cuts = cutsIn(r, idx, post, hit.tick + 3, 1 - a[9]);
    assert.equal(cuts.length, 1);
    const c = cuts[0];
    const toward = new Vector3(Math.cos(c.side), 0, Math.sin(c.side)).applyQuaternion(new Quaternion().fromArray(a, 3));
    assert.ok(toward.dot(blow.back) > .999, 'the notch faces the blade');
    close(roomInCut(cuts, post.dims[0], c.at, c.side + Math.PI, .04), 0);
    const shaft = new Matrix4();
    strikeWith(shaft, new Matrix4(), .55, 1, 0);
    const edge = new Vector3(0, -.18, .7).applyMatrix4(shaft);
    const depth = edge.sub(blow.at).dot(blow.back) * -1;
    close(depth, .035 + blow.inset);
    return depth;
  };
  const first = tip(0), second = tip(1), fourth = tip(3);
  close(first, .035);
  assert.ok(second > first && fourth > second + .015);
  close(tip(0), first);
  close(tip(3), fourth);
  takesClub(null, null, actor, 0, ANIM.move);
  close(blow.inset, 0);
});

test('the edge, the maul and the end of a heavy log meet the target at impact, then spring clear', () => {
  const root = new Matrix4();
  blow.at.set(0, .5, 1.12); blow.back.set(0, 0, -1); blow.side.set(1, 0, 0); blow.height = .5;
  blow.alternate = false;
  for (const tool of ['axe', 'club', 'log'] as const) {
    blow.tool = tool;
    function tip(p: number, stone: boolean) {
      blow.stone = stone;
      const shaft = new Matrix4().makeTranslation(0, 1.2, .4);
      const slide = strikeWith(shaft, root, p, 1, 1.5);
      const z = tool === 'axe' ? .70 : tool === 'club' ? .68 : 1.5 - slide;
      return new Vector3(0, tool === 'axe' ? -.18 : 0, z).applyMatrix4(shaft);
    }
    const at = tip(.55, false);
    close(at.z, 1.12 - (tool === 'axe' ? -.035 : tool === 'log' ? .02 : .109));
    close(at.y, .5);
    if (tool === 'axe') close(tip(.73, false).distanceTo(at), 0);
    assert.ok(tip(.62, true).y > tip(.62, false).y + .09);
  }
  blow.tool = undefined;
});

test('the giant finishes lowering before reaching for the cord, then stays clear of the roof as he pulls', () => {
  for (const code of [ANIM.setDown, ANIM.setStone]) {
    for (let t = 0; t <= LOWER; t++) {
      const p = t / LOWER;
      assert.ok(clubs(code, p)); soles();
      if (t <= RELEASE) for (const right of [true, false]) close(reachForBell(p, right), 0);
    }
    assert.ok(reachForBell(.8, false) > reachForBell(.8, true));
    for (const right of [true, false]) close(reachForBell(1, right), 1);
  }
  for (const pull of [0, .25, .5, .75, 1]) {
    ringStance(pull); soles();
    // 1.30 m from the frame, a .51 m overhang. Allow room for the
    // head beyond the neck joint on the giant's 2.36-scale skeleton.
    const neck = 2.36 * (J[OZ] + .58 * Math.sin(J[TP]) + .01 * Math.cos(J[TP]));
    assert.ok(neck + .50 < 1.30 - .51);
  }
});

test('a giant sets down the same post before taking the bell rope, even on a rewind', () => {
  const { r, actor, idx } = siege('rope', 'siegeGiant', 2100);
  const grab = r.events.find(e => e.id === actor.id && e.club === 'takes')!;
  const drop = r.events.find(e => e.id === actor.id && e.club === 'drops')!;
  const ring = r.events.find(e => e.id === actor.id && e.type === 'capture-start')!;
  assert.ok(grab && drop && ring);
  assert.equal(drop.other, grab.other);
  assert.equal(drop.tick + LOWER - RELEASE, ring.tick);
  assert.equal(r.events.filter(e => e.id === actor.id && e.club).length, 2);
  const timber = r.bodies[idx.slot.get(grab.other!)!];
  const a = new Float32Array(POSE), check = (t: number, code: number, held: boolean) => {
    assert.ok(pose(r, actor.slot, t, frameAt(r, t), a));
    assert.equal(Math.floor(a[8]), code);
    takesClub(r, idx, actor, t, code);
    assert.equal(club.on, held);
    assert.equal(inHands(r, idx, timber.id, t), held);
  };
  check(ring.tick + 12, ANIM.capture, false);
  check(drop.tick - 8, ANIM.setDown, true);
  check(drop.tick, ANIM.setDown, false);
  assert.ok(pose(r, timber.slot, drop.tick, frameAt(r, drop.tick), a));
  close(a[1], timber.dims[0] + .085, .03);
  check(drop.tick + 6, ANIM.setDown, false);
  check(ring.tick + 60, ANIM.capture, false);
  assert.ok(pose(r, actor.slot, ring.tick, frameAt(r, ring.tick), a));
  const [x, , z] = a;
  for (const dt of [60, 240, 460]) {
    check(ring.tick + dt, ANIM.capture, false);
    assert.ok(Math.hypot(a[0] - x, a[2] - z) < .05, 'the giant should plant his feet at the rope');
  }
  assert.ok(pose(r, timber.slot, ring.tick + 60, frameAt(r, ring.tick + 60), a));
  close(a[1], timber.dims[0], .04);
  assert.ok(r.events.some(e => e.type === 'captured' && e.id === actor.id));
});

test('a guard interrupts the set-down without a phantom capture or duplicate club', t => {
  const { sim } = startSiege('rope', 'siegeGiant');
  t.after(() => sim.free());
  let first = 0, interrupted = false;
  while (!sim.ended && sim.tick < 1800) {
    sim.step();
    const u = sim.units.raiders[0];
    if (!u) continue;
    if (!first && u.pose === ANIM.setDown) first = sim.tick;
    if (first && sim.tick === first + 1) sim.units.summon('guard', u.x - 1.15, 0, u.z, 90);
    if (u.mem.armed) {
      if (first && u.pose !== ANIM.setDown) interrupted = true;
      assert.equal(u.cap, 0);
      assert.equal(u.ringRate, 0);
      assert.notEqual(u.pose, ANIM.capture);
    }
    if (u.cap) break;
  }
  assert.ok(interrupted);
  const events = sim.drains().flatMap(d => d.events);
  const drops = events.filter(e => e.club === 'drops');
  assert.equal(drops.length, 1);
  assert.ok(drops[0].tick > first + RELEASE);
  assert.equal(events.find(e => e.type === 'capture-start')?.tick, drops[0].tick + LOWER - RELEASE);
  const log = sim.body(drops[0].other!)!;
  assert.ok(!log.held && log.col.collisionGroups() !== 0);
  assert.equal(log.rb.gravityScale(), 1);
});

test('a giant lowers its starting boulder with both hands for one second before ringing, including on replay', t => {
  const bp = D('timber', [], null), sc = yard([{ type: 'siegeGiant', t: 0, count: 1 }]);
  const sim = new Simulation(RAPIER, bp, sc), r = newRecording(1, bp, sc);
  t.after(() => sim.free());
  let start = 0, carried = '';
  let planted: [number, number] | undefined;
  while (sim.tick < 2050 && !sim.ended) {
    sim.step();
    const u = sim.units.raiders[0];
    if (!u) continue;
    if (u.mem.holds) {
      carried = String(u.mem.stone);
      assert.equal(u.cap, 0);
      assert.equal(u.ringRate, 0);
      assert.notEqual(u.pose, ANIM.capture);
    }
    if (u.cap && !sim.result) {
      planted ??= [u.x, u.z];
      assert.ok(Math.hypot(u.x - planted[0], u.z - planted[1]) < .05, 'do not walk under the bell while ringing');
    }
    if (u.pose === ANIM.setStone) {
      if (!start) start = sim.tick;
      assert.equal(!!u.mem.holds, sim.tick - start < RELEASE);
      assert.equal(u.ringRate, 0);
    }
  }
  for (const d of sim.drains()) {
    for (const b of d.bodies) r.bodies[b.slot] = b;
    r.frames.push(...d.frames); r.events.push(...d.events);
  }
  const u = sim.units.raiders[0];
  assert.ok(start && carried);
  const stone = sim.body(carried)!;
  const drops = r.events.filter(e => e.id === u.id && e.type === 'drop');
  assert.equal(drops.length, 1);
  assert.equal(drops[0].other, carried);
  assert.equal(drops[0].tick, start + RELEASE);
  assert.equal(r.events.find(e => e.id === u.id && e.type === 'capture-start')?.tick, start + HZ);
  assert.ok(r.events.some(e => e.id === u.id && e.type === 'captured'));
  assert.ok(!stone.gone && stone.col.collisionGroups() !== 0);
  assert.equal(stone.rb.gravityScale(), 1);
  const a = new Float32Array(POSE);
  for (const dt of [72, 3, 21, RELEASE, 50, 72]) {
    const tick = start + dt, fi = frameAt(r, tick);
    assert.ok(pose(r, u.b.slot, tick, fi, a));
    assert.equal(Math.floor(a[8]), dt >= LOWER ? ANIM.capture : ANIM.setStone);
    assert.ok(pose(r, stone.slot, tick, fi, a));
    if (dt === 3) assert.ok(a[1] > 2.2);
    if (dt === 21) assert.ok(a[1] > 1 && a[1] < 1.7);
    if (dt >= RELEASE) close(a[1], stone.dims[0], .10);
  }
});

for (const kind of ['stone', 'boulder'] as const) {
  test('a giant nudged into the ring with a loose ' + kind + ' can put it down without blocking its own reach', t => {
    const bp = D('timber', [], null), sc = yard([], { repel: false });
    if (kind === 'stone') bp.pieces.push({ kind, id: 'stone-1', x: 0, y: .25, z: -5.98, yaw: 0 });
    const sim = new Simulation(RAPIER, bp, sc);
    t.after(() => sim.free());
    const g = sim.units.recruit('siegeGiant', 0, 3);
    g.mem.dealt = 1;
    const rock = kind === 'stone' ? sim.body('stone-1')! : sim.boulder([0, .34, -5.98], [0, 0, 0], 180, 'raid');
    if (kind === 'stone') rock.shifted = true;
    const groups = rock.col.collisionGroups();
    let shoved = false, start = 0;
    while (sim.tick < 900 && !g.cap) {
      sim.step();
      if (!shoved && g.mem.step === 'aim' && g.mem.holds) {
        assert.equal(g.mem.stone, rock.id);
        g.b.rb.setLinvel({ x: 0, y: 0, z: -1.8 }, true);
        shoved = true;
      }
      if (g.mem.holds) assert.equal(g.ringRate, 0);
      if (g.pose === ANIM.setStone && !start) start = sim.tick;
    }
    assert.ok(shoved && start && g.cap);
    assert.equal(sim.tick - start, LOWER);
    const drops = sim.drains().flatMap(d => d.events).filter(e => e.type === 'drop' && e.id === g.id);
    assert.equal(drops.length, 1);
    assert.equal(drops[0].other, rock.id);
    assert.equal(drops[0].tick, start + RELEASE);
    assert.ok(!rock.gone && !g.mem.holds && !g.mem.stone);
    assert.equal(rock.col.collisionGroups(), groups);
    assert.equal(rock.rb.gravityScale(), 1);
    close(sim.pos(rock)[1], kind === 'stone' ? .25 : rock.dims[0], .04);
  });
}

test('briefly losing reach just after release cannot shorten or restart the recovery', t => {
  const sc = yard([{ type: 'siegeGiant', t: 0, count: 1 }]), radius = sc.ring;
  const sim = new Simulation(RAPIER, D('timber', [], null), sc);
  t.after(() => sim.free());
  let start = 0;
  while (sim.tick < 1650 && !sim.units.raiders[0]?.cap) {
    // Exclude the giant from the capture area for two ticks.
    if (start) sim.s.ring = [RELEASE + 2, RELEASE + 3].includes(sim.tick - start) ? 0 : radius;
    sim.step();
    const g = sim.units.raiders[0];
    if (!start && g?.pose === ANIM.setStone) start = sim.tick;
    if (start && sim.tick === start + RELEASE + 3) assert.notEqual(g.pose, ANIM.setStone);
  }
  assert.ok(start && sim.units.raiders[0].cap);
  assert.equal(sim.tick, start + HZ);
  assert.equal(sim.drains().flatMap(d => d.events).filter(e => e.type === 'drop').length, 1);
});

test('a giant with empty hands can start ringing immediately', t => {
  const sc = yard([], { repel: false });
  const sim = new Simulation(RAPIER, D('timber', []), sc);
  t.after(() => sim.free());
  const g = sim.units.recruit('siegeGiant', sc.bell[0], sc.bell[2] + 1.48);
  g.mem.dealt = 1; // Arrive without a starting boulder.
  sim.step();
  assert.equal(g.pose, ANIM.capture);
  assert.ok(g.cap > 0);
  assert.equal(sim.drain().events.find(e => e.type === 'capture-start')?.tick, 1);
});

for (const kind of ['pitLord', 'hellsmith', 'chainFiend'] as const) {
  test(kind + ' plants both feet and catches the post with a hand or hook', async () => {
    const { r, actor } = siege('rope', kind, 780);
    const hit = r.events.find(e => e.id === actor.id && e.haul)!;
    assert.ok(hit);
    const gltf = await loader.parseAsync(Uint8Array.from(await readFile(new URL('../public/actors/' + kind + '.glb', import.meta.url))).buffer, '');
    const { rig } = skinned(gltf.scene, gltf.animations)!, j = rig.joints;
    const a = new Float32Array(POSE);
    const foot = (side: number) => new Vector3().setFromMatrixPosition((j['foot' + side] ?? j['ankle' + side]).world);
    for (const phase of [.55, .37, .55]) {
      const tick = hit.tick + Math.round(phase * (kind === 'chainFiend' ? 54 : 92));
      assert.ok(pose(r, actor.slot, tick, frameAt(r, tick), a));
      const l = new Look({ kind, body: actor, rec: r, tick, time: tick / 60, speed: 0, walked: 10, seats: 0, souls: 0, broken: false }, [], a);
      assert.equal(l.code, ANIM.haul);
      animate(rig, l, { ...UNITS[kind], finish: undefined });
      const feet = [foot(1), foot(-1)];
      animate(rig, l, UNITS[kind]);
      const palm = kind === 'chainFiend' ? new Vector3(.665, .423, .424) : kind === 'pitLord' ? new Vector3(.619, 1.09, .353) : new Vector3(.658, .765, .112);
      palm.applyMatrix4((j.tooth ?? j.hand1).matrix).applyMatrix4(stand(l, new Matrix4()));
      close(palm.distanceTo(timberGrip.left), 0, .025);
      close(foot(1).distanceTo(feet[0]), 0, .03);
      close(foot(-1).distanceTo(feet[1]), 0, .03);
    }
  });
}

test('the earth round a torn-out post is the same after a seek, and all of it lies still in the end', () => {
  const { r, idx } = siege('rope'), e = idx.ripped[0], art = new TornEarth(), at = new Float32Array(POSE);
  const shown = (tick: number) => {
    art.begin(); pose(r, idx.slot.get(e.other!)!, tick, frameAt(r, tick), at); art.sees(e.other!, at);
    let roots = 0; art.draw(r, idx, tick, false, (a, b) => { roots++; assert.ok(Number.isFinite(a.x + a.y + a.z + b.x + b.y + b.z)); });
    const all: number[] = []; art.group.traverse(o => { const m = o as { count?: number; instanceMatrix?: { array: ArrayLike<number> } }; if (m.instanceMatrix) all.push(...Array.from(m.instanceMatrix.array).slice(0, m.count! * 16)); });
    assert.ok(all.every(Number.isFinite)); return { all, roots };
  };
  const cracking = shown(e.tick - 30), burst = shown(e.tick + 12);
  assert.equal(cracking.roots, 0); assert.ok(burst.roots > 50 && burst.all.length > cracking.all.length);
  assert.deepEqual(shown(e.tick - 30).all, cracking.all); assert.deepEqual(shown(e.tick + 12).all, burst.all);
  const low = shown(e.tick + 190).all; for (let i = 13; i < low.length; i += 16) assert.ok(low[i] > -.3 && low[i] < 4);
  art.dispose();
});
