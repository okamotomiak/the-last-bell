// Draws the mounts and flyers with mountRig.ts, and tells the painter where a rider sits.
import * as T from 'three';
import { Closeup, DETAILED } from './closeup.ts';
import { Kin } from './lod.ts';
import { loader, Retry } from './gltf.ts';
import { animalModel, type AnimalModel, type Beast, type Body } from './beastRig.ts';
import { coat } from './wildlife.ts';
import type { BloodHistory } from './blood.ts';
import type { BodyMeta } from '../../sim/tune.ts';
import { ANIM } from '../../sim/tune.ts';
import { WING } from '../../sim/air.ts';
import { SEAT } from '../../sim/saddle.ts';
import { frameAt, indexOf, pose, POSE, since, type Recording } from '../recording.ts';
import { ClipRig, HorseRig, WyvernRig, type Clipped } from './clipRig.ts';
import { BatRig } from './batRig.ts';
import { HarpyRig } from './harpyRig.ts';
import { afoot, faced, over as goesOver, tilt, VanguardRig } from './vanguardRig.ts';
import { caught, fallAt, halves } from './dwarfHurt.ts';
import { Duels, type Duel } from './duels.ts';
import type { Big } from './dwarfBlows.ts';
import { DemolitionRig } from './demolitionRig.ts';
import { MageRig } from './mageRig.ts';
import { BEASTS, gaze, skin, strange, type Drawn } from './bigFoes.ts';
import { Kegs } from './kegs.ts';
import { Cables } from './cables.ts';
import { borne, HOOKS, mounts as mountsOn, type Backs } from './riding.ts';
import { REEL } from '../../sim/vanguard.ts';
import { GriffinRig } from './griffinRig.ts';
import { seedOf } from './cast.ts';
import { sole } from './contact.ts';
import { ablaze } from './ablaze.ts';
import { panics, thrashes } from './beastFire.ts';
import type { Noise } from './gait.ts';
import { Hooves } from './hooves.ts';
import { weightOver } from './crush.ts';
import { clears } from './lance.ts';
import { bereft, loses, mountOf } from './unhorsed.ts';
import { floorUnder, tornOff } from './creatureLimbs.ts';
import { cleft, fateAt, type Fate } from './gore.ts';
import { Ripped, type Cold, type Gone } from './ripped.ts';
import { hills, Talons } from './talons.ts';
import { cries, fights, loadPair, loadSky, skyAt } from './skyDuel.ts';
import { gapes } from './jaws.ts';
import { grips } from './grips.ts';
import { apart, beset, facedThen, flesh, flutter, frights, hangs, stance, starts, stooped, sweeps, takenSoon, tells, type Beset, type Claws, type Told } from './wings.ts';
import { CREATURES, lags, lastYaw, MountRig, stateAt, still, type Bones, type Creature, type State } from './mountRig.ts';

