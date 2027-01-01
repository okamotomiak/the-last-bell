// Spoken lines. A captain calls out what matters in a siege, soldiers answer when picked or sent.
// Recordings live in public/voice as c-<cue>-<line>-<take>.mp3 and s<voice>-<cue>-<line>-<take>.mp3, two takes of each.
// The two dwarves with cables speak for themselves: d1-… is the vanguard, d2-… the demolitionist. The rest of the castle's own
// fighters have a voice each, and their lines are in replies.ts.
import type { BodyMeta, Command, SimEvent } from '../sim/tune.ts';
import { fellShort } from '../sim/goals.ts';
import { REPLIES } from './replies.ts';
import { speak } from './sound.ts';
import { woman } from './view/cast.ts';
import { modeOf, useGame } from './store.ts';
import { after, afterWave, beforeWave, leader, onTheRoad, type Taunt } from './taunts.ts';

export const CAPTAIN = {
  wave: ['Here they come! Stand ready!', 'Raiders on the road! To your posts!', 'Another wave! Hold your ground!'],
  big: ['That is a big one! Every hand to the walls!', 'Look at them all! Stand fast!'],
  ladder: ['Ladders! Ladders on the wall!', 'They are raising ladders! Push them off!'],
  climb: ['They are climbing! Knock them down!', 'They are on the ladders! Stop them!'],
  tower: ['The siege tower is at the wall! Meet them at the ramp!'],
  ram: ['They have a ram! Stop that ram!', 'They are battering us! Break that ram!'],
  stones: ['Incoming! Heads down!', 'Stones in the air! Take cover!'],
  breach: ['They are through! Close the gap!', 'They have broken in! Hold them there!'],
  fire: ['Fire! Put it out!', 'We are burning! Get water on it!'],
  strain: ['It is giving way! Get clear!', 'It will not hold! Get back!'],
  bell: ['They are at the bell! Get them off it!', 'The bell! Defend the bell!'],
  safe: ['They lost it! The bell is still ours!', 'Good work! The bell is safe!'],
  drop: ['The bell is coming down!'],
  engine: ['Their engine is finished! Well struck!', 'That one is done! Good work!'],
  captain: ['Their captain is down! Press them!'],
  run: ['They are breaking! Let them run!', 'Look at them go!'],
  loss: ['One of ours is down! Cover that post!', 'We lost a good one. Close the gap.'],
  thief: ['Thieves! They are robbing the stores!'],
  jam: ['The gate is jammed! Clear it!'],
  house: ['They have pulled a building down!'],
  rain: ['Rain is coming. Mind your footing.'],
  stuck: ['They cannot find a way in. Good walls.'],
  raised: ['The work is done. A fine job.'],
  trained: ['A new soldier for the wall. Good.'],
  learnt: ['We have worked it out. Put it to use.'],
  arrows: ['Fire arrows! Now we can burn them out!'],
  burning: ['Their engine is burning!'],
  target: ['All on that one! Bring it down!'],
  back: ['Fall back! Back to the bell!'],
  hold: ['To your posts! Hold the line!'],
  sally: ['Sally out! Go, go, go!'],
  return: ['Come back in! Get inside!'],
  burn: ['Light your arrows!'],
  open: ['Open the gates!'],
  shut: ['Shut the gates! Bar them!'],
  win: ['We held! Ring the bell!', 'It is over. The bell still stands!'],
  lose: ['The bell is lost. We are finished.', 'It is over. We could not hold them.'],
} as const;
export const SOLDIER = {
  yes: ['Yes?', 'Ready.', 'At your word.', 'What do you need?'],
  go: ['On my way.', 'Moving.', 'Going there now.'],
  no: ['I can\'t get there.', 'There is no way through.'],
  ready: ['We are ready.'],
  together: ['We move together.'],
} as const;
/** Their answers, and what they shout in a fight. */
export const DWARF = {
  vanguard: {
    yes: ['Aye?', 'Point me at something big.', 'The boiler is hot.', 'What needs chopping?'],
    go: ['Aye, moving.', 'On my way.', 'Short legs, long cables.'],
    no: ['No way through. Not even for me.', 'I cannot get there.'],
    ready: ['Axes ready.'],
    together: ['Together, then.'],
    leap: ['Up we go!', 'Hold still, big one!', 'Steam up!'],
    latch: ['Got him by the neck!', 'I am on his back!'],
    thrown: ['He shook me off!', 'This one bucks!'],
    kill: ['Timber!', 'Down he comes!', 'That is how you fell a big one!'],
  },
  demolitionist: {
    yes: ['What is it?', 'Speak up. My ears still ring.', 'Keep that torch away from me.', 'I am listening. Mostly.'],
    go: ['Going. Do not rush me.', 'On my way.', 'Mind your backs.'],
    keg: ['One barrel, coming up.', 'That will make a hole.', 'I know just where to put it.'],
    no: ['No way there.', 'Cannot be done from here.'],
    ready: ['Ready when you are.'],
    together: ['We go together.'],
    leap: ['Coming through!', 'Mind the barrel!'],
    fuse: ['Fuse is lit! Get clear!', 'Barrel down! Run!'],
    back: ['He is sending it back!', 'Not at me! Not at me!'],
    boom: ['Now that was a bang.', 'Lovely. Just lovely.'],
  },
} as const;
type Shout = 'leap' | 'latch' | 'thrown' | 'kill' | 'fuse' | 'back' | 'boom';
/** The lines of a dwarf, and the name his recordings go by. */
const dwarf = (id: string | null | undefined) => id?.startsWith('vanguard-') ? { file: 'd1', name: 'Vanguard', lines: DWARF.vanguard as Partial<Record<string, readonly string[]>> } : id?.startsWith('demolitionist-') ? { file: 'd2', name: 'Demolitionist', lines: DWARF.demolitionist as Partial<Record<string, readonly string[]>> } : null;
/** What shield bearers yell from the yard. Two voices, one per take, recorded as r-<cue>-<line>-<voice>.mp3. */
export const RAIDER = {
  form: ['Testudo! Lock shields!', 'Turtle formation! Shields up!', 'Lock shields! Stay close!'],
  captain: ['Protect the captain!'],
  axeman: ['Protect the axemen!'],
  mason: ['Protect the masons!'],
  torch: ['Protect the torches!'],
  footman: ['Protect the men inside!'],
  march: ['Forward! Keep together!'],
  broken: ['They broke the shields! Scatter!', 'The shell is open! Every man for himself!'],
} as const;
export type Yell = keyof typeof RAIDER;
export type Cue = keyof typeof CAPTAIN;
type Reply = keyof typeof SOLDIER | /** sent off with the barrel */ 'keg';
const ORDERS: Cue[] = ['target', 'back', 'hold', 'sally', 'return', 'burn', 'open', 'shut'];
/** Higher cuts in over lower. Orders are the player's own, so they always come through. */
const RANK: Partial<Record<Cue, number>> = { win: 9, lose: 9, bell: 7, drop: 7, safe: 6, breach: 5, tower: 5, captain: 4, ram: 4, ladder: 4, climb: 4, fire: 4, strain: 4, jam: 4, wave: 4, big: 4, arrows: 3, rain: 1, stuck: 1, raised: 1, trained: 1, learnt: 1 };
/** Seconds before the same call can come again. */
const QUIET: Partial<Record<Cue, number>> = { bell: 12, safe: 12, wave: 20, big: 20, loss: 45, run: 45, thief: 45, stuck: 120, rain: 60, win: 0, lose: 0 };
const rank = (c: Cue) => (ORDERS.includes(c) ? 8 : RANK[c] ?? 2);

