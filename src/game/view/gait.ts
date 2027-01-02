// People walk, jog and limp with motion recorded from people. The fitted meshes get a finer skeleton at load,
// and one blended stride is played at the walker's own speed, in the manner of whoever it is.
import { hypot2 } from '../hypot.ts';
import * as T from 'three';
import * as TAKES from './gait-data.ts';
import { ANIM } from '../../sim/tune.ts';
import { STRIDE } from './giant-data.ts';
import { MARCHING } from './pike-data.ts';
import { LEVELLING, LOPING } from './crossbow-data.ts';
import { DASHING, STALKING } from './grappler-data.ts';
import { STRIDES as OTHERS } from './folk-data.ts';
import { GUARD_STRIDES } from './guard-data.ts';
import { PICK_RUN, PICK_WALK } from './sapper-data.ts';
import { TOLLING } from './necromancer-data.ts';
import { actorName } from './cast.ts';

const STEPS = 32, ROW = 89;
const THIGH = .41, SHIN = .333;
export const TOE_Z = .125;
const TOE_Y = -.085; // ball of the foot, from the ankle
export const GAIT_JOINTS = 28;
// Slots 0 to 17 keep their meaning in actors.ts. These follow the chest, wrists and boots unless a stride moves them.
const PELVIS = 18, SPINE1 = 19, SPINE2 = 20, CLAV_R = 21, CLAV_L = 22, NECK = 23, TWIST_R = 24, TWIST_L = 25, TOE_R = 26, TOE_L = 27;
/** Which finer joints ride on an ordinary one when no stride moves them. */
export const RIDERS: Record<number, number[]> = { 0: [PELVIS, SPINE1, SPINE2, CLAV_R, CLAV_L, NECK], 3: [TWIST_R], 7: [TWIST_L], 14: [TOE_R], 15: [TOE_L] };

const home = (slot: number) => slot < 18 ? slot : +Object.keys(RIDERS).find(k => RIDERS[+k].includes(slot))!;

type Skin = Pick<T.BufferGeometry, 'attributes'>;
const ss = T.MathUtils.smoothstep;
/** Share the rigid trunk, forearm and boot weights out over the finer skeleton. The rest pose does not change.
    plate: a breastplate. It turns as one piece above the belt, where a tunic bends all the way up. */
export function refine(g: Skin, binds: T.Matrix4[], plate = false) {
  const { position, _bones: ids, _blend: weights } = g.attributes, p = new T.Vector3(), w = new Map<number, number>();
  const at = (i: number, bind: number) => p.fromBufferAttribute(position as T.BufferAttribute, i).applyMatrix4(binds[bind]);
  const split = (from: number, to: number, share: number) => {
    const v = w.get(from)!;
    if (share <= .01) return;
    w.set(from, v * (1 - share));
    w.set(to, v * share);
  };
  for (let i = 0; i < position.count; i++) {
    w.clear();
    for (let k = 0; k < 4; k++) {
      const v = weights.getComponent(i, k), id = ids.getComponent(i, k);
      if (v > 0) w.set(id, (w.get(id) ?? 0) + v);
    }
    const trunk = w.get(0);
    if (trunk) {
      const { x, y } = at(i, 0), out = Math.abs(x);
      const a = ss(y, .04, .17), b = a * (plate ? ss(y, .08, .2) : ss(y, .17, .31)), c = b * (plate ? ss(y, .12, .24) : ss(y, .3, .43));
      const neck = c * ss(y, .485, .56) * (1 - ss(out, .09, .15));
      const clav = (c - neck) * ss(out, .055, .17) * ss(y, .33, .45);
      w.delete(0);
      for (const [id, v] of [[PELVIS, 1 - a], [SPINE1, a - b], [SPINE2, b - c], [NECK, neck], [0, c - neck - clav], [x < 0 ? CLAV_R : CLAV_L, clav]])
        if (v > .004) w.set(id, v * trunk);
    }
    if (w.has(3)) split(3, TWIST_R, ss(-at(i, 3).y, .07, .235));
    if (w.has(7)) split(7, TWIST_L, ss(-at(i, 7).y, .07, .235));
    if (w.has(14)) split(14, TOE_R, ss(at(i, 5).z, TOE_Z - .025, TOE_Z + .025));
    if (w.has(15)) split(15, TOE_L, ss(at(i, 9).z, TOE_Z - .025, TOE_Z + .025));
    // A corner holds four joints. Fold the smallest part back into its own family, so every original joint keeps its share.
    while (w.size > 4) {
      const parts = [...w].sort((m, n) => m[1] - n[1]);
      const [id, v] = parts.find(([a]) => parts.some(([b]) => b !== a && home(a) === home(b)))!;
      w.delete(id);
      const kin = parts.findLast(([b]) => b !== id && home(b) === home(id))![0];
      w.set(kin, w.get(kin)! + v);
    }
    const best = [...w].sort((m, n) => n[1] - m[1]), sum = best.reduce((n, m) => n + m[1], 0);
    // Four byte weights that still add up to exactly 255.
    let left = 255;
    for (let k = 3; k >= 0; k--) {
      const v = k ? Math.round(255 * (best[k]?.[1] ?? 0) / sum) : left;
      left -= v;
      ids.setComponent(i, k, best[k]?.[0] ?? 0);
      weights.setComponent(i, k, v / 255);
    }
  }
}

const read = (clip: { data: string }) => {
  const bytes = Uint8Array.from(atob(clip.data), c => c.charCodeAt(0));
  return Float32Array.from(new Int16Array(bytes.buffer), (v, i) => v / (i % ROW < 9 ? 8192 : 32767));
};
/** Column of each joint's turn within a row, after root and ankles. */
const Qs = { pelvis: 9, spine1: 13, spine2: 17, chest: 21, neck: 25, head: 29, clavR: 33, clavL: 37, uaR: 41, uaL: 45, faR: 49, faL: 53,
  haR: 57, haL: 61, thR: 65, thL: 69, ftR: 73, ftL: 77, toR: 81, toL: 85 };
type Joint = keyof typeof Qs | 'shR' | 'shL';

const JOINTS = [...Object.keys(Qs), 'shR', 'shL'] as Joint[], ARMLESS = JOINTS.filter(s => !/^(clav|ua|fa|ha)/.test(s));
const WAS = Object.fromEntries(JOINTS.map(s => [s, new T.Matrix4()])) as Record<Joint, T.Matrix4>;

