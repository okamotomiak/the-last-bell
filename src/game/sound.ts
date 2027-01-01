import { recordings } from './campaign/recordings.ts';
import type { SimEvent } from '../sim/tune.ts';
import { useGame } from './store.ts';
import { frameAt, type Recording } from './recording.ts';
import { swingTurns } from './hungLoad.ts';
import { FADE, LEAD, LEVEL, LOOP, type Cue } from './score.ts';

/** name: number of takes in public/sfx. Repeats pick a different take and a slightly different pitch. The clean bell is reserved for a win. */
const TAKES = {
  parting: 2, fibre: 1, snap: 3, creak: 3, crack: 3, collapse: 2, thud: 3, knock: 1, catapult: 3, trebuchet: 2, ballista: 2, whoosh: 2, arrow: 3, stick: 1, chop: 2, dig: 2, ram: 2, clash: 2,
  fall: 2, charge: 2, horn: 2, bell: 2, toll: 2, splash: 2, gate: 2, hammer: 2, place: 3, trap: 2, ignite: 2,
  bone: 3, neck: 2, crush: 3, sever: 3, burst: 2, snarl: 3, growl: 2, maul: 3, slam: 2,
  tread: 4, stomp: 4, paw: 3, pad: 2, scuff: 3, bend: 1, mail: 2, span: 2, latch: 1, groan: 2, grunt: 2, effort: 2, roar: 1, gnash: 2, rip: 2, 'golem-break': 2, 'golem-drag': 2,
  'golem-step': 2, 'golem-slam': 1, 'golem-wake': 1, 'golem-wind': 1,
  shove: 2, boulder: 2, thrash: 2, cry: 2, rumble: 2, claw: 2, gasp: 2, swing: 2, rake: 4, beast: 2, bound: 4, pound: 6, club: 4, skid: 4, land: 4, drag: 4, rend: 4, bawl: 4, bellow: 4, haul: 4, flex: 3, plod: 3, strain: 4, tear: 4, 'troll-step': 4, shriek: 4,
  hoof: 2, wingbeat: 2, bats: 2, whinny: 2, screech: 2, eagle: 2, fuse: 2, knell: 2, heft: 2, topple: 2,
  sting: 3, jaws: 2, planks: 2, stir: 2, wrench: 1, scrape: 2, startle: 2, bang: 1,
  hookshot: 2, hookbite: 2, winch: 2, vent: 2, axebite: 3, axestone: 2, dwarfstep: 3, keg: 2, 'dwarf-effort': 4, 'dwarf-hurt': 2, 'dwarf-fall': 2, 'miner-effort': 4, 'miner-hurt': 2, 'miner-fall': 2,
  bodyfall: 2, bowdrop: 1, snort: 2, beastfall: 1, wingdrag: 1, flint: 1, earthstir: 1, ruffle: 1, beastbreath: 1,
} as const;
export type SoundName = keyof typeof TAKES;
export type LoopName = 'fire' | 'rain' | 'wind';
/** Takes thrown out for noise leave gaps in the numbering. */
const FILES: Partial<Record<SoundName, number[]>> = { knock: [2], fall: [2, 3] };
/** Only heard, and only fetched, with blood on. */
const GORY = new Set<SoundName>(['bone', 'neck', 'crush', 'sever', 'burst', 'snarl', 'maul', 'slam', 'rip', 'thrash', 'rend', 'bawl', 'bellow', 'strain', 'tear', 'shriek']);
/** Shortest gap between two plays of the same sound, seconds. */
const GAP: Partial<Record<SoundName, number>> = { fibre: 0.65, parting: 0.075, creak: 0.5, collapse: 2.5, sting: 7, charge: 3, horn: 4, fall: 0.12, snarl: 0.5, growl: 1.2, arrow: 0.07, gate: 1, whoosh: 0.25, tread: 0.03, stomp: 0.05, paw: 0.03, pad: 0.05, scuff: 0.12, mail: 0.11, groan: 1.1, grunt: 0.5, effort: 0.35, roar: 1.6, gnash: 0.8, thrash: 0.9, cry: 0.6, rumble: 1.5, claw: 0.25, rake: 0.05, beast: 0.3, bound: 0.1, pound: 0.1, club: 0.25, skid: 0.4, land: 0.08, drag: 0.15, haul: 0.35, flex: 0.3, plod: 0.05, 'troll-step': 0.08, strain: 1, tear: 0.1, bawl: 0.8, shriek: 0.8, bellow: 0.8, swing: 0.5, boulder: 0.2, shove: 0.2, winch: 0.6, dwarfstep: 0.05, 'dwarf-effort': 0.3, 'miner-effort': 0.3, 'dwarf-hurt': 0.4, 'miner-hurt': 0.4 };
/** The first to give way when much is going on. */
const SMALL = new Set<SoundName>(['tread', 'stomp', 'paw', 'pad', 'scuff', 'mail', 'groan', 'effort', 'flex', 'plod', 'hoof', 'dwarfstep']);
/** Whose throat a dwarf's grunts come from: vanguards have a voice of their own, demolitionists and mages share one. */
export const throat = (type?: string) => type === 'vanguard' ? 'dwarf' : type === 'demolitionist' || type === 'mountainMage' ? 'miner' : null;