/** Which call a recorded event deserves, if any. b is the body the event is about. */
export function cueOf(e: SimEvent, b: Pick<BodyMeta, 'kind' | 'type' | 'fitting'> & { side?: string } | undefined, long: boolean): Cue | null {
  const foe = b?.side === 'raid';
  switch (e.type) {
    case 'wave': return e.observed.includes('large') ? 'big' : 'wave';
    case 'spawn': return long ? null : 'wave'; // the other sieges have no wave call, the first raider is the start
    case 'ladder-up': return e.crossing ? null : 'ladder';
    case 'climb': return e.observed.endsWith('out of the water') ? null : 'climb';
    case 'docked': return 'tower';
    case 'chop': return b?.type === 'ram' ? 'ram' : null;
    case 'impact': return b?.kind === 'engine' && b.type !== 'ram' ? 'stones' : null;
    case 'breach': return 'breach';
    case 'ignite': return foe ? (b?.kind === 'engine' ? 'burning' : null) : 'fire';
    case 'strain': case 'ruin': return 'strain';
    case 'capture-start': return 'bell';
    case 'capture-lost': return 'safe';
    case 'bell-detached': return 'drop';
    case 'wrecked': return b?.kind === 'engine' ? (foe ? 'engine' : null) : 'house';
    case 'down': return foe ? (b?.type === 'captain' ? 'captain' : null) : b?.type && b.type !== 'villager' ? 'loss' : null;
    case 'retreat': return 'run';
    case 'looted': return 'thief';
    case 'jam': return e.device && b?.fitting?.gear?.kind !== 'slide' ? null : 'jam';
    case 'front': return 'rain';
    case 'muster': return e.observed.startsWith('Raiders find no way') ? 'stuck' : null;
    case 'raised': return 'raised';
    case 'built': return e.observed.endsWith('ready to fight') ? 'trained' : null;
    case 'learnt': return e.other === 'oil' ? 'arrows' : 'learnt';
    case 'win': return 'win';
    case 'lose': return fellShort(e.observed) ? null : 'lose';
    default: return null;
  }
}
/** What the bearers yell as they lock shields, set off or are broken open. inside is who they shelter. */
export function yellOf(e: Pick<SimEvent, 'testudo'>, inside?: string): Yell | null {
  if (e.testudo === 'marches') return inside && Object.hasOwn(RAIDER, inside) ? inside as Yell : 'march';
  return e.testudo === 'forms' ? 'form' : e.testudo ? 'broken' : null;
}
/** Which dwarf shouts what about a recorded event. */
export function shoutOf(e: SimEvent, events: readonly SimEvent[]): { cue: Shout; by: string; /** the only line that is true of it */ line?: number } | null {
  switch (e.type) {
    case 'cable': return e.other ? { cue: 'leap', by: e.id } : null;
    case 'latch': return e.other?.startsWith('dornak') ? { cue: 'latch', by: e.id, line: 1 /* he is on the platform, not at the neck */ } : { cue: 'latch', by: e.id };
    case 'unlatch': return e.inferred === 'thrown' ? { cue: 'thrown', by: e.id } : null;
    case 'down': return e.other?.startsWith('vanguard-') && /^(troll|siegeGiant|golem|dornak|infernalGolem|pitLord)/.test(e.id) ? { cue: 'kill', by: e.other } : null;
    case 'plant': return { cue: 'fuse', by: e.id };
    case 'boot': { const by = e.inferred && events.findLast(x => x.type === 'plant' && x.tick <= e.tick)?.id; return by ? { cue: 'back', by } : null; }
    case 'blast': return { cue: 'boom', by: e.id };
    default: return null;
  }
}
/** What the captain shouts back when an order is given. */
export function cueOfOrder(c: Command): Cue | null {
  switch (c.type) {
    case 'target': return c.id ? 'target' : null;
    case 'stance': return c.stance === 'back' ? 'back' : 'hold';
    case 'sally': return c.on ? 'sally' : 'return';
    case 'fire': return c.on ? 'burn' : null;
    case 'gate': return c.open ? 'open' : 'shut';
    default: return null;
  }
}

