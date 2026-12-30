import { combatAxes, combatProfiles } from './combatProfiles.ts';

export const bearAxes = combatAxes(combatProfiles.bear);
export const bearStats = {
  Health: bearAxes[0].value,
  Speed: bearAxes[1].value,
  Range: bearAxes[2].value,
  'Attack interval': `${combatProfiles.bear.interval} s`,
  Damage: bearAxes[4].value,
};

export const bearMatchups = [
  { title: 'Vulnerable to', side: 'weak', units: [
    { id: 'golem', reason: 'Too heavy to pin or push back. Its stone body absorbs most of a swipe.' },
    { id: 'troll', reason: 'Too large to pin. A healthy troll can brace against a swipe and swing back.' },
    { id: 'knight', reason: 'A healthy knight can brace against the charge and break a pin on an ally.' },
  ] },
  { title: 'Strong against', side: 'strong', units: [
    { id: 'footman', reason: 'A charge can pin a lone footman. Two bites finish the job unless help arrives.' },
    { id: 'torch', reason: 'One clean swipe can stop a torchbearer before he sets a building alight.' },
    { id: 'bowman', reason: 'Once the bear closes the gap, a single swipe can bring down a bowman.' },
  ] },
];
