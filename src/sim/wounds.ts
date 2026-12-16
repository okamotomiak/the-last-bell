// Where people get hurt, what it does to them, and how it reads.
export const PARTS = ['head', 'body', 'armL', 'armR', 'legL', 'legR'] as const;
export const HARMS = ['arrow', 'bolt', 'cut', 'blow', 'burn', 'spike'] as const;
export type Part = (typeof PARTS)[number];
export type Harm = (typeof HARMS)[number];
export interface Scar { part: Part; how: Harm }
/** One wound, or one arrow caught on a shield. yaw and pitch are the way it came, seen from the body it hit. */
export interface Wound { tick: number; id: string; part: Part | 'shield'; how: Harm; by: string; yaw: number; pitch: number; /** bandaged before this run */ old?: true; /** put them out of the fight */ last?: true }
/** How firm someone stands, 0 to 1. One entry each time it changes. */
export interface Mood { tick: number; id: string; v: number }

/** How often a harm lands on the head, the body, an arm or a leg. */
const ODDS: Record<Harm, [number, number, number, number]> = { arrow: [0.06, 0.32, 0.28, 0.34], bolt: [0.05, 0.75, 0.1, 0.1], cut: [0.08, 0.22, 0.45, 0.25], blow: [0.12, 0.28, 0.3, 0.3], burn: [0, 0.2, 0.4, 0.4], spike: [0, 0, 0, 1] };
/** Two random numbers from 0 to 1 in, a body part out. */
export function pickPart(how: Harm, a: number, b: number): Part { const [h, t, arm] = ODDS[how], s = b < 0.5 ? 'L' : 'R'; return a < h ? 'head' : a < h + t ? 'body' : a < h + t + arm ? `arm${s}` : `leg${s}`; }

const has = (w: readonly Scar[], p: Part) => w.some(x => x.part === p);
/** Walking speed left: one bad leg, or two. */
export const limpOf = (w: readonly Scar[]) => [1, 0.68, 0.5][+has(w, 'legL') + +has(w, 'legR')];
/** Time one blow or one shot takes. A bow needs both arms, a sword mostly the right one. */
export const gripOf = (w: readonly Scar[], bow: boolean) => { const l = has(w, 'armL'), r = has(w, 'armR'); return l && r ? 2 : bow ? (l || r ? 1.5 : 1) : r ? 1.7 : l ? 1.2 : 1; };

const PLACE: Record<Part, string> = { head: 'head', body: 'chest', armL: 'left arm', armR: 'right arm', legL: 'left leg', legR: 'right leg' };
export function woundText(w: { part: Part | 'shield'; how: Harm; old?: boolean }): string {
  if (w.part === 'shield') return 'Arrow in the shield'; const at = PLACE[w.part], foot = w.how === 'spike' ? at.replace('leg', 'foot') : at;
  if (w.part === 'head' && !w.old && (w.how === 'arrow' || w.how === 'bolt')) return w.how === 'arrow' ? 'Arrow stuck in the helmet' : 'Bolt glanced off the helmet';
  return w.old ? `${{ arrow: 'Arrow wound in the', bolt: 'Bolt wound in the', cut: 'Cut on the', blow: 'Bruised', burn: 'Burnt', spike: 'Spike wound in the' }[w.how]} ${foot}, bandaged` : w.how === 'blow' ? `Heavy blow to the ${at}` : w.how === 'burn' ? `Burnt ${at}` : `${{ arrow: 'Arrow in', bolt: 'Bolt through', cut: 'Deep cut on', spike: 'Iron spike in' }[w.how]} the ${foot}`;
}
/** What the wounds do to someone, in words. */
export const effects = (w: readonly Scar[], bow: boolean): string[] => [limpOf(w) < 0.6 ? 'can barely walk' : limpOf(w) < 1 ? 'limping' : '', gripOf(w, bow) >= 1.5 ? (bow ? 'slow to draw the bow' : 'hardly able to swing') : gripOf(w, bow) > 1 ? 'a weak left arm' : ''].filter(Boolean);
/** Reads a saved list. Anything odd throws. */
export function readScars(x: unknown): Scar[] | undefined {
  if (x === undefined) return undefined; if (!Array.isArray(x) || x.length > 20) throw new Error('Invalid wounds.');
  return x.map(w => { if (!w || !PARTS.includes(w.part) || !HARMS.includes(w.how)) throw new Error('Invalid wounds.'); return { part: w.part, how: w.how }; });
}
