// A cutting list is editor guidance only. Each operation uses the ordinary
// workshop validators, costs and undo history. No recipe survives into physics.
import { dist } from '../sim/math.ts';
import { fitGear, fittings, trestles, type Gear } from '../sim/fittings.ts';
import { knotAt, sizeOf, wheels, wirePoints, type Blueprint, type Fastening, type JointStops, type Piece, type V3 } from '../sim/model.ts';
import { blank, room, centre, join, joints, linkWire, setPart, stock, timberParts, type Stock } from './designer.ts';
import { addPulley, connect, isJoin, knotWorld, setLine, splitLine } from './ropeEditor.ts';
import { faceNames, FACES, faces } from '../sim/spikes.ts';
import { configureGear, signal, spikeFace } from './workshopEdits.ts';
import type { TrapPlan } from './trapPlans.ts';

export type AssemblyStep = {
  tool: Stock | 'select' | 'joint' | 'rope' | 'chain' | 'pulley' | 'wire' | 'signal' | 'rails' | 'spikes';
  detail: string;
  targets: V3[];
  preview?: Piece;
  build: (bp: Blueprint) => Blueprint | string;
};
const metres = (n: number) => +n.toFixed(3);
const near = (a: V3, p: Piece) => Math.hypot(a[0] - p.x, a[2] - p.z) < 0.02;
/** The settings of a mechanism that differ from a new one, in words. */
function settings(g: Gear): string {
  const say: string[] = [];
  if (g.sealed) say.push('sealed');
  if (g.kind === 'plate') say.push('trip load ' + g.threshold + ' kg');
  if (g.kind === 'bow') say.push(...(g.fireBolt ? ['fire bolt'] : []), ...(g.lowAim ? ['aim low'] : []));
  if (g.kind === 'cart') say.push('track ' + g.travel + ' m', 'rail drop ' + (g.drop ?? 0) + ' m');
  return say.map((t) => ' · ' + t).join('');
}
/** The limits of a hinge or a swivel, as the designer labels them. */
const stopsText = (s: JointStops) => s.free ? '' : 'axes' in s ? ` · limits X ${s.axes[0]}°, Y ${s.axes[2]}°, Z ${s.axes[1]}°` : ` · stops ${s.min}° to ${s.max}°`;
type Fork = {join:Piece; second:Fastening; t:number};
/** Puts the plan's join into the first rope, under the names the plan uses. */
function tieInto(bp: Blueprint, plan: TrapPlan, {join, second, t}: Fork): Blueprint | string {
  const first = plan.fastenings.find(f => f.b===join.id)!, split = splitLine(bp,{id:first.id,leg:0,t});
  if (typeof split === 'string') return split;
  const made = split.knot.id, half = split.bp.fastenings.find(f => f.a===made)!;
  return {...split.bp,
    pieces:split.bp.pieces.map(p => p.id===made ? {...p, id:join.id, x:join.x, y:join.y, z:join.z} : p),
    fastenings:split.bp.fastenings.map(f => f===half ? {...f, id:second.id, a:join.id} : f.b===made ? {...f, b:join.id} : f)};
}
export function cuttingList(plan: TrapPlan): AssemblyStep[] {
  const steps: AssemblyStep[] = [];
  const hardware: AssemblyStep[] = [];
  const part = (id: string) => plan.pieces.find(p => p.id === id)!;
  // A cart on a raised track brings its own posts, already fixed to the ground.
  const legs = new Set(plan.pieces.flatMap(p => p.gear?.kind === 'cart' ? trestles(p) : []).map(at => plan.pieces.find(q => q.kind === 'post' && near(at,q))!.id));
  const named = (next: Blueprint | string, before: Blueprint) => {
    if (typeof next === 'string') return next;
    const ids = new Map<string,string>();
    for (const p of next.pieces) if (!before.pieces.some(q => q.id === p.id)) {
      const leg = plan.pieces.find(q => legs.has(q.id) && near([p.x,p.y,p.z],q));
      if (leg) ids.set(p.id,leg.id);
    }
    const id = (old: string) => ids.get(old) ?? old;
    return ids.size ? {...next, pieces: next.pieces.map(p => ({...p, id:id(p.id)})), fastenings: next.fastenings.map(f => ({...f, a:id(f.a), b:id(f.b)}))} : next;
  };
  for (const p of plan.pieces) {
    if (legs.has(p.id) || isJoin(p)) continue;
    // a rail gate starts as a plain panel, its rails are fitted afterwards
    const fitted = p.gear && p.gear.kind !== 'slide' ? p.gear : undefined;
    const tool = fitted ? fitted.kind as Exclude<typeof fitted.kind, 'ring'> : p.sawn ? 'sawn' : timberParts.find(k => k === p.kind);
    if (!tool) throw new Error('Unsupported stock in ' + plan.name);
    const make = (bp: Blueprint): Piece => {
      const cut = stock(bp,tool,p.yaw,p.postHeight);
      if (p.cut) { delete cut.postHeight; cut.cut = [...p.cut]; }
      if (p.round) cut.round = true;
      if (p.roll) cut.roll = p.roll;
      if (fitted) { const { cords: _, ...gear } = fitted; cut.gear = gear; }
      return {...cut, id:p.id, x:p.x, y:p.y, z:p.z};
    };
    const dims = sizeOf(p).map(metres);
    const preview = make(blank());
    steps.push({tool, preview, targets:[centre(p)],
      detail: dims.join(' × ') + ' m' + (p.roll ? ' · tilt ' + p.roll + '°' : '') + (p.yaw ? ' · turn ' + p.yaw + '°' : '') + (fitted ? settings(fitted) : ''),
      build: bp => named(setPart(bp,make(bp),false),bp)});
    if (p.gear?.kind === 'slide') {
      const {stop,travel,follow,rail,framed} = p.gear;
      hardware.push({tool:'rails', targets:[centre(p)], detail:'Fit rails · ' + (rail === 'up' ? 'lift ' : 'slide ' + rail + ' ') + stop + ' m' + (framed ? ' · mount on posts' : '') + (follow ? ' · follow gate orders' : ''),
        build:bp => configureGear(bp,bp.pieces.find(q=>q.id===p.id)!,{...fitGear('slide'),stop,travel,follow,rail,framed})});
    }
  }
  for (const p of plan.pieces) if (p.spikes) {
    const sides = faces(p.spikes), names = faceNames(p), half = sizeOf(p).map(n => n / 2);
    hardware.push({tool:'spikes', detail:'Set spikes on the ' + sides.map(i => names[i].toLowerCase()).join(' and ') + (sides.length > 1 ? ' sides' : ' side'),
      targets:sides.map(i => knotAt(p, FACES[i].map((n,k) => n * half[k]) as V3)),
      build:bp => sides.reduce((next,i) => spikeFace(next,[p.id],i,true).bp,bp)});
  }
  steps.push(...hardware);
  const lineOf = (bp:Pick<Blueprint,'fastenings'>,id:string) => bp.fastenings.find(q=>q.id===id)!;
  const contacts = joints({...blank(),...plan});
  // A join is made the way a player makes one: a whole rope first, then another tied to it.
  const forks = new Map<string,Fork>();
  for (const p of plan.pieces.filter(isJoin)) {
    const [first,second,branch,...more] = plan.fastenings.filter(f => f.a===p.id || f.b===p.id);
    if (!branch || more.length || first.b!==p.id || second.a!==p.id || [first,second].some(f => f.cable?.slack || f.cable?.via)) throw new Error('Unsupported rope join in ' + plan.name);
    const from=knotWorld(plan.pieces,{id:first.a,point:first.cable!.a}), to=knotWorld(plan.pieces,{id:second.b,point:second.cable!.b});
    const fork = {join:p, second, t:dist(from,[p.x,p.y,p.z])/dist(from,to)};
    forks.set(first.id,fork);
    forks.set(second.id,fork);
    forks.set(branch.id,fork);
  }
  const wires = new Map<string,{ends:[V3,V3]; ids:string[]}>();
  for (const f of plan.fastenings) {
    const c = f.cable;
    if (!c && f.b==='ground' && legs.has(f.a)) continue;
    if (!c) {
      const match = contacts.find(j => (j.a===f.a && j.b===f.b) || (j.a===f.b && j.b===f.a));
      if (!match) throw new Error('Missing contact for ' + f.id);
      const kind = f.hinge ? 'hinge' : f.pivot ? 'pin' : f.kind, stops = f.stops, limits = stops ? stopsText(stops) : '';
      steps.push({tool:'joint', detail:(f.pivot ? 'Set a Swivel Joint' : f.hinge ? (f.b==='ground' ? 'Hinge the foot to the ground' : 'Hinge the deck to the bank') :
        f.b==='ground' ? 'Anchor the foot with iron' : 'Fasten the touching faces with iron') + limits,
        targets:[match.p],build:bp=>{
          const next=join(bp,match,kind);
          return typeof next==='string' || !stops ? next : {...next,fastenings:next.fastenings.map(q=>q.a===match.a && q.b===match.b && !q.cable ? {...q,stops:structuredClone(stops)} : q)};
        }});
      continue;
    }
    const fork = forks.get(f.id);
    if (fork?.second===f) continue;
    const whole = fork && f.b===fork.join.id, a={id:f.a,point:c.a}, b=whole ? {id:fork.second.b,point:fork.second.cable!.b} : {id:f.b,point:c.b};
    steps.push({tool:c.material==='chain'?'chain':'rope', targets:[knotWorld(plan.pieces,a),knotWorld(plan.pieces,b)],
      detail:(fork && !whole ? 'Tie one end anywhere along the first rope' : 'Tie both ends') + (c.slack ? ' · add ' + c.slack + ' m slack' : ' · no slack'),
      build:start=>{
        const bp=fork && !whole ? tieInto(start,plan,fork) : start;
        if (typeof bp==='string') return bp;
        const link=connect(bp,a,b);
        link.id=f.id;
        if (c.material) link.cable!.material=c.material;
        if (c.slack) link.cable!.slack=c.slack;
        return setLine(bp,room,link);
      }});
    for (const wheel of wheels(c)) {
      steps.push({tool:'pulley',detail:'Route the line over this support',targets:[knotWorld(plan.pieces,wheel)],
        build:bp=>setLine(bp,room,addPulley(lineOf(bp,f.id),wheel))});
    }
    if (f.rig?.wire) {
      const ends=wirePoints(part(f.a),room,f.rig);
      const key=JSON.stringify(ends);
      const group=wires.get(key) ?? {ends,ids:[]};
      group.ids.push(f.id);
      wires.set(key,group);
    }
  }
  for (const {ends,ids} of wires.values()) {
    steps.push({tool:'wire',detail:'Set both stakes · release '+ids.length+(ids.length===1?' line':' lines'),
      targets:ends,build:bp=>linkWire(bp,ids.map(id=>lineOf(bp,id)),...ends)});
  }
  for (const p of plan.pieces) for (const cord of p.gear?.cords ?? []) {
    const from = fittings[p.gear!.kind].label.toLowerCase();
    if (!cord.line) {
      const to = part(cord.to).gear!.kind;
      steps.push({tool:'signal',detail:'Connect the ' + from + ' to the ' + (to === 'slide' ? 'gate' : fittings[to].label.toLowerCase()),
        targets:[centre(p),centre(part(cord.to))],
        build:bp=>signal(bp,bp.pieces.find(q=>q.id===p.id)!,cord)});
      continue;
    }
    const f=lineOf(plan,cord.to);
    if (!cord.line || !f?.cable) throw new Error('Missing release line in ' + plan.name);
    const a=knotAt(part(f.a),f.cable.a), b=knotAt(part(f.b),f.cable.b);
    steps.push({tool:'signal',detail:'Connect the ' + from + ' to the release line',
      targets:[centre(p),[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2]],
      build:bp=>signal(bp,bp.pieces.find(q=>q.id===p.id)!,cord)});
  }
  return steps;
}
