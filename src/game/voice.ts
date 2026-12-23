// Spoken lines. A captain calls out what matters in a siege, soldiers answer when picked or sent.
// Recordings live in public/voice as c-<cue>-<line>-<take>.mp3 and s<voice>-<cue>-<line>-<take>.mp3, two takes of each.
import type { BodyMeta, Command, SimEvent } from '../sim/tune.ts';
import { fellShort } from '../sim/goals.ts';
import { speak } from './sound.ts';
import { modeOf, useGame } from './store.ts';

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
type Reply = keyof typeof SOLDIER;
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
let captainRequest = 0, soldierRequest = 0, raiderRequest = 0, quell: (() => void) | null = null;
export function clearSpeech() {
  captainRequest++; soldierRequest++; raiderRequest++;
  clearTimeout(said);
  stop?.(); hush?.(); quell?.();
  stop = hush = quell = null;
  busy = busyRank = soldierBusy = 0;
  if (useGame.getState().said) useGame.setState({ said: null });
}
useGame.subscribe((g, before) => {
  if (g.rec !== before.rec || g.phase !== before.phase || g.screen !== before.screen) {
    clearSpeech();
    if (g.rec !== before.rec) for (const cue of Object.keys(last) as Cue[]) delete last[cue];
  }
});

export function call(c: Cue, crossing = false) {
  const v = level(), t = now(), r = rank(c); if (!v) return;
  if (t - (last[c] ?? -99) < (QUIET[c] ?? 25)) return;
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
/** A soldier answers. Each soldier keeps the same one of three voices. Being sent somewhere cuts in over being picked. */
export function answer(a: Reply, id: string | null) {
  const v = level(), t = now(), first = a === 'yes' || a === 'ready'; if (!v || (first && t < soldierBusy) || t < busy - 1) return; if (!first) hush?.();
  let h = 0; for (const ch of id ?? '') h = (h * 31 + ch.charCodeAt(0)) | 0;
  const request = ++soldierRequest;
  const who = (Math.abs(h) % 3) + 1, [i, k] = next(a, SOLDIER[a].length); soldierBusy = t + 1.5;
  void speak(`s${who}-${a}-${i + 1}-${k + 1}`, v * 0.8).then(p => {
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
/** Called for every event as playback passes it during a siege, not in replays. */
export function heard(e: SimEvent, b: Parameters<typeof cueOf>[1]) {
  const g = useGame.getState(); if (g.phase !== 'run') return;
  if (e.type === 'noway') return answer('no', g.sel);
  const c = cueOf(e, b, modeOf(g.sid) === 'long'); if (c) call(c, e.crossing);
}