const STRIDES = { ...OTHERS, ...GUARD_STRIDES };
type Folk = keyof typeof STRIDES;
type Take = Folk | 'walk' | 'jog' | 'march' | 'heavy' | 'shamble' | 'limp' | 'hurt' | 'giant' | 'pike' | 'stalk' | 'level' | 'dash' | 'lope' | 'picks' | 'pickRun' | 'toll';
interface Clip { /** how high the hips ride on average */ hips: number; stride: number; speed: number; /** how far its steps may be drawn out */ most: number; data: Float32Array; /** how firmly each boot stands at each step, right then left */ down: Float32Array }
/** Strides out of the animated models of those who have one of their own. */
const OWN: Partial<Record<Take, typeof STRIDE>> = { giant: STRIDE, pike: MARCHING, stalk: STALKING, dash: DASHING, level: LEVELLING, lope: LOPING, picks: PICK_WALK, pickRun: PICK_RUN, toll: TOLLING, ...STRIDES };
const runs = (name: string) => /^(jog|dash|lope)$|Run$/.test(name);
function clip(name: Take, most: number): Clip {
  const take = OWN[name] ?? TAKES[name.toUpperCase() as keyof typeof TAKES], { stride, speed } = take, data = read(take), down = new Float32Array(STEPS * 2), soft = runs(name) ? 1 : 2;
  // Those who recorded it had a hand on the ladder all the way. Ours has one arm free, and that swings like anybody's.
  if (name.startsWith('ladder.')) { const free = read(runs(name) ? TAKES.JOG : TAKES.WALK); for (let i = 0; i < STEPS; i++) data.set(free.subarray(i * ROW + Qs.clavR, i * ROW + Qs.clavR + 32), i * ROW + Qs.clavR); }
  for (let s = 0; s < 2; s++) {
    // The ball of the foot: it stays put from the moment the boot is flat until the toes leave.
    const ball = Array.from({ length: STEPS }, (_, i) => new T.Vector3(0, TOE_Y, TOE_Z).applyQuaternion(new T.Quaternion().fromArray(data, i * ROW + (s ? Qs.ftL : Qs.ftR))).add(new T.Vector3().fromArray(data, i * ROW + 3 + s * 3)));
    const y = (i: number) => ball[(i + STEPS) % STEPS].y, z = (i: number) => ball[(i + STEPS) % STEPS].z;
    const floor = Math.min(...Array.from({ length: STEPS }, (_, i) => y(i)));
    // What stands goes back under the body exactly as fast as the body goes on.
    const stands = Array.from({ length: STEPS }, (_, i) => +(Math.abs((z(i + 1) - z(i - 1)) * STEPS / 2 / stride + 1) < .3 && y(i) < floor + .03));
    // The weight goes over from one boot to the other little by little, or the head would jerk.
    for (let i = 0; i < STEPS; i++) for (let j = -soft; j <= soft; j++) down[i * 2 + s] += stands[(i + j + STEPS) % STEPS] / (2 * soft + 1);
  }
  let hips = 0;
  for (let i = 0; i < STEPS; i++) hips += data[i * ROW + 1] / STEPS;
  return { hips, stride, speed, most, data, down };
}
/** The same stride seen in a mirror, half a stride on so that the right boot still leads: the other leg is the bad one. */
function mirror(c: Clip): Clip {
  const data = new Float32Array(c.data.length), down = new Float32Array(c.down.length);
  for (let i = 0; i < STEPS; i++) {
    const o = i * ROW, h = (i + STEPS / 2) % STEPS, to = (k: number, from: number, n: number) => { for (let j = 0; j < n; j++) data[o + k + j] = c.data[h * ROW + from + j] * (n === 3 ? (j ? 1 : -1) : j === 1 || j === 2 ? -1 : 1); };
    to(0, 0, 3); to(3, 6, 3); to(6, 3, 3);
    for (const k in Qs) to(Qs[k as keyof typeof Qs], Qs[(k.endsWith('R') ? k.slice(0, -1) + 'L' : k.endsWith('L') ? k.slice(0, -1) + 'R' : k) as keyof typeof Qs], 4);
    down[i * 2] = c.down[h * 2 + 1]; down[i * 2 + 1] = c.down[h * 2];
  }
  return { ...c, data, down };
}
// A shamble goes no further than this, or with the long steps of the dead the hips would sink to the knees at every one.
const shamble = clip('shamble', 1.1), limp = clip('limp', 1.6);
const FOLK = Object.keys(STRIDES) as Folk[], MOST: Partial<Record<Folk, number>> = { 'shield.Shield_Walk': 1.9, 'ladder.Pair_Carry_Front': 1.6, 'ladder.Pair_Carry_Rear': 1.6 };
const NAMES = ['walk', 'jog', 'march', 'heavy', 'hurt', 'shamble', , 'limp', , 'giant', 'pike', 'stalk', 'level', 'dash', 'lope', 'toll', ...FOLK, 'picks', 'pickRun'] as (Take | undefined)[];
const CLIPS = [clip('walk', 1.1), clip('jog', 1.03), clip('march', 1.35), clip('heavy', 1.45), clip('hurt', 1.35), shamble, mirror(shamble), limp, mirror(limp), clip('giant', 1.5), clip('pike', 1.2), clip('stalk', 1.2), clip('level', 1.35), clip('dash', 1), clip('lope', 1), clip('toll', 1.35), ...FOLK.map(n => clip(n, runs(n) ? 1.06 : MOST[n] ?? 1.35)), clip('picks', 1.3), clip('pickRun', 1.15)];
const HURT = 4, SHAMBLE = 5, LIMP = 7;
type Shares = Partial<Record<Take, number>>;
/** How a kind of person moves: at a walk, at a jog, where one turns into the other, and what the trunk and arms keep of another walk. */
interface Manner { walk: Float32Array; jog: Float32Array; run: number; upper?: Float32Array; keep: number; /** about this pace they come from another walk into this one */ slow?: Float32Array; under: number }
const shares = (o: Shares) => Float32Array.from(CLIPS, (_, i) => o[NAMES[i]!] ?? 0);
const manner = (walk: Shares, jog: Shares, run: number, upper?: Shares, keep = 0, slow?: Shares, under = 0): Manner => ({ slow: slow && shares(slow), under, walk: shares(walk), jog: shares(jog), run, upper: upper && shares(upper), keep });
const plain = manner({ walk: 1 }, { jog: 1 }, 1.75);
const soldier = manner({ walk: .65, march: .35 }, { jog: 1 }, 1.66);
const burdened = manner({ heavy: .5, walk: .5 }, { jog: 1 }, 1.81, { heavy: .5, walk: .5 }, .3);
const pike = manner({ pike: 1 }, { jog: 1 }, 2.75); // his own march, with the pike across his body: he hurries in long steps and does not trot under four metres of ash
const sly = manner({ stalk: 1 }, { dash: 1 }, 1.66); // her own walk and run
const bolts = manner({ level: 1 }, { lope: 1 }, 1.66); // his own, with the crossbow level before him
const digs = manner({ picks: 1 }, { pickRun: 1 }, 1.66); // his own, low and with the pick in his right hand
const giant = manner({ giant: 1 }, { giant: 1 }, 9); // his own walk, and he never runs
const dead = manner({ shamble: 1 }, { jog: .68, limp: .32 }, 1.57, { shamble: .5, limp: .5 }, .8);
/** Those with strides of their own out of the animated sets: how they walk, how they run and where one turns into the other, and how they go when slow. */
const own1 = (walk: Folk, run: Folk, at: number, slow?: Folk, under = 0) => manner({ [walk]: 1 }, { [run]: 1 }, at, undefined, 0, slow && { [slow]: 1 }, under);
const orc = own1('orc.Walk', 'orc.Run', 1.72), crew = own1('crew.Walk', 'crew.Run', 1.75), house = (stroll: Folk) => own1(stroll, 'villager.Run', 1.75, 'villager.Walk', .66);
const lugs = (walk: Folk, run: Folk = 'villager.Run') => own1(walk, run, 1.95);
/** The necromancer has a walk of his own, and never runs. */
const tolling = manner({ toll: 1 }, { toll: 1 }, 9);
/** By kind, and after it what they are about. A plus is for every other one, who has another way of going about it. */
const manners: Record<string, Manner | undefined> = {
  'orc:strike': own1('orc.Advance', 'orc.Run', 1.72), 'shield:wall': own1('shield.Shield_Walk', 'shield.Run', 1.9), 'crew:loot': lugs('crew.Shoulder_Carry', 'crew.Run'), 'crew+:loot': lugs('crew.Shoulder_Carry_2', 'crew.Run'),
  'ladder:carry': own1('ladder.Shoulder_Carry', 'ladder.Carry_Run', 2.05, 'ladder.Pair_Carry_Front', 1.05), 'ladder+:carry': own1('ladder.Shoulder_Carry', 'ladder.Carry_Run', 2.05, 'ladder.Pair_Carry_Rear', 1.05), mason: own1('mason.Walk', 'mason.Run', 1.75), crew, villager: house('villager.Walk_Brisk'),
  goodwife: house('villager.Walk_Brisk'), 'goodwife+': house('villager.Strut'), man: house('farmer.Walk_Axe'), 'man+': house('farmer.Strut'), 'goodwife:duck': own1('villager.Duck_Walk', 'villager.Run', 2.3), 'man:duck': own1('villager.Duck_Walk', 'villager.Run', 2.3),
  'goodwife:carry': lugs('villager.Carry_Sheaf'), 'goodwife:water': lugs('villager.Carry_Bucket'), 'man:carry': lugs('farmer.Carry_Sack'), 'man:water': lugs('villager.Carry_Bucket'),
  guard: own1('guard.Walk', 'guard.Run', 1.66), footman: manner({ 'footman.Walk': .55, walk: .15, march: .3 }, { 'footman.Run': .25, jog: .75 }, 1.66), captain: own1('captain.March', 'captain.Run', 1.66), knight: own1('knight.Walk', 'knight.Run', 1.6), crossbow: bolts, shield: own1('shield.Walk', 'shield.Run', 1.72), axeman: own1('axeman.Walk', 'axeman.Run', 1.72), 'axeman:strike': own1('axeman.Advance', 'axeman.Run', 1.72), longbow: own1('archer.Walk', 'archer.Run', 1.75), archer: own1('archer.Walk', 'archer.Run', 1.75), bowman: own1('bowman.Walk', 'bowman.Run', 1.75, 'bowman.Stalk', .8), torch: own1('torch.Chase', 'torch.Run', 2, 'torch.Walk', .95), orc, orcbow: orc, pikeman: pike, stealthGrappler: sly, sapper: digs, siegeGiant: giant, powderGoblin: own1('goblin.Sneak', 'goblin.Torch_Run', 1.6), necromancer: tolling, troll: own1('troll.Walk', 'troll.Run', 1.9), zombie: dead };

