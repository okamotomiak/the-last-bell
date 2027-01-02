import { specialize, readCareer } from '../sim/veterans.ts';
import { outfit } from '../sim/survival.ts';
import { graphics, isPreset, lower, readFine, type Graphics, type Preset } from './graphics.ts';
import { scoreKey, type Army } from '../sim/armies.ts';
import { earned } from './feats.ts';
import { chapter } from '../sim/campaign.ts';
import { cardType, skipAll } from './campaign/lessons.ts';
import { JOURNEY_KEY, campaignYard, firstJourney, readJourney, reached, victory, type Journey } from './campaign/journey.ts';
import { create } from 'zustand';
import { CHALLENGES, SCENARIOS } from '../sim/scenarios.ts';
import { SPEC, cost, stoneUnits, isStone, label, pairKey, fasteningKey, runError, used, type Blueprint, type Box, type FastenKind, type Scenario, type V3 } from '../sim/model.ts';
import { SETTLE, HZ, timeOf, ropeKey, type Command, type RopeEdit } from '../sim/tune.ts';
import { dialsToOptions } from '../sim/simulator.ts';
import type { Taunt } from './taunts.ts';
import type { Call } from '../sim/saddle.ts';
import type { SurvivalMap } from '../sim/survivalMaps.ts';
import type { LongMap } from '../sim/longMaps.ts';
import { applyResult, award, bespeak, fundTrap, buy, newSurvival, parseSurvival, heal, rebuild, planRebuild, type BrushSelection, repair, salvage, survivalScenario, type Difficulty, type SurvivalState } from '../sim/survival.ts';
import { LONG, buildLock, longScenario, newVillage, priceOf, readLong, practiced, rewound, short, type Ledger, type Level, type Village } from '../sim/village.ts';
import type { FromWorker, ToWorker } from '../sim/worker.ts';
import { WALL, seat, type Tool, type Wall } from './editing.ts';
import { playKey, playOf } from './playLog.ts';
import { lineOf, type Line } from './attempts.ts';
import { addBuilt, ammoSpentAt, better, newRecording, readable, rootId, tally, type Recording } from './recording.ts';
import { LIMIT, RETIRED, SIEGE0, bareSiege, locationName, type Location, fit, readDesign, readSiege, shapeRocks, moveTo, siegeScenario, type Siege } from './siege.ts';
import { forget, forgetAll, load, save, storage } from './storage.ts';
import { linked, unpack } from './share.ts';
import { spares } from './editing.ts';
import { readOwn, type Own } from './keys.ts';
import type { Clip } from './view/director.ts';
import { arrivals } from './arrivals.ts';
import { dialWords, isFoe, firstBreak, whyFell } from './story.ts';

export type Phase = 'build' | 'run' | 'review';
export type Screen = 'campaign' | 'title' | 'challenges' | 'survival' | 'long' | 'guide' | 'play';
export type Mode = 'challenge' | 'survival' | 'long' | 'sandbox' | 'simulator';
export type Slot = 'a' | 'b';
export type Cam = 'free' | 'follow' | 'eyes' | 'movie';
/** Who really has the camera right now. */
export const camOf = (g: Pick<State, 'cam' | 'cinema' | 'screen' | 'phase' | 'rec' | 'leaving' | 'ending'>): Cam => g.cinema || g.screen !== 'play' || g.phase === 'build' || g.leaving || g.ending || !g.rec?.frames.length ? 'free' : g.cam;
export type { Tool };
export const modeOf = (sid: string): Mode => (sid === 'survival' || sid === 'long' || sid === 'sandbox' || sid === 'simulator' ? sid : 'challenge');
export const FIXED = 'The castle is already built. Place traps and soldiers.';
/** Playback position. Mutated every frame, so it lives outside React state. */
export const player = { cursor: 0, focus: null as V3 | { id: string; slot: number } | null, jumped: 0, /** where soldiers were last sent, and what came of it */ sent: null as { p: V3; ok: boolean | null; text: string; at: number; /** to attack this one */ foe?: string } | null };
export const perf = { simMs: 0, simTicks: 0, worst: 0 };

/** What undo brings back. */
interface Snap { bp: Blueprint; sv: SurvivalState | null; siege: Siege }
export interface Long { village: Village; blueprint: Blueprint }
export interface Draft { name: string; at: number; bp: Blueprint; siege?: Siege }
/** One finished run in the history, kept after the recording itself is gone. */
export interface Done { stars: number; cost: number; v: number }
export interface Lab { rec: Recording; dials: Record<string, number> }
const ORDERS0 = { target: null as string | null, stance: 'hold' as 'hold' | 'back', sally: false, fire: false, holdFire: false, open: [] as string[] };
const PREFS = ['sound', 'music', 'voice', 'shake', 'overlay', 'quality', 'fine', 'auto', 'calm', 'big', 'snap', 'reducedFX', 'gore', 'own', 'single', 'lessons', 'minimap', 'edge', 'pauseOnBell'] as const;

