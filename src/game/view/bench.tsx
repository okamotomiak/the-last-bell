'use client';
// ?bench=100&army=mixed|zombies|fantasy draws the same staged army every time, for before/after comparisons.
// Options: cam=close|wide (default wide), plain (every unit in its original look), t=seconds (freeze).
// After a 3 s warm-up it measures 6 s and leaves the numbers on window.lbBench and in the corner.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { hash } from '../../sim/math.ts';
import { player, useGame } from '../store.ts';
import { live } from './live.ts';
import Scene from '../Scene.tsx';
import { ROLES, keepLook, plainLooks } from './variety.ts';
import { actorName, seedOf } from './cast.ts';
import { act, walk } from './gallery.tsx';
import { Show, tip } from './show.ts';

const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
// ?bench&role=guard lines up one role in its twelve looks (cam=faces&half=0|1 for heads).
const ROLE = ROLES.find(r => r === Q.get('role')), FACES = Q.get('cam') === 'faces', HALF = +(Q.get('half') ?? 0);
const N = ROLE ? 12 : Math.max(1, +(Q.get('bench') || 100)), ARMY = ROLE ?? Q.get('army') ?? 'mixed', CLOSE = Q.get('cam') === 'close';
const WIFE = 'goodwife' as 'villager';
type T = Parameters<Show['man']>[0];
const HOME: T[] = ['guard', 'archer', 'mason', 'knight', 'crossbow', 'villager', WIFE];
const RAID: T[] = ['footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain', 'blackKnight', 'crew', 'torch', 'orc', 'troll', 'warg', 'zombie'];
const FANTASY: T[] = ['orc', 'orc', 'troll', 'warg', 'zombie', 'zombie'];
const START = 90;
plainLooks(Q.has('plain'));

function stage() {
  const g = new Show({ weather: { sky: 'day', rain: 0, wind: [1, 1] } });
  if (ROLE) {
    // act=strike|walk|down|work|shoot|climb|carry poses the whole line.
    const a = Q.get('act'), code = { strike: 1, shoot: 2, climb: 3, carry: 6, shield: 8, work: 14 }[a ?? ''];
    const f = a === 'walk' ? walk(0, 1, 1.2) : a === 'down' ? (time: number, p: number[]) => { const u = Math.min(1, Math.max(0, (time + .5) * 1.5)); tip(p, [1, 0, 0], -1.5 * u); p[1] -= .6 * u; p[8] = 9; } : code !== undefined ? act(code, 1.2) : undefined;
    // Villagers pick the man's or the woman's model from their id, and orcs one of three, so choose ids that give the one asked for.
    const kind = ROLE === 'goodwife' || ROLE === 'villager' ? 'villager' : ROLE.startsWith('orc') ? Q.has('bow') ? 'orcbow' : 'orc' : undefined;
    const folk = kind ? Array.from({ length: 400 }, (_, k) => `${kind}-${k + 1}`).filter(id => actorName(kind, seedOf(id)) === ROLE) : [];
    for (let i = 0; i < 12; i++) {
      const x = (i - 5.5) * (ROLE === 'troll' ? 1.6 : ROLE === 'warg' ? 1.5 : .95);
      const id = keepLook(folk.length ? (g.body('unit', kind, 'home', [.27, .6, .27], [x, .87, 2], 0, f, { id: folk[i] }), folk[i]) : g.man(ROLE as T, 'home', x, 2, 0, f), i);
      if (Q.has('hurt')) { g.wound(-1, id, 'armL', 'arrow'); g.wound(-1, id, 'head', 'cut'); }
    }
    return g.make();
  }
  const list = ARMY === 'zombies' ? ['zombie' as T] : ARMY === 'fantasy' ? FANTASY : [...HOME, ...RAID];
  const cols = Math.ceil(Math.sqrt(N * 1.6)), gap = 1.25;
  for (let i = 0; i < N; i++) {
    const t = list[i % list.length], r = Math.floor(i / cols), c = i % cols, raid = !HOME.includes(t);
    const x = (c - (cols - 1) / 2) * gap + (r % 2) * .4, z = r * gap - 4, h = hash(i, 7);
    // A spread of everyday work and fighting, the same for every run.
    const f = h < .22 ? walk(.3 * (h - .1), raid ? -1 : 1, 3, h)
      : h < .34 ? act(t === 'archer' || t === 'bowman' || t === 'crossbow' ? 2 : 1, 1.1, h)
      : h < .44 ? act(14, 1.2, h)
      : h < .52 ? act(8, 2, h)
      : h < .58 ? act(6, 1.3, h)
      : h < .62 ? (time: number, a: number[]) => { const u = Math.min(1, Math.max(0, (time + .5 + h) * 1.5)); tip(a, [1, 0, 0], -1.5 * u); a[1] -= .6 * u; a[8] = 9; }
      : h < .8 ? act(1, 1 + h * .3, h) : undefined;
    const id = g.man(t, raid ? 'raid' : 'home', x, z, raid ? 180 : 0, f);
    if (h > .9) { g.wound(-1, id, 'armL', 'arrow'); g.wound(-1, id, 'body', 'cut'); }
  }
  return g.make();
}

