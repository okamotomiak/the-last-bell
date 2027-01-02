// One kind of fighter by itself, for filming: ?gallery&scene=fighters&only=<kind>-<what>. Made up by hand, like the rest of the gallery.
// what: stand, walk, run, fall (knocked over and up again; fall-face: on his face), crawl (under a beam that hangs as low as anybody can get under, down at 1 s and up again behind it), work (at a wall, or with a bow at a mark), light (the fire raider at what he sets alight), rain (longbowmen shooting high), duel (against a man with a shield), open (against one without), block or hit (struck at by somebody, and holding it off or not). Behind that the kind of the other one: vanguard-hit-orc, vanguard-open-troll, vanguard-hit-warg, and dog for a dog. finish: one in plate thrown over by the other and killed on the ground, knight-finish-captain, and behind that alone for one who has no time to stay. swing, for a troll: its club through the air, once and then twice in a row. And behind that two, for a second one beside the first, who only stands there: vanguard-open-orc-two.
import type { Anim, Show } from './show.ts';
import type { RaiderType, UnitKind } from '../../sim/model.ts';
import { ANIM, HZ, tickOf, type Exchange } from '../../sim/tune.ts';
import { HEW } from '../../sim/clubs.ts';
import { bodyShape } from '../../sim/roster.ts';
import { tipped } from '../../sim/horde.ts';
import { qo } from '../../sim/math.ts';
import { zombieScene } from './zombieScene.ts';

const HOME = new Set(['archer', 'longbow', 'knight', 'guard', 'mason', 'pikeman', 'griffinKnight', 'villager', 'crossbow', 'vanguard', 'demolitionist', 'mountainMage']);
/** How long one act lasts, in ticks. */
const EVERY: Record<string, number> = { troll: 92, torch: 80, archer: 150, longbow: 190, bowman: 165, orcbow: 165 };

/** Beasts and giants, as somebody to fight with: how long a blow of theirs lasts, in ticks, and how near they stand to whoever strikes them and to whoever they strike. */
const BIG: Record<string, [number, number, number]> = { warg: [49, .95, .95], dog: [43, .95, .95], zombear: [62, 1.3, 1.4], troll: [103, 1.12, 1.6], siegeGiant: [92, 1.05, 1.5], golem: [92, 1.13, 1.6] };
/** They have nothing to hold a blow off with: they get out of its way. */
const DWARF = /vanguard|demolitionist|mountainMage/;

