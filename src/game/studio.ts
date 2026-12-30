// Makes a film of the yard one picture at a time. The clock of the battle waits for every picture, so the film runs smoothly however long each one takes to draw.
import { DefaultLoadingManager } from 'three';
import { mp4, type Chunk, type Track } from './mp4.ts';
import { film } from './share.ts';
import { Conductor, moodAt } from './score.ts';
import { mix, record } from './sound.ts';
import { filmVolume } from './music.ts';
import { coarse, player, useGame } from './store.ts';
import { live } from './view/live.ts';

export const FPS = 30;
const G = () => useGame.getState(), rest = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
/** Lets the page breathe. Unlike a timer this is not held back in a tab that nobody is looking at. */
const breathe = () => new Promise<void>(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
const bytes = (b: AllowSharedBufferSource | undefined) => !b ? new Uint8Array(0) : ArrayBuffer.isView(b) ? new Uint8Array(b.buffer as ArrayBuffer, b.byteOffset, b.byteLength).slice() : new Uint8Array(b as ArrayBuffer).slice();
const packed = (c: EncodedVideoChunk | EncodedAudioChunk): Chunk => { const data = new Uint8Array(c.byteLength); c.copyTo(data); return { data, at: c.timestamp, long: c.duration ?? 0, key: c.type === 'key' }; };

/** The best way this browser can write pictures into an mp4, or null when it cannot. */
async function writer(width: number, height: number): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined') return null;
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']) {
    const c: VideoEncoderConfig = { codec, width, height, framerate: FPS, bitrate: 14e6, latencyMode: 'quality', avc: { format: 'avc' } };
    try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c; } catch { /* the next one */ }
  }
  return null;
}
/** Sound as a track, or null when this browser can only make silent films. */
async function voice(sound: AudioBuffer): Promise<Track | null> {
  if (typeof AudioEncoder === 'undefined') return null; const rate = sound.sampleRate, channels = 2;
  for (const [codec, name] of [['mp4a.40.2', 'mp4a'], ['opus', 'Opus']] as const) try {
    const c: AudioEncoderConfig = { codec, sampleRate: rate, numberOfChannels: channels, bitrate: 192000 }; if (!(await AudioEncoder.isConfigSupported(c)).supported) continue;
    const chunks: Chunk[] = []; let about = new Uint8Array(0), broken: unknown = null;
    const e = new AudioEncoder({ output: (x, m) => { chunks.push(packed(x)); if (m?.decoderConfig?.description) about = bytes(m.decoderConfig.description); }, error: x => { broken = x; } }); e.configure(c);
    for (let i = 0; i < sound.length && !broken; i += rate / 10) {
      const n = Math.min(rate / 10, sound.length - i), data = new Float32Array(n * channels); for (let k = 0; k < channels; k++) data.set(sound.getChannelData(k).subarray(i, i + n), k * n);
      const d = new AudioData({ format: 'f32-planar', sampleRate: rate, numberOfFrames: n, numberOfChannels: channels, timestamp: Math.round(i / rate * 1e6), data }); e.encode(d); d.close(); if (e.encodeQueueSize > 40) await breathe();
    }
    if (!broken) await e.flush(); if (e.state !== 'closed') e.close(); if (broken || !chunks.length || name === 'mp4a' && !about.length) continue;
    return { kind: 'audio', codec: name, about, chunks, rate, channels };
  } catch { /* the next one */ }
  return null;
}
/** Until nothing more is being fetched, so that nobody turns up half dressed. */
async function settled() {
  let last = performance.now(), busy = false; const { onStart, onLoad, onProgress } = DefaultLoadingManager;
  DefaultLoadingManager.onStart = (...a) => { busy = true; last = performance.now(); onStart?.(...a); }; DefaultLoadingManager.onProgress = (...a) => { last = performance.now(); onProgress?.(...a); }; DefaultLoadingManager.onLoad = () => { busy = false; last = performance.now(); onLoad?.(); };
  try { const end = last + 15000; await Promise.race([Promise.allSettled([live.air, live.kit]), rest(12000)]); while (performance.now() < end && (busy || performance.now() - last < 700)) await rest(100); } finally { Object.assign(DefaultLoadingManager, { onStart, onLoad, onProgress }); }
}