const found = new Map<string, Manner | undefined>();
/** The nearest thing on the list: their own way at this act, anybody's of their kind, or just how their kind walks. */
const mannerOf = (key: string) => { if (!found.has(key)) found.set(key, manners[key] ?? manners[key.replace('+', '')] ?? manners[key.replace(/:.*/, '')] ?? manners[key.replace(/\+?(:.*)?$/, '')]); return found.get(key); };

/** People lengthen their stride and quicken it together as they speed up. */
const reachAt = (clip: Clip, speed: number) => T.MathUtils.clamp(Math.sqrt(speed / clip.speed), .45, clip.most);

/** How much of each recording a walker plays: first for the legs, then for everything above the hips. */
export const newShares = () => new Float32Array(CLIPS.length * 2);
const goal = newShares(), N = CLIPS.length, RUNS = NAMES.flatMap((n, i) => n && runs(n) ? [i] : []);
/** Bring the shares toward what this walker should do now. Nobody stays half way between a walk and a jog, where no boot can stand still,
    and at the turning point they keep to what they are doing. ease: 1 at once, 0 not at all. sore: how badly the right (0) or left (1)
    leg drags. hurt: how much a blow to the body tells. */
export function choose(w: Float32Array, ease: number, type: string, speed: number, loaded = false, seed = 0, sore = 0, leg = 0, hurt = 0) {
  const m = mannerOf(type) ?? (loaded ? burdened : plain), run = +(speed > m.run + (ease === 1 ? 0 : jogShare(w) > .2 ? -.07 : .07)), slow = m.slow ? 1 - ss(speed, m.under * .6, m.under * 1.4) : 0;
  for (let i = 0; i < N; i++) {
    const v = (slow ? m.walk[i] + (m.slow![i] - m.walk[i]) * slow : m.walk[i]) * (1 - run) + m.jog[i] * run;
    goal[i] = v;
    goal[N + i] = m.upper ? v + (m.upper[i] - v) * m.keep : v;
  }
  for (let o = 0; o < 2 * N; o += N) {
    if (seed > .5) for (let i = SHAMBLE; i <= LIMP; i += 2) { goal[o + i + 1] = goal[o + i]; goal[o + i] = 0; } // the other leg is the bad one
    if (hurt) { for (let i = o; i < o + N; i++) goal[i] *= 1 - hurt; goal[o + HURT] += hurt; }
    if (sore) { for (let i = o; i < o + N; i++) goal[i] *= 1 - sore; goal[o + LIMP + leg] += sore; }
  }
  for (let i = 0; i < 2 * N; i++) w[i] = ease < 1 && Math.abs(goal[i] - w[i]) > .004 ? w[i] + (goal[i] - w[i]) * ease : goal[i];
}
export function jogShare(w: Float32Array) { let by = 0; for (const i of RUNS) by += w[i]; return by; }
/** Metres one full stride covers, for a person of ordinary size. */
export function strideOf(w: Float32Array, speed: number) {
  let stride = 0;
  for (let i = 0; i < N; i++) if (w[i]) stride += w[i] * CLIPS[i].stride * reachAt(CLIPS[i], speed);
  return stride;
}

