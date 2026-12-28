// What each campaign stop teaches: short steps that tick themselves off once the player has done them, and a card for every
// new enemy. Pure, so all of it can be tested without a screen. Showing them is up to ui/Guide.tsx, remembering them to the store.
import { ACT_ONE, ACT_THREE, ACT_TWO, ABBEY } from '../../sim/campaign.ts';
import { isMount } from '../../sim/roster.ts';
import { isBow, type Blueprint, type Piece, type Scenario, type Unit } from '../../sim/model.ts';
import { HZ, SETTLE, type Command } from '../../sim/tune.ts';
import { alive, type Recording } from '../recording.ts';

type Phase = 'build' | 'run' | 'review';
/** Everything a step may look at to see whether it has been done. */
export interface Look {
  phase: Phase;
  s: Scenario;
  bp: Blueprint;
  tool: string;
  rec: Recording | null;
  /** the run before this one, if there was one */
  last: Recording | null;
  sel: string | null;
  squad: string[];
  /** small things done since the yard was opened: 'look', 'pause', 'jump' */
  did: string[];
}
export interface Lesson {
  id: string;
  phase: Phase;
  title: string;
  /** what to do, with a mouse */
  text: string;
  /** the same with a finger, where that differs */
  touch?: string;
  /** the button it is about, as a CSS selector. It glows while the step is open. */
  point?: string;
  /** only asked for when this holds */
  when?: (l: Look) => boolean;
  done: (l: Look) => boolean;
}

const tile = (t: string) => `.tile[data-tool="${t}"]`, cmd = (n: number) => `.cmd[data-order="${n}"]`;
const PLANS = '.rail > .tile[aria-label="Plans"]';
const START = '.go.start', ROAD = '[aria-label="Campaign abilities"] .btn';
const pieces = (l: Look, ok: (p: Piece) => boolean) => l.bp.pieces.filter(ok).length;
const kind = (l: Look, ...k: string[]) => pieces(l, (p) => k.includes(p.kind) && !p.sling);
const people = (l: Look, ...k: Unit['kind'][]) => l.bp.units.filter((u) => k.includes(u.kind));
/** Walls, not traps, decks or stairs. */
const WALL = ['post', 'stone', 'block', 'gate'];
const wall = (p: Piece) => WALL.includes(p.kind) && !p.sling && !p.cargo;
const machine = (p: Piece) => !!(p.sling || p.gear || p.assembly);
const bows = (l: Look) => l.bp.units.filter((u) => isBow(u.kind));
const said = (l: Look, ok: (c: Command) => boolean) => !!l.rec?.commands.some((c) => ok(c.cmd));
const called = (who: 'horn' | 'eagle') => (l: Look) => said(l, (c) => c.type === 'summon' && c.who === who);
const aimed = (...at: string[]) => (l: Look) => said(l, (c) => c.type === 'target' && !!c.id && (!at.length || at.some((t) => c.id!.startsWith(t + '-'))));
const moves = (l: Look) => l.rec?.commands.filter((c) => c.cmd.type === 'move') ?? [];
const has = (...k: Unit['kind'][]) => (l: Look) => l.rec!.blueprint.units.some((u) => k.includes(u.kind));
const armed = (l: Look) => l.rec!.blueprint.units.some((u) => isBow(u.kind));
const lostBefore = (l: Look) => !!l.last?.result && !l.last.result.won;
/** Only a lost siege is sure to have a moment to go back to in its review. */
const lost = (l: Look) => lostBefore(l) || (!!l.rec?.result && !l.rec.result.won);

