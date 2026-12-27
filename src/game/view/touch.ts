// What fingers on the yard mean. Only numbers in and numbers out, so it can be tested without a screen. See docs/mobile-controls.md.
import type { Tool, Wall } from '../editing.ts';
import { isPlacing } from '../editing.ts';

export type XY = readonly [number, number];
/** Pixels a finger may tremble and still count as a tap, milliseconds until a still finger counts as held, and how near a finger has to come down to a grip. */
export const SLOP = 10, HOLD = 380, REACH = 34;
/** Pixels two fingers travel before they are read, radians and pixels of twist before the view starts to turn. */
const SETTLE = 8, TWIST = .14, ARC = 12;

const apart = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const angle = (a: XY, b: XY) => Math.atan2(b[1] - a[1], b[0] - a[0]);
/** The short way round. */
export const wrap = (a: number) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;

/** What a movement of two fingers does to the camera: a slide in pixels, a zoom factor for the distance, a turn in radians, clockwise on screen, and a tilt in pixels. */
export type Move = { x: number; y: number; k: number; turn: number; tilt: number };
export const still = (): Move => ({ x: 0, y: 0, k: 1, turn: 0, tilt: 0 });

/** Two fingers, as on a map: slide, pinch and twist all at once, or both up and down side by side to tilt. */
export class Pair {
  private was: [XY, XY]; private from: [XY, XY]; private way: 'tilt' | 'map' | null = null; private turning = false;
  constructor(a: XY, b: XY) { this.was = this.from = [a, b]; }
  private read(a: XY, b: XY) {
    const [p, q] = this.from, ax = a[0] - p[0], ay = a[1] - p[1], bx = b[0] - q[0], by = b[1] - q[1], far = Math.max(Math.hypot(ax, ay), Math.hypot(bx, by)); if (far < SETTLE) return null;
    const upright = (x: number, y: number) => Math.abs(y) > Math.abs(x) * 1.6, together = Math.sign(ay) === Math.sign(by) && Math.min(Math.abs(ay), Math.abs(by)) > SETTLE / 2;
    if (upright(ax, ay) && upright(bx, by) && together && Math.abs(Math.abs(ay) - Math.abs(by)) < far * .6) return 'tilt';
    // the fingers report one after the other, so one that moves alone is given time for the other to follow
    return Math.min(Math.hypot(ax, ay), Math.hypot(bx, by)) < SETTLE / 2 && far < SETTLE * 2.5 ? null : 'map';
  }
  move(a: XY, b: XY): Move {
    const [p, q] = this.was, m = still(); if (!this.way) { this.way = this.read(a, b); this.was = this.way ? [a, b] : this.was; return m; } this.was = [a, b];
    const y = (a[1] + b[1] - p[1] - q[1]) / 2; if (this.way === 'tilt') { m.tilt = y; return m; }
    m.x = (a[0] + b[0] - p[0] - q[0]) / 2; m.y = y; m.k = Math.max(20, apart(p, q)) / Math.max(20, apart(a, b));
    const spun = wrap(angle(a, b) - angle(...this.from)); if (this.turning) m.turn = wrap(angle(a, b) - angle(p, q)); else if (Math.abs(spun) > TWIST && Math.abs(spun) * apart(a, b) / 2 > ARC) this.turning = true;
    return m;
  }
}

/** True for what can be drawn out into a row, a course of stones or a larger floor. The others stand alone, whatever the finger does. */
export const stretches = (t: Tool, wall?: Pick<Wall, 'plan' | 'swing' | 'deadfall'>) => isPlacing(t) && !ALONE.has(t) && !(t === 'logroll' && (wall?.plan || wall?.swing || wall?.deadfall));
const ALONE = new Set<Tool>(['arch', 'bridge', 'wedge', 'woodCrenels', 'stoneCrenels', 'timberWall', 'watchtower']);

/** Where the grips of a waiting ghost stand on screen. They keep clear of the piece, so no finger covers it: under it, or over it near the lower edge. `far` is the end that is drawn out. */
export function gripsAt(foot: XY, far: XY | null, w: number, h: number, bottom: number): { move: XY; stretch: XY | null } {
  const held = (x: number, y: number): XY => [Math.min(w - 28, Math.max(28, x)), Math.min(h - 28, Math.max(28, y))], down = foot[1] + 62 < h - bottom, move = held(foot[0], foot[1] + (down ? 62 : -104));
  if (!far) return { move, stretch: null };
  // beside the far end, on the side away from where the row begins, and never on top of the other grip
  const side = far[0] >= foot[0] ? 1 : -1; let stretch = held(far[0] + side * 54, far[1]); if (apart(stretch, move) < 56) stretch = held(move[0] + side * 60, move[1]);
  if (apart(stretch, move) < 56) stretch = held(move[0] - side * 60, move[1]);
  return { move, stretch };
}
/** The grip a finger comes down on, the nearer one of two. */
export function gripUnder(p: XY, g: { move: XY; stretch: XY | null } | null): 'move' | 'stretch' | null {
  if (!g) return null; const a = apart(p, g.move), b = g.stretch ? apart(p, g.stretch) : Infinity; return Math.min(a, b) > REACH ? null : b < a ? 'stretch' : 'move';
}