/** Where in the stride somebody is, the eased speed, and which recordings play. */
export interface Stride { phase: number; pace: number; shares: Float32Array }
export const PACED = 2 + 2 * CLIPS.length;
/** What a wound does to the walk: how badly a leg drags, which one (0 right), and how much a blow to the body tells. */
export const ail = { sore: 0, leg: 0, hurt: 0, /** what they are about, where the recorded act does not tell: 'loot' or 'duck' */ about: '' };
/** The key of manners for one person at one act. */
export const goes = (type: string, seed: number, code: number, about = '') => { const kind = type === 'villager' ? actorName(type, seed) === 'goodwife' ? 'goodwife' : 'man' : type, act = about || DOES[code] || ''; return kind + (seed * 83 % 1 > .5 ? '+' : '') + (act && ':' + act); };
const DOES: Record<number, string | undefined> = { [ANIM.strike]: 'strike', [ANIM.carry]: 'carry', [ANIM.water]: 'water', [ANIM.wall]: 'wall', [ANIM.roof]: 'wall' };
export function ailing(ws: readonly { part: string; tick: number; old?: boolean }[], hurt: boolean, tick: number) {
  ail.sore = ail.leg = 0; ail.hurt = hurt ? .5 : 0;
  for (const w of ws) if (w.tick <= tick) {
    const since = w.old ? 1 : ss(tick - w.tick, 0, 14);
    if (w.part === 'legR' || w.part === 'legL') { if (since * .95 > ail.sore) { ail.sore = since * .95; ail.leg = w.part === 'legR' ? 0 : 1; } }
    else if (w.part === 'body') ail.hurt = Math.max(ail.hurt, since * .85);
  }
}
/** How long a person's steps are beside the recorded ones. The dead are in no hurry. */
export const stepOf = (seed: number, type?: string) => (type === 'ladder' ? 1 /* those under one ladder keep apart by as much all the way */ : .95 + .1 * (seed * 61 % 1)) * (type === 'zombie' ? 1.36 : type === 'stealthGrappler' ? 1.02 : type === 'powderGoblin' ? 1.15 : 1);
/** Those who come side by side or under one ladder start this much of a stride after the one before them. */
const CREW: Partial<Record<string, number>> = { ladder: .7, orc: .38 };
/** How much shorter the steps are of somebody who goes another way than he faces. At full length his legs would straddle. */
export const sidestep = (way: number) => 1 - .55 * ss(Math.abs(Math.sin(way)), .2, .8);
/** Carry the stride on by some ground covered in some seconds. anew: nothing is known of what went before. slot: his place in the recording, next to that of whoever came with him. */
export function tread(w: Stride, far: number, speed: number, seconds: number, type: string, code: number, seed: number, K: number, anew: boolean, slot = -1) {
  w.pace = anew ? speed / K : w.pace + (speed / K - w.pace) * (1 - Math.exp(-seconds * 9));
  choose(w.shares, anew ? 1 : 1 - Math.exp(-seconds * 4.5), goes(type, seed, code, ail.about), w.pace, code === ANIM.push || code === ANIM.carry || code === ANIM.water, type === 'zombie' ? seed * 997 % 1 : 0, ail.sore, ail.leg, ail.hurt);
  // Neighbours who set off together should not march in step.
  if (anew) w.phase = slot >= 0 && CREW[type] ? slot * CREW[type]! : seed * 11;
  w.phase += far / (strideOf(w.shares, w.pace) * stepOf(seed, type) * K);
}

/** What one person adds to the recorded stride, filled by carriage.ts. pitch: how far the back bends forward, more towards the top, and nod how much
    of that the head takes back. roll: to one side for good. wind: how far the shoulders turn against the hips for each metre between the boots, and
    rock how far they dip. wide: how far apart the boots go. dip: deeper knees. loll: the head to one side. swing: how freely a laden arm goes along.
    brake: how hard they pull up. bad: the leg that is in trouble, 0 right, which drags, stays stiff, lets the hip drop and is hurried off the ground (warp).
    flat: how much of the bounce is gone. limp: how far a neck that holds nothing lets the head drop after each step.
    pump: how much further an arm with nothing in it goes to and fro, in radians for each metre between the boots.
    quick: so many strides a second that a boot has no time to be carried to a new spot, only to be swung there.
    push: how much further back a boot stays on its toe before it leaves the ground, so that ankle, knee and hip open behind the runner. */
export const own = { pitch: 0, nod: 0, roll: 0, wind: 0, rock: 0, wide: 0, dip: 0, loll: 0, swing: 1, brake: 0, bad: -1, drag: 0, stiff: 0, drop: 0, warp: 0, flat: 0, limp: 0, pump: 0, quick: 0, push: 0, /** how far the ankle of a foot in the air hangs loose instead of holding the toes up */ loose: 0 };
const ASIDE = new T.Vector3(1, 0, 0);
/** How far the boot is into that, and out of it again as the leg folds up and swings through. The left one leaves the ground as the recorded dash begins over. */
const pushes = (phase: number, right: boolean) => { const x = (phase + (right ? .87 : .37)) % 1; return T.MathUtils.smoothstep(x, 0, .22) * (1 - T.MathUtils.smoothstep(x, .22, .42)); };
/** How much of that each part of the trunk takes. */
const BENDS: Partial<Record<string, number>> = { spine1: .35, spine2: .7, neck: .8 };

const row = new Float32Array(ROW);
const ARMS = 33, LEGS = 65; // columns from the first to the second are collar bones and arms, those from here on are legs and boots, and those before 13 the hips
/** The next stride at one moment of it: every recording that has a share, added up. */
function sample(phase: number, speed: number, shares: Float32Array, step: number, stand: Float32Array, arms: boolean) {
  const x = (phase - Math.floor(phase)) * STEPS, i = Math.floor(x) % STEPS, f = x - Math.floor(x), n = (i + 1) % STEPS;
  row.fill(0); stand[0] = stand[1] = 0;
  for (let c = 0; c < N; c++) {
    const a = shares[c], b = shares[N + c];
    if (a < .001 && b < .001) continue;
    const { data, down } = CLIPS[c], o = i * ROW, p = n * ROW, k = reachAt(CLIPS[c], speed) * step;
    for (let j = 0; j < 9; j++) row[j] += a * (data[o + j] + (data[p + j] - data[o + j]) * f) * (j === 5 || j === 8 ? k : 1);
    for (let s = 0; s < 2; s++) stand[s] += a * (down[i * 2 + s] + (down[n * 2 + s] - down[i * 2 + s]) * f);
    for (let j = 9; j < ROW; j += 4) {
      if (!arms && j === ARMS) j = LEGS;
      const w = j < 13 || j >= LEGS ? a : b;
      if (!w) continue;
      const s = o + j, t = p + j, d0 = data[s], d1 = data[s + 1], d2 = data[s + 2], d3 = data[s + 3], e0 = data[t], e1 = data[t + 1], e2 = data[t + 2], e3 = data[t + 3];
      const u = d0 * row[j] + d1 * row[j + 1] + d2 * row[j + 2] + d3 * row[j + 3] < 0 ? -w : w, v = d0 * e0 + d1 * e1 + d2 * e2 + d3 * e3 < 0 ? -u * f : u * f, n = u * (1 - f);
      row[j] += d0 * n + e0 * v; row[j + 1] += d1 * n + e1 * v; row[j + 2] += d2 * n + e2 * v; row[j + 3] += d3 * n + e3 * v;
    }
  }
  for (let j = 9; j < ROW; j += 4) {
    if (!arms && j === ARMS) j = LEGS;
    const a = row[j], b = row[j + 1], c = row[j + 2], d = row[j + 3], k = 1 / Math.sqrt(a * a + b * b + c * c + d * d);
    row[j] = a * k; row[j + 1] = b * k; row[j + 2] = c * k; row[j + 3] = d * k;
  }
}

