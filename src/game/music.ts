import { Conductor, moodAt } from './score.ts';
import { Score, connectMusic } from './sound.ts';
import { camOf, player, useGame, type Phase, type Screen } from './store.ts';

// Match the recordings by loudness, leaving the warning horn and final bell in front.
const levels = {
  'the-old-tower-inn': 0.9,
  'the-bards-tale': 0.9,
  battle: 0.48,
  'siege-choir': 0.39,
  'victory-theme': 0.42,
  'defeat-theme': 0.6,
  'title-choir': 0.69,
  'build-choir': 0.52,
  'triumph-theme': 0.52,
  'last-stand': 0.5,
};
/** Each old song takes turns with a newer one, the newer one first. */
const TURNS: Partial<Record<Track, Track>> = { 'the-old-tower-inn': 'title-choir', 'the-bards-tale': 'build-choir', battle: 'siege-choir', 'victory-theme': 'triumph-theme' };
/** Survival waves from here on fight to the last-stand song. */
export const LAST_STAND = 8;
type Track = keyof typeof levels;
type Scene = {
  screen: Screen;
  phase: Phase;
  sid: string;
  playing: boolean;
  ledger: { left: number } | null;
  rec: { scenario: { objective: boolean }; result: { tick: number; won: boolean } | null } | null;
  sv?: { wave: number } | null;
};

/** The music carries a film, so it is louder there than under a siege that is being played. */
export const filmVolume = (music: number) => Math.min(1, music / 100 * 2);

export function scoreFor(s: Scene, cursor: number): Track | null {
  if (s.screen !== 'play') return 'the-old-tower-inn';
  if (s.phase === 'build') return 'the-bards-tale';
  const result = s.rec?.result;
  // The worker runs ahead of playback. Never announce a result before it is visible.
  if (result && s.rec?.scenario.objective && (s.phase === 'review' || cursor >= result.tick)) {
    return result.won ? 'victory-theme' : 'defeat-theme';
  }
  if (s.phase === 'review') return 'the-bards-tale';
  if (!s.playing) return null;
  if (s.sid === 'long' && !s.ledger?.left) return 'the-bards-tale';
  return s.sid === 'survival' && (s.sv?.wave ?? 0) >= LAST_STAND ? 'last-stand' : 'battle';
}

/** Stream one song at a time. Keep the same media element across user gestures and scene changes. */
export function mountMusic() {
  const song = new Audio();
  let bus: ReturnType<typeof connectMusic> | undefined;
  let current: Track | null = null, wanted: Track | null = null;
  let volume = 0;
  let change: number | undefined;
  const score = new Score(); let band: Conductor | null = null;
  // Sieges take turns between the two battle songs, the player's own first.
  // How often each song's place has come up. A pause or new orders do not count, only arriving there from another song.
  const visits: Partial<Record<Track, number>> = {}; let last: Track | null = null;

  function start() {
    if (!wanted || !bus) return;
    if (current !== wanted) {
      current = wanted;
      song.loop = !current.endsWith('-theme');
      song.src = new URL(`music/${current}.mp3`, document.baseURI).href;
      bus.gain.gain.value = 0;
    }
    // Endings play once, even if the player pauses or changes the volume.
    if (!song.ended && song.paused) void song.play().catch(() => {});
    bus.gain.gain.setTargetAtTime(levels[current] * volume, bus.context.currentTime, 0.15);
  }

  function sync() {
    if (!bus) return;
    const s = useGame.getState();
    const on = s.sound && s.music && !document.hidden && !s.filming; // a film is not made at the speed of a song
    // the last piece of a film plays on under the result
    const film = on && s.rec && (s.playing && (s.cinema || camOf(s) === 'movie') || band?.over && (s.phase === 'review' ? !s.playing : s.rec.result));
    if (film) { score.volume(filmVolume(s.music)); band ??= new Conductor(); const q = band.over && !s.playing ? null : band.hear(moodAt(s.rec!, player.cursor), score.at); if (q) score.play(q); } else if (band) { score.stop(); band = null; }
    let next = on && !film ? scoreFor(s, player.cursor) : null;
    if (next && next !== last) { visits[next] = (visits[next] ?? 0) + 1; last = next; }
    const alt = next && TURNS[next]; if (alt && visits[next!]! % 2) next = alt;
    const story = s.screen === 'campaign' && (s.journey.screen === 'before' || s.journey.screen === 'after');
    const mix = s.music / 100 * (story ? 0.4 : 1);
    if (next === wanted && volume === mix) return;
    wanted = next;
    volume = mix;
    window.clearTimeout(change);
    if (!next) {
      song.pause();
      return;
    }
    if (current && current !== next && !song.paused) {
      bus.gain.gain.setTargetAtTime(0, bus.context.currentTime, 0.085);
      change = window.setTimeout(start, 360);
    } else start();
  }

  function unlock() {
    try {
      if (!bus) {
        bus = connectMusic(song);
        sync();
      } else if (wanted && current === wanted && song.paused && !song.ended) {
        start();
      }
      if (bus.context.state === 'suspended') void bus.context.resume().catch(() => {});
    } catch { /* Browsers without Web Audio can still play the game. */ }
  }

  const unsubscribe = useGame.subscribe(sync);
  window.addEventListener('click', unlock);
  window.addEventListener('keydown', unlock);
  window.addEventListener('lb-tick', sync);
  document.addEventListener('visibilitychange', sync);
  return () => {
    unsubscribe();
    window.removeEventListener('click', unlock);
    window.removeEventListener('keydown', unlock);
    window.removeEventListener('lb-tick', sync);
    document.removeEventListener('visibilitychange', sync);
    window.clearTimeout(change);
    score.stop();
    song.pause();
    song.removeAttribute('src');
    song.load();
    bus?.source.disconnect();
    bus?.gain.disconnect();
  };
}
