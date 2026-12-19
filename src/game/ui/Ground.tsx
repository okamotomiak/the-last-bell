'use client';
// Replaces the dock while the player shapes the ground.
import type { Box } from '../../sim/model.ts';
import { ROCKS, newRock, sizeRock } from '../ground.ts';
import { coarse } from '../store.ts';
import { aimedFloor } from '../view/ground-input.ts';
import { usePick, useScenario } from './bits.tsx';

const m = (v: number) => `${+(v * 2).toFixed(2)} m`;
export function GroundBar() {
  const { ground, siege, setRocks, groundDone, groundCancel } = usePick('ground', 'siege', 'setRocks', 'groundDone', 'groundCancel'), s = useScenario();
  if (!ground) return null;
  const rocks = siege.rocks, i = ground.pick, b = i === null ? undefined : rocks[i];
  const put = (nb: Box | null) => { if (i !== null) setRocks(nb ? rocks.map((r, k) => (k === i ? nb : r)) : rocks.filter((_, k) => k !== i), nb ? i : null); };
  const add = () => { const [x, z] = aimedFloor(); setRocks([...rocks, newRock(x, z, s)], rocks.length); };
  const size = (label: string, axis: 0 | 1 | 2) => (
    <div className="count" role="group" aria-label={label} key={label}>
      <span>{label} {b ? m(b.h[axis]) : ''}</span>
      <button type="button" className="btn" disabled={!b} aria-label={`${label}, less`} onClick={() => b && put(sizeRock(b, axis, -ROCKS.step, s))}>−</button>
      <button type="button" className="btn" disabled={!b} aria-label={`${label}, more`} onClick={() => b && put(sizeRock(b, axis, ROCKS.step, s))}>+</button>
    </div>
  );
  return (
    <section className="dock ground" aria-label="Ground">
      <p className="dim" role="status">{b ? `Rock ${i! + 1} of ${rocks.length}. Drag it to move it.` : rocks.length ? `${coarse() ? 'Tap' : 'Click'} a rock to change it.` : 'Add a rock to start.'}</p>
      <button type="button" className="btn" disabled={rocks.length >= ROCKS.max} onClick={add}>Add rock</button>
      {size('Width', 0)}{size('Depth', 2)}{size('Height', 1)}
      <button type="button" className="btn" disabled={!b} onClick={() => put(null)}>Remove</button>
      <button type="button" className="btn" onClick={groundCancel}>Cancel</button>
      <button type="button" className="go start" onClick={groundDone}>Done</button>
    </section>
  );
}
