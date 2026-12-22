// What a killing blow does to a body when blood is on. Read from the recording
// alone, so a battle plays the same with blood off and a rewind looks the same.
import { hash } from '../../sim/math.ts';
import { HZ, QP, STRIDE, type BodyMeta, type SimEvent } from '../../sim/tune.ts';
import type { Part, Wound } from '../../sim/wounds.ts';
import type { SoundName } from '../sound.ts';
import { indexOf, since, frameAt, type Recording } from '../recording.ts';

export type Limb = Exclude<Part, 'head' | 'body'>;
const LIMBS: Limb[] = ['armL', 'armR', 'legL', 'legR'];
type Cue = [tick: number, name: SoundName, vol: number, rate?: number];
export interface Fate {
  tick: number; /** the way the blow travelled, seen from the body */ yaw: number;
  /** how flat it is pressed, 0 to 1 */ flat: number;
  /** torn off */ off?: Part; /** the head is gone for good */ burst?: true; /** cut through at the waist */ half?: true;
  /** when the neck went */ neck?: number; /** when each limb broke */ broken: Partial<Record<Limb, number>>;
  /** when it hit the ground after a long drop */ landed?: number;
  cues: Cue[];
}
/** Something came off, so the body has to be drawn in parts. */
export const parted = (f?: Fate) => !!f && !!(f.off || f.burst || f.half);

type Killer = Pick<BodyMeta, 'kind' | 'type'> | undefined;
/** Rocks, logs, traps, engines and falling masonry, but not the small chips that fly off a stone. */
const heavy = (how: string, by: Killer, why: string) => how === 'blow' && !!by && by.kind !== 'unit' && !why.startsWith('Cut by');
const CLEAVES = new Set(['knight', 'orc', 'axeman', 'captain']);

/** The same blow always ends the same way. `key` is any number that belongs to it. */
export function fateOf(w: Pick<Wound, 'tick' | 'part' | 'how' | 'yaw'>, by: Killer, why: string, victim: string | undefined, key: number): Fate {
  const f: Fate = { tick: w.tick, yaw: w.yaw, flat: 0, broken: {}, cues: [] }, r = (i: number) => hash(key, i), t = w.tick;
  const limb = w.part !== 'head' && w.part !== 'body' && w.part !== 'shield' ? w.part : undefined, big = victim === 'troll';
  const snap = (odds: number) => { for (const [i, l] of LIMBS.entries()) if (l !== f.off && (l === limb || r(20 + i) < odds)) f.broken[l] = t; };
  if (heavy(w.how, by, why)) {
    if (w.part === 'head') { if (r(1) < 0.62) f.burst = true; else f.neck = t; }
    else if (r(4) < 0.12) f.burst = true;
    else if (!big && w.part === 'body' && r(1) < 0.3) f.half = true;
    else if (limb && r(1) < 0.3) f.off = limb;
    else if (!big) f.flat = 0.52 + 0.2 * r(2);
    if (!f.burst && r(3) < 0.4) f.neck = t;
    snap(0.5);
  } else if (w.how === 'blow' && by?.type === 'troll') {
    if (w.part === 'head') { if (r(1) < 0.5) f.burst = true; else f.off = 'head'; }
    else if (limb && r(1) < 0.45) f.off = limb;
    if (w.part === 'body' || r(3) < 0.35) f.neck = t;
    snap(0.6);
  } else if (w.how === 'blow' && by?.kind === 'unit') {
    if (w.part === 'head') f.neck = t; else if (limb && r(1) < 0.25) f.off = limb;
    snap(0.12);
  } else if (w.how === 'cut' || w.how === 'bolt') {
    const ballista = w.how === 'bolt' && by?.kind === 'engine';
    if (w.part === 'body') { if (!big && r(1) < (ballista ? 0.6 : CLEAVES.has(by?.type ?? '') ? 0.45 : 0)) f.half = true; }
    else if (w.part !== 'shield') { if (r(1) < (ballista || by?.type === 'warg' ? 0.85 : 0.7)) f.off = w.part; else if (limb) f.broken[limb] = t; }
  } else if (by?.kind === 'trap' && why.startsWith('Fell into')) {
    f.broken.legL = f.broken.legR = t; if (r(1) < 0.5) f.neck = t;
  }
  if (f.burst) f.cues.push([t, 'burst', 0.9]);
  if (f.off || f.half) f.cues.push([t, 'sever', 0.85, f.half ? 0.82 : 1]);
  if (f.flat) f.cues.push([t, 'crush', 1]);
  if (f.neck !== undefined) f.cues.push([t + 5, 'neck', 0.8]);
  const n = Object.keys(f.broken).length; if (n) f.cues.push([t + 9, 'bone', 0.75]); if (n > 2) f.cues.push([t + 16, 'bone', 0.6, 0.86]);
  return f;
}