const Q = new T.Quaternion(), Q2 = new T.Quaternion(), Q3 = new T.Quaternion(), LEAN = new T.Quaternion(), O = new T.Vector3(), S = new T.Vector3(), O2 = new T.Vector3(), S2 = new T.Vector3();
const X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), D = new T.Vector3(), M = new T.Matrix4(), M2 = new T.Matrix4(), ANKLE = new T.Matrix4(), INV = new T.Matrix4();
const XA = new T.Vector3(1, 0, 0), ZA = new T.Vector3(0, 0, 1), euler = new T.Euler(), Q4 = new T.Quaternion(), UP = new T.Vector3(0, 1, 0);
type Bones = { set(slot: number, pose: T.Matrix4, bind: number): void };

/** m times a move of x, y, z, without the sixty-four products. */
function shift(m: T.Matrix4, x: number, y: number, z: number) {
  const e = m.elements;
  e[12] += e[0] * x + e[4] * y + e[8] * z; e[13] += e[1] * x + e[5] * y + e[9] * z; e[14] += e[2] * x + e[6] * y + e[10] * z;
  return m;
}
/** The same joint a little further on in the world. */
export function nudge(m: T.Matrix4, by: T.Vector3) { const e = m.elements; e[12] += by.x; e[13] += by.y; e[14] += by.z; }
/** Undo a turn, a move and an even scale, which is all most joints are. */
function undo(out: T.Matrix4, m: T.Matrix4) {
  const e = m.elements, x = e[0] * e[0] + e[1] * e[1] + e[2] * e[2], y = e[4] * e[4] + e[5] * e[5] + e[6] * e[6], z = e[8] * e[8] + e[9] * e[9] + e[10] * e[10];
  if (Math.abs(x - y) + Math.abs(x - z) > 1e-4 * x) return out.copy(m).invert();
  const k = 1 / x, a = e[12], b = e[13], c = e[14];
  return out.set(e[0] * k, e[1] * k, e[2] * k, -(e[0] * a + e[1] * b + e[2] * c) * k, e[4] * k, e[5] * k, e[6] * k, -(e[4] * a + e[5] * b + e[6] * c) * k,
    e[8] * k, e[9] * k, e[10] * k, -(e[8] * a + e[9] * b + e[10] * c) * k, 0, 0, 0, 1);
}
/** Bends a leg from the hip to the ankle, in the plane square to X. An ankle out of reach is brought to where the leg ends. */
function twoBone(thigh: T.Matrix4, shin: T.Matrix4, hip: T.Vector3, ankle: T.Vector3, k: number) {
  const a = THIGH * k, b = SHIN * k;
  Y.copy(ankle).sub(hip);
  // Near its full reach the knee would snap straight, so let the leg run out softly.
  let len = Math.max(Y.length(), a * .3);
  const soft = (a + b) * .02, from = (a + b) - soft;
  if (len > from) len = from + soft * .99 * (1 - Math.exp((from - len) / soft));
  const lift = Math.acos((a * a + len * len - b * b) / (2 * a * len));
  const knee = Math.PI - Math.acos((a * a + b * b - len * len) / (2 * a * b));
  Y.normalize(); ankle.copy(hip).addScaledVector(Y, len); Y.negate();
  X.addScaledVector(Y, -X.dot(Y)).normalize();
  Z.crossVectors(X, Y);
  Q.setFromRotationMatrix(M.makeBasis(X, Y, Z)).multiply(Q2.setFromAxisAngle(XA, -lift));
  thigh.compose(hip, Q, S.setScalar(k));
  shin.compose(O.set(0, -THIGH, 0).applyMatrix4(thigh), Q.multiply(Q2.setFromAxisAngle(XA, knee)), S);
}

/** One leg as it will be drawn. */
export interface Leg { thigh: T.Matrix4; shin: T.Matrix4; heel: T.Matrix4; toe: T.Matrix4 }
export const newLeg = (): Leg => ({ thigh: new T.Matrix4(), shin: new T.Matrix4(), heel: new T.Matrix4(), toe: new T.Matrix4() });
/** Where a boot stands in the world, and how far that is from where the pose alone would put it. step: 0 standing, up to 1 while it is
    carried to a new spot. idle: ticks it has stood a little out of place. */
/** Something heard where it happens: a boot or paw coming down, a bow drawn, a crossbow spanned, a wing beating down, a flyer coming down on its feet. */
export interface Noise { x: number; y: number; z: number; what: 'step' | 'draw' | 'span' | 'latch' | 'edge' | 'land' | 'haul' | 'growl' | 'wing' | 'settle' | 'jaws' | 'startle' | 'ruffle' | 'beastbreath' | 'cry'; type: string; speed: number }
export interface Foot { /** Ticks since it last stood. */ air: number; /** How far it is kept off the ground because it still travels. */ up: number; x: number; z: number; yaw: number; ox: number; oz: number; oyaw: number; step: number; idle: number; fx: number; fz: number; fyaw: number }
export const newFoot = (): Foot => ({ air: 0, up: 0, x: NaN, z: 0, yaw: 0, ox: 0, oz: 0, oyaw: 0, step: 0, idle: 0, fx: 0, fz: 0, fyaw: 0 });
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Where the pose wants the boots of whoever is drawn next, seen from where his legs alone would put them, in metres of a person of ordinary size: how far to his left, how far ahead, and how much further
    round to the left it points. Three for the right one, then three for the other. Hips that turn over standing boots leave them behind like that. Used up by one drawing. */
export const footholds: number[] = [];
/** Or the very spot on the ground, for the ball of each boot, and which way it points: the right one and then the left. Used up by one drawing as well. */
export const plants: { x: number; z: number; yaw: number }[] = [];
/** A standing boot keeps its spot on the ground while the body turns or shifts above it, and is picked up and put down again once it is
    left too far behind. under: how far it is below the ground. down: how firmly it stands, and prop the other one. ticks: since the last picture. vx, vz: where the body is going, per tick. */
