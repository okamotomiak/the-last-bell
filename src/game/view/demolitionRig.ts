// Moves the dwarven demolitionist: the vanguard's rig on his own clips. While he has the barrel he carries it in both hands, and every move has a second clip for that; without it he goes about with one axe.
// Which of the two it is comes from the recorded moves: he stands and walks with ANIM.carry as long as he has it, and lets go of it in the middle of his smash.
import * as T from 'three';
import { ANIM, HZ, QS, STRIDE } from '../../sim/tune.ts';
import { HIT, REEL } from '../../sim/vanguard.ts';
import { frameAt, indexOf, type Recording } from '../recording.ts';
import type { Clipped, Name } from './clips.ts';
import type { State } from './mountRig.ts';
import { VanguardRig, type Move } from './vanguardRig.ts';

const seg = (x: number, a: number, b: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
/** What each clip is with the barrel in his arms. */
const LADEN: Partial<Record<Name, Name>> = { Idle: 'Haul', Walk: 'Haul_Walk', Run: 'Haul_Run', Hit: 'Haul_Hit', Aim: 'Haul_Aim', Launch: 'Haul_Launch', Swing: 'Haul_Swing', Land: 'Haul_Land', Fall: 'Haul_Fall' };
/** He has one axe: its two blows are a cut and a cut back. */
const OWN: Partial<Record<Name, Name>> = { Smash: 'Plant', Cut_L: 'Back', Cross: 'Back' };
/** From here on in his landing the axe is in his hand, and until then on his belt. */
const DRAWS = .6;
/** Metres to a full stride. */
export const powderStride = (v: number) => .94 + .3 * seg(v, .8, 1.8) + .45 * seg(v, 1.8, 2.9);
export interface Load { laden: boolean; drawn: boolean }
/** Whether he has the barrel, and if not, whether his axe is out. He comes with one. */
export function loadAt(r: Recording, slot: number, tick: number): Load {
  const born = r.bodies[slot]?.born ?? 0; let drawn = false;
  for (let i = frameAt(r, tick), n = 0; i >= 0 && n < 900 && slot < r.frames[i].n && r.frames[i].tick >= born; i--, n++) {
    const x = r.frames[i].xf[slot * STRIDE + 8] * 2 / QS, code = Math.floor(x + 1e-3), p = x - code; if (code === ANIM.carry) return { laden: true, drawn: false };
    if (code === REEL.smash) return { laden: p < HIT - .01, drawn }; if (code === REEL.alight) { drawn ||= p >= DRAWS; continue; }
    if (code === ANIM.move || code === ANIM.strike || code === ANIM.throw) return { laden: false, drawn: true };
  }
  return { laden: true, drawn: false };
}
/** Ticks in which he goes from fighting to holding a new barrel, as long as afoot() takes to end a fight. */
const TAKES = 15;
/** How far his arms are round a barrel he was given in the middle of something, 0 to 1, and whether he had his axe out before. He has long had it: 1. */
export function takesAt(r: Recording, slot: number, tick: number): { by: number; drawn: boolean } {
  let from = tick; for (let i = frameAt(r, tick); i >= 0 && r.frames[i].tick > tick - TAKES - 3; i--) { const l = loadAt(r, slot, r.frames[i].tick); if (!l.laden) return { by: seg((tick - from) / TAKES, 0, 1), drawn: l.drawn }; from = r.frames[i].tick; }
  return { by: 1, drawn: false };
}
/** His hands hold the bows at its ends: the middle of a grip as seen from its wrist, and which way the grip points. */
const GRIP = [new T.Vector3(.007, -.093, .025), new T.Vector3(-.007, -.093, .025)] as const, WAY = [new T.Vector3(.196116, 0, .980581), new T.Vector3(-.196116, 0, .980581)] as const;
const a = new T.Vector3(), b = new T.Vector3(), x = new T.Vector3(), y = new T.Vector3(), z = new T.Vector3(), M = new T.Matrix4(), one = new T.Vector3(1, 1, 1), none = new T.Vector3(1e-4, 1e-4, 1e-4), lies = new T.Quaternion(), roll = new T.Quaternion();
/** Half the thickness of the barrel. */
const THICK = .172;

export class DemolitionRig extends VanguardRig {
  private load: Load = { laden: true, drawn: false }; private before = true; private uses = true; /** his arms round a new barrel, see takesAt() */ private takes = { by: 1, drawn: false }; /** seconds since he went down */ private fell = 0; readonly at0 = new T.Vector3(); readonly turn0 = new T.Quaternion();
  protected override single = true; protected override get free() { return this.load.laden ? 1 - this.takes.by : 1; } constructor(b: Clipped) { super(b); }
  override sees(r: Recording | null | undefined, slot: number, tick: number) {
    super.sees(r, slot, tick); this.load = r ? loadAt(r, slot, tick) : { laden: true, drawn: false }; this.takes = r && this.load.laden ? takesAt(r, slot, tick) : { by: 1, drawn: false }; this.before = r && this.does.mix < 1 ? loadAt(r, slot, tick - this.does.now.since * HZ - 1).laden : this.load.laden;
    const down = r && indexOf(r).down.get(r.bodies[slot].id); this.fell = down !== undefined && down !== null && down <= tick ? (tick - down) / HZ : 0; if (r && (indexOf(r).blown.get(r.bodies[slot].id) ?? Infinity) <= tick) this.load.laden = false;
  }
  protected override add(name: Name, u: number, w: number) {
    if (name === 'Latch') return super.add(this.uses ? 'Haul_Launch' : 'Launch' /* over the edge of a wall */, u, w);
    const { by } = this.takes, full = this.uses ? LADEN[name] : undefined, bare = OWN[name] ?? name; if (!full || OWN[name]) return super.add(bare, u, w);
    super.add(full, u, w * by); super.add(bare, u, w * (1 - by));
  }
  protected override act(m: Move, w: number) { this.uses = m === this.does.now ? this.load.laden : this.before; const done = super.act(m, w); this.uses = this.load.laden; return done; }
  override pose(s: State, code: number, p: number, time: number, seed: number, middle: number) { this.uses = this.carrying = this.load.laden; super.pose(s, code, p, time, seed, middle); }
  /** Between his two fists, turned as they are. */
  private held() {
    const [l, r] = [this.id.handL, this.id.handR]; a.copy(GRIP[0]).applyQuaternion(this.q[l]).add(this.at[l]); b.copy(GRIP[1]).applyQuaternion(this.q[r]).add(this.at[r]);
    x.subVectors(a, b).normalize(); z.copy(WAY[0]).applyQuaternion(this.q[l]).add(y.copy(WAY[1]).applyQuaternion(this.q[r])); z.addScaledVector(x, -z.dot(x)).normalize(); y.crossVectors(z, x); this.at0.addVectors(a, b).multiplyScalar(.5); this.turn0.setFromRotationMatrix(M.makeBasis(x, y, z));
  }
  override write(bones: T.Bone[]) {
    super.write(bones); const { by } = this.takes, laden = this.load.laden && by > .97 /* his hands are there */, drawn = this.load.drawn || this.takes.drawn && by < .5, hide = (j: string) => { const i = this.id[j]; bones[i].matrixWorld.compose(this.at[i], this.q[i], none); }; hide(drawn ? 'axeL' : 'axeR'); if (!laden) return hide('barrel');
    this.held(); if (this.fell) { // it drops before him as he goes down, and rolls away a little
      const t = this.fell, w = seg(t, 0, .12), down = Math.max(THICK, .62 - 4.9 * t * t), out = .45 + .5 * (1 - Math.exp(-2.2 * t)); this.at0.lerp(a.set(.05, down, out), w); this.turn0.slerp(lies.setFromAxisAngle(b.set(0, 1, 0), .35).multiply(roll.setFromAxisAngle(x.set(1, 0, 0), (out - .45) / THICK)), w);
    }
    bones[this.id.barrel].matrixWorld.compose(this.at0, this.turn0, one);
  }
}
