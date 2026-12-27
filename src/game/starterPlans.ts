import { fitGear, withGear, type Animal } from '../sim/fittings.ts';
import { knotAt, type Piece, type Fastening, type V3 } from '../sim/model.ts';
import { counterweightBridge } from './hoist.ts';
import { drawWire } from './ropeEditor.ts';
import type { TrapPlan } from './trapPlans.ts';

// Fresh ordinary parts every time. Neither a saved copy nor its name is a
// reference to the template. All releases use the normal Designer wire rules.
function plan(name: string, pieces: Piece[], fastenings: Fastening[] = []): TrapPlan {
  return { name, workshop: true, resetAfterRaid: true, pieces, fastenings };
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

// A separate line on each cylinder keeps the upper logs from starting a
// cascade before the common wire is pulled. All three roll independently.
function logRamp(triple = false) {
  // It stands beside the path and rolls across it. Facing the raiders it only
  // blocks the way, and they walk round both the ramp and the logs. The wire is
  // far enough up the path that they reach the foot as the logs do.
  const half = triple ? 1.8 : 1.5, roll = 35, angle = roll * Math.PI / 180;
  const deck: Piece = { id: 'plank-1', kind: 'plank', x: -half - .6, z: 0, yaw: 180, roll,
    y: half * Math.sin(angle) + .07 * Math.cos(angle), cut: [2 * half, .14, 2.2] };
  const radius = triple ? .21 : .24;
  const clearance = radius * (Math.sin(angle) + Math.cos(angle));
  const pieces = [deck], lines = [foot(deck)];
  // Two posts carry the high end. The clamp at the foot only stops it sliding.
  for (const side of [-1,1]) {
    const thick = .2, [x,y,z] = knotAt(deck, [half - .3, -.07, side * .85]), h = +(y - thick / 2 * Math.tan(angle)).toFixed(3);
    const post: Piece = { id: side < 0 ? 'post-1' : 'post-2', kind: 'post', x, y: h / 2, z, yaw: 0, cut: [thick, h, thick] };
    pieces.push(post);
    lines.push(foot(post), { id: 'prop-' + post.id, a: post.id, b: deck.id, kind: 'iron' });
  }
  for (const offset of triple ? [1.32, .8, .28] : [.9]) {
    const [x,y,z] = knotAt(deck, [offset, .07 + clearance, 0]);
    const n = pieces.length - 2;
    const log: Piece = { id: 'beam-' + n, kind: 'beam', x, y, z, yaw: 90, cut: [2, 2*radius, 2*radius] };
    const line = tie(deck, log, [half - .12,.07,0], [0,0,0], 3);
    lines.push({...line, id: 'hold-' + n});
    pieces.push(log);
  }
  return plan(triple ? 'Log roll' : 'Log ramp', pieces, lines);
}

function gate(house = false) {
  // Fit the same winch and stops players can put on any panel.
  const panel: Piece = {id:'merlon-1',kind:'merlon',x:0,y:1.1,z:0,yaw:0,cut:[2.4,2.2,.24],
    gear:{...fitGear('slide'),travel:2.2,stop:2.15,follow:true,framed:true}};
  const posts: Piece[] = [-1,1].map((side,i) => ({
    id: 'post-' + (i+1), kind: 'post', x: side*1.5, y: 2.4, z: 0, yaw: 0, cut: [.54,4.8,.54],
  }));
  const lintel: Piece = {id:'beam-1',kind:'beam',x:0,y:4.95,z:0,yaw:0,sawn:true,cut:[3.5,.3,.4]};
  const pieces = [panel,...posts,lintel];
  const ties = posts.flatMap((p): Fastening[] => [
    foot(p), { id: 'tie-' + p.id, a: p.id, b: lintel.id, kind: 'iron' },
  ]);
  if (house) {
    const jib: Piece = {id:'beam-2',kind:'beam',x:0,y:5.25,z:-.5,yaw:90,sawn:true,cut:[1.8,.3,.36]};
    const weight: Piece = {id:'stone-1',kind:'stone',x:0,y:3.2,z:-1.25,yaw:0,cut:[.32,.32,.32]};
    pieces.push(jib,weight);
    ties.push({id:'cross',a:lintel.id,b:jib.id,kind:'iron'},
      {id:'haul',a:panel.id,b:weight.id,kind:'rope',cable:{material:'chain',a:[0,1,0],b:[0,.14,0],
        via:{id:lintel.id,point:[0,-.14,0]},more:[{id:jib.id,point:[.75,-.14,0]}]}});
  }
  return plan(house ? 'Timber gatehouse' : 'Gate',pieces,ties);
}

// The trigger operates the gate. The occupant can also escape via a breach.
function pen(k:Animal,name:string,xs=[0]) {
  const {pieces,fastenings} = gate();
  // Open rails leave sight lines to the occupant. Each can break independently.
  const rear: Piece[] = [-1,1].map((sign,i)=>({
    id:'post-'+(i+3),kind:'post',x:sign*1.5,y:.96,z:-3.75,yaw:0,cut:[.36,1.92,.36]
  }));
  pieces.push(...rear);
  fastenings.push(...rear.map(foot));
  let serial=2;
  for(const y of [.3,.98,1.66]) for(const x of [-1.5,1.5,0]) {
    const bar:Piece={id:'beam-'+serial++,kind:'beam',sawn:true,x,y,z:x?-1.92:-3.75,
      yaw:x?90:0,cut:[x?3.3:2.64,.22,.18]};
    const ends=x ? [pieces[x<0?1:2],rear[x<0?0:1]] : rear;
    pieces.push(bar);
    for(const end of ends) fastenings.push({id:bar.id+'-'+end.id,a:end.id,b:bar.id,kind:'iron'});
  }
  // The tripwire is plank-2, whoever else is in there comes after it.
  const inside = xs.map((x,i)=>withGear({id:'plank-'+(i?i+2:1),kind:'plank',x,y:0,z:-2,yaw:0},k));
  for(const p of inside) p.y=p.cut![1]/2;
  const line = withGear({id:'plank-2',kind:'plank',x:0,y:.035,z:2.5,yaw:0},'trip');
  line.cut![0]=5;
  line.gear!.cords=[{to:pieces[0].id}];
  pieces.push(...inside,line);
  return plan(name,pieces,fastenings);
}

export function starterPlans() {
  return [
    { icon: 'gate', plan: gate(), hint: 'Open or shut one gate or all together. Leave room above it.' },
    { icon: 'logroll', plan: logRamp(true), hint: 'Stand it beside the path. One tripwire sends three logs rolling across.' },
    { icon: 'swing', plan: suspended('swing'), hint: 'The rear rope lets out and the log swings between the posts.' },
    { icon: 'chute', plan: suspended('chute'), hint: 'One end tips down to spill the stones.' },
    { icon: 'grate', plan: suspended('drop'), hint: 'One tripwire lowers both ends of the loaded deck at once.' },
    { icon: 'plank', plan: logRamp(), hint: 'Stand it beside the path, with the tripwire where raiders come from.' },
    { icon: 'gate', woodcut: 'counterGate', plan: gate(true), hint: 'A chain over two pulleys lowers a stone as the panel rises. Leave room behind it.' },
    { icon: 'shop-dog', woodcut: 'dog', plan: pen('dog','War dog pen'), hint: 'A raider trips the gate. The dog bites either side or flees if nobody is in reach.' },
    { icon: 'shop-dog', woodcut: 'kennel', plan: pen('dog','War dog kennel',[0,-.75,.75]), hint: 'One tripwire frees three dogs. They hunt as a pack, beasts first, and spare your people.' },
    { icon: 'shop-bear', woodcut: 'bear', plan: pen('bear','Bear pen'), hint: 'Face the gate toward the enemy. The bear attacks either side or runs away without a target.' },
    { icon: 'bridge', plan: counterweightBridge(), hint: 'Place the hinge at the bank. A guard or mason can lower it once and raise it once.' },
  ];
}
