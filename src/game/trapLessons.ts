// A read-only coach. A lesson supplies drawing hints, never parts, joints,
// loads, input events or forces. It watches the same recording as the player.
import { knotAt, sizeOf, wirePoints, type Blueprint, type Fastening, type Piece, type V3 } from '../sim/model.ts';
import { HZ } from '../sim/tune.ts';
import { bench, groupAt, type Stock } from './designer.ts';
import { placeAt, type Recording } from './recording.ts';

export const LESSONS = {
  chute: ['Tipping deck', 'chute', 'Let out one rope so loose stones slide off a deck.'],
  grate: ['Drop grate', 'grate', 'Link two ropes to one tripwire to drop the whole deck.'],
  swing: ['Swinging log', 'swing', 'Set parts at different depths. Release just the rear rope.'],
  pulley: ['Pulley lift', 'pulley', 'Use a falling stone to pull a log up through two pulleys.'],
} as const;
export type Lesson = keyof typeof LESSONS;
export type Coach = {
  step: number;
  total: number;
  message: string;
  focus?: string;
  outline?: Piece;
  path?: V3[];
  done?: boolean;
};
type State = {
  view: string;
  tool: string;
  plane: number;
  selected?: string;
  snap: boolean;
  brush: { postHeight: number; yaw: number; foot: boolean };
  film?: { rec: Recording; tick: number };
  scout: V3;
  withScout: boolean;
};
const near = (n: number, target: number, margin = 0.11) => Math.abs(n - target) < margin;

// Success is measured from recorded body motion *after* the correct cord
// paid out. Merely pressing Test or playing back a later event never counts.
function outcome(kind: Lesson, state: State, load: Piece, lines: Fastening[], stones: Piece[]) {
  const { rec, tick } = state.film!;
  if (!state.withScout) return { message: 'Gravity check. Choose Edit, then Test with raider to try your tripwire.' };
  const opens = lines.map((f) => rec.events.find((e) => e.tick <= tick && e.rope === 'paid' && e.tie === f.id));
  if (opens.some((e) => !e))
    return {
      message:
        tick < 6 * HZ
          ? 'Watch the rope when the raider crosses the red line.'
          : 'No release yet. Edit to check the path, wire and knots, then test again.',
    };
  const first = Math.max(...opens.map((e) => e!.tick));
  const slot = (p: Piece) => rec.bodies.findIndex((b) => b?.id === p.id);
  const start = rec.frames.findLastIndex((f) => f.tick <= first);
  if (start >= 0) {
    const at = slot(load),
      rocks = stones.map(slot);
    const point = (n: number, i: number) =>
      n >= 0 && rec.frames[i].tick < (rec.bodies[n]?.died ?? Infinity) ? placeAt(rec, n, i) : null;
    const before = point(at, start);
    for (let i = start + 1; before && i < rec.frames.length && rec.frames[i].tick <= tick; i++) {
      const here = point(at, i);
      if (!here) break;
      const fall = before[1] - here[1];
      const stoneFell = rocks.some((n) => {
        const a = point(n, start),
          b = point(n, i);
        return a && b && a[1] - b[1] > 0.55;
      });
      if (kind === 'swing' && here[2] - before[2] > 0.72)
        return { done: true, message: 'The rear rope went loose. The other two kept the log swinging.' };
      if (kind === 'pulley' && fall < -0.65 && stoneFell)
        return { done: true, message: 'The falling stone pulled the log up through the two pulleys.' };
      if (kind === 'grate' && fall > 0.8 && stoneFell && opens[0]!.tick === opens[1]!.tick)
        return { done: true, message: 'One tripwire let out both ropes together. The deck and stones dropped.' };
      if (kind === 'chute' && stoneFell && fall > 0.12 && fall < 1.6)
        return { done: true, message: 'One side stayed tied high. The other tipped and the loose stones fell.' };
    }
  }
  return {
    message:
      tick - first > HZ * 2
        ? 'The wire opened. Check for extra ties or too little rope, then Edit and try again.'
        : 'The wire opened. Watch which parts move and which stay put.',
  };
}

