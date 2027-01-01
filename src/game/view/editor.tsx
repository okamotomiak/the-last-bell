'use client';
// Pointer input: placing, selecting, dragging, tying and removing in build mode, picking in a run.
import { useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { CAMP } from '../../sim/tune.ts';
import { tieLock } from '../../sim/village.ts';
import type { TrapPlan } from '../trapPlans.ts';
import { preview } from '../preview.ts';
import { type V3, SPEC, sizeOf, obb, canFasten, contacts, stoneUnits, isStone, pairKey, type Scenario } from '../../sim/model.ts';
import { GRID, applyGhost, cycleFastening, floorOf, ghosts, isPlacing, place, removePiece, spotFor, standing, tieOf, type Aim, type Brush, type Spot } from '../editing.ts';
import { alive, frameAt, placeAt, type Recording } from '../recording.ts';
import { liftable, pickMore, pickToo, raise } from '../actions.ts';
import { chosen, draggedAll, isPerson, members, nudgedAll } from '../groups.ts';
import { handles, moveTrigger, type Handle } from '../triggers.ts';
import { onControl } from '../keys.ts';
import { play } from '../sound.ts';
import { open4work, order, player, useGame } from '../store.ts';
import { live } from './live.ts';
import { useStress } from '../ui/Ropes.tsx';
import { blowUp, canMove, choose, hallOf, march, placeKeg, soldiers, squadOf, strikeAt, toggleOne } from '../squad.ts';
import { opensAt } from './holes.ts';
import { POINTER, type Sign } from './cursors.ts';
import { riderOf } from './unhorsed.ts';
import { HOLD, Pair, SLOP, gripUnder, gripsAt, stretches, type XY } from './touch.ts';
import * as pick from './pick.ts';
import { rayBox, rayFrom } from './pick.ts';
import { below, cutAt, floorsOf, onto, shields } from '../floors.ts';
import { dragged } from '../bands.ts';
import { bindGround, groundDown, groundMove, groundUp, rockHeld } from './ground-input.ts';

// Only what is shown can be pointed at.
const cut = () => { const g = useGame.getState(); return cutAt(g.bp, g.up); };
const pickBuild: typeof pick.pickBuild = (r, bp, ...more) => { const all = below(bp, cut()); return pick.pickBuild(r, useGame.getState().tool === 'platform' ? { ...all, pieces: all.pieces.filter(p => !shields(p)) } : all, ...more); };
const hitBody = (r: THREE.Ray, rec: Recording, tick: number, roofs?: pick.Roofs) => pick.hitBody(r, rec, tick, roofs, cut()), pickBody = (r: THREE.Ray, rec: Recording, tick: number, roofs?: pick.Roofs) => pick.pickBody(r, rec, tick, roofs, cut());

const P = new THREE.Vector3(), F = new THREE.Plane();
/** The fingers that are down. Moving a rock makes a new yard and new listeners under a finger, so they are kept here. */
const fingers = new Map<number, { x: number; y: number }>();
let act: { floor(x: number, y: number, height: number): THREE.Vector3 | null; /** a step as seen on screen: right, then away from the viewer */ move(right: number, ahead: number): void; place(): void; turn(by: number): void; /** true when something was dropped */ cancel(): boolean; nudge(dx: number, dz: number): void; /** what the mouse is on */ under(): string | null; grips(): { move: XY; stretch: XY | null } | null } | null = null;
const STEP: Record<string, [number, number]> = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
/** Small steps for the selected piece, as seen on screen. */
export const nudgeSelected = (right: number, ahead: number) => act?.move(right, ahead);
/** Building without a pointer: arrows move the piece in hand or the selected one, Shift always for smaller steps, Enter puts it down unless a button has the keyboard. */
export function nudgeKey(e: KeyboardEvent) {
  const g = useGame.getState(), s = STEP[e.key], el = e.target as HTMLElement; if (!act || el.closest('input, summary, .menu, [role=slider]')) return false;
  if (s && g.phase === 'build' && g.tool === 'select' && g.sel && !g.sel.startsWith('rubble-')) { const k = e.shiftKey ? 0.05 : 0.25; act.move(s[0] * k, s[1] * k); e.preventDefault(); return true; }
  if (!isPlacing(g.tool)) return false; const k = g.snap ? (e.shiftKey ? GRID : 0.5) : e.shiftKey ? 0.05 : 0.25;
  if (s) act.nudge(s[0] * k, s[1] * k); else if (e.key === 'Enter' && live.pending && !onControl(el)) act.place(); else return false; e.preventDefault(); return true;
}
/** What the mouse is on, if it is over the yard. */
export const onCourse = (x: number, y: number, height: number) => act?.floor(x, y, height);
export const underMouse = () => act?.under() ?? null;
/** Touch: puts the waiting ghost down. The tool stays chosen. */
export const placePending = () => act?.place();
/** Touch: turns the waiting ghost. */
export const turnPending = (by = useGame.getState().tool === 'platform' ? 90 : 45) => act?.turn(by);
/** Drops the waiting ghost, or whatever the mouse is dragging. The tool stays chosen. */
export const cancelPending = () => act?.cancel() ?? false;
/** Touch: moves the waiting ghost a step, as seen on screen. */
export const nudgePending = (right: number, ahead: number) => act?.nudge(right, ahead);
/** Touch: where the grips of the waiting ghost are, in the window. */
export const gripsNow = () => act?.grips() ?? null;

type Down = { x: number; y: number; id: string | null; moved: boolean; /** what a finger is at: sliding the ground, moving the ghost or its far end, carrying what stands, drawing a box, or looking */ way?: 'slide' | 'move' | 'stretch' | 'carry' | 'box' | 'look'; plan?: TrapPlan; /** from the finger to the foot of what it holds, in pixels */ grab?: [number, number]; /** a tripwire, plate or lever, moved without its trap */ trigger?: Handle };
export function Pointer({ s }: { s: Scenario }) {
  const { camera, gl } = useThree(), tool = useGame(q => q.tool), yaw = useGame(q => q.yaw), roll = useGame(q => q.roll), lift = useGame(q => q.lift), snap = useGame(q => q.snap), fastening = useGame(q => q.fastenWith), wall = useGame(q => q.wall), bp = useGame(q => q.bp), phase = useGame(q => q.phase), aim = useRef<Aim | null>(null), from = useRef<Spot | null>(null), down = useRef<Down | null>(null), over = useRef(false), again = useRef<() => void>(() => {}), appear1 = useRef<() => void>(() => {});
  useEffect(() => {
    const el = gl.domElement, G = () => useGame.getState();
    const tieFor = (g: ReturnType<typeof G>) => g.tool === 'logroll' && g.wall.deadfall
      ? !g.ledger || !tieLock('iron',g.ledger.known) ? 'iron' : 'rope'
      : g.tool === 'platform' && floorOf(g.wall, g.ledger).stone ? 'mortar' : g.tool === 'crenels' ? tieOf(g.tool, g.wall, g.fastenWith, s.allowed, g.ledger) : g.fastenWith;
    const building = () => { const g = G(); return g.phase === 'build' || (g.tool !== 'select' && open4work(g)); }, brush = (): Brush => { const g = G(); return { supplies: g.ledger ?? undefined, tool: g.tool, yaw: g.yaw, roll: g.roll, lift: g.lift, fastenWith: tieFor(g), free: !g.snap, wall: g.tool === 'platform' ? { ...g.wall, storey: floorOf(g.wall, g.ledger) } : g.wall }; };
    /** What a placing tool aims at. A row of crenels is drawn out at the height it begins, also where the pointer leaves the wall. A platform keeps to the level its first corner is on, also past the edge of the floor it stands on. */
    const aimed = (r: THREE.Ray): Aim | null => { const f = from.current; if (f?.floor !== undefined && G().tool === 'crenels') { const at = r.intersectPlane(F.set(P.set(0, 1, 0), -f.floor), new THREE.Vector3()); if (at) return { x: at.x, y: at.y, z: at.z, n: [0, 1, 0], id: null }; } const on = f && G().tool === 'platform' ? null : pickBuild(r, G().bp, s, undefined, 'through'); if (!f || G().tool !== 'platform') {
      if (G().tool !== 'platform') return on; const shown = below(G().bp, cut()); // the corner of a floor counts a little past the edge of it as well
      for (const y of floorsOf(shown).reverse()) { if (on && on.y > y - 0.1) break; const at = r.intersectPlane(F.set(P.set(0, 1, 0), -y), new THREE.Vector3()), c = at && onto(shown, y, at.x, at.z); if (c) return { x: c[0], y, z: c[1], n: [0, 1, 0], id: null }; }
      return on; } const at = r.intersectPlane(F.set(P.set(0, 1, 0), -(f.y ?? 0)), new THREE.Vector3()); return at && { x: at.x, y: at.y, z: at.z, n: [0, 1, 0], id: null }; };
    bindGround(camera);
    const show = (list: typeof live.ghosts) => {
      live.ghosts = list;
      const g = G(), t = g.tag, tag = preview(list, g.bp, s, tieFor(g), !!live.hide, g.sv);
      if (t?.compare !== tag?.compare || t?.n !== tag?.n || t?.price !== tag?.price || t?.breakdown !== tag?.breakdown || t?.detail !== tag?.detail || t?.error !== tag?.error) g.set({ tag });
      draft(list);
      const p = list[0]?.piece; let stand = p && (list.length === 1 || (g.lift > 0 && !live.hide)) ? standing(p, g.bp.pieces, s) : ''; if (stand.startsWith('On top of') && !g.lift) stand += ' · Lower to go under'; else if (g.lift < 0) stand = 'Under · ' + stand; if (g.stand !== stand) g.set({ stand });
    };
    // With stress colours on, the castle is tested as if the ghost were already put down.
    let drafted = '';
    const draft = (list: typeof live.ghosts) => {
      const g = G(), ok = list.filter(x => !x.error && x.piece), key = g.overlay ? ok.map(x => JSON.stringify(x.piece)).join('|') : '';
      if (key === drafted) return; drafted = key;
      useStress.setState({ draft: key ? (live.hide ? applyGhost(ok[0], s) : place(ok, s, tieFor(g)))(g.bp) : null });
    };
    const wait = (on: boolean) => { live.pending = on; if (G().pending !== on) G().set({ pending: on }); };
    const refresh = () => { const g = G(), a = aim.current; if (start) from.current = isPlacing(g.tool) ? spotFor(brush(), start, g.bp, s) : null; else if (!down.current || down.current.way) from.current = null; if (!building() || !isPlacing(g.tool)) { wait(false); if (!live.hide) show([]); return; } if (!a || (!over.current && !from.current && !live.pending)) { if (!live.hide) show([]); return; } const b = brush(), to = spotFor(b, a, g.bp, s); show(ghosts(b, from.current ?? to, to, g.bp, s)); }; again.current = refresh;
    const joint = (e: PointerEvent) => { const g = G(), r = el.getBoundingClientRect(), kinds = new Map(g.bp.pieces.map(p => [p.id, p.kind])); let best: { a: string; b: string } | null = null, d = e.pointerType === 'touch' ? 40 : 26, z = 9; for (const c of contacts(g.bp.pieces, s.terrain)) { if (!canFasten(c, i => kinds.get(i))) continue; P.set(c.p[0], c.p[1] + (c.b === 'ground' ? 0.12 : 0), c.p[2]).project(camera); const q = Math.hypot(((P.x + 1) / 2) * r.width + r.left - e.clientX, ((1 - P.y) / 2) * r.height + r.top - e.clientY); if (q < d - 4 || (q < d + 4 && P.z < z)) { d = q; z = P.z; best = c; } } return best; };
    const tie = (e: PointerEvent) => { const c = joint(e); if (c) { G().edit(cycleFastening(c.a, c.b)); play('knock', 0.4); } return !!c; }, erase = (id: string) => { if (G().phase === 'run') { order({ type: 'sell', id }); play('knock', 0.3, 0, 0.7); return; } if (id.startsWith('rubble-')) { G().clear(id); play('knock', 0.3, 0, 0.7); return; } G().edit(removePiece(id, s)); G().set({ sel: null }); play('knock', 0.3, 0, 0.7); };
    /** What a press would take away. While a siege runs that includes broken parts, so it asks the recording. */
    const under = (e: { clientX: number; clientY: number }) => { const g = G(), r = rayFrom(e, el, camera), id = g.phase === 'run' && g.rec ? pickBody(r, g.rec, player.cursor, 'solid') : pickBuild(r, g.bp, s, undefined, 'solid')?.id; return id && !(g.phase === 'run' && g.rec?.bodies.some(b => b?.id === id && b.side === 'raid')) ? id : null; };
    /** Puts down what can stand. True when something was built. */
    const build = () => { const g = G(), list = live.ghosts, ok = list.filter(x => !x.error), stones = g.bp.pieces.reduce((n,p)=>n+stoneUnits(p),0), more = ok.reduce((n,x)=>n+(x.piece?stoneUnits(x.piece):0),0); if (!ok.length) { if (list[0]?.error) g.say(list[0].error); return false; } if (more && stones + more > s.stoneSupply) { g.say(`Only ${s.stoneSupply} stones in supply`); return false; } g.edit(place(ok, s, tieFor(g))); play('place', 0.6); return true; };
    const drag = (e: { clientX: number; clientY: number }, id: string) => { const g = G(), p = g.bp.pieces.find(x => x.id === id), r = rayFrom(e, el, camera); if (p?.fixed) return; let a: Aim | null; const single = members(id, g.bp).length < 2; if (p && (p.kind !== 'logroll' || !single)) { const at = r.intersectPlane(F.set(P.set(0, 1, 0), -(p.y - sizeOf(p)[1] / 2)), new THREE.Vector3()); a = at && { x: at.x, y: at.y, z: at.z, n: [0, 1, 0], id: null }; } else a = pickBuild(r, isPerson(id, g.bp) ? { ...g.bp, units: [] } : g.bp, s, id, 'through'); /* nobody is lifted onto the others */ if (!a) return; const ids = chosen(g), all = ids.includes(id) ? ids : [id], m = draggedAll(id, all, a, g.bp, s, !g.snap); if (m) { live.hide = new Set(m.map(x => (x.piece ?? x.unit)!.id)); show(m); } };
    /** The trigger under a press. Those of the selected trap can be taken hold of through whatever stands in front. */
    const triggerAt = (e: PointerEvent): Handle | null => {
      const g = G(), touch = e.pointerType === 'touch'; if (g.tool !== 'select' || g.phase !== 'build' || g.adding || e.shiftKey) return null;
      const mine = new Set(chosen(g)), hit = pickBuild(rayFrom(e, el, camera), g.bp, s), far = (v: readonly number[]) => Math.hypot(v[0] - camera.position.x, v[1] - camera.position.y, v[2] - camera.position.z), reach = touch ? 30 : 16;
      const hidden = (h: Handle) => !!hit?.id && hit.id !== h.p && far([hit.x, hit.y, hit.z]) < far(h.at) - 0.4; let best: Handle | null = null, d = reach, wire: Handle | null = null, w = reach * 0.6;
      for (const h of handles(g.bp, s)) {
        const own = mine.has(h.p); if (touch && !own) continue; if (!h.f && hit?.id === h.p) return h; if (hidden(h) && !(own && !h.line)) continue;
        const [x, y] = project(...h.at), n = Math.hypot(x - e.clientX, y - e.clientY); if ((h.f || own) && n < d) { d = n; best = h; }
        if (h.line) { const [a, b] = h.line.map(p => project(...p)), dx = b[0] - a[0], dy = b[1] - a[1], k = Math.min(1, Math.max(0, ((e.clientX - a[0]) * dx + (e.clientY - a[1]) * dy) / (dx * dx + dy * dy || 1))), m = Math.hypot(a[0] + dx * k - e.clientX, a[1] + dy * k - e.clientY); if (m < w) { w = m; wire = h; } }
      }
      return best ?? wire;
    };
    const hold = (e: PointerEvent, d: Down, h: Handle) => { const g = G(), [x, y] = project(...h.at); d.trigger = h; d.grab = [x - e.clientX, y - e.clientY]; live.trigger = h; live.busy = true; if (!chosen(g).includes(h.p)) g.set({ sel: h.p, squad: [] }); };
    const slide = (e: { clientX: number; clientY: number }, d: Down) => {
      const g = G(), h = d.trigger!, [x, y] = d.grab ?? [0, 0], r = rayFrom({ clientX: e.clientX + x, clientY: e.clientY + y }, el, camera), on = pickBuild(r, { ...g.bp, pieces: [], units: [], rubble: [] }, s); if (!on) return;
      const to = r.intersectPlane(F.set(P.set(0, 1, 0), -(on.y + h.lift)), new THREE.Vector3()) ?? on, m = moveTrigger(h, to.x, to.z, g.bp, s, !g.snap);
      if (m.ghosts) { live.hide = new Set([h.p]); show(m.ghosts); } else live.slide = m;
    };
    const release = () => { const g = G(), m = live.slide; live.slide = null; if (m?.error) g.say(m.error); else if (m) { g.edit(m.next); play('place', 0.5); } };
    const drop = () => { const g = G(), m = live.ghosts[0]; live.hide = null; show([]); if (m?.error) g.say(m.error); else if (m) { g.edit(applyGhost(m, s)); play('place', 0.5); } };

    /** While an order waits for its target: the raider or engine nearest to the press, since people are small. */
    const foe = (e: PointerEvent, r: Recording, side = 'raid', d = 56) => { const fi = frameAt(r, player.cursor); let id: string | null = null; for (const b of r.bodies) { if (!b || b.side !== side || (side !== 'raid' && b.type === 'villager') || (b.kind !== 'unit' && b.kind !== 'engine') || !alive(b, player.cursor)) continue; const p = placeAt(r, b.slot, fi); if (!p) continue; const q = project(...p), n = Math.hypot(q[0] - e.clientX, q[1] - e.clientY) - (b.kind === 'engine' ? 16 : 0); if (n < d) { d = n; id = b.id; } } return id; };
    // ---- giving orders to soldiers while a siege runs ----
    let again1 = { id: '', at: 0 }, box: HTMLElement | null = null;
    const inside = (a: { x: number; y: number }, b: { x: number; y: number }) => { const r = G().rec!, fi = frameAt(r, player.cursor), [x0, x1, y0, y1] = [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y)]; return soldiers(r).filter(u => { const p = placeAt(r, u.slot, fi); if (!p) return false; const [x, y] = project(...p); return x >= x0 && x <= x1 && y >= y0 && y <= y1 && P.z < 1; }); };
    /** The raider or engine a press is on, or right beside. */
    const enemy = (e: PointerEvent, r: Recording) => { const h = hitBody(rayFrom(e, el, camera), r, player.cursor); if (h && ['unit', 'engine'].includes(h.kind)) { const b = r.bodies.find(b => b?.id === h.id); return b?.side === 'raid' ? h.id : null; } return foe(e, r, 'raid', e.pointerType === 'touch' ? 40 : 14); };
    /** Order the selected soldiers to what a press is on: at a raider or an engine, or else to the ground, wall or deck there. With Shift once they are done with what they are at. */
    const send = (e: PointerEvent, at?: V3 | null, fight?: true) => { const g = G(), id = squadOf(g).length ? enemy(e, g.rec!) : null, then = e.shiftKey || undefined; if (id ? strikeAt(id, then) : (at ??= footOf(e)) && (march(at, undefined, fight, then), true)) play('knock', .25); };
    /** The barrel is for whichever raider or engine is pressed, or else for that very spot. */
    const putKeg = (e: PointerEvent, r: Recording, h: ReturnType<typeof hitBody>) => { const foes = h && ['unit', 'engine'].includes(h.kind) && r.bodies.find(b => b?.id === h.id)?.side === 'raid', at = foes ? null : footOf(e), then = e.shiftKey || undefined; if (foes ? blowUp(h.id, undefined, then) : at && placeKeg(at, then)) play('knock', 0.25); G().set({ placing: false }); };
    /** A press on a soldier selects them and anything else is looked at. Only a finger or a pen, which have no other button, also gives orders with it. */
    const pick = (e: PointerEvent) => {
      const g = G(), r = g.rec; if (!r) return; const ray = rayFrom(e, el, camera), h = hitBody(ray, r, player.cursor); if (g.aiming) return g.set({ sel: foe(e, r) || (h?.id ?? null) }); if (g.placing) return putKeg(e, r, h); if (g.charging) { send(e, null, true); if (!e.shiftKey) g.set({ charging: false }); return; } if (!canMove(g)) return g.set({ sel: h?.id ?? null });
      const under = h ? r.bodies.find(b => b?.id === h.id) : undefined, up = under && under.type === 'griffin' ? riderOf(r, under.slot)?.id : h?.id, on = up && soldiers(r).find(b => b.id === up)?.id, /* whoever presses the griffin means its rider */ id = on ?? (e.pointerType === 'touch' && h?.kind !== 'building' ? foe(e, r, 'home', 24) : null), now = performance.now(), mine = id && soldiers(r).find(b => b.id === id);
      if (mine) { const twice = again1.id === id && now - again1.at < 400, f = el.getBoundingClientRect(); again1 = { id, at: now }; if (twice) choose([id, ...inside({ x: f.left, y: f.top }, { x: f.right, y: f.bottom }).filter(b => b.type === mine.type && b.id !== id).map(b => b.id)]); else if (e.shiftKey) toggleOne(id); else choose([id]); return; }
      if (e.shiftKey) return; if (e.pointerType !== 'mouse' && (squadOf(g).length || hallOf(g)) && (!h || !['unit', 'engine', 'building', 'bell'].includes(h.kind) || (under?.side === 'raid' && squadOf(g).length))) return send(e);
      g.set({ sel: h?.id ?? null });
    };
    const frameTo = (d: Down | null, e?: PointerEvent) => { if (!d || !e) { box?.remove(); box = null; return; } if (!box) { box = document.createElement('div'); box.className = 'marquee'; document.body.append(box); } Object.assign(box.style, { left: `${Math.min(d.x, e.clientX)}px`, top: `${Math.min(d.y, e.clientY)}px`, width: `${Math.abs(d.x - e.clientX)}px`, height: `${Math.abs(d.y - e.clientY)}px` }); };

    // ---- the right mouse button, with soldiers selected: a click sends them, and with several a drag lays out their front. Otherwise a drag moves the camera ----
    let front: { x: number; y: number; /** only when a drag is theirs */ at: V3 | null; id: number; moved: boolean; off?: true } | null = null;
    const RIGHT = (e: PointerEvent) => e.button === 2 || (e.button === 0 && e.ctrlKey && /Mac/.test(navigator.platform)); // on a Mac that is a right click
    /** The ground, wall or deck under the mouse. */
    const footOf = (e: { clientX: number; clientY: number }): V3 | null => { const g = G(), ray = rayFrom(e, el, camera), h = g.rec && hitBody(ray, g.rec, player.cursor, 'through'); if (h && !['unit', 'engine', 'building', 'bell'].includes(h.kind)) return h.p; const a = pickBuild(ray, { ...g.bp, pieces: [], units: [], rubble: [] }, s, undefined, 'under', squadOf(g).some(id => id.startsWith('griffinKnight')) ? CAMP : undefined); return a && [a.x, a.y, a.z]; };
    const frontDown = (e: PointerEvent) => { const g = G(); if (e.pointerType === 'touch' || !RIGHT(e) || g.phase !== 'run' || building()) return false; const now = { x: e.clientX, y: e.clientY, at: null, id: e.pointerId, moved: false }; if (g.aiming || g.charging) { g.set({ aiming: false, charging: false }); front = { ...now, off: true }; return true; }
      const n = canMove(g) ? squadOf(g).length : 0; if (!n && !(canMove(g) && hallOf(g))) return false; const at = n > 1 ? footOf(e) : null; front = { ...now, at }; if (at) { live.busy = true; el.setPointerCapture(e.pointerId); } return true; };
    const frontMove = (e: PointerEvent) => {
      if (!front || e.pointerId !== front.id) return false; if (Math.hypot(e.clientX - front.x, e.clientY - front.y) > 6) front.moved = true; if (!front.at) return true; if (!live.drill && Math.hypot(e.clientX - front.x, e.clientY - front.y) < 14) return true; const ids = squadOf(G()), to = rayFrom(e, el, camera).intersectPlane(F.set(P.set(0, 1, 0), -front.at[1]), new THREE.Vector3());
      if (to && ids.length > 1 && Math.hypot(to.x - front.at[0], to.z - front.at[2]) > .4) live.drill = dragged(ids, front.at, [to.x, front.at[1], to.z]); return true;
    };
    const frontUp = (e: PointerEvent) => { if (!front || e.pointerId !== front.id) return false; const d = live.drill, { at, moved, off } = front; frontOff(); if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId); if (off) return true; if (d && squadOf(G()).length) { march(d.at, d, undefined, e.shiftKey || undefined); play('knock', 0.25); } else if (at || !moved) send(e, at); return true; };
    const frontOff = () => { if (!front) return; if (front.at) live.busy = false; front = null; live.drill = null; };
    // ---- the pointer shows what a click would do ----
    let sign: Sign = '', seen = 0, over1: PointerEvent | null = null;
    const signFor = (e: PointerEvent): Sign => {
      const g = G(), r = g.rec; if (g.phase !== 'run' || !r || building() || live.eyes) return ''; if (g.aiming || g.placing) return 'aim'; if (g.charging) return 'charge'; if (!canMove(g)) return '';
      const h = hitBody(rayFrom(e, el, camera), r, player.cursor), b = h && r.bodies.find(b => b?.id === h.id); if (b && b.side !== 'raid' && soldiers(r).some(u => u.id === b.id)) return 'pick'; const n = squadOf(g).length;
      if (n && enemy(e, r)) return 'attack'; const at = (n || hallOf(g)) && (!b || !['building', 'bell'].includes(b.kind)) ? footOf(e) : null; return !at ? '' : n && opensAt(r, at[0], at[2], player.cursor) ? 'attack' : 'go';
    };
    const point = (now = false) => { const t = performance.now(); if (!over1 || over1.pointerType !== 'mouse' || G().phase !== 'run' || (!now && t - seen < 90)) return; seen = t; const to = signFor(over1); if (to !== sign) { sign = to; el.style.cursor = POINTER[to] || (G().tool !== 'select' ? 'crosshair' : ''); } };
    const unpoint = useGame.subscribe((g, p) => { if (g.phase !== p.phase || g.tool !== p.tool) sign = ''; else if (g.sel !== p.sel || g.squad !== p.squad || g.charging !== p.charging || g.aiming !== p.aiming || g.placing !== p.placing) point(true); });
    const noMenu = (e: Event) => { if (G().phase === 'run') e.preventDefault(); };

    // ---- fingers: one taps, drags what it holds or slides the ground, and two always move the camera. See docs/mobile-controls.md ----
    let many = false, pair: Pair | null = null, before: { aim: Aim | null; start: Aim | null; pending: boolean } = { aim: null, start: null, pending: false };
    /** Where a row or a floor begins that a finger draws out. It stays until Place, so the far end can be moved again. */
    let start: Aim | null = null, held: ReturnType<typeof setTimeout> | undefined;
    const both = () => { const [a, b] = [...fingers.values()]; return [[a.x, a.y], [b.x, b.y]] as const; }, letGo = () => clearTimeout(held), point2 = (a: Aim) => project(a.x, a.y, a.z) as [number, number];
    /** The first finger of a new touch: whatever an earlier one left behind is over. */
    const lone = () => { letGo(); fingers.clear(); many = live.busy = live.ponder = false; pair = null; down.current = null; };
    /** Takes back whatever the finger was doing. */
    const undo = () => { letGo(); frameTo(null); down.current = null; start = before.start; from.current = null; live.hide = null; live.slide = live.trigger = null; live.ponder = false; aim.current = before.aim; live.pending = before.pending; show([]); refresh(); };
    // A blueprint is one placement, never a drag-to-build row. Let the camera
    // own the press until release distinguishes a click from an orbit.
    const heldPlan = () => G().tool === 'logroll' ? G().wall.plan : undefined;
    const aimPlan = (e: PointerEvent, touch: boolean) => {
      aim.current = aimed(rayFrom(e, el, camera));
      over.current = !touch;
      wait(touch && !!aim.current);
      refresh();
    };
    const drawn = () => { const g = G(); return stretches(g.tool, g.wall); };
    /** The grips of the waiting ghost, in pixels from the corner of the window. */
    const grips = () => { const a = aim.current; if (!live.pending || !live.touch || !a) return null; const r = el.getBoundingClientRect(), at = (v: [number, number]): XY => [v[0] - r.left, v[1] - r.top], end = at(point2(a)), g = gripsAt(start ? at(point2(start)) : end, drawn() ? end : null, r.width, r.height, 8), back = (v: XY): XY => [v[0] + r.left, v[1] + r.top]; return { move: back(g.move), stretch: g.stretch && back(g.stretch) }; };
    /** Aims the ghost, or the far end of it, at a point of the screen. */
    const aimTo = (x: number, y: number, whole: boolean) => {
      const ray = rayFrom({ clientX: x, clientY: y }, el, camera), was = whole && start; if (was) { const at = ray.intersectPlane(F.set(P.set(0, 1, 0), -was.y), new THREE.Vector3()), a = aim.current; if (at && a) { const dx = at.x - was.x, dz = at.z - was.z; start = { ...was, x: at.x, z: at.z }; aim.current = { ...a, x: a.x + dx, z: a.z + dz }; } }
      else { if (start && G().tool === 'platform') from.current = spotFor(brush(), start, G().bp, s); const h = aimed(ray); if (h) aim.current = h; } live.pending = true; refresh();
    };
    /** One press on something in the castle that is selected, or about to be: it goes along with the finger. */
    const take = (d: Down, id: string) => { const g = G(), p = g.bp.pieces.find(x => x.id === id), u = p ? null : g.bp.units?.find(x => x.id === id), q = p ? project(p.x, p.y - sizeOf(p)[1] / 2, p.z) : u ? project(u.x, u.y, u.z) : null; d.id = id; if (q) d.grab = [q[0] - d.x, q[1] - d.y]; };
    /** A finger that rests: draws a row from there, takes hold of a piece, begins a box, or looks at whoever is there. */
    const rest = (e: PointerEvent, d: Down) => {
      const g = G(), feel = () => { try { navigator.vibrate?.(12); } catch { /* not allowed */ } }; if (down.current !== d || d.moved || d.way !== 'slide' || fingers.size !== 1 || live.eyes || G().ground) return;
      if (building()) {
        if (isPlacing(g.tool)) { const h = aimed(rayFrom(e, el, camera)); if (!h) return; aim.current = h; start = drawn() ? h : null; d.way = drawn() ? 'stretch' : 'move'; const [x, y] = point2(h); d.grab = [x - d.x, y - d.y]; live.pending = true; feel(); refresh(); return; }
        if (g.tool !== 'select') return; const on = g.adding ? null : pickBuild(rayFrom(e, el, camera), g.bp, s)?.id; if (on && !g.bp.pieces.find(x => x.id === on)?.fixed && !on.startsWith('rubble-')) { g.set({ sel: on, squad: [] }); take(d, on); d.way = 'carry'; } else d.way = 'box'; feel(); return;
      }
      if (!canMove(g) || g.aiming || g.charging || g.placing) { d.way = 'look'; feel(); return; } d.way = 'box'; live.ponder = true; feel();
    };
    /** Everything in the castle inside a box on the screen is added to the selection. */
    const boxed = (a: { x: number; y: number }, b: { x: number; y: number }) => { const g = G(), within = (px: number, py: number, pz: number) => { const [x, y] = project(px, py, pz); return P.z < 1 && x >= Math.min(a.x, b.x) && x <= Math.max(a.x, b.x) && y >= Math.min(a.y, b.y) && y <= Math.max(a.y, b.y); }; pickToo(...(g.bp.units ?? []).filter(u => within(u.x, u.y + .9, u.z)).map(u => u.id), ...g.bp.pieces.filter(p => !p.fixed && within(p.x, p.y, p.z)).map(p => p.id)); };
    const touchDown = (e: PointerEvent) => {
      const g = G(); if (e.isPrimary) lone(); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); over.current = false; if (g.cinema) g.set({ cinema: false }); if (g.cam === 'movie') { g.set({ cam: 'free', reel: null }); }
      if (fingers.size > 1) { if (!many) undo(); many = live.busy = true; pair = new Pair(...both()); return; } before = { aim: aim.current, start, pending: live.pending }; const d: Down = (down.current = { x: e.clientX, y: e.clientY, id: null, moved: false, way: 'slide' }); letGo();
      // the ground slides along with the finger, unless the camera follows somebody
      if (!live.eyes && G().cam === 'free' && g.screen === 'play') live.busy = true; held = setTimeout(() => rest(e, d), HOLD); if (!building()) return;
      if (isPlacing(g.tool)) {
        const at = grips(), on = gripUnder([e.clientX, e.clientY], at), a = aim.current; if (!live.pending || !a) return; const ray = rayFrom(e, el, camera), body = !on && live.ghosts.some(h => h.piece && rayBox(ray, obb(h.piece), 0.12)); if (!on && !body) return;
        if (on === 'stretch' && !start) start = a; d.way = on === 'stretch' ? 'stretch' : 'move'; const [x, y] = point2(d.way === 'move' && start ? start : a); d.grab = [x - d.x, y - d.y]; live.busy = true;
      } else if (g.tool === 'select' && g.sel) { const t = triggerAt(e); if (t) { hold(e, d, t); d.way = 'carry'; return; } const on = pickBuild(rayFrom(e, el, camera), g.bp, s)?.id; if (!on || g.adding || !chosen(g).includes(on)) return; take(d, on); d.way = 'carry'; live.busy = true; }
    };
    const touchMove = (e: PointerEvent) => {
      const f = fingers.get(e.pointerId), d = down.current; if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY;
      if (many) { if (pair && fingers.size === 2) { const m = pair.move(...both()), p = live.pinch; p.x += m.x; p.y += m.y; p.k *= m.k; p.turn += m.turn; p.tilt += m.tilt; } return; }
      if (!d) return; if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > SLOP) { d.moved = true; if (d.way === 'slide') { letGo(); if (live.busy) { live.pinch.x += e.clientX - d.x - dx; live.pinch.y += e.clientY - d.y - dy; } } } if (!d.moved) return; const [x, y] = d.grab ?? [0, 0];
      if (d.way === 'slide') { if (live.busy) { live.pinch.x += dx; live.pinch.y += dy; } return; }
      if (d.way === 'box') { frameTo(d, e); return; } if (d.way === 'look' || !building()) return;
      if (d.way === 'move' || d.way === 'stretch') { if (isPlacing(G().tool)) aimTo(e.clientX + x, e.clientY + y, d.way === 'move'); return; }
      if (d.trigger) slide(e, d); else if (d.id) drag({ clientX: e.clientX + x, clientY: e.clientY + y }, d.id);
    };
    const touchUp = (e: PointerEvent) => {
      if (!fingers.delete(e.pointerId)) return; if (many) { pair = fingers.size === 2 ? new Pair(...both()) : null; if (!fingers.size) many = live.busy = false; return; } const g = G(), d = down.current; letGo(); down.current = null; live.busy = false; if (!d) return; const end = { x: e.clientX, y: e.clientY };
      if (d.way === 'box' && d.moved) { frameTo(null); live.ponder = false; if (building()) boxed(d, end); else if (g.rec) choose(inside(d, end).map(b => b.id)); return; }
      if (d.way === 'box' || d.way === 'look') { live.ponder = false; if (!building() && g.rec) { const r = g.rec, id = foe(e, r, 'raid', 34) ?? hitBody(rayFrom(e, el, camera), r, player.cursor)?.id; if (id) g.set({ sel: id }); } return; }
      if (g.ground) return; if (!building()) { if (d.moved) return; /* a tap puts away whoever was looked at, and the squad is still in hand */ if (g.phase === 'run' && g.sel && g.squad.length && !g.squad.includes(g.sel)) g.set({ sel: g.squad[0] }); else pick(e); return; }
      if (isPlacing(g.tool)) { if (d.way === 'slide' && !d.moved) { start = null; const h = aimed(rayFrom(e, el, camera)); if (h) { aim.current = h; live.pending = true; refresh(); } } wait(live.pending && live.ghosts.length > 0); return; }
      if (live.hide) { drop(); return; } if (d.trigger) { release(); live.trigger = null; return; } if (d.moved) return;
      if (g.tool === 'fasten') { tie(e); return; } if (g.tool === 'erase') { const id = under(e); if (id) erase(id); return; } const h = pickBuild(rayFrom(e, el, camera), g.bp, s); if (g.tool !== 'select') return; if (g.adding) { if (h?.id) pickMore(h.id); } else if (d.way !== 'carry' || h?.id !== g.sel) g.set({ sel: h?.id ?? null, squad: [] });
    };
    /** A piece chosen with a finger stands in the middle of the view at once, so there is something to take hold of. */
    const appear = () => {
      const g = G(); start = null; if (!live.touch || !building() || !isPlacing(g.tool)) return; if (live.pending && aim.current) { refresh(); return; } const r = el.getBoundingClientRect(), b = s.build, h = aimed(rayFrom({ clientX: r.left + r.width / 2, clientY: r.top + r.height * .46 }, el, camera)); if (!h) return;
      const x = Math.min(b.x1 - .5, Math.max(b.x0 + .5, h.x)), z = Math.min(b.z1 - .5, Math.max(b.z0 + .5, h.z)); if (x !== h.x || z !== h.z) { top.ray.origin.set(x, 30, z); top.ray.direction.copy(DOWN); const at = pickBuild(top.ray, g.bp, s, undefined, 'through'); if (!at) return; aim.current = { ...at, x, z }; } else aim.current = h;
      over.current = false; live.pending = true; refresh(); wait(live.ghosts.length > 0);
    }; appear1.current = appear;
    let mouse: { clientX: number; clientY: number } | null = null, last: { x: number; z: number } | null = null; const top = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0);
    /** Screen directions turned to the nearest yard direction. */
    const turned = (right: number, ahead: number) => { const f = camera.getWorldDirection(new THREE.Vector3()), [x, z] = Math.abs(f.x) > Math.abs(f.z) ? [Math.sign(f.x), 0] : [0, Math.sign(f.z) || -1]; return [right * -z + ahead * x, right * x + ahead * z] as const; };
    act = { floor: (clientX, clientY, height) => rayFrom({clientX, clientY}, el, camera)
      .intersectPlane(F.set(P.set(0, 1, 0), -height), new THREE.Vector3()), move: (right, ahead) => { const g = G(), [dx, dz] = turned(right, ahead), m = g.sel && g.phase === 'build' ? nudgedAll(chosen(g), dx, dz, g.bp, s)?.[0] : null; if (!m) return; if (m.error) g.say(m.error); else g.edit(applyGhost(m, s), `nudge:${g.sel}`); }, nudge: (right, ahead) => { const [dx, dz] = turned(right, ahead), b = s.build, now = live.pending || over.current ? aim.current : null, was = now ?? last ?? { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 }, first = !now && !last, x = Math.min(b.x1, Math.max(b.x0, was.x + (first ? 0 : dx))), z = Math.min(b.z1, Math.max(b.z0, was.z + (first ? 0 : dz))); top.ray.origin.set(x, 30, z); top.ray.direction.copy(DOWN); const h = pickBuild(top.ray, G().bp, s, undefined, 'through'); if (h) { if (start && now) start = { ...start, x: start.x + x - now.x, z: start.z + z - now.z }; else start = null; aim.current = start ? { ...now!, x, z } : { ...h, x, z }; over.current = false; live.pending = true; refresh(); wait(true); } }, place: () => { if (live.pending && !fingers.size && build()) { last = aim.current; start = aim.current = from.current = null; wait(false); show([]); } }, turn: by => { const g = G(); if (live.pending) { g.set({ yaw: (g.yaw + by + 360) % 360 }); refresh(); } }, cancel: () => { if (!live.pending && !from.current && !live.hide && !live.slide) return false; live.slide = live.trigger = null; letGo(); start = aim.current = from.current = down.current = null; live.hide = null; live.busy = false; wait(false); show([]); return true; }, under: () => { if (!mouse || !over.current) return null; aim.current = pickBuild(rayFrom(mouse, el, camera), G().bp, s, undefined, 'through'); return under(mouse); }, grips };

    const project = (x: number, y: number, z: number) => { const r = el.getBoundingClientRect(); P.set(x, y, z).project(camera); return [((P.x + 1) / 2) * r.width + r.left, ((1 - P.y) / 2) * r.height + r.top]; }, dbg = (window as { lb?: object }).lb; if (dbg) Object.assign(dbg, { placePending, turnPending, cancelPending, project, screenOf: (id: string) => { const p = G().bp.pieces.find(x => x.id === id)!; return project(p.x, p.y, p.z); } });

    // ---- mouse and pen ----
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') { touchDown(e); return; } if (e.button !== 0 || !e.isPrimary) return; start = null; if (!heldPlan()) wait(false); const g = G(), r = rayFrom(e, el, camera); down.current = { x: e.clientX, y: e.clientY, id: null, moved: false }; if (g.cinema || g.cam === 'movie') { g.set({ cinema: false, cam: g.cam === 'movie' ? 'free' : g.cam, reel: null }); down.current.moved = true; return; } if (!building()) { /* with the mouse a drag is a box, and Alt or the middle button turns the view */ if (canMove(g) && !live.eyes && !g.aiming && !g.charging && !g.placing && (e.shiftKey || (e.pointerType === 'mouse' && !e.altKey && g.cam === 'free'))) { live.busy = true; el.setPointerCapture(e.pointerId); } return; }
      down.current.plan = heldPlan();
      if (down.current.plan) { el.setPointerCapture(e.pointerId); return; }
      const h = isPlacing(g.tool) ? aimed(r) : pickBuild(r, g.bp, s, undefined, 'under'); aim.current = h; over.current = true; live.trigger = triggerAt(e);
      if (isPlacing(g.tool)) { if (!h) return; from.current = spotFor(brush(), h, g.bp, s); live.busy = true; el.setPointerCapture(e.pointerId); refresh(); }
      else if (g.tool === 'select' && (e.shiftKey || g.adding)) { live.busy = true; el.setPointerCapture(e.pointerId); }
      else if (g.tool === 'select' && live.trigger) { hold(e, down.current, live.trigger); el.setPointerCapture(e.pointerId); }
      else if (g.tool === 'select') { if (h?.id) { down.current.id = h.id; const p = g.bp.pieces.find(x => x.id === h.id); if (p && (members(p.id, g.bp).length > 1 || g.squad.includes(p.id))) { const q = project(p.x, p.y - sizeOf(p)[1] / 2, p.z); down.current.grab = [q[0] - e.clientX, q[1] - e.clientY]; } /* a group keeps its place under the cursor */ live.busy = true; el.setPointerCapture(e.pointerId); } g.set({ sel: h?.id ?? null }); }
      else if (g.tool === 'fasten') { if (tie(e)) live.busy = true; }
      else if (g.tool === 'erase') { const id = under(e); if (id) { live.busy = true; erase(id); } }
    };
    // A blueprint waiting for Place belongs to the tap or keyboard nudge.
    // Moving a mouse to that button on a hybrid screen must not re-aim it.
    const pendingPlan = () => live.pending && !!heldPlan();
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' && !down.current && (pendingPlan() || (e.buttons && heldPlan()))) return;
      if (e.pointerType === 'touch') { touchMove(e); return; } const g = G(), d = down.current; over.current = true; mouse = e; if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) d.moved = true; if (!building()) { over1 = e; if (d?.moved && live.busy) frameTo(d, e); else if (!d) point(); return; }
      if (isPlacing(g.tool)) { if (d && !from.current) return; aim.current = aimed(rayFrom(e, el, camera)); refresh(); return; } if (g.tool === 'fasten') { const c = joint(e); live.joint = c ? pairKey(c.a, c.b) : null; el.style.cursor = c ? 'pointer' : ''; return; }
      if (!d) { live.trigger = triggerAt(e); el.style.cursor = live.trigger ? 'grab' : ''; } else if (d.trigger) { if (d.moved) { el.style.cursor = 'grabbing'; slide(e, d); } return; }
      if (d?.id && d.moved) { const [x, y] = d.grab ?? [0, 0]; drag({ clientX: e.clientX + x, clientY: e.clientY + y }, d.id); } else if (d?.moved && live.busy && g.tool === 'select') frameTo(d, e);
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') { touchUp(e); return; } const g = G(), d = down.current, f = from.current; down.current = null; from.current = null; live.busy = false; if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId); if (e.button !== 0 || !d) return;
      if (!building()) { if (box) { frameTo(null); if (g.rec) choose([...new Set([...(e.shiftKey ? squadOf(g) : []), ...inside(d, { x: e.clientX, y: e.clientY }).map(b => b.id)])]); } else if (!d.moved) pick(e); return; }
      if (d.trigger) el.style.cursor = live.trigger ? 'grab' : '';
      if (live.hide) { drop(); return; }
      if (d.trigger) { release(); return; }
      // Shift adds pieces, one by one or with a box. A plain click on one of them goes back to that one.
      if (g.tool === 'select' && (e.shiftKey || g.adding || box)) {
        if (box) { frameTo(null); boxed(d, { x: e.clientX, y: e.clientY }); }
        else if (!d.moved) { const h = pickBuild(rayFrom(e, el, camera), g.bp, s); if (h?.id) pickMore(h.id); }
        return;
      }
      if (g.tool === 'select' && d.id && !d.moved && g.squad.length) g.set({ squad: [] });
      if (d.plan) {
        if (d.moved || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || d.plan !== heldPlan()) return;
        // A click immediately after orbit must build the preview the player
        // can see. The ground under the pointer may now be somewhere else.
        if (live.pending || !live.ghosts.length) aimPlan(e, false);
        if (build()) { aim.current = null; refresh(); }
        return;
      }
      if (f && isPlacing(g.tool)) {
        build();
        refresh();
      }
    };
    const stop = (e: PointerEvent) => { frontOff(); frameTo(null); if (e.pointerType === 'touch') { if (rockHeld()) groundUp(e, el); fingers.delete(e.pointerId); if (!many) undo(); pair = fingers.size === 2 ? new Pair(...both()) : null; if (!fingers.size) many = live.busy = false; return; } down.current = null; from.current = null; live.busy = false; live.hide = live.slide = live.trigger = null; show([]); }, leave = (e: PointerEvent) => { if (e.pointerType === 'touch') return; live.mouse = null; over.current = false; live.joint = null; if (!down.current) live.trigger = null; if (!from.current && !live.hide && !pendingPlan()) show([]); };
    // Shift and scroll moves the piece up and down instead of the camera. Some systems turn that into sideways scrolling, so both count.
    let rolled = 0, rollAt = 0; const wheel = (e: WheelEvent) => {
      if (!e.shiftKey || !liftable()) return; e.preventDefault(); e.stopImmediatePropagation(); const now = performance.now(), d = e.deltaY || e.deltaX; if (!d) return; if (now - rollAt > 250) rolled = Math.sign(d) * 60; else rolled += d; if (Math.abs(rolled) < 60 || (now - rollAt < 70)) return; rollAt = now; raise(rolled < 0 ? 0.25 : -0.25); rolled = 0;
    };
    el.addEventListener('wheel', wheel, { capture: true, passive: false });
    const felt = (e: PointerEvent) => { live.touch = e.pointerType === 'touch'; }; window.addEventListener('pointerdown', felt, true);
    /** While the ground is shaped a finger moves the rock it lands on, and anything else moves the camera. */
    const onRock = (e: PointerEvent, what: 'down' | 'move' | 'up') => {
      if (e.pointerType !== 'touch' || (!G().ground && !rockHeld())) return false;
      if (what === 'down') { if (rockHeld()) groundUp(e, el); if (e.isPrimary) { lone(); groundDown(e, el, camera); if (rockHeld()) { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); return true; } } touchDown(e); }
      else if (!rockHeld()) (what === 'move' ? touchMove : touchUp)(e); else if (what === 'move') { if (e.isPrimary) groundMove(e, el, camera); } else { fingers.delete(e.pointerId); groundUp(e, el); } return true;
    };
    const first = (e: PointerEvent) => { if (G().placing && e.button === 2) { G().set({ placing: false }); return; } if (!onRock(e, 'down') && !groundDown(e, el, camera) && !frontDown(e)) onDown(e); if (live.orbit) live.orbit.enabled = !live.busy && live.film === null && live.eyes === null; }; // runs before the controls see the press
    const moved = (e: PointerEvent) => {
      if (e.pointerType === 'touch') live.mouse = null; else { const r = el.getBoundingClientRect(); live.mouse = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 }; }
      live.keg = G().placing && e.pointerType !== 'touch' ? footOf(e) : null; if (!onRock(e, 'move') && !groundMove(e, el, camera) && !frontMove(e)) onMove(e);
      // Keep a slightly shaky click from nudging the camera before placement.
      if (down.current?.plan && !down.current.moved) e.stopPropagation();
    }, lifted = (e: PointerEvent) => { if (!onRock(e, 'up') && !groundUp(e, el) && !frontUp(e)) onUp(e); };
    el.addEventListener('pointerdown', first, true); el.addEventListener('pointermove', moved); el.addEventListener('pointerup', lifted); el.addEventListener('pointercancel', stop); el.addEventListener('pointerleave', leave); el.addEventListener('contextmenu', noMenu);
    return () => { window.removeEventListener('pointerdown', felt, true); el.removeEventListener('wheel', wheel, true); el.removeEventListener('pointerdown', first, true); el.removeEventListener('pointermove', moved); el.removeEventListener('pointerup', lifted); el.removeEventListener('pointercancel', stop); el.removeEventListener('pointerleave', leave); el.removeEventListener('contextmenu', noMenu); letGo(); live.ponder = false; live.mouse = null; frontOff(); unpoint(); act = null; aim.current = null; live.ghosts = []; live.hide = null; live.busy = false; live.joint = null; wait(false); };
  }, [camera, gl, s]);
  useEffect(() => { gl.domElement.style.cursor = phase !== 'review' && tool !== 'select' && tool !== 'fasten' ? 'crosshair' : ''; live.joint = null; again.current(); }, [tool, yaw, roll, lift, snap, fastening, wall, bp, phase, gl]);
  useEffect(() => { appear1.current(); }, [tool, phase, wall.plan]);
  return null;
}