/** Several of them, with commas between, stand three to a row, APART metres from each other. */
const APART = 6;
export function fighterScene(g: Show, only: string) {
  only.split(',').forEach((one, n) => fighter(g, one, only.includes(',') ? (n % 3 - 1) * APART : 0, Math.floor(n / 3) * APART)); return g;
}
function fighter(g: Show, only: string, x0: number, z0: number) {
  const [who, what = 'stand', other, two] = only.split('-'), pet = who === 'dog' || who === 'bear', type = (pet ? 'warg' : who) as RaiderType | UnitKind, side = HOME.has(who) ? 'home' : 'raid', { r, hh } = pet ? who === 'dog' ? { r: .25, hh: .25 } : { r: .5, hh: .2 } : bodyShape(type), y = r + hh, bow = who === 'archer' || who === 'bowman' || who === 'orcbow' || who === 'longbow';
  const put = (x: number, yaw: number, f?: Anim) => g.body('unit', type, side, [r, hh, r], [x0 + x, y, z0], yaw, f, pet ? { animal: who } : {});
  if (who === 'zombie' && zombieScene(g, what)) return;
  if (what === 'stand') put(0, 0);
  else if (what === 'walk' || what === 'run') { const v = what === 'run' ? 2.6 : 1.15; put(-v * 3, 90, (t, a) => { a[0] += Math.max(0, t) * v; }); }
  else if (what === 'hew') hewer(g, put, x0, z0);
  else if (what === 'burn') burns(g, put, other, x0, z0);
  else if (what === 'fall') faller(g, type, side, x0, z0, other === 'face');
  else if (what === 'crawl') crawler(g, type, side, x0, z0);
  else if (what === 'bout') bout(g, type, (other ?? (side === 'home' ? 'blackKnight' : 'knight')) as RaiderType | UnitKind, side, x0, z0);
  else if (what === 'swing') swinger(put);
  else if (what === 'finish') finish(g, type, (other ?? (side === 'home' ? 'blackKnight' : 'knight')) as RaiderType | UnitKind, side, x0, z0, two === 'alone');
  else if (what === 'work' || what === 'light' || what === 'rain') { const every = EVERY[who] ?? 54, id = put(0, 0, (t, a) => { const u = t * HZ / every; if (u > 0) a[8] = (bow ? ANIM.shoot : ANIM.strike) + Math.min(.999, u % 1); }); if (what === 'rain') g.notes.push({ id, tick: 0, state: 'shoot', reason: 'Rain of arrows' } as Show['notes'][number]); if (what === 'light') g.notes.push({ id, tick: 0, state: 'breach', reason: 'Setting fire to it' } as Show['notes'][number]); }
  else {
    const giant = who === 'troll', taken = what === 'block' || what === 'hit', foe = other ? other as RaiderType | UnitKind : what === 'open' ? (side === 'home' ? 'axeman' : 'mason') : side === 'home' ? 'footman' : 'guard', big = other ? BIG[other] : undefined, club = giant || taken && foe === 'troll', every = giant ? 92 : taken && big ? big[0] : 54, gap = giant ? 1.5 : big ? big[taken ? 2 : 1] : who === 'zombie' ? 1 /* as near as the battle lets them come */ : 1.15, blows = 4, first = 1, by = g.extra.length;
    const swings: Anim = (t, a) => { const u = (t - first) * HZ / every; if (u > 0 && u < blows) a[8] = (club ? ANIM.sweep : ANIM.strike) + Math.min(.98, u % 1); };
    put(0, 0, taken ? undefined : swings); const theirs = side === 'home' ? 'raid' : 'home', does = taken ? swings : undefined;
    if (big) { const dog = other === 'dog', shape = bodyShape(foe), [w, h] = dog ? [.25, .25] : [shape.r, shape.hh]; g.body('unit', dog ? 'warg' : foe, theirs, [w, h, w], [x0, w + h, z0 + gap], 180, does, dog ? { animal: 'dog' } : {}); } else g.man(foe, theirs, x0, z0 + gap, 180, does);
    if (two && !big) g.man(foe, theirs, x0 + .95, z0 + .65, -125);
    const still = g.make().bodies.length - g.extra.length, say = (t: number, result: Exchange['result']) => g.blows.push({ tick: tickOf(t), from: still + by + +taken, to: still + by + +!taken, bash: false, result, pos: [x0, 1.2, z0 + gap / 2] });
    for (let i = 0; i < blows; i++) { say(first + i * every / HZ, 'windup'); say(first + (i + .55) * every / HZ, what === 'open' || what === 'hit' ? 'hit' : (taken ? DWARF : /axeman|orc|captain|blackKnight/).test(taken ? who : foe) ? taken ? 'evade' : 'parry' : 'block'); }
  }
}
/** A troll that swings at nobody: once at 1 s, then it has time to bring the club back round, and from 5 s on twice in a row. As long as in the battle. */
function swinger(put: (x: number, yaw: number, f?: Anim) => string) {
  const LONG = BIG.troll[0]; put(0, 0, (t, a) => { const u = (t - (t < 5 ? 1 : 5)) * HZ / LONG; if (u > 0 && u < (t < 5 ? 1 : 2)) a[8] = ANIM.sweep + Math.min(.99, u % 1); });
}
/** At a post with an axe, four strokes: <kind>-hew. */
function hewer(g: Show, put: (x: number, yaw: number, f?: Anim) => string, x0: number, z0: number) {
  const first = 1, blows = 4, land = (i: number) => first + (i + .55) * HEW / HZ, at: [number, number, number] = [x0, .4, z0 + .9], by = g.extra.length;
  const id = put(0, 0, (t, a) => { const u = (t - first) * HZ / HEW; if (u > 0 && u < blows) a[8] = ANIM.strike + Math.min(.998, u % 1); });
  const post = g.body('log', 'post', 'home', [.2, 2.4, .2], [x0, 1.2, z0 + .9], 0, (t, a) => { let n = 0; while (n < blows && t >= land(n)) n++; a[9] = 1 - .2 * n; });
  const still = g.make().bodies.length - g.extra.length; g.notes.push({ id, tick: 0, state: 'breach', reason: 'Chopping the post' } as Show['notes'][number]); g.at(land(0), 'chop', id, at, 0, post);
  for (let i = 0; i < blows; i++) g.blows.push({ tick: tickOf(land(i)), from: still + by, to: still + by + 1, bash: false, result: 'chop', pos: at });
}
/** On fire from 1 s. singe: burnt once. run: alight and running. die: it kills him at 3.4 s. Otherwise he stands in burning oil. */
function burns(g: Show, put: (x: number, yaw: number, f?: Anim) => string, how: string | undefined, x0: number, z0: number) {
  const dies = 3.4, runs = how === 'run' || how === 'die', id = put(runs ? -3 : 0, runs ? 90 : 0, (t, a) => {
    if (runs) a[0] += 2.3 * Math.min(Math.max(0, t), how === 'die' ? dies : 99);
    if (how !== 'die' || t < dies) return;
    const u = Math.min(1, (t - dies) / 1.1), pitch = u * u * (3 - 2 * u) * Math.PI / 2; [a[3], a[4], a[5], a[6]] = tipped(Math.PI / 2, pitch);
    a[1] = .27 + (a[1] - .27) * Math.cos(pitch); a[8] = ANIM.down; a[9] = 0;
  });
  for (const [i, t] of (how === 'singe' ? [1] : how === 'die' ? [1, 2.2, dies] : [1, 2.2, 3.4, 4.6]).entries()) g.wound(t, id, (['armL', 'legR', 'body', 'armR'] as const)[i], 'burn', { by: how === 'singe' ? 'log-1' : 'oil-1', ...(t === dies && how === 'die' && { last: true as const }) });
  if (how === 'die') g.at(dies, 'down', id, [x0 - 3 + 2.3 * dies, 1, z0], 0, 'oil-1');
}
/** The two take turns: each blow is parried and answered, the last but one goes home. The one strikes at the first of these ticks, the other at the next, and so on. */
function bout(g: Show, type: RaiderType | UnitKind, foe: RaiderType | UnitKind, side: 'home' | 'raid', x0: number, z0: number) {
  const LONG = 54, EVERY = 62, BLOWS = 7, swings = (mine: number): Anim => (t, a) => { const u = (t - 1) * HZ, n = Math.floor(u / EVERY), k = (u - n * EVERY) / LONG; if (u > 0 && n < BLOWS && n % 2 === mine && k < 1) a[8] = ANIM.strike + Math.min(.98, k); };
  g.man(type, side, x0, z0, 0, swings(0)); g.man(foe, side === 'home' ? 'raid' : 'home', x0, z0 + 1.2, 180, swings(1)); const still = g.make().bodies.length - 2;
  for (let n = 0; n < BLOWS; n++) for (const [at, result] of [[0, 'windup'], [.55, n === BLOWS - 2 ? 'hit' : 'parry']] as const) g.blows.push({ tick: tickOf(1 + (n * EVERY + at * LONG) / HZ), from: still + n % 2, to: still + 1 - n % 2, bash: false, result, pos: [x0, 1.25, z0 + .6] });
}
/** One blow at 1 s that ends it: see plateFinish.ts. The battle tips the dead one over sideways, as it likes, and has the other one walk off half a second later, or at once if there is no time (`alone`). */
function finish(g: Show, type: RaiderType | UnitKind, foe: RaiderType | UnitKind, side: 'home' | 'raid', x0: number, z0: number, alone: boolean) {
  const LONG = 54, HIT = Math.round(1 * HZ + .55 * LONG), at = HIT / HZ, theirs = side === 'home' ? 'raid' : 'home', { r, hh } = bodyShape(foe), GAP = 1, ease = (u: number) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
  const mine = bodyShape(type), by = g.body('unit', type, side, [mine.r, mine.hh, mine.r], [x0, mine.r + mine.hh, z0], 0, (t, a) => { const u = (t - 1) * HZ / LONG, on = t - at; a[8] = ANIM.move; if (u > 0 && u < 1) a[8] = ANIM.strike + Math.min(.98, u); const goes = Math.max(0, on - (alone ? .1 : .5)); a[2] += Math.min(3, goes * (alone ? 1.8 : 1.1)); a[0] += Math.min(1.2, goes * .5); });
  const id = g.body('unit', foe, theirs, [r, hh, r], [x0, r + hh, z0 + GAP], 180, (t, a) => { const u = t - at; if (u < 0) { const v = (t - .05) * HZ / LONG; /* he had a blow of his own just before */ a[8] = v > 0 && v < 1 ? ANIM.strike + v : ANIM.move; return; } const pitch = ease(u / 1.3) * Math.PI / 2, q = qo(tipped(Math.PI, 0)), s = Math.sin(pitch / 2), c = Math.cos(pitch / 2); a[1] = r + hh * Math.cos(pitch); a[0] -= 1.1 * Math.sin(pitch); const w = [0, 0, s, c], [x, y, z, o] = [q.x, q.y, q.z, q.w]; a[3] = w[3] * x + w[0] * o + w[1] * z - w[2] * y; a[4] = w[3] * y - w[0] * z + w[1] * o + w[2] * x; a[5] = w[3] * z + w[0] * y - w[1] * x + w[2] * o; a[6] = w[3] * o - w[0] * x - w[1] * y - w[2] * z; a[8] = ANIM.down; a[9] = 0; });
  g.wound(at, id, 'body', 'cut', { by, last: true, yaw: Math.PI } as Parameters<Show['wound']>[4]); g.at(at, 'down', id, [x0, 1, z0 + GAP], 0, by); const still = g.make().bodies.length - 2;
  g.blows.push({ tick: tickOf(1), from: still, to: still + 1, bash: false, result: 'windup', pos: [x0, 1.25, z0 + .5] }, { tick: tickOf(at), from: still, to: still + 1, bash: false, result: 'hit', pos: [x0, 1.25, z0 + .5] });
}
/** Knocked over at 1 s, on his back or on his face, stood up again by the battle at 2.4 s in half a second, and off he goes at 3.4 s. */
function faller(g: Show, type: RaiderType | UnitKind, side: 'home' | 'raid', x0: number, z0: number, face: boolean) {
  const { r, hh } = bodyShape(type), ease = (u: number) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
  g.body('unit', type, side, [r, hh, r], [x0, r + hh, z0], 0, (t, a) => {
    const u = t - 1, down = u < .8 ? Math.min(1, Math.max(0, u / .33) ** 2) : 1 - ease((u - 1.4) / .55), pitch = down * Math.PI / 2 * (face ? 1 : -1), q = qo(tipped(0, pitch));
    a[1] = r + hh * Math.cos(pitch); a[2] += .35 * (face ? 1 : -1) * Math.min(1, Math.max(0, u / .33)) + Math.max(0, u - 2.4) * 1.15; a[3] = q.x; a[4] = q.y; a[5] = q.z; a[6] = q.w; a[8] = ANIM.move;
  });
}
/** Gets down, crawls under a beam and gets up again as src/sim/crawling.ts has it: .48 s to tip over, .92 m a second along the ground, and .48 s to get up. */
function crawler(g: Show, type: RaiderType | UnitKind, side: 'home' | 'raid', x0: number, z0: number) {
  const { r, hh } = bodyShape(type), DOWN = .48, WAY = 2.4, long = WAY / .92, low = 2 * r + .1;
  g.put('post', x0 - 1.05, z0) /* one is enough here, the other would hide him */; g.put('beam', x0, z0, 0, { y: low + .15 });
  g.body('unit', type, side, [r, hh, r], [x0, r + hh, z0 - WAY / 2], 0, (t, a) => {
    const u = t - 1, end = DOWN + long; if (u < 0) { a[2] -= Math.max(0, -.4 - u) * 1.6; return; } if (u >= end + DOWN) { a[2] += WAY + Math.max(0, u - end - DOWN - .1) * 1.6; return; }
    const phase = Math.min(1, u / DOWN, (end + DOWN - u) / DOWN), k = phase * phase * (3 - 2 * phase), pitch = k * Math.PI / 2, q = qo(tipped(0, pitch));
    a[1] = r + hh * Math.cos(pitch); a[2] += Math.min(WAY, Math.max(0, u - DOWN) * .92); a[3] = q.x; a[4] = q.y; a[5] = q.z; a[6] = q.w; a[8] = ANIM.crawl + k * .99;
  });
}
