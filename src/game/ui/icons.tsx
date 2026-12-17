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

for (const [key, source] of [['merlon', 'post'], ['woodCrenels', 'gate'], ['stoneCrenels', 'hold'], ['watchtower', 'tower'], ['warg', 'sally'], ['orc', 'axeman'], ['zombie', 'people'], ['troll', 'hammer']]) {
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
export const Icon = ({ n, size = 24, className }: { n: IconName; size?: number; className?: string }) => (
  <span className={`icon ${className ?? ''}`} aria-hidden style={cut(n, size)} />
);
export const Star = ({ on, size = 18 }: { on: boolean; size?: number }) => (
  <span aria-hidden className={on ? 'star on' : 'star'} style={cut('star', size)} />
);
export const Stars = ({ n, size }: { n: number; size?: number }) => <span role="img" aria-label={`${n} of 3 stars`} className="inline-flex gap-0.5">{[0, 1, 2].map(i => <Star key={i} on={i < n} size={size} />)}</span>;

export const ResultBell = ({ won }: { won: boolean }) => (
  <img className="result-bell" src={won ? '/woodcuts/victory.webp' : '/woodcuts/defeat.webp'} alt="" width={96} height={96} draggable={false} />
);
