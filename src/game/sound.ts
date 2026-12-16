import { useGame } from './store.ts';
// Every sound is synthesised. The bell tone is reserved for a win.
type Name = 'snap' | 'crack' | 'creak' | 'scrape' | 'thud' | 'knock' | 'whoosh' | 'bell' | 'horn';
let ctx: AudioContext | null = null,
  noise: AudioBuffer | null = null;
const lastAt: Record<string, number> = {};
export function play(n: Name, vol: number) {
  if (!useGame.getState().sound) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const c = ctx,
      t = c.currentTime;
    if (t - (lastAt[n] ?? -1) < 0.05) return;
    lastAt[n] = t;
    if (!noise) {
      noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const hiss = (f: number, q: number, len: number, g: number, at = 0, type: BiquadFilterType = 'bandpass', to = f) => {
      const s = c.createBufferSource(),
        b = c.createBiquadFilter(),
        a = c.createGain();
      s.buffer = noise;
      b.type = type;
      b.Q.value = q;
      b.frequency.setValueAtTime(f, t + at);
      b.frequency.exponentialRampToValueAtTime(to, t + at + len);
      a.gain.setValueAtTime(g * vol, t + at);
      a.gain.exponentialRampToValueAtTime(0.0001, t + at + len);
      s.connect(b).connect(a).connect(c.destination);
      s.start(t + at, Math.random() * 0.5, len + 0.05);
    };
    const tone = (f: number, len: number, g: number, type: OscillatorType = 'sine', to = f, at = 0) => {
      const o = c.createOscillator(),
        a = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t + at);
      o.frequency.exponentialRampToValueAtTime(to, t + at + len);
      a.gain.setValueAtTime(0.0001, t + at);
      a.gain.exponentialRampToValueAtTime(g * vol, t + at + 0.008);
      a.gain.exponentialRampToValueAtTime(0.0001, t + at + len);
      o.connect(a).connect(c.destination);
      o.start(t + at);
      o.stop(t + at + len + 0.02);
    };
    if (n === 'snap') {
      hiss(2400, 0.8, 0.07, 0.9);
      hiss(900, 1.2, 0.16, 0.6, 0.02);
      hiss(1700, 2, 0.05, 0.5, 0.07);
      tone(150, 0.14, 0.4, 'triangle', 70);
    } else if (n === 'crack') {
      hiss(3600, 0.7, 0.05, 0.7);
      hiss(500, 0.8, 0.3, 0.6, 0.01, 'lowpass');
      tone(90, 0.22, 0.5, 'sine', 45);
    } else if (n === 'creak') {
      for (let i = 0; i < 6; i++) hiss(620 - i * 40, 14, 0.06, 0.9, i * 0.045);
    } else if (n === 'scrape') hiss(700, 1.5, 0.28, 0.35, 0, 'bandpass', 350);
    else if (n === 'thud') {
      tone(110, 0.16, 0.5, 'sine', 50);
      hiss(300, 0.7, 0.1, 0.3, 0, 'lowpass');
    } else if (n === 'knock') {
      tone(230, 0.07, 0.35, 'triangle', 150);
      hiss(900, 2, 0.04, 0.25);
    } else if (n === 'whoosh') hiss(300, 1, 0.7, 0.25, 0, 'bandpass', 1300);
    else if (n === 'horn') {
      tone(146, 0.9, 0.16, 'sawtooth', 130);
      tone(98, 1.1, 0.16, 'sawtooth', 87, 0.05);
    } else [1, 2, 2.4, 3, 4.5, 5.33].forEach((m, i) => tone(233 * m, 4.2 / (1 + i * 0.5), 0.26 / (1 + i * 0.7)));
  } catch {
    /* sound is optional */
  }
}