type Item = { mesh: AnimalModel; stamp: T.Vector4; cap?: T.SkinnedMesh };
type Pack = { base?: Body; near?: Closeup<Body>; /** its levels */ kin?: Kin; asked?: boolean; retry?: Retry; rig?: MountRig | ClipRig | HorseRig | WyvernRig | BatRig | HarpyRig | VanguardRig; pool: Item[]; used: number; /** posed for a moment that is not on the screen */ still?: AnimalModel };
/** Which parts of each hide take blood: head, forehand, legs. */
const ZONES: Partial<Record<Creature, string>> = { warhorse: 'float head=smoothstep(1.,1.3,q.z); float fore=smoothstep(0.,.4,q.z); float leg=1.-smoothstep(.8,1.2,q.y);', griffin: 'float head=smoothstep(1.4,1.8,q.y)*(1.-smoothstep(.4,.6,abs(q.x))); float fore=smoothstep(0.,.4,q.z); float leg=1.-smoothstep(.6,1.,q.y);', wyvern: 'float head=smoothstep(.45,.7,q.z); float fore=smoothstep(0.,.2,q.z); float leg=1.-smoothstep(.4,.8,q.y);' };
ZONES.bayHorse = ZONES.warhorse; ZONES.vanguard = ZONES.demolitionist = ZONES.mountainMage = 'float head=smoothstep(1.1,1.2,q.y); float fore=smoothstep(.75,.95,q.y); float leg=1.-smoothstep(.5,.7,q.y);'; const BIRD = 'float head=smoothstep(1.35,1.5,q.y); float fore=smoothstep(.9,1.1,q.y); float leg=1.-smoothstep(.4,.7,q.y);';
/** The second of two eagles is the darker one, so that they can be told apart. */
const DARK = /[02468]$/;
/** Who fights in the air (skyDuel.ts). */
const FIGHTS = new Set<string>(['giantEagle', 'wyvern', 'harpy']);
const up = new T.Vector3(0, 1, 0), now: State = still('harpy'), hers: State = still('harpy'), then: State = still('wyvern'), was = new Float32Array(POSE), late = new Float32Array(POSE), H = new T.Matrix4(), give = new T.Matrix4(), mid = new T.Vector3(), ease = (x: number) => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); }, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** The jerk that goes through whoever an eagle has just caught, and how it dies away. */
const jolt = (t: number) => t > 0 ? .32 * Math.exp(-3 * t) * Math.sin(9 * t) : 0;
/** How high a dwarf is on the ground, with what he has on his back, in metres. */
const THICK = .62;
export class Mounts {
  private packs = new Map<Creature, Pack>(); private talons = new Talons(); private seats = new Map<number, { type: Creature; at: T.Matrix4; x: number; z: number; yaw: number; gait: number; run: number; rise: number; heave: number; nose: number; rush: number; veer: number; air?: number; beat?: number }>(); private claws: Claws[] = []; private bats: { at: T.Vector3; side?: string }[] = []; private birds: { at: T.Vector3; side?: string }[] = []; private landers: { at: T.Vector3; side?: string; by: number }[] = []; private cried?: number; private group: T.Group; private ripped: Ripped; readonly cables: Cables; readonly hooves = new Hooves(); redraw?: () => void; /** what is heard of them */ noises: Noise[] = []; private told = new Map<number, Told>();
  constructor(group: T.Group) { this.group = group; this.ripped = new Ripped(group); this.cables = new Cables(group); this.kegs = new Kegs(group); }
  /** A demolitionist's barrel out of his hands. False until his model is there. */
  barrel(at: T.Vector3, turn: T.Quaternion): boolean { const base = this.request('demolitionist')?.base; if (base) this.kegs.put(base, at, turn); return !!base; }
  begin() { this.ripped.begin(); this.cables.begin(); this.kegs.begin(); this.riders.length = 0; for (const p of this.packs.values()) { p.near?.tick(p.used > 0); for (let i = 0; i < p.used; i++) p.pool[i].mesh.visible = false; p.used = 0; } this.seats.clear(); this.claws.length = this.bats.length = this.birds.length = this.landers.length = 0; }
  request(k: Creature) {
    let p = this.packs.get(k); if (p?.base || p?.asked) return p; if (!p) this.packs.set(k, p = { pool: [], used: 0 }); const pack = p; if (DETAILED.has(k)) pack.near ??= this.closer(k, pack); pack.asked = true;
    loader.loadAsync(`/actors/${k}.glb`).then(({ scene }) => { this.install(k, scene.children[0] as Body); this.redraw?.(); }).catch(e => { console.warn('No model yet for', k, e); (pack.retry ??= new Retry()).later(() => { pack.asked = false; this.redraw?.(); }); }); return p;
  }
  /** The detailed model has the joints of the light one but no clips. It borrows those, and the rig stays as it is. */
  private closer(k: Creature, pack: Pack) {
    return new Closeup<Body>(k, {
      now: () => pack.base, make: scene => scene.children[0] as Body, free: m => { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); },
      wear: base => {
        if (k === 'wyvern') gapes(base);
        if (pack.base) base.userData = pack.base.userData;
        this.clear(pack); pack.base = base; this.redraw?.();
      },
    });
  }
  /** Lets go of everything drawn from the model of a pack, but not of the model itself. */
  private clear(p: Pack) { p.still?.skeleton.dispose(); p.still?.material.dispose(); p.still = undefined; for (const { mesh } of p.pool) { this.group.remove(mesh); mesh.skeleton.dispose(); mesh.material.dispose(); } p.pool.length = p.used = 0; }
  install(k: Creature, base: Body) { const p = this.packs.get(k) ?? { pool: [], used: 0 } as Pack; p.base = base; p.kin?.dispose(); p.kin = new Kin(k, base, DETAILED.has(k) ? () => loader.loadAsync(`/campaign/detail/${k}.glb`).then(({ scene }) => { const fine = scene.children[0] as Body; if (k === 'wyvern') gapes(fine); return fine; }) : undefined); p.rig = k === 'griffin' && base.userData.clips ? new GriffinRig(base.userData as unknown as Bones & Clipped) : base.userData.clips ? new (k === 'vanguard' ? VanguardRig : k === 'demolitionist' ? DemolitionRig : k === 'mountainMage' ? MageRig : k === 'harpy' ? HarpyRig : 'Walk' in base.userData.clips ? HorseRig : 'Threat' in base.userData.clips ? WyvernRig : 'Swoop' in base.userData.clips ? BatRig : ClipRig)(base.userData as unknown as Clipped) : new MountRig(base.userData as unknown as Bones, k); const { joints, parents, rest } = base.userData; if (p.rig instanceof WyvernRig) { p.rig.flesh = flesh(base.geometry, joints, parents, joints.map((_, i) => new T.Vector3().fromArray(rest, i * 3))); gapes(base); } else if (p.rig instanceof VanguardRig) p.rig.learns(base.geometry); else if (p.rig instanceof ClipRig || p.rig instanceof BatRig) p.rig.flesh = flesh(base.geometry, joints, parents, joints.map((_, i) => new T.Vector3().fromArray(rest, i * 3))); this.packs.set(k, p); if (FIGHTS.has(k) && this.packs.has('giantEagle') && (this.packs.has('wyvern') || this.packs.has('harpy'))) { const seen = () => this.redraw?.(); loadSky().then(seen); if (this.packs.has('wyvern')) loadPair().then(seen); } }
  private kegs: Kegs; /** what a dwarf strikes at, as it was drawn before him */ drawn: Drawn = new Map();
  private riders: { mesh: AnimalModel; b: BodyMeta; tick: number; code: number; p: number; from: [T.Vector3, T.Vector3]; ghost: number }[] = [];
  /** Once everybody is drawn: the vanguards on the backs of others go where those backs are, and then the cables follow. */
  settle(r: Recording | null | undefined, backs: Backs, /** and those on the platform of a Dornak where that goes */ decks?: (on: string, at: T.Vector3, turn: T.Quaternion, w: number) => void) {
    if (r) for (const { mesh, b, tick, code, p, from, ghost } of this.riders) {
      const deck = decks && borne(indexOf(r), b.id, tick); if (deck) { decks(deck.on, mesh.position, mesh.quaternion, deck.w); mesh.updateMatrix(); }
      const on = mountsOn(indexOf(r), b.id, tick, backs, mesh.position, mesh.quaternion); if (on) mesh.updateMatrix(); if (ghost) continue; for (const v of from) v.applyMatrix4(mesh.matrix);
      this.cables.draw(r, b, tick, code, p, from, on && code === REEL.cling ? [HOOKS[0].clone().applyMatrix4(mesh.matrix), HOOKS[1].clone().applyMatrix4(mesh.matrix)] : undefined, this.drawn);
    }
    this.riders.length = 0;
  }
  /** How flat he lies by now under a stone, as low as that has come down on him, or under a giant, which does it at once: 0 to 1. */
  private squashed(r: Recording, b: BodyMeta, f: Fate, tick: number) {
    if (!f.flat || f.pressed === undefined || tick < f.pressed) return 0; const by = indexOf(r).wounds.get(b.id)?.findLast(w => w.last)?.by ?? '', on = (tick - f.pressed) / 60, lets = f.slow ? Math.min(1, Math.max(0, (1 - weightOver(r, b.slot, by, f.tick, tick) / THICK) / f.flat)) : 1;
    return f.flat * lets * (ease(on / (f.slow ? .15 : .1)) + .1 * Math.sin(Math.PI * Math.min(1, Math.max(0, (on - .12) / .25))));
  }
  /** The upper half of him, from where he stood to where it lies. The legs have been drawn already. */
  private falls(rig: VanguardRig, r: Recording, b: BodyMeta, f: Fate, tick: number, s: State, seed: number, tall: number, mesh: AnimalModel) {
    let k = this.felled.get(f); if (!k) { const m = this.cold(r, b.slot, f.tick)!; this.felled.set(f, k = { at: m.position.clone(), yaw: rig.face }); }
    const to = f.at![3] + f.yaw, { top } = halves(to - k.yaw), on = (tick - f.tick) / 60, far = 1.05 * (1 - Math.exp(-3.4 * on)), x = k.at.x + Math.sin(to) * far, z = k.at.z + Math.cos(to) * far, floor = Math.max(-.6, floorUnder(r, tick, x, z, k.at.y + .3));
    rig.blaze = r?.wounds?.length ? ablaze(indexOf(r).wounds.get(b.id), tick) : undefined; rig.sees(r, b.slot, tick); rig.tips = 0; rig.duel = undefined; rig.fights = 0; rig.fall = top; rig.caught = 1; const yaw = rig.face = k.yaw + top.turn * ease(on * 2.2); rig.pose({ ...s, dead: on, v: 0, climb: 0 }, ANIM.down, 0, tick / 60, seed, tall); rig.write(mesh.skeleton.bones);
    mesh.position.set(x, Math.max(floor, k.at.y - 4.9 * on * on), z); mesh.quaternion.setFromAxisAngle(up, yaw); mesh.updateMatrix();
  }
  private felled = new WeakMap<Fate, { at: T.Vector3; yaw: number }>();
  /** Where a dwarf stands and which way he turns, with whom he fights, how high his blow cuts something off if it does, and how far he is over. */
  private stout(rig: VanguardRig, r: Recording | undefined, b: BodyMeta, a: Float32Array, tick: number, duel: Duel | undefined, gore: boolean, mesh: AnimalModel, yaw0: number, yaw: number) {
    rig.blaze = r?.wounds?.length ? ablaze(indexOf(r).wounds.get(b.id), tick) : undefined; rig.sees(r, b.slot, tick); rig.tips = r ? tilt(a) : 0; const lain = Math.min(1, rig.tips * 5), foot = a[1] - b.dims[0] - b.dims[1], died = r && indexOf(r).down.get(b.id), gone = died !== undefined && died !== null && tick >= died, dead = gone ? (tick - died) / 60 : 0;
    if (r && (lain || gone)) { mesh.position.y = foot * (1 - lain) + sole(a, b.dims) * lain; const f = rig.fall = fallAt(r, b.slot, tick, tilt, goesOver, t => this.squares(r, b, t).drawn), was = f.yaw ?? faced(r, b.slot, tick, yaw0); rig.caught = caught(f, tick); const end = gore && gone ? fateAt(r, b.id, tick) : undefined; if (end?.half && end.at) rig.fall = halves(end.at[3] + end.yaw - was).legs; else if (end?.flat) /* it takes him down with it, and does not throw him */ rig.fall = { ...f, way: f.way === 'Down_Face_Hard' ? f.way : f.way.replace('_Hard', '') as typeof f.way, lasts: end.slow ? .4 : .27 }; yaw = yaw0 + wrap(was - yaw0) * (gone ? 1 : ease(rig.tips * 3)) + f.turn * ease(rig.sinks(dead) * 1.6); }
    rig.duel = duel; rig.fights = duel && r ? afoot(r, b.slot, tick) * (gone ? 1 : 1 - lain) : 0; Object.assign(rig.big, { by: 0, up: 0, opens: 0 }); if (!r) { rig.ends = undefined; return rig.face = yaw; }
    const ix = indexOf(r); const where = (foe: number | undefined, began: number, hands: string, which: number) => { const at = foe === undefined ? undefined : skin(new T.Vector3(), r, b.slot, foe, this.drawn, began, tick, which, hands === 'L' ? -1 : 1, hands === 'RL', mesh.position); return at?.sub(mesh.position).applyAxisAngle(up, -rig.face); };
    rig.ends = (began, hands, which) => { let meant: number | undefined; for (let i = since(ix.exchanges, began + 1); i < ix.exchanges.length && ix.exchanges[i].tick < began + 90; i++) { const e = ix.exchanges[i]; if (e.from !== b.slot || e.result === 'chop') continue; if (e.result === 'windup') { if (e.tick > began + 4) break; meant = e.to; continue; } return { ends: e.result, aim: where(e.to, began, hands, which), cleave: gore && e.result === 'hit' ? cleft(fateAt(r, r.bodies[e.to].id, Math.max(tick, e.tick)), e.tick) : undefined }; } return { aim: where(meant, began, hands, which) }; };
    const { on, x, z, yaw: to, big, gap, high, sum } = this.squares(r, b, tick, yaw0); Object.assign(rig.big, big); if (duel && sum) rig.duel = { ...duel, gap: gap / sum, height: high / sum }; mesh.position.x += x; mesh.position.z += z; return rig.face = gone ? yaw : yaw + wrap(to - yaw) * on * (1 - lain);
  }
  /** Where he stands and faces for the fight, how far off the other one is and how much of it is with a beast or a giant, is the mean of the last fifth of a second, so that he goes from one to the next and does not snap over. The ways he faced are added up from tick to tick, or half a turn could go either way round. gap and high are sums, over `sum`. */
  private squares(r: Recording, b: BodyMeta, tick: number, yaw0?: number) {
    const ix = indexOf(r), big: Big = { by: 0, up: 0, opens: 0 }; let from = 0, turned = 0, m = 0, x = 0, z = 0, n = 0, gap = 0, high = 0, sum = 0; for (let t = tick; t > tick - 12; t--) {
      if (t < b.born || !pose(r, b.slot, t, frameAt(r, t), late)) break; n++; const own = Math.atan2(2 * (late[3] * late[5] + late[4] * late[6]), 1 - 2 * (late[3] ** 2 + late[4] ** 2)); yaw0 ??= own; this.once.prepare(r, ix, t, frameAt(r, t), b.slot); const d = this.once.get(b.slot), w = d ? afoot(r, b.slot, t) * (1 - Math.min(1, tilt(late) * 5)) : 0;
      if (!d || !w) continue; if (strange(d.foe)) { const from = d.incoming && r.bodies[d.incoming.from]; big.by++; big.up += gaze(d.foe, d.gap); if (from && BEASTS.has(from.animal ?? from.type ?? '')) big.opens += d.guard; } gap += d.gap * w; high += d.height * w; sum += w; const by = wrap(d.facing + (d.twist ?? 0) /* with two in reach he turns to the one he fights, or his axe goes by between them */ - own) * d.turn * w, s = Math.sin(d.facing), c = Math.cos(d.facing); from = m++ ? from + wrap(own + by - from) : own + by; turned += from; x += (c * d.aside - s * d.back) * w; z -= (s * d.aside + c * d.back) * w;
    }
    if (big.by) { big.up /= big.by; big.by /= n; big.opens /= n; }
    yaw0 ??= 0; if (!m) return { on: 0, yaw: yaw0, drawn: yaw0, x: 0, z: 0, big, gap, high, sum }; const to = turned / m, on = m / n; return { on, yaw: to, drawn: yaw0 + wrap(to - yaw0) * on, x: x / n, z: z / n, big, gap, high, sum };
  }
  private once = new Duels();
  /** True once it is drawn. Until the model is there the painter puts something plain in its place. */
  draw(b: BodyMeta, a: Float32Array, tick: number, seed: number, ghost: number, heat: number, selected: boolean, r: Recording | null | undefined, blood: BloodHistory, gore: boolean, /** a dwarf: whom he fights */ duel?: Duel, fitting?: (kind:string, at:T.Matrix4, name:string)=>void): boolean {
    const k = b.type as Creature, pack = this.request(k); if (!pack.base || !pack.rig) return false;
    let it = pack.pool[pack.used++]; if (!it) { const mesh = animalModel(pack.base); mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = new T.Sphere(new T.Vector3(0, .8, 0), 5); it = { mesh, stamp: new T.Vector4() }; coat(mesh.material, k as unknown as Beast, it.stamp, ZONES[k] ?? BIRD); pack.pool.push(it); this.group.add(mesh); }
    it.mesh.geometry = pack.base.geometry; const { mesh, stamp } = it, { rig } = pack, live = !!r?.frames.length && b.slot >= 0, code = Math.floor(a[8] + 1e-3), tall = b.dims[0] + b.dims[1], sky = live && FIGHTS.has(k) ? skyAt(indexOf(r), b.slot, tick, indexOf(r).down.get(b.id)) : undefined;
    const s = live ? stateAt(r, b.slot, k, tick, seed, now) : Object.assign(now, still(k, tick / 60)), lies = Math.min(1, s.laid * 5), yaw0 = Math.atan2(2 * (a[3] * a[5] + a[4] * a[6]), 1 - 2 * (a[3] * a[3] + a[4] * a[4])), turn = live && code === ANIM.down ? lastYaw(r, b.slot) : yaw0, does = k === 'wyvern' && live && code !== ANIM.down ? s.blow || 0 : code, along = does && does === s.blow ? s.swung : a[8] - code; let yaw = turn;
    // A body that tips over keeps its lowest point; the horses are let down as they fall.
    const foot = a[1] - tall, y = rig instanceof HorseRig ? sole(a, b.dims) /* pushed over in the crowd it is still on the ground, and not in it */ : code !== ANIM.down ? foot : rig instanceof WyvernRig ? sole(a, b.dims) : foot * (1 - lies) + sole(a, b.dims) * lies;
    if (rig instanceof WyvernRig) rig.floor = live && (code === ANIM.down || s.air > .01 && (s.flare > .05 || s.up < 2)) ? floorUnder(r, tick, a[0], a[2], y + .3) - y : s.air > .5 ? -9 : 0;
    mesh.position.set(a[0], y, a[2]); if (rig instanceof VanguardRig) { rig.borne = live && (borne(indexOf(r), b.id, tick)?.w ?? 0) > .5; yaw = this.stout(rig, live ? r! : undefined, b, a, tick, duel, gore, mesh, yaw0, yaw); }
    if (rig instanceof WyvernRig) yaw += live && code !== ANIM.down && s.air < 1 ? stance(rig, r, b.slot, tick, does, along, yaw, 1 - s.air, mesh.position) : 0;
    if (rig instanceof WyvernRig) { rig.when = live && code !== ANIM.down ? by => { const o = stateAt(r, b.slot, k, tick + by, seed, then); return { s: o, code: o.blow, p: o.blow ? o.swung : 0 }; } : undefined; rig.steps = undefined; if (live && code !== ANIM.down) this.talons.hold(rig, r, b, tick, seed, mesh.position, yaw, this.noises); rig.hill = live && code !== ANIM.down && y < 5 ? hills(r, tick, mesh.position, yaw) : undefined; }
    if (k === 'griffin' && rig instanceof MountRig) { /* it sinks on its legs before it springs */ rig.ready = live && code !== ANIM.down && (s.air < .02 || s.up < .01) ? Math.min(1, stateAt(r, b.slot, k, tick + 16, seed, then).up * 60 / 16.2 * (then.air > .02 ? 1 : 0)) : 0; if (live && code !== ANIM.down) mesh.position.y -= lags(s); const near = live && code !== ANIM.down && (s.air > .01 || s.foot < 1), on = near ? floorUnder(r, tick, a[0], a[2], y + .3) : 0; if (near && s.foot < 1 && s.air < .99) mesh.position.y -= Math.max(0, y - on) * (1 - s.air) ** 1.7; rig.floor = near ? Math.min(0, on - mesh.position.y) : 0; }
    if (live && k === 'batSwarm') { yaw = flutter(r, b.slot, tick, s, yaw, mesh.position); if (rig instanceof BatRig) rig.floor = code === ANIM.down ? floorUnder(r, tick, a[0], a[2], a[1] + .1) - mesh.position.y : -9; if (code !== ANIM.down) this.bats.push({ at: mesh.position, side: b.side }); }
    const had = live && code !== ANIM.down ? apart(r, b.slot, k, tick, s, mesh.position, (h, t) => this.grip(r, h, t)) : undefined; if (live && (k === 'harpy' || k === 'giantEagle')) yaw = sweeps(r, b.slot, tick, yaw, mesh.position, s);
    if (live && k === 'wyvern') { const by = frights(s); if (by > .01 && y < 5) this.landers.push({ at: mesh.position, side: b.side, by }); }
    if (live && code === WING.dive && (k === 'harpy' || k === 'giantEagle')) this.birds.push({ at: mesh.position, side: b.side });
    if (live) { const told = this.told.get(b.slot); if (sky) cries(indexOf(r), b.slot, k, told?.tick ?? tick, tick, mesh.position, this.noises); this.told.set(b.slot, tells(sky && /Ground/.test(sky.clip) ? undefined /* it stands: no wings are heard */ : told, k, b.slot, tick, s, mesh.position, this.noises, r)); }
    let over = 0; const { rush } = s;
    if (rig instanceof HorseRig) { if (live) { this.hooves.hold(rig, r, b, tick, seed); loses(r, b.slot, tick); over = clears(r, b.slot, tick); rig.lift[0] += .24 * over; rig.lift[1] += .24 * over; } else { rig.reach.fill(0); rig.lift.fill(0); bereft.t = -1; } }
    if (rig instanceof HarpyRig) rig.sees(live ? r : undefined, b.slot, tick, sky?.w);
    s.rush = Math.min(rush, over ? -.8 * over : rush); rig.pose(s, does, along, tick / 60, seed, tall); s.rush = rush; if (sky && !(rig instanceof HorseRig || rig instanceof BatRig)) { const c = a[1] - mesh.position.y; fights(rig as MountRig /* it knows a harpy by her type */, sky.who, sky.row, sky.w, c, s.bank * (code === ANIM.down ? 0 : 1), a[1] < 40 ? floorUnder(r!, tick, a[0], a[2], a[1] + .3) - mesh.position.y : -9, sky.fell); } if (code === WING.clutch) grips(rig, pack.base.userData as unknown as Bones, s.bank, s.sway, s.grab);
    if (live && r!.wounds?.length && !(rig instanceof VanguardRig) && code !== WING.clutch) { const o = panics(ablaze(indexOf(r!).wounds.get(b.id), tick), k, code, tick / 60, seed, k === 'wyvern' ? .55 : k === 'harpy' ? 1 : .75); if (o) thrashes(rig, pack.base.userData, o, code === ANIM.down ? 1 : 1 - s.air); }
    rig.write(mesh.skeleton.bones); mesh.visible = true; if (rig instanceof HorseRig && rig.aside) mesh.position.add(mid.set(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(rig.aside)); mesh.quaternion.setFromAxisAngle(up, yaw); mesh.updateMatrix();
    if (fitting && rig instanceof VanguardRig) {
      const names = k === 'demolitionist' ? ['barrel'] : k === 'vanguard' ? ['axeL','axeR'] : ['chest'];
      for (const name of names) {
        const bone = mesh.skeleton.bones[pack.base.userData.joints.indexOf(name)];
        if (bone && bone.matrixWorld.determinant() > .001) fitting(k, new T.Matrix4().multiplyMatrices(mesh.matrix,bone.matrixWorld), name);
      }
    }
    if (rig instanceof VanguardRig && !(rig instanceof MageRig) && live) { const from: [T.Vector3, T.Vector3] = [rig.muzzle(0, new T.Vector3()), rig.muzzle(1, new T.Vector3())], p = rig.does.now.code === code ? rig.does.now.p : a[8] - code; this.riders.push({ mesh, b, tick, code, p, from, ghost }); }
    if (rig instanceof HorseRig || k === 'griffin' && rig instanceof MountRig) { const seat = this.seats.get(b.slot) ?? { type: k, at: new T.Matrix4(), x: 0, z: 0, yaw: 0, gait: 0, run: 0, rise: 0, heave: 0, nose: 0, rush: 0, veer: 0 }; rig.seat(seat.at, SEAT[k as keyof typeof SEAT]).premultiply(mesh.matrix); seat.x = a[0]; seat.z = a[2]; seat.yaw = yaw; seat.gait = s.gait; seat.run = Math.min(1, Math.abs(s.v) / 3.4) * (1 - s.air); seat.rise = Math.max(s.flare, s.rise) * .8; if (rig instanceof HorseRig) { seat.heave = Math.max(-.08, Math.min(.08, .8 * (seat.at.elements[13] - mesh.position.y - SEAT[k as keyof typeof SEAT] + .07 * seat.run))); seat.nose = rig.nose; seat.rush = s.rush; seat.veer = s.turn; } else { seat.air = s.air; seat.beat = s.beat; seat.veer = s.turn; /* leans into the climb, and every stroke shakes him */ seat.heave = .055 * s.air * s.flap * (1 - s.flare) * Math.sin(s.beat * 2 * Math.PI - 1.2); seat.nose = Math.max(-.8, -.5 * rig.ready - .55 * rig.thrown - .3 * s.flare * s.air + s.air * (-1.05 * Math.max(0, Math.min(1, Math.max(s.climb / 3, 1 - s.up * 2, .35 * s.flap))) * (1 - s.flare) + .32 * s.flap * Math.sin(s.beat * 2 * Math.PI - .4))) /* no farther, or his face is in its ruff */; } if (code !== ANIM.down) this.seats.set(b.slot, seat); }
    if (code === WING.clutch) { const { joints } = pack.base.userData, at = (j: string) => new T.Vector3().setFromMatrixPosition(mesh.skeleton.bones[joints.indexOf(joints.includes(j + 'L') ? j + 'L' : 'toes_L')].matrixWorld).add(new T.Vector3().setFromMatrixPosition(mesh.skeleton.bones[joints.indexOf(joints.includes(j + 'R') ? j + 'R' : 'toes_R')].matrixWorld)).multiplyScalar(.5).applyMatrix4(mesh.matrix); const hold = at('pad'); if (had) { /* she slips a hand's breadth through its claws before they close, and that jolts her */ hold.lerp(had, 1 - ease(s.held / .4)); hold.y -= .11 * ease((s.held - .28) / .12) * (1 - ease((s.held - .46) / .3)); } let low = live ? hold.y - 1.3 - floorUnder(r, tick, mesh.position.x, mesh.position.z, foot - (k === 'harpy' ? .35 : 1), .35 + .5 * ease(s.held / .6)) : 9; if (low < 0) { /* it cannot be lower than whoever stands there with its claws in their shoulders */ const by = Math.min(.9, -low) * s.grab; mesh.position.y += by; hold.y += by; low += by; mesh.updateMatrix(); } this.claws.push({ at: hold, yaw, swing: k === 'harpy' ? s.hang : s.hang * .5 + jolt(s.held - .36), lean: s.sway, x: a[0], z: a[2], held: s.held, faced: live ? facedThen(r, b.slot, tick, s) : undefined, stands: Math.max(had ? 0 : 1 - ease(s.held / .3), (1 - ease((low + .05) / .45)) * (k === 'harpy' ? 1 - ease(s.held / .4) : 1)), low }); }
    if (FIGHTS.has(k)) { const lost = live && gore && !ghost ? tornOff(r, b.id, tick) : []; this.ripped.wear(pack.base, it, b.id, lost, tick); if (lost.length) { const cold: Cold = (slot, t) => this.cold(r!, slot, t); for (const l of lost) if (!l.old) this.ripped.loose(r!, pack.base, b.slot, l, tick, cold); } }
    if (rig instanceof VanguardRig) { const f = live && gore && !ghost ? fateAt(r!, b.id, tick) : undefined, gone = f?.off && f.off !== 'body' && f.at && tick >= f.tick ? f as Gone : undefined; this.ripped.wear(pack.base, it, b.id, gone ? [gone] : [], tick); mesh.scale.setScalar(1); if (f?.flat && !gone) { const k = this.squashed(r!, b, f, tick); mesh.scale.set(1 + .4 * k, 1 - k, 1 + .4 * k); if (!f.slow && f.at) { /* the battle throws him clear, but he is under it */ mesh.position.x += f.at[0] - a[0]; mesh.position.z += f.at[2] - a[2]; mesh.position.y = f.at[1]; } mesh.updateMatrix(); } if (f?.half && f.at && tick >= f.tick) this.falls(rig, r!, b, f, tick, s, seed, tall, this.ripped.halved(pack.base, it)); if (gone) this.ripped.flies(r!, pack.base, b.slot, gone, tick, (slot, t) => this.cold(r!, slot, t)); }
    if (gore && !ghost) { blood.select(b.id, seed); stamp.copy(blood.stamp); } else stamp.setScalar(0);
    const mat = mesh.material; if (k === 'giantEagle') mat.color.setHex(DARK.test(b.id) ? 0xb8aeb2 : 0xffffff); this.sooty(mat, k === 'giantEagle', (live && !ghost && r!.wounds?.length && ablaze(indexOf(r!).wounds.get(b.id), tick)?.char) || 0); mat.emissive.set(heat > 0 ? 0xa32210 : heat < 0 ? 0x16542a : selected ? 0x3a2208 : 0); mat.opacity = 1 - ghost; if (mat.transparent !== !!ghost) { mat.transparent = !!ghost; mat.needsUpdate = true; } mesh.castShadow = !ghost; pack.kin?.fit(mesh, selected); return true;
  }
  /** Burnt black. The models are lent from one to the next, so the colour is put back as well. */
  private sooty(mat: T.Material & { color: T.Color }, fresh: boolean, char: number) { const was: T.Color = fresh ? mat.color : mat.userData.clean ??= mat.color.clone(); mat.color.copy(was).multiplyScalar(1 - .85 * char); }
  /** One of those who fight in the air, or a dwarf, as it is drawn at another tick, on a model that is never shown. */
  private cold(r: Recording, slot: number, tick: number): AnimalModel | undefined {
    const b = r.bodies[slot], k = b.type as Creature, pack = this.packs.get(k), { rig, base } = pack ?? {}; if (!base || !rig || rig instanceof HorseRig || rig instanceof BatRig || !pose(r, slot, tick, frameAt(r, tick), was)) return;
    const mesh = pack!.still ??= animalModel(base), tall = b.dims[0] + b.dims[1], code = Math.floor(was[8] + 1e-3), s = stateAt(r, slot, k, tick, seedOf(b.id), hers), sky = skyAt(indexOf(r), slot, tick, indexOf(r).down.get(b.id));
    const face = Math.atan2(2 * (was[3] * was[5] + was[4] * was[6]), 1 - 2 * (was[3] * was[3] + was[4] * was[4])); let yaw = face; mesh.position.set(was[0], was[1] - tall, was[2]);
    if (rig instanceof VanguardRig) { this.once.prepare(r, indexOf(r), tick, frameAt(r, tick), slot); const own = this.once.get(slot); yaw = this.stout(rig, r, b, was, tick, own && { ...own }, true, mesh, face, code === ANIM.down ? lastYaw(r, slot) : face); }
    if (rig instanceof WyvernRig) { rig.floor = -9; rig.when = rig.steps = rig.hill = undefined; } if (rig instanceof HarpyRig) rig.sees(r, slot, tick, sky?.w); rig.pose(s, code, was[8] - code, tick / 60, seedOf(b.id), tall); if (sky) fights(rig as MountRig /* it knows a harpy by her type */, sky.who, sky.row, sky.w, tall, s.bank * (code === ANIM.down ? 0 : 1), floorUnder(r, tick, was[0], was[2], was[1] + .3) - was[1] + tall, sky.fell); rig.write(mesh.skeleton.bones);
    mesh.quaternion.setFromAxisAngle(up, yaw); mesh.updateMatrix(); return mesh;
  }
  /** Where from the middle of a harpy the claws are with which she held somebody at a tick. */
  private grip(r: Recording, h: BodyMeta, tick: number) {
    const pack = this.packs.get('harpy'), rig = pack?.rig, tall = h.dims[0] + h.dims[1]; if (!(rig instanceof HarpyRig)) return mid.set(0, -.9, 0);
    rig.sees(r, h.slot, tick); rig.pose(stateAt(r, h.slot, 'harpy', tick, seedOf(h.id), hers), WING.clutch, .8, tick / 60, seedOf(h.id), tall); grips(rig, pack!.base!.userData as unknown as Bones, hers.bank, hers.sway, hers.grab); return rig.claws(mid).setY(mid.y - tall);
  }
  /** Where the soles of this rider belong, and how far they are turned from the way the mount goes. Its mount is the first of its kind enlisted after them. */
  ride(b: BodyMeta, a: Float32Array, r: Recording): { at: T.Matrix4; turn: number; gait: number; run: number; rise: number; heave: number; nose: number; rush: number; veer: number; air?: number; beat?: number } | undefined {
    const s = this.seats.get(mountOf(r, b)); return s && Math.hypot(s.x - a[0], s.z - a[2]) < .7 ? { at: H.copy(s.at).multiply(give.makeTranslation(0, -s.heave, 0)), turn: wrap(Math.atan2(2 * (a[3] * a[5] + a[4] * a[6]), 1 - 2 * (a[3] * a[3] + a[4] * a[4])) - s.yaw), gait: s.gait, run: s.run, rise: s.rise, heave: s.heave, nose: s.nose, rush: s.rush, veer: s.veer, air: s.air, beat: s.beat } : undefined;
  }
  /** The bats in the face of whoever stands here. Their feet stay where they are: they sway from the hips (ducks). */
  beset(b: BodyMeta, at: T.Vector3, q: T.Quaternion, tall: number, tick: number): Beset | undefined {
    if (this.birds.length && !b.animal) { const on = stooped(this.birds.filter(k => k.side !== b.side).map(k => k.at), at.x, at.y - tall / 2, at.z, 2 * Math.atan2(q.y, q.w)); if (on) return on; }
    if (this.landers.length && !b.animal) { const on = starts(this.landers.filter(k => k.side !== b.side), at.x, at.y - tall / 2, at.z, 2 * Math.atan2(q.y, q.w)); if (on) { if (on.by > .5 && on.by < .95 && !(tick - (this.cried ?? -999) < 90 && tick >= this.cried!) && this.noises.length < 64) { this.cried = tick; this.noises.push({ what: 'startle', type: b.type ?? '', x: at.x, y: at.y, z: at.z, speed: 1 }); } return on; } }
    if (!this.bats.length || b.animal) return; const yaw = 2 * Math.atan2(q.y, q.w), on = beset(this.bats.filter(k => k.side !== b.side).map(k => k.at), at.x, at.y - tall / 2, at.z, yaw, tall); if (on) on.bow = b.type === 'archer' || b.type === 'bowman' || b.type === 'orcbow'; return on;
  }
  /** Where the soles of somebody in the claws of a flyer are: they hang by the shoulders. */
  carried(a: Float32Array, tall: number, r?: Recording | null, slot = -1, tick = 0): T.Matrix4 | undefined { return r && slot >= 0 && this.birds.length ? takenSoon(r, slot, tick, a, tall, H) ?? this.clutched(a, tall) : this.clutched(a, tall); }
  private clutched(a: Float32Array, tall: number) { return this.claws.length && Math.floor(a[8] + 1e-3) === ANIM.cower && a[8] - ANIM.cower > .8 ? hangs(this.claws, a, tall, H) : undefined; }
  dispose() { this.ripped.dispose(); this.cables.dispose(); this.kegs.dispose(); for (const p of this.packs.values()) { p.near?.end(); p.kin?.dispose(); if (p.base) { p.base.geometry.dispose(); p.base.material.map?.dispose(); p.base.material.dispose(); } this.clear(p); } this.packs.clear(); }
}
