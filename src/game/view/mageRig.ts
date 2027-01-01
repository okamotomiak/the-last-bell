// Moves the dwarven mountain mage: the vanguard's rig on his own clips. He has no weapon and no cables. The codes that send a vanguard through the air are his work with stones, see CRAFT in sim/craft.ts.
import * as T from 'three';
import { ANIM } from '../../sim/tune.ts';
import { CRAFT } from '../../sim/craft.ts';
import type { Name } from './clips.ts';
import { VanguardRig, type Move } from './vanguardRig.ts';

const seg = (x: number, a: number, b: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
/** His blows are a punch and a blow back with the same arm. */
const OWN: Partial<Record<Name, Name>> = { Cut_L: 'Back', Cross: 'Back' };
const WORK: Record<number, Name> = { [CRAFT.catch]: 'Catch', [CRAFT.hold]: 'Hold', [CRAFT.hurl]: 'Hurl', [CRAFT.lower]: 'Lower', [CRAFT.aside]: 'Aside' };
/** Metres to a full stride: he is heavy on his feet. */
export const mageStride = (v: number) => .9 + .3 * seg(v, .8, 1.8) + .45 * seg(v, 1.8, 2.9);

/** Three ways to throw a rock: a punch out of a long step, both fists, or a kick in the jump. The tick he began at says which. */
const THROWS: readonly Name[] = ['Heave', 'Shove', 'Kick'];
export const throwOf = (began: number): Name => THROWS[Math.floor(Math.abs(Math.sin(began * 12.9898) * 43758.5453) % 1 * 3)];

export class MageRig extends VanguardRig {
  protected override single = true;
  protected override add(name: Name, u: number, w: number) { super.add(OWN[name] ?? name, u, w); }
  protected override act(m: Move, w: number): boolean {
    const own = m.code === CRAFT.heave ? throwOf(m.began) : WORK[m.code]; if (own) { this.add(own, m.p, w); return true; }
    if (m.code === CRAFT.tired) { this.add('Tired', m.since / 1.8, w); return true; }
    if (m.code === ANIM.push) { this.add('Ready', m.since / 2, w); return true; }
    return (m.code === ANIM.strike || m.code === ANIM.throw) && super.act(m, w);
  }
  /** No cable leaves him. */
  override muzzle(_side: 0 | 1, out: T.Vector3) { return out.copy(this.at[0]); }
}