export function lessonCue(kind: Lesson, bp: Blueprint, state: State): Coach {
  const lift = kind === 'pulley',
    swing = kind === 'swing',
    flat = !swing && !lift;
  const tall = lift ? 4.8 : 3.6,
    span = lift ? 1.75 : 1.5;
  const height = swing || flat ? 2.25 : 0.5,
    back = swing ? -1.5 : 0;
  const total = { chute: 9, grate: 10, swing: 9, pulley: 12 }[kind];
  let step = 1;
  const cue = (message: string, focus?: string, extra: Partial<Coach> = {}): Coach => ({
    step,
    total,
    message,
    focus,
    ...extra,
  });
  if (!state.snap && !state.film)
    return cue('Turn Snap on for this lesson. You can switch it off for free placement.', 'snap');
  const parts: Record<string, Piece> = {};
  const layouts: [string, Stock, number, number, number, string][] = [
    ['left', 'post', -span, tall / 2, 0, 'Plant the left post on the gold outline. Its foot is fixed with iron.'],
    ['right', 'post', span, tall / 2, 0, 'Keep Post selected. Plant the second support on the right.'],
  ];
  if (!flat)
    layouts.push([
      'rear',
      'post',
      0,
      tall / 2,
      lift ? -1.5 : -3,
      'Plant a third post behind the others. Side view will show the gap.',
    ]);
  layouts.push([
    'load',
    flat ? 'plank' : 'beam',
    0,
    height,
    back,
    flat
      ? 'Place a level Deck between the posts at 2.25 m. Nothing holds it up yet.'
      : swing
        ? 'Place the Log halfway back at 2.25 m. The ropes will hold it during the test.'
        : 'Place the Log low between the posts, at 0.5 m.',
  ]);
  if (flat)
    layouts.push(
      ['first', 'stone', -0.5, 2.57, 0, 'Set a Stone on the left half of the deck. It will stay loose.'],
      ['second', 'stone', 0.5, 2.57, 0, 'Add a second Stone on the right. Leave both free to slide.'],
    );
  if (lift) layouts.push(['weight', 'stone', 0, 3.25, -1, 'Place the Stone at 3.25 m. It will be the counterweight.']);
  for (const [key, k, x, y, z, tip] of layouts) {
    const p = bp.pieces.find(
      (p) =>
        p.kind === k &&
        !p.tree &&
        near(x, p.x) &&
        near(y, p.y, 0.13) &&
        near(z, p.z) &&
        (k === 'post' ? sizeOf(p)[1] === tall : p.yaw % 180 === 0),
    );
    if (!p) {
      if (state.film) return cue('Choose Edit to finish building before the test.', 'edit');
      if (state.view !== 'Front') return cue('Switch to Front to set the height and depth.', 'Front');
      const outline: Piece = {
        id: 'hint',
        kind: k as Piece['kind'],
        x,
        y,
        z,
        yaw: 0,
        ...(k === 'post' ? { postHeight: tall } : {}),
      };
      const target = { outline };
      if (state.tool !== k) {
        const name = k === 'plank' ? 'Deck' : k === 'beam' ? 'Log' : k[0].toUpperCase() + k.slice(1);
        return cue('Choose ' + name + '. ' + tip, k, target);
      }
      if (k === 'post' && state.brush.postHeight !== tall)
        return cue('Set Post height to ' + tall + ' m so the log has room to rise.', 'postHeight', target);
      if (k === 'post' && !state.brush.foot)
        return cue('Turn on Fix foot with iron. Otherwise the posts can fall over.', 'foot', target);
      if (k !== 'post' && state.brush.yaw % 180 !== 0)
        return cue('Turn the part so its length runs across the front.', 'turn', target);
      if (!near(z, state.plane, 0.01))
        return cue(
          'Set Depth to ' +
            z +
            ' m. ' +
            (z < 0 ? 'Negative depth moves away from you.' : 'That returns you to the front row.'),
          'plane',
          target,
        );
      return cue(tip, undefined, target);
    }
    if (k === 'post' && !bp.fastenings.some((f) => f.a === p.id && f.b === 'ground' && f.kind === 'iron' && !f.pivot && !f.hinge))
      return cue('Use Move to select the post and set Joint to Ground to Iron.', 'select');
    parts[key] = p;
    step++;
  }
  const { left, right, rear, load, first, second, weight } = parts;
  const ends = (a: Piece, b: Piece) =>
    bp.fastenings.filter((f) => f.cable && ((f.a === a.id && f.b === b.id) || (f.b === a.id && f.a === b.id)));
  const point = (f: Fastening, p: Piece) => knotAt(p, f.a === p.id ? f.cable!.a : f.cable!.b);
  const tied: Fastening[] = [];
  const need = (view: string, tool: string, text: string, path: V3[]) => {
    if (state.film) return cue('Choose Edit to finish attaching your ropes.', 'edit');
    if (state.view !== view) return cue('Switch to ' + view + ' to see both ends of the rope.', view);
    return cue(text, state.tool === tool ? undefined : tool, { path });
  };
  for (const [post, sign, where] of [
    [left, -1, 'left'],
    [right, 1, 'right'],
  ] as const) {
    const other = lift ? weight : post;
    const top: V3 = [post.x, tall * 0.96, 0],
      edge: V3 = [sign * 1.15, height, back],
      onStone: V3 = [sign * 0.414, 3.25, -1];
    const path = [lift ? onStone : top, edge];
    const candidates = ends(other, load);
    const f = candidates.find(
      (f) => sign * point(f, load)[0] > 0.85 && (lift ? sign * point(f, other)[0] > 0.18 : point(f, post)[1] > 3.1),
    );
    if (!f) {
      const misplaced = candidates.some((f) => !tied.includes(f));
      if (misplaced)
        return need('Front', 'select', 'Choose Move and drag the misplaced knot to the marked end, or Undo and retie.', path);
      return need(
        'Front',
        'rope',
        lift
          ? 'Use Rope from the ' + where + ' end of the log to the ' + where + ' side of the stone.'
          : 'Use Rope. Drag from the top of the ' + where + ' post to the near end of the ' + (swing ? 'log.' : 'deck.'),
        path,
      );
    }
    tied.push(f);
    step++;
    if (lift) {
      const guide = f.cable!.via;
      if (guide?.id !== post.id || guide.point[1] < 1.9) {
        if (guide)
          return need('Front', 'select', 'Move the pulley knot to the top of the ' + where + ' post.', [edge, top, onStone]);
        if (state.selected !== f.id)
          return need('Front', 'select', 'Choose Move and select the ' + where + ' rope to route it.', [edge, onStone]);
        return need(
          'Front',
          'pulley',
          'Choose Pulley. Tap the top of the ' + where + ' post to run the selected rope over it.',
          [edge, top, onStone],
        );
      }
      step++;
    }
  }
  if (!flat) {
    const end = lift ? weight : load;
    const path: V3[] = [
      [0, lift ? 4.608 : 1.8, rear.z],
      [0, end.y, end.z],
    ];
    const f = ends(rear, end).find((f) => near(point(f, rear)[1], path[0][1], 0.2));
    if (!f)
      return need(
        'Side',
        'rope',
        'Use Rope from the ' +
          (lift ? 'top of the rear post to the stone.' : 'middle of the rear post to the log. This rope holds it back.'),
        path,
      );
    tied.push(f);
    step++;
  }
  const both = kind === 'grate',
    choices = flat ? tied : tied.slice(2);
  const wired = choices.filter((f) => f.rig?.wire);
  const target = wired[0] ?? choices.find((f) => f.id === state.selected) ?? choices[choices.length - 1];
  const width = lift ? 3 : 1,
    z = lift ? 2 : 1,
    across: V3[] = [
      [-width, 0, z],
      [width, 0, z],
    ];
  if (!target.rig?.wire) {
    if (state.film) return cue('Choose Edit to link the tripwire to your rope.', 'edit');
    if (!choices.some((f) => f.id === state.selected))
      return cue(
        'Use Move to select the ' + (flat ? 'rope you want to loosen.' : 'rear rope that holds the load back.'),
        'select',
      );
    if (state.tool !== 'wire') return cue('Choose Tripwire to link it to this rope. The view switches to Top.', 'wire');
    return need('Top', 'wire', 'Drag across the marked path. The red wire will let out rope when crossed.', across);
  }
  if (!state.film) {
    const [a, b] = wirePoints(
      bp.pieces.find((p) => p.id === target.a)!,
      bench,
      target.rig,
    );
    if (Math.min(a[0], b[0]) > -0.4 || Math.max(a[0], b[0]) < 0.4 || !near((a[2] + b[2]) / 2, z, 0.51))
      return need(
        'Top',
        'select',
        'Move the red stakes so the wire crosses the raider’s path in front of the build.',
        across,
      );
  }
  step++;
  if (both) {
    const other = tied.find((f) => f !== target)!;
    if (!groupAt(bp, target).includes(other)) {
      if (state.film) return cue('Choose Edit. Both ropes need to share the same wire.', 'edit');
      if (other.rig?.wire) return cue('Select the second rope and Unlink its separate wire.', 'select');
      if (state.view !== 'Front') return cue('Return to Front so the two hanging ropes are easy to pick.', 'Front');
      if (!wired.some((f) => f.id === state.selected))
        return cue('Choose Move and pick the rope that has the red tripwire.', 'select');
      if (state.tool !== 'link') return cue('In the selected rope’s settings, choose Link another rope.', 'link');
      const post = tied[0] === other ? left : right;
      return cue('Select the other hanging rope. Both will share the red tripwire.', undefined, {
        path: [point(other, post), point(other, load)],
      });
    }
    step++;
  }
  if (!state.film) {
    if (!near(state.scout[0], 0, 0.4) || state.scout[2] <= z)
      return cue('Choose Raider and set the start in front of the wire.', 'entry');
    if (state.view === 'Top') {
      if (swing) return cue('Switch to Side to watch the log swing.', 'Side');
      if (lift) return cue('Switch to Front to see the stone pull the log up.', 'Front');
      return cue('Switch to Angle for a clear view of the test.', 'Angle');
    }
    return cue('Choose Test. Gravity starts before the raider enters.', 'test');
  }
  const result = outcome(kind, state, load, both ? tied : [target], flat ? [first, second] : lift ? [weight] : []);
  return { step, total, ...result };
}
