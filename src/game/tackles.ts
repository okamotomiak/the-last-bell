// The pulley systems taught in the Trap designer. Every rig is an ordinary design: the lesson, the drawing in its sheet, the
// field guide and the tests all read the same plan. A lesson sets out the frame and the two stones. The player adds the ropes.
import { sizeOf, wheels, type Blueprint, type Fastening, type Piece, type V3 } from '../sim/model.ts';
import { dist, sub } from '../sim/math.ts';
import { fitGear, withGear } from '../sim/fittings.ts';
import { HZ } from '../sim/tune.ts';
import type { AssemblyStep } from './assembly.ts';
import { blank, openDesign, room } from './designer.ts';
import { placeAt, type Recording } from './recording.ts';
import { addPulley, connect, knots, knotWorld, setLine, type Knot } from './ropeEditor.ts';
import type { Coach } from './trapLessons.ts';
import type { TrapPlan } from './trapPlans.ts';

const BEAM = 4.8, LOAD = 'block-1', WEIGHT = 'block-2', MOVER = 'beam-2', FRAME = 'beam-1', CATCH = 'line-9';
const LEFT = -1.95, RIGHT = -0.4; // the middle of the great stone and of the small one
interface Rig {
  name: string; ratio: number; tip: string;
  /** what it is, and why it lifts what it lifts */
  what: string; why: string; use: string;
  /** thickness of the great stone. Its weight follows from it. */
  deep: number;
  /** where the rope goes, from the end that stays put to the small stone. A number is a place along the beam or the great stone. */
  ropes: ['load' | 'beam' | 'mover' | 'weight', number][][];
}
const W: Rig['ropes'][number][number] = ['weight', 0], over: Rig['ropes'][number][number] = ['beam', RIGHT];
export const TACKLES = {
  whip: { name: 'Single whip', ratio: 1, deep: 0.2, tip: 'One wheel. Pull down here and the load goes up there.',
    what: 'One wheel, fixed overhead. The rope goes up from the load, over the wheel and down to whoever pulls.',
    why: 'Only one rope holds the load, so the pull must be as big as the load. The wheel gives no extra strength. It turns a pull down into a lift up.',
    use: 'Quick lifts of light loads, and leading a rope to where you want it.', ropes: [[['load', 0], ['beam', LEFT + 0.05], over, W]] },
  gun: { name: 'Gun tackle', ratio: 2, deep: 0.4, tip: 'Two wheels. One of them rides up with the load.',
    what: 'One wheel overhead and one on the load. The end of the rope is tied overhead.',
    why: 'Two ropes now hold the load and each carries half. The price is distance: two metres of rope lift the load one metre. Without the wheel overhead it is called a runner, and you pull upwards.',
    use: 'Loads up to nearly twice your counterweight.', ropes: [[['beam', LEFT - 0.25], ['load', 0], over, W]] },
  luff: { name: 'Luff tackle', ratio: 3, deep: 0.62, tip: 'Two wheels above and one on the load. The classic of sailing ships.',
    what: 'Two wheels overhead, a double block, and one on the load, a single block. The rope starts at the single block, so tie it to the load.',
    why: 'Follow the rope: up from the load, over, down round the wheel on the load, up and over again. Three ropes hold the load and each carries a third. Turn it upside down, so that you pull on the end that comes from the moving block, and it gives four.',
    use: 'The best trade of strength for rope. Good for gates and big stones.', ropes: [[['load', -0.4], ['beam', LEFT - 0.1], ['load', 0.2], over, W]] },
  twofold: { name: 'Twofold purchase', ratio: 4, deep: 0.82, tip: 'Two wheels above and two on the load.',
    what: 'Two double blocks, which means two wheels above and two on the load. The end of the rope is tied overhead, beside the upper block.',
    why: 'Four ropes hold the load, a quarter on each. The small stone has to fall four metres to lift the great one by one metre.',
    use: 'Heavy loads that need to move only a little.', ropes: [[['beam', LEFT - 0.55], ['load', -0.3], ['beam', LEFT], ['load', 0.3], over, W]] },
  gyn: { name: 'Gyn tackle', ratio: 5, deep: 1, tip: 'Three wheels above and two on the load.',
    what: 'Three wheels overhead, a triple block, and two on the load. As in the luff tackle, the rope starts at the load.',
    why: 'Five ropes hold the load. An odd number always starts at the load and an even number overhead.',
    use: 'The heaviest stones. It needs a tall frame, since the counterweight falls five times as far as the load rises.',
    ropes: [[['load', -0.5], ['beam', LEFT - 0.3], ['load', -0.1], ['beam', LEFT + 0.12], ['load', 0.35], over, W]] },
  compound: { name: 'Tackle on a tackle', ratio: 4, deep: 0.76, tip: 'Two ropes. The second one pulls on the first.',
    what: 'The first rope runs round a wheel on the load and ends at a small loose block. The second rope lifts that block.',
    why: 'Each rope doubles the pull, and two times two is four with only three wheels. A luff tackle on a luff tackle gives nine.',
    use: 'A lot of strength from few wheels.', ropes: [[['beam', LEFT - 0.25], ['load', 0], ['mover', -1]], [['beam', LEFT], ['mover', 1], over, W]] },
} as const satisfies Record<string, Rig>;
export type Tackle = keyof typeof TACKLES;
export const tackleIds = Object.keys(TACKLES) as Tackle[];
export const isTackle = (id?: string): id is Tackle => !!id && id in TACKLES;
const rig = (id: Tackle): Rig => TACKLES[id];
const LOW = 1.7; // where the loose block of the compound tackle starts

