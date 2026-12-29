import { clamp } from './math.ts';
import type { Weather } from './model.ts';
import { TUNE, timeOf, type SimEvent, type Tune } from './tune.ts';

export interface Dial {
  key: string; label: string; unit: string; min: number; max: number; step: number; def: number;
  group: 'World' | 'Materials' | 'Crowd'; help: string;
}
type NumericKey = { [K in keyof Tune]: Tune[K] extends number ? K : never }[keyof Tune];
type Key = NumericKey | 'rain' | 'windEast' | 'windSouth';
function dial(group: Dial['group'], key: Key, label: string, unit: string, min: number, max: number, step: number, help: string) {
  const def = key === 'rain' || key === 'windEast' || key === 'windSouth' ? 0 : TUNE[key];
  return { key, label, unit, min, max, step, def, group, help };
}
export const DIALS: Dial[] = [
  dial('World', 'gravity', 'Gravity', 'm/s²', 1, 25, 0.01, 'Lower gravity slows falls and lets arrows travel farther.'),
  dial('World', 'rain', 'Rain', '', 0, 1, 0.05, 'Heavy rain reduces grip and puts out fires.'),
  dial('World', 'windEast', 'Wind east', 'm/s', -15, 15, 0.5, 'Negative values blow arrows and flames west.'),
  dial('World', 'windSouth', 'Wind south', 'm/s', -15, 15, 0.5, 'Negative values blow toward the bell.'),
  dial('World', 'fireRate', 'Fire rate', '×', 0, 4, 0.05, 'Raise this to burn through wood faster.'),
  dial('Materials', 'woodStrength', 'Wood strength', '×', 0.1, 4, 0.05, 'Stronger timber takes more force to bend or split.'),
  dial('Materials', 'stoneStrength', 'Stone strength', '×', 0.1, 4, 0.05, 'Stronger masonry resists cracking and crushing.'),
  dial('Materials', 'fastenStrength', 'Fastening strength', '×', 0.1, 4, 0.05, 'Stronger ties and mortar hold under heavier loads.'),
  dial('Materials', 'stoneFriction', 'Stone grip', '', 0, 2, 0.05, 'Lower grip lets blocks slide apart.'),
  dial('Materials', 'woodFriction', 'Wood grip', '', 0, 2, 0.05, 'Lower grip lets timber slide across supports.'),
  dial('Crowd', 'balance', 'Balance', 'm/s', 0.2, 8, 0.1, 'Steadier people can take a harder knock without falling.'),
  dial('Crowd', 'raiderSpeed', 'Walking speed', 'm/s', 0.5, 5, 0.1, 'Sets the pace before fatigue and equipment slow people down.'),
  dial('Crowd', 'nerve', 'Nerve', '×', 0.1, 5, 0.1, 'Higher nerve keeps raiders in the fight longer.'),
  dial('Crowd', 'tiring', 'Tiring', '×', 0, 4, 0.1, 'Raise this to wear your soldiers out sooner when raiders are close. At 0 they never tire from fighting.'),
  dial('Crowd', 'chopRate', 'Chopping rate', '×', 0.1, 4, 0.1, 'Raise this to let axemen cut through timber faster.'),
  dial('Crowd', 'arrowPower', 'Arrow power', '×', 0.1, 3, 0.1, 'Sets the power of a bow shot.'),
  dial('Crowd', 'capture', 'Time to hold the bell', 's', 1, 15, 0.5, 'Time for one raider. Ringing together speeds capture up to a minimum of one second.'),
];

type Values = Record<string, number>;
export function dialsToOptions(values: Values): { tune: Partial<Tune>; weather: Weather } {
  const tune: Values = {}, weather: Weather = { rain: 0, wind: [0, 0], sky: 'day' };
  for (const d of DIALS) {
    const n = Number.isFinite(values[d.key]) ? clamp(values[d.key], d.min, d.max) : d.def;
    if (d.key === 'rain') weather.rain = n;
    else if (d.key === 'windEast') weather.wind[0] = n;
    else if (d.key === 'windSouth') weather.wind[1] = n;
    else tune[d.key] = n;
  }
  if (weather.rain >= 0.7) weather.sky = 'storm';
  return { tune, weather };
}