let ctx: AudioContext | null = null, out: AudioNode | null = null, voices = 0;
const files = new Map<string, Promise<AudioBuffer | null>>(), lastAt: Partial<Record<SoundName, number>> = {}, lastVol: Partial<Record<SoundName, number>> = {}, lastTake: Partial<Record<SoundName, number>> = {};
const loops = new Map<LoopName, { gain: GainNode; level: number }>();

const audio = () => {
  if (!ctx) {
    ctx = new AudioContext(); const c = ctx.createDynamicsCompressor(), g = ctx.createGain(); // a whole wall falling at once must not clip
    g.gain.value = 0.8; c.threshold.value = -16; c.ratio.value = 6; g.connect(c).connect(ctx.destination); out = g;
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  return ctx;
};
/** Route streaming music through the same limiter as the yard sounds. */
export function connectMusic(song: HTMLAudioElement) {
  const context = audio(), source = context.createMediaElementSource(song), gain = context.createGain();
  gain.gain.value = 0;
  source.connect(gain).connect(out!);
  return { context, source, gain };
}

const load = (file: string) => {
  let p = files.get(file);
  if (!p) { p = fetch(new URL(`${file}.mp3`, document.baseURI)).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then(b => audio().decodeAudioData(b)).catch(() => null); files.set(file, p); }
  return p;
};
const takes = (n: SoundName) => FILES[n] ?? Array.from({ length: TAKES[n] }, (_, i) => i + 1);

/** Call from a click: browsers only allow sound after one. */
export function preload() { try { audio(); const { gore } = useGame.getState(); for (const n of Object.keys(TAKES) as SoundName[]) if (gore || !GORY.has(n)) for (const i of takes(n)) void load(`sfx/${n}-${i}`); } catch { /* sound is optional */ } }

/** What is heard in a film that is made picture by picture. It is written down against the film's own clock and only mixed when the last picture is done. */
export interface Tape { /** seconds of film so far */ at: number; /** how fast time runs in the picture: slow motion sounds deeper */ pace: number; hits: { file: string; at: number; vol: number; pan: number; rate: number }[]; air: Record<LoopName, [number, number][]>; /** the music, in the order it changes */ cues: Cue[] }
let tape: Tape | null = null;
export const record = (on: boolean) => { const last = tape; tape = on ? { at: 0, pace: 1, hits: [], air: { fire: [], rain: [], wind: [] }, cues: [] } : null; for (const n of Object.keys(lastAt) as SoundName[]) { delete lastAt[n]; delete lastVol[n]; } return tape ?? last; };
/** Which take, so that the same one is never heard twice in a row. */
const another = (n: SoundName) => { const all = takes(n), rest = all.length > 1 ? all.filter(i => i !== lastTake[n]) : all; return lastTake[n] = rest[(Math.random() * rest.length) | 0]; };

/** vol 0..1, pan -1..1, rate below 1 is deeper and slower. */
export function play(n: SoundName, vol: number, pan = 0, rate = 1) {
  if (!useGame.getState().sound || vol < 0.02) return;
  if (tape) {
    const t = tape.at; let busy = 0; for (let i = tape.hits.length - 1; i >= 0 && tape.hits[i].at > t - .9; i--) busy++; if (busy > (SMALL.has(n) ? 14 : 28) || t - (lastAt[n] ?? -9) < (GAP[n] ?? .05) && vol < 4 * lastVol[n]!) return; lastAt[n] = t; lastVol[n] = vol;
    tape.hits.push({ file: `sfx/${n}-${another(n)}`, at: t, vol: Math.min(1, vol), pan: Math.max(-.8, Math.min(.8, pan)), rate: rate * (n === 'bell' ? 1 : .93 + Math.random() * .14) * (.62 + .38 * tape.pace) }); return;
  }
  try {
    const c = audio(), t = c.currentTime; if (voices > (SMALL.has(n) ? 14 : 28) || t - (lastAt[n] ?? -9) < (GAP[n] ?? 0.05) && vol < 4 * lastVol[n]!) return; lastAt[n] = t; lastVol[n] = vol; // the faint mail of a step does not swallow the clash of a blow
    const pick = another(n);
    void load(`sfx/${n}-${pick}`).then(b => {
      if (!b || c.currentTime - t > 0.25) return; // still loading: a late bang is worse than none
      const s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = b; s.playbackRate.value = rate * (n === 'bell' ? 1 : 0.93 + Math.random() * 0.14);
      g.gain.value = Math.min(1, vol); p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); s.connect(g).connect(p).connect(out!); voices++; s.onended = () => { voices--; }; s.start();
    });
  } catch { /* sound is optional */ }
}

