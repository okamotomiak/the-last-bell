// Where people get hurt, what it does to them, and how it reads.
import type { Fear } from './morale.ts';
export const PARTS = ['head', 'body', 'armL', 'armR', 'legL', 'legR'] as const;
export const HARMS = ['arrow', 'bolt', 'cut', 'blow', 'burn', 'spike'] as const;
export type Part = (typeof PARTS)[number];
export type Harm = (typeof HARMS)[number];
export interface Scar { part: Part; how: Harm; origin?: string; /** this blow took the limb off: a golem, a troll or a bear */ off?: true }
/** One wound, or one projectile caught on a shield. yaw and pitch are the way it came, seen from the body it hit. */
export interface Wound { origin?: string; tick: number; id: string; part: Part | 'shield'; how: Harm; by: string; yaw: number; pitch: number; /** bandaged before this run */ old?: true; /** put them out of the fight */ last?: true; /** the limb came off with it */ off?: true }
/** How firm someone stands, 0 to 1. One entry each time it changes. */
/** why is what has frightened them most. Older recordings don't have it. */
export interface Mood { tick: number; id: string; v: number; why?: Fear }
/** How much wind a fighter of the castle has left, 1 for fresh, in tenths. One entry each time it changes. */
export interface Wind { tick: number; id: string; v: number }

/** How often a harm lands on the head, the body, an arm or a leg. */
const ODDS: Record<Harm, [number, number, number, number]> = { arrow: [0.06, 0.32, 0.28, 0.34], bolt: [0.05, 0.75, 0.1, 0.1], cut: [0.08, 0.22, 0.45, 0.25], blow: [0.12, 0.28, 0.3, 0.3], burn: [0, 0.2, 0.4, 0.4], spike: [0, 0, 0, 1] };
/** Two random numbers from 0 to 1 in, a body part out. */
export function pickPart(how: Harm, a: number, b: number): Part { const [h, t, arm] = ODDS[how], s = b < 0.5 ? 'L' : 'R'; return a < h ? 'head' : a < h + t ? 'body' : a < h + t + arm ? `arm${s}` : `leg${s}`; }

const has = (w: readonly Scar[], p: Part) => w.some(x => x.part === p);
/** The arms and legs somebody can lose. */
export const LIMBS = ['armL', 'armR', 'legL', 'legR'] as const;
export type Limb = (typeof LIMBS)[number];
export const isLimb = (p: string): p is Limb => LIMBS.includes(p as Limb);
export const lost = (w: readonly { part: Part | 'shield'; off?: true }[], p: Part) => w.some(x => x.off && x.part === p);
export const armsLeft = (w: readonly Scar[]) => 2 - +lost(w, 'armL') - +lost(w, 'armR');
export const legsLeft = (w: readonly Scar[]) => 2 - +lost(w, 'legL') - +lost(w, 'legR');
/** Walking speed left: one bad leg, or two. Without a leg a golem or a troll hauls itself along by its arms. A bear limps on three legs and drags itself on two. */
export const limpOf = (w: readonly Scar[], kind: BodyKind = 'golem') => { const arms = armsLeft(w), legs = legsLeft(w); return fourLegs(kind) && arms + legs < 4 ? arms + legs > 2 ? .48 : .26 : legs < 2 ? (arms > 1 && (legs || kind === 'golem') ? .42 : .3) : [1, 0.68, 0.5][+has(w, 'legL') + +has(w, 'legR')]; };
/** Time one blow or one shot takes. A bow needs both arms, a sword mostly the right one. */
export const gripOf = (w: readonly Scar[], bow: boolean) => { const l = has(w, 'armL'), r = has(w, 'armR'); return l && r ? 2 : bow ? (l || r ? 1.5 : 1) : r ? 1.7 : l ? 1.2 : 1; };

export const BODY_KINDS = ['person', 'zombie', 'orc', 'troll', 'golem', 'warg', 'dornak', 'winged'] as const;
export type BodyKind = typeof BODY_KINDS[number];
/** Whose body somebody has, when it is not their own kind. */
const SAME: Record<string, BodyKind> = { orcbow: 'orc', zombear: 'warg', hellhound: 'warg', gargoyle: 'winged', siegeGiant: 'troll', griffin: 'warg', warhorse: 'warg', bayHorse: 'warg', batSwarm: 'winged', giantEagle: 'winged', harpy: 'winged', wyvern: 'winged' };
export const bodyKind = (type?: string): BodyKind => SAME[type!] ?? BODY_KINDS.find(k => k === type) ?? 'person';
export const wearsHelmet = (kind: BodyKind) => kind === 'person' || kind === 'orc';

