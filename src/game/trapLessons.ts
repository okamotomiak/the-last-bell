// The coach only reads the player's build. All construction, including rope
// gestures, goes through the same controls and undo stack as an ordinary yard.
import { SETTLE, SAMPLE } from '../sim/tune.ts';
import { plan } from '../sim/layout.ts';
import { wirePoints, type Blueprint, type Piece, type Scenario, type V3, type Fastening } from '../sim/model.ts';
import { place, type Tool, type Wall } from './editing.ts';
import { connect, setLine, type Knot } from './ropeEditor.ts';
import { siegeScenario, SIEGE0 } from './siege.ts';
import type { Trial } from './ropeTrial.ts';
import type { View } from './ui/rigProjection.ts';

export const LESSONS = {
  swing: ['Swinging log', 'swing', 'The rear rope released. Two ropes carried your beam through the swing.'],
  grate: ['Drop grate', 'grate', 'The whole grate fell between the posts. More stones make a heavier load.'],
  chute: ['Rock chute', 'chute', 'The deck stayed hinged while the stones rolled off.'],
  pulley: ['Pulley lift', 'pulley', 'The falling stone pulled the beam up through both pulleys.'],
} as const;
export type Lesson = keyof typeof LESSONS;
export const practiceYard = (): Scenario => ({
  ...siegeScenario({ ...SIEGE0, engines: [] }),
  groups: [],
  view: { eye: [-1.4, 10.7, 11], look: [0, 1.8, 0] },
});

// The pulley exercise starts with a frame and a safety line. The player must
// still route both pulley lines, tie the catch and draw the release.
export function lessonStart(kind: Lesson, site: Scenario) {
  let bp = plan(site, []);
  if (kind !== 'pulley') return bp;
  const parts: Piece[] = [
    ...[-1.75, 1.75, 0].map((x, i): Piece => ({
      kind: 'post',
      id: 'post-' + (i + 1),
      x,
      y: 2.4,
      z: i === 2 ? 0.15 : 1.5,
      yaw: 0,
      postHeight: 4.8,
    })),
    { kind: 'beam', id: 'beam-1', x: 0, y: 0.55, z: 1.5, yaw: 0 },
    { kind: 'stone', id: 'stone-1', x: 0, y: 3.2, z: 0.7, yaw: 0 },
  ];
  for (const piece of parts) bp = place([{ piece, error: null }], site, 'iron')(bp);
  const safety = connect(bp, { id: 'stone-1', point: [0, 0.12, 0] }, { id: 'post-3', point: [0, 2.35, 0.15] });
  const next = setLine(bp, site, { ...safety, cable: { ...safety.cable!, slack: 2.15 } });
  if (typeof next === 'string') throw new Error(next);
  return next;
}

export type WorkshopState = {
  mode: 'line' | 'move' | 'via' | 'wire' | 'edit';
  view: View;
  selected?: string;
  first?: Knot;
  stake?: V3;
  testing: boolean;
  trial?: Trial;
  testedBuild?: Blueprint;
  trialId?: string;
  complete: boolean;
};
type BuildState = { bp: Blueprint; tool: Tool; wall: Wall; sel: string | null; fastenWith: string; pending: boolean };
export type Cue = {
  step: number;
  title: string;
  text: string;
  target?: string;
  zone?: [number, number, number, number];
  path?: [V3, V3];
  release?: string;
  success?: boolean;
};
export const stages = (kind: Lesson) => (kind === 'swing' ? 7 : 5);
const toolButton = (t: string) => '[data-tool="' + t + '"]';
const coach = (step: number, title: string, text: string, target?: string): Cue => ({ step, title, text, target });
const undo = (step: number, text: string) =>
  coach(step, 'Adjust your build', text + ' Use Undo to try again.', '[data-school-undo]');
const missing = (step: number, mode: string) =>
  coach(step, 'Open the rope editor', mode + ' Choose Ropes on the building bar.', '.rope-tile');
const selectLine = (step: number, which: string) =>
  coach(step, 'Choose the rope', 'In the rope list at the bottom, select ' + which + '.', '[aria-label="Choose rope"]');