/** Real time. One captain and one soldier at a time. */
const now = () => performance.now() / 1000;
const last: Partial<Record<Cue, number>> = {}, turn: Record<string, number> = {};
let busy = 0, busyRank = 0, stop: (() => void) | null = null, soldierBusy = 0, hush: (() => void) | null = null, said: ReturnType<typeof setTimeout> | undefined;
const level = () => { const g = useGame.getState(); return g.sound ? g.voice / 100 : 0; };
/** Lines and takes take turns so the same words do not come twice running. */
const next = (key: string, lines: number) => { const n = (turn[key] = (turn[key] ?? -1) + 1); return [n % lines, ((n / lines) | 0) % 2] as const; };
const show = (text: string, secs: number) => { clearTimeout(said); useGame.setState({ said: text }); said = setTimeout(() => useGame.setState({ said: null }), (secs + 1.5) * 1000); };

// A clip can finish loading after a replay has already rewound. Invalidate
// pending loads as well as stopping speech that is currently playing.
let captainRequest = 0, soldierRequest = 0, raiderRequest = 0, quell: (() => void) | null = null, dwarfRequest = 0, dwarfBusy = 0, dwarfRank = 0, gag: (() => void) | null = null, drawn: ReturnType<typeof setTimeout> | undefined;
const shouted: Partial<Record<Shout, number>> = {};
/** A stronger shout of a dwarf cuts in over a weaker one. */
const URGENT: Record<Shout, number> = { leap: 1, latch: 2, thrown: 3, kill: 3, boom: 3, fuse: 4, back: 5 };
export function clearSpeech() {
  captainRequest++; soldierRequest++; raiderRequest++; dwarfRequest++;
  clearTimeout(said); clearTimeout(drawn);
  stop?.(); hush?.(); quell?.(); gag?.();
  stop = hush = quell = gag = null;
  busy = busyRank = soldierBusy = dwarfBusy = 0;
  if (useGame.getState().said) useGame.setState({ said: null });
}
useGame.subscribe((g, before) => {
  if (g.rec !== before.rec || g.phase !== before.phase || g.screen !== before.screen) {
    clearSpeech();
    if (g.rec !== before.rec) for (const cue of Object.keys(last) as Cue[]) delete last[cue];
    if (g.rec !== before.rec) for (const cue of Object.keys(shouted) as Shout[]) delete shouted[cue];
  }
});

