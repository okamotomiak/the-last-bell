// One kind of fighter by itself, for filming: ?gallery&scene=fighters&only=<kind>-<what>. Made up by hand, like the rest of the gallery.
// what: stand, walk, run, work (at a wall, or with a bow at a mark), light (the fire raider at what he sets alight), duel (against a man with a shield), open (against one without), block or hit (struck at by somebody, and holding it off or not). Behind that the kind of the other one: vanguard-hit-orc, vanguard-open-troll, vanguard-hit-warg, and dog for a dog. And behind that two, for a second one beside the first, who only stands there: vanguard-open-orc-two.
import type { Anim, Show } from './show.ts';
import type { RaiderType, UnitKind } from '../../sim/model.ts';
import { ANIM, HZ, tickOf, type Exchange } from '../../sim/tune.ts';
import { bodyShape } from '../../sim/roster.ts';
import { zombieScene } from './zombieScene.ts';

const HOME = new Set(['archer', 'knight', 'guard', 'crossbow', 'vanguard', 'demolitionist']);
/** How long one act lasts, in ticks. */
const EVERY: Record<string, number> = { troll: 92, torch: 80, archer: 150, bowman: 165 };

/** Beasts and giants, as somebody to fight with: how long a blow of theirs lasts, in ticks, and how near they stand to whoever strikes them and to whoever they strike. */
const BIG: Record<string, [number, number, number]> = { warg: [49, .95, .95], dog: [43, .95, .95], zombear: [62, 1.3, 1.4], troll: [103, 1.12, 1.6], siegeGiant: [92, 1.05, 1.5], golem: [92, 1.13, 1.6] };
/** They have nothing to hold a blow off with: they get out of its way. */
const DWARF = /vanguard|demolitionist/;

/** Several of them, with commas between, stand three to a row, APART metres from each other. */
const APART = 6;
export function fighterScene(g: Show, only: string) {
  only.split(',').forEach((one, n) => fighter(g, one, only.includes(',') ? (n % 3 - 1) * APART : 0, Math.floor(n / 3) * APART)); return g;
}
function fighter(g: Show, only: string, x0: number, z0: number) {
  const [who, what = 'stand', other, two] = only.split('-'), type = who as RaiderType | UnitKind, side = HOME.has(who) ? 'home' : 'raid', { r, hh } = bodyShape(type), y = r + hh, bow = who === 'archer' || who === 'bowman';
  const put = (x: number, yaw: number, f?: Anim) => g.body('unit', type, side, [r, hh, r], [x0 + x, y, z0], yaw, f);
  if (who === 'zombie' && zombieScene(g, what)) return;
  if (what === 'stand') put(0, 0);
  else if (what === 'walk' || what === 'run') { const v = what === 'run' ? 2.6 : 1.15; put(-v * 3, 90, (t, a) => { a[0] += Math.max(0, t) * v; }); }
  else if (what === 'work' || what === 'light') { const every = EVERY[who] ?? 54, id = put(0, 0, (t, a) => { const u = t * HZ / every; if (u > 0) a[8] = (bow ? ANIM.shoot : ANIM.strike) + Math.min(.999, u % 1); }); if (what === 'light') g.notes.push({ id, tick: 0, state: 'breach', reason: 'Setting fire to it' } as Show['notes'][number]); }
  else {
    const giant = who === 'troll', taken = what === 'block' || what === 'hit', foe = other ? other as RaiderType | UnitKind : what === 'open' ? (side === 'home' ? 'axeman' : 'mason') : side === 'home' ? 'footman' : 'guard', big = other ? BIG[other] : undefined, club = giant || taken && foe === 'troll', every = giant ? 92 : taken && big ? big[0] : 54, gap = giant ? 1.5 : big ? big[taken ? 2 : 1] : who === 'zombie' ? 1 /* as near as the battle lets them come */ : 1.15, blows = 4, first = 1, by = g.extra.length;
    const swings: Anim = (t, a) => { const u = (t - first) * HZ / every; if (u > 0 && u < blows) a[8] = (club ? ANIM.sweep : ANIM.strike) + Math.min(.98, u % 1); };
    put(0, 0, taken ? undefined : swings); const theirs = side === 'home' ? 'raid' : 'home', does = taken ? swings : undefined;
    if (big) { const dog = other === 'dog', shape = bodyShape(foe), [w, h] = dog ? [.25, .25] : [shape.r, shape.hh]; g.body('unit', dog ? 'warg' : foe, theirs, [w, h, w], [x0, w + h, z0 + gap], 180, does, dog ? { animal: 'dog' } : {}); } else g.man(foe, theirs, x0, z0 + gap, 180, does);
    if (two && !big) g.man(foe, theirs, x0 + .95, z0 + .65, -125);
    const still = g.make().bodies.length - g.extra.length, say = (t: number, result: Exchange['result']) => g.blows.push({ tick: tickOf(t), from: still + by + +taken, to: still + by + +!taken, bash: false, result, pos: [x0, 1.2, z0 + gap / 2] });
    for (let i = 0; i < blows; i++) { say(first + i * every / HZ, 'windup'); say(first + (i + .55) * every / HZ, what === 'open' || what === 'hit' ? 'hit' : (taken ? DWARF : /axeman|orc|captain/).test(taken ? who : foe) ? taken ? 'evade' : 'parry' : 'block'); }
  }
}