const high = (p: Piece) => p.postHeight === 4.8 && Math.abs(p.y - 2.4) < 0.1 && !p.tree;
const end = (f: Fastening, p: Piece) => (f.a === p.id ? f.cable!.a : f.cable!.b);
const joins = (f: Fastening, p: Piece, q: Piece) =>
  !!f.cable && ((f.a === p.id && f.b === q.id) || (f.b === p.id && f.a === q.id));

export function lessonCue(kind: Lesson, site: Scenario, g: BuildState, w?: WorkshopState): Cue {
  const { bp, wall, tool } = g,
    swing = kind === 'swing',
    lift = kind === 'pulley',
    last = stages(kind);
  const posts = bp.pieces.filter((p) => p.kind === 'post'),
    beam = bp.pieces.find((p) => p.kind === 'beam');
  const rear = posts.find((p) => p.z < 0.75);
  const pair = posts.filter((p) => p !== rear).sort((a, b) => a.x - b.x);
  const left = pair.find((p) => p.x < 0),
    right = pair.find((p) => p.x >= 0);
  const deck = bp.pieces.find((p) => p.sling),
    stone = bp.pieces.find((p) => p.kind === 'stone' && !p.cargo);
  const lines = bp.fastenings.filter((f) => f.cable);
  if (lift && (!beam || !stone || !left || !right || !rear || !lines.some((f) => joins(f, stone, rear) && f.cable?.slack)))
    return undo(1, 'Keep the starting frame, stone and slack safety line.');
  if (
    !lift &&
    posts.some(
      (p) =>
        !bp.fastenings.some(
          (f) => f.kind === 'iron' && ((f.a === p.id && f.b === 'ground') || (f.b === p.id && f.a === 'ground')),
        ),
    )
  )
    return undo(1, 'Anchor each post with Iron before hanging the load.');
  if (!lift) {
    if (deck && (deck.sling?.deadfall !== kind || swing)) return undo(2, 'This is a different load.');
    if (posts.some((p) => !high(p))) return undo(1, 'Use 4.8 m timber posts on bare ground.');
    if (
      posts.length > (swing ? 3 : 2) ||
      pair.length > 2 ||
      posts.some((p) => p !== rear && (Math.abs(p.x) < 1.55 || Math.abs(p.x) > 2.45 || Math.abs(p.z - 1.5) > 0.65)) ||
      (rear && (!swing || Math.abs(rear.x) > 0.65 || Math.abs(rear.z + 3.25) > 0.65)) ||
      (pair.length === 2 && (!left || !right))
    )
      return undo(
        1,
        swing && posts.length === 1
          ? 'Put the rear post in the gold patch at the back.'
          : 'Place one upright in each of the two front patches.',
      );
    if (bp.units.length || bp.pieces.some((p) => p.kind !== 'post' && !(swing ? p === beam : p === deck || p.cargo)))
      return undo(1, 'That extra part is outside the lesson.');
    if (!left || !right || (swing && !rear)) {
      if (w) return coach(1, 'Finish the supports', 'Choose Done to return to the build bar.', '[data-rig="done"]');
      if (tool !== 'post')
        return coach(
          1,
          'Build the frame',
          'Choose Post under Structure. Tall supports leave room for the load.',
          toolButton('post'),
        );
      if (wall.tree)
        return coach(1, 'Use timber posts', 'Switch from Tree anchor to Post.', '[aria-label="Anchor"] button:first-child');
      if (wall.postHeight !== 4.8)
        return coach(
          1,
          'Set the height',
          'Choose 4.8 m in the height controls. The preview will grow taller.',
          '[aria-label="Post height"] button:last-child',
        );
      if (g.fastenWith !== 'iron')
        return coach(
          1,
          'Anchor the posts',
          'Choose Iron beside Rope. Stronger ties keep the posts upright when the load moves.',
          '[aria-label="Tie new wood with"] button:last-child',
        );
      const back = swing && !rear;
      return {
        ...coach(
          1,
          back ? 'Set the rear post' : !left ? 'Build the left support' : 'Build the right support',
          g.pending
            ? 'Check the preview in the gold patch, then press Place.'
            : back
              ? 'Place a post in the marked patch at the back. It will hold the beam back.'
              : 'Place a post in the marked patch. The two front posts carry the load.',
          g.pending ? '.hand .go' : undefined,
        ),
        zone: back ? [0, -3.25, 1.18, 1.18] : [!left ? -2 : 2, 1.5, 0.86, 1.15],
      };
    }
  }
  let release: Fastening | undefined;
  if (!swing && !lift) {
    if (!deck) {
      if (w) return coach(2, 'Hang the load', 'Choose Done to return to the yard.', '[data-rig="done"]');
      if (tool !== 'select')
        return coach(2, 'Inspect the frame', 'Choose Select. Click a post to see what it can carry.', toolButton('select'));
      if (g.sel !== left!.id)
        return {
          ...coach(2, 'Select the left post', 'Select the left support so the load faces the approach.'),
          zone: [left!.x, left!.z, 0.8, 0.8],
        };
      return coach(
        2,
        'Hang the load',
        kind === 'grate'
          ? 'Set Load to Drop grate. Try 2 stones, then choose Hang drop grate. Too much weight can break the frame.'
          : 'Set Load to Rock chute, then choose Hang rock chute. The hinge lets the stones roll off.',
        '[aria-label="Suspended load"]',
      );
    }
    if (deck.sling?.left !== left!.id) return undo(2, 'Start from the left post so the load faces down the path.');
    release = bp.fastenings.find((f) => f.a === deck.id && f.kind === 'rope');
    if (!w) return missing(3, 'The posts support the deck.');
  } else {
    if (!beam) {
      if (w) return coach(2, 'Add a beam', 'Choose Done to return to the building bar.', '[data-rig="done"]');
      if (tool !== 'beam')
        return coach(2, 'Add the swinging log', 'Choose Beam. You’ll raise it in the rope editor.', toolButton('beam'));
      return {
        ...coach(
          2,
          'Lay the beam flat',
          g.pending
            ? 'Check the beam preview and press Place.'
            : 'Place one beam on the marked ground between the rear post and the two supports.',
          g.pending ? '.hand .go' : undefined,
        ),
        zone: [0, -1.75, 1.15, 1.1],
      };
    }
    if (Math.abs(beam.x) > 0.65 || Math.abs(beam.z - (lift ? 1.5 : -1.75)) > 0.68 || beam.yaw % 180 !== 0 || beam.roll)
      return undo(2, 'The beam needs to lie across the path near the centre.');
    if (!w)
      return missing(lift ? 1 : 3, lift ? 'The frame, weight and safety line are ready.' : 'The beam starts on the ground.');
    if (swing && (beam.y < 2.55 || beam.y > 3.25)) {
      if (w.mode !== 'move')
        return coach(3, 'Raise the beam', 'Choose Move part to reposition an existing piece.', '[data-rig="move"]');
      if (w.view !== 'front')
        return coach(
          3,
          'See the height',
          'Switch the view from the yard to Front grid. You can now drag the beam straight up.',
          '[aria-label="Rope view"]',
        );
      return {
        ...coach(3, 'Raise the beam', 'Drag the beam by one end to the dashed shelf, about 3 m high. Keep it centred.'),
        path: [
          [-1.25, 2.9, beam.z],
          [1.25, 2.9, beam.z],
        ],
      };
    }
    if (!left || !right || !rear || (lift && !stone)) return undo(1, 'The practice frame needs its original parts.');
    // Reject accidental extra connections before they can hold the load in place.
    const supportLines = lines.filter((f) => joins(f, beam, lift ? stone! : left) || (!lift && joins(f, beam, right)));
    const catches = lines.filter((f) => joins(f, lift ? stone! : beam, rear));
    if (
      lines.length !== supportLines.length + catches.length ||
      catches.length > (lift ? 2 : 1) ||
      supportLines.length > 2 ||
      supportLines.some((f) => f.rig || (!lift && f.cable?.via))
    )
      return undo(lift ? 1 : 4, 'Keep just two support ropes and the centre catch. Only the catch needs a wire.');
    for (const [post, sign, side] of [
      [left, -1, 'left'],
      [right, 1, 'right'],
    ] as const) {
      const step = lift ? (sign < 0 ? 1 : 2) : 4;
      const line = lines.find((f) => joins(f, beam, lift ? stone! : post) && sign * end(f, beam)[0] > 0.38);
      if (!line) {
        if (lines.some((f) => joins(f, beam, lift ? stone! : post) && (lift ? Math.abs(end(f, beam)[0]) <= 0.38 : true)))
          return undo(step, 'Tie the ' + side + ' end of the beam, away from the centre.');
        if (w.mode !== 'line')
          return coach(step, 'Tie the ' + side + ' end', 'Choose Tie rope to start another line.', '[data-rig="tie"]');
        if (w.view !== 'front')
          return coach(
            step,
            'Line up the supports',
            'Choose Front grid in the view menu so both ends are visible.',
            '[aria-label="Rope view"]',
          );
        const to = lift ? 'the ' + side + ' end of the stone' : 'the highest knot on the ' + side + ' post';
        return coach(
          step,
          'Tie the ' + side + ' end',
          w.first
            ? 'Finish at ' + (w.first.id === beam.id ? to : 'the ' + side + ' end of the beam') + '.'
            : 'Drag from the ' + side + ' end of the beam to ' + to + '. You can also pick the two knots separately.',
        );
      }
      if (!lift && end(line, post)[1] < 1.6) return undo(step, 'Tie the rope near the top of the ' + side + ' post.');
      if (lift) {
        if (line.cable!.via && (line.cable!.via.id !== post.id || line.cable!.via.point[1] < 1.6))
          return undo(step, 'Put the pulley high on the ' + side + ' post.');
        if (!line.cable!.via) {
          if (w.selected !== line.id) return selectLine(step, 'the beam-to-stone line on the ' + side);
          if (w.mode !== 'via')
            return coach(
              step,
              'Route the ' + side + ' rope',
              'Choose Add pulley. The post will redirect the pull of the stone.',
              '[data-rig="pulley"]',
            );
          return coach(step, 'Fit the ' + side + ' pulley', 'Place the pulley at the top of the ' + side + ' post.');
        }
      }
    }
    const load = lift ? stone! : beam,
      step = last - 2;
    release = lines.find((f) => joins(f, load, rear) && !f.cable?.slack);
    if (!release) {
      if (catches.length > (lift ? 1 : 0)) return undo(step, 'The catch must be tight. Leave slack only on the safety line.');
      if (w.mode !== 'line')
        return coach(
          step,
          'Hold the load back',
          'Choose Tie rope. This last rope is the only one that should release.',
          '[data-rig="tie"]',
        );
      return coach(
        step,
        'Tie the catch',
        w.first
          ? 'Finish on the other piece. Only this short rope will release.'
          : 'Drag from the top of the centre post to the middle of the ' +
              (lift ? 'stone. Leave the slack safety line alone.' : 'beam. This rope holds it back.'),
      );
    }
    if (release.cable?.via || end(release, rear)[1] < 1.45 || Math.abs(end(release, load)[0]) > 0.55)
      return undo(step, 'Connect the centre of the load to the top of the rear post.');
  }
  if (!release) return undo(last - 2, 'There is no release rope.');
  const r = release,
    host = bp.pieces.find((p) => p.id === r.a)!;
  const rig = r.rig;
  const ends = rig?.wire && wirePoints(host, site, rig);
  const valid =
    ends &&
    Math.min(...ends.map((p) => p[0])) < -0.45 &&
    Math.max(...ends.map((p) => p[0])) > 0.45 &&
    ends.every((p) => p[2] > 1.9);
  if (w.trial) {
    if (w.testedBuild !== bp || w.trialId !== r.id || !valid || rig?.mode !== 'wire')
      return coach(
        last - 1,
        'Check the release',
        'Return to the build and test the rope with the tripwire.',
        '[data-rig="done"]',
      );
    if (!w.complete)
      return coach(last, 'Watch your trap', 'Watch the release through to the end. You can pause or drag the time slider.');
    if (
      kind === 'grate' &&
      w.trial.releaseFrame >= 0 &&
      w.trial.releaseFrame < SETTLE / SAMPLE &&
      bp.pieces.filter((p) => p.cargo === deck?.id).length > 2
    )
      return coach(
        last,
        'The grate fell too soon',
        'The frame gave way before the cut. Restart with 2 stones, or go back and undo the wire and the heavy load.',
        '[data-school-restart]',
      );
    if (!worked(kind, bp, r.id, w.trial))
      return coach(
        last,
        'The load didn’t move as expected',
        'Go back to the build. Check the support knots and the catch, then test again.',
        '[data-rig="done"]',
      );
    return { ...coach(last, 'Lesson complete', LESSONS[kind][2]), success: true, release: r.id };
  }
  if (!deck && w.selected === r.id && w.mode === 'via')
    return coach(
      last - 2,
      'Keep the catch direct',
      'Cancel the pulley tool. The catch connects the load straight to the centre post.',
    );
  if (w.selected !== r.id)
    return selectLine(
      last - 1,
      deck ? LESSONS[kind][0] + ' 01' : lift ? 'the last stone and post rope' : 'the rear post and beam rope',
    );
  if (!valid || rig?.mode !== 'wire' || w.mode === 'wire') {
    if (w.mode !== 'wire')
      return coach(
        last - 1,
        'Set the trigger',
        (ends ? 'Choose Redraw wire.' : 'Choose Add tripwire.') + ' Draw across the approach so a raider crosses it.',
        '[data-rig="wire"]',
      );
    const depth = kind === 'chute' ? 4 : 3;
    return {
      ...coach(
        last - 1,
        'Cross the approach',
        w.stake ? 'Finish across the path.' : 'Drag a line across the marked lane on the Top grid. You choose the width.',
      ),
      path: [
        [-1.5, 0, depth],
        [1.5, 0, depth],
      ],
    };
  }
  if (w.view === 'plan' && !w.testing)
    return coach(
      last,
      'Watch from the ground',
      'Switch from Top grid to ' + (swing || kind === 'chute' ? 'Side' : 'Front') + ' grid so you can see the load move.',
      '[aria-label="Rope view"]',
    );
  return {
    ...coach(
      last,
      'Test your build',
      w.testing
        ? 'Running the simulation…'
        : 'Choose Test release. The simulation cuts the selected rope on a copy of your build.',
      '[data-rig="test"]',
    ),
    release: r.id,
  };
}