/** Starts one piece of the film music and lets it swell. leave: when it gives way to the next. */
function piece(c: BaseAudioContext, b: AudioBuffer, q: Cue, at: number, to: AudioNode) {
  const s = c.createBufferSource(), g = c.createGain(), l = LEVEL[q.mood], swell = q.at === 0 ? 1.2 : FADE; s.buffer = b; s.loop = true; s.loopStart = LEAD; s.loopEnd = LEAD + LOOP[q.mood];
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(l, at + swell); s.connect(g).connect(to); s.start(at, LEAD + q.from);
  return { leave(when: number) { const v = l * Math.min(1, Math.max(0, (when - at) / swell)); g.gain.cancelScheduledValues(when); g.gain.setValueAtTime(v, when); g.gain.linearRampToValueAtTime(0, when + FADE); s.stop(when + FADE); } };
}
/** Plays the film music while the movie camera runs. Pieces are only fetched when they are first needed. */
export class Score {
  private room: GainNode | null = null; private on: ReturnType<typeof piece> | null = null; private n = 0; private began = 0; private used = new Set<string>();
  /** seconds since it began */
  get at() { return this.room ? this.room.context.currentTime - this.began : 0; }
  volume(v: number) { const c = audio(); if (!this.room) { this.room = c.createGain(); this.room.gain.value = v; this.room.connect(out!); this.began = c.currentTime; } else this.room.gain.setTargetAtTime(v, c.currentTime, .15); }
  play(q: Cue) {
    const n = ++this.n, room = this.room, file = `music/film/${q.mood}`; this.used.add(file);
    void load(file).then(b => { if (!b || !room || this.room !== room || n !== this.n) return; for (const f of this.used) if (f !== file) { files.delete(f); this.used.delete(f); } /* unpacked music is large, and the browser keeps the packed one */ const late = this.at - q.at + .03, when = this.began + q.at + late; this.on?.leave(when); this.on = piece(room.context, b, { ...q, from: (q.from + late) % LOOP[q.mood] }, when, room); });
  }
  stop() { const { room } = this; if (!room) return; const t = room.context.currentTime; room.gain.cancelScheduledValues(t); room.gain.setTargetAtTime(0, t, .12); this.on?.leave(t); setTimeout(() => room.disconnect(), 2500); this.room = this.on = null; for (const f of this.used) files.delete(f); this.used.clear(); }
}
/** Mixes what was written down with the film music under it. `great` is the moment of the film that everything leads up to. */
export async function mix(t: Tape, secs: number, great: number | null, level: number): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(2, Math.ceil(secs * 48000), 48000), squeeze = c.createDynamicsCompressor(), all = c.createGain(); all.gain.value = .8; squeeze.threshold.value = -16; squeeze.ratio.value = 6; const room = c.createGain(); room.gain.value = .84; all.connect(squeeze).connect(room).connect(c.destination);
  all.gain.setValueAtTime(.8, Math.max(0, secs - 1.6)); all.gain.linearRampToValueAtTime(0, secs);
  const got = new Map(await Promise.all([...new Set([...t.hits.map(h => h.file), 'sfx/fire-loop', 'sfx/rain-loop', 'sfx/wind-loop'])].map(async f => [f, await load(f)] as const)));
  for (const h of t.hits) { const b = got.get(h.file); if (!b || h.at >= secs) continue; const s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = b; s.playbackRate.value = h.rate; g.gain.value = h.vol; p.pan.value = h.pan; s.connect(g).connect(p).connect(all); s.start(h.at); }
  for (const n of ['fire', 'rain', 'wind'] as const) { const b = got.get(`sfx/${n}-loop`), l = t.air[n]; if (!b || !l.length) continue; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; for (const [at, v] of l) g.gain.setTargetAtTime(v * .5, at, .4); s.connect(g).connect(all); s.start(); }
  if (level > 0 && t.cues.length) {
    const g = c.createGain(); g.connect(all); g.gain.setValueAtTime(level, 0);
    // almost still before the great moment, and all of it afterwards
    if (great !== null && great > 4) { g.gain.setValueAtTime(level, great - 2.4); g.gain.linearRampToValueAtTime(level * .12, great - .9); g.gain.setValueAtTime(level * .12, great); g.gain.linearRampToValueAtTime(level * 1.15, great + .7); g.gain.linearRampToValueAtTime(level, great + 3); }
    for (const [i, q] of t.cues.entries()) { const b = await load(`music/film/${q.mood}`), end = t.cues[i + 1]?.at; if (b && q.at < secs) { const o = piece(c, b, q, q.at, g); if (end !== undefined) o.leave(end); } }
    for (const q of t.cues) files.delete(`music/film/${q.mood}`); // unpacked music is large
  }
  return c.startRendering();
}