/** The frame, the stones and the catch, without the ropes of the tackle. */
function stage(id: Tackle): TrapPlan {
  const at = (id: string, kind: Piece['kind'], x: number, y: number, cut: V3, more: Partial<Piece> = {}): Piece => ({ id, kind, x, y, z: 0, yaw: 0, cut, ...more });
  const { deep } = rig(id), posts = [-3.2, 1.6], pieces = [
    ...posts.map((x, i) => at('post-' + (i + 1), 'post', x, BEAM / 2, [0.5, BEAM, 0.5])),
    at(FRAME, 'beam', -0.8, BEAM + 0.25, [5.3, 0.5, 0.5], { sawn: true }),
    at(LOAD, 'block', LEFT, 0.3, [1.2, 0.6, deep]),
    at(WEIGHT, 'block', RIGHT, 4, [0.6, 0.5, 0.6]),
    ...(id === 'compound' ? [at(MOVER, 'beam', LEFT + 0.2, LOW, [0.4, 0.4, 0.4], { sawn: true })] : []),
  ];
  const iron = (n: number, a: string, b: string): Fastening => ({ id: 'joint-' + n, a, b, kind: 'iron' });
  const hold: Fastening = { id: CATCH, a: FRAME, b: WEIGHT, kind: 'rope', cable: { a: [RIGHT + 1.25, -0.25, 0], b: [0.25, 0.25, 0] } };
  const trip = withGear({ id: 'plank-1', kind: 'post', x: 0, y: 0, z: 3.5, yaw: 0 }, 'trip'); // far out and wide, because raiders walk round the frame
  trip.cut = [5, trip.cut![1], trip.cut![2]];
  trip.gear = { ...fitGear('trip'), cords: [{ to: CATCH, line: true }] };
  trip.y = +(sizeOf(trip)[1] / 2).toFixed(6);
  return { name: rig(id).name, workshop: true, resetAfterRaid: true, pieces: [...pieces, trip],
    fastenings: [iron(1, 'post-1', 'ground'), iron(2, 'post-2', 'ground'), iron(3, 'post-1', FRAME), iron(4, 'post-2', FRAME), hold] };
}
/** The knots and wheels of each rope, in the order the rope runs. */
function runs(id: Tackle): Knot[][] {
  return rig(id).ropes.map((rope) => rope.map(([on, x]): Knot =>
    on === 'beam' ? { id: FRAME, point: [+(x + 0.8).toFixed(3), -0.25, 0] } : on === 'load' ? { id: LOAD, point: [x, 0.3, 0] }
      : on === 'mover' ? { id: MOVER, point: [0, 0.2 * x, 0] } : { id: WEIGHT, point: [0, 0.25, 0] }));
}
/** The whole rig, finished. */
export function tacklePlan(id: Tackle): TrapPlan {
  const plan = stage(id);
  return { ...plan, fastenings: [...plan.fastenings, ...runs(id).map((path, i): Fastening => {
    const [a, via, ...rest] = path, b = rest.pop()!;
    return { id: 'line-' + (i + 1), a: a.id, b: b.id, kind: 'rope', cable: { a: a.point, b: b.point, via, ...(rest.length && { more: rest }) } };
  })] };
}
/** What the bench shows when the lesson starts. */
export function tackleStart(id: Tackle): Blueprint {
  const bp = openDesign(stage(id));
  if (typeof bp === 'string') throw new Error(bp);
  return { ...blank(), ...bp };
}
const named: Record<string, string> = { [LOAD]: 'the great stone', [FRAME]: 'the beam', [WEIGHT]: 'the small stone', [MOVER]: 'the loose block' };
/** The ropes and wheels, one at a time, for the designer's list of steps. */
export function tackleSteps(id: Tackle): AssemblyStep[] {
  const plan = tacklePlan(id), all = runs(id);
  return all.flatMap((path, n) => {
    const line = 'line-' + (n + 1), a = path[0], b = path.at(-1)!, inner = path.slice(1, -1), at = (k: Knot) => knotWorld(plan.pieces, k);
    const which = all.length > 1 ? (n ? 'The second rope. ' : 'The first rope. ') : '';
    return [{ tool: 'rope' as const, targets: [at(a), at(b)], detail: `${which}Tie one end to ${named[a.id]} and the other to ${named[b.id]}. It runs straight for now.`,
      build: (bp: Blueprint) => setLine(bp, room, { ...connect(bp, a, b), id: line }) },
    ...inner.map((k, i): AssemblyStep => ({ tool: 'pulley', targets: [at(k)],
      detail: `Wheel ${i + 1} of ${inner.length} goes on ${named[k.id]}. ` + (k.id === FRAME ? 'Here the rope turns and comes back down.' : `It moves with ${named[k.id]}, so ${i ? 'two more ropes share' : 'two ropes now share'} the weight.`),
      build: (bp) => setLine(bp, room, addPulley(bp.fastenings.find((f) => f.id === line)!, k)) }))];
  });
}