/** The steps of every stop, in the order they are asked for. Ids are saved: never give one another meaning. */
export const LESSONS: Record<string, Lesson[]> = {
  [ACT_ONE[0]]: [
    { id: 'look', phase: 'build', title: 'Look around', text: 'Drag empty ground to turn the view and scroll to zoom. The raiders come from the far side, and the bell stands behind the gate.', touch: 'Slide the view with one finger. Pinch with two to zoom and twist to turn. The raiders come from the far side, and the bell stands behind the gate.', done: (l) => l.did.includes('look') || l.tool === 'post' },
    { id: 'post', phase: 'build', title: 'Take a post in hand', text: 'Choose Post in the bar below. It costs a few credits, and the bar at the top shows what is left.', point: tile('post'), done: (l) => l.tool === 'post' || kind(l, 'post') > 2 },
    { id: 'gaps', phase: 'build', title: 'Close both gaps', text: 'Raiders walk through any gap they fit. Click between the gate and the tower to set two posts on each side. They tie themselves to the ground.', touch: 'Raiders walk through any gap they fit. Choose Post, tap between the gate and the tower and press Place. Drag the dashed grip for a row. Set two posts on each side.', point: tile('post'), done: (l) => [-1, 1].every((side) => pieces(l, (p) => p.kind === 'post' && p.x * side > 1.6) >= 2) },
    { id: 'guard', phase: 'build', title: 'Put a guard behind the gate', text: 'Choose Guard and click just behind the gate. If somebody gets through, he fights them off the bell.', touch: 'Choose Guard, tap just behind the gate and press Place. If somebody gets through, he fights them off the bell.', point: tile('guard'), done: (l) => people(l, 'guard').length > 0 },
    { id: 'start', phase: 'build', title: 'Start the siege', text: 'Keep the gate shut and press Start siege. If this wall fails you lose nothing. You see why, change it and try again.', point: START, done: (l) => l.phase === 'run' },
    { id: 'pause', phase: 'run', title: 'Stop the clock', text: 'Press Space or the pause button whenever you need to think, then play on. The buttons beside it slow the siege down or speed it up.', touch: 'Tap the pause button whenever you need to think, then play on. The button beside it slows the siege down or speeds it up.', point: '.transport .main', done: (l) => l.did.includes('pause') },
    { id: 'raider', phase: 'run', title: 'Look at one raider', text: 'Click a raider to see who they are, where they are hurt and what they are up to.', touch: 'Tap a raider to see who they are, where they are hurt and what they are up to.', done: (l) => l.phase === 'run' && !!l.sel && !!l.rec?.bodies.some((b) => b?.id === l.sel && b.side === 'raid') },
    { id: 'why', phase: 'review', title: 'See what happened', text: 'The review says what to change next time. Click Show to go back to the moment it is about.', touch: 'The review says what to change next time. Tap Show to go back to the moment it is about.', point: '.review .lesson', when: lost, done: (l) => l.did.includes('jump') },
    { id: 'fix', phase: 'build', title: 'Change one thing', text: 'Look at where they got through, and close that place. A brace behind a post keeps it from leaning, and another guard buys time. Then start again.', when: lostBefore, done: (l) => lostBefore(l) && (l.bp.pieces.length !== l.last!.blueprint.pieces.length || l.bp.units.length !== l.last!.blueprint.units.length) },
  ],
  [ACT_ONE[1]]: [
    { id: 'archer', phase: 'build', title: 'Archers go up high', text: 'Archers shoot from a wall, a deck or a tower, never from the ground. Put two more on the stone towers. From up there they reach the whole bridge.', point: tile('archer'), done: (l) => people(l, 'archer').filter((u) => u.y > 1).length >= 3 },
    { id: 'stone', phase: 'build', title: 'Stone stops an axe', text: 'Axemen cut through timber but not through stone. Close the foot of the bridge with stones, or open Plans for a gate.', point: tile('stone'), done: (l) => kind(l, 'stone') >= 2 || kind(l, 'gate') > 0 },
    { id: 'shield', phase: 'build', title: 'Give an archer cover', text: 'Set a timber shield on the front edge of a tower, right beside an archer, so there is room to shoot past it.', point: tile('merlon'), done: (l) => kind(l, 'merlon') > 0 },
  ],
  [ABBEY]: [
    { id: 'paths', phase: 'build', title: 'Watch both paths', text: 'There is a way round each side of the rock. Set two stones on the left for somebody to stand on, as on the right, and post a defender there.', point: tile('stone'), done: (l) => l.bp.units.some((u) => u.x < -1.8) && l.bp.units.some((u) => u.x > 1.8) },
    { id: 'focus', phase: 'run', title: 'Everyone at one target', text: 'Press Focus, then click a raider. The ladder carrier is a good choice, before he reaches your wall.', touch: 'Press Focus, then tap a raider. The ladder carrier is a good choice, before he reaches your wall.', point: cmd(1), when: (l) => l.phase !== 'run' || armed(l), done: aimed() },
    { id: 'back', phase: 'run', title: 'Fall back to the bell', text: 'When a wall is lost, Fall back brings everyone in around the bell. Hold sends them to their posts again. Try it once.', point: cmd(2), done: (l) => said(l, (c) => c.type === 'stance' && c.stance === 'back') },
  ],
  [ACT_ONE[2]]: [
    { id: 'trap', phase: 'build', title: 'Slow them on the way in', text: 'Put caltrops or a covered pit where the barn leaves them a way through. Whoever is slowed down is shot at for longer.', point: `${tile('caltrops')}, ${tile('pit')}`, done: (l) => kind(l, 'caltrops', 'pit') > 0 },
    { id: 'cover', phase: 'build', title: 'Their bowmen shoot back', text: 'Archers without cover do not last. Post some on your wall or on a deck, with a timber shield in front of them.', point: tile('merlon'), done: (l) => kind(l, 'merlon') > 0 && people(l, 'archer').length > 0 },
    { id: 'fire', phase: 'run', title: 'Light the oil', text: 'Wait until they walk through the oil, then press Fire arrows. The oil burns, and so does any timber beside it.', point: cmd(4), when: (l) => l.phase !== 'run' || armed(l), done: (l) => said(l, (c) => c.type === 'fire' && c.on) },
  ],
  [ACT_ONE[3]]: [
    { id: 'gap', phase: 'build', title: 'Fill the fallen wall', text: 'The gap on the left is dry ground, so the ram and the tower will come that way. A ram only goes for wood, so stone and great stones hold it best. Put three or more pieces there.', point: tile('block'), done: (l) => pieces(l, (p) => wall(p) && p.x < -3.9) >= 6 },
    { id: 'rocks', phase: 'build', title: 'Rocks for the ram', text: 'Set a rock pile on top of a wall with a guard beside it. The guard tips the rocks onto whatever stands below.', point: tile('rocks'), done: (l) => kind(l, 'rocks') > 0 },
    { id: 'bridge', phase: 'run', title: 'Work the drawbridge', text: 'It starts raised. Lower it with Open gates, and raise it again with Shut gates once they are on it.', point: cmd(5), when: (l) => l.phase !== 'run' || l.rec!.blueprint.pieces.some((p) => p.kind === 'bridge'), done: (l) => { const c = l.rec?.commands ?? [], open = c.findIndex((x) => x.cmd.type === 'gate' && x.cmd.open); return open >= 0 && c.slice(open).some((x) => x.cmd.type === 'gate' && !x.cmd.open); } },
    { id: 'sally', phase: 'run', title: 'Sally out', text: 'A ram is only as strong as its crew. Sally out sends your guards to wreck it, and Return calls them home.', point: cmd(3), when: (l) => l.phase !== 'run' || has('guard', 'knight')(l), done: (l) => said(l, (c) => c.type === 'sally' && c.on) },
  ],
  [ACT_ONE[4]]: [
    { id: 'crossbow', phase: 'build', title: 'A bolt for the captain', text: 'Crossbows are slow, but their bolts go through shields and plate. Post one on a wall or a deck that looks over the ford.', point: tile('crossbow'), done: (l) => people(l, 'crossbow').length > 0 },
    { id: 'mason', phase: 'build', title: 'Bring a mason', text: 'A mason ties joints again, puts out fires and fills in the holes that sappers dig. Keep him behind the wall.', point: tile('mason'), done: (l) => people(l, 'mason').length > 0 },
    { id: 'ballista', phase: 'build', title: 'Answer their catapult', text: 'A ballista reaches engines across the river. It needs a clear line in front and a guard or mason beside it.', point: tile('ballista'), done: (l) => kind(l, 'ballista') > 0 },
  ],
  [ACT_TWO[0]]: [
    { id: 'pikes', phase: 'build', title: 'Pikes across the road', text: 'Set three pikemen side by side behind your wall. A wolf that leaps over lands on the points.', point: tile('pikeman'), done: (l) => people(l, 'pikeman').length >= 3 },
    { id: 'snare', phase: 'build', title: 'Lay another snare', text: 'A snare holds one raider for eight seconds. Put it where your archers can see it.', point: tile('snare'), done: (l) => kind(l, 'snare') >= 2 },
    { id: 'road', phase: 'run', title: 'Three orders of the road', text: 'Rally makes everyone attack faster, Mend repairs what still stands, and Toll slows the raiders. You have each of them once per defense.', point: ROAD, done: (l) => said(l, (c) => c.type === 'road') },
  ],
  [ACT_TWO[1]]: [
    { id: 'terrace', phase: 'build', title: 'Use the terraces', text: 'You can post people on this rock without building anything. Put an archer on the left and another on the right.', point: tile('archer'), done: (l) => [-1, 1].every((side) => bows(l).some((u) => u.x * side > 4 && u.y > 1)) },
    { id: 'logs', phase: 'build', title: 'Roll logs down on them', text: 'Open Plans and choose the log roll. On a wall edge a guard lets it go when you say so. On the ground the raiders trip the line themselves.', point: PLANS, done: (l) => pieces(l, machine) > 0 },
    { id: 'keg', phase: 'run', title: 'Drop the goblin first', text: 'When a goblin with a keg runs in, press Focus and pick it. One hit puts the fuse out.', point: cmd(1), when: (l) => l.phase !== 'run' || armed(l), done: aimed('powderGoblin') },
  ],
  [ACT_TWO[2]]: [
    { id: 'pairs', phase: 'build', title: 'Nobody stands alone', text: 'A harpy carries off whoever is by themselves. Post at least four people, each with another close by.', done: (l) => l.bp.units.length >= 4 && l.bp.units.every((u) => l.bp.units.some((o) => o !== u && Math.hypot(o.x - u.x, o.y - u.y, o.z - u.z) < 2.6)) },
    { id: 'bait', phase: 'build', title: 'Make the wyvern land', text: 'A wyvern comes down on engines, and only on the ground can your people reach it. Set a ballista where many of them can see it.', point: tile('ballista'), done: (l) => kind(l, 'ballista') > 0 },
    { id: 'eagle', phase: 'run', title: 'Call the eagles', text: 'They come once, always as a pair. Wait until the wyvern is over the ridge, then press Call the eagles.', point: cmd(7), done: called('eagle') },
  ],
  [ACT_TWO[3]]: [
    { id: 'second', phase: 'build', title: 'Build a second line', text: 'The ground under the front stones will give way. Put at least four pieces of wall behind them, nearer the bell.', point: tile('post'), done: (l) => pieces(l, (p) => wall(p) && p.z < 0) >= 4 },
    { id: 'mason', phase: 'build', title: 'Leave him nothing to throw', text: 'The giant throws loose stones and swings fallen posts. A mason keeps the wall tied together, so less of it ends up on the ground.', point: tile('mason'), done: (l) => people(l, 'mason').length > 0 },
    { id: 'mend', phase: 'run', title: 'Mend at the right moment', text: 'Mend repairs wear on everything that still stands, once. The best time is right after the ground gives way.', point: ROAD, done: (l) => said(l, (c) => c.type === 'road' && c.action === 'patch') },
  ],
  [ACT_TWO[4]]: [
    { id: 'trap', phase: 'build', title: 'Build a machine', text: 'Open Plans for a swinging log or a drop trap and set it over the road. The trap designer beside it lets you draw your own.', point: PLANS, done: (l) => pieces(l, machine) > 0 },
    { id: 'ballista', phase: 'build', title: 'Bolts for the golem', text: 'Arrows glance off a golem, but a ballista cracks it. The cliffs on both sides are good places for one.', point: tile('ballista'), done: (l) => kind(l, 'ballista') > 0 },
    { id: 'focus', phase: 'run', title: 'Bring down the big one', text: 'Press Focus and pick the troll or the golem, so nobody wastes a bolt on the small ones.', point: cmd(1), done: aimed('troll', 'golem') },
  ],
  [ACT_THREE[0]]: [
    { id: 'pikes', phase: 'build', title: 'Hire a rank of pikes', text: 'There is hardly a wall here, so people are your wall. Take at least four pikemen, with archers on the two knolls.', point: tile('pikeman'), done: (l) => people(l, 'pikeman').length >= 4 && bows(l).length > 0 },
    { id: 'knights', phase: 'build', title: 'Meet the knights', text: 'A knight in plate holds the end of a line alone. A griffin knight flies where you send him and lands on top of them. Take one of either.', point: `${tile('knight')}, ${tile('griffinKnight')}`, done: (l) => people(l, 'knight', 'griffinKnight').length > 0 },
    { id: 'select', phase: 'run', title: 'Select your pikemen', text: 'Double-click one to take all of his kind, or drag a box around them. You can pause while you do it.', touch: 'Tap their card at the bottom, or hold the ground and drag a box around them. You can pause while you do it.', done: (l) => l.squad.length > 1 || moves(l).length > 0 },
    { id: 'form', phase: 'run', title: 'Form a pike wall', text: 'With several selected, choose a shape from the row above the orders. The wall puts the pikes in front and holds its ground.', point: '.forms .form', done: (l) => moves(l).some((c) => c.cmd.type === 'move' && !!c.cmd.form) },
    { id: 'line', phase: 'run', title: 'Move the whole line', text: 'Right click the ground to send them there, or drag with the right button to lay out how wide they stand.', touch: 'Tap the ground to send them there. They keep their shape.', done: (l) => moves(l).length > 1 },
    { id: 'horn', phase: 'run', title: 'Sound the horn', text: 'The King’s Riders come once and ride into the raiders from behind. Blow the horn when the most of them are busy with your line.', point: cmd(6), done: called('horn') },
  ],
  [ACT_THREE[1]]: [
    { id: 'oil', phase: 'build', title: 'Fire ends the dead', text: 'They get up again until fire or a heavy blow ends them. Pour oil where they crowd together, away from your own timber.', point: tile('oil'), done: (l) => kind(l, 'oil') > 0 },
    { id: 'guards', phase: 'build', title: 'Somebody on each side', text: 'The families run from both burned houses. Post people on the left and on the right, up on a wall or next to a gate.', done: (l) => [-1, 1].every((side) => l.bp.units.some((u) => u.x * side > 1.5)) },
    { id: 'burn', phase: 'run', title: 'Burn the pile', text: 'The dead climb over each other at a wall. Press Fire arrows when they are thick around the oil.', point: cmd(4), when: (l) => l.phase !== 'run' || armed(l), done: (l) => said(l, (c) => c.type === 'fire' && c.on) },
  ],
  [ACT_THREE[2]]: [
    { id: 'behind', phase: 'build', title: 'Build behind his wall', text: 'The palisade breaks halfway through. Put at least four pieces of your own wall between it and the bell.', point: tile('post'), done: (l) => pieces(l, (p) => wall(p) && p.z < 0.3) >= 4 },
    { id: 'move', phase: 'run', title: 'Send people to the breach', text: 'You can move people here as well. Select a few and right click the place where the palisade gives way.', touch: 'You can move people here as well. Select a few and tap the place where the palisade gives way.', done: (l) => moves(l).length > 0 },
    { id: 'bell', phase: 'run', title: 'Silence the other bell', text: 'The necromancer raises the fallen, yours too. Focus on him. Any hit breaks the ringing off.', point: cmd(1), when: (l) => l.phase !== 'run' || armed(l), done: aimed('necromancer') },
  ],
  [ACT_THREE[3]]: [
    { id: 'split', phase: 'build', title: 'Split your company', text: 'Each gate has a bell behind it. Post at least three people on either side of the wall between them.', done: (l) => [-1, 1].every((side) => l.bp.units.filter((u) => u.x * side > 1).length >= 3) },
    { id: 'group', phase: 'run', title: 'Keep a few to send', text: 'Watch which gate is in trouble. Select a few from the other one and send them round before it breaks.', done: (l) => moves(l).length > 0 },
  ],
  [ACT_THREE[4]]: [
    { id: 'ring', phase: 'build', title: 'A last ring at the bell', text: 'Whatever gets over the wall runs for the bell. Keep two fighters close beside it.', done: (l) => people(l, 'guard', 'knight', 'pikeman').filter((u) => Math.hypot(u.x - l.s.bell[0], u.z - l.s.bell[2]) < 3.6).length >= 2 },
    { id: 'eagle', phase: 'run', title: 'The eagles for the wyvern', text: 'You can call them once. Save them until the wyvern is over the tower.', point: cmd(7), done: called('eagle') },
    { id: 'horn', phase: 'run', title: 'The riders for the crowd', text: 'You have one horn. Blow it when the stair is full and your line starts to bend.', point: cmd(6), done: called('horn') },
  ],
};
export const lessonKey = (sid: string, id: string) => sid + ':' + id;
/** The steps that count right now. */
export const lessonsNow = (l: Look) => (LESSONS[l.s.id] ?? []).filter((x) => !x.when || x.when(l));
/** Keys of the steps that were just done and are not written down yet. */
export const learnt = (l: Look, taught: string[]) =>
  lessonsNow(l).filter((x) => !taught.includes(lessonKey(l.s.id, x.id)) && x.done(l)).map((x) => lessonKey(l.s.id, x.id));
