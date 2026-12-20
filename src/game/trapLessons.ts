// Guided actions use the same parts, links and trial worker as an ordinary build.
// Coordinates refer to the training yard only. Plans keep their relative offsets.
import { plan } from '../sim/layout.ts';
import { type Blueprint, type Piece, type Scenario, type V3, type Fastening } from '../sim/model.ts';
import { deadfallRig, dropTitle } from './deadfalls.ts';
import { movePiece, place } from './editing.ts';
import { connect, drawWire, knotWorld, rehang, setLine, type Knot } from './ropeEditor.ts';
import { siegeScenario, SIEGE0 } from './siege.ts';

export const LESSONS = {
  swing: ['Swinging log', 'Place three posts, raise a beam and tie your own ropes.', 'beam'],
  grate: ['Drop grate', 'Hang a loaded deck that falls straight down.', 'plank'],
  chute: ['Rock chute', 'Tip a deck so the stones roll off.', 'stone'],
  pulley: ['Pulley lift', 'See a falling stone pull a beam up.', 'rope'],
} as const;
export type Lesson = keyof typeof LESSONS;
export const practiceYard = (): Scenario => ({
  ...siegeScenario({ ...SIEGE0, engines: [] }),
  groups: [],
  view: { eye: [-8.6, 7.2, 7.25], look: [0, 2.15, 0] },
});
export type Prompt = {
  stage: string;
  text: string;
  label: string;
  icon?: string;
  point?: V3;
  from?: V3;
  view?: 'front' | 'plan' | 'yard';
  test?: boolean;
  change?: (bp: Blueprint) => Blueprint;
};
export const releaseLine = (bp: Blueprint) =>
  bp.fastenings.find((f) => f.rig?.mode === 'wire') ?? bp.fastenings.filter((f) => f.cable).at(-1);