export interface State {
  screen: Screen;
  journey: Journey;
  arrival: boolean;
  checkpoint: (changes:Partial<Journey>)=>void;
  /** page the field guide is open at */
  guide: string;
  phase: Phase;
  sid: string;
  bp: Blueprint;
  past: Snap[];
  future: Snap[];
  tool: Tool;
  yaw: number;
  /** slant of the next brace or arch stone in degrees, null for the usual one */
  roll: number | null;
  lift: number;
  fastenWith: FastenKind;
  /** sizes for the stone wall and timber wall tools */
  wall: Wall;
  sel: string | null;
  /** soldiers selected together. Counts only while `sel` is one of them, see squad.ts */
  squad: string[];
  /** the next presses add to the selection, for fingers that have no Shift */
  adding: boolean;
  rec: Recording | null;
  best: Recording | null;
  /** recordings that can be watched again, oldest first */
  runs: Recording[];
  /** the siege the player last came back from, also when they left before its aftermath was over */
  last: Recording | null;
  log: Line[];
  playing: boolean;
  speed: number;
  siege: Siege;
  dials: Record<string, number>;
  slot: Slot;
  lab: Record<Slot, Lab | null>;
  sv: SurvivalState | null;
  /** the Long Siege as it was last saved */
  long: Long | null;
  /** stores, people and ideas of the Long Siege right now */
  ledger: Ledger | null;
  longBests: Partial<Record<string, { minutes: number; wave: number }>>;
  /** goes up when something is built or untied while the siege runs */
  rev: number;
  /** the ideas are open */
  ideas: boolean;
  /** a siege nobody can win any more runs fast until something happens */
  skipping: boolean;
  /** running fast until this tick, where the next raiders arrive */
  rush: number | null;
  /** the player asked to watch this one at its own pace */
  patient: boolean;
  /** pieces line up with the grid and with each other */
  snap: boolean;
  /** survival: an ending to show once the wave has been watched */
  ending: 'won' | 'lost' | null;
  /** survival: this wave was left half way. The castle stays as it was until the wave is fought. */
  locked: boolean;
  /** survival: the player wants to leave a running wave and has to confirm */
  leaving: 'build' | 'title' | null;
  waveFault: string | null;
  recoverWave: (retry: boolean) => void;
  bests: Partial<Record<string, { score: number; wave: number }>>;
  progress: Record<string, Done>;
  drafts: Draft[];
  note: string;
  orders: typeof ORDERS0;
  /** the next tap on a raider or an engine becomes the focus target */
  aiming: boolean;
  /** the next click sends the selected soldiers, and they fight whoever they meet on the way */
  charging: boolean;
  /** the next press says where the demolitionist sets his barrel down */ placing: boolean;
  shake: boolean;
  sound: boolean;
  music: number;
  /** captain and soldiers, 0..100 */
  voice: number;
  /** What the enemy commander is saying, and the last thing one said after a wave of Survival. */
  taunt: Taunt | null;
  remark: { wave: number; seed: number; taunt: Taunt } | null;
  /** the line being spoken, shown as text */
  said: string | null;
  overlay: boolean;
  raidPaths: boolean;
  side: boolean;
  /** how many floors of the castle are shown over the ground, or null for all of it. See floors.ts */
  up: number | null;
  /** counts up to bring the camera back to the whole yard */
  home: number;
  calm: boolean;
  big: boolean;
  /** keys the player changed, and whether keys that print one character work at all */
  own: Own;
  /** the map of the yard in a battle, and moving the view with the mouse at the edge of the window */
  minimap: boolean; edge: boolean; pauseOnBell: boolean;
  single: boolean;
  reducedFX: boolean;
  /** blood on wounds and on the ground, limbs that come off */
  gore: boolean;
  /** replay: fade everything the selection never touched */
  isolate: boolean;
  /** replay: the camera flies around the biggest collapse */
  cinema: boolean;
  /** who has the camera: the player, or the game behind a soldier, behind their eyes or filming the battle. Ask camOf, which knows when it cannot. */
  cam: Cam;
  /** who the camera follows */
  star: string | null;
  /** the highlights being shown, or null */
  reel: Clip[] | null;
  /** the graphics preset the player chose, what they set differently one by one, and whether the game may go lower by itself */
  quality: Preset; fine: Partial<Graphics>; auto: boolean;
  /** how many presets the game has given up on this visit. Not stored. */
  drop: number;
  /** touch: a ghost is waiting for Place, Turn or Cancel. See view/editor.tsx */
  pending: boolean;
  /** what the piece in hand would stand on, and how high */
  stand: string;
  /** the side panel is open */
  panel: boolean;
  dialog: 'settings' | 'players' | 'drafts' | 'help' | 'keys' | 'plans' | null;
  /** show the steps that teach something new at each campaign stop */
  lessons: boolean;
  /** steps that were done or skipped, see campaign/lessons.ts */
  taught: string[];
  /** small things done since the yard was opened that leave no other trace */
  did: string[];
  /** a yard was opened on this device before, so there is something to continue */
  played: boolean;
  seen: string[];
  news: string | null;
  hint: { text: string; pos: V3; right: boolean } | null;
  toast: string | null;
  storageOk: boolean;
  loaded: boolean;
  /** the yard being prepared behind the cover, or null */
  entering: string | null;
  /** the yard behind the title, for whoever goes to one next: not begun, being got ready, or complete */
  behind: 'none' | 'begun' | 'done';
  tag: ReturnType<typeof import('./preview.ts').preview>;
  set: (p: Partial<State>) => void;
  pref: (p: Partial<Pick<State, (typeof PREFS)[number]>>) => void;
  scenario: () => Scenario;
  boot: () => Promise<void>;
  /** edits with the same tag in a row count as one step for undo */
  edit: (f: (b: Blueprint) => Blueprint, tag?: string) => void;
  undo: () => void;
  redo: () => void;
  open: (id: string, show?: boolean) => Promise<void>;
  start: () => void;
  build: () => void;
  leave: (to: 'build' | 'title') => void;
  /** Not leaving after all: the siege goes on only if it was going. */
  stay: () => void;
  resume: boolean;
  review: () => void;
  watch: (r: Recording) => void;
  say: (m: string) => void;
  /** says what something is, the first time only */
  meet: (id: string) => void;
  /** ticks off steps of a campaign stop, for good */
  learn: (keys: string[]) => void;
  /** every step and every card shows again */
  relearn: () => void;
  done: (what: 'look' | 'pause' | 'jump') => void;
  setLocation: (location: Location) => Promise<void>;
  setSiege: (p: Partial<Siege>) => void;
  /** while the player shapes the ground: the siege as it was, and which rock is picked */
  ground: { was: Siege; pick: number | null } | null;
  /** Starts shaping the ground from the current shape. Sandbox and Simulator, while building. */
  editGround: () => void;
  /** Live change while shaping: no refit, no undo step. */
  setRocks: (rocks: Box[], pick?: number | null) => void;
  /** Keeps the new ground: refits the castle once, one undo step. */
  groundDone: () => void;
  /** Puts the ground back as it was. */
  groundCancel: () => void;
  begin: (d: Difficulty, army?: Army, merciless?: boolean, map?: SurvivalMap) => void;
  beginLong: (d: Level, army?: Army, merciless?: boolean, map?: LongMap) => void;
  /** the castle that met the first wave of the latest siege, to try again with */
  early: { survival: SurvivalState | null; long: Long | null };
  /** the same for the wave that came last */
  brink: { survival: SurvivalState | null; long: Long | null };
  /** Starts the lost siege over at wave 1 with that castle, its people and its stores. As practice, at the wave that was lost, and then it never counts as a best. */
  retry: (mode: 'survival' | 'long', practice?: boolean) => void;
  equip: (id:string) => void;
  promote: (id:string,path:number) => void;
  bespeak: (who: Call) => void;
  mend: (id?: string) => void;
  heal: (id?: string) => void;
  clear: (id?: string) => void;
  /** clears the rubble, mends and puts back what the last wave broke */
  restore: (choice?: BrushSelection) => void;
  resetTrap: (id:string)=>void;
  keepDraft: (i: number, name: string) => void;
  openDraft: (i: number) => void;
  setDrafts: (d: Draft[]) => void;
  /** Empties a sandbox map of everything on it, on both sides. */
  clearMap: () => void;
  /** `shared` came in a link: the yard always opens, and the castle that stood there is kept as a draft */
  importJson: (text: string, shared?: boolean) => Promise<void>;
  filming: boolean;
  /** how much of that film is done, 0 to 1 */
  filmed: number;
  wipe: () => Promise<void>;
}
let worker: Worker | null = null,
  runId = 0,
  opening = 0,
  toastT: ReturnType<typeof setTimeout>;
