// A cutting list is editor guidance only. Each operation uses the ordinary
// workshop validators, costs and undo history. No recipe survives into physics.
import { animal, fitGear } from '../sim/fittings.ts';
import { knotAt, sizeOf, wheels, wirePoints, type Blueprint, type Piece, type V3 } from '../sim/model.ts';
import { blank, bench, centre, join, joints, linkWire, setPart, stock, timberParts, type Stock } from './designer.ts';
import { addPulley, connect, knotWorld, setLine } from './ropeEditor.ts';
import { configureGear, signal } from './workshopEdits.ts';
import type { TrapPlan } from './trapPlans.ts';

export type AssemblyStep = {
  tool: Stock | 'joint' | 'rope' | 'chain' | 'pulley' | 'wire' | 'signal' | 'rails';
  detail: string;
  targets: V3[];
  preview?: Piece;
  build: (bp: Blueprint) => Blueprint | string;
};
const metres = (n: number) => +n.toFixed(3);
export function cuttingList(plan: TrapPlan): AssemblyStep[] {
  const steps: AssemblyStep[] = [];
  const hardware: AssemblyStep[] = [];
  const part = (id: string) => plan.pieces.find(p => p.id === id)!;
  for (const p of plan.pieces) {
    const tool = p.gear && (animal(p.gear.kind) || p.gear.kind==='trip' || p.gear.kind==='lever') ? p.gear.kind : p.sawn ? 'sawn' :
      timberParts.find(k => k === p.kind);
    if (!tool || (p.gear && !animal(p.gear.kind) && !['lever','slide','trip'].includes(p.gear.kind)))
      throw new Error('Unsupported stock in starter ' + plan.name);
    const make = (bp: Blueprint): Piece => {
      const cut = stock(bp,tool,p.yaw,p.postHeight);
      if (p.cut) { delete cut.postHeight; cut.cut = [...p.cut]; }
      if (p.round) cut.round = true;
      if (p.roll) cut.roll = p.roll;
      return {...cut, id:p.id, x:p.x, y:p.y, z:p.z};
    };
    const dims = sizeOf(p).map(metres);
    const preview = make(blank());
    steps.push({tool, preview, targets:[centre(p)],
      detail: dims.join(' × ') + ' m' + (p.roll ? ' · tilt ' + p.roll + '°' : '') + (p.yaw ? ' · turn ' + p.yaw + '°' : ''),
      build: bp => setPart(bp,make(bp),false)});
    if (p.gear?.kind === 'slide') {
      const {stop,travel,follow,rail,framed} = p.gear;
      hardware.push({tool:'rails', targets:[centre(p)], detail:'Fit rails · lift ' + stop + ' m · mount on posts · follow gate orders',
        build:bp => configureGear(bp,bp.pieces.find(q=>q.id===p.id)!,{...fitGear('slide'),stop,travel,follow,rail,framed})});
    }
  }
  steps.push(...hardware);
  const lineOf = (bp:Pick<Blueprint,'fastenings'>,id:string) => bp.fastenings.find(q=>q.id===id)!;
  const contacts = joints({...blank(),...plan});
  const wires = new Map<string,{ends:[V3,V3]; ids:string[]}>();
  for (const f of plan.fastenings) {
    const c = f.cable;
    if (!c) {
      const match = contacts.find(j => (j.a===f.a && j.b===f.b) || (j.a===f.b && j.b===f.a));
      if (!match) throw new Error('Missing contact for ' + f.id);
      const kind = f.hinge ? 'hinge' : f.kind;
      steps.push({tool:'joint', detail:f.hinge ? 'Hinge the deck to the bank' :
        f.b==='ground' ? 'Anchor the foot with iron' : 'Fasten the touching faces with iron',
        targets:[match.p],build:bp=>join(bp,match,kind)});
      continue;
    }
    const a={id:f.a,point:c.a}, b={id:f.b,point:c.b};
    steps.push({tool:c.material==='chain'?'chain':'rope', targets:[knotWorld(plan.pieces,a),knotWorld(plan.pieces,b)],
      detail:'Tie both ends' + (c.slack ? ' · add ' + c.slack + ' m slack' : ' · no slack'),
      build:bp=>{
        const link=connect(bp,a,b);
        link.id=f.id;
        if (c.material) link.cable!.material=c.material;
        if (c.slack) link.cable!.slack=c.slack;
        return setLine(bp,bench,link);
      }});
    for (const wheel of wheels(c)) {
      steps.push({tool:'pulley',detail:'Route the line over this support',targets:[knotWorld(plan.pieces,wheel)],
        build:bp=>setLine(bp,bench,addPulley(lineOf(bp,f.id),wheel))});
    }
    if (f.rig?.wire) {
      const ends=wirePoints(part(f.a),bench,f.rig);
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
    if (!cord.line) {
      steps.push({tool:'signal',detail:'Connect the trip line to the gate',
        targets:[centre(p),centre(part(cord.to))],
        build:bp=>signal(bp,bp.pieces.find(q=>q.id===p.id)!,cord)});
      continue;
    }
    const f=lineOf(plan,cord.to);
    if (!cord.line || !f?.cable) throw new Error('Missing release line in ' + plan.name);
    const a=knotAt(part(f.a),f.cable.a), b=knotAt(part(f.b),f.cable.b);
    steps.push({tool:'signal',detail:'Connect the lever to the release line',
      targets:[centre(p),[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2]],
      build:bp=>signal(bp,bp.pieces.find(q=>q.id===p.id)!,cord)});
  }
  return steps;
}