export function lessonFor(kind: Lesson, site: Scenario) {
  const swing = kind === 'swing',
    lift = kind === 'pulley';
  const steps: Prompt[] = [];
  const posts: Piece[] = [
    [-1.7, 1.5],
    [1.7, 1.5],
    [0, lift ? 0.15 : -3.25],
  ].map(([x, z], i) => ({
    kind: 'post',
    id: 'post-' + (i + 1),
    x,
    y: 2.4,
    z,
    yaw: 0,
    postHeight: 4.8,
  }));
  const beam: Piece = { id: 'beam-1', kind: 'beam', x: 0, y: lift ? 0.55 : 0.15, z: lift ? 1.5 : -1.75, yaw: 0 };
  const weight: Piece = { id: 'stone-1', kind: 'stone', x: 0, y: 3.2, z: 0.7, yaw: 0 };
  const add = (p: Piece) => (bp: Blueprint) => place([{ piece: p, error: null }], site, 'iron')(bp);
  const line = (bp: Blueprint, f: Fastening) => {
    const next = setLine(bp, site, f);
    if (typeof next === 'string') throw new Error(next);
    return next;
  };
  const knot = (p: Piece, x = 0, y = 0, z = 0): Knot => ({ id: p.id, point: [x, y, z] });
  let start = plan(site, []);
  if (!lift) {
    steps.push({ stage: 'Set the posts', text: 'Choose Post to start with an empty yard.', label: 'Post', icon: 'post' });
    steps.push({
      stage: 'Set the posts',
      text: 'Use tall posts to leave room for the load to move.',
      label: '4.8 m',
      icon: 'raise',
    });
    const order = swing ? [2, 0, 1] : [0, 1];
    order.forEach((i, n) => {
      const p = posts[i];
      steps.push({
        stage: 'Set the posts',
        text: [
          'Tap the ring to plant the first post.',
          swing ? 'Now place the left post.' : 'Add the second post across the path.',
          'Set the last post on the right.',
        ][n],
        point: [p.x, 0, p.z],
        label: 'Place post ' + (n + 1),
        change: add(p),
      });
    });
  }
  if (swing) {
    steps.push({
      stage: 'Raise the beam',
      text: 'Choose Beam. This ordinary piece of wood will become the swinging log.',
      label: 'Beam',
      icon: 'beam',
    });
    steps.push({
      stage: 'Raise the beam',
      text: 'Place it between the front posts and the back post.',
      label: 'Place beam',
      point: [0, 0.15, beam.z],
      change: add(beam),
    });
    steps.push({
      stage: 'Raise the beam',
      text: 'Open Ropes. This is where you can move parts and tie them together.',
      label: 'Ropes',
      icon: 'rope',
    });
    steps.push({
      stage: 'Raise the beam',
      text: 'Choose Move part. We’ll switch to the front grid so you can see height.',
      label: 'Move part',
      icon: 'raise',
    });
    const raised = { ...beam, y: 2.9 };
    steps.push({
      stage: 'Raise the beam',
      text: 'Drag the beam up to the ring, or tap the ring to raise it.',
      label: 'Raise beam',
      view: 'front',
      from: [0, beam.y, beam.z],
      point: [0, raised.y, beam.z],
      change: movePiece(raised, site, 'iron'),
    });
    for (const i of [0, 1, 2]) {
      const side = ['left', 'right', 'back'][i],
        stage = i === 2 ? 'Hold the log back' : 'Tie the two supports';
      const at = knot(raised, [-0.85, 0.85, 0][i]),
        to = knot(posts[i], 0, i === 2 ? 2.18 : 2.26);
      const src = knotWorld([raised], at),
        dest = knotWorld(posts, to);
      steps.push({
        stage,
        text:
          i === 2
            ? 'One last rope holds the beam back until a raider crosses the wire.'
            : 'Choose Tie rope for the ' + side + ' support. These two ropes stay attached when the log swings.',
        label: 'Tie rope',
        icon: 'rope',
      });
      steps.push({
        stage,
        text: i === 2 ? 'Start in the middle of the beam.' : 'Start near the ' + side + ' end of the beam.',
        point: src,
        label: 'Start ' + side + ' rope',
      });
      steps.push({
        stage,
        text: 'Finish on the ' + side + ' post. You can drag either knot later.',
        from: src,
        point: dest,
        label: 'Tie to ' + side + ' post',
        change: (bp) => line(bp, connect(bp, at, to)),
      });
    }
  } else if (lift) {
    for (const p of [...posts, beam, weight]) start = add(p)(start);
    const safety = connect(start, knot(weight, 0, 0.12), knot(posts[2], 0, 2.35, 0.15));
    start = line(start, { ...safety, cable: { ...safety.cable!, slack: 2.15 } });
    for (const i of [0, 1]) {
      const sign = i ? 1 : -1,
        stage = i ? 'Balance the other end' : 'Route the first rope';
      const a = knot(beam, sign),
        b = knot(weight, sign * 0.34),
        via = knot(posts[i], 0, 2.15);
      steps.push({
        stage,
        text: i
          ? 'Repeat on the right so both ends rise together.'
          : 'The loose rear line catches the weight. Tie the beam to the stone with a new rope.',
        label: 'Tie rope',
        icon: 'rope',
      });
      steps.push({
        stage,
        text: 'Start on the ' + (i ? 'right' : 'left') + ' end of the beam.',
        point: knotWorld([beam], a),
        label: 'Choose beam end',
      });
      steps.push({
        stage,
        text: 'Finish on the stone. Next you’ll change the rope’s direction.',
        from: knotWorld([beam], a),
        point: knotWorld([weight], b),
        label: 'Tie to stone',
        change: (bp) => line(bp, connect(bp, a, b)),
      });
      steps.push({ stage, text: 'Choose Add pulley on the rope you just tied.', label: 'Add pulley', icon: 'rope' });
      steps.push({
        stage,
        text: 'Tap the post to guide the rope over it.',
        point: knotWorld(posts, via),
        label: 'Place pulley',
        change: (bp) => line(bp, rehang(bp, bp.fastenings.at(-1)!, 'via', via)),
      });
    }
    steps.push({
      stage: 'Hold the weight',
      text: 'Tie the stone to the rear post. The tripwire will release this short rope.',
      label: 'Tie rope',
      icon: 'rope',
      change: (bp) => line(bp, connect(bp, knot(weight), knot(posts[2], 0, 2.2))),
    });
  } else {
    const name = dropTitle(kind);
    steps.push({
      stage: 'Hang the load',
      text: 'Select a post. With two free posts, its inspector offers a choice of loads.',
      point: [posts[0].x, 2.4, posts[0].z],
      label: 'Select left post',
    });
    steps.push({
      stage: 'Hang the load',
      text:
        kind === 'grate'
          ? 'Choose Drop grate. The whole platform falls with the stones.'
          : 'Choose Rock chute. One edge stays attached while the other tips.',
      label: name,
      icon: LESSONS[kind][2],
    });
    steps.push({
      stage: 'Hang the load',
      text: 'Hang the deck with three stones. In your own yard you can choose one to four.',
      label: 'Hang ' + name.toLowerCase(),
      icon: 'plank',
      change: (bp) => place(deadfallRig(kind, posts[0], posts[1], bp, site), site, 'iron')(bp),
    });
    steps.push({
      stage: 'Choose the release',
      text: 'Open Ropes and select the deck’s release. It comes with a short tripwire.',
      label: 'Ropes',
      icon: 'rope',
    });
  }
  const reach = lift ? 3.5 : 1.25,
    depth = 3;
  const a: V3 = [-reach, 0, depth],
    b: V3 = [reach, 0, depth];
  steps.push({
    stage: 'Draw a tripwire',
    text: swing
      ? 'Keep the back rope selected. Add a tripwire so it releases when a raider crosses.'
      : lift
        ? 'Add the tripwire to the short holding rope. The pulley ropes stay attached.'
        : 'Choose Add tripwire to set the two ends yourself.',
    label: 'Add tripwire',
    icon: 'rope',
  });
  steps.push({
    stage: 'Draw a tripwire',
    text: 'The top grid shows the path from above. Tap the first end.',
    view: 'plan',
    point: a,
    label: 'Start tripwire',
  });
  steps.push({
    stage: 'Draw a tripwire',
    text: 'Finish across the path. The dashed line shows where raiders will trigger it.',
    view: 'plan',
    from: a,
    point: b,
    label: 'Finish tripwire',
    change: (bp) => {
      const f = releaseLine(bp)!;
      return line(
        bp,
        drawWire(
          bp.pieces.find((p) => p.id === f.a)!,
          f,
          a,
          b,
        ),
      );
    },
  });
  steps.push({
    stage: 'Test the release',
    text: 'Test a copy. The marked rope releases after the parts settle. Drag the slider to see it again.',
    label: 'Test release',
    test: true,
    icon: 'play',
  });
  // A first look at the goal, built by exactly the actions that follow.
  const example = steps.reduce((bp, step) => step.change?.(bp) ?? bp, start);
  return {
    start,
    example,
    steps,
    stages: [...new Set(steps.map((s) => s.stage))],
    result: {
      swing: 'The back rope lets go. The other two ropes carry the beam through its swing.',
      grate: 'The grate falls with its load. The two posts stay in place.',
      chute: 'The deck tips and spills its stones. The hinge keeps it on the posts.',
      pulley: 'The stone drops and pulls the beam up. Watch both ends rise together.',
    }[kind],
  };
}
