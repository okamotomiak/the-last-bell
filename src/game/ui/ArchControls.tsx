'use client';
import { ARCH_SIZE, type ArchSize } from '../../sim/model.ts';
import { Seg } from './bits.tsx';

export function ArchControls({ size = ARCH_SIZE, change, piers = true }: {
  size?: ArchSize; change: (value: ArchSize) => void; piers?: boolean;
}) {
  const { width, pier, depth } = size;
  const vault = depth > ARCH_SIZE.depth;
  const measure = (key: keyof ArchSize, label: string, min: number, max: number) => {
    const value = size[key];
    const step = (delta: number) => change({ ...size, [key]: value + delta });
    return <div className="count" role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" className="btn" aria-label={'Decrease ' + label} disabled={value <= min} onClick={() => step(-.5)}>−</button>
      <output>{value} m</output>
      <button type="button" className="btn" aria-label={'Increase ' + label} disabled={value >= max} onClick={() => step(.5)}>+</button>
    </div>;
  };
  return <div className="wall-size arch-size">
    <Seg label="Arch style" value={vault} of={[[false, 'Arch'], [true, 'Vaulted roof']]}
      go={on => { if (on !== vault) change({ width, pier: on && piers ? Math.max(1, pier) : pier, depth: on ? 2 : ARCH_SIZE.depth }); }} />
    {measure('width', 'Width', 2, 5)}
    {piers && measure('pier', 'Pier height', 0, 3)}
    {vault && measure('depth', 'Roof depth', 1, 3)}
    <span>Clear height {pier + width / 2} m</span>
  </div>;
}
