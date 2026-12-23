// Heavy blows can tear a limb off a troll or a bear that lives through them. It fights on, worse. A golem breaks in its own way, see golem.ts.
import { armsLeft, isLimb, legsLeft, LIMBS, lost, type Part } from './wounds.ts';
import type { Person } from './units.ts';

/** The least a single blow must bring, in newton seconds. A ballista bolt brings about 800, a boulder of 140 kg some 2000, a footman running into them 250. */
export const TEAR = { troll: 550, zombear: 450, bear: 500 };
const beast = (u: Person) => u.b.animal === 'bear' ? 'bear' : u.type === 'troll' || u.type === 'zombear' ? u.type : undefined;
/** Hit hard enough to lose a limb, and still alive after it. */
const wrenched = (u: Person, force: number) => { const k = beast(u); return !!k && u.hp > 0 && force >= TEAR[k]; };
/** Few live through such a blow, so one in three that would only bruise the body catches a limb instead. a and b are random, from 0 to 1. */
export const caught = (u: Person, part: Part, force: number, a: number, b: number): Part => part === 'body' && wrenched(u, force) && a < 1 / 3 ? LIMBS[Math.floor(b * 4)] : part;
/** Whether this blow takes the limb it lands on. At most two go, a troll always keeps an arm to fight with, and heads only come off the dead. */
export const torn = (u: Person, part: Part, force: number) => wrenched(u, force) && isLimb(part) && !lost(u.wounds, part) && LIMBS.filter(p => lost(u.wounds, p)).length < 2 && !(u.type === 'troll' && part.startsWith('arm') && armsLeft(u.wounds) < 2);
/** A bear without both forepaws: weaker swipes, nobody thrown down or pinned. */
export const clawless = (u: Person) => armsLeft(u.wounds) < 2;
/** It needs both forepaws and a hind leg to get up a wall. */
export const grounded = (u: Person) => clawless(u) || !legsLeft(u.wounds);
/** A troll whose club arm is gone fights with its other fist. */
export const fist = (u: Person) => u.type === 'troll' && lost(u.wounds, 'armR');
