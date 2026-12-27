'use client';
// Orbit, pan, zoom, keys, framing and the replay film.
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { OrbitControls as Orbit } from 'three-stdlib';
import type { Scenario, V3 } from '../../sim/model.ts';
import { clamp } from '../../sim/math.ts';
import { isPlacing } from '../editing.ts';
import { player, useGame } from '../store.ts';
import { alive, frameAt, placeAt, rootId, terrainAt } from '../recording.ts';
import { findCollapse, shotAt, speedAt, type Cinema } from './cinema.ts';
import { meaning, typing } from '../keys.ts';
import { calm, live } from './live.ts';
import { Operator, lens } from './operator.ts';
import { landHeight } from './world.ts';

// lets ?debug aim the camera from a script
if (typeof window !== 'undefined' && 'lb' in window) Object.assign(window.lb as object, { live });
const P = new THREE.Vector3(), D = new THREE.Vector3(), R = new THREE.Vector3(), F = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), S = new THREE.Spherical(), FOV = 40;
/** Pulls back along a direction until the castle, the bell and the way in all fit, whatever the shape of the window. */
export function frame(s: Scenario, aspect: number, side: boolean, cam = new THREE.PerspectiveCamera(FOV, aspect, 0.1, 900)) {
  if (s.view && !side) { const L = s.view.look, k = Math.max(1, 1.5 / aspect), e = s.view.eye.map((v, i) => L[i] + (v - L[i]) * k) as V3; return { look: L, eye: e, d: Math.hypot(e[0] - L[0], e[1] - L[1], e[2] - L[2]) }; }
  const b = s.build, e = s.bell, want: V3[] = side ? [[b.x0, 0, b.z1], [b.x1, 0, b.z1], [b.x0, 4, b.z0], [b.x1, 4, b.z0]] : [[b.x0, 0, b.z1], [b.x1, 0, b.z1], [b.x0, 2.6, b.z0], [b.x1, 2.6, b.z0], [e[0] - 1.6, e[1] + 3, e[2]], [e[0] + 1.6, e[1] + 3, e[2]], [e[0], 0, Math.min(s.entry.z0, b.z1 + 2)]];
  const own = want.length; let far = b.z1; if (!side) for (const g of s.engines ?? []) { const z = Math.min(g.z, b.z1 + 11); want.push([g.x, 0.6, z]); far = Math.max(far, z); } /* not all the way for far ones: that shrinks the castle to a toy */ const look = new THREE.Vector3((b.x0 + b.x1) / 2, side ? 1.4 : 0.6, side ? (b.z0 + b.z1) / 2 : (e[2] + b.z1) / 2 + 0.6 + (far - b.z1) * 0.45), dir = side ? D.set(0.001, 0.1, 1) : D.set(s.steep ? 0.08 : 0.26, s.steep ?? 0.66, 1); dir.normalize(); cam.aspect = aspect; cam.fov = FOV; cam.updateProjectionMatrix(); let d = 6;
  for (; d < 140; d += 0.5) { cam.position.copy(look).addScaledVector(dir, d); cam.lookAt(look); cam.updateMatrixWorld(); if (want.every((w, i) => { P.set(...w).project(cam); return Math.abs(P.x) < 0.9 && P.y < 0.86 && P.y > (i < own ? -0.9 : -0.68) && P.z < 1; })) break; }
  return { look: look.toArray() as V3, eye: cam.position.toArray() as V3, d };
}
/** Where a spot in the yard is in the picture: 0, 0 is the top left corner and 1, 1 the bottom right. */
export const onScreen = (p: V3): [number, number] | null => { const cam = (live.orbit as Orbit | null)?.object; if (!cam) return null; P.set(...p).project(cam); return [(P.x + 1) / 2, (1 - P.y) / 2]; };
const WAY: Record<string, [number, number]> = { ahead: [0, 1], back: [0, -1], left: [-1, 0], right: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
export function CameraRig({ s }: { s: Scenario }) {
  const side = useGame(q => q.side), cinema = useGame(q => q.cinema), home0 = useGame(q => q.home), playing = useGame(q => q.screen === 'play'), ctl = useRef<Orbit>(null), { camera, size, gl } = useThree(), aspect = size.width / Math.max(1, size.height), home = useRef(30), off = useRef(new THREE.Vector3()), film = useRef<{ c: Cinema; eye: THREE.Vector3; look: THREE.Vector3 } | null>(null), out = useMemo(() => ({ eye: [0, 0, 0] as V3, look: [0, 0, 0] as V3, fov: FOV }), []), shape = aspect < 0.9 ? 0 : aspect < 1.35 ? 1 : 2;
  const trembling = useRef(0), framed = useRef(''), left = useRef(-1e9), wide = useRef<() => ReturnType<typeof frame>>(() => frame(s, aspect, false)), operator = useMemo(() => new Operator(() => wide.current()), []);
  useEffect(() => { let was: ReturnType<typeof frame> | null = null; wide.current = () => was ??= frame(s, aspect, false); }, [s, aspect]);
  useEffect(() => { // first person: a drag turns the head and the wheel narrows the view. In a film any touch gives the camera back
    const el = gl.domElement, T = operator.turned; let held = -1, x = 0, y = 0;
    const down = (e: PointerEvent) => { if (live.eyes) { held = e.pointerId; x = e.clientX; y = e.clientY; } }, up = () => { held = -1; };
    const move = (e: PointerEvent) => { if (e.pointerId !== held || !live.eyes) return; const k = T.fov * Math.PI / 180 / Math.max(1, el.clientHeight) * 1.4; T.yaw = clamp(T.yaw + (e.clientX - x) * k, -2.7, 2.7); T.pitch = clamp(T.pitch + (e.clientY - y) * k, -1.2, 1.2); T.idle = 0; x = e.clientX; y = e.clientY; };
    const wheel = (e: WheelEvent) => { const g = useGame.getState(); if (live.eyes) T.fov = clamp(T.fov * Math.exp(e.deltaY * 0.0008), 28, 78); else if (g.cam === 'movie' && !g.filming) g.set({ cam: 'free', reel: null }); };
    el.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); el.addEventListener('wheel', wheel, { passive: true });
    return () => { el.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel); };
  }, [gl, operator]);
  const framing = useRef({ panel: null as HTMLElement | null, width: 0, height: 0, inset: 0, away: false, big: false });
  useEffect(() => { player.focus = null; }, [home0, side]);
  useEffect(() => { const f = frame(s, aspect, side), o = ctl.current, key = [side, s.id, s.land, home0, playing].join(); home.current = f.d; const same = framed.current === key; framed.current = key; if (same && performance.now() - left.current < 1500) return; /* only the window changed shape around a film */ camera.position.set(...f.eye); if (camera instanceof THREE.PerspectiveCamera) { camera.fov = FOV; camera.updateProjectionMatrix(); } o?.target.set(...f.look); o?.update(); }, [side, s.id, s.land, shape, home0, playing]); // eslint-disable-line
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const g = useGame.getState(), el = e.target as HTMLElement, arrow = e.code.startsWith('Arrow'); if (e.defaultPrevented || e.isComposing || el.closest('button,summary,a') || typing(el) || e.metaKey || e.ctrlKey || e.altKey || g.dialog || g.leaving || g.ending || !['play', 'guide'].includes(g.screen) || el.closest('.menu[open]')) return;
      if (g.filming) { if (g.cinema && e.code === 'Escape') g.set({ cinema: false }); return; } if (g.cinema && e.code !== 'Space') g.set({ cinema: false }); const mine = () => { if (g.cam !== 'free') g.set({ cam: 'free', reel: null }); }, id = arrow ? e.key : meaning(e, 'build', g.own, g.single);
      if (id && WAY[id] && !(arrow && (g.phase === 'review' || (g.phase === 'build' && g.sel) || isPlacing(g.tool) || el.matches('input,[role=slider]')))) { mine(); live.keys.set(e.code, WAY[id]); if (arrow) e.preventDefault(); }
      if (id === 'focus') { mine(); focusSelected(); } if (id === 'yard') { mine(); const f = frame(s, aspect, g.side); camera.position.set(...f.eye); ctl.current?.target.set(...f.look); player.focus = null; }
    }, up = (e: KeyboardEvent) => live.keys.delete(e.code), blur = () => live.keys.clear();
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur); return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); live.keys.clear(); };
  }, [s, aspect, camera]);
  useEffect(() => { // the film takes over and hands the camera back
    const g = useGame.getState(), o = ctl.current; if (!cinema || !g.rec?.frames.length || !o) return; const c = findCollapse(g.rec); film.current = { c, eye: camera.position.clone(), look: o.target.clone() }; o.enabled = false; player.cursor = c.fromTick; player.jumped++; player.focus = null; g.set({ playing: true });
    return () => { const f = film.current; film.current = null; live.film = null; o.enabled = true; if (f) { camera.position.copy(f.eye); o.target.copy(f.look); if (camera instanceof THREE.PerspectiveCamera) { camera.fov = FOV; camera.updateProjectionMatrix(); } o.update(); } };
  }, [cinema, camera]);
  const edge = useGame(g => g.edge);
  useEffect(() => { // the mouse at the edge of the window moves the view, like a held key
    if (!edge) return; const rim = 10, off = () => { live.keys.delete('edge'); };
    const at = (e: PointerEvent) => {
      const g = useGame.getState(), x = e.clientX < rim ? -1 : e.clientX >= innerWidth - rim ? 1 : 0, z = e.clientY < rim ? 1 : e.clientY >= innerHeight - rim ? -1 : 0;
      if (e.pointerType !== 'mouse' || (!x && !z) || g.screen !== 'play' || g.cam !== 'free' || (e.buttons && !live.busy) || document.querySelector('dialog[open],[role=dialog]')) off(); else live.keys.set('edge', [x, z]);
    };
    window.addEventListener('pointermove', at); document.documentElement.addEventListener('mouseleave', off); return () => { off(); window.removeEventListener('pointermove', at); document.documentElement.removeEventListener('mouseleave', off); };
  }, [edge]);
  useFrame((now, raw) => {
    const o = ctl.current, aspect = now.size.width / Math.max(1, now.size.height), dt = Math.min(raw, 0.1), g = useGame.getState(); if (!o) return; live.orbit = o; camera.position.sub(off.current); off.current.set(0, 0, 0); const f = film.current, led = !f && operator.step(s, camera as THREE.PerspectiveCamera, o, raw, aspect); if (led) left.current = performance.now(); else if (!f) lens(camera as THREE.PerspectiveCamera, camera instanceof THREE.PerspectiveCamera ? FOV + (camera.fov - FOV) * Math.exp(-dt * 7) : FOV);
    if (f) { shotAt(f.c, player.cursor, calm(), out); camera.position.set(...out.eye); camera.position.y = Math.max(camera.position.y, landHeight(s, camera.position.x, camera.position.z) + 0.5); camera.lookAt(...out.look); if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - out.fov) > 0.01) { camera.fov = out.fov; camera.updateProjectionMatrix(); } live.film = speedAt(player.cursor, f.c.peak); if (player.cursor >= f.c.toTick - 0.5) { live.reelDone?.(); g.set({ cinema: false, playing: false, speed: 1 }); } }
    if (f || led) { live.pinch.x = live.pinch.y = live.pinch.turn = live.pinch.tilt = 0; live.pinch.k = 1; }
    if (!f && !led) {
      o.enabled = !live.busy; if (live.keys.size) { let x = 0, z = 0; for (const k of live.keys.values()) { x += k[0]; z += k[1]; } camera.getWorldDirection(F); F.y = 0; F.normalize(); R.crossVectors(F, UP); const v = dt * Math.max(4, camera.position.distanceTo(o.target) * 0.8); P.set(0, 0, 0).addScaledVector(R, x * v).addScaledVector(F, z * v); o.target.add(P); camera.position.add(P); player.focus = null; }
      const z2 = live.pinch; if (z2.x || z2.y || z2.k !== 1 || z2.turn || z2.tilt) { // fingers: the ground stays under them
        P.copy(camera.position).sub(o.target); const d = P.length(), n = clamp(d * z2.k, o.minDistance, home.current * 1.7), px = (2 * d * Math.tan((FOV * Math.PI) / 360)) / size.height; camera.getWorldDirection(F); const steep = Math.max(0.35, -F.y); F.y = 0; F.normalize(); R.crossVectors(F, UP); camera.position.copy(o.target).addScaledVector(P, n / d); P.set(0, 0, 0).addScaledVector(R, -z2.x * px).addScaledVector(F, (z2.y * px) / steep); camera.position.add(P); o.target.add(P);
        if (z2.turn || z2.tilt) { S.setFromVector3(P.copy(camera.position).sub(o.target)); S.theta += z2.turn; S.phi = clamp(S.phi - z2.tilt * 2.2 / size.height, .06, Math.PI / 2 - .03); camera.position.copy(o.target).add(P.setFromSpherical(S)); camera.lookAt(o.target); }
        if (z2.x || z2.y) player.focus = null; z2.x = z2.y = z2.turn = z2.tilt = 0; z2.k = 1;
      }
      // A deliberate focus follows the soldier. Replay events stay at
      // the point of impact even if the selected soldier has moved on.
      const focus = player.focus, follow = focus && !Array.isArray(focus) ? focus : null;
      const body = follow && g.rec?.bodies[follow.slot];
      const point = Array.isArray(focus) ? focus
        : follow && g.rec && g.sel === follow.id && body?.id === follow.id && alive(body, player.cursor)
          ? placeAt(g.rec, body.slot, frameAt(g.rec, player.cursor)) : null;
      if (!point) player.focus = null;
      else {
        P.set(...point);
        // Aim at the centre of the visible yard. The inspector changes
        // sides on short screens and the review column is outside the canvas.
        const panel = gl.domElement.closest('.stage')?.querySelector<HTMLElement>('.inspect');
        const last = framing.current;
        if (panel && (last.panel !== panel || last.away !== (panel.dataset.away === 'true') || last.big !== g.big || size.width !== last.width || size.height !== last.height)) {
          const box = panel.getBoundingClientRect(), canvas = gl.domElement.getBoundingClientRect();
          const left = box.left + box.width / 2 < canvas.left + canvas.width / 2;
          const inset = left ? box.right - canvas.left : box.left - canvas.right;
          framing.current = { panel, width: size.width, height: size.height, inset, away: panel.dataset.away === 'true', big: g.big };
        }
        if (panel) {
          const scale = camera.position.distanceTo(o.target) * Math.tan(FOV * Math.PI / 360);
          R.set(1, 0, 0).applyQuaternion(camera.quaternion);
          P.addScaledVector(R, -framing.current.inset * scale / Math.max(1, size.height));
        }
        P.sub(o.target);
        const done = P.length() < .05;
        P.multiplyScalar(done || calm() ? 1 : 1 - Math.exp(-dt * 7));
        o.target.add(P); camera.position.add(P);
        if (done && !follow) player.focus = null;
      }
      const y = s.yard, t = o.target, tx = clamp(t.x, y.x0, y.x1), ty = clamp(t.y, 0, 6), tz = clamp(t.z, y.z0, y.z1 + 22); // out to the trebuchets
      camera.position.x += tx - t.x; camera.position.y += ty - t.y; camera.position.z += tz - t.z; t.set(tx, ty, tz); o.maxDistance = home.current * 1.7; o.update();
      let low = landHeight(s, camera.position.x, camera.position.z) + 0.5; for (const b of g.rec && s.fixed && g.phase !== 'build' ? terrainAt(g.rec, player.cursor) : s.terrain) if (Math.abs(camera.position.x - b.c[0]) < b.h[0] + 0.5 && Math.abs(camera.position.z - b.c[2]) < b.h[2] + 0.5) low = Math.max(low, b.c[1] + b.h[1] + 0.5); if (camera.position.y < low) { camera.position.y = low; camera.lookAt(t); }
    }
    if (live.shake > 0) { live.shake = Math.max(0, live.shake - dt); if (g.shake && g.playing && !calm()) { const k = live.shake * live.shake * 1.6, a = trembling.current += dt; off.current.set(Math.sin(a * 61) * k, Math.sin(a * 73 + 1) * k, Math.sin(a * 57 + 2) * k); camera.position.add(off.current); } }
    live.eye[0] = camera.position.x; live.eye[1] = camera.position.y; live.eye[2] = camera.position.z;
  }, -2);
  useFrame((_, raw) => { if (ctl.current && camera instanceof THREE.PerspectiveCamera) operator.through(camera, ctl.current, raw); }, -.5);
  return <OrbitControls ref={ctl} makeDefault maxPolarAngle={Math.PI / 2 - 0.03} minDistance={2.5} enableDamping={false}
    rotateSpeed={Math.min(.72, size.height / 1320)} onStart={() => { player.focus = null; }}
    zoomSpeed={0.8} mouseButtons={{ LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN }} touches={{ ONE: THREE.TOUCH.ROTATE }} />;
}
/** Glides the camera to whatever is selected. */
export function focusSelected() {
  const g = useGame.getState(), id = g.sel; if (!id) return; const p = g.bp.pieces.find(x => x.id === id) ?? g.bp.units?.find(x => x.id === id); if (g.phase === 'build') { if (p) player.focus = [p.x, p.y, p.z]; return; }
  const r = g.rec; if (!r) return; const b = r.bodies.find(x => x && (x.id === id || rootId(x.id) === id) && alive(x, player.cursor)); if (b) player.focus = b.kind === 'unit' ? { id, slot: b.slot } : placeAt(r, b.slot, frameAt(r, player.cursor));
}