function Meter({ done }: { done: (r: Record<string, number>) => void }) {
  const { gl, camera } = useThree(), t0 = useRef(performance.now()), last = useRef(0), dts = useRef<number[]>([]), costs = useRef<number[]>([]), calls = useRef<number[]>([]), sent = useRef(false);
  // Stage renders the yard and its intermediate sky passes at priority 1.
  // Only read the completed canvas. The HDR targets use a different pixel format.
  const px = useMemo(() => new Uint8Array(4), []);
  useFrame(() => {
    if (sent.current || gl.getRenderTarget()) return;
    const ctx = gl.getContext();
    ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, px);
    const now = performance.now();
    if (now - t0.current > 3000) {
      costs.current.push(now - last.current);
      calls.current.push(gl.info.render.calls);
    }
  }, 2);
  useFrame(() => {
    const o = live.orbit as unknown as { enabled: boolean; target: THREE.Vector3 } | null;
    const fx = (HALF ? 1 : -1) * 2.85 * (ROLE === 'troll' ? 1.68 : ROLE === 'warg' ? 1.26 : 1), big = ROLE === 'troll' ? 1.9 : 1;
    const eye = ROLE ? (FACES ? new THREE.Vector3(fx, 1.5 * big, 6.2 * big) : new THREE.Vector3(0, 1.2 * big, 10.5 * big)) : CLOSE ? new THREE.Vector3(0, 1.9, 1.2) : new THREE.Vector3(0, 11 + N / 25, 10 + N / 18);
    const look = ROLE ? (FACES ? new THREE.Vector3(fx, 1.45 * big, 2) : new THREE.Vector3(0, .85 * big, 2)) : CLOSE ? new THREE.Vector3(0, 1.2, -3.2) : new THREE.Vector3(0, 0, -1 + N / 60);
    if (ROLE && camera instanceof THREE.PerspectiveCamera) {
      const spacing = ROLE === 'troll' ? 1.6 : ROLE === 'warg' ? 1.5 : .95;
      const halfWidth = (FACES ? 3 : 6) * spacing + .25;
      if (FACES) eye.x = look.x = (HALF ? 3 : -3) * spacing;
      eye.z = Math.max(eye.z, 2.5 + halfWidth / (camera.aspect * Math.tan(camera.getEffectiveFOV() * Math.PI / 360)));
    }
    camera.position.copy(eye); camera.lookAt(look); if (o) { o.enabled = false; o.target.copy(look); }
    if (sent.current) return;
    const now = performance.now(), age = now - t0.current;
    if (age > 3000 && last.current) dts.current.push(now - last.current);
    last.current = now;
    if (age > 9000 && !sent.current) {
      sent.current = true;
      const q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)] ?? 0, avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      done({ units: N, fps: +(1000 / avg(dts.current)).toFixed(1), frameP50: +q(dts.current, .5).toFixed(2), frameP95: +q(dts.current, .95).toFixed(2), renderMs: +avg(costs.current).toFixed(2), renderP95: +q(costs.current, .95).toFixed(2), drawCalls: Math.round(avg(calls.current)), triangles: gl.info.render.triangles, geometries: gl.info.memory.geometries, textures: gl.info.memory.textures, programs: gl.info.programs?.length ?? 0, heapMB: mem ? +(mem.usedJSHeapSize / 1048576).toFixed(1) : -1 });
    }
  });
  return null;
}

/** ?bench&play shows a recording that tools/graphics-bench hands to the page, in its own yard, one picture at a time. */
function Play() {
  const [rec, setRec] = useState<ReturnType<typeof stage> | null>(null);
  useEffect(() => { void (window as unknown as { lbBattle: Promise<ReturnType<typeof stage>> }).lbBattle.then(r => { player.cursor = +(Q.get('t') ?? 0); player.jumped++; useGame.setState({ screen: 'play', phase: 'review', rec: r, bp: r.blueprint, playing: false, quality: (Q.get('q') ?? 'high') as 'high', cinema: false, gore: true, sel: null }); Object.assign(window, { lb: { useGame, player, live } }); setRec(r); }); }, []);
  return <main className="h-dvh w-full relative overflow-hidden bg-black">{rec && <Scene scenario={rec.scenario} />}</main>;
}
export default function Bench() { return Q.has('play') ? <Play /> : <Staged />; }
function Staged() {
  const rec = useMemo(stage, []), [res, setRes] = useState<Record<string, number> | null>(null);
  useEffect(() => { player.cursor = START + Math.round(+(Q.get('t') ?? 0) * 60); player.jumped++; useGame.setState({ screen: 'play', phase: 'review', rec, bp: rec.blueprint, playing: !Q.has('t'), quality: Q.get('q') === 'low' ? 'low' : 'high', cinema: false }); }, [rec]);
  const done = (r: Record<string, number>) => { Object.assign(window, { lbBench: { army: ARMY, ...r } }); setRes(r); };
  return (
    <main className="h-dvh w-full relative overflow-hidden bg-black">
      <Scene scenario={rec.scenario}><Meter done={done} /></Scene>
      <pre id="bench" className="absolute left-2 top-2 text-xs text-white bg-black/60 p-2 pointer-events-none">{res ? JSON.stringify({ army: ARMY, ...res }, null, 1) : `measuring ${N} ${ARMY}...`}</pre>
    </main>
  );
}
