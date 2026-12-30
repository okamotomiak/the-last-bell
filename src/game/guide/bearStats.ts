import { BEAR } from '../../sim/bearCombat.ts';
import { baseSpeed, bodyShape } from '../../sim/roster.ts';
import { HZ, TUNE } from '../../sim/tune.ts';

// Released bears use the large warg body. Show a fresh animal's ordinary
// swipe here, since a running tackle has its own timing and separate bites.
const speed = baseSpeed(TUNE.raiderSpeed, BEAR.pace, bodyShape('warg', true).size);
const interval = BEAR.swipe / HZ;
export const bearStats = {
  Health: `${BEAR.hp} HP`,
  Speed: `${speed.toFixed(1)} m/s`,
  Range: `${BEAR.reach} m`,
  'Attack interval': `${interval} s`,
  Damage: `${BEAR.damage} HP`,
};

// Fixed reference scales for close combat. Plot frequency so that a faster
// swipe extends farther out. Keep the displayed time in seconds per attack.
export const bearAxes = [
  { label: 'Health', value: bearStats.Health, ratio: BEAR.hp / 12 },
  { label: 'Speed', value: bearStats.Speed, ratio: speed / 5 },
  { label: 'Range', value: bearStats.Range, ratio: BEAR.reach / 3 },
  { label: 'Attack rate', value: `Every ${bearStats['Attack interval']}`, ratio: 1 / interval / 2 },
  { label: 'Damage', value: bearStats.Damage, ratio: BEAR.damage / 4 },
];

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
