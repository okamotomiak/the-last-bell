// Persistent civilian lives in The Long Siege. The name key survives enlistment
// and standing down. Never persist a Person, a body, or a path from a live yard.
import { hash } from './math.ts';
import type { Rect, Unit } from './model.ts';
import type { Priority, Trade } from './staffing.ts';

export const TRADES: Trade[] = ['farm', 'lumber', 'quarry', 'study', 'healer'];
export const SKILLS = [...TRADES, 'repair'] as const;
export type Skill = typeof SKILLS[number];
export const JOBS = [...SKILLS, 'rescue', 'militia'] as const;
export type Job = typeof JOBS[number];
export const TRAITS = ['brave', 'handy', 'curious', 'kind', 'diligent'] as const;
export type Trait = typeof TRAITS[number];
const EVENTS = ['settled', 'joined', 'refugee', 'learned', 'trained', 'returned', 'militia', 'rescued', 'helped', 'mended', 'hurt', 'fell', 'fire'] as const;
export interface Memory {
  wave: number; kind: typeof EVENTS[number]; skill?: Skill;
  /** A permanent name key or a building ID, even after they leave the yard. */
  other?: string;
}
export interface Villager {
  trait: Trait;
  /** Seconds actually spent at work, not time on the payroll. */
  experience: Partial<Record<Skill, number>>;
  priority: Partial<Record<Job, Priority>>;
  history: Memory[];
  site?: string;
}
export type Alarm = 'auto' | 'shelter' | 'rally';
export type Refugees = 'auto' | 'ask' | 'closed';
export interface VillageLife {
  folk?: Record<string, Villager>;
  /** Keep only the last few losses in the book. */
  fallen?: string[];
  /** HP just after a dressing, while the patient still needs time to recover. */
  treated?: Record<string, number>;
  /** Explicitly posted soldiers receive aid in place, even after a reload. */
  aidPosts?: string[];
  alarm?: Alarm;
  area?: Rect;
  upkeep?: boolean;
  refugees?: Refugees;
  /** A visitor can wait until the next wave, even across a save. */
  guest?: Trade;
  offered?: number;
}
export interface WorkRow {
  id: string;
  key: string;
  site?: string;
  job?: Job | 'clear' | 'hide' | 'train' | 'carry' | 'fire' | 'rest';
}
export type VillageOrder =
  | { type: 'priority'; id: string; job: Job; value: Priority }
  | { type: 'autoWork'; id: string }
  | { type: 'area'; area: Rect | null }
  | { type: 'alarm'; mode: Alarm }
  | { type: 'upkeep'; on: boolean }
  | { type: 'refugees'; mode: Refugees }
  | { type: 'admit'; accept: boolean };

export const TRAINING = [40, 100, 210] as const;
export const levelOf = (v: Villager, skill: Skill) =>
  TRAINING.filter(t => (v.experience[skill] ?? 0) >= t).length;
export const affinity = (trait: Trait, skill: Skill) =>
  (trait === 'curious' && skill === 'study') || (trait === 'handy' && skill === 'repair') ||
  (trait === 'kind' && skill === 'healer') ||
  (trait === 'diligent' && (skill === 'farm' || skill === 'quarry' || skill === 'lumber'));
export const paceOf = (v: Villager, skill: Skill) =>
  1 + .04 * levelOf(v, skill) + (affinity(v.trait, skill) ? .05 : 0);
export const RESERVE = { wood: 30, stone: 15, food: 16 };
export const MEMORIES = 8, REMEMBER = 8;
export function villager(seed: number, key: string, wave: number): Villager {
  let n = seed;
  for (let i = 0; i < key.length; i++) n = (Math.imul(n, 31) + key.charCodeAt(i)) | 0;
  const trait = TRAITS[Math.floor(hash(n, 57) * TRAITS.length)];
  return { trait, experience: {}, priority: {}, history: [{ wave, kind: !wave ? 'settled' : 'joined' }] };
}
export function remember(v: Villager, wave: number, kind: Memory['kind'], details: Pick<Memory, 'skill' | 'other'> = {}) {
  if (kind !== 'learned' && v.history.some(e => e.wave === wave && e.kind === kind && e.other === details.other)) return;
  // Preserve the story of how this person came to the village.
  if (v.history.length >= MEMORIES) v.history.splice(1, 1);
  v.history.push({ wave, kind, ...details });
}
export function practise(v: Villager, skill: Skill, dt: number, wave: number) {
  const before = levelOf(v, skill);
  if (before === TRAINING.length) return;
  v.experience[skill] = Math.min(TRAINING[TRAINING.length - 1], (v.experience[skill] ?? 0) + dt);
  if (levelOf(v, skill) > before) remember(v, wave, 'learned', { skill });
}

