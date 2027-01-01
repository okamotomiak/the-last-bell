// The swivel traps taught in the Trap designer. As with the pulley systems, the lesson, its drawing and the tests all read
// the same plan. A lesson sets out the timber and the stones. The player adds the swivels, the rope and the trip line.
import { wirePoints, type Blueprint, type Fastening, type JointStops, type Piece, type V3 } from '../sim/model.ts';
import { dist } from '../sim/math.ts';
import { HZ } from '../sim/tune.ts';
import type { AssemblyStep } from './assembly.ts';
import { blank, join, joints, linkWire, openDesign, room } from './designer.ts';
import type { Recording } from './recording.ts';
import { connect, drawWire, knotWorld, setLine, type Knot } from './ropeEditor.ts';
import type { Coach } from './trapLessons.ts';
import type { TrapPlan } from './trapPlans.ts';

interface Swivel { a: string; b: string; axes?: V3 }
interface Trap {
  name: string; tip: string;
  /** what it is, and what the swivel does in it */
  what: string; why: string; use: string;
  /** what the coach says when it worked */
  success: string;
  pieces: Piece[];
  /** joints and ropes that stand ready */
  given: Fastening[];
  swivels: Swivel[];
  /** the rope that holds it back until the trip line lets it run out */
  hold: [Knot, Knot];
  wire: [V3, V3];
  /** where the raider sets off, and the turns of his path */
  raider: { start: V3; path: V3[] };
  /** the part to watch, and how it goes, for the drawing */
  mover: string; sweep: V3[];
  /** what the player calls the parts */
  named: Record<string, string>;
}
const GAP = .002; // the joints are drawn by touch, and parts may not overlap
const post = (n: number, x: number, z: number, tall: number): Piece => ({ id: 'post-' + n, kind: 'post', x, y: tall / 2, z, yaw: 0, cut: [.4, tall, .4] });
const log = (n: number, at: V3, cut: V3, yaw = 0): Piece => ({ id: 'beam-' + n, kind: 'beam', x: at[0], y: at[1], z: at[2], yaw, cut });
const iron = (n: number, a: string, b: string): Fastening => ({ id: 'joint-' + n, a, b, kind: 'iron' });
const feet = (n: number) => Array.from({ length: n }, (_, i) => iron(i + 1, 'post-' + (i + 1), 'ground'));
const HOLD = 'line-9';
const corner = (r: number, y: number): V3 => [+(-r * Math.SQRT1_2).toFixed(3), y, +(-r * Math.SQRT1_2).toFixed(3)];

