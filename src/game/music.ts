import { connectMusic } from './sound.ts';
import { player, useGame, type Phase, type Screen } from './store.ts';

// Match the recordings by loudness, leaving the warning horn and final bell in front.
const levels = {
  'the-old-tower-inn': 0.9,
  'the-bards-tale': 0.9,
  battle: 0.48,
  'siege-choir': 0.39,
  'victory-theme': 0.42,
  'defeat-theme': 0.36,
};
type Track = keyof typeof levels;
type Scene = {
  screen: Screen;
  phase: Phase;
  sid: string;
  playing: boolean;
  ledger: { left: number } | null;
  rec: { scenario: { objective: boolean }; result: { tick: number; won: boolean } | null } | null;
};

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
  return 'battle';
}

/** Stream one song at a time. Keep the same media element across user gestures and scene changes. */
export function mountMusic() {
  const song = new Audio();
  let bus: ReturnType<typeof connectMusic> | undefined;
  let current: Track | null = null, wanted: Track | null = null;
  let volume = 0;
  let change: number | undefined;
  // Sieges take turns between the two battle songs, the player's own first.
  let fights = 0, was: Phase | null = null;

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
    let next = s.sound && s.music && !document.hidden ? scoreFor(s, player.cursor) : null;
    if (s.phase === 'run' && was !== 'run') fights++; // a new siege, not a pause or new orders
    was = s.phase;
    if (next === 'battle' && fights % 2) next = 'siege-choir';
    if (next === wanted && volume === s.music / 100) return;
    wanted = next;
    volume = s.music / 100;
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
    song.pause();
    song.removeAttribute('src');
    song.load();
    bus?.source.disconnect();
    bus?.gain.disconnect();
  };
}