/** The step to show: the first one of this phase that is still open, with its number. */
export function lessonAt(l: Look, taught: string[]) {
  const list = lessonsNow(l), n = list.findIndex((x) => x.phase === l.phase && !taught.includes(lessonKey(l.s.id, x.id)));
  return n < 0 ? null : { lesson: list[n], n: n + 1, of: list.length };
}
export const skipAll = (sid: string) => (LESSONS[sid] ?? []).map((x) => lessonKey(sid, x.id));

// ---- new enemies ----
/** The campaign introduces every enemy itself, also to somebody who has met them in Survival. */
export const cardOf = (s: Scenario, type: string) => (s.convoy ? 'edrun:' : 'raid:') + type;
/** The type a card is about, or null when it is about something else. */
export const cardType = (news: string | null) => /^(?:raid|edrun):(.+)$/.exec(news ?? '')?.[1] ?? null;
/** The first raider or engine in the yard that has not had its card yet. */
export const newcomer = (r: Recording, tick: number, seen: string[]) =>
  tick <= SETTLE ? undefined : r.bodies.find((b) => b?.side === 'raid' && b.type && ['unit', 'engine'].includes(b.kind) && b.type !== 'crew' && !isMount(b.type) && alive(b, tick) && !seen.includes(cardOf(r.scenario, b.type)));