/** A spoken line from public/voice. Battle calls go stale after one second.
 * A briefing stays relevant until the caller cancels it, even on a slow load. */
export function speak(file: string, vol: number, pan = 0, signal?: AbortSignal): Promise<{ stop: () => void; secs: number } | null> {
  if (tape) return Promise.resolve(null);
  try {
    const c = audio(), t = c.currentTime;
    return load(`voice/${file}`).then(b => {
      if (!b || (signal ? signal.aborted || c.state !== 'running' : c.currentTime - t > 1)) return null;
      const s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = b; g.gain.value = Math.min(1, vol); p.pan.value = Math.max(-1, Math.min(1, pan)); s.connect(g).connect(p).connect(out!); s.start();
      return { stop: () => { try { s.stop(); } catch { /* already over */ } }, secs: b.duration };
    });
  } catch { return Promise.resolve(null); }
}

/** Cutscenes share the sound limiter, but need a seekable source and the
 * actual recording length. Measure the voice alone for jaw animation. */
export async function reading(file: string) {
  if(!recordings.has(file))return null;
  try {
    const context = audio();
    const buffer = await load('voice/edrun/' + file);
    if (!buffer || context.state !== 'running') return null;
    return {
      duration: buffer.duration,
      start(offset: number, volume: number) {
        const source = context.createBufferSource(), gain = context.createGain(), meter = context.createAnalyser();
        const samples = new Float32Array(512);
        meter.fftSize = samples.length;
        gain.gain.value = volume;
        source.buffer = buffer;
        source.connect(meter).connect(gain).connect(out!);
        const at = context.currentTime;
        source.start(at, offset);
        return {
          elapsed: () => offset + context.currentTime - at,
          level: () => {
            meter.getFloatTimeDomainData(samples);
            let energy = 0;
            for (const x of samples) energy += x * x;
            return Math.min(1, Math.sqrt(energy / samples.length) * 6);
          },
          stop() {
            source.stop();
            source.disconnect();
            meter.disconnect();
            gain.disconnect();
          },
        };
      },
    };
  } catch { return null; }
}

