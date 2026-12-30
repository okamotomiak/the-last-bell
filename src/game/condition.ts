import { humanName } from './names.ts';
import { docks, label, woundOrigin, UNIT_SPEC, type UnitKind, type RaiderType, type EngineType } from '../sim/model.ts';
import { LOST, QS, STRIDE, type BodyMeta } from '../sim/tune.ts';
import { FOLK } from '../sim/roster.ts';
import { PARTS, effects, fourLegs, partName, wearsHelmet, type BodyKind, type Part, type Wound } from '../sim/wounds.ts';
import { actorName, villagerSeed } from './view/cast.ts';
import { frameAt, hpAt, indexOf, rootId, type Index, type Recording } from './recording.ts';

// Recording metadata also names structures. Never build an image URL from an arbitrary save value.
const people = new Set<string>([...Object.keys(UNIT_SPEC), 'footman', 'axeman', 'shield', 'ladder', 'bowman',
  'captain', 'crew', 'torch', 'zombie', 'orc', 'orcbow', 'troll', 'golem', 'warg', 'dornak', 'zombear', ...Object.keys(FOLK)]);
const isPerson = (type: string): type is UnitKind | RaiderType => people.has(type);
export function portraitFor(type: BodyMeta['type'], id: string) {
  if (!type || !isPerson(type)) return 'guard';
  if (type === 'blackKnight') return type; // the knight's body, but in his own colours
  return actorName(type, type === 'villager' ? villagerSeed(rootId(id)) : 0);
}

export type Injury = Pick<Wound, 'how' | 'part' | 'old' | 'origin' | 'off'>;

/** Find the actual shooter, animal or fitted part, even after it has been destroyed. */
export function hitSource(r: Recording, by: string): string | undefined {
  if (!by) return undefined;
  const slots = indexOf(r).slot;
  const body = r.bodies[slots.get(by) ?? -1];
  const id = (body?.kind === 'boulder' || body?.kind === 'bolt') && body.parent ? body.parent : by;
  return woundOrigin(id, r.bodies[slots.get(id) ?? -1], r.blueprint);
}

export function sourceName(origin: string) {
  return humanName({ id: origin }) ?? label(origin);
}

/** Old wounds keep the original identity. Later waves can reuse the same unit numbers. */
export function attributedInjuries(r: Recording, wounds: readonly Wound[]): Injury[] {
  return wounds.map(w => w.old ? w : { ...w, origin: hitSource(r, w.by) });
}
export type Region = { slot: number; name: string; detail: string; state: 'hurt' | 'bound' | 'sound' };
const harms = { arrow: 'Arrow wound', bolt: 'Bolt wound', cut: 'Deep cut', blow: 'Heavy blow', spike: 'Spike in foot', burn: 'Burn' };
/** Stone chips, splits and cracks. It has no wounds. */
const stoneHarms: typeof harms = { arrow: 'Chipped', bolt: 'Split stone', cut: 'Notched', blow: 'Stone fracture', spike: 'Iron wedged in', burn: 'Scorched moss' };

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
    if (remaining && w.part !== 'shield' && !w.off) remaining--;
    else out.push(w);
  }
  return out;
}

export const injuriesAt = (r: Recording, id: string, tick: number) => activeWounds(indexOf(r), id, tick, []);

export function bodyChart(list: readonly Injury[], bow: boolean, kind: BodyKind = 'person') {
  const hurt = list.filter((w): w is Injury & { part: Part } => w.part !== 'shield');
  const rows: Region[] = [];
  PARTS.forEach((part, i) => {
    const wounds = hurt.filter(w => w.part === part);
    if (!wounds.length) return;
    const counts = new Map<string, number>(); if (wounds.some(w => w.off)) { rows.push({ name: partName(part, kind === 'golem' ? 'person' : kind), slot: i + 1, detail: kind === 'golem' ? 'Broken off' : 'Torn off', state: 'hurt' }); return; }
    for (const w of wounds) {
      let cause = (kind === 'golem' ? stoneHarms : harms)[w.how];
      if (kind === 'golem') { if (part === 'body' && w.how === 'blow') cause = 'Core light failing'; }
      else if (w.how === 'spike') {
        cause = fourLegs(kind) ? (w.old ? 'Paw wound' : 'Spike in paw') : (w.old ? 'Foot wound' : 'Spike in foot');
      } else if (wearsHelmet(kind) && part === 'head' && !w.old) {
        if (w.how === 'arrow') cause = 'Arrow in helmet';
        if (w.how === 'bolt') cause = 'Glancing bolt';
      }
      const from = w.origin && sourceName(w.origin);
      const text = cause + (from ? ' from ' + from : '') + (w.old ? ' · bandaged' : '');
      counts.set(text, (counts.get(text) ?? 0) + 1);
    }
    const detail = [...counts].map(([text, n]) => n > 1 ? `${text} ×${n}` : text).join('\n');
    rows.push({ name: partName(part, kind), slot: i + 1, detail, state: wounds.every(w => w.old) ? 'bound' : 'hurt' });
  });
  return { rows, blocked: list.length - hurt.length, penalties: effects(hurt, bow, kind) };
}

// Ordered like the lost-part bits in sim/engines and the masks in each plate.
const components: Record<EngineType, string[]> = {
  ram: ['Roof', 'Beam', 'Wheel pair'], tower: ['Top floor & ramp', 'Front hides', 'Wheel pair'], bastion: ['Roof & ramp', 'Front stone', 'Wheel pair'],
  ballista: ['Bow'], catapult: ['Throwing arm'], mangonel: ['Throwing arm'], volley: ['Crossbows'], trebuchet: ['Throwing arm'], rocks: [],
};
export function engineChart(type: EngineType, lost: number) {
  const rows = components[type].map((name, i): Region => {
    const gone = !!(lost & (1 << i));
    return { name, slot: i + 1, detail: gone ? (i === 2 ? 'Lost · half speed' : 'Lost') : 'In place', state: gone ? 'hurt' : 'sound' };
  });
  const disabled = type === 'ram' ? lost & 2 : lost & 1;
  const penalty = !disabled ? '' : type === 'ram' ? 'Cannot batter' : docks(type) ? 'Cannot dock' : 'Cannot fire';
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
