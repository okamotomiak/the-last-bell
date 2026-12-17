'use client';
// Pointer input: placing, selecting, dragging, tying and removing in build mode, picking in a run.
import { useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { preview } from '../preview.ts';
import { SPEC, canFasten, contacts, isStone, pairKey, type Scenario } from '../../sim/model.ts';
import { applyGhost, cycleFastening, dragged, ghosts, isPlacing, nudged, place, removePiece, spotFor, type Aim, type Brush, type Spot } from '../editing.ts';
import { alive, frameAt, placeAt, type Recording } from '../recording.ts';
import { play } from '../sound.ts';
import { open4work, order, player, useGame } from '../store.ts';
import { live } from './live.ts';
import { pickBody, pickBuild, rayFrom } from './pick.ts';

const P = new THREE.Vector3(), F = new THREE.Plane(), LIFT = 70;
let act: { /** a step as seen on screen: right, then away from the viewer */ move(right: number, ahead: number): void; place(): void; turn(by: number): void; cancel(): void; nudge(dx: number, dz: number): void; /** what the mouse is on */ under(): string | null } | null = null;
const STEP: Record<string, [number, number]> = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
/** Small steps for the selected piece, as seen on screen. */
export const nudgeSelected = (right: number, ahead: number) => act?.move(right, ahead);
/** Building without a pointer: arrows move the next piece, Shift for small steps, Enter puts it down. With a piece selected they move that, Shift for big steps. */
export function nudgeKey(e: KeyboardEvent) {
  const g = useGame.getState(), s = STEP[e.key]; if (!act || (e.target as HTMLElement).closest('input, summary, .menu')) return false;
  if (s && g.tool === 'select' && g.sel && !g.sel.startsWith('rubble-')) { const k = e.shiftKey ? 0.25 : 0.05; act.move(s[0] * k, s[1] * k); e.preventDefault(); return true; }
  if (!isPlacing(g.tool)) return false; const k = e.shiftKey ? 0.25 : 0.5;
  if (s) act.nudge(s[0] * k, s[1] * k); else if (e.key === 'Enter' && live.pending) act.place(); else return false; e.preventDefault(); return true;
}
/** What the mouse is on, if it is over the yard. */
export const underMouse = () => act?.under() ?? null;
/** Touch: puts the waiting ghost down. The tool stays chosen. */
export const placePending = () => act?.place();
/** Touch: turns the waiting ghost. */
export const turnPending = (by = 45) => act?.turn(by);
/** Touch: drops the waiting ghost. */
export const cancelPending = () => act?.cancel();

type Down = { x: number; y: number; id: string | null; moved: boolean; /** from the finger to the foot of what it holds, in pixels */ grab?: [number, number] };
export function Pointer({ s }: { s: Scenario }) {
  const { camera, gl } = useThree(), tool = useGame(q => q.tool), yaw = useGame(q => q.yaw), roll = useGame(q => q.roll), lift = useGame(q => q.lift), snap = useGame(q => q.snap), fastening = useGame(q => q.fastenWith), bp = useGame(q => q.bp), phase = useGame(q => q.phase), aim = useRef<Aim | null>(null), from = useRef<Spot | null>(null), down = useRef<Down | null>(null), over = useRef(false), again = useRef<() => void>(() => {});
  useEffect(() => {
    const el = gl.domElement, G = () => useGame.getState(), building = () => { const g = G(); return g.phase === 'build' || (g.tool !== 'select' && open4work(g)); }, brush = (): Brush => { const g = G(); return { tool: g.tool, yaw: g.yaw, roll: g.roll, lift: g.lift, fastenWith: g.fastenWith, free: !g.snap }; };
    const show = (list: typeof live.ghosts) => {
      live.ghosts = list;
      const g = G(), t = g.tag, tag = preview(list, g.bp, s, g.fastenWith, !!live.hide, g.sv);
      if (t?.n !== tag?.n || t?.price !== tag?.price || t?.detail !== tag?.detail || t?.error !== tag?.error) g.set({ tag });
    };
    const wait = (on: boolean) => { live.pending = on; if (G().pending !== on) G().set({ pending: on }); };
    const refresh = () => { const g = G(), a = aim.current; if (!building() || !isPlacing(g.tool)) { wait(false); if (!live.hide) show([]); return; } if (!a || (!over.current && !from.current && !live.pending)) { if (!live.hide) show([]); return; } const b = brush(), to = spotFor(b, a, g.bp, s); show(ghosts(b, from.current ?? to, to, g.bp, s)); }; again.current = refresh;
    const joint = (e: PointerEvent) => { const g = G(), r = el.getBoundingClientRect(), kinds = new Map(g.bp.pieces.map(p => [p.id, p.kind])); let best: { a: string; b: string } | null = null, d = e.pointerType === 'touch' ? 40 : 26, z = 9; for (const c of contacts(g.bp.pieces, s.terrain)) { if (!canFasten(c, i => kinds.get(i))) continue; P.set(c.p[0], c.p[1] + (c.b === 'ground' ? 0.12 : 0), c.p[2]).project(camera); const q = Math.hypot(((P.x + 1) / 2) * r.width + r.left - e.clientX, ((1 - P.y) / 2) * r.height + r.top - e.clientY); if (q < d - 4 || (q < d + 4 && P.z < z)) { d = q; z = P.z; best = c; } } return best; };
    const tie = (e: PointerEvent) => { const c = joint(e); if (c) { G().edit(cycleFastening(c.a, c.b)); play('knock', 0.4); } return !!c; }, erase = (id: string) => { if (G().phase === 'run') { order({ type: 'sell', id }); play('knock', 0.3, 0, 0.7); return; } if (id.startsWith('rubble-')) { G().clear(id); play('knock', 0.3, 0, 0.7); return; } G().edit(removePiece(id, s)); G().set({ sel: null }); play('knock', 0.3, 0, 0.7); };
    /** What a press would take away. While a siege runs that includes broken parts, so it asks the recording. */
    const under = (e: { clientX: number; clientY: number }) => { const g = G(), r = rayFrom(e, el, camera), id = g.phase === 'run' && g.rec ? pickBody(r, g.rec, player.cursor) : pickBuild(r, g.bp, s)?.id; return id && !(g.phase === 'run' && g.rec?.bodies.some(b => b?.id === id && b.side === 'raid')) ? id : null; };
    /** Puts down what can stand. True when something was built. */
    const build = () => { const g = G(), list = live.ghosts, ok = list.filter(x => !x.error), stones = g.bp.pieces.filter(p => isStone(p.kind)).length, more = ok.filter(x => x.piece && isStone(x.piece.kind)).length; if (!ok.length) { if (list[0]?.error) g.say(list[0].error); return false; } if (more && stones + more > s.stoneSupply) { g.say(`Only ${s.stoneSupply} stones in supply`); return false; } g.edit(place(ok, s, g.fastenWith)); play('place', 0.6); return true; };
    const drag = (e: { clientX: number; clientY: number }, id: string) => { const g = G(), p = g.bp.pieces.find(x => x.id === id), r = rayFrom(e, el, camera); if (p?.fixed) return; let a: Aim | null; if (p && p.kind !== 'logroll') { const at = r.intersectPlane(F.set(P.set(0, 1, 0), -(p.y - SPEC[p.kind].size[1] / 2)), new THREE.Vector3()); a = at && { x: at.x, y: at.y, z: at.z, n: [0, 1, 0], id: null }; } else a = pickBuild(r, g.bp, s, id); if (!a) return; const m = dragged(id, a, g.bp, s, !g.snap); if (m) { live.hide = id; show([m]); } };
    const drop = () => { const g = G(), m = live.ghosts[0]; live.hide = null; show([]); if (m?.error) g.say(m.error); else if (m) { g.edit(applyGhost(m, s)); play('place', 0.5); } };

    /** While an order waits for its target: the raider or engine nearest to the press, since people are small. */
    const foe = (e: PointerEvent, r: Recording) => { const fi = frameAt(r, player.cursor); let id: string | null = null, d = 56; for (const b of r.bodies) { if (b?.side !== 'raid' || (b.kind !== 'unit' && b.kind !== 'engine') || !alive(b, player.cursor)) continue; const p = placeAt(r, b.slot, fi); if (!p) continue; const q = project(...p), n = Math.hypot(q[0] - e.clientX, q[1] - e.clientY) - (b.kind === 'engine' ? 16 : 0); if (n < d) { d = n; id = b.id; } } return id; };
    // ---- fingers: one aims, orbits or taps, two always move the camera ----
    const fingers = new Map<number, { x: number; y: number }>(); let many = false, before: { aim: Aim | null; pending: boolean } = { aim: null, pending: false }, mid = { x: 0, y: 0, d: 1 };
    const spread = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }; };
    /** Takes back whatever the finger was doing. */
    const undo = () => { down.current = null; from.current = null; live.hide = null; aim.current = before.aim; live.pending = before.pending; show([]); refresh(); };
    /** The point a dragging finger aims at climbs above it, so the ghost stays in sight. */
    const above = (e: PointerEvent, d: Down) => ({ clientX: e.clientX, clientY: e.clientY - LIFT * Math.min(1, Math.max(0, Math.hypot(e.clientX - d.x, e.clientY - d.y) - 8) / 30) });
    const touchDown = (e: PointerEvent) => {
      const g = G(); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); over.current = false; if (g.cinema) g.set({ cinema: false });
      if (fingers.size > 1) { if (!many) undo(); many = live.busy = true; mid = spread(); return; } before = { aim: aim.current, pending: live.pending }; const d: Down = (down.current = { x: e.clientX, y: e.clientY, id: null, moved: false }); if (!building()) return;
      if (isPlacing(g.tool)) { live.busy = true; const h = pickBuild(rayFrom(e, el, camera), g.bp, s); if (h) { aim.current = h; live.pending = true; refresh(); } } else if (g.tool === 'select' && g.sel && pickBuild(rayFrom(e, el, camera), g.bp, s)?.id === g.sel) { d.id = g.sel; live.busy = true; const p = g.bp.pieces.find(x => x.id === g.sel), u = p ? null : g.bp.units?.find(x => x.id === g.sel), q = p ? project(p.x, p.y - SPEC[p.kind].size[1] / 2, p.z) : u ? project(u.x, u.y, u.z) : null; if (q) d.grab = [q[0] - e.clientX, q[1] - e.clientY]; }
    };
    const touchMove = (e: PointerEvent) => {
      const f = fingers.get(e.pointerId), g = G(), d = down.current; if (!f) return; f.x = e.clientX; f.y = e.clientY; if (many) { if (fingers.size > 1) { const m = spread(), p = live.pinch; p.x += m.x - mid.x; p.y += m.y - mid.y; p.k *= mid.d / m.d; mid = m; } return; } if (!d) return; if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) d.moved = true; if (!building()) return;
      if (isPlacing(g.tool)) { const h = pickBuild(rayFrom(above(e, d), el, camera), g.bp, s); if (h) { aim.current = h; live.pending = true; refresh(); } } else if (d.id && d.moved) { const a = above(e, d), [x, y] = d.grab ?? [0, 0]; drag({ clientX: a.clientX + x, clientY: a.clientY + y }, d.id); }
    };
    const touchUp = (e: PointerEvent) => {
      if (!fingers.delete(e.pointerId)) return; if (many) { if (fingers.size > 1) mid = spread(); if (!fingers.size) many = live.busy = false; return; } const g = G(), d = down.current; down.current = null; live.busy = false; if (!d) return; if (!building()) { if (!d.moved && g.rec) g.set({ sel: (g.aiming && foe(e, g.rec)) || pickBody(rayFrom(e, el, camera), g.rec, player.cursor) }); return; }
      if (isPlacing(g.tool)) { wait(live.ghosts.length > 0); return; } if (live.hide) { drop(); return; } if (d.moved) return;
      if (g.tool === 'fasten') { tie(e); return; } if (g.tool === 'erase') { const id = under(e); if (id) erase(id); return; } const h = pickBuild(rayFrom(e, el, camera), g.bp, s); if (g.tool === 'select') g.set({ sel: h?.id ?? null });
    };
    let mouse: { clientX: number; clientY: number } | null = null, last: { x: number; z: number } | null = null; const top = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0);
    /** Screen directions turned to the nearest yard direction. */
    const turned = (right: number, ahead: number) => { const f = camera.getWorldDirection(new THREE.Vector3()), [x, z] = Math.abs(f.x) > Math.abs(f.z) ? [Math.sign(f.x), 0] : [0, Math.sign(f.z) || -1]; return [right * -z + ahead * x, right * x + ahead * z] as const; };
    act = { move: (right, ahead) => { const g = G(), [dx, dz] = turned(right, ahead), m = g.sel && g.phase === 'build' ? nudged(g.sel, dx, dz, g.bp, s) : null; if (!m) return; if (m.error) g.say(m.error); else g.edit(applyGhost(m, s), `nudge:${g.sel}`); }, nudge: (right, ahead) => { const [dx, dz] = turned(right, ahead), b = s.build, now = live.pending ? aim.current : null, was = now ?? last ?? { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 }, first = !now && !last, x = Math.min(b.x1, Math.max(b.x0, was.x + (first ? 0 : dx))), z = Math.min(b.z1, Math.max(b.z0, was.z + (first ? 0 : dz))); top.ray.origin.set(x, 30, z); top.ray.direction.copy(DOWN); const h = pickBuild(top.ray, G().bp, s); if (h) { aim.current = { ...h, x, z }; over.current = false; live.pending = true; refresh(); wait(true); } }, place: () => { if (live.pending && !fingers.size && build()) { last = aim.current; aim.current = null; wait(false); show([]); } }, turn: by => { const g = G(); if (live.pending) { g.set({ yaw: (g.yaw + by + 360) % 360 }); refresh(); } }, cancel: () => { if (live.pending) { aim.current = null; wait(false); show([]); } }, under: () => { if (!mouse || !over.current) return null; aim.current = pickBuild(rayFrom(mouse, el, camera), G().bp, s); return under(mouse); } };

    const project = (x: number, y: number, z: number) => { const r = el.getBoundingClientRect(); P.set(x, y, z).project(camera); return [((P.x + 1) / 2) * r.width + r.left, ((1 - P.y) / 2) * r.height + r.top]; }, dbg = (window as { lb?: object }).lb; if (dbg) Object.assign(dbg, { placePending, turnPending, cancelPending, project, screenOf: (id: string) => { const p = G().bp.pieces.find(x => x.id === id)!; return project(p.x, p.y, p.z); } });

    // ---- mouse and pen ----
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') { touchDown(e); return; } if (e.button !== 0 || !e.isPrimary) return; wait(false); const g = G(), r = rayFrom(e, el, camera); down.current = { x: e.clientX, y: e.clientY, id: null, moved: false }; if (g.cinema) { g.set({ cinema: false }); return; } if (!building()) return;
      const h = pickBuild(r, g.bp, s); aim.current = h; over.current = true;
      if (isPlacing(g.tool)) { if (!h) return; from.current = spotFor(brush(), h, g.bp, s); live.busy = true; el.setPointerCapture(e.pointerId); refresh(); }
      else if (g.tool === 'select') { if (h?.id) { down.current.id = h.id; live.busy = true; el.setPointerCapture(e.pointerId); } g.set({ sel: h?.id ?? null }); }
      else if (g.tool === 'fasten') { if (tie(e)) live.busy = true; }
      else if (g.tool === 'erase') { const id = under(e); if (id) { live.busy = true; erase(id); } }
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') { touchMove(e); return; } const g = G(), d = down.current; over.current = true; mouse = e; if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) d.moved = true; if (!building()) return;
      if (isPlacing(g.tool)) { if (d && !from.current) return; aim.current = pickBuild(rayFrom(e, el, camera), g.bp, s); refresh(); return; } if (g.tool === 'fasten') { const c = joint(e); live.joint = c ? pairKey(c.a, c.b) : null; el.style.cursor = c ? 'pointer' : ''; return; }
      if (d?.id && d.moved) drag(e, d.id);
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') { touchUp(e); return; } const g = G(), d = down.current, f = from.current; down.current = null; from.current = null; live.busy = false; if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId); if (e.button !== 0 || !d) return;
      if (!building()) { if (!d.moved && g.rec) g.set({ sel: (g.aiming && foe(e, g.rec)) || pickBody(rayFrom(e, el, camera), g.rec, player.cursor) }); return; }
      if (live.hide) { drop(); return; } if (f && isPlacing(g.tool)) { build(); refresh(); }
    };
    const stop = (e: PointerEvent) => { if (e.pointerType === 'touch') { fingers.delete(e.pointerId); if (!many) undo(); if (!fingers.size) many = live.busy = false; return; } down.current = null; from.current = null; live.busy = false; live.hide = null; show([]); }, leave = (e: PointerEvent) => { if (e.pointerType === 'touch') return; over.current = false; live.joint = null; if (!from.current && !live.hide) show([]); };
    const first = (e: PointerEvent) => { onDown(e); if (live.orbit) live.orbit.enabled = !live.busy && live.film === null; }; // runs before the controls see the press
    el.addEventListener('pointerdown', first, true); el.addEventListener('pointermove', onMove); el.addEventListener('pointerup', onUp); el.addEventListener('pointercancel', stop); el.addEventListener('pointerleave', leave);
    return () => { el.removeEventListener('pointerdown', first, true); el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerup', onUp); el.removeEventListener('pointercancel', stop); el.removeEventListener('pointerleave', leave); act = null; aim.current = null; live.ghosts = []; live.hide = null; live.busy = false; live.joint = null; wait(false); };
  }, [camera, gl, s]);
  useEffect(() => { gl.domElement.style.cursor = phase !== 'review' && tool !== 'select' && tool !== 'fasten' ? 'crosshair' : ''; live.joint = null; again.current(); }, [tool, yaw, roll, lift, snap, fastening, bp, phase, gl]);
  return null;
}
