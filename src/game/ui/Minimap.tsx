'use client';
// The yard from above during a battle: people, raiders, engines, what is built and what the camera sees. A click or a drag looks there, a right click sends
// the selected soldiers there. The bell is at the top, as in the first view of every yard.
import { useEffect, useMemo, useRef, type PointerEvent as Press } from 'react';
import * as THREE from 'three';
import type { OrbitControls } from 'three-stdlib';
import type { Rect, Scenario, V3 } from '../../sim/model.ts';
import { alive, frameAt, pose, type Recording } from '../recording.ts';
import { play } from '../sound.ts';
import { canMove, hallOf, laterOf, march, placeKeg, squadOf, strikeAt } from '../squad.ts';
import { player, useGame } from '../store.ts';
import { isDown } from '../story.ts';
import { live } from '../view/live.ts';
import { landHeight } from '../view/world.ts';

/** Longest side in CSS pixels, metres shown around the yard, how near to a raider a right click means that raider, in pixels, and milliseconds between two pictures. */
const SIZE = 190, AROUND = 5, NEAR = 7, EVERY = 160;
const HOME = '#7fe0bd', RAID = '#ff6a47', PICKED = '#ffffff', GOLD = '#ffd27a';

/** The part of the land it shows. */
export function chartOf(s: Pick<Scenario, 'yard' | 'entry' | 'engines'>): Rect {
  const y = s.yard, e = s.entry; return { x0: Math.min(y.x0, e.x0) - AROUND, x1: Math.max(y.x1, e.x1) + AROUND, z0: y.z0 - AROUND, z1: Math.min(y.z1 + 26, Math.max(y.z1, e.z1, ...(s.engines ?? []).map(g => g.z))) + AROUND };
}
/** The land itself, drawn once: brown for the yard, green for grass around it, dark for rock and high ground. */
function ground(s: Scenario, c: Rect, w: number, h: number) {
  const el = document.createElement('canvas'), N = 2; el.width = Math.ceil(w / N); el.height = Math.ceil(h / N); const g = el.getContext('2d')!, img = g.createImageData(el.width, el.height), at = (i: number, j: number) => landHeight(s, c.x0 + (i + .5) / el.width * (c.x1 - c.x0), c.z0 + (j + .5) / el.height * (c.z1 - c.z0)), icy = s.land === 'ice' || !!s.snow;
  for (let j = 0; j < el.height; j++) for (let i = 0; i < el.width; i++) {
    const y = at(i, j), slope = Math.abs(at(i + 1, j) - y) + Math.abs(at(i, j + 1) - y), X = c.x0 + (i + .5) / el.width * (c.x1 - c.x0), Z = c.z0 + (j + .5) / el.height * (c.z1 - c.z0), Q = s.yard, inside = X > Q.x0 && X < Q.x1 && Z > Q.z0, high = Math.min(1, Math.max(0, y - .6) / 1.2), rock = Math.min(1, Math.max(slope * .6, high * .75)), up = Math.min(1, Math.max(0, y) / 9), wet = y < -.6, a = wet ? [38, 66, 84] : icy ? [150, 166, 176] : inside ? [112, 101, 68] : [76, 90, 54], b = icy ? [96, 112, 126] : [70, 74, 66], o = (j * el.width + i) * 4;
    for (let k = 0; k < 3; k++) img.data[o + k] = (a[k] + (b[k] - a[k]) * rock) * (.82 + up * .4); img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0); return el;
}
const RAY = new THREE.Raycaster(), AT = new THREE.Vector2(), HIT = new THREE.Vector3(), FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), buf = new Float32Array(8);
/** Where the camera looks on level ground, corner by corner. */
function sight(cam: THREE.Camera): [number, number][] {
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => { RAY.setFromCamera(AT.set(x, y), cam); const d = RAY.ray.direction, far = 90; const hit = d.y < -.02 ? RAY.ray.intersectPlane(FLOOR, HIT) : null; if (hit && hit.distanceTo(RAY.ray.origin) < far) return [hit.x, hit.z]; const L = Math.hypot(d.x, d.z) || 1; return [RAY.ray.origin.x + d.x / L * far, RAY.ray.origin.z + d.z / L * far]; });
}