/** What a rope with wheels does for the load that hangs in it. */
export interface Purchase { name: string; ratio: number; load: string; puller?: string }
const NAMES = ['', 'Single whip', 'Gun tackle', 'Luff tackle', 'Twofold purchase', 'Gyn tackle', 'Threefold purchase'];
/** Reads any rope the player has drawn. Every stretch that pulls up on the load carries an equal share of it. */
export function purchaseOf(bp: Pick<Blueprint, 'pieces' | 'fastenings'>, f: Fastening): Purchase | null {
  if (!wheels(f.cable).length) return null;
  // Parts that are joined move as one, and whatever is joined to the ground does not move.
  const group = new Map<string, string>(), find = (id: string): string => { const up = group.get(id); return up === undefined || up === id ? id : find(up); };
  for (const j of bp.fastenings) if (!j.cable) { const [a, b] = [find(j.a), find(j.b)]; if (a !== b) { if (a === 'ground') group.set(b, a); else group.set(a, b); } }
  const path = knots(f), at = path.map((k) => knotWorld(bp.pieces, k)), held = new Map<string, { n: number; id: string }>();
  for (const [i, k] of path.entries()) {
    const id = find(k.id);
    if (id === 'ground') continue;
    let n = held.get(id)?.n ?? 0;
    for (const to of [at[i - 1], at[i + 1]]) if (to) {
      const up = sub(to, at[i])[1] / dist(to, at[i]), end = i === 0 || i === path.length - 1;
      // A rope that pulls sideways or down does not lift its share. Only an end that another tackle lifts may lead down:
      // a weight cannot pull upwards by falling.
      const lifted = bp.fastenings.some((q) => q !== f && q.id !== f.id && wheels(q.cable).some((w) => find(w.id) === id));
      if (up < 0.8 && !(end && lifted && up < -0.8)) return null;
      n++;
    }
    held.set(id, { n, id: k.id });
  }
  const [load, other, ...more] = [...held.values()].sort((a, b) => b.n - a.n);
  if (!load || more.length || (other && other.n > 1)) return null;
  const fixed = path.filter((k, i) => i && i < path.length - 1 && find(k.id) === 'ground').length;
  return { name: load.n === 2 && !fixed ? 'Runner' : NAMES[load.n] ?? load.n + ' part tackle', ratio: load.n, load: load.id, puller: other?.id };
}