/** How long a card stays before the next one may take its place, in ticks of the siege. */
export const CARD_TIME = 5 * HZ;
/** What to do about them, for the card. */
export const COUNTER: Record<string, string> = {
  footman: 'Leave no gap wider than a person.',
  shield: 'Shoot from the side, or drop something heavy on them.',
  axeman: 'Put stone in his way, or shoot him while he chops.',
  ladder: 'Keep a guard on the wall to push the ladder off.',
  torch: 'Shoot them first, and keep a mason near the timber.',
  bowman: 'Give your archers timber shields and more height.',
  captain: 'A crossbow bolt goes through his plate.',
  sapper: 'Shoot him while he digs, or let a mason fill the hole.',
  stealthGrappler: 'Post somebody on every stretch of wall.',
  ram: 'It only goes for wood. Tip rocks on it, or sally out.',
  tower: 'Shoot the people who push it, and keep guards where the ramp lands.',
  bastion: 'Bring down the giant who pushes it. Fire is wasted on its stone.',
  catapult: 'Spread out, and send a ballista bolt at its crew.',
  trebuchet: 'Do not bunch up. Focus on the crew, or sally out while they load.',
  ballista: 'Stay out of its line, and shoot the crew.',
  warg: 'Full posts and pikes stop the leap.',
  orc: 'Stone holds them longer than timber.',
  orcbow: 'Fight from cover and from higher ground.',
  powderGoblin: 'One hit puts the fuse out. Do not let it reach a crowd.',
  batSwarm: 'Spread your archers out until the bats have passed.',
  harpy: 'Keep everybody in pairs and shoot her as she dives.',
  wyvern: 'Let it land beside an engine, then call the eagles.',
  siegeGiant: 'Leave no loose stones, and give him bolts.',
  troll: 'Snares hold him, pikes and swinging logs hurt him.',
  golem: 'Use ballistas and falling stones.',
  mountedArcher: 'Do not chase her. Aim at the horse from cover. Pits and walls stop it.',
  dornak: 'Bring down its riders, and it goes home.',
  zombie: 'Use fire and heavy blows. Break the pile at its foot.',
  zombear: 'Shoot it in the open, and keep guards beside your archers.',
  necromancer: 'Focus on him. Any hit stops the bell.',
};
