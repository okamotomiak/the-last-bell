import { isInfernalKind } from '../../sim/roster.ts';
import { buildPicture, categoryPicture, subjectPicture } from '../portraits.ts';
import type { CSSProperties } from 'react';

// Rows in the shared woodcut sheet. Percentage offsets measure the distance
// between the first and last cells, so icons scale with their controls.
const cuts = [
  ['post', 'beam', 'brace', 'plank', 'stone', 'block', 'wedge', 'arch', 'gate'],
  ['bridge', 'ballista', 'mangonel', 'rocks', 'caltrops', 'pit', 'snare', 'oil', 'logroll'],
  ['archer', 'guard', 'mason', 'footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain'],
  ['crew', 'catapult', 'trebuchet', 'ram', 'tower', 'house', 'lumber', 'quarry', 'farm'],
  ['store', 'study', 'healer', 'villager', 'crossbow', 'knight', 'torch', 'wood', 'rock'],
  ['food', 'research', 'hammer', 'timer', 'snap', 'select', 'fasten', 'erase', 'clock'],
  ['turn', 'away', 'closer', 'raise', 'lower', 'tilt', 'copy', 'undo', 'redo'],
  ['play', 'pause', 'back', 'next', 'eye', 'menu', 'close', 'check', 'home'],
  ['bell', 'target', 'hold', 'fall', 'sally', 'fire', 'film', 'coin', 'warn'],
  ['broken', 'repair', 'people', 'scroll', 'gear', 'dial', 'phone', 'dot', 'star'],
];
const positions = new Map<string, string>();
cuts.forEach((row, y) => row.forEach((name, x) => {
  positions.set(name, `${100 * x / (row.length - 1)}% ${100 * y / (cuts.length - 1)}%`);
}));

for (const [key, source] of [['longbow', 'archer'], ['pikeman', 'guard'], ['sapper', 'hammer'], ['stealthGrappler', 'footman'], ['mountedArcher', 'bowman'], ['powderGoblin', 'fire'], ['siegeGiant', 'rock'], ['bastion', 'tower'], ['necromancer', 'bell'], ['volley', 'ballista'], ['vanguard', 'axeman'], ['demolitionist', 'fire'], ['mountainMage', 'rock'], ['sand', 'quarry'], ['moat', 'pit'], ['merlon', 'post'], ['timberWall', 'brace'], ['woodCrenels', 'gate'], ['stoneCrenels', 'hold'], ['watchtower', 'tower'], ['warg', 'sally'], ['orc', 'axeman'], ['orcbow', 'bowman'], ['zombie', 'people'], ['troll', 'hammer'], ['golem', 'stone']]) {
  positions.set(key, positions.get(source) ?? positions.get('footman')!);
}

function cut(name: string, size: number): CSSProperties {
  return {
    '--cut-size': `${size}px`,
    backgroundSize: `${cuts[0].length * 100}% ${cuts.length * 100}%`,
    backgroundPosition: positions.get(name) ?? positions.get('dot'),
  } as CSSProperties;
}

