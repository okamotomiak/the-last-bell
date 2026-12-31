// One file per unit. Change the unit's own file, not this one.
import type { InfernalKind } from '../../../sim/roster.ts';
import type { Unit } from '../infernalPlay.ts';
import imp from './imp.ts';
import hellhound from './hellhound.ts';
import cinderborn from './cinderborn.ts';
import chainFiend from './chainFiend.ts';
import gargoyle from './gargoyle.ts';
import succubus from './succubus.ts';
import hellsmith from './hellsmith.ts';
import infernalGolem from './infernalGolem.ts';
import soulReaper from './soulReaper.ts';
import pitLord from './pitLord.ts';

export const UNITS: Record<InfernalKind, Unit> = { imp, hellhound, cinderborn, chainFiend, gargoyle, succubus, hellsmith, infernalGolem, soulReaper, pitLord };