type State = { film?: { rec: Recording; tick: number } };
/** Says what the player's own ropes still need, and measures the test. It never builds anything. */
export function tackleCue(id: Tackle, bp: Blueprint, state: State): Coach {
  const { ratio, name } = rig(id), all = runs(id), total = all.reduce((n, path) => n + path.length - 1, 1);
  let step = 1;
  const cue = (message: string, focus?: string, done?: boolean): Coach => ({ step, total, message, ...(focus && { focus }), ...(done && { done }) });
  const gone = [LOAD, WEIGHT, FRAME, ...(id === 'compound' ? [MOVER] : [])].find((k) => !bp.pieces.some((p) => p.id === k));
  if (gone) return cue('This lesson needs ' + named[gone] + '. Press Undo to bring it back.');
  if (!bp.fastenings.some((f) => f.id === CATCH)) return cue('The catch rope holds the small stone up until the test. Press Undo to bring it back.');
  for (const [n, path] of all.entries()) {
    const first = path[0].id, last = path.at(-1)!.id, wheel = path.slice(1, -1), which = all.length > 1 ? (n ? 'Second rope: ' : 'First rope: ') : '';
    const f = bp.fastenings.find((q) => q.cable && q.id !== CATCH && ((q.a === first && q.b === last) || (q.b === first && q.a === last)));
    if (!f) return cue(state.film ? 'Choose Edit. The ropes are not finished.' : `${which}Tie it from ${named[first]} to ${named[last]}.`, state.film ? 'edit' : 'rope');
    step++;
    const want = f.a === first ? wheel : [...wheel].reverse(), have = wheels(f.cable), miss = want.findIndex((k, i) => have[i]?.id !== k.id);
    const read = purchaseOf(bp, f), waits = id === 'compound' && !n; // the first rope does nothing until the second one lifts its end
    const right = waits ? miss < 0 && have.length === want.length : read?.ratio === (id === 'compound' ? 2 : ratio) && read.load === (id === 'compound' ? MOVER : LOAD);
    if (!right) {
      step += miss < 0 ? wheel.length : miss;
      if (state.film) return cue('Choose Edit. The ropes are not finished.', 'edit');
      if (miss >= 0 && have[miss]) return cue(`${which}Wheel ${miss + 1} should be on ${named[want[miss].id]}. Drag it there, or press Undo.`, 'select');
      if (miss >= 0) return cue(`${which}Choose Pulley, pick the rope, then add wheel ${miss + 1} on ${named[want[miss].id]}.`, 'pulley');
      return cue(have.length > want.length ? `${which}There is a wheel too many. Take off the last one.` : `${which}Move the wheels above the great stone, so that every rope pulls straight up.`, 'select');
    }
    step += wheel.length;
  }
  if (!state.film) return cue(ratio === 1 ? 'One rope holds the load. Now choose Test.' : `${name}: ${ratio} to 1. Now choose Test.`, 'test');
  const { rec, tick } = state.film, out = rec.events.find((e) => e.tick <= tick && e.type === 'release' && (e.id === WEIGHT || e.other === WEIGHT));
  if (!out) return cue(tick < 7 * HZ ? 'Watch both stones when the raider crosses the line.' : 'Nothing let go yet. Choose Cut and cut the short rope beside the small stone.');
  const slot = (id: string) => rec.bodies.findIndex((b) => b?.id === id), start = rec.frames.findLastIndex((f) => f.tick <= out.tick);
  let end = start;
  while (end + 1 < rec.frames.length && rec.frames[end + 1].tick <= tick) end++;
  const moved = (id: string) => { const i = slot(id), a = i >= 0 && placeAt(rec, i, start), b = i >= 0 && placeAt(rec, i, end); return a && b ? b[1] - a[1] : 0; };
  const up = moved(LOAD), down = -moved(WEIGHT);
  if (down > 3.2 && up > 0.3) return cue(`The small stone fell ${down.toFixed(1)} m and lifted the great stone ${up.toFixed(1)} m.` + (ratio > 1 ? ` The great stone weighs ${heavier(id).toFixed(1)} times as much.` : ''), undefined, true);
  return cue(tick - out.tick > 5 * HZ ? 'The great stone did not come up. Choose Edit and follow the rope from end to end.' : 'The catch is open. Watch how far each stone moves.');
}
const bulk = (p: Piece) => sizeOf(p).reduce((a, b) => a * b, 1);
/** How many times heavier the great stone is than the small one. */
export function heavier(id: Tackle): number {
  const { pieces } = tacklePlan(id), part = (k: string) => bulk(pieces.find((p) => p.id === k)!);
  return part(LOAD) / part(WEIGHT);
}