const send = (m: ToWorker) => worker?.postMessage(m);
/** Gives an order to the running siege. */
export function order(cmd: Command) {
  const s = useGame.getState(), o = { ...s.orders }; if (s.phase !== 'run' || s.rec?.result) return false;
  send({ t: 'command', run: runId, cmd }); told++;
  if (cmd.type === 'target') o.target = cmd.id; else if (cmd.type === 'stance') o.stance = cmd.stance; else if (cmd.type === 'sally') o.sally = cmd.on; else if (cmd.type === 'fire' || cmd.type === 'holdFire') o[cmd.type] = cmd.on;
  else if (cmd.type === 'gate') { const all = cmd.id ? [cmd.id] : s.bp.pieces.filter(p => p.kind === 'gate' || p.kind === 'bridge' || (p.gear?.kind==='slide'&&p.gear.follow)).map(p => p.id); o.open = cmd.open ? [...new Set([...o.open, ...all])] : o.open.filter(i => !all.includes(i)); }
  s.set({ orders: o, ...(cmd.type === 'target' ? { aiming: false } : {}) }); return true;
}
/** True while the yard can be built in: before a siege, and all the way through a long one. */
/** Seconds on the clock people see. A siege carried on from a save starts counting where it stopped. */
export const clockAt = (tick: number) => timeOf(tick) + (useGame.getState().rec?.scenario.village?.time ?? 0);
export const open4work = (s: Pick<State, 'phase' | 'sid' | 'rec'>) => s.phase === 'build' || (s.phase === 'run' && modeOf(s.sid) === 'long' && !s.rec?.result);
/** Writes a running long siege down now instead of at the next ten seconds. */
export const saveNow = () => { const s = useGame.getState(); if (modeOf(s.sid) === 'long' && (aside.rec ? !aside.rec.result : s.phase === 'run' && !s.rec?.result)) send({ t: 'save' }); };
/** Orders sent in the Long Siege, so an older picture of the yard never undoes what was just built. */
let told = 0, incoming: Recording | null = null, built: { ids: string[]; at: number; rope?: RopeEdit }[] = [];
let ropePending = false;
const wholeYard = (b: Blueprint): Blueprint => ({ ...b, units: b.units.filter(u => u.kind !== 'villager') });
/** The Long Siege: a change of the plan becomes an order, and shows at once. */
function raiseIt(s: State, bp: Blueprint) {
  if (ropePending) return s.say('Wait for the last rope edit');
  const was = new Map(s.bp.pieces.map(p => [p.id, p])), now = new Set(bp.pieces.map(p => p.id)), men = new Set(s.bp.units.map(u => u.id)), still = new Set(bp.units.map(u => u.id)), pieces = bp.pieces.filter(p => !was.has(p.id)), units = bp.units.filter(u => !men.has(u.id)), L = s.ledger; if (!L || s.rec?.result) return;
  const gone = pieces.length || units.length ? [] : [...s.bp.pieces.filter(p => !now.has(p.id)), ...s.bp.units.filter(u => !still.has(u.id))].map(x => x.id), had = new Map(s.bp.fastenings.map(f => [fasteningKey(f), f])), has = new Set(bp.fastenings.map(fasteningKey)), ties = bp.fastenings.filter(f => had.get(fasteningKey(f))?.kind !== f.kind);
  if (pieces.length || units.length) {
    const lock = buildLock({ pieces, fastenings: ties }, L.known); if (lock) return s.say(lock.name + " has to be worked out first");
    const price = priceOf({ pieces, units, fastenings: ties }), lack = short(L.stock, price); if (lack) return s.say(`Not enough ${lack}`); if (units.length > L.villagers - (L.hiding ? L.villagers : 0)) return s.say(L.hiding ? 'The villagers are hiding. Wait until the yard is safe.' : 'No villager is left to take up arms');
    if (!order({ type: 'build', pieces, units, fastenings: ties })) return; built.push({ ids: [...pieces, ...units].map(x => x.id), at: player.cursor }); for (const x of [...pieces, ...units]) used[x.kind] = Math.max(used[x.kind] ?? 0, +x.id.split('-')[1]);
    const stock = { ...L.stock }; for (const k of ['wood', 'stone', 'food'] as const) stock[k] -= price[k] ?? 0; return s.set({ bp, ledger: { ...L, stock } });
  }
  if (gone.length) { for (const id of gone) order({ type: 'sell', id }); return s.set({ bp }); }
  const changed = bp.fastenings.filter(f => {
    const old = had.get(fasteningKey(f));
    return (f.cable || (f.kind === 'rope' && old?.kind === 'rope')) && ropeKey(f) !== ropeKey(old);
  });
  const removed = s.bp.fastenings.filter(f => !has.has(fasteningKey(f)));
  if (changed.length || removed.some(f => f.cable)) {
    if (s.phase !== 'run' || s.playing) return s.say('Pause to edit ropes');
    if (changed.length + removed.length !== 1 || ties.some(f => !f.cable)) return s.say('Edit one rope at a time');
    const after = changed[0] ?? null, before = after ? had.get(fasteningKey(after)) ?? null : removed[0];
    // The worker owns the live physics pose. Only its reply can confirm this edit.
    ropePending = order({ type: 'editRope', at: Math.max(1, asked), before, after });
    return;
  }
  for (const f of ties) order({ type: 'tie', a: f.a, b: f.b, kind: f.kind }); for (const [k, f] of had) if (!has.has(k)) order({ type: 'tie', a: f.a, b: f.b, kind: null }); s.set({ bp });
}
const LOCKED = 'The raiders are already on the road. Fight this wave first.';
let asked = 0, bellStop: number | null = null;
/** Only live worker batches arm this pause. Replays and rewinds never re-arm it. */
export function pauseAtBell() {
  if (bellStop === null || player.cursor < bellStop) return;
  bellStop = null;
  const g = useGame.getState();
  if (!g.pauseOnBell || !g.playing || g.phase !== 'run') return;
  g.set({ playing: false, rush: null, skipping: false });
  g.say('Paused · A raider is ringing the bell');
}
export const advance = (to: number) => {
  const t = Math.ceil(to);
  if (t > asked && bellStop === null) {
    asked = t;
    send({ t: 'advance', run: runId, to: t, from: player.cursor, pauseOnBell: useGame.getState().pauseOnBell });
  }
};
/** When the player came into the yard and when the battle began, by their own clock. Only the play log reads it. */
const clock = { yard: Date.now(), battle: Date.now(), key: '' };
const CLOSED = 'The game was closed';
/** Keeps what there is to learn from a battle, see playLog.ts. Nothing may go wrong in the game because of it. It is written when the battle begins, and again over that, so that closing the game leaves something too. */
function note(r: Recording, more: { after?: SurvivalState; left?: string; tally?: Line['tally'] }) {
  if (has('bench')) return;
  try {
    const s = useGame.getState(), m = modeOf(s.sid), L = m === 'long' ? s.ledger : null, now = new Date();
    keep(clock.key, playOf(r, { now, build: process.env.BELL_BUILD || 'unknown', mode: m, level: L?.level, army: L?.army, map: L?.map ?? (m === 'sandbox' || m === 'simulator' ? s.siege.location : undefined), merciless: L?.merciless, practice: L?.practice, wave: L?.wave, yard: (clock.battle - clock.yard) / 1000, battle: (now.getTime() - clock.battle) / 1000, before: m === 'survival' ? s.sv : null, ...more }));
  } catch (e) { console.error('This battle is not in the play log', e); }
  if (more.left !== CLOSED) clock.yard = Date.now();
}
/** The game goes out of sight, perhaps for good. */
export const noteOpen = () => { const s = useGame.getState(); if (s.phase === 'run' && s.rec && !s.rec.ended) note(s.rec, { left: CLOSED }); };
const keep = (k: string, v: unknown) => void save(k, v).then(() => { if (storage.usable !== useGame.getState().storageOk) useGame.setState({ storageOk: storage.usable }); });
/** The same scenario object as last time unless something in it changed, so the yard is not rebuilt for nothing. */
let memo: { key: string; sc: Scenario } | null = null;
const steady = (sc: Scenario) => { const key = JSON.stringify({ ...sc, starter: 0 }); if (memo?.key === key) return memo.sc; memo = { key, sc }; return sc; };
/** Rubble, wear and lost decks can leave people standing on air after a wave. */
const settle = (sv: SurvivalState): SurvivalState => ({ ...sv, blueprint: seat(sv.blueprint, survivalScenario(sv)) });
/** Reads a saved siege. One damaged piece must not cost the whole siege. */
export function readSurvival(raw: unknown): SurvivalState | null {
  try { return parseSurvival(raw); } catch { /* try again with whatever still fits */ }
  try {
    const s: SurvivalState = typeof raw === 'string' ? JSON.parse(raw) : raw as SurvivalState;
    const bp = s.blueprint, ties = Array.isArray(bp.fastenings) ? bp.fastenings : [];
    // A trigger can still name a snapped cable awaiting repairs. Include
    // those cables for validation, then put them back on the repair list.
    const active = new Set(ties.map(f => f?.id));
    const loose = Array.isArray(s.loose) ? s.loose.filter(f => f && !active.has(f.id)) : [];
    const fitted = fit({ ...bp, fastenings: [...ties, ...loose] }, survivalScenario(s));
    const ids = new Set(fitted.pieces.map(p => p.id));
    const carried = Array.isArray(s.carried) ? [...new Set(s.carried.filter(id => ids.has(id)))] : [];
    return parseSurvival({
      ...s, carried, loose: fitted.fastenings.filter(f => !active.has(f.id)),
      blueprint: { ...fitted, fastenings: fitted.fastenings.filter(f => active.has(f.id)), rubble: bp.rubble },
    });
  } catch { return null; }
}

/** Finger first device. */
export const coarse = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
/** Too short or too narrow for panels that stay open. */
export const small = () => typeof innerWidth !== 'undefined' && (innerHeight < 560 || innerWidth < 700);
const has = (flag: string) => typeof location !== 'undefined' && new URLSearchParams(location.search).has(flag);
/** Resolves once the browser has shown what was last set. A hidden tab draws nothing, so it does not wait for ever. */
export const painted = () => new Promise<void>(r => { if (typeof requestAnimationFrame === 'undefined') return r(); setTimeout(r, 400); requestAnimationFrame(() => requestAnimationFrame(() => r())); });
// Keep the original key for existing Sandbox saves. A location owns the
// defensive build, while its opposing army is shared across the three maps.
const yardKey = (sid: string, siege: Siege) =>
  (sid === 'sandbox' || sid === 'simulator') && siege.location && siege.location !== 'yard'
    ? `bp:${sid}:${siege.location}` : `bp:${sid}`;