export type IconName = string;
/** Newer things, drawn here until the woodcut sheet has them. */
const DRAWN: Record<string, string> = {
  fit: 'M2 2h8v3H5v5H2zm12 0h8v8h-3V5h-5zM2 14h3v5h5v3H2zm17 0h3v8h-8v-3h5zM9 9h6v6H9z',
  run: 'M2 4h4l7 8-7 8H2l7-8zM11 4h4l7 8-7 8h-4l7-8z',
  drafts: 'M2 5h3v14h12v3H2zM7 2h10l5 5v10H7zm9 2v5h5zM10 9h4V7h-4zm0 5h9v-2h-9z',
  book: 'M1 4Q6 2 11 5v16Q6 18 1 20zm22 0q-5-2-10 1v16q5-3 10-1z',
  keys: 'M1 4h22v16H1zm3 3v2h2V7zm5 0v2h2V7zm5 0v2h2V7zm4 0v2h2V7zM4 11v2h2v-2zm5 0v2h2v-2zm5 0v2h2v-2zm4 0v2h2v-2zM6 15v2h12v-2z',
  paths: 'M4 16a3.5 3.5 0 1 0 .01 0M9 18h5v3H9zm7 0q4 0 4-3h3q0 6-7 6zm2-7h-5V8h5q4 0 5 5h-3q-.5-2-2-2zM3 7h3v3h4v3H3zm0-5h9L9 5l3 2H3z',
  stress: 'M10 1h4v5h3l-5 5-5-5h3zM1 10l10 3-3 3 3 2-2 2-8-3zm22 0v7l-11 4 3-4-3-2 3-3z',
  map: 'M1 5l6-3v17l-6 3zm8-3 6 3v17l-6-3zm8 3 6-3v17l-6 3z',
  history: 'M10 2 1 10l9 8v-6h4q6 0 6 9h3Q23 8 14 8h-4z',
  frameNext: 'M4 3v18l13-9zM18 3h3v18h-3z',
  frameBack: 'M20 3v18L7 12zM3 3h3v18H3z',
  zombear: 'M6 22c-3-1-3-4-1-6 2-3 4-4.5 7-4.5s5 1.5 7 4.5c2 2 2 5-1 6-2 .6-4-1-6-1s-4 1.6-6 1zM1.2 12.4a2 2.6 0 1 0 4 0 2 2.6 0 1 0-4 0zM6.2 8.2a2 2.8 0 1 0 4 0 2 2.8 0 1 0-4 0zM13.8 8.2a2 2.8 0 1 0 4 0 2 2.8 0 1 0-4 0zM18.8 12.4a2 2.6 0 1 0 4 0 2 2.6 0 1 0-4 0zM1.8 9.2L1.5 5l3 3.8zM6.9 4.8L7.5.5l2.2 4zM14.3 4.5L16.5.5l.6 4.3zM19.5 8.8l3-3.8-.3 4.2z',
  reliefCavalry: 'M1.5 7.5C5 6.6 7.6 9.4 11 9.4c4 0 6.6-3.4 9.5-7.4l2 1.4-1 3 1.5 3.6c-3 5.4-7 8.6-12 8.6-5.4 0-7.6-4.6-9.5-7.6zM8 12.5l-1.4 3.6 2.4 1 1.4-3.8z',
  giantEagle: 'M12 5.5l2 1.6.4 2.2C17 8 19.500 6 23 3.500c-.4 5-3 9.500-7.4 11.200l1.4 5.800-5-2-5 2 1.400-5.800C4 13 1.400 8.500 1 3.500c3.500 2.500 6 4.500 8.600 5.800l.4-2.200z',
  batSwarm: 'M12 10l1.200-2.500.8 2.700C16 7 19 5.500 23 6c-1.500 1.600-1.800 3.600-1.500 6-1.700-.8-3.200-.4-4.200 1-1.300-.6-2.600-.2-3.300 1.200L12 18l-2-3.800c-.7-1.400-2-1.800-3.300-1.200-1-1.400-2.500-1.800-4.200-1 .3-2.400 0-4.400-1.500-6 4-.5 7 1 9 4.200l.8-2.700z',
  roof: 'M12 3L1 11.500l1.300 1.700L4 12v9h2v-9h12v9h2v-9l1.700 1.200L23 11.500zM12 5.600L17.200 9.700H6.800z',
  platform: 'M3 3h2v2h2V3h2v2h2V3h2v2h2V3h2v2h1v3H3zM4 9h2v4H4zM15 9h2v4h-2zM2 13h20v2.500H2zM3 16.500h2.500V22H3zM18.500 16.500H21V22h-2.500zM8 22v-2h2.500v-2H13v-1.500h2.500V22z',
  hoarding: 'M13 2L3 8.500l1 1.500 1.500-1V18H4v2h3v2h2v-2h1v2h9v-9h1.500V9l1.500 1 1-1.500zM8 9h10v3H8zM7.500 14h4v4h-4z',
  steps: 'M2 21v-5h6v-5h6V6h8v15h-4v-9h-2v9H6v-3H4v3z',
  stairs: 'M1 22v-4h4v-4h4v-4h4V6h4V2h6v20h-3V9h-2v13h-3v-9h-2v9h-2v-5H8v5H6v-2H4v2z',
  pile: 'M2 22v-3h20v3zM4 18v-6h7v6zm9 0v-6h7v6zM8 11V5h8v6z',
  'grip-move': 'M12 1l4 5h-3v5h5V8l5 4-5 4v-3h-5v5h3l-4 5-4-5h3v-5H6v3l-5-4 5-4v3h5V6H8z',
  'grip-size': 'M2 11h11v11H2zM14 2h8v8h-3V7l-4 4-2-2 4-4h-3z',
  group: 'M2 2h5v2H4v3H2zM17 2h5v5h-2V4h-3zM2 17h2v3h3v2H2zM20 17h2v5h-5v-2h3zM6 6h7v4h5v8h-8v-5H6z',
  ungroup: 'M3 3h8v8H3zM13 13h8v8h-8z',
  more: 'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z',
  dornak: 'M7 2h2v2h2V2h2v2h2V2h2v6H7zM1 20c-1-6 2-11 7-11h7c3 0 5 1 6 3l1-3 1 5-2 1 2 3-1 2-4-2-1 1v3h-4v-4H9v4H5v-6c-1 1-2 2-2 4z',
  barracks: 'M2 22V6h3v3h3V6h3v3h2V6h3v3h3V6h3v16h-7v-6h-6v6zM11 5V1h6l-2 1.5L17 4h-5v1z',
};
DRAWN.griffinKnight = DRAWN.harpy = DRAWN.giantEagle; DRAWN.wyvern = DRAWN.batSwarm;
export const Icon = ({ n, size = 24, className }: { n: IconName; size?: number; className?: string }) => isInfernalKind(n) ?
  <img className={`unit-icon ${className ?? ''}`} src={subjectPicture(n)!} alt="" width={size} height={size} draggable={false} /> : DRAWN[n] ? <svg className={`drawn ${className ?? ''}`} aria-hidden viewBox="0 0 24 24" width={size} height={size} fill="currentColor" fillRule={n === 'keys' || n === 'drafts' ? 'evenodd' : undefined}><path d={DRAWN[n]} /></svg> : (
  <span className={`icon ${className ?? ''}`} aria-hidden style={cut(n, size)} />
);
// Mixed toolbars keep the usual glyphs for actions and use woodcuts for troops.
export function UnitIcon({ n, size }: { n: string; size: number }) {
  const face = subjectPicture(n);
  return face ? <img className="unit-icon" src={face} alt="" width={size} height={size} draggable={false} /> : <Icon n={n} size={size} />;
}
export const BuildIcon = ({ n, size = 48 }: { n: string; size?: number }) =>
  <img className="build-icon" src={buildPicture(n)} alt="" width={size} height={size} draggable={false} />;
export const CategorySymbol = ({ name }: { name: string }) =>
  <img className="category-symbol" src={categoryPicture(name)} alt="" width={36} height={36} draggable={false} />;
export function DifficultyIcon({ level }: { level: 'easy' | 'normal' | 'hard' }) {
  return <Icon n={{ easy: 'post', normal: 'hold', hard: 'tower' }[level]} size={34} />;
}

export const Star = ({ on, size = 18 }: { on: boolean; size?: number }) => (
  <span aria-hidden className={on ? 'star on' : 'star'} style={cut('star', size)} />
);
export const Stars = ({ n, size }: { n: number; size?: number }) => <span role="img" aria-label={`${n} of 3 stars`} className="inline-flex gap-0.5">{[0, 1, 2].map(i => <Star key={i} on={i < n} size={size} />)}</span>;

export const ResultBell = ({ won }: { won: boolean }) => (
  <img className="result-bell" src={won ? '/woodcuts/victory.webp' : '/woodcuts/defeat.webp'} alt="" width={96} height={96} draggable={false} />
);
