// A walled mouth with one narrow way in, and what somebody has left lying in it. Used by the clearing tests.
import { D, row, run, yard, timeOf, type Simulation } from './people.lab.ts';
import { deadfallParts } from '../src/sim/deadfall.ts';
import type { Blueprint, Group, Kind, Rubble, V3 } from '../src/sim/model.ts';
/** Four courses of stone right across, less a gap of 2 m in the middle. */
export function mouth(loose: Rubble[], gate = false): Blueprint {
  const courses = Array.from({ length: 4 }, () => row('stone', 13, -3.12, 0.52, -2.4, 90).filter((_, i) => i < 5 || i > 8)).flat(), bp = D('timber', courses, 'mortar');
  if (gate) bp.pieces.push({ id: 'gate-1', kind: 'gate', x: 0.26, y: 1.1, z: -3.2, yaw: 0 });
  bp.rubble = loose; return bp;
}
export const chunk = (n: number, x: number, y: number, z: number, dims: V3 = [0.9, 0.5, 0.5], from: Kind = 'stone', kind: Rubble['kind'] = 'stone'): Rubble => ({ id: `rubble-${n}`, from, kind, dims, p: [x, y, z], q: [0, 0, 0, 1], cut: [false, false], wear: 0 });
/** The way in is a rock chute between its two posts, with a closed gate behind it: what the first raiders set off is what the rest find in their way. */
export function sprung(gate = false): Blueprint {
  const bp = D('timber', [...row('post', 2, -1.7, 3.4, -2.4), ...Array.from({ length: 5 }, () => row('stone', 13, -3.12, 0.52, -2.4, 90).filter((_, i) => i < 2 || i > 10)).flat()], 'mortar'), posts = bp.pieces.filter(p => p.kind === 'post'), parts = deadfallParts('chute', posts[0], posts[1], bp.pieces, 4);
  bp.pieces.push(...parts); bp.fastenings.push(...posts.map(p => ({ id: 'f-' + p.id, a: p.id, b: 'ground', kind: 'iron' as const })), { id: 'f-chute', a: parts[0].id, b: 'ground', kind: 'rope' }); if (gate) bp.pieces.push({ id: 'gate-1', kind: 'gate', x: 0, y: 1.1, z: -3.6, yaw: 0 }); return bp;
}
/** Two high across the gap. */
export const heap = () => [chunk(1, -0.22, 0.26, -2.4), chunk(2, 0.74, 0.26, -2.4), chunk(3, -0.2, 0.78, -2.4), chunk(4, 0.72, 0.78, -2.35)];
export const band = (type: Group['type'], count: number, t = 0): Group => ({ type, count, t, x: 0, z: 8 } as Group);
export function siege(bp: Blueprint, groups: Group[], seconds = 60, each?: (s: Simulation) => void) { return run(bp, yard(groups, { duration: seconds }), {}, each, seconds); }
if (process.argv[1]?.endsWith('clearing.lab.ts')) {
  const [who = 'footman', n = '5', gate = ''] = process.argv.slice(2); let last = '';
  const r = siege(process.env.CHUTE ? sprung(!!gate) : mouth(heap(), !!gate), [band(who as Group['type'], +n)], 60, s => { const l = s.tick === 30 && s.links.find(l => l.id === 'f-chute'); if (l) s.release(l, null, 0); if (s.tick % 60 === 0) { const now = s.units.list.filter(u => u.side === 'raid').map(u => `${u.id} ${u.mem.job} (${u.x.toFixed(1)},${u.z.toFixed(1)}) ${u.reason}`).join(' | '); if (now !== last) console.log(timeOf(s.tick).toFixed(0), s.units.war.plan.kind, now, s.bodies.filter(b => !b.gone && /^(rubble|plank)/.test(b.id) || s.bp.pieces.some(p => p.id === b.id && p.cargo)).map(b => s.pos(b).map(x => x.toFixed(1)).join()).join(' ')); last = now; } });
  console.log(r.result, Math.round(r.ms)); for (const e of r.events) if (/muster|captured|hurt|fall|down/.test(e.type)) console.log(timeOf(e.tick).toFixed(1), e.type, e.observed, e.inferred ?? '');
}
