import type { EngineType } from '../sim/model.ts';
import { LOST, QS, STRIDE, type BodyMeta } from '../sim/tune.ts';
import { PARTS, effects, type Part, type Wound } from '../sim/wounds.ts';
import { frameAt, hpAt, indexOf, type Index, type Recording } from './recording.ts';

export type Injury = Pick<Wound, 'how' | 'part' | 'old'>;
export type Region = { slot: number; name: string; detail: string; state: 'hurt' | 'bound' | 'sound' };
const names: Record<Part, string> = { head: 'Head', body: 'Chest', armL: 'Left arm', armR: 'Right arm', legL: 'Left leg', legR: 'Right leg' };
const harms = { arrow: 'Arrow wound', bolt: 'Bolt wound', cut: 'Deep cut', blow: 'Heavy blow', spike: 'Spike in foot', burn: 'Burn' };

/** A healer removes the oldest injury. Arrows in a shield stay there. */
export function activeWounds(idx: Index, id: string, tick: number, out: Wound[]) {
  out.length = 0;
  const list = idx.wounds.get(id);
  if (!list) return out;
  const heals = idx.heals.get(id);
  let remaining = 0;
  if (heals) for (const t of heals) if (t <= tick) remaining++;
  for (const w of list) {
    if (w.tick > tick) continue;
    if (remaining && w.part !== 'shield') remaining--;
    else out.push(w);
  }
  return out;
}

export const injuriesAt = (r: Recording, id: string, tick: number) => activeWounds(indexOf(r), id, tick, []);

export function bodyChart(list: readonly Injury[], bow: boolean, kind: 'person' | 'zombie' = 'person') {
  const hurt = list.filter((w): w is Injury & { part: Part } => w.part !== 'shield');
  const rows: Region[] = [];
  PARTS.forEach((part, i) => {
    const wounds = hurt.filter(w => w.part === part);
    if (!wounds.length) return;
    const counts = new Map<string, number>();
    for (const w of wounds) {
      const helmet = kind === 'person' && part === 'head' && !w.old;
      const cause = helmet && w.how === 'arrow' ? 'Arrow in helmet' : helmet && w.how === 'bolt' ? 'Glancing bolt' : harms[w.how];
      const text = w.old ? `${w.how === 'spike' ? 'Foot wound' : cause} · bandaged` : cause;
      counts.set(text, (counts.get(text) ?? 0) + 1);
    }
    const detail = [...counts].map(([text, n]) => n > 1 ? `${text} ×${n}` : text).join(', ');
    rows.push({ name: names[part], slot: i + 1, detail, state: wounds.every(w => w.old) ? 'bound' : 'hurt' });
  });
  return { rows, blocked: list.length - hurt.length, penalties: effects(hurt, bow) };
}

// Ordered like the lost-part bits in sim/engines and the masks in each plate.
const components: Record<EngineType, string[]> = {
  ram: ['Roof', 'Beam', 'Wheel pair'], tower: ['Top floor & ramp', 'Front hides', 'Wheel pair'],
  ballista: ['Bow'], catapult: ['Throwing arm'], mangonel: ['Throwing arm'], trebuchet: ['Throwing arm'], rocks: [],
};
export function engineChart(type: EngineType, lost: number) {
  const rows = components[type].map((name, i): Region => {
    const gone = !!(lost & (1 << i));
    return { name, slot: i + 1, detail: gone ? (i === 2 ? 'Lost · half speed' : 'Lost') : 'In place', state: gone ? 'hurt' : 'sound' };
  });
  const disabled = type === 'ram' ? lost & 2 : lost & 1;
  const penalty = !disabled ? '' : type === 'ram' ? 'Cannot batter' : type === 'tower' ? 'Cannot dock' : 'Cannot fire';
  return { rows, penalty };
}

export function engineAt(r: Recording, b: BodyMeta, tick: number) {
  const frame = r.frames[frameAt(r, tick)], offset = b.slot * STRIDE;
  const xf = frame && b.slot < frame.n ? frame.xf : undefined;
  const wrecked = tick >= b.died;
  return {
    hp: wrecked ? 0 : hpAt(r, b.slot, tick),
    lost: xf ? Math.floor(xf[offset + 9] / LOST) : 0,
    fire: !wrecked && !!xf && xf[offset + 8] >= 2 * QS,
    wrecked,
  };
}