export function hold(leg: Leg, f: Foot, other: Foot, k: number, under: number, down: number, prop: number, striding: number, ticks: number, vx: number, vz: number, anew: boolean) {
  O2.set(0, TOE_Y - SHIN, TOE_Z).applyMatrix4(leg.heel);
  const wasX = f.x, wasZ = f.z;
  const e = leg.heel.elements, told = footholds.length > 0 || plants.length > 0, wide = k / (hypot2(e[0], e[2]) || 1), left = (footholds.shift() ?? 0) * wide, on = (footholds.shift() ?? 0) * wide, spot = plants.shift(), round = spot ? wrap(spot.yaw - Math.atan2(e[8], e[10])) : footholds.shift() ?? 0, x = spot?.x ?? O2.x + left * e[0] - on * e[2], z = spot?.z ?? O2.z + left * e[2] + on * e[0], yaw = Math.atan2(e[8], e[10]) + round;
  if (anew || !(hypot2(f.x - x, f.z - z) < .8 * k)) { f.ox = f.oz = f.oyaw = f.step = 0; }
  else if (f.step) {
    f.step = Math.min(1, f.step + ticks / (15 - 6 * striding));
    // It is lifted before it goes and is over its spot before it comes down, or it would skim the ground at both ends.
    const u = ss(f.step, .06, .94);
    // From where it stood on the ground, not from the moving pose, so the boot sets off from rest. It lands a little ahead of a body on the move.
    const lead = 8 * (1 - striding) * u;
    f.ox = (f.fx - x) * (1 - u) + vx * lead; f.oz = (f.fz - z) * (1 - u) + vz * lead; f.oyaw = wrap(f.fyaw - yaw) * (1 - u);
    if (f.step === 1) f.step = 0;
  } else if (down > .5) {
    f.ox = f.x - x; f.oz = f.z - z; f.oyaw = wrap(f.yaw - yaw) * (told ? Math.exp(-.3 * ticks) : 1); // in a recorded swing he turns on the ball of his foot, he does not pick it up for that
    const far = hypot2(f.ox, f.oz), most = (.27 + .03 * (1 - striding)) * k;
    if (far > most) { f.ox *= most / far; f.oz *= most / far; }
    // A boot at the end of its reach is picked up, not dragged along: a walk that breaks off into a fight leaves one far behind.
    const left = far > most || Math.abs(f.oyaw) > .7;
    f.oyaw = T.MathUtils.clamp(f.oyaw, -.9, .9);
    // Nobody stands crooked for long. Shifting back also brings every showing of the same moment to the same stance. But who has his feet set for work leaves them there.
    f.idle = striding < .01 && !told && (far > .025 * k || Math.abs(f.oyaw) > .1) ? f.idle + ticks : 0;
    // Whoever drags a leg cannot hop: the second boot scrapes along until the first is nearly down.
    if (!(own.quick && striding > .5) && (striding < .5 || prop > .5 || left) && (far > .13 * k || Math.abs(f.oyaw) > .4 || f.idle > 40) && (!other.step || far > most && (!own.drag || other.step > .7))) { f.step = 1e-3; f.idle = 0; f.fx = x + f.ox; f.fz = z + f.oz; f.fyaw = yaw + f.oyaw; }
  } else {
    // Whoever pulls up throws the boot that is in the air out ahead, to stop against it.
    const q = Math.exp(-ticks * (.16 + own.quick)), v = hypot2(vx, vz) + 1e-6, ahead = .22 * k * own.brake * striding * Math.min(1, v / .008);
    f.ox = vx / v * ahead + (f.ox - vx / v * ahead) * q; f.oz = vz / v * ahead + (f.oz - vz / v * ahead) * q; f.oyaw *= q;
  }
  f.x = x + f.ox; f.z = z + f.oz; f.yaw = yaw + f.oyaw;
  // A boot that still travels stays clear of the ground, or it would skate.
  const pace = anew || !ticks || wasX !== wasX ? 0 : hypot2(f.x - wasX, f.z - wasZ) / ticks * 60 / k, clear = f.step ? 0 : k * ((other.step ? .012 : .026) * T.MathUtils.smoothstep(pace, .05, .6) * T.MathUtils.smoothstep(prop, .45, .85)
    + .035 * T.MathUtils.smoothstep(pace, 1.2, 3.5) * (1 - striding)); // stepping into a blow, whatever the other boot does
  if (anew) f.up = 0; else if (ticks) f.up += (Math.max(0, clear + Math.min(0, under) * (1 - down)) - f.up) * (1 - Math.exp(-ticks * (.35 + .6 * down)));
  const up = f.up + (under < 0 ? under * down : under) + (f.step ? (.08 + .06 * Math.min(1, Math.abs(wrap(f.fyaw - yaw)))) * k * Math.sin(Math.PI * f.step) ** (.7 + .3 * striding) : 0);
  if (Math.abs(f.ox) + Math.abs(f.oz) + Math.abs(f.oyaw) + Math.abs(up) + Math.abs(x - O2.x) + Math.abs(z - O2.z) + Math.abs(round) < 1e-5) return;
  // Turn the boot about its ball and bring it to its spot, then bend the leg to wherever that puts the ankle.
  M2.makeRotationY(f.oyaw + round).setPosition(f.x, O2.y + up, f.z);
  shift(M2, -O2.x, -O2.y, -O2.z);
  O2.set(0, -SHIN, 0).applyMatrix4(leg.heel).applyMatrix4(M2);
  D.copy(O2);
  X.setFromMatrixColumn(leg.thigh, 0).applyAxisAngle(UP, (f.oyaw + round) * .6);
  twoBone(leg.thigh, leg.shin, S2.setFromMatrixPosition(leg.thigh), O2, k);
  M2.elements[12] += O2.x - D.x; M2.elements[13] += O2.y - D.y; M2.elements[14] += O2.z - D.z;
  leg.heel.premultiply(M2); leg.toe.premultiply(M2);
}

/** Brings the ankle somewhere else and the boot with it. */
export function stepTo(leg: Leg, by: T.Vector3, k: number) {
  O2.set(0, -SHIN, 0).applyMatrix4(leg.heel); D.copy(O2); O2.add(by); X.setFromMatrixColumn(leg.thigh, 0);
  twoBone(leg.thigh, leg.shin, S2.setFromMatrixPosition(leg.thigh), O2, k); O2.sub(D); nudge(leg.heel, O2); nudge(leg.toe, O2);
}

export const TOES = [TOE_R, TOE_L];
export class Gait {
  readonly w = Object.fromEntries(JOINTS.map(k => [k, new T.Matrix4()])) as Record<Joint, T.Matrix4>;
  /** How much of the recording shows, in the legs and above them. */
  private weight = 0;
  high = 0;