export function worked(kind: Lesson, bp: Blueprint, id: string, t: Trial) {
  const at = t.releaseFrame;
  if (at !== SETTLE / SAMPLE || !t.frames[at]?.gone.includes(id) || t.frames[at - 1].gone.includes(id)) return false;
  const load = bp.pieces.find((p) => p.kind === (kind === 'grate' || kind === 'chute' ? 'plank' : 'beam'))!;
  const before = t.frames[at - 1].pieces.find((p) => p.id === load.id);
  if (!before || before.centre[1] < load.y - 0.9) return false;
  const stones = bp.pieces.filter((p) => p.kind === 'stone');
  return t.frames.slice(at).some((frame) => {
    const pos = frame.pieces.find((p) => p.id === load.id)?.centre;
    if (!pos) return false;
    if (kind === 'swing') return pos[2] > before.centre[2] + 1 && pos[1] > 0.35;
    if (kind === 'grate') return pos[1] < before.centre[1] - 0.9;
    return stones.some((s) =>
      frame.pieces.some(
        (p) =>
          p.id === s.id &&
          (kind === 'pulley'
            ? p.centre[1] < s.y - 0.5 && pos[1] > before.centre[1] + 0.45
            : p.centre[2] > s.z + 0.5 && pos[1] > load.y - 1.1),
      ),
    );
  });
}