/** When a body that dropped hard hits the ground, if the recording has got that far. Under about 2 m nothing breaks. */
export function landing(r: Recording, slot: number, from: number): number | undefined {
  let fast = false;
  for (let i = frameAt(r, from) + 1; i < r.frames.length && r.frames[i].tick < from + 5 * HZ; i++) {
    const a = r.frames[i - 1], b = r.frames[i], o = slot * STRIDE + 1; if (slot >= a.n) continue;
    const v = ((b.xf[o] - a.xf[o]) / QP) * HZ / Math.max(1, b.tick - a.tick);
    if (fast && v > -2) return b.tick; if (v < -6) fast = true;
  }
}

interface Known { down: number; /** water breaks nothing */ wet: boolean; wound?: Wound; fate?: Fate; /** frames read when the landing was last looked for */ read: number }
const known = new WeakMap<Recording, Map<string, Known>>();
/** How someone met their end, or nothing while they live and after an arrow or a burn. */
export function fateAt(r: Recording, id: string, tick: number): Fate | undefined {
  const ix = indexOf(r), down = ix.down.get(id), slot = ix.slot.get(id); if (down === undefined || slot === undefined || down > tick) return;
  let all = known.get(r); if (!all) known.set(r, all = new Map());
  const wound = ix.wounds.get(id)?.findLast(w => w.last); let k = all.get(id);
  if (!k || k.down !== down || k.wound !== wound) {
    let why = '', by = wound?.by; for (let i = since(r.events, down); i < r.events.length && r.events[i].tick === down; i++) { const e = r.events[i]; if (e.type === 'down' && e.id === id) { why = e.inferred ?? ''; by ??= e.other; } }
    const killer = ix.slot.get(by ?? ''), w = wound ?? { tick: down, part: 'body' as const, how: 'spike' as const, yaw: 0 };
    all.set(id, k = { down, wound, read: 0, wet: /moat|water/.test(why), fate: fateOf(w, killer === undefined ? undefined : r.bodies[killer], why, r.bodies[slot].type, down * 31 + slot) });
  }
  const f = k.fate!;
  if (!k.wet && f.landed === undefined && k.read !== r.frames.length && (k.read === 0 || r.frames[k.read - 1].tick < down + 5 * HZ)) {
    k.read = r.frames.length; const t = landing(r, slot, down);
    if (t !== undefined) { f.landed = t; for (const l of ['legL', 'legR'] as const) if (l !== f.off) f.broken[l] ??= t; if (!f.burst && f.off !== 'head' && hash(down, slot) < 0.55) f.neck ??= t; f.cues.push([t, 'crush', 0.6, 1.15], [t + 4, 'bone', 0.9]); }
  }
  return f.flat || parted(f) || f.neck !== undefined || Object.keys(f.broken).length ? f : undefined;
}

/** Bone and flesh to be heard after tick a, up to b. Those who live through a hard fall or a heavy blow are heard too. */
export function goreCues(r: Recording, a: number, b: number) {
  const out: { e: SimEvent; name: SoundName; vol: number; rate?: number }[] = [], ix = indexOf(r);
  for (let i = since(r.events, a - 5 * HZ); i < r.events.length && r.events[i].tick <= b; i++) {
    const e = r.events[i], add = ([t, name, vol, rate]: Cue) => { if (t > a && t <= b) out.push({ e, name, vol, rate }); };
    if (e.type === 'down') fateAt(r, e.id, b)?.cues.forEach(add);
    else if (e.type === 'fall') { const s = ix.slot.get(e.id), t = s === undefined ? undefined : landing(r, s, e.tick); if (t !== undefined && !(ix.down.get(e.id)! <= t)) add([t, 'bone', 0.5, 0.9]); }
    else if (e.type === 'hurt' && e.tick > a) { const s = ix.slot.get(e.other ?? ''), k = s === undefined ? undefined : r.bodies[s]; if (ix.wounds.get(e.id)?.some(w => w.tick === e.tick && (heavy(w.how, k, e.inferred ?? '') || w.how === 'blow' && k?.type === 'troll'))) add([e.tick, 'bone', 0.5]); }
  }
  return out;
}