export function call(c: Cue, crossing = false) {
  const v = level(), t = now(), r = rank(c); if (!v) return;
  if (t - (last[c] ?? -99) < (QUIET[c] ?? 25)) return;
  if (t < chiefBusy) { if (c === 'wave' || c === 'big') waiting = c; if (r < 5) return; hushChief(); } // their commander has the word, unless it is urgent
  if (t < busy && r <= busyRank) return; // something as urgent is being said
  const request = ++captainRequest;
  last[c] = t; stop?.(); busy = t + 3; busyRank = r;
  // Only the second take pair describes both climbing and crossing.
  const [line, k] = next(c, CAPTAIN[c].length);
  const i = crossing && c === 'climb' ? 1 : line, text = CAPTAIN[c][i];
  void speak(`c-${c}-${i + 1}-${k + 1}`, v).then(p => {
    if (!p) return;
    if (request !== captainRequest) return p.stop();
    stop = p.stop; busy = now() + p.secs + (r >= 8 ? 0.3 : 1.2); show(text, p.secs);
  });
}
/** The lines of a soldier whose kind has a voice of its own. */
const replies = (id: string | null | undefined) => { const kind = id?.replace(/-\d+$/, ''); return kind && Object.hasOwn(REPLIES, kind) ? { file: `u-${kind}`, lines: REPLIES[kind as keyof typeof REPLIES]! } : null; };
/** Which recordings a soldier answers with. Those without a voice of their own share three: s1 and s2 are men and s3 is a woman, so it has to fit the body on the field. Each man keeps the same one of the two. */
export function voiceOf(id: string, body?: Pick<BodyMeta, 'type' | 'nameId'>) {
  const own = dwarf(id) ?? replies(id); if (own) return own.file;
  if (woman({ id, type: body?.type ?? id.replace(/-\d+$/, '') as BodyMeta['type'], nameId: body?.nameId })) return 's3';
  let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0; return `s${(Math.abs(h) % 2) + 1}`;
}
/** A soldier answers. Being sent somewhere cuts in over being picked. */
export function answer(a: Reply, id: string | null) {
  const v = level(), t = now(), first = a === 'yes' || a === 'ready'; if (!v || (first && t < soldierBusy) || t < busy - 1) return; if (!first) hush?.();
  const request = ++soldierRequest;
  const mine = replies(id), own: { lines: Partial<Record<string, readonly string[]>> } | null = mine ?? dwarf(id), who = voiceOf(id ?? '', useGame.getState().rec?.bodies.find(b => b?.id === id)), cue = a === 'keg' && !own?.lines.keg ? 'go' : a, [i, k] = next(own ? `${who}-${cue}` : cue, (own?.lines[cue] ?? SOLDIER[cue as keyof typeof SOLDIER]).length); soldierBusy = t + 1.5;
  void speak(`${who}-${cue}-${i + 1}${mine ? '' : `-${k + 1}`}`, v * 0.8).then(p => {
    if (!p) return;
    if (request !== soldierRequest) return p.stop();
    hush = p.stop; soldierBusy = now() + p.secs + 0.6;
  });
}
/** Heard from where they stand, once the captain has finished. Each bearer keeps the same voice. */
export function yell(e: SimEvent, inside: string | undefined, near: number, pan: number) {
  const y = yellOf(e, inside), v = level(); if (!y || !v || useGame.getState().phase !== 'run') return;
  const request = ++raiderRequest, [i] = next(`r-${y}`, RAIDER[y].length); let h = 0; for (const ch of e.id) h = (h * 31 + ch.charCodeAt(0)) | 0;
  setTimeout(() => {
    if (request !== raiderRequest) return;
    void speak(`r-${y}-${i + 1}-${(Math.abs(h) % 2) + 1}`, v * Math.max(.35, near), pan).then(p => {
      if (!p) return; if (request !== raiderRequest) return p.stop();
      quell?.(); quell = p.stop; if (now() >= busy) show(`Raiders: ${RAIDER[y][i]}`, p.secs);
    });
  }, Math.min(3, Math.max(0, busy - now())) * 1000);
}
/** A dwarf shouts from where he is. One of them at a time, and not the same thing over and over. That the barrel is coming back is said as soon as it has been said that it is lit. */
export function shout(cue: Shout, id: string, near: number, pan: number, line?: number) {
  const v = level(), t = now(), own = dwarf(id), lines = own?.lines[cue], rank = URGENT[cue]; if (!own || !lines || !v || useGame.getState().phase !== 'run' || t - (shouted[cue] ?? -99) < (cue === 'leap' ? 9 : 5) || t < dwarfBusy && rank <= dwarfRank) return;
  const [n, k] = next(`${own.file}-${cue}`, lines.length), i = line ?? n, late = cue === 'back' && dwarfRank === URGENT.fuse ? Math.max(0, dwarfBusy - .4 - t) : cue === 'boom' ? 1.3 : cue === 'kill' ? .7 : 0; // he waits to see it
  const start = () => {
    if (useGame.getState().phase !== 'run') return; const request = ++dwarfRequest;
    void speak(`${own.file}-${cue}-${i + 1}-${k + 1}`, v * Math.max(.35, near) * (now() < busy ? .6 : 1), pan).then(p => {
      if (!p) return; if (request !== dwarfRequest) return p.stop();
      gag?.(); gag = p.stop; dwarfBusy = now() + p.secs + .5; if (now() >= busy || rank >= URGENT.fuse) show(`${own.name}: ${lines[i]}`, p.secs);
    });
  };
  shouted[cue] = t; dwarfBusy = t + late + 2.2; dwarfRank = rank; clearTimeout(drawn); if (late) drawn = setTimeout(start, late * 1000); else start();
}
/** Called for every event as playback passes it during a siege, not in replays. */
export function heard(e: SimEvent, b: Parameters<typeof cueOf>[1]) {
  const g = useGame.getState(); if (g.phase !== 'run') return;
  if (e.type === 'noway') return answer('no', g.sel);
  const long = modeOf(g.sid) === 'long', c = cueOf(e, b, long), live = g.phase === 'run'; // nobody boasts again in a replay
  if (long && live && e.type === 'wave' && g.ledger) { const L = g.ledger, n = leader(L)?.n; taunt(onTheRoad(L, L.wave, led !== undefined && led !== n ? led : undefined)); led = n; }
  if (long && live && e.type === 'lose' && g.ledger) closing(() => { const L = useGame.getState().ledger; return L && after(L, { wave: L.wave, held: false }); });
  if (c) call(c, e.crossing);
  if (modeOf(g.sid) === 'survival' && (e.type === 'win' || e.type === 'lose')) survived();
}

