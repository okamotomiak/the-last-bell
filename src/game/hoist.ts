import { withGear } from '../sim/fittings.ts';
import { knotAt, wheels, type Blueprint, type Fastening, type Piece } from '../sim/model.ts';
import type { TrapPlan } from './trapPlans.ts';

// No special motor or reserved ids. Follow the cords again after a plan is
// turned, copied, or re-wired. Ambiguous rigs keep their individual controls.
export function bridgeHoist(bp: Pick<Blueprint,'pieces'|'fastenings'>, deck: string) {
  const axle = bp.fastenings.find(f => f.hinge && (f.a === deck || f.b === deck));
  if (!axle) return;
  const other = (f: Fastening, id: string) => f.a === id ? f.b : f.b === id ? f.a : undefined;
  const lines = bp.fastenings.filter(f => f.cable);
  const controls = (id: string) => lines.flatMap(line => {
    if (!other(line,id) || line.rig?.payout) return [];
    const lever = bp.pieces.find(p => p.gear?.kind === 'lever' && p.gear.cords?.length === 1 &&
      p.gear.cords[0].line && p.gear.cords[0].to === line.id);
    return lever ? [{ lever, line }] : [];
  });
  const hoists = lines.flatMap(haul => {
    if (!haul.cable?.via) return [];
    const end = other(haul,deck);
    if (!end) return [];
    const weight = bp.pieces.find(p => p.id === end && (p.kind === 'stone' || p.kind === 'block'));
    if (!weight) return [];
    const path = wheels(haul.cable);
    const guide = end === haul.a ? path[0] : path.at(-1)!;
    const support = bp.pieces.find(p => p.id === guide.id);
    if (!support || knotAt(support,guide.point)[1] <= weight.y) return [];
    const lower = controls(deck).filter(c => c.line !== haul);
    const raise = controls(end).filter(c => c.line !== haul);
    if (lower.length > 1 || raise.length !== 1 || raise[0].lever === lower[0]?.lever) return [];
    return [{ axle, haul, weight, lower: lower.at(0), raise: raise[0] }];
  });
  return hoists.length === 1 ? hoists[0] : undefined;
}

// Open as editable stock. The cursor is on the near bank of The Dry Bridge.
export function counterweightBridge(): TrapPlan {
  const handle = (id: string, x: number, to: string): Piece => {
    const p = withGear({id,kind:'plank',x,y:.37,z:-1.85,yaw:0}, 'lever');
    p.gear!.cords = [{to,line:true}];
    return p;
  };
  return {
    name: 'Counterweight bridge', workshop: true, resetAfterRaid: true,
    pieces: [
      {id:'plank-1',kind:'plank',x:0,y:1.43436,z:.371617,yaw:270,cut:[3.1,.14,1.9],roll:65},
      {id:'post-1',kind:'post',x:1.4,y:1.8,z:-.6,yaw:0,cut:[.72,3.6,.72]},
      {id:'post-2',kind:'post',x:3.26,y:1.8,z:-.6,yaw:0,cut:[.7,3.6,.7]},
      {id:'plank-2',kind:'plank',x:2.2,y:3.74,z:-.6,yaw:0,cut:[2.8,.28,.42]},
      {id:'stone-1',kind:'stone',x:2.32,y:2.99,z:-.6,yaw:0,cut:[.68,.69,.68]},
      handle('plank-3',1.3,'stay'), handle('plank-4',3.2,'brake'),
    ],
    fastenings: [
      {id:'axle',a:'plank-1',b:'ground',kind:'iron',hinge:true},
      {id:'base',a:'post-1',b:'ground',kind:'iron'},
      {id:'stay',a:'post-1',b:'plank-1',kind:'rope',cable:{a:[0,1.656,0],b:[1.426,0,0]}},
      {id:'foot',a:'post-2',b:'ground',kind:'iron'},
      {id:'side',a:'plank-2',b:'post-1',kind:'iron'},
      {id:'cap',a:'plank-2',b:'post-2',kind:'iron'},
      {id:'brake',a:'plank-2',b:'stone-1',kind:'rope',cable:{a:[.12,-.13,0],b:[0,.32,0]}},
      {id:'haul',a:'plank-1',b:'stone-1',kind:'rope',cable:{
        a:[1.426,0,-.86], b:[0,.32,0], material:'chain', slack:2.94,
        via:{id:'post-1',point:[-.325,1.656,0]},more:[{id:'plank-2',point:[.12,-.13,0]}],
      }},
    ],
  };
}
