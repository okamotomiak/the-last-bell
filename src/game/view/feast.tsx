'use client';
// ?feast plays the Prologue's opening shot in the engine: a scripted camera over a staged yard, with the king's line.
// ponytail: one hard-coded shot to compare against an AI-filmed version; a cutscene format comes later if this wins.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { SCENARIOS } from '../../sim/scenarios.ts';
import type { V3 } from '../../sim/model.ts';
import { player, useGame } from '../store.ts';
import { live } from './live.ts';
import Scene from '../Scene.tsx';
import { act, burn } from './gallery.tsx';
import { keepLook } from './variety.ts';
import { Show } from './show.ts';

const LINES = [
  { at: 1.0, to: 4.4, who: 'Aldwyn', text: 'Tomorrow the Old Bell rings for Teodor.' },
  { at: 4.6, to: 9.8, who: 'Aldwyn', text: 'Both my sons will hold its ropes. One to be crowned, one to stand beside him.' },
  { at: 10.2, to: 13.2, who: 'Aldwyn', text: 'That is how Edrun has always been kept.' },
];
/** Camera keys: seconds, eye, look. */
const KEYS: [number, V3, V3][] = [
  [0, [0, 6.5, 9], [0, 1, -4]],
  [5, [0.8, 2.4, 1.6], [0, 1.3, -4.6]],
  [10, [1.2, 1.6, -2.2], [0, 1.4, -4.6]],
  [14, [0.5, 1.2, -4.0], [0, 2.3, -7.5]],
];
const ease = (x: number) => x * x * (3 - 2 * x), A = new THREE.Vector3(), B = new THREE.Vector3();
// 'goodwife' is a model, not a sim unit type: the view draws it as the woman villager.
const WIFE = 'goodwife' as 'villager';
const START = 90; // the tick at t = 0 in a Show
/** ?feast&at=6 holds the camera at second 6, for stills. window.lbFeast(s) moves the hold, for frame-by-frame capture. */
let HOLD = typeof location !== 'undefined' && new URLSearchParams(location.search).has('at') ? +new URLSearchParams(location.search).get('at')! : null;

function stage() {
  const g = new Show({ ...SCENARIOS.sandbox, weather: { sky: 'dusk', rain: 0, wind: [1, 1] } });
  // the high table: boards on stones, the king behind it
  for (const x of [-2.6, 0, 2.6]) { g.put('stone', x - 1.05, -3.7, 90); g.put('stone', x + 1.05, -3.7, 90); g.put('plank', x, -3.7); }
  // The family keeps the looks they were designed in; the hall gets the twelve approved variations.
  keepLook(g.man('captain', 'home', 0, -4.6, 0));      // Aldwyn
  keepLook(g.man('knight', 'home', -1.3, -4.5, 12));   // Teodor
  keepLook(g.man('guard', 'home', 1.4, -4.5, -12));    // Varen
  keepLook(g.man(WIFE, 'home', -2.5, -4.4, 20));       // Ilse
  // the hall: folk down both sides facing the aisle, a fire at its foot
  [-0.4, -1.6, -2.8].forEach((z, i) => [-1, 1].forEach(sx => g.man((i + sx) % 2 ? 'villager' : WIFE, 'home', sx * 3, z, sx * -90 + 25 * sx)));
  [-5, 5].forEach((x, i) => g.man('guard', 'home', x, -5.2, i ? -30 : 30, act(8, 4)));
  for (const yaw of [0, 60, 120]) g.put('beam', 0, 1.6, yaw, {}, burn());
  return g.make();
}

function Film({ t0 }: { t0: number | null }) {
  const { camera } = useThree();
  useFrame(() => {
    const o = live.orbit as unknown as { enabled: boolean; target: THREE.Vector3; update(): void } | null;
    const s = HOLD ?? (t0 === null ? 0 : (performance.now() - t0) / 1000), i = Math.max(0, KEYS.findIndex(k => k[0] > s) - 1), last = s >= KEYS[KEYS.length - 1][0];
    const [ta, ea, la] = KEYS[last ? KEYS.length - 1 : i], [tb, eb, lb] = KEYS[last ? KEYS.length - 1 : i + 1], u = last ? 1 : ease((s - ta) / (tb - ta));
    camera.position.copy(A.set(...ea).lerp(B.set(...eb), u));
    const look = A.set(...la).lerp(B.set(...lb), u);
    if (o) { o.enabled = false; o.target.copy(look); }
    camera.lookAt(look);
  });
  return null;
}

export default function Feast() {
  const rec = useMemo(stage, []), [t0, setT0] = useState<number | null>(null), [now, setNow] = useState(0), voice = useRef<HTMLAudioElement>(null);
  useEffect(() => { Object.assign(window, { lbFeast: (s: number) => { HOLD = s; player.cursor = START + Math.round(s * 60); player.jumped++; } }); }, []);
  useEffect(() => { player.cursor = START; player.jumped++; useGame.setState({ screen: 'play', phase: 'review', rec, bp: rec.blueprint, playing: false, quality: 'high', cinema: false }); }, [rec]);
  useEffect(() => { if (t0 === null) return; const id = setInterval(() => setNow((performance.now() - t0) / 1000), 100); return () => clearInterval(id); }, [t0]);
  const play = () => { player.cursor = START; player.jumped++; useGame.setState({ playing: true }); setTimeout(() => voice.current?.play().catch(() => {}), 1000); setT0(performance.now()); };
  const line = [...LINES].reverse().find(l => t0 !== null && now >= l.at && now < l.to);
  return (
    <main className="h-dvh w-full relative overflow-hidden bg-black">
      <Scene scenario={rec.scenario}><Film t0={t0} /></Scene>
      <div className="absolute inset-x-0 top-0 h-[9%] bg-black pointer-events-none" />
      <div className="absolute inset-x-0 bottom-0 h-[9%] bg-black pointer-events-none" />
      {line && <p className="absolute inset-x-0 bottom-[12%] text-center text-white text-xl drop-shadow-[0_2px_4px_#000] pointer-events-none px-6"><b className="text-amber-200">{line.who}:</b> {line.text}</p>}
      {HOLD === null && (t0 === null || now > 15) && <button onClick={play} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded bg-black/70 px-6 py-3 text-white text-lg">{t0 === null ? 'Play the feast' : 'Play again'}</button>}
      <audio ref={voice} src="/cinema/feast-aldwyn.mp3" preload="auto" />
    </main>
  );
}