// ---- the enemy commander ----
let chiefBusy = 0, chiefRequest = 0, chiefStop: (() => void) | null = null, chiefTimer: ReturnType<typeof setTimeout> | undefined, waiting: 'wave' | 'big' | null = null;
/** Who led the raid that is under way, and how many waves were behind it. */
let led: number | undefined, fought = 0;
export function hushChief() {
  chiefRequest++; clearTimeout(chiefTimer); chiefStop?.(); chiefStop = null; chiefBusy = 0; waiting = null;
  if (useGame.getState().taunt) useGame.setState({ taunt: null });
}
/** Their portrait and words come up, and they are heard if voices are on. */
export function taunt(t: Taunt | null) {
  hushChief(); if (!t) return;
  const request = chiefRequest, v = level(), read = 1.6 + t.text.length * .055;
  const done = (secs: number) => { chiefTimer = setTimeout(() => { const c = waiting; hushChief(); if (c && useGame.getState().phase === 'run') call(c); }, secs * 1000); };
  useGame.setState({ taunt: t }); chiefBusy = now() + read; done(read); if (!v) return;
  void speak(t.file, v).then(p => {
    if (!p) return; if (request !== chiefRequest) return p.stop();
    clearTimeout(chiefTimer); chiefStop = p.stop; chiefBusy = now() + p.secs + .3; done(p.secs + .8);
  });
}
/** The last word, once the captain is done and it is known what there is to say. */
function closing(what: () => Taunt | null | undefined, tries = 150) {
  hushChief(); const request = chiefRequest;
  const look = (left: number) => { chiefTimer = setTimeout(() => {
    if (request !== chiefRequest || !left) return;
    const t = now() < busy ? undefined : what(); if (t === undefined) look(left - 1); else taunt(t);
  }, 400); };
  look(tries);
}
function survived() {
  if (fought === Infinity) return; // said already: this is a replay
  closing(() => {
    const { sv, rec } = useGame.getState(); if (!sv) return null;
    if (sv.history.length <= fought) return undefined; // the dust has not settled yet
    const trolls = rec?.events.filter(e => e.type === 'down' && /^(troll|infernalGolem|pitLord)-/.test(e.id)).length, t = afterWave(sv, { trolls, led }), wave = sv.history.at(-1)!.wave;
    fought = Infinity;
    if (t) useGame.setState({ remark: { wave, seed: sv.seed, taunt: t } });
    return t;
  });
}
useGame.subscribe((g, p) => {
  if (g.screen !== p.screen && g.screen !== 'play') { hushChief(); led = undefined; return; }
  if (g.phase !== 'run' || p.phase === 'run' || !g.rec) return;
  led = undefined; hushChief();
  if (modeOf(g.sid) !== 'survival' || !g.sv) return;
  led = leader(g.sv)?.n; fought = g.sv.history.length; taunt(beforeWave(g.sv));
});