export const SWIVELS = {
  tray: {
    name: 'Tipping tray', tip: 'One swivel under the middle of a loaded deck. Let one rope go and it tips.',
    what: 'A deck with two stones, balanced on one post. A rope at each end keeps it level.',
    why: 'The swivel lets the deck lean any way at all, so only the ropes decide. Give one of them slack and the deck tips to that side at once.',
    use: 'Dropping stones on an exact spot, from a single post.', success: 'The rope went loose, the deck tipped on its swivel and the stones slid off.',
    pieces: [post(1, 0, 0, 2.8), post(2, 0, -1.9, 4.2), post(3, 0, 1.9, 4.2),
      { id: 'plank-1', kind: 'plank', x: 0, y: 2.87 + GAP, z: 0, yaw: 90 },
      { id: 'stone-1', kind: 'stone', x: 0, y: 3.19 + 2 * GAP, z: .65, yaw: 0 }, { id: 'stone-2', kind: 'stone', x: 0, y: 3.19 + 2 * GAP, z: -.05, yaw: 0 }],
    given: [...feet(3), { id: 'line-1', a: 'plank-1', b: 'post-2', kind: 'rope', cable: { a: [1.15, 0, 0], b: [0, 1.932, 0] } }],
    swivels: [{ a: 'plank-1', b: 'post-1' }],
    hold: [{ id: 'plank-1', point: [-1.15, 0, 0] }, { id: 'post-3', point: [0, 1.932, 0] }],
    wire: [[-1.25, 0, 2.75], [1.25, 0, 2.75]], raider: { start: [.4, 0, 4.5], path: [[.4, 0, -6]] },
    mover: 'plank-1', sweep: [[0, 2.9, 1.35], [0, 2.3, 1.2], [0, 1.85, .85]],
    named: { 'plank-1': 'the deck', 'post-1': 'the middle post', 'post-3': 'the front post' },
  },
  flail: {
    name: 'Flail', tip: 'Two swivels, two logs. Pulled back to a corner, they whip across the path.',
    what: 'Two logs hang end to end under a beam. A rope pulls them back to a post in the corner.',
    why: 'A hinge swings on one line only. A swivel swings towards wherever the rope pulled from, so this one comes in from the side. The second swivel lets the outer log crack like a whip.',
    use: 'Gates and narrow paths, where the raider cannot step aside.', success: 'Both swivels turned, and the logs swung in from the corner.',
    pieces: [post(1, -1.7, 0, 3.4), post(2, 1.7, 0, 3.4), post(3, -2.75, -2.75, 4.7), log(1, [0, 3.6 + GAP, 0], [3.8, .4, .4]),
      log(2, corner(.65, 3.25), [1.5, .3, .3], -45), log(3, corner(2.16, 3.25), [1.5, .3, .3], -45)],
    given: [...feet(3), iron(4, 'post-1', 'beam-1'), iron(5, 'post-2', 'beam-1')],
    swivels: [{ a: 'beam-2', b: 'beam-1' }, { a: 'beam-3', b: 'beam-2' }],
    hold: [{ id: 'beam-3', point: [-.69, 0, 0] }, { id: 'post-3', point: [0, 2.162, 0] }],
    wire: [[-1.25, 0, 1.75], [1.25, 0, 1.75]], raider: { start: [-.1, 0, 4.5], path: [[-.1, 0, -6]] },
    mover: 'beam-3', sweep: [[-1.7, 2.7, -1.7], [-.8, 1.3, -.8], [.1, .9, .1], [1, 1.4, 1]],
    named: { 'beam-1': 'the cross beam', 'beam-2': 'the inner log', 'beam-3': 'the outer log', 'post-3': 'the corner post' },
  },
  sweep: {
    name: 'Sweeping arm', tip: 'A swivel with its tilt locked. A falling stone spins a log across the path.',
    what: 'A long log on a low post. A hanging stone pulls one end round, and a catch rope on the other end holds it still.',
    why: 'Left free, the arm would droop to the ground. With X and Y at 0° it cannot tilt, and with Z at 180° it can still turn all the way round.',
    use: 'Clearing a wide path at waist height. The stone sets how hard it hits.', success: 'The arm stayed level and swept right across the path.',
    pieces: [{ ...post(1, -1.7, 0, .95), cut: [.6, .95, .6] }, post(2, -4.4, 2.1, 4.2), post(3, -4.4, -2.1, 2), log(1, [-1.7, 1.1 + GAP, 0], [4.4, .3, .3], 90),
      { id: 'stone-1', kind: 'stone', x: -5.2, y: 3.2, z: 2.1, yaw: 0, cut: [.7, .4, .4] }],
    given: [...feet(3), { id: 'line-1', a: 'beam-1', b: 'stone-1', kind: 'rope', cable: { a: [-2.024, 0, 0], b: [0, 0, 0], via: { id: 'post-2', point: [0, -1.073, 0] }, more: [{ id: 'post-2', point: [0, 1.932, 0] }] } }],
    swivels: [{ a: 'beam-1', b: 'post-1', axes: [0, 180, 0] }],
    hold: [{ id: 'beam-1', point: [2.024, 0, 0] }, { id: 'post-3', point: [0, 0, 0] }],
    wire: [[-1, 0, 1], [1.25, 0, 1]], raider: { start: [-.3, 0, 4.5], path: [[-.3, 0, -6]] },
    mover: 'beam-1', sweep: [[-1.5, 1.1, -2.2], [-.2, 1.1, -1.7], [.45, 1.1, -.5], [.5, 1.1, .3]],
    named: { 'beam-1': 'the arm', 'post-1': 'the low post', 'post-3': 'the catch post' },
  },
} as const satisfies Record<string, Trap>;
export type SwivelTrap = keyof typeof SWIVELS;
export const swivelIds = Object.keys(SWIVELS) as SwivelTrap[];
export const isSwivelTrap = (id?: string): id is SwivelTrap => !!id && id in SWIVELS;
const trap = (id: SwivelTrap): Trap => SWIVELS[id] as unknown as Trap;
export const raiderFor = (id: SwivelTrap) => trap(id).raider;
/** How much rope the trip line lets out. It is what a new trip line starts with. */
const OUT = 3;