export function Minimap() {
  const on = useGame(g => g.minimap && g.phase === 'run' && g.cam !== 'movie' && !!g.rec), s = useGame(g => g.rec?.scenario); return on && s ? <Chart key={s.id} s={s} /> : null;
}
function Chart({ s }: { s: Scenario }) {
  const el = useRef<HTMLCanvasElement>(null), c = useMemo(() => chartOf(s), [s]), k = SIZE / Math.max(c.x1 - c.x0, c.z1 - c.z0), W = Math.round((c.x1 - c.x0) * k), H = Math.round((c.z1 - c.z0) * k), held = useRef(false);
  const X = (x: number) => (x - c.x0) * k, Y = (z: number) => (z - c.z0) * k;
  useEffect(() => {
    const cv = el.current!, dpr = Math.min(2, devicePixelRatio || 1), g = cv.getContext('2d')!, land = ground(s, c, W * dpr, H * dpr); cv.width = W * dpr; cv.height = H * dpr;
    const dot = (x: number, z: number, r: number, fill: string, ring?: string) => { g.beginPath(); g.arc(X(x), Y(z), r, 0, 7); g.fillStyle = fill; g.fill(); if (ring) { g.strokeStyle = ring; g.lineWidth = 1.5; g.stroke(); } };
    const draw = () => {
      const G = useGame.getState(), r = G.rec; if (!r || document.hidden) return; const t = player.cursor, fi = frameAt(r, t), picked = new Set(squadOf(G)); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(land, 0, 0, W, H);
      const people: Parameters<typeof dot>[] = [], first: Parameters<typeof dot>[] = [];
      for (const b of r.bodies) {
        if (!b || !alive(b, t) || !pose(r, b.slot, t, fi, buf)) continue; const [x, y, z, qx, qy, qz, qw] = buf;
        if (b.kind === 'unit') { if (y < -.4 || isDown(r, b.id, t)) continue; const raid = b.side === 'raid'; if (b.animal && !raid) continue; (picked.has(b.id) ? first : people).push([x, z, raid || b.type !== 'villager' ? 2.3 : 1.5, raid ? RAID : HOME, picked.has(b.id) ? PICKED : undefined]); continue; }
        if (b.kind === 'bolt' || b.kind === 'boulder' || b.kind === 'ladder') continue; const e = b.kind === 'engine', [w, d] = b.kind === 'log' ? [b.dims[0] * 2, b.dims[0] * 2] : [b.dims[0], b.dims[2]];
        g.save(); g.translate(X(x), Y(z)); g.rotate(-Math.atan2(2 * (qw * qy + qx * qz), 1 - 2 * (qy * qy + qx * qx))); g.fillStyle = b.kind === 'bell' ? GOLD : e ? (b.side === 'raid' ? RAID : HOME) : b.kind === 'stone' ? '#c3bfb1' : b.kind === 'building' ? '#d0a468' : '#a97e4d'; const pw = Math.max(1.5, w * k), pd = Math.max(1.5, d * k); g.fillRect(-pw / 2, -pd / 2, pw, pd); g.restore();
      }
      dot(s.bell[0], s.bell[2], 3.4, GOLD, '#3a2c14'); for (const p of people) dot(...p); for (const p of first) dot(...p);
      g.lineWidth = 1.2; g.strokeStyle = HOME; g.setLineDash([3, 2]); for (const legs of laterOf(r, [...picked], t)) { g.beginPath(); for (const l of legs) if (l.type === 'move') g.lineTo(X(l.x), Y(l.z)); g.stroke(); } g.setLineDash([]);
      const cam = (live.orbit as unknown as OrbitControls | null)?.object; if (cam) { g.beginPath(); for (const [x, z] of sight(cam)) g.lineTo(X(x), Y(z)); g.closePath(); g.strokeStyle = 'rgba(255,248,226,.9)'; g.lineWidth = 1.3; g.stroke(); }
    };
    draw(); const id = setInterval(draw, EVERY); return () => clearInterval(id);
  }, [s, c, W, H]); // eslint-disable-line react-hooks/exhaustive-deps

  const spot = (e: Press): V3 => { const f = el.current!.getBoundingClientRect(), x = c.x0 + (e.clientX - f.left) / f.width * (c.x1 - c.x0), z = c.z0 + (e.clientY - f.top) / f.height * (c.z1 - c.z0); return [x, landHeight(s, x, z), z]; };
  const lookAt = (e: Press) => { const o = live.orbit as unknown as OrbitControls | null; if (!o) return; const [x, y, z] = spot(e), dx = x - o.target.x, dz = z - o.target.z; if (useGame.getState().cam !== 'free') useGame.getState().set({ cinema: false, cam: 'free', reel: null }); player.focus = null; o.target.set(x, Math.max(0, y), z); o.object.position.x += dx; o.object.position.z += dz; };
  /** The raider a press is on. */
  const under = (e: Press, r: Recording): string | null => { const [x, , z] = spot(e), t = player.cursor, fi = frameAt(r, t); let best = NEAR / k, id: string | null = null; for (const b of r.bodies) if (b && b.side === 'raid' && (b.kind === 'unit' || b.kind === 'engine') && !b.animal && alive(b, t) && !isDown(r, b.id, t) && pose(r, b.slot, t, fi, buf) && buf[1] > -.4) { const d = Math.hypot(buf[0] - x, buf[2] - z); if (d < best) { best = d; id = b.id; } } return id; };
  const send = (e: Press, fight?: true) => { const g = useGame.getState(); if (!canMove(g) || !g.rec) return; const n = squadOf(g).length; if (!n && !hallOf(g)) return; const then = e.shiftKey || undefined, foe = n ? under(e, g.rec) : null; if (!foe || !strikeAt(foe, then)) march(spot(e), undefined, fight, then); play('knock', .25); };
  return <div className="panel chart" role="group" aria-label="Map of the yard">
    <canvas ref={el} style={{ width: W, height: H }} title="Click to look there, right click to send the selected soldiers, twice to make them run" onContextMenu={e => e.preventDefault()}
      onPointerDown={e => {
        e.preventDefault(); const g = useGame.getState(); if (e.button === 2 || (e.button === 0 && e.ctrlKey && /Mac/.test(navigator.platform))) { if (g.charging || g.aiming || g.placing) return g.set({ charging: false, aiming: false, placing: false }); return send(e); } if (e.button !== 0) return;
        if (g.placing) { placeKeg(spot(e), e.shiftKey || undefined); return g.set({ placing: false }); } if (g.charging) { send(e, true); if (!e.shiftKey) g.set({ charging: false }); return; } if (g.aiming) { const id = g.rec && under(e, g.rec); if (id) g.set({ sel: id }); return; } held.current = true; e.currentTarget.setPointerCapture(e.pointerId); lookAt(e);
      }} onPointerMove={e => { if (held.current) lookAt(e); }} onPointerUp={() => { held.current = false; }} onPointerCancel={() => { held.current = false; }} />
  </div>;
}