export const withinArea = (area: Rect | undefined, x: number, z: number) =>
  !area || (x >= area.x0 && x <= area.x1 && z >= area.z0 && z <= area.z1);
export function workArea(r: Rect | undefined, land: Rect): Rect | undefined {
  if (!r || ![r.x0, r.x1, r.z0, r.z1].every(Number.isFinite)) return;
  const x0 = Math.max(land.x0, r.x0), x1 = Math.min(land.x1, r.x1);
  const z0 = Math.max(land.z0, r.z0), z1 = Math.min(land.z1, r.z1);
  if (x1 - x0 >= 1 && z1 - z0 >= 1) return { x0, x1, z0, z1 };
}

/** Old saves have none of these fields. Validate both the people and their
 * custom orders, and drop vanished sites and records from another village. */
export function readLife(v: VillageLife & { seed: number; wave: number }, land: Rect, units: Unit[], sites: Set<string>): VillageLife {
  const keys = new Set(units.map(u => u.nameId ?? u.id));
  // Dressings and orders belong to the current unit, not to a future recruit
  // with the same name. Discard stale entries and tolerate rounded save HP.
  const treated: Record<string, number> = {}, aidPosts: string[] = [];
  const posted = new Set(Array.isArray(v.aidPosts) ? v.aidPosts.slice(0, units.length) : []);
  for (const { id, kind, hp } of units) {
    if (typeof id !== 'string' || !/^[a-zA-Z]+-\d+$/.test(id) || (hp !== undefined && (!Number.isFinite(hp) || hp <= 0))) continue;
    if (kind !== 'villager' && posted.has(id)) aidPosts.push(id);
    const n = v.treated?.[id];
    if (hp !== undefined && typeof n === 'number' && n > 0 && n <= hp + .005)
      treated[id] = Math.min(hp, n);
  }
  const fallen = Array.isArray(v.fallen) ? [...new Set(v.fallen.filter(id =>
    typeof id === 'string' && /^[a-zA-Z]+-\d+$/.test(id) && !keys.has(id) && v.folk?.[id]))].slice(-REMEMBER) : [];
  const folk: Record<string, Villager> = {};
  for (const key of [...keys, ...fallen]) {
    const raw = v.folk?.[key];
    if (!raw || typeof key !== 'string' || !/^[a-zA-Z]+-\d+$/.test(key)) continue;
    const person = villager(v.seed, key, v.wave);
    if (TRAITS.includes(raw.trait)) person.trait = raw.trait;
    if (raw.site && sites.has(raw.site)) person.site = raw.site;
    for (const k of JOBS) {
      const p = raw.priority?.[k];
      if (p === 'prefer' || p === 'never') person.priority[k] = p;
    }
    for (const skill of SKILLS) {
      const n = raw.experience?.[skill];
      if (typeof n === 'number' && Number.isFinite(n) && n > 0)
        person.experience[skill] = Math.min(n, TRAINING[TRAINING.length - 1]);
    }
    if (Array.isArray(raw.history)) {
      const rows = raw.history.slice(-MEMORIES).filter(m => m && EVENTS.includes(m.kind) &&
        Number.isInteger(m.wave) && m.wave >= 0 && m.wave <= v.wave &&
        (m.kind !== 'refugee' && m.kind !== 'learned' || m.skill && SKILLS.includes(m.skill)));
      if (rows.length) person.history = rows.map(({ wave, kind, skill, other }) => ({
        wave, kind, ...(skill && SKILLS.includes(skill) && { skill }),
        ...(typeof other === 'string' && /^[a-zA-Z]+-\d+[a-z]*$/.test(other) && other.length <= 48 && { other }),
      }));
    }
    folk[key] = person;
  }
  const offered = Number.isInteger(v.offered) && v.offered === v.wave && v.wave > 0 ? v.wave : undefined;
  const refugees = v.refugees === 'ask' || v.refugees === 'closed' ? v.refugees : 'auto';
  return {
    treated: Object.keys(treated).length ? treated : undefined,
    aidPosts: aidPosts.length ? aidPosts : undefined,
    folk, fallen, area: workArea(v.area, land), upkeep: v.upkeep !== false,
    alarm: v.alarm === 'shelter' || v.alarm === 'rally' ? v.alarm : 'auto',
    refugees, offered,
    guest: offered && refugees !== 'closed' && v.guest && TRADES.includes(v.guest) ? v.guest : undefined,
  };
}