export const PRESETS: { name: string; description: string; values: Values }[] = [
  { name: 'Real yard', description: 'Start with the usual rules on a calm, dry day.', values: {} },
  { name: 'Low gravity', description: 'Stones hang in the air and loose pieces take longer to settle.', values: { gravity: 2.5 } },
  { name: 'Ice storm', description: 'Driving rain and slick surfaces test the footing of every wall.', values: { rain: 1, windEast: 10, windSouth: -6, stoneFriction: 0.15, woodFriction: 0.1 } },
  { name: 'Wooden world burns', description: 'A strong dry wind fans flames through the timber.', values: { fireRate: 3, windEast: 8, woodStrength: 0.75 } },
  { name: 'Glass stone', description: 'Brittle blocks crack under much lighter blows.', values: { stoneStrength: 0.2 } },
  { name: 'Iron nerves', description: 'Steady raiders keep advancing even when others fall.', values: { nerve: 4, balance: 5 } },
];

export interface RunSummary {
  label: string; won: boolean; reason: string; seconds: number; firstFail: number | null;
  split: number; released: number; burnt: number; down: number; hurt: number; wrecked: number; maxDrift: number;
}
export function summarizeEvents(events: SimEvent[]) {
  const counts = { split: 0, released: 0, burnt: 0, down: 0, hurt: 0, wrecked: 0 };
  let first = Infinity, shift = Infinity;
  for (const { type, tick } of events) {
    if (type === 'shift') shift = Math.min(shift, tick);
    if (type === 'split' || type === 'fracture') counts.split++;
    else if (type === 'release') counts.released++;
    else if (type === 'burnt' || type === 'down' || type === 'hurt' || type === 'wrecked') counts[type]++;
    if (['split', 'fracture', 'release', 'bell-detached', 'burnt'].includes(type)) first = Math.min(first, tick);
  }
  if (first === Infinity) first = shift;
  return { ...counts, firstFail: first === Infinity ? null : timeOf(first) };
}

export interface ComparisonRow { label: string; a: string; b: string; better: 'a' | 'b' | null }
export function compareRuns(a: RunSummary, b: RunSummary) {
  const winner = a.won === b.won ? null : a.won ? 'a' : 'b';
  const rows: ComparisonRow[] = [
    { label: 'Outcome', a: a.won ? 'Won' : 'Lost', b: b.won ? 'Won' : 'Lost', better: winner },
    { label: 'Reason', a: a.reason, b: b.reason, better: null },
  ];
  const names = a.label === b.label ? ['Run A', 'Run B'] : [a.label, b.label];
  let sentence = winner ? names[winner === 'a' ? 0 : 1] + ' was the only run that held the bell.' :
    a.reason !== b.reason ? 'The runs ended for different reasons.' : 'Both runs had the same outcome and measurements.';
  let largest = winner ? Infinity : 0;
  function row(label: string, x: number | null, y: number | null, unit = '', higher = false) {
    const format = (v: number | null) => v === null ? 'None' : (unit ? +v.toFixed(2) : v) + unit;
    const better = x === y ? null : ((x ?? Infinity) > (y ?? Infinity)) === higher ? 'a' : 'b';
    rows.push({ label, a: format(x), b: format(y), better });
    // Relative changes let seconds, metres and counts share a scale.
    const change = x === y ? 0 : x === null || y === null ? 2 : Math.abs(x - y) / Math.max(Math.abs(x), Math.abs(y));
    if (change > largest) {
      largest = change;
      sentence = label + ' differed most, with ' + format(x).toLowerCase() + ' in ' + names[0] + ' and ' + format(y).toLowerCase() + ' in ' + names[1] + '.';
    }
  }
  row('Run time', a.seconds, b.seconds, ' s', !a.won && !b.won);
  row('Time to first break', a.firstFail, b.firstFail, ' s', true);
  row('Pieces broken', a.split, b.split);
  row('Fastenings released', a.released, b.released);
  row('Pieces burnt', a.burnt, b.burnt);
  row('People out of the fight', a.down, b.down);
  row('Injuries', a.hurt, b.hurt);
  row('Engines wrecked', a.wrecked, b.wrecked);
  row('Largest movement', a.maxDrift, b.maxDrift, ' m');
  return { rows, sentence };
}