/** Background level 0..1 per loop. Call as often as you like; it only acts on a change. */
export function ambience(levels: Partial<Record<LoopName, number>>) {
  const on = useGame.getState().sound && !tape; if (!ctx && !on && !tape) return;
  if (tape && useGame.getState().sound) for (const n of ['fire', 'rain', 'wind'] as const) { const l = tape.air[n], v = Math.min(1, levels[n] ?? 0); if (Math.abs(v - (l.at(-1)?.[1] ?? 0)) > .02) l.push([tape.at, v]); }
  try {
    for (const n of ['fire', 'rain', 'wind'] as const) {
      const want = on ? Math.min(1, levels[n] ?? 0) : 0; let l = loops.get(n); if (!l && want < 0.01) continue;
      if (!l) {
        const c = audio(), gain = c.createGain(); gain.gain.value = 0; gain.connect(out!); l = { gain, level: 0 }; loops.set(n, l);
        void load(`sfx/${n}-loop`).then(b => { if (!b) return; const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(gain); s.start(); });
      }
      if (Math.abs(want - l.level) < 0.01 && (want > 0 || l.level === 0)) continue;
      l.level = want; l.gain.gain.setTargetAtTime(want * 0.5, audio().currentTime, 0.4);
    }
  } catch { /* sound is optional */ }
}

/** A short warning once on crossing 70% fatigue. No warning for an
 * instant shock, a manual cut or a chain. Driven by recorded gauges. */
export function strainSound(r: Recording, from: number, to: number) {
  if (!r.frames.length || to <= from || to - from > 12) return;
  if (swingTurns(r, from, to)) play('creak', .34, 0, .74);
  for (let i = frameAt(r,from) + 1; i < r.frames.length && r.frames[i].tick <= to; i++) {
    const before=r.frames[i-1].bends;
    const bends=r.frames[i].bends;
    if(bends)for(const key in bends){
      const cur=bends[key],old=before?.[key];
      const distance=(x:typeof cur)=>Math.hypot(x[0],x[1],x[2]);
      if(distance(cur)>.032 && (!old||distance(old)<=.032)){
        // A post that trembles about that bend under a swinging load groaned the first time.
        let j=i-1; while(j>=0&&r.frames[j].tick>r.frames[i].tick-240&&!(r.frames[j].bends?.[key]&&distance(r.frames[j].bends![key])>.032))j--;
        if(j<0||r.frames[j].tick<=r.frames[i].tick-240)play('creak',.67,0,.89);
      }
      for(const threshold of [.12,.54,.83])if(cur[3]>=threshold&&(old?.[3]??0)<threshold)
        play('crack',.32+.24*threshold,0,1.42-threshold*.41);
    }
    const prev = r.frames[i-1].gauges;
    for (const [id,,,, wear] of r.frames[i].gauges ?? []) {
      if (wear < 0.7 || wear >= 1 || (prev?.find(g => g[0] === id)?.[4] ?? 0) >= 0.7) continue;
      if (r.blueprint.fastenings.find(f => f.id === id)?.cable?.material === 'rope') {
        play('fibre', 0.36);
        return;
      }
    }
  }
}

/** Sounds noted while drawing are heard when the clock has moved on, and thrown away after a jump. A picture drawn twice at the same tick keeps them waiting. */
export function onward<T>(from: number, to: number, waiting: T[], sound: (waiting: readonly T[]) => void) {
  if (to === from) return; if (to > from && to - from < 30) sound(waiting); waiting.length = 0;
}