const upright: Record<Part, string> = { head: 'Head', body: 'Chest', armL: 'Left arm', armR: 'Right arm', legL: 'Left leg', legR: 'Right leg' };
// Save and replay slots stay stable. On a quadruped the front pair takes
// the arm slots and the hind pair takes the leg slots, from its own POV.
const quadruped: Record<Part, string> = {
  head: 'Head', body: 'Torso', armL: 'Left foreleg', armR: 'Right foreleg', legL: 'Left hind leg', legR: 'Right hind leg',
};
/** A golem has joints and a core where others have flesh. */
const stonework: Record<Part, string> = {
  head: 'Brow', body: 'Rune core', armL: 'Left shoulder joint', armR: 'Right shoulder joint', legL: 'Left knee joint', legR: 'Right knee joint',
};
const winged: Record<Part, string> = { ...upright, body: 'Body', armL: 'Left wing', armR: 'Right wing' };
export const fourLegs = (kind: BodyKind) => kind === 'warg' || kind === 'dornak';
export const partName = (part: Part, kind: BodyKind) => (fourLegs(kind) ? quadruped : kind === 'golem' ? stonework : kind === 'winged' ? winged : upright)[part];
export function woundText(w: { by?: string; part: Part | 'shield'; how: Harm; old?: boolean; off?: boolean }, kind: BodyKind = 'person'): string {
  if (w.part === 'shield') return caughtKnife(w) ? 'Knife in the shield' : 'Arrow in the shield';
  if (w.off) return kind === 'golem' ? `${upright[w.part]} broken off` : `${partName(w.part, kind)} torn off`;
  const at = partName(w.part, kind).toLowerCase();
  if (kind === 'golem') return w.how === 'blow' ? (w.part === 'body' ? 'Rune core cracked, its light is failing' : `Stone fractured at the ${at}`)
    : `${{ arrow: 'Arrow chipped the', bolt: 'Bolt split the', cut: 'Blade notched the', burn: 'Moss scorched on the', spike: 'Iron wedged in the' }[w.how]} ${at}`;
  const foot = w.how === 'spike' ? at.replace('leg', fourLegs(kind) ? 'paw' : 'foot') : at;
  if (wearsHelmet(kind) && w.part === 'head' && !w.old && (w.how === 'arrow' || w.how === 'bolt')) return w.how === 'arrow' ? 'Arrow stuck in the helmet' : 'Bolt glanced off the helmet';
  return w.old ? `${{ arrow: 'Arrow wound in the', bolt: 'Bolt wound in the', cut: 'Cut on the', blow: 'Bruised', burn: 'Burnt', spike: 'Spike wound in the' }[w.how]} ${foot}, bandaged` : w.how === 'blow' ? `Heavy blow to the ${at}` : w.how === 'burn' ? `Burnt ${at}` : `${{ arrow: 'Arrow in', bolt: 'Bolt through', cut: 'Deep cut on', spike: 'Iron spike in' }[w.how]} the ${foot}`;
}
/** What the wounds do to someone, in words. */
export function effects(w: readonly Scar[], bow: boolean, kind: BodyKind = 'person'): string[] {
  const pace = limpOf(w, kind), grip = gripOf(w, bow);
  if (kind === 'golem') {
    const arms = armsLeft(w), legs = legsLeft(w);
    if (arms < 2 || legs < 2) return [legs < 2 ? 'dragging itself along by its arms' : pace < 1 ? 'dragging a leg' : '', !arms ? 'can only stamp and shoulder' : arms < 2 ? 'one weak arm to strike with' : '', legs < 2 ? 'cannot reach high' : 'no more ground slam', has(w, 'body') ? 'core light failing' : ''].filter(Boolean);
  }
  if (kind === 'golem') return [pace < 1 ? pace < .6 ? 'both legs grinding' : 'dragging a leg' : '', grip > 1 ? 'slower to strike' : '', has(w, 'body') ? 'core light failing' : '', has(w, 'head') ? 'brow split' : ''].filter(Boolean);
  const arms = armsLeft(w), legs = legsLeft(w);
  if (arms + legs < 4) return fourLegs(kind) ? [arms + legs > 2 ? 'limping on three legs' : 'dragging itself along', arms < 2 ? 'weaker swipes, cannot climb or pin anybody' : grip > 1 ? 'slower to bite' : legs ? '' : 'cannot climb'].filter(Boolean)
    : [legs < 2 ? 'dragging itself along' : pace < 1 ? 'limping' : '', lost(w, 'armR') ? 'one weak fist to strike with' : grip > 1 ? 'slower to strike' : ''].filter(Boolean);
  const movement = pace < .6 ? 'can barely walk' : pace < 1 ? 'limping' : '';
  const attack = kind === 'dornak' ? 'slower to ram' : kind === 'warg' ? 'slower to bite' : kind === 'winged' ? 'slower to strike' : grip >= 1.5 ? (bow ? 'slow to draw the bow' : 'hardly able to swing') : 'a weak left arm';
  return [movement, grip > 1 ? attack : ''].filter(Boolean);
}
/** Reads a saved list. Anything odd throws. */
export function readScars(x: unknown): Scar[] | undefined {
  if (x === undefined) return undefined; if (!Array.isArray(x) || x.length > 20) throw new Error('Invalid wounds.');
  return x.map(w => { if (!w || !PARTS.includes(w.part) || !HARMS.includes(w.how)) throw new Error('Invalid wounds.'); return { part: w.part, how: w.how, ...(w.off === true && isLimb(w.part) && { off: true as const }),
    ...(typeof w.origin === 'string' && /^[A-Za-z][A-Za-z0-9 -]{0,63}$/.test(w.origin) && { origin: w.origin }) }; });
}

// Older recordings marked every shield block as an arrow, including grapplers' knives.
export const caughtKnife = (w: { how: Harm; by?: string }) => w.how === 'cut' || !!w.by?.startsWith('stealthGrappler-');
