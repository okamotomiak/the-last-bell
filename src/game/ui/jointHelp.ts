import type { JointChoice } from '../designer.ts';
import type { Fastening } from '../../sim/model.ts';

export const jointHelp = {
  free: {
    name: 'Unattached',
    hint: 'The pieces can slide or fall apart. Use this for a log you want to roll off a ledge.',
  },
  iron: {
    name: 'Iron Bracket',
    hint: 'Holds the angle between pieces. Use it for sturdy posts and fixed braces.',
  },
  hinge: {
    name: 'Hinge',
    hint: 'Swings on one axle without twisting. Join the edge of a deck to a post, then hold the far end up with a rope.',
  },
  pin: {
    name: 'Swivel Joint',
    hint: 'Turns freely in any direction around one point. Use a hinge for a platform that should only swing up and down.',
  },
  rope: {
    name: 'Rope Binding',
    hint: 'Flexes more and breaks sooner than iron. Use it for a support you want to give way under load.',
  },
  mortar: {
    name: 'Mortar',
    hint: 'Bonds stone in place. Use it to keep a wall from sliding apart.',
  },
} satisfies Record<JointChoice, { name: string; hint: string }>;

const groundHelp: Record<JointChoice, string> = {
  free: 'The base rests on the ground. It can slide or tip when pushed.',
  iron: 'Locks the base to the ground. Brace tall posts to resist sideways loads.',
  hinge: 'Fixes an axle to the ground. On a deck, set Start angle to raise one end before tying the rope.',
  pin: 'Keeps the base in one spot but lets the piece turn or tip around it.',
  rope: 'Ties the base to the ground. The binding gives way under less force than iron.',
  mortar: 'Bonds the bottom stone to the ground so the stack resists sliding.',
};

export const jointHint = (key: JointChoice, ground: boolean) => (ground ? groundHelp[key] : jointHelp[key].hint);

export const jointOptions = (stone: boolean): JointChoice[] => (stone ? ['free', 'mortar'] : ['free', 'iron', 'pin', 'hinge', 'rope']);

export const jointValue = (tie?: Fastening): JointChoice => (tie?.hinge ? 'hinge' : tie?.pivot ? 'pin' : (tie?.kind ?? 'free'));