/** How big a thing sounds when it breaks: .2 for a stick, about 1 for a post or a building stone, up to 1.5 for a great one. Length counts for less than thickness. */
export function heft(dims?: readonly number[]) {
  if (!dims) return .8; const [thin, mid, long] = [...dims].sort((a, b) => a - b);
  return Math.max(.2, Math.min(1.5, 1.55 * Math.sqrt(Math.sqrt(thin * mid) * Math.min(1.4, .5 + long / 4))));
}
/** The size of a body for `heft`. A log is recorded by its radius. */
export const sizeHeard = (b: { kind: string; dims: readonly number[] }) => b.kind === 'log' ? [2 * b.dims[0], b.dims[1], 2 * b.dims[0]] : b.dims;
/** What one recorded event sounds like. type is the recorded type of e.id (engine, piece or person). */
export function soundOf(e: SimEvent, type?: string, join?: string, /** size of what broke, m */ dims?: readonly number[]): [SoundName, number, number?] | null {
  switch (e.type) {
    case 'split': { const k = heft(dims); return ['snap', Math.min(1, .45 + .4 * k), 1.45 - .5 * k]; }
    case 'spawn': return type === 'golem' ? ['golem-wake', .95] : null;
    case 'blast': return ['bang', 1];
    case 'mine': switch (e.hole!.step) { case 'stroke': return ['dig', .55]; case 'fill': return ['dig', .4, .8]; case 'under': return ['scuff', .5, .8]; case 'lit': return ['ignite', .4, .8]; case 'fall': return ['collapse', 1, .8]; case 'crushed': return ['collapse', .8, 1.1]; case 'filled': return ['thud', .5, .7]; case 'enter': return ['scuff', .6, .7]; case 'clash': return ['clash', .32, .62]; case 'cleared': return ['clash', .5, .55]; default: return null; }
    case 'bellow': return ['roar', 1, .5];
    case 'kneel': return ['creak', .5, .7];
    case 'slam': if (type === 'vanguard') return e.other?.startsWith('golem') ? ['axestone', 1, .85] : ['axebite', 1, .85]; if (type === 'reliefCavalry') return e.lance === 'whole' ? ['thud', .9, 1.1] : e.lance === 'gone' ? ['thud', .7, 1.3] : ['snap', .9, .75]; if (type === 'wyvern') return ['topple', .75, 1.25];
      if (type === 'dornak') return (e.power ?? 1) < .5 ? ['whoosh', .9, .5] : e.power! < .7 ? ['ram', 1, .7] : ['thud', 1.1, .5];
      return (e.power ?? 1) < .5 ? ['golem-step', .9, .85] : ['golem-slam', 1, e.power === 1 ? 1 : .8];
    case 'cable': return null; // heard as part of the move, see acts.ts
    case 'skid': return (e.power ?? 0) < .05 ? null : ['thud', .5, 1.1];
    case 'boot': return e.inferred ? ['grunt', .6, .55] : ['thud', .9, .9];
    case 'climb': return type === 'giantEagle' ? ['eagle', .8] : type === 'harpy' ? ['screech', .6, 1.15] : null;
    case 'fracture': { if (e.masonry) return ['crack', .8]; const k = heft(dims); return ['crack', Math.min(1, .5 + .4 * k), 1.35 - .45 * k]; }
    case 'chip': return ['crack', .3, 1.7];
    case 'release':
      if (e.rupture?.material === 'rope') return ['parting', Math.min(1, 0.72 + e.rupture.ratio * 0.1), e.rupture.ratio >= 2.8 ? 1.1 : 0.94];
      if (e.rupture?.material === 'chain') return ['clash', 0.76, 1.28];
      if (join === 'rope') return ['parting', 0.7, 1.16];
      if (join === 'iron') return ['clash', 0.62, 0.72];
      if (join === 'mortar') return ['crack', 0.62, 0.86];
      return type === 'stone' || type === 'block' ? ['crack', 0.4, 0.8] : ['snap', 0.45, 1.25];
    case 'ruin': return ['creak', 0.95];
    case 'strain': return ['creak', 0.74];
    case 'shift': return ['creak', 0.4];
    case 'bell-detached': return ['snap', 0.9];
    case 'bell-fell': case 'captured': case 'lose': return ['toll', 0.9];
    case 'win': return ['bell', 0.9];
    case 'fall': case 'down': if (type === 'warhorse' || type === 'bayHorse') return ['whinny', .6, .85];
      if (throat(type)) return [`${throat(type)!}-hurt`, .6];
      return ['fall', e.type === 'down' ? 0.6 : 0.35];
    case 'hurt': return type === 'golem' && /fractured|split|cracked/.test(e.observed) ? ['crack', 1, .95] : /^(necromancer|powderGoblin|stealthGrappler)$/.test(type ?? '') ? ['thud', .3, 1.5] /* cloth, no mail */ : ['clash', 0.4];
    case 'retreat': return null;
    case 'muster': if (e.testudo === 'marches') return null; // they only shout
    // falls through
    case 'sally': return ['charge', 0.6];
    case 'wave': return ['horn', 0.8];
    case 'built': case 'raised': return ['hammer', 0.45];
    case 'learnt': return ['bell', 0.45, 1.5];
    case 'born': return ['knock', 0.3, 1.2];
    case 'lost': return ['collapse', 0.4, 0.8];
    case 'looted': return ['knock', 0.5, 0.7];
    case 'recovered': return ['knock', 0.4, 1.4];
    case 'salvage': return ['knock', 0.35, 0.8];
    case 'order': return ['horn', 0.4, 1.3];
    case 'chop':
      if (e.haul) return ['creak', .65, .78];
      if (type !== 'ram' && /^(stone|block|wedge)-/.test(e.other ?? '')) return ['axestone', .72];
      if (type === 'vanguard') return e.other?.startsWith('golem') ? ['axestone', .8] : ['axebite', .85];
      return type === 'ram' ? ['ram', .78] : ['chop', .5];
    case 'breach': return ['collapse', 0.5];
    case 'ladder-up': case 'ladder-down': return ['knock', 0.7];
    case 'docked': return type === 'bastion' ? ['ram', 1, .7] : ['ram', 0.7];
    case 'fired': case 'impact': return e.device==='bolt'?['ballista',.6,1.3]:type === 'boulder' || type === 'mountainMage' || !type ? ['whoosh', 0.5] : type === 'trebuchet' ? ['trebuchet', 0.9] : type === 'ballista' || type === 'volley' ? ['ballista', 0.7] : type === 'ram' ? ['ram', 0.8] : type === 'rocks' ? ['place', 0.5] : ['catapult', 0.8];
    case 'part': return type === 'golem' ? ['golem-slam', 1, 1.45] : ['collapse', 0.5, 1.4];
    case 'wrecked': return ['collapse', 0.8, 1.15];
    case 'ignite': return ['ignite', 0.7];
    case 'burnt': return ['snap', 0.5, 0.8];
    case 'doused': return ['splash', 0.3, 1.4];
    case 'splash': return ['splash', 0.7 * (type === 'zombear' ? e.power ?? 1 : 1)];
    case 'trap': return e.device==='sand'?['thud',.75,.7]:e.device==='alarm'?['toll',.92,1.85]:['trap', 0.8];
    case 'repair': return ['hammer', 0.5];
    case 'drop': return ['thud', 0.6];
    case 'gate': return ['gate', 0.6];
    default: return null;
  }
}

// Stereo paths are baked for the authored cameras. Keep this bus separate
// from the voice analyser so rain and thunder cannot animate a speaker's jaw.
export function soundBed(events: (string | number)[][], elapsed: () => number, volume: number) {
  let closed = false;
  const playing: AudioBufferSourceNode[] = [];
  for (const [name, delay, strength] of events) {
    const rain = name === 'rain';
    void load(rain ? 'sfx/rain-loop' : 'campaign/living/' + name).then(buffer => {
      if (closed || !buffer) return;
      const c = audio(), age = elapsed() - Number(delay);
      if (c.state !== 'running' || (!rain && age >= buffer.duration)) return;
      const src = c.createBufferSource(), gain = c.createGain();
      src.buffer = buffer;
      src.loop = rain;
      const start = c.currentTime + Math.max(0, -age);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume * Number(strength), start + (rain ? .15 : .02));
      src.connect(gain).connect(out!);
      playing.push(src);
      src.start(start, Math.max(0, age) % buffer.duration);
    }).catch(() => {});
  }
  return () => {
    closed = true;
    for (const src of playing) src.stop();
  };
}