export interface Shoot {
  name: string; width: number; height: number;
  /** ticks to look at once before the film begins, so that everything in it is loaded and ready */
  peeks: number[];
  /** sets the battle going */
  begin: () => void;
  /** false once the film is over or was ended by the player */
  running: () => boolean;
  /** 0 to 1 */
  progress: () => number;
  /** the tick everything leads up to */
  great: number | null;
}
/** The finished film, or null if it was ended before its time. Throws when it cannot be made. */
export async function shootFilm(s: Shoot, over: () => boolean): Promise<File | null> {
  const get = live.stage; if (!get) throw new Error('no yard'); const was = { quality: G().quality, drop: G().drop, size: get().size, dpr: get().viewport.dpr }, { width, height } = s;
  const fit = () => { const g = get(), c = g.gl.domElement; if (g.viewport.dpr !== 1) g.setDpr(1); if (g.size.width !== width || g.size.height !== height || c.width !== width || c.height !== height) g.setSize(width, height, 0, 0); };
  live.studio = true;
  try {
    if (!coarse() && (was.drop || !['high', 'ultra'].includes(was.quality))) G().set({ quality: was.quality === 'ultra' ? 'ultra' : 'high', drop: 0 });
    await rest(250); fit(); for (const t of s.peeks) { if (!s.running()) return null; player.cursor = t; player.jumped++; await rest(60); } await settled(); if (!s.running()) return null;
    const how = await writer(width, height); return how ? await byPicture(s, how, fit, over) : await byClock(s, fit, over);
  } finally {
    live.studio = false; live.fade = 1; const g = get(); if (g.frameloop !== 'always') g.setFrameloop('always'); g.setDpr(was.dpr); g.setSize(was.size.width, was.size.height, was.size.top, was.size.left); g.invalidate(); if (G().quality !== was.quality || G().drop !== was.drop) G().set({ quality: was.quality, drop: was.drop }); G().set({ filmed: 0 });
  }
}
async function byPicture(s: Shoot, how: VideoEncoderConfig, fit: () => void, over: () => boolean): Promise<File | null> {
  const get = live.stage!, chunks: Chunk[] = [], step = 1e6 / FPS, tape = record(true)!, band = new Conductor(); let about = new Uint8Array(0), broken: unknown = null, n = 0, great: number | null = null, told = 0;
  const e = new VideoEncoder({ output: (x, m) => { chunks.push(packed(x)); if (m?.decoderConfig?.description) about = bytes(m.decoderConfig.description); }, error: x => { broken = x; } });
  try {
    e.configure(how); get().setFrameloop('never'); s.begin(); await rest(200); fit(); const canvas = get().gl.domElement;
    // three minutes is far longer than any of these films: whatever goes wrong, it ends
    for (; s.running() && n < FPS * 180; n++) {
      if (!G().playing) G().set({ playing: true }); if (get().frameloop !== 'never') get().setFrameloop('never'); fit(); tape.at = n / FPS; tape.pace = live.film ?? live.slow;
      get().advance((n + 1) / FPS); if (!s.running()) break; if (great === null && s.great !== null && player.cursor >= s.great) great = tape.at;
      const r = G().rec, q = r && band.hear(moodAt(r, player.cursor), tape.at); if (q) tape.cues.push(q);
      const f = new VideoFrame(canvas, { timestamp: Math.round(n * step), duration: Math.round(step) }); e.encode(f, { keyFrame: n % (FPS * 2) === 0 }); f.close();
      const now = performance.now(); if (now - told > 250) { told = now; G().set({ filmed: s.progress() }); } do await breathe(); while (e.encodeQueueSize > 4 && !broken); if (broken) throw broken;
    }
    if (!over()) return null; await e.flush(); if (broken) throw broken; if (!chunks.length || !about.length) throw new Error('nothing was filmed');
  } finally { record(false); if (e.state !== 'closed') e.close(); }
  const tracks: Track[] = [{ kind: 'video', codec: 'avc1', about, chunks, width: how.width, height: how.height }], g = G();
  if (g.sound) try { const t = await voice(await mix(tape, n / FPS, great, filmVolume(g.music))); if (t) tracks.push(t); } catch (x) { console.warn('A film without sound', x); }
  return new File(mp4(tracks) as BlobPart[], `last-bell-${s.name}.mp4`, { type: 'video/mp4' });
}
/** For browsers that can only film what they show while they show it. The size is settled before the film begins: a picture that grows afterwards ruins the file. */
async function byClock(s: Shoot, fit: () => void, over: () => boolean): Promise<File | null> {
  fit(); await rest(300); const stop = film(live.stage!().gl.domElement, s.name); s.begin(); while (s.running()) { G().set({ filmed: s.progress() }); await rest(200); } const f = await stop(); return over() ? f : null;
}