  /** How firmly each boot stands, right then left. */
  readonly stand = new Float32Array(2);
  /** Radians the right arm is ahead of the left, for whatever is held to be carried along with. */
  swing = 0;
  /** Solve every joint in world space. feet: matrix at the soles, scaled to the person. step: how long this person's steps are.
      turned: where the hips and boots point, away from where the chest does, and slip: where they go, away from that. */
  pose(feet: T.Matrix4, phase: number, speed: number, shares: Float32Array, step: number, shoulder: number, pitch: number, roll: number, dip: number, weight: number, high = weight, turned = 0, slip = 0) {
    this.weight = weight; this.high = high;
    const run = jogShare(shares);
    const w = this.w;
    const arms = high > 0; // busy with a blow, they take nothing from the stride
    const early = own.warp * Math.sin(2 * Math.PI * phase) / (2 * Math.PI);
    sample(phase + early, speed, shares, step, this.stand, arms);
    // The body lurches on as far as the legs are early, over boots that stay where they are.
    if (early) { const lurch = early * strideOf(shares, speed) * step; row[2] += lurch; row[5] += lurch; row[8] += lurch; }
    const offR = own.push && pushes(phase, true), offL = own.push && pushes(phase, false); row[5] -= own.push * offR; row[8] -= own.push * offL; row[4] -= .18 * own.push * offR; row[7] -= .18 * own.push * offL;
    const reach = row[5] - row[8], wind = -own.wind * reach, rock = own.rock * reach;
    row[3] -= own.wide; row[6] += own.wide;
    if (own.bad >= 0) {
      let hips = 0;
      for (let c = 0; c < N; c++) hips += shares[c] * CLIPS[c].hips;
      row[1] += (hips - row[1]) * own.flat;
      const a = own.bad ? 6 : 3, off = 1 - this.stand[own.bad];
      // Kept low, the boot scrapes along and the knee stays straight, so that it has to come round the outside.
      if (row[a + 1] > .11) row[a + 1] = .11 + (row[a + 1] - .11) * (1 - .75 * own.drag);
      row[a] += (own.bad ? 1 : -1) * own.stiff * off;
      row[1] -= own.drop * (1 - off); roll += (own.bad ? -1 : 1) * own.drop * 1.6 * (1 - off);
    }
    if (slip) {
      const c = Math.cos(slip), s = Math.sin(slip);
      for (let a = 3; a < 9; a += 3) { const z = row[a + 2] - row[2]; row[a] += z * s; row[a + 2] = row[2] + z * c; }
    }
    row[1] -= dip + own.dip;
    LEAN.setFromEuler(euler.set(pitch, 0, roll));
    // The hips point one way and the chest another. The spine shares the difference out.
    if (turned) for (let a = 0; a < 9; a += 3) {
      const x = row[a], z = row[a + 2], c = Math.cos(turned), s = Math.sin(turned);
      row[a] = x * c + z * s; row[a + 2] = z * c - x * s;
    }
    const turn = (s: keyof typeof Qs) => {
      Q.fromArray(row, Qs[s]);
      const bend = !arms || s === 'pelvis' || Qs[s] >= LEGS ? 0 : BENDS[s] ?? 1;
      if (bend) Q.premultiply(Q4.setFromEuler(euler.set(own.pitch * bend - (s === 'head' ? own.nod - own.limp * Math.sin(4 * Math.PI * phase - 1.2) : 0), wind * (s === 'head' ? .15 : bend), (own.roll + rock) * bend + (s === 'head' ? own.loll + 1.1 * own.limp * Math.sin(2 * Math.PI * phase - 1.2) : 0))));
      if (own.push && Qs[s] >= Qs.ftR) Q.premultiply(Q4.setFromAxisAngle(ASIDE, .12 * (s.endsWith('L') ? offL : offR)));
      if (own.pump && Qs[s] >= Qs.uaR && Qs[s] < LEGS) Q.premultiply(Q4.setFromAxisAngle(ASIDE, (s.endsWith('L') ? -1 : 1) * own.pump * reach));
      const share = !turned ? 0 : s === 'pelvis' || Qs[s] >= LEGS ? 1 : s === 'spine1' ? .7 : s === 'spine2' ? .35 : 0;
      return share ? Q.premultiply(Q4.setFromAxisAngle(UP, turned * share)) : Q;
    };
    const joint = (s: Joint, x: number, y: number, z: number) => w[s].compose(O.set(x, y, z), Q, S.setScalar(1));
    // Local to the feet first. Lower the hips when a long stride would overreach the leg.
    let drop = 0;
    turn('pelvis');
    for (let side = -1; side < 2; side += 2) {
      const a = side < 0 ? 3 : 6;
      O.set(side * .105, .01, 0).applyQuaternion(Q);
      const flat = hypot2(row[a] - row[0] - O.x, row[a + 2] - row[2] - O.z);
      drop = Math.min(drop, row[a + 1] + Math.sqrt(Math.max(.01, ((THIGH + SHIN) * .999) ** 2 - flat * flat)) - row[1] - O.y);
    }
    joint('pelvis', row[0], row[1] + drop, row[2]);
    const child = (s: keyof typeof Qs, parent: Joint, x: number, y: number, z: number, lean = true, clear?: T.Quaternion) => {
      O.set(x, y, z).applyMatrix4(w[parent]);
      turn(s);
      if (clear) Q.premultiply(clear);
      if (lean) Q.premultiply(LEAN);
      w[s].compose(O, Q, S.setScalar(1));
    };
    child('spine1', 'pelvis', 0, .1, 0);
    child('spine2', 'spine1', 0, .14, 0);
    child('chest', 'spine2', 0, .13, 0);
    child('neck', 'chest', 0, .13, 0);
    child('head', 'neck', 0, .08, .01);
    for (let side = -1; side < 2; side += 2) {
      const r = side < 0, clav = r ? 'clavR' : 'clavL', ua = r ? 'uaR' : 'uaL', fa = r ? 'faR' : 'faL', ha = r ? 'haR' : 'haL';
      if (arms) {
      child(clav, 'chest', side * .035, .08, .01);
      // The performers wore no belt. Hold the elbows out and turn the fists off the pouch.
      const slim = shoulder < .2 ? .07 : 0;
      child(ua, clav, side * (shoulder - .035), .03, -.01, true, Q3.setFromAxisAngle(ZA, side * (.05 + .05 * run + slim)));
      Q3.setFromAxisAngle(UP, side * (.05 + .3 * run + slim));
      child(fa, ua, 0, -.27, 0, true, Q3);
      child(ha, fa, 0, -.255, 0, true, Q3);
      }
      const th = r ? 'thR' : 'thL', sh = r ? 'shR' : 'shL', ft = r ? 'ftR' : 'ftL', to = r ? 'toR' : 'toL', a = r ? 3 : 6;
      // Two-bone solve to the held ankle, in the bend plane of the recorded thigh.
      O2.set(side * .105, .01, 0).applyMatrix4(w.pelvis);
      X.set(1, 0, 0).applyQuaternion(turn(th));
      twoBone(w[th], w[sh], O2, D.fromArray(row, a), 1);
      if (own.loose) { Q.fromArray(row, Qs[ft]); Q3.setFromAxisAngle(ASIDE, Math.max(0, Math.asin(T.MathUtils.clamp(2 * (Q.y * Q.z - Q.w * Q.x), -1, 1))) * own.loose); }
      child(ft, sh, 0, -SHIN, 0, false, own.loose ? Q3 : undefined);
      child(to, ft, 0, TOE_Y, TOE_Z, false);
    }
    this.swing = arms ? T.MathUtils.clamp((this.ahead(w.uaR) - this.ahead(w.uaL)) / 2 * own.swing, -.8, .8) : 0;
    for (const s of arms ? JOINTS : ARMLESS) w[s].premultiply(feet);
  }
  /** The whole body out of one row of a fight, on the ground that `feet` names: hips, both ankles and how every part is turned, just as they are. weight: how much of it shows, over the stride he still has if he does. The legs are left to the drawer, who has set them down already. See brawl.ts. */
  act(feet: T.Matrix4, from: ArrayLike<number>, weight: number, strides = false) {
    if (!strides) this.weight = this.high = 0; const all = 1 - (1 - this.weight) * (1 - weight), high = 1 - (1 - this.high) * (1 - weight), w = this.w; if (weight < 1) for (const s of JOINTS) WAS[s].copy(w[s]); this.weight = all; this.high = high; const child = (s: keyof typeof Qs, parent: Joint, x: number, y: number, z: number) => w[s].compose(O.set(x, y, z).applyMatrix4(w[parent]), Q.fromArray(from, Qs[s]), S.setScalar(1));
    w.pelvis.compose(O.fromArray(from, 0), Q.fromArray(from, Qs.pelvis), S.setScalar(1));
    child('spine1', 'pelvis', 0, .1, 0); child('spine2', 'spine1', 0, .14, 0); child('chest', 'spine2', 0, .13, 0); child('neck', 'chest', 0, .13, 0); child('head', 'neck', 0, .08, .01);
    for (const r of [true, false]) {
      const side = r ? -1 : 1, clav = r ? 'clavR' : 'clavL', ua = r ? 'uaR' : 'uaL', fa = r ? 'faR' : 'faL', th = r ? 'thR' : 'thL', sh = r ? 'shR' : 'shL', ft = r ? 'ftR' : 'ftL';
      child(clav, 'chest', side * .035, .08, .01); child(ua, clav, side * .215, .03, -.01); child(fa, ua, 0, -.27, 0); child(r ? 'haR' : 'haL', fa, 0, -.255, 0);
      O2.set(side * .105, .01, 0).applyMatrix4(w.pelvis); X.set(1, 0, 0).applyQuaternion(Q.fromArray(from, Qs[th])); twoBone(w[th], w[sh], O2, D.fromArray(from, r ? 3 : 6), 1); child(ft, sh, 0, -SHIN, 0); child(r ? 'toR' : 'toL', ft, 0, TOE_Y, TOE_Z);
    }
    for (const s of JOINTS) { w[s].premultiply(feet); const k = Qs[s as 'thR'] >= LEGS || s === 'shR' || s === 'shL' ? 1 : weight / (s === 'pelvis' ? all : high); if (k < 1) { w[s].decompose(O2, Q2, S2); WAS[s].decompose(O, Q, S); w[s].compose(O.lerp(O2, k), Q.slerp(Q2, k), S); } }
  }
  /** And one of its legs, over how that one stands. */
  steps(right: boolean, leg: Leg, weight: number) {
    this.ease(leg.thigh, right ? 'thR' : 'thL', weight); this.ease(leg.shin, right ? 'shR' : 'shL', weight);
    this.ease(shift(leg.heel, 0, -SHIN, 0), right ? 'ftR' : 'ftL', weight); shift(leg.heel, 0, SHIN, 0); this.ease(shift(leg.toe, 0, TOE_Y - SHIN, TOE_Z), right ? 'toR' : 'toL', weight); shift(leg.toe, 0, SHIN - TOE_Y, -TOE_Z);
  }
  /** Radians an arm points ahead of straight down, seen from the chest. */
  private ahead(arm: T.Matrix4) {
    const a = arm.elements, c = this.w.chest.elements;
    return Math.atan2(-(a[4] * c[8] + a[5] * c[9] + a[6] * c[10]), a[4] * c[4] + a[5] * c[5] + a[6] * c[6]);
  }
  /** Ease a joint the ordinary pose has just placed toward the stride. */
  ease(m: T.Matrix4, s: Joint, weight = this.weight) {
    if (weight > .999) { m.copy(this.w[s]); return; }
    if (weight <= 0) return;
    m.decompose(O, Q, S);
    this.w[s].decompose(O2, Q2, S2);
    m.compose(O.lerp(O2, weight), Q.slerp(Q2, weight), S);
  }
  /** Ease a joint relative to the one it hangs from, which has eased already. From the world it would move twice,
      and two arms can face opposite ways. from: the parent as drawn. share: less for an arm that is busy with something else. */
  hang(m: T.Matrix4, s: Joint, from: T.Matrix4, parent: Joint, share = 1) {
    const weight = share * (Qs[s as 'thR'] >= LEGS || s === 'shR' || s === 'shL' ? this.weight : this.high);
    if (weight > .999) { m.copy(this.w[s]); return; }
    if (weight <= 0) return;
    m.premultiply(undo(INV, from)).decompose(O, Q, S);
    M2.copy(this.w[parent]);
    if (parent === 'chest') shift(M2, 0, -.37, 0); // the drawn trunk is measured from the hips
    undo(INV, M2).multiply(this.w[s]).decompose(O2, Q2, S2);
    m.compose(O.lerp(O2, weight), Q.slerp(Q2, weight), S).premultiply(from);
  }
  /** How far above the ordinary pose the stride carries the hips, along the body's own upright. pv: where that pose has them. */
  rise(pv: T.Matrix4, root: T.Matrix4) { const a = this.w.pelvis.elements, b = pv.elements, u = root.elements; return this.weight * ((a[12] - b[12]) * u[4] + (a[13] - b[13]) * u[5] + (a[14] - b[14]) * u[6]) / (u[4] * u[4] + u[5] * u[5] + u[6] * u[6]); }
  private readonly torso = new T.Matrix4();
  /** The trunk of the ordinary pose is one piece measured from the hips, so every part eases from that same matrix. */
  trunk(actor: Bones, pv: T.Matrix4) {
    this.torso.copy(pv);
    const part = (slot: number, s: Joint, x: number, y: number, z: number, out: T.Matrix4) => {
      M2.copy(this.w[s]);
      shift(this.w[s], -x, -y, -z);
      this.ease(out.copy(this.torso), s, slot === PELVIS ? this.weight : this.high);
      this.w[s].copy(M2);
      actor.set(slot, out, 0);
    };
    part(PELVIS, 'pelvis', 0, 0, 0, pv);
    part(SPINE1, 'spine1', 0, .1, 0, pv);
    part(SPINE2, 'spine2', 0, .24, 0, pv);
    part(CLAV_R, 'clavR', -.035, .45, .01, pv);
    part(CLAV_L, 'clavL', .035, .45, .01, pv);
    part(NECK, 'neck', 0, .5, 0, pv);
    part(0, 'chest', 0, .37, 0, pv);
  }
  /** The eased boot, as the one-piece boot of actors.ts would hold it, in two parts that bend at the ball of the foot. */
  readonly heel = new T.Matrix4();
  readonly toe = new T.Matrix4();
  sole(right: boolean, foot: T.Matrix4, shin: T.Matrix4) {
    shift(ANKLE.copy(foot), 0, -SHIN, 0);
    // The ordinary boot is one piece, so its toes start straight.
    this.hang(ANKLE, right ? 'ftR' : 'ftL', shin, right ? 'shR' : 'shL');
    shift(this.toe.copy(ANKLE), 0, TOE_Y, TOE_Z);
    this.hang(this.toe, right ? 'toR' : 'toL', ANKLE, right ? 'ftR' : 'ftL');
    shift(this.toe, 0, SHIN - TOE_Y, -TOE_Z);
    shift(this.heel.copy(ANKLE), 0, SHIN, 0);
  }
  /** Move the whole stride along the body's own upright. */
  lift(up: T.Vector3) {
    for (const s of JOINTS) nudge(this.w[s], up);
  }
  /** The lower half of the forearm turns with the wrist. */
  wrist(actor: Bones, right: boolean, fore: T.Matrix4, hand: T.Matrix4) {
    fore.decompose(O, Q, S);
    hand.decompose(O2, Q2, S2);
    Q2.premultiply(LEAN.copy(Q).invert());
    Q2.set(0, Q2.y, 0, Q2.w).normalize();
    actor.set(right ? TWIST_R : TWIST_L, M.compose(O, Q.multiply(Q2), S), right ? 3 : 7);
  }
}
