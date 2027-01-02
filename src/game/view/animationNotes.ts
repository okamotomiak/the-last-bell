// What is said about a move in the animation room, kept in this browser until it is copied out. Each note carries the address that shows the very same moment again.
import { WALLS, breaks, fights } from './fights.ts';
import { actorOf, movesOf } from './moves.ts';

const wallOf = (move: string) => Object.hasOwn(WALLS, move) ? WALLS[move as keyof typeof WALLS] : undefined;
/** Fought out by the rules, and not staged. */
export const isBattle = (move: string) => move === 'guide' || move === 'fight' || !!wallOf(move);

/** What the room shows. move is the id of a move, `guide` for the battle of the field guide, or `fight` with who it is against. */
export interface Spot { unit: string; move: string; foe?: string; many?: number; foes?: number; seed?: number }
export interface Note { id: number; spot: Spot; /** seconds into it */ t: number; /** where the camera stood and looked, from the one who is watched or from the yard */ cam: number[]; /** whether the camera went along */ follow?: boolean; text: string }

const KEY = 'bell-animation-notes', tidy = (n: number) => +n.toFixed(2);
export const readNotes = (): Note[] => { try { const l = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(l) ? l.filter(n => n && typeof n.text === 'string' && n.spot?.unit) : []; } catch { return []; } };
export const keepNotes = (l: Note[]) => { try { localStorage.setItem(KEY, JSON.stringify(l)); return true; } catch { return false; } };

/** The part of the address after the question mark. */
export function query(s: Spot, t?: number, cam?: number[], follow?: boolean) {
  const q = new URLSearchParams({ unit: s.unit, move: s.move }); if (s.move === 'fight') for (const k of ['foe', 'many', 'foes', 'seed'] as const) if (s[k] !== undefined) q.set(k, String(s[k]));
  if (t !== undefined) q.set('t', String(tidy(t))); if (cam?.length === 6) q.set('cam', cam.map(tidy).join(',')); if (follow !== undefined) q.set('follow', follow ? '1' : '0'); return `animations&${q.toString().replaceAll('%2C', ',')}`;
}
const count = (v: string | null, or: number, most: number) => { const n = Math.round(Number(v)); return v !== null && Number.isFinite(n) ? Math.min(most, Math.max(1, n)) : or; };
export const MOST = 12;
/** The same read back. Whatever is not there, or makes no sense, falls back to the first unit and its first move. */
export function readSpot(search: string): { spot: Spot; t?: number; cam?: number[]; follow?: boolean } {
  const q = new URLSearchParams(search), unit = actorOf(q.get('unit') ?? '')?.id ?? 'guard', want = q.get('move') ?? '', move = want === 'guide' || want === 'fight' && fights(unit) || breaks(unit, want) || movesOf(unit).some(m => m.id === want) ? want : movesOf(unit)[0].id;
  const t = q.has('t') ? Number(q.get('t')) : NaN, cam = (q.get('cam') ?? '').split(',').map(Number);
  return { spot: { unit, move, ...(move === 'fight' && { foe: actorOf(q.get('foe') ?? '')?.id ?? 'footman', many: count(q.get('many'), 1, MOST), foes: count(q.get('foes'), 1, MOST), seed: count(q.get('seed'), 1, 9999) }) }, ...(Number.isFinite(t) && { t }), ...(cam.length === 6 && cam.every(Number.isFinite) && { cam }), ...(q.has('follow') && { follow: q.get('follow') === '1' }) };
}
export const titleOf = (s: Spot) => { const name = (id = '') => actorOf(id)?.name ?? id; return `${name(s.unit)}: ${s.move === 'guide' ? 'battle from the field guide' : s.move === 'fight' ? `battle, ${s.many} against ${s.foes} ${name(s.foe)}` : wallOf(s.move)?.toLowerCase() ?? movesOf(s.unit).find(m => m.id === s.move)?.name ?? s.move}`; };
/** All of them as text to paste somewhere. */
export const asText = (l: Note[]) => ['Notes on the animations', ...l.map((n, i) => `${i + 1}. ${titleOf(n.spot)}, at ${n.t.toFixed(2)} s\n   ${n.text.trim().replaceAll('\n', '\n   ')}\n   ?${query(n.spot, n.t, n.cam, n.follow)}`)].join('\n\n');
