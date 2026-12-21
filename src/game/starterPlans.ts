import { SPEC, knotAt, type Piece, type Fastening, type V3 } from '../sim/model.ts';
import { counterweightBridge } from './hoist.ts';
import { drawWire } from './ropeEditor.ts';
import type { TrapPlan } from './trapPlans.ts';

// Fresh ordinary parts every time. Neither a saved copy nor its name is a
// reference to the template. All releases use the normal Designer wire rules.
function plan(name: string, pieces: Piece[], fastenings: Fastening[] = []): TrapPlan {
  return { name, workshop: true, resetAfterRaid: true, pieces, fastenings };
}
function single(kind: 'gate' | 'logroll') {
  return plan(SPEC[kind].name, [{ id: kind + '-1', kind, x: 0, y: SPEC[kind].size[1]/2, z: 0, yaw: 0 }]);
}
function foot(p: Piece): Fastening {
  return { id: 'foot-' + p.id, a: p.id, b: 'ground', kind: 'iron' };
}
function tie(p: Piece, load: Piece, a: V3, b: V3, trip?: number): Fastening {
  const f: Fastening = { id: 'line-' + p.id, a: p.id, b: load.id, kind: 'rope', cable: { a, b } };
  return trip === undefined ? f : drawWire(p, f, [-1, 0, trip], [1, 0, trip]);
}

// Same positions and shared wires as in the hands-on lessons.
function suspended(type: 'swing' | 'chute' | 'drop') {
  const swing = type === 'swing';
  const post = (n: number, x: number, z = 0): Piece =>
    ({ id: 'post-' + n, kind: 'post', x, y: 1.8, z, yaw: 0, postHeight: 3.6 });
  const kind = swing ? 'beam' : 'plank';
  const load: Piece = { id: kind + '-1', kind, x: 0, y: 2.25, z: swing ? -1.5 : 0, yaw: 0 };
  const pieces = [load], anchors: Fastening[] = [];
  for (const side of [-1,1]) {
    const n = side < 0 ? 1 : 2;
    const p = post(n, side * 1.5);
    pieces.push(p);
    const release = type === 'drop' || (type === 'chute' && side > 0);
    anchors.push(foot(p), tie(p, load, [0,1.656,0], [side * 1.15,0,0], release ? 1 : undefined));
    if (!swing) pieces.push({ id: 'stone-' + n, kind: 'stone', x: side * .5, y: 2.57, z: 0, yaw: 0 });
  }
  if (swing) {
    const rear = post(3, 0, -3);
    pieces.push(rear);
    anchors.push(foot(rear), tie(rear, load, [0,0,0], [0,0,0], 1));
  }
  return plan(swing ? 'Swinging log' : type === 'drop' ? 'Dropping platform' : 'Boulder deadfall', pieces, anchors);
}

function logRamp() {
  const roll = 32, angle = roll * Math.PI / 180;
  const deck: Piece = { id: 'plank-1', kind: 'plank', x: 0, z: 0, yaw: 90, roll,
    y: 1.5 * Math.sin(angle) + .07 * Math.cos(angle), cut: [3, .14, 2.2] };
  const radius = .24;
  // Placement checks the log's square bounds before the round body settles.
  const clearance = radius * (Math.sin(angle) + Math.cos(angle));
  const [x, y, z] = knotAt(deck, [.9, .07 + clearance, 0]);
  const log: Piece = { id: 'beam-1', kind: 'beam', x, y, z, yaw: 0, cut: [2, 2 * radius, 2 * radius] };
  return plan('Log ramp', [deck, log], [foot(deck), tie(deck, log, [1.38,.07,0], [0,0,0], 2.5)]);
}

function gatehouse() {
  const gate = single('gate').pieces[0];
  const posts: Piece[] = [-1,1].map((side,i) => ({
    id: 'post-' + (i+1), kind: 'post', x: side * 1.55, y: 2.9, z: 0, yaw: 0, cut: [.4,5.8,.4],
  }));
  const lintel: Piece = { id: 'beam-1', kind: 'beam', x: 0, y: 5.95, z: 0, yaw: 0, sawn: true, cut: [3.6,.3,.4] };
  return plan('Timber gatehouse', [gate, ...posts, lintel], posts.flatMap((p): Fastening[] => [
    foot(p), { id: 'tie-' + p.id, a: p.id, b: lintel.id, kind: 'iron' },
  ]));
}

export function starterPlans() {
  return [
    { icon: 'gate', plan: single('gate'), hint: 'Open or shut one gate or all together. Leave room above it.' },
    { icon: 'logroll', plan: single('logroll'), hint: 'Trip three logs on the ground. Place on a wall edge for a guard or mason to release.' },
    { icon: 'swing', plan: suspended('swing'), hint: 'The rear rope lets out and the log swings between the posts.' },
    { icon: 'chute', plan: suspended('chute'), hint: 'One end tips down to spill the stones.' },
    { icon: 'grate', plan: suspended('drop'), hint: 'One tripwire lowers both ends of the loaded deck at once.' },
    { icon: 'plank', plan: logRamp(), hint: 'Change the slope, log size or trigger position. The line pays out as the log rolls.' },
    { icon: 'gate', plan: gatehouse(), hint: 'Edit the posts and crossbeam around a standard lifting gate.' },
    { icon: 'bridge', plan: counterweightBridge(), hint: 'Place the hinge at the bank. A guard or mason can lower it once and raise it once.' },
  ];
}
