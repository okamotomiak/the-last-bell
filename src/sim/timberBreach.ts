// Cross-section relative to the 40 cm stock post. Physics stores cylinder
// radius in dims[0], including turned beams and broken sections.
import type { Body, Link, Simulation } from './sim.ts';
import type { Person } from './units.ts';
import { TUNE } from './tune.ts';
import { label } from './model.ts';
import { rot, v } from './math.ts';

// A board, a beam or a block counts from a standard one of its kind. A great
// block has up to 70 times that, and by all of it a wall of them would hold
// for good, so it gains a little less than the wood there is to cut.
export const section = (b: Body) => b.kind === 'log' ? (b.dims[0] / .2) ** 2
  : b.kind === 'board' ? Math.max(1, b.timberSection ?? 1) ** .7 : 1;

// A flame eats its way in from the surface, so time scales with radius. A
// block burns as long as a post of its thickness, and no board or beam goes
// faster than it always did.
export const burnSpan = (b: Body) => b.kind === 'building' ? 62 : b.kind === 'log' ? 26 * b.dims[0] / .2
  : b.kind === 'board' ? 26 * Math.max(1, Math.min(...b.dims) / .4) : 26;
export const ramWear = (b: Body) => .34 / section(b);
export const blastWear = (b: Body) => .85 / section(b);

/** Relative kinetic energy at contact. A square 18 kg shot at 38 m/s
 * splits a stock post. A glancing hit spends less energy in the wood.
 * Above 40 cm, shaft drag over the extra depth also limits penetration. */
export function boltWear(b: Body, mass: number, speed: number, normal: number, strength: number) {
  const energy = mass / 18 * (speed / 38) ** 2;
  const cut = section(b);
  return energy * (.25 + .75 * normal ** 2) / (cut * Math.max(1, Math.sqrt(cut)) * strength);
}

// A pull works one lashing at a time. Iron feet, chains, hinges and
// mechanisms must still be defeated normally. Work stays with the joint
// so a second attacker can help, but a rebuilt joint starts intact.
const grip: Partial<Record<Person['type'], number>> = {
  siegeGiant: 1.25, troll: .8, pitLord: .8, chainFiend: .65, hellsmith: .6, orc: .14, axeman: .14, sapper: .14,
};
export interface Pull { link: Link; effort: number; blows: number; remaining: number }
export function pullPlan(S: Simulation, u: Person, b: Body, hits: number, hurt: boolean): Pull | null {
  if (b.kind !== 'log' || b.frame || b.held || b.gone || hits <= 1 || !S.links.length) return null;
  const power = grip[u.type];
  if (!power || S.T.chopRate <= 0) return null;
  const mass = b.rb.mass();
  // A heavy trunk resists being rocked. Nobody hauls an arbitrarily
  // large post out just because a single rope is holding it.
  const leverage = power * (hurt ? .5 : 1);
  if (mass > 2400 * leverage) return null;
  const effort = leverage * S.T.chopRate / (1 + mass / 1800);
  let link: Link | undefined, remaining = Infinity, blows = 0;
  for (const l of S.links) {
    if (l.cable?.guides?.some(g => g.body === b)) return null;
    if (l.a !== b && l.b !== b) continue;
    if (l.kind !== 'rope' || l.hinge || l.pivot || l.retainer || l.cable?.material === 'chain') return null;
    const strain = Math.min(.75, S.flex(l) / l.limit);
    const left = Math.max(0, l.limit / TUNE.rope.limit * (1 - strain) - (l.pried ?? 0));
    blows += Math.max(1, Math.ceil(left / effort));
    if (blows >= hits) return null;
    if (left < remaining) { remaining = left; link = l; }
  }
  return link ? { link, effort, blows, remaining } : null;
}

/** Rock it towards the attacker and off to one side. Apply the force
 * above the centre so an upright post tips rather than just skidding.
 * The freed log remains an ordinary obstacle, and can be picked up. */
export function haul(S: Simulation, u: Person, b: Body, plan: Pull, /** he means to keep it in his hands */ keeps = false) {
  const { link, effort, remaining } = plan;
  if (remaining > effort) {
    link.pried = (link.pried ?? 0) + effort;
    return false;
  }
  const why = label(u.id) + ' tore the rope loose';
  S.release(link, u.id, link.limit, why, false, { material: 'rope', ratio: 1 });
  if (S.links.some(l => l.a === b || l.b === b)) return false;
  if (keeps) return true;
  const [x, y, z] = S.pos(b), dx = u.x - x, dz = u.z - z, d = Math.hypot(dx, dz) || 1;
  const sign = b.slot % 2 ? 1 : -1, up = Math.abs(rot(S.rotation(b), [0, 1, 0])[1]);
  const j = Math.min(b.rb.mass() * 2.4, 2100 * effort) / d;
  b.rb.applyImpulseAtPoint(v([j * (.72 * dx - .69 * sign * dz), 0, j * (.72 * dz + .69 * sign * dx)]),
    v([x, y + .35 * b.dims[1] * up, z]), true);
  b.shifted = true;
  return true;
}