const EARLY = { survival: 'survival:first', long: 'long:first' } as const, BRINK = { survival: 'survival:wave', long: 'long:wave' } as const;
export const useGame = create<State>((set, get) => {
  /** Puts a siege in place of the last one and goes to it. */
  const enter = async (sv: SurvivalState) => { await save('survival', sv); await forget('survival:run'); await forget('log:survival'); await forget('last:survival'); await get().open('survival'); if (!storage.usable) set({ sid: 'survival', sv, bp: sv.blueprint, rec: null, ending: null, screen: 'play', phase: 'build' }); };
  const enterLong = async (long: Long) => { send({ t: 'stop' }); runId++; set({ long }); await save('long', long); await forget('log:long'); await get().open('long'); if (!storage.usable && get().phase !== 'run') { set({ sid: 'long', long, bp: wholeYard(long.blueprint), rec: null, ending: null, screen: 'play', phase: 'build', tool: 'select', sel: null }); get().start(); } };
  const snap = (): Snap => ({ bp: get().bp, sv: get().sv, siege: get().siege });
  const store = () => { const s = get(); if (modeOf(s.sid) === 'survival') keep('survival', s.sv); else keep(yardKey(s.sid, s.siege), s.bp); };
  let row = '';
  const remember = (p: Partial<State>, tag = '') => { const more = tag && tag === row && get().past.length; row = tag; set({ ...p, past: more ? get().past : [...get().past.slice(-99), snap()], future: [] }); store(); };
  const restore = (to: Snap, p: Partial<State>) => { row = ''; const gone = to.siege !== get().siege; set({ ...to, ...p, sel: null }); store(); if (gone) keep(`siege:${get().sid}`, to.siege); };
  // A second mount can start while the first is still opening a shared yard.
  let starting: Promise<void> | undefined;
  return {
    journey:firstJourney(), arrival:false,
    checkpoint: changes=>{const journey={...get().journey,...(changes.page!==undefined?{line:0}:{}),...changes};set({journey});keep(JOURNEY_KEY,journey)},
    screen: 'title', phase: 'build', sid: 'timber', bp: SCENARIOS.timber.starter, past: [], future: [], tool: 'select', yaw: 0, roll: null, lift: 0, fastenWith: 'rope', wall: WALL, sel: null, squad: [], adding: false,
    rec: null, best: null, runs: [], last: null, log: [], playing: true, speed: 1, siege: SIEGE0, ground: null, dials: {}, slot: 'a', lab: { a: null, b: null }, sv: null, long: null, early: { survival: null, long: null }, brink: { survival: null, long: null }, ledger: null, longBests: {}, rev: 0, ideas: false, ending: null, skipping: false, rush: null, patient: false, snap: true, locked: false, leaving: null, waveFault: null, resume: true, bests: {}, progress: {}, drafts: [], note: '',
    orders: ORDERS0, aiming: false, charging: false, placing: false, up: null, shake: true, sound: true, music: 35, voice: 80, said: null, taunt: null, remark: null, overlay: false, raidPaths: false, side: false, home: 0, calm: false, big: false, reducedFX: false, gore: true, own: {}, single: true, minimap: true, edge: false, pauseOnBell: false, stand: '', guide: '', isolate: false, cinema: false, cam: 'free', star: null, reel: null,
    behind: 'none', quality: coarse() && Math.min(innerWidth, innerHeight) < 700 ? 'low' : 'high', fine: {}, auto: true, drop: 0, pending: false, panel: !small(), dialog: null, lessons: true, taught: [], did: [], played: false, seen: [], news: null, hint: null, toast: null, storageOk: true, loaded: false, entering: null, filming: false, filmed: 0, tag: null,
    set: p => set(p),
    pref: p => { set(p); keep('prefs', Object.fromEntries(PREFS.map(k => [k, get()[k]]))); },
    scenario: () => {
      const s = get(), m = modeOf(s.sid); if (chapter(s.sid)) return campaignYard(s.sid,s.journey); if (m === 'challenge') return SCENARIOS[s.sid]; if (m === 'survival') return s.sv ? steady(survivalScenario(s.sv)) : SCENARIOS.timber; if (m === 'long') return s.rec?.scenario ?? (s.long ? longScenario(s.long.village) : LONG);
      const x = m === 'simulator' ? { ...s.siege, weather: labWeather(s.dials, s.siege) } : s.siege; return steady(siegeScenario(x, s.bp.pieces.filter(p => p.kind === 'ballista').map(p => p.id)));
    },
    boot: () => starting ??= (async () => {
      const [sid, prefs, taught, seen, bests, done, bell, longBests, campaign, survival, long, survivalWave, longWave] = await Promise.all([load<string>('sid'), load<object>('prefs'), load<string[]>('taught'), load<string[]>('seen'), load<State['bests']>('bests'), load<State['progress']>('progress'), load<Blueprint>('bp:bell'), load<State['longBests']>('longBests'),load(JOURNEY_KEY), load<SurvivalState>(EARLY.survival), load<Long>(EARLY.long), load<SurvivalState>(BRINK.survival), load<Long>(BRINK.long)]);
      const progress: State['progress'] = done && typeof done === 'object' ? done : {};
      if (!done) { for (const id of CHALLENGES) { const r = await load<Recording>(`best:${id}`); if (r?.result?.won) progress[id] = { stars: r.result.stars, cost: cost(r.blueprint), v: r.scenario?.version ?? 1 }; } if (Object.keys(progress).length) keep('progress', progress); }
      if (bell) try { // the old sixth yard is gone, its castle waits in the sandbox
        const d = readDesign(bell, SIEGE0), old = (await load<Draft[]>('drafts:sandbox')) ?? []; await save('drafts:sandbox', [...old, { name: RETIRED.bell, at: Date.now(), bp: d.bp }]); await forget('bp:bell');
      } catch { /* not readable, leave it alone */ }
      const journey=readJourney(campaign); set({ journey, early: { survival: survival?.blueprint ? survival : null, long: long?.village ? long : null }, brink: { survival: survivalWave?.blueprint ? survivalWave : null, long: longWave?.village ? longWave : null }, ...pick(prefs), seen: Array.isArray(seen) ? seen : [], bests: bests ?? {}, longBests: longBests ?? {}, progress, taught: Array.isArray(taught) ? taught : [], played: !!sid });
      const sure = sid && (!chapter(sid)||reached(journey,chapter(sid))) && (modeOf(sid) !== 'challenge' || Object.hasOwn(SCENARIOS, sid)) ? sid : 'timber';
      await get().open(sure, has('bench'));
      // Resolve a shared castle before mounting the 3D scene. Otherwise a fresh
      // visit first loads the whole title scene, then tears it down for the yard.
      const code = typeof location !== 'undefined' && linked();
      if (code) {
        try {
          history.replaceState(null, '', location.pathname + location.search);
          await get().importJson(await unpack(code), true);
        } catch { get().say('That link does not hold a castle. It may have been cut short.'); }
      }
      set({ storageOk: storage.usable, loaded: true }); if (!storage.usable) get().say('Your castles are not being saved. Export from the menu to keep one.');
    })().finally(() => { starting = undefined; }),
    edit: (f, tag) => {
      const s = get(), bp = f(s.bp); if (bp === s.bp) return; const m = modeOf(s.sid);
      if (m === 'long') return raiseIt(s, bp);
      if (m === 'survival') { if (!s.sv) return; if (s.locked) return s.say(LOCKED); const r = buy(s.sv, bp); if (typeof r === 'string') return s.say(r); return remember({ sv: r, bp: r.blueprint }, tag); }
      if (m !== 'challenge' && bp.pieces.length > LIMIT.pieces && bp.pieces.length > s.bp.pieces.length) return s.say(`The yard holds ${LIMIT.pieces} pieces at most`);
      if (!spares(s.bp, bp)) return s.say(FIXED);
      remember({ bp }, tag);
    },
    undo: () => {
      const s = get(), b = s.past.at(-1);
      if (s.ground || ropePending) return;
      if (modeOf(s.sid) === 'long') {
        const edit = built.at(-1)?.rope;
        if (edit) {
          if (s.playing) return s.say('Pause to undo a rope edit');
          if (edit.at !== Math.max(1, asked)) { built.pop(); return s.say('The siege moved on. Edit the rope again while paused.'); }
          ropePending = order({ ...edit, before: edit.after, after: edit.before, undo: true });
          return;
        }
        const l = built.pop();
        if (!l || player.cursor - l.at > 9.5 * HZ) { built = []; return s.say('Too late to take that back. Remove it for half its price.'); }
        for (const id of l.ids) order({ type: 'sell', id });
        return;
      }
      if (b && !s.locked) restore(b, { past: s.past.slice(0, -1), future: [snap(), ...s.future] });
    },
    redo: () => { const s = get(), b = s.future[0]; if (b && !s.locked && !s.ground) restore(b, { future: s.future.slice(1), past: [...s.past, snap()] }); },
    open: async (id, show = true) => {
      const n=chapter(id)
      if(n&&!reached(get().journey,n))return get().say('Finish the preceding mission first.')
      clock.yard = Date.now(); const mine = ++opening, m = modeOf(id), home = m === 'simulator' ? 'sandbox' : id; send({ t: 'stop' }); runId++;
      const [original, last, best, log, drafts, note, siege, box, dials] = await Promise.all([load<unknown>(m === 'survival' || m === 'long' ? id : `bp:${id}`), load<Recording>(`last:${id}`), load<Recording>(`best:${id}`), load<Line[]>(`log:${id}`), load<Draft[]>(`drafts:${id}`), load<string>(`note:${id}`), load<unknown>(`siege:${id}`), id === 'sandbox' ? load<unknown>('sandbox') : undefined, load<Record<string, number>>('dials')]);
      if (mine !== opening) return; const own = readSiege(siege ?? box);
      const castle = home === 'sandbox' && own.location;
      const raw = castle ? await load<unknown>(yardKey(id, own)) : original;
      if (mine !== opening) return;
      let bp = castle ? siegeScenario(own).starter : SCENARIOS[home]?.starter, sv: SurvivalState | null = null, long: Long | null = null, said: string | undefined, locked = false; for (const k in used) delete used[k];
      if (m === 'survival') { sv = raw ? readSurvival(raw) : null; if (!sv || sv.over) { set({ screen: show ? 'survival' : 'title', ...(show ? {} : { sid: 'timber', bp: SCENARIOS.timber.starter }) }); if (show) return; if (!sv) return; } bp = sv.blueprint; const at = await load<number>('survival:run'); if (at === sv.wave && !sv.over) { locked = true; said = `Wave ${sv.wave} starts over, with the castle you sent into it.`; } }
      else if (m === 'long') {
        try { long = raw ? readLong(raw) : null; } catch { said = 'The saved siege could not be read.'; }
        if (!long) { set({ screen: show ? 'long' : 'title', ...(show ? {} : { sid: 'timber', bp: SCENARIOS.timber.starter }) }); return; } bp = wholeYard(long.blueprint); Object.assign(used, long.village.used);
      } else if (raw) try { const d = readDesign(raw, own, get().journey); bp = d.bp; said = d.note; } catch { /* a damaged save falls back to the starter */ }
      const v = SCENARIOS[home]?.version ?? 1, ok = (r?: Recording) => (r && r.scenario?.version === v && readable(r) ? r : null), a = ok(last), b = ok(best);
      // building the yard holds the page for a moment, so a cover is on screen before it starts and until everything in it has arrived and been drawn
      const cover = show && get().loaded; if (cover) { set({ entering: m === 'survival' ? 'Survival' : m === 'long' ? 'The Long Siege' : m === 'simulator' ? 'Simulator' : SCENARIOS[home]?.name ?? '' }); await painted(); if (mine !== opening) return; void (async () => { await painted(); await painted(); await painted(); await arrivals.until(20000); if (mine === opening) set({ entering: null }); })(); }
      row = ''; set({ up: null, sid: id, bp, sv, long, wall:{...get().wall, plan:undefined, shape:undefined, swing:undefined, deadfall:undefined, postHeight:undefined}, arrival: !!n && show && get().screen === 'campaign' && get().journey.screen === 'before', ledger: null, ideas: false, locked, leaving: null, waveFault: null, siege: own, ground: null, dials: dials && typeof dials === 'object' ? dials : {}, past: [], future: [], phase: 'build', sel: null, tool: 'select', yaw: 0, roll: null, lift: 0, fastenWith: 'rope', rec: null, best: b, runs: [b, a].filter(r => r !== null), log: Array.isArray(log) ? log : [], drafts: Array.isArray(drafts) ? drafts : [], note: typeof note === 'string' ? note : '', side: false, cinema: false, isolate: false, ending: null, aiming: false, hint: null, news: null, did: [], last: null, tag: null, panel: !small(), screen: show ? 'play' : 'title', ...(show ? { played: true } : {}) });
      if(show&&n){
        const {journey,checkpoint}=get()
        checkpoint({stop:n,screen:'yard',page:0,begun:journey.begun.includes(n)?journey.begun:[...journey.begun,n]})
      }
      if (show) { keep('sid', id); if (said) get().say(said); if (long) { get().start(); if (long.village.time > 1) get().set({ playing: false }); } }
    },
    start: () => {
      const s = get(), long = modeOf(s.sid) === 'long' ? s.long : null, sc = long ? longScenario(long.village) : s.scenario(), err = long ? null : runError(s.bp, sc); if (s.phase !== 'build' || s.screen !== 'play') return; if (err) return s.say(err); if (s.sv?.over && modeOf(s.sid) === 'survival') return s.set({ screen: 'survival' });
      if (s.sv && modeOf(s.sid) === 'survival') { const { sv } = s; set({ brink: { ...s.brink, survival: sv }, ...(sv.wave === 1 && { early: { ...s.early, survival: sv } }) }); keep(BRINK.survival, sv); if (sv.wave === 1) keep(EARLY.survival, sv); }
      if (!worker) {
        worker = new Worker(new URL('../sim/worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = (e: MessageEvent<FromWorker>) => receive(e.data);
        worker.onerror = e => { if (e.currentTarget === worker) broken(e.message || 'The simulation stopped unexpectedly.'); };
      }
      const rec = newRecording(++runId, structuredClone(long?.blueprint ?? s.bp), sc), sim = modeOf(s.sid) === 'simulator'; if (sim) rec.rules = dialWords(s.dials); const other = s.lab[s.slot === 'a' ? 'b' : 'a'];
      clock.battle = Date.now(); clock.key = playKey(new Date()); asked = told = 0; bellStop = null; incoming = null; built = []; ropePending = false; player.cursor = 0; player.focus = null; player.jumped++; perf.simMs = perf.simTicks = perf.worst = 0;
      // the second run gets the orders of the first, so only the dials differ
      const options = sim ? { tune: dialsToOptions(s.dials).tune, script: other && other.rec.blueprint.pieces.length === s.bp.pieces.length ? other.rec.commands : undefined } : undefined;
      send({ t: 'start', run: runId, blueprint: rec.blueprint, scenario: sc, options, pauseOnBell: s.pauseOnBell }); if (modeOf(s.sid) === 'survival') keep('survival:run', s.sv!.wave);
      row = ''; set({ phase: 'run', arrival:false, skipping: false, rush: null, patient: false, rec, playing: true, speed: 1, tool: 'select', sel: null, tag: null, orders: ORDERS0, aiming: false, charging: false, placing: false, hint: null, news: null, locked: false }); noteOpen();
    },
    /** Back to the yard, or all the way to the title. A survival wave is never left by a slip of the finger. */
    recoverWave: retry => {
      if (!get().waveFault) return;
      get().build();
      set({ waveFault: null, locked: false });
      if (retry) get().start();
      else keep('survival:run', null);
    },
    stay: () => { const s = get(); if (s.waveFault) return s.recoverWave(false); if (s.leaving) set({ leaving: null, playing: s.resume }); },
    leave: to => { const s = get(); if (modeOf(s.sid) === 'survival' && s.phase === 'run' && !s.rec?.ended && s.leaving !== to) return set({ leaving: to, resume: s.leaving ? s.resume : s.playing, playing: false }); s.build(); if (to === 'title') set({ screen: 'title', sel: null, tool: 'select', toast: null }); },
    build: () => {
      player.focus = null;
      if (modeOf(get().sid) === 'long') { // saved on the way out, and there is no yard to go back to
        if (get().phase === 'run' && !get().rec?.result) send({ t: 'save' }); send({ t: 'stop' }); runId++; incoming = null; const l = get().long; return set({ phase: 'build', screen: l ? 'title' : 'long', rec: null, ledger: null, ideas: false, cinema: false, isolate: false, aiming: false, placing: false, hint: null, ending: null, playing: true, sel: null, tool: 'select' });
      }
      runId++; send({ t: 'stop' }); const s = get(), id = s.sel ? rootId(s.sel) : null, live = modeOf(s.sid) === 'survival', left = live && s.phase === 'run' && !s.rec?.ended; if (s.phase === 'run' && s.rec && !s.rec.ended && s.rec.frames.length) note(s.rec, { left: 'The player left' }); else if (s.phase === 'review') clock.yard = Date.now();
      if (live && s.sv?.over) return set({ screen: 'survival', phase: 'build', rec: null, cinema: false, isolate: false, sel: null, ending: null });
      set({ phase: 'build', locked: left, leaving: null, rec: null, last: s.rec?.result ? s.rec : s.last, cinema: false, isolate: false, aiming: false, placing: false, hint: null, ending: null, playing: true, panel: !small() || live, sel: id && [...s.bp.pieces, ...(s.bp.units ?? [])].some(p => p.id === id) ? id : null });
    },
    review: () => {
      const s = get(), r = s.rec; if (!r) return; const f = modeOf(s.sid) === 'long' ? whyFell(r)[0] : firstBreak(r), t0 = r.frames[0]?.tick ?? 0; player.cursor = Math.max(t0, f ? f.tick - HZ / 2 : SETTLE); player.jumped++; player.focus = f?.pos ?? null;
      set({ phase: 'review', playing: false, speed: 1, sel: f?.id ?? null, aiming: false, placing: false, hint: null, news: null, panel: true });
    },
    watch: r => { set({ rec: r }); get().review(); },
    say: m => { clearTimeout(toastT); set({ toast: m }); toastT = setTimeout(() => set({ toast: null }), 4200); },
    meet: id => { const s = get(); if (s.seen.includes(id) || has('bench')) return; const type = cardType(id), seen = [...new Set([...s.seen, id, ...(type ? ['raid:' + type] : [])])]; set({ seen, news: id }); keep('seen', seen); },
    learn: keys => { const s = get(), taught = [...new Set([...s.taught, ...keys])]; if (taught.length === s.taught.length) return; set({ taught }); keep('taught', taught); },
    relearn: () => { const seen = get().seen.filter(x => !x.startsWith('edrun:')); set({ taught: [], did: [], seen }); keep('taught', []); keep('seen', seen); },
    done: what => { const { did } = get(); if (!did.includes(what)) set({ did: [...did, what] }); },
    setLocation: async location => {
      const s = get();
      if (s.phase !== 'build' || s.ground || (s.sid !== 'sandbox' && s.sid !== 'simulator') ||
          location === (s.siege.location ?? 'yard')) return;
      const siege = moveTo(s.siege, location);
      const raw = await load<unknown>(yardKey(s.sid, siege));
      const current = get();
      if (current.sid !== s.sid || current.phase !== 'build' || current.siege !== s.siege ||
          current.bp !== s.bp || current.screen !== 'play') return;
      let bp = siegeScenario(siege).starter;
      if (raw) try { bp = readDesign(raw, siege).bp; }
      catch { return s.say('Could not load the saved defenses here. Your current yard is unchanged.'); }
      remember({ siege, bp, sel: null, squad: [], pending: false, tool: 'select', side: false });
      keep(`siege:${s.sid}`, siege);
      s.say(locationName(location) + ' · ' + (raw ? 'Defenses restored' : bp.pieces.length || bp.units.length ? 'Starter defenses' : 'Ready to build'));
    },
    setSiege: p => {
      const s = get(), siege = readSiege({ ...s.siege, ...p }), sc = siegeScenario(siege), bp = !siege.location && (p.shape !== undefined || p.moat !== undefined || p.large !== undefined || p.rocks !== undefined) ? fit(s.bp, sc) : s.bp, lost = s.bp.pieces.length - bp.pieces.length;
      remember({ siege, bp: lost || bp.units.length < s.bp.units.length ? bp : s.bp }); keep(`siege:${s.sid}`, siege); if (lost) s.say(`${lost} ${lost === 1 ? 'piece does' : 'pieces do'} not fit the new yard. Undo brings them back.`);
    },
    editGround: () => {
      const s = get(), m = modeOf(s.sid); if (s.siege.location || s.ground || s.phase !== 'build' || (m !== 'sandbox' && m !== 'simulator')) return;
      set({ ground: { was: s.siege, pick: null }, siege: { ...s.siege, shape: 'custom', rocks: shapeRocks(s.siege) }, tool: 'select', sel: null, panel: false });
    },
    setRocks: (rocks, pick) => { const g = get().ground; if (g) set({ siege: { ...get().siege, rocks }, ground: { ...g, pick: pick === undefined ? g.pick : pick } }); },
    groundDone: () => {
      const s = get(), g = s.ground; if (!g) return; const siege = readSiege(s.siege), bp = fit(s.bp, siegeScenario(siege)), lost = s.bp.pieces.length - bp.pieces.length;
      set({ ground: null, siege: g.was }); // so the undo step remembers the ground as it was
      remember({ siege, bp: lost || bp.units.length < s.bp.units.length ? bp : s.bp }); keep(`siege:${s.sid}`, siege);
      if (lost) s.say(`${lost} ${lost === 1 ? 'piece was' : 'pieces were'} inside rock and ${lost === 1 ? 'was' : 'were'} removed. Undo brings ${lost === 1 ? 'it' : 'them'} back.`);
    },
    groundCancel: () => { const g = get().ground; if (g) set({ siege: g.was, ground: null }); },
    begin: (d, army, merciless, map) => { const sv = newSurvival(d, (Date.now() % 1e6) + 1, army, merciless, map); void enter(sv); },
    beginLong: (level, army, merciless, map) => { const long = newVillage(level, (Date.now() % 1e6) + 1, army, merciless, map); void enterLong(long); },
    retry: (mode, practice = false) => {
      const { early, brink, say } = get(), from = practice ? brink : early, no = () => say('The castle from that wave could not be read.');
      if (mode === 'survival') { const was = from.survival && readSurvival(from.survival), sv: SurvivalState | null = was && practice ? { ...was, practice: true } : was; return sv ? void enter(sv).then(() => say(`Wave ${sv.wave} again, with the castle you had. ${practice ? 'Practice does not count for your best.' : 'Change what you like before you start.'}`)) : no(); }
      let long: Long; try { long = (practice ? practiced : rewound)(readLong(from.long)); } catch { return no(); }
      void enterLong(long).then(() => { set({ playing: false }); say(`Wave ${long.village.wave + 1} again, with the village you had. ${practice ? 'Practice does not count for your best.' : 'Paused, so you can build first.'}`); });
    },
    heal: id => { const s = get(); if (!s.sv) return; if (s.locked) return s.say(LOCKED); const sv = heal(s.sv, id); if (sv === s.sv) return s.say('Not enough credits to heal them'); remember({ sv, bp: sv.blueprint }); },
    equip: id => {
      const s = get();
      if (s.ledger && modeOf(s.sid) === 'long') {
        if (order({type:'equip', id})) saveNow();
        return;
      }
      if (!s.sv || s.locked || s.phase !== 'build' || s.sid !== 'survival') return;
      const sv = outfit(s.sv,id);
      if (sv !== s.sv) remember({sv, bp:sv.blueprint});
    },
    promote: (id,path) => {
      const s = get();
      if (s.ledger && modeOf(s.sid)==='long') {
        if (order({type:'promote',id,path})) saveNow();
        return;
      }
      if (!s.sv || s.locked || s.phase!=='build') return;
      const u = s.bp.units.find(x => x.id===id);
      if (!u || u.kind==='villager') return;
      const career = specialize(readCareer(u.career,u.held),path);
      if (!career) return;
      const bp = {...s.bp,units:s.bp.units.map(x=>x===u?{...x,career}:x)};
      remember({sv:{...s.sv,blueprint:bp},bp});
    },
    bespeak: who => { const s = get(); if (!s.sv) return; if (s.locked) return s.say(LOCKED); const sv = bespeak(s.sv, who); if (typeof sv === 'string') return s.say(sv); remember({ sv }); },
    mend: id => { const s = get(); if (!s.sv) return; if (s.locked) return s.say(LOCKED); const sv = repair(s.sv, id); if (sv === s.sv) return s.say('Not enough credits for that repair'); remember({ sv, bp: sv.blueprint }); },
    resetTrap: id=>{
      const s=get(); if(!s.sv||s.phase!=='build'||s.sid!=='survival')return;
      if(s.locked)return s.say(LOCKED);
      const restored=fundTrap(s.sv,id);if(restored===s.sv)return s.say('Check your available credits');
      const sv=settle(restored);remember({sv,bp:sv.blueprint,sel:null});s.say('Trap restored');
    },
    restore: choice => {
      const s = get();
      if (!s.sv || s.phase !== 'build') return;
      if (s.locked) return s.say(LOCKED);
      if (choice) {
        const { after, ready } = planRebuild(s.sv, choice);
        if (!ready.size) return s.say('No selected pieces can go back yet');
        const sv = settle(after);
        remember({ sv, bp: sv.blueprint, sel: null });
        return s.say('Rebuilt ' + ready.size + (ready.size === 1 ? ' piece' : ' pieces'));
      }
      const sv = settle(rebuild(s.sv)); if (sv.blueprint === s.sv.blueprint) return s.say('Nothing left to rebuild that you can afford'); remember({ sv, bp: sv.blueprint }); if (sv.broken) s.say(`${sv.broken.pieces.length} could not go back. Check your credits and clear any obstructions`); },
    clear: id => { const s = get(); if (!s.sv) return; if (s.locked) return s.say(LOCKED); const sv = settle(salvage(s.sv, id)); remember({ sv, bp: sv.blueprint }); if (id) set({ sel: null }); },
    setDrafts: drafts => { set({ drafts }); keep(`drafts:${get().sid}`, drafts); },
    keepDraft: (i, name) => { const s = get(), d = [...s.drafts]; d[i] = { name: name.trim().slice(0, 40) || `${modeOf(s.sid) === 'challenge' ? 'Draft' : 'Map'} ${i + 1}`, at: Date.now(), bp: s.bp, ...(modeOf(s.sid) === 'challenge' ? {} : { siege: s.siege }) }; s.setDrafts(d); s.say(`${d[i].name} is saved`); },
    openDraft: i => { const s = get(), d = s.drafts[i]; if (!d) return; try { const r = readDesign(d.siege ? { ...d.bp, siege: d.siege } : d.bp, s.siege, s.journey); remember({ bp: r.bp, siege: r.siege ?? s.siege, sel: null }); if (r.siege) keep(`siege:${s.sid}`, r.siege); s.say(r.note ?? `${d.name} is open. Undo brings the other one back.`); } catch (e) { s.say(`${d.name} could not be opened. ${(e as Error).message}.`); } },
    clearMap: () => {
      const s = get(), m = modeOf(s.sid); if (s.phase !== 'build' || s.ground || (m !== 'sandbox' && m !== 'simulator')) return;
      const siege = bareSiege(s.siege), { version, scenario, scenarioVersion, seed } = s.bp;
      remember({ siege, bp: { version, scenario, scenarioVersion, seed, pieces: [], fastenings: [], units: [], rubble: [] }, sel: null, squad: [], pending: false, tool: 'select' }); keep(`siege:${s.sid}`, siege);
      s.say(`The map is empty.${siege.location ? ` The terrain of ${locationName(siege.location)} stays.` : ''} Undo brings everything back.`);
    },
    importJson: async (text, shared) => {
      const no = (why: string) => get().say(`Could not load that file. ${why}. Your castle is unchanged.`);
      try {
        const raw = JSON.parse(text) as { difficulty?: string; scenario?: string };
        if (raw?.difficulty) { const sv = parseSurvival(raw), on = await load<SurvivalState>('survival'), at = await load<number>('survival:run'); if (on && !on.over && at === on.wave && sv.seed === on.seed && sv.wave === at) return get().say(LOCKED); await save('survival', sv); await forget('survival:run'); await get().open('survival'); if (get().sv?.seed !== sv.seed) set({ sid: 'survival', sv, bp: sv.blueprint, screen: 'play', phase: 'build' }); return get().say(`Siege loaded at wave ${sv.wave}`); }
        const d = readDesign(raw, get().siege, get().journey); if(chapter(d.sid)&&!reached(get().journey,chapter(d.sid)))return get().say('Finish the preceding mission first.'); if (shared || d.sid !== get().sid) await get().open(d.sid); let kept = false; if (shared) { const { bp, drafts, scenario } = get(), of = (b: Blueprint) => JSON.stringify([b.pieces, b.units]); if (of(bp) !== of(scenario().starter) && of(bp) !== of(d.bp)) { kept = true; get().keepDraft(drafts.length, 'Mine, before the link'); } } remember({ bp: d.bp, siege: d.siege ?? get().siege, sel: null }); if (d.siege) keep(`siege:${d.sid}`, d.siege); get().say(d.note ?? (kept ? `Shared castle loaded. Yours is kept under ${modeOf(d.sid) === 'challenge' ? 'Drafts' : 'Saved maps'}.` : shared ? 'Shared castle loaded' : 'Castle loaded'));
      } catch (e) { no(e instanceof SyntaxError ? 'It is not a design file' : (e as Error).message.replace(/\.$/, '')); }
    },
    wipe: async () => { await forgetAll(); location.reload(); },
  };
});
/** The preset in use: the player's, less what the game gave up to keep pace. */
export const presetOf = (s: Pick<State, 'quality' | 'drop'>) => lower(s.quality, s.drop);
graphics.use(presetOf(useGame.getState()));
useGame.subscribe((s, was) => { if (s.quality !== was.quality || s.drop !== was.drop || s.fine !== was.fine) graphics.use(presetOf(s), s.fine); });
export const pick = (p: unknown) => {
  const x = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>, out: Partial<State> = {};
  for (const k of PREFS) {
    const v = x[k];
    if (k === 'music' || k === 'voice') {
      if (typeof v === 'number' && v >= 0 && v <= 100) out[k] = v;
    } else if (k === 'own') out.own = readOwn(v);
    else if (k === 'fine') out.fine = readFine(v);
    else if (k === 'quality' ? isPreset(v) : typeof v === 'boolean') Object.assign(out, { [k]: v });
  }
  return out;
};
/** The dials set rain and wind. The sky stays as chosen unless the rain turns it into a storm. */
function labWeather(dials: Record<string, number>, siege: Siege) { const w = dialsToOptions(dials).weather; return w.sky === 'storm' ? w : { ...w, sky: siege.weather.sky }; }

/** A siege that could not run must not lock the yard behind it. */
function broken(message: string, tick?: number, stack?: string) {
  const g = useGame.getState();
  if (worker) {
    worker.onmessage = worker.onerror = null;
    worker.terminate();
    worker = null;
  }
  if (g.sid === 'survival' && g.sv && g.phase === 'run' && g.screen === 'play' && g.rec && !g.rec.result) {
    const at = tick ?? g.rec.frames.at(-1)?.tick ?? SETTLE;
    // One local diagnostic, separate from the playable saves. A later attempt overwrites the normal wave backup.
    keep('survival:fault', { wave: g.sv, commands: g.rec.commands, tick: at, message, stack });
    g.set({ playing: false, skipping: false, rush: null, cinema: false, leaving: 'build', resume: false,
      waveFault: Math.max(0, timeOf(at)).toFixed(2) + ' s · ' + message });
    return;
  }
  g.say('The siege could not run: ' + message);
  g.build(); g.set({ locked: false });
  if (g.sid === 'survival') keep('survival:run', null);
}
/** The siege that is running while the field guide shows something else. */
export const aside: { rec: Recording | null } = { rec: null };
function receive(m: FromWorker) {
  const s = useGame.getState(), rec = s.rec?.id === runId ? s.rec : aside.rec;
  if (m.t === 'saved') { if (s.long?.village.seed !== m.village.seed) return; const long = { village: m.village, blueprint: m.blueprint }; if (m.dawn) { const first = !m.village.wave; s.set({ brink: { ...s.brink, long }, ...(first && { early: { ...s.early, long } }) }); if (first) keep(EARLY.long, long); return keep(BRINK.long, long); } s.set({ long }); return keep('long', long); }
  if (m.run !== runId || rec?.id !== m.run) return; // late frames from an old run
  // a long siege starts a fresh recording now and then. It takes over when playback gets there, see turnOver.
  if (m.t === 'batch' && m.fresh) { const before = tally(incoming ?? rec); incoming = newRecording(m.run, m.fresh, rec.scenario); incoming.before = before; }
  const r = incoming ?? rec;
  if (m.t === 'error') return broken(m.message, m.tick, m.stack);
  if (m.bellPause) asked = bellStop = m.tick;
  for (const b of m.bodies) r.bodies[b.slot] = b;
  for (const f of m.frames) r.frames.push(f);
  for (const e of m.events) {
    r.events.push(e);
    if (e.pulleyOpen !== undefined && e.other) {
      const orders = useGame.getState().orders, open = orders.open.filter(id => id !== e.other);
      if (e.pulleyOpen) open.push(e.other);
      s.set({ orders: { ...orders, open } });
    }
  }
  for (const n of m.notes) r.notes.push(n);
  for (const a of m.aims) r.aims.push(a);
  for (const x of m.shots) r.shots.push(x);
  for (const x of m.wounds) r.wounds!.push(x);
  for (const x of m.moods) r.moods!.push(x);
  for (const x of m.winds) r.winds?.push(x);
  for (const c of m.commands) {
    r.commands.push(c);
    const cmd = c.cmd;
    if (cmd.type !== 'editRope') continue;
    ropePending = false;
    const accepted = m.built.some(op => cmd.after
      ? op.fastenings.some(f => ropeKey(f) === ropeKey(cmd.after))
      : op.untied.includes(cmd.before!.id));
    if (!accepted) continue;
    if (cmd.undo) built.pop();
    else built.push({ ids: [], at: player.cursor, rope: cmd });
  }
  if (m.built.length) { addBuilt(r, m.built); s.set({ rev: s.rev + 1 }); }
  if (m.ledger && (m.heard ?? 0) >= told) {
    for (const [k, n] of Object.entries(m.ledger.used)) used[k] = Math.max(used[k] ?? 0, n);
    // Saved motion is a one-time input to the worker. A live survey supersedes it.
    s.set({ ledger: m.ledger, ...(m.live ? { bp: wholeYard({ ...s.bp, rigMotion: undefined, ...m.live }) } : {}) });
  }
  for (const e of m.events) if (e.type === 'refused') s.say(e.observed); else if (e.type === 'moved' || e.type === 'noway') player.sent = { p: e.pos, ok: e.type === 'moved', text: e.type === 'noway' ? e.observed : '', at: performance.now() };
  perf.simMs += m.ms;
  perf.simTicks += m.ticks;
  perf.worst = Math.max(perf.worst, m.ms / Math.max(1, m.ticks));
  // Results can arrive several seconds before the aftermath has finished.
  // Save the unlock here, even if the player immediately leaves for the map.
  if(m.result?.won&&!r.result&&r.scenario.convoy&&!has('bench')){
    const journey=victory(s.journey,r.scenario.id);
    if(journey!==s.journey)s.checkpoint(journey);
  }
  r.result = m.result;
  if (m.ended && !r.ended) {
    r.ended = true;
    if (!has('bench')) finish(r, m.survey);
  }
}
/** A picture of the yard was skipped because orders were still on their way. */
/** Moves on to the next recording of a long siege once playback reaches it. */
export function turnOver(tick: number) { const n = incoming, first = n?.frames[0]?.tick; if (!n || first === undefined || tick < first) return; incoming = null; useGame.setState({ rec: n }); }
/** Books a finished run: history, progress, survival wages, simulator slot. Everything is saved here, before the player sees the end. */
function finish(r: Recording, survey?: Parameters<typeof applyResult>[1]['survey']) {
  const s = useGame.getState(), m = modeOf(s.sid), res = r.result, best = m === 'challenge' && better(r, s.best) ? r : s.best, p: Partial<State> = { best }, wave = m === 'survival' ? s.sv?.wave : undefined;
  const line: Line = { ...lineOf(r, (s.log.at(-1)?.n ?? 0) + 1), wave };
  if (m === 'survival' && res && r.scenario.supply) {
    line.ammoSpent = r.ammoSpent = survey?.supply?.spent ?? ammoSpentAt(r, res.tick);
  }
  if (m !== 'survival') note(r, { tally: line.tally });
  if (m === 'long') { const v = s.ledger, old = v && s.longBests[scoreKey(v.level, v.army, v.merciless, v.map)]; if (v) { line.wave = v.wave; line.seconds = Math.round(v.time); if (!v.practice && (!old || v.time / 60 > old.minutes)) { p.longBests = { ...s.longBests, [scoreKey(v.level, v.army, v.merciless, v.map)]: { minutes: +(v.time / 60).toFixed(1), wave: v.wave } }; keep('longBests', p.longBests); } } p.long = null; p.ending = 'lost'; void forget('long'); r.n = line.n; p.log = [...s.log, line].slice(-30); keep('log:long', p.log); useGame.setState(p); return; }
  r.n = line.n; p.log = [...s.log, line].slice(-30); keep(`log:${s.sid}`, p.log); keep(`last:${s.sid}`, r);
  // ponytail: six recordings in memory, the summary lines go back further
  p.runs = [...s.runs, r].filter((x, i, a) => x === best || i >= a.length - (small() ? 3 : 6));
  if (m === 'challenge' && !r.scenario.convoy && res?.won) {
    if (best === r) keep(`best:${s.sid}`, r); const was = s.progress[s.sid], v = r.scenario.version, fresh = !was || was.v !== v;
    if (fresh || res.stars > was.stars || (res.stars === was.stars && line.cost < was.cost)) { p.progress = { ...s.progress, [s.sid]: { stars: Math.max(res.stars, was?.stars ?? 0), cost: line.cost, v } }; keep('progress', p.progress); }
  }
  if (m === 'simulator') p.lab = { ...s.lab, [s.slot]: { rec: r, dials: s.dials } };
  if (m === 'survival' && s.sv && res && survey) {
    const first = !s.sv.won, held = applyResult(s.sv, { ...res, events: r.events, survey }), sv = settle(award(held, earned(r, held.history).keys())), old = s.bests[scoreKey(sv.difficulty, sv.army, sv.merciless, sv.map)], done = sv.history.filter(h => h.won).length; Object.assign(p, { sv, bp: sv.blueprint, past: [], future: [], ending: sv.over ? 'lost' : sv.won && first ? 'won' : null });
    if (!sv.practice && (!old || sv.best > old.score || done > old.wave)) { p.bests = { ...s.bests, [scoreKey(sv.difficulty, sv.army, sv.merciless, sv.map)]: { score: Math.round(Math.max(sv.best, old?.score ?? 0)), wave: Math.max(done, old?.wave ?? 0) } }; keep('bests', p.bests); } keep('survival', sv); keep('survival:run', null); note(r, { after: sv, tally: line.tally });
  }
  useGame.setState(p);
}
// taps on a raider while an order is waiting for its target. Everything goes slowly until then
let pace = 1;
useGame.subscribe((s, p) => {
  // Plans are still addressable by their original ids, including after a reload.
  if (s.sv?.broken !== p.sv?.broken) for (const part of s.sv?.broken?.pieces ?? []) {
    used[part.kind] = Math.max(used[part.kind] ?? 0, Number(part.id.split('-')[1]));
  }
  const waits = s.aiming || s.placing; if (waits !== (p.aiming || p.placing)) { if (waits) { pace = s.speed; s.set({ speed: Math.min(0.25, pace) }); } else if (s.phase === 'run' && s.speed === 0.25) s.set({ speed: pace }); return; }
  if (s.aiming && s.sel !== p.sel && s.sel && s.rec) { if (isFoe(s.rec, s.sel)) order({ type: 'target', id: s.sel }); else s.say('Pick a raider or one of their engines'); }
});
/** Stones used so far. */
export const stones = (bp: Blueprint) => bp.pieces.reduce((n,p)=>n+stoneUnits(p),0);
/** Every step of this campaign stop is put away. */
export const skipLessons = () => useGame.getState().learn(skipAll(useGame.getState().sid));
export { keep };
// ?debug puts the store on the window for browser checks
if (typeof location !== 'undefined' && location.search.includes('debug')) Object.assign(window, { lb: { useGame, player, order } });