/** The timber, the stones and the ropes that stand ready. */
const stage = (id: SwivelTrap): TrapPlan => ({ name: trap(id).name, workshop: true, resetAfterRaid: true, pieces: structuredClone(trap(id).pieces), fastenings: structuredClone(trap(id).given) });
const pinOf = (s: Swivel, n: number): Fastening => ({ id: 'swivel-' + (n + 1), a: s.a, b: s.b, kind: 'iron', pivot: true, ...(s.axes && { stops: { axes: [...s.axes] as V3 } }) });
/** The whole trap, finished. */
export function swivelPlan(id: SwivelTrap): TrapPlan {
  const plan = stage(id), { swivels, hold: [a, b], wire } = trap(id), host = plan.pieces.find((p) => p.id === a.id)!;
  const line = drawWire(host, { id: HOLD, a: a.id, b: b.id, kind: 'rope', cable: { a: [...a.point] as V3, b: [...b.point] as V3 } }, ...wire);
  return { ...plan, fastenings: [...plan.fastenings, ...swivels.map(pinOf), line] };
}
/** What the bench shows when the lesson starts. */
export function swivelStart(id: SwivelTrap): Blueprint {
  const bp = openDesign(stage(id));
  if (typeof bp === 'string') throw new Error(bp);
  return { ...blank(), ...bp };
}
const same = (f: { a: string; b: string }, a: string, b: string) => (f.a === a && f.b === b) || (f.a === b && f.b === a);
const contact = (bp: Blueprint, s: Swivel) => joints(bp).find((j) => same(j, s.a, s.b));
const LIMITS = 'turn off Free rotation, set X and Y to 0° and Z to 180°';

export function swivelSteps(id: SwivelTrap): AssemblyStep[] {
  const { swivels, hold, wire, named } = trap(id), start = swivelStart(id), at = (k: Knot) => knotWorld(start.pieces, k);
  const steps: AssemblyStep[] = swivels.flatMap((s) => {
    const spot = contact(start, s)!, where = `${named[s.a]} meets ${named[s.b]}`;
    return [{ tool: 'joint' as const, targets: [spot.p], detail: `Set a Swivel Joint where ${where}.`, build: (bp: Blueprint) => join(bp, spot, 'pin') },
      ...(s.axes ? [{ tool: 'select' as const, targets: [spot.p], detail: `Limit the swivel. The marker does it for you. Alone, click ${named[s.a]} and ${LIMITS}.`,
        build: (bp: Blueprint): Blueprint => ({ ...bp, fastenings: bp.fastenings.map((f) => (f.pivot && same(f, s.a, s.b) ? { ...f, stops: { axes: [...s.axes!] as V3 } } : f)) }) }] : [])];
  });
  const [a, b] = hold;
  return [...steps,
    { tool: 'rope', targets: [at(a), at(b)], detail: `Tie ${named[a.id]} to ${named[b.id]}. This rope holds the trap back.`, build: (bp) => setLine(bp, room, { ...connect(bp, a, b), id: HOLD }) },
    { tool: 'wire', targets: [...wire], detail: `Set both stakes of a trip line across the path. It lets out ${OUT} m of that rope.`, build: (bp) => linkWire(bp, bp.fastenings.filter((f) => f.id === HOLD), ...wire) }];
}

/** Level, but free to turn: the tilt is locked both ways and the turn is wide enough to cross the path. */
export const turnsFlat = (stops?: JointStops) => !!stops && 'axes' in stops && !stops.free && stops.axes[0] <= 5 && stops.axes[2] <= 5 && stops.axes[1] >= 90;
type State = { film?: { rec: Recording; tick: number } };
/** Says what the player's own build still needs, and measures the test. It never builds anything. */
export function swivelCue(id: SwivelTrap, bp: Blueprint, state: State): Coach {
  const t = trap(id), { named } = t, total = t.swivels.length + t.swivels.filter((s) => s.axes).length + 3;
  let step = 1;
  const cue = (message: string, focus?: string, done?: boolean): Coach => ({ step, total, message, ...(focus && { focus }), ...(done && { done }) });
  const todo = (message: string, focus: string) => (state.film ? cue('Choose Edit. The trap is not finished.', 'edit') : cue(message, focus));
  const gone = Object.keys(named).find((k) => !bp.pieces.some((p) => p.id === k));
  if (gone) return cue('This lesson needs ' + named[gone] + '. Press Undo to bring it back.');
  if (t.given.some((f) => f.cable && !bp.fastenings.some((q) => q.id === f.id))) return cue('One of the ropes that stood ready is gone. Press Undo to bring it back.');
  for (const s of t.swivels) {
    const f = bp.fastenings.find((q) => !q.cable && same(q, s.a, s.b)), where = `${named[s.a]} meets ${named[s.b]}`;
    if (!f?.pivot) {
      if (!contact(bp, s)) return todo(`${named[s.a][0].toUpperCase() + named[s.a].slice(1)} no longer touches ${named[s.b]}. Press Undo to put it back.`, 'select');
      return todo(f ? `Click the joint where ${where} again, until it says Swivel Joint.` : `Choose Join and click the square where ${where}, until it says Swivel Joint.`, 'joint');
    }
    step++;
    if (s.axes) {
      if (!turnsFlat(f.stops)) return todo(`Choose Select and click ${named[s.a]}. Under its swivel, ${LIMITS}.`, 'select');
      step++;
    } else if (f.stops && !f.stops.free) return todo(`This swivel has limits. Choose Select, click ${named[s.a]} and turn Free rotation on.`, 'select');
  }
  const [a, b] = t.hold, want = [a, b].map((k) => knotWorld(bp.pieces, k)), at = (f: Fastening, k: Knot) => knotWorld(bp.pieces, { id: k.id, point: f.a === k.id ? f.cable!.a : f.cable!.b });
  const ropes = bp.fastenings.filter((f) => f.cable && !t.given.some((g) => g.id === f.id) && same(f, a.id, b.id)), line = ropes.find((f) => dist(at(f, a), want[0]) < .6 && dist(at(f, b), want[1]) < 1);
  if (!line) return ropes.length ? todo(`Move the rope: tie it to the far end of ${named[a.id]}, and high on ${named[b.id]}.`, 'select')
    : todo(`Choose Rope. Tie the free end of ${named[a.id]} to ${named[b.id]}, to hold it back.`, 'rope');
  step++;
  if (!line.rig?.wire) return todo('Choose Tripwire, pick that rope, and drag a line across the raider’s path.', 'wire');
  const [p, q] = wirePoints(bp.pieces.find((k) => k.id === line.a)!, room, line.rig), x = t.raider.start[0], z = t.wire[0][2];
  if (Math.min(p[0], q[0]) > x - .3 || Math.max(p[0], q[0]) < x + .3 || Math.abs((p[2] + q[2]) / 2 - z) > .3) return todo(`Move the trip line so that it crosses the path about ${z} m in front of the middle.`, 'select');
  if ((line.rig.payout ?? 0) < 2) return todo(`Select the rope and set Let out to ${OUT} m, or the trap stops halfway.`, 'select');
  step++;
  if (!state.film) return cue('Now choose Test and watch the swivel.', 'test');
  const { rec, tick } = state.film, before = rec.events.filter((e) => e.tick <= tick), out = before.find((e) => e.rope === 'paid' && e.tie === line.id);
  if (!out) return cue(tick < 6 * HZ ? 'Watch what the swivel does when the raider crosses the line.' : 'Nobody crossed the line. Edit, then check the raider’s path.');
  const hit = before.some((e) => e.tick > out.tick && ['hurt', 'fall', 'down'].includes(e.type));
  if (hit && tick - out.tick > HZ) return cue(t.success + ' It got the raider.', undefined, true);
  return cue(tick - out.tick > 4 * HZ ? 'It moved, but the raider got through. Edit, then shift the trip line a little and test again.' : 'The rope is loose. Watch the swivel.');
}
