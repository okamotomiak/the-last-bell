// Who holds the camera when the player does not: the movie camera, the one behind a soldier and the one behind their eyes.
import * as THREE from 'three';
import type { OrbitControls as Orbit } from 'three-stdlib';
import type { Scenario, V3 } from '../../sim/model.ts';
import { clamp } from '../../sim/math.ts';
import { HZ } from '../../sim/tune.ts';
import { alive, headTick, indexOf, type Recording } from '../recording.ts';
import { camOf, player, useGame } from '../store.ts';
import { play } from '../sound.ts';
import { isDown } from '../story.ts';
import { Director, blocksAt, clearTo, slowMotion, spotsAt, struck, type Block, type Picture, type Setting } from './director.ts';
import { calm, live } from './live.ts';
import { facing, headed, nextStar, starAt, turnTo, type Star } from './soldier.ts';
import { landHeight } from './world.ts';

const { sin, cos, atan2, hypot, max, min, PI, exp } = Math, P = new THREE.Vector3(), Q = new THREE.Quaternion(), H = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), S = new THREE.Vector3();
const glide = (x: number) => x * x * (3 - 2 * x);
/** How wide the movie picture is for its height. */
export const WIDE = 2.39;
/** Which clip of the highlights a tick is in, or the next one to come. */
export const clipAt = (reel: { from: number; to: number }[], tick: number) => reel.findIndex(c => tick < c.to);
/** Whoever is most worth following: the one selected, else somebody in the thick of it. */
export function starOf(r: Recording, sel: string | null, tick: number): string | null {
  const fit = (k?: number) => { const b = k === undefined ? undefined : r.bodies[k]; return b?.kind === 'unit' && alive(b, tick) && !isDown(r, b.id, tick) ? b : null; }, own = sel && fit(indexOf(r).liveSlot(sel, tick)); if (own) return own.id;
  const busy = spotsAt(r, tick, headTick(r)).flatMap(s => s.slots).map(k => fit(k)).filter(b => b !== null); return (busy.find(b => b.side === 'home') ?? busy[0])?.id ?? nextStar(r, null, tick);
}
const STRAIGHT = [0, 0], ROUND = [STRAIGHT, [.5, .15], [-.5, .15], [0, .4], [.9, .2], [-.9, .2], [0, .75], [1.4, .3], [-1.4, .3], [2.2, .3], [-2.2, .3]];
export class Operator {
  private director = new Director(); private pic: Picture = { eye: [0, 0, 0], look: [0, 0, 0], fov: 40 }; private was: 'free' | 'follow' | 'eyes' | 'movie' = 'free'; private star: string | null = null; private sel: string | null = null; private rec: Recording | null = null;
  // the camera behind a soldier: round which way, how high, how far
  private az = 0; private el = .3; private far = 4; private at = new THREE.Vector3(); private put = new THREE.Vector3(); private look = new THREE.Vector3(); private shy = 1; private idle = 9; private gone = 0; private t = 1; private from = new THREE.Vector3(); private aim = new THREE.Vector3(); private solid: Block[] = []; private count = 0; private shown = 0; /** up to where the big moments have had their beat of the drum */ private heard = 0; private round = STRAIGHT; private aside = 0; private over = 0;
  // the one behind their eyes
  private yaw = 0; private pitch = 0; private off = new THREE.Vector3(); private fresh = true; private seen = -1;
  /** Turning the head with the mouse, in radians, and how long ago. */
  readonly turned = { yaw: 0, pitch: 0, idle: 9, fov: 62 };
  private home: () => { look: V3; d: number };
  constructor(home: () => { look: V3; d: number }) { this.home = home; }
  /** Does the work of this frame. True while it, and not the player, has the camera. */
  step(s: Scenario, camera: THREE.PerspectiveCamera, o: Orbit, raw: number, aspect: number): boolean {
    const g = useGame.getState(), r = g.rec, cam = camOf(g), dt = min(raw, .1);
    if (cam === 'free' || !r) { if (g.cam !== 'free') g.set({ cam: 'free', reel: null }); if (this.was !== 'free') this.leave(camera, o); return false; }
    if (this.rec !== r) { this.rec = r; this.director = new Director(); this.star = null; }
    const begun = this.was !== cam, tick = player.cursor; player.focus = null; if (begun) { if (cam !== 'movie') this.fresh = true; if (cam === 'movie') { this.director = new Director(); this.shown = 0; } this.sel = g.sel; live.soft.k = 0; }
    const before = this.was; this.was = cam; live.eyes = null; live.clean = cam !== 'follow'; live.slow = g.phase === 'review' && !calm() && !g.reducedFX ? slowMotion(r, tick, cam === 'movie' ? null : g.star, cam === 'movie' ? this.director.ride : null, cam === 'movie' && g.reel ? g.reel[clipAt(g.reel, tick)] : null) : 1;
    if (cam === 'movie') { this.movie(s, camera, o, r, g.playing ? dt : 0, aspect); return this.was === 'movie'; }
    // whoever is picked is followed next
    if (g.sel !== this.sel) { this.sel = g.sel; const k = g.sel ? indexOf(r).liveSlot(g.sel, tick) : undefined; if (k !== undefined && r.bodies[k].kind === 'unit' && g.sel !== g.star) g.set({ star: g.sel }); }
    let id = useGame.getState().star, star = starAt(r, id, tick); this.gone = !star || star.down ? this.gone + (g.playing ? dt : 0) : 0;
    if (!star && !id || this.gone > 2.5 || !star && this.star !== id) { const next = nextStar(r, id, tick, false, false) ?? starOf(r, null, tick); this.gone = 0; if (!next) { g.set({ cam: 'free' }); this.leave(camera, o); return false; } id = next; star = starAt(r, id, tick); g.set({ star: id, ...(g.sel ? { sel: id } : {}) }); this.sel = useGame.getState().sel; }
    const change = id !== this.star; this.star = id; if (change) this.fresh = true;
    if (cam === 'eyes') { o.enabled = false; if (star) live.eyes = this.view; if (live.eyes) live.eyes.id = id!; live.soft.k = 0; return true; }
    if (star) this.behind(s, camera, o, r, star, dt, begun || change, begun && before === 'free'); return true;
  }
  /** Where the head was drawn, filled in by the painter. */
  private view = { id: '', m: new THREE.Matrix4(), on: false };
  private leave(camera: THREE.PerspectiveCamera, o: Orbit) { // the player goes on from the same place, looking the same way
    this.was = 'free'; live.fade = 1; live.eyes = null; live.clean = false; live.slow = 1; live.soft.k = 0; o.enabled = !live.busy; o.minDistance = 2.5; this.star = null; camera.up.set(0, 1, 0);
    camera.getWorldDirection(P); const d = clamp(camera.position.distanceTo(o.target), 3, 14); o.target.copy(camera.position).addScaledVector(P, d); if (o.target.y < 0 && P.y < -.05) o.target.copy(camera.position).addScaledVector(P, max(2.6, -camera.position.y / P.y)); o.target.y = max(0, o.target.y); o.update();
  }
  private movie(s: Scenario, camera: THREE.PerspectiveCamera, o: Orbit, r: Recording, dt: number, aspect: number) {
    const g = useGame.getState(), replay = g.phase === 'review', reel = g.reel, over = r.result && !replay && player.cursor > r.result.tick + 3 * HZ; let clip: Setting['clip'] = null;
    if (reel) { // from one highlight to the next
      const i = clipAt(reel, player.cursor), c = reel[i]; if (!c) { live.reelDone?.(); return this.leave(camera, o); }
      if (player.cursor < c.from) { player.cursor = c.from; player.jumped++; } clip = c;
    } else if (over || replay && !g.playing && player.cursor >= headTick(r) - 1) { g.set({ cam: 'free' }); return this.leave(camera, o); }
    if (this.heard < player.cursor && player.cursor - this.heard < HZ / 2 && struck(r, this.heard, player.cursor)) play('sting', min(1, g.music / 100 * 2)); this.heard = player.cursor;
    o.enabled = false; const tall = clamp(WIDE / aspect, 1, 1.5);
    this.director.film(r, player.cursor, dt, player.jumped, { until: headTick(r) - 2, replay, home: this.home(), calm: calm(), aspect, ground: (x, z) => landHeight(s, x, z), clip, speed: g.speed }, this.pic);
    const { eye, look, fov } = this.pic; camera.up.set(0, 1, 0); camera.position.set(...eye); camera.lookAt(...look); o.target.set(...look); lens(camera, 2 * Math.atan(Math.tan(fov * PI / 360) * tall) * 180 / PI);
    live.soft.at = hypot(look[0] - eye[0], look[1] - eye[1], look[2] - eye[2]); live.soft.k = live.soft.at > 12 ? .15 : 1;
    // a film comes up out of the dark and goes back into it
    if (clip) { this.shown += dt; live.fade = min(1, this.shown / .7, clip === reel!.at(-1) ? max(0, (clip.to - 2 - player.cursor) / HZ / live.slow / .9) : 1); }
  }
  private behind(s: Scenario, camera: THREE.PerspectiveCamera, o: Orbit, r: Recording, star: Star, dt: number, anew: boolean, first: boolean) {
    const big = star.tall, k = max(1, 1.2 / camera.aspect), yaw = star.yaw + PI; o.enabled = !live.busy; o.minDistance = max(1.4, big * .8); o.maxDistance = 40; S.set(star.at[0], star.at[1] + (star.down ? .5 : big * .82), star.at[2]);
    if (anew) { if (first || this.fresh) { this.az = yaw + (first ? .45 : .3); this.el = .24; this.far = (big * 1.75 + 1.3) * k; } this.from.copy(camera.position); this.aim.copy(o.target); this.t = calm() || camera.position.distanceTo(S) > 45 ? 1 : 0; this.at.copy(S); this.idle = 9; this.shy = 1; this.round = STRAIGHT; this.fresh = false; }
    else if (this.t >= 1) { // what the player did with the mouse since the last picture
      P.copy(camera.position).sub(o.target); const d = P.length(), was = this.put.length(), az = atan2(P.x, P.z), el = Math.asin(clamp(P.y / d, -1, 1)), az0 = atan2(this.put.x, this.put.z), el0 = Math.asin(clamp(this.put.y / was, -1, 1)); if (Math.abs(d / was - 1) > 1e-3) this.far = clamp(this.far * d / was, o.minDistance, 30);
      const da = atan2(sin(az - az0), cos(az - az0)), de = el - el0; if (Math.abs(da) + Math.abs(de) > 1e-4) { this.az += da; this.el = clamp(this.el + de, -.15, 1.45); this.idle = 0; } else this.idle += dt;
    }
    // drift round behind them, slower the less there is to make up
    if (this.idle > 2.5 && !star.down && dt) { const off = atan2(sin(yaw - this.az), cos(yaw - this.az)); if (Math.abs(off) > .35) this.az += (off - .35 * Math.sign(off)) * (1 - exp(-dt * (calm() ? .5 : 1.1))); }
    if (this.at.distanceTo(S) > 6) this.at.copy(S); else { const v = 1 - exp(-dt * 11 * max(1, useGame.getState().speed)); this.at.x += (S.x - this.at.x) * v; this.at.z += (S.z - this.at.z) * v; this.at.y += (S.y - this.at.y) * v * .6; }
    if (this.count++ % 6 === 0 || anew) { // with a wall at their back the camera looks over it, or from the side
      this.solid = blocksAt(r, player.cursor); const a = this.at.toArray() as V3, free = ([u, v]: number[]) => clearTo(a, [a[0] + sin(this.az + u) * cos(this.el + v) * this.far, a[1] + sin(this.el + v) * this.far, a[2] + cos(this.az + u) * cos(this.el + v) * this.far], this.solid, .18);
      if (this.idle > 1 && free(this.round) < .75 || this.round !== STRAIGHT && free(STRAIGHT) > .9) this.round = ROUND.reduce((b, q) => free(q) - Math.abs(q[0]) * .06 - q[1] * .1 > free(b) - Math.abs(b[0]) * .06 - b[1] * .1 + .02 ? q : b); if (anew) [this.aside, this.over] = this.round;
    }
    const w = 1 - exp(-dt * 2.2); this.aside += (this.round[0] - this.aside) * w; this.over += (this.round[1] - this.over) * w; const az = this.az + this.aside, el = min(1.45, this.el + this.over);
    P.set(sin(az) * cos(el), sin(el), cos(az) * cos(el)); this.look.copy(P).multiplyScalar(this.far).add(this.at); const open = clearTo(this.at.toArray() as V3, this.look.toArray() as V3, this.solid, .18), to = open < 1 ? max(.8 / this.far, open - .15 / this.far) : 1; this.shy += (to - this.shy) * (to < this.shy ? 1 - exp(-dt * 14) : 1 - exp(-dt * 2.5));
    this.look.copy(P).multiplyScalar(this.far * this.shy).add(this.at); this.look.y = max(this.look.y, landHeight(s, this.look.x, this.look.z) + .3); this.t = min(1, this.t + dt / .9); const u = glide(this.t);
    camera.up.set(0, 1, 0); camera.position.lerpVectors(this.from, this.look, u); o.target.lerpVectors(this.aim, this.at, u); camera.lookAt(o.target); this.put.copy(camera.position).sub(o.target); lens(camera, camera.fov + (46 - camera.fov) * (1 - exp(-dt * 6))); live.soft.at = this.far * this.shy; live.soft.k = .35;
  }
  /** After the painter and before the picture is taken: the camera goes where the eyes are. */
  through(camera: THREE.PerspectiveCamera, o: Orbit, raw: number) {
    const e = live.eyes, g = useGame.getState(), r = g.rec; if (!e || !r || this.was !== 'eyes') return; const dt = min(raw, .1), star = starAt(r, e.id, player.cursor); if (!star) return;
    const soft = calm(), jump = this.fresh || this.seen !== player.jumped, by = (t: number) => jump ? 1 : 1 - exp(-dt / t), neck = headed(star.b), tall = star.tall; this.fresh = false; this.seen = player.jumped; let nod = 0, turn = 0;
    if (neck && e.on) { e.m.decompose(P, Q, S); H.copy(Q); P.add(V.set(0, .115 * S.y, .12 * S.z).applyQuaternion(Q)); F.set(0, 0, 1).applyQuaternion(Q); turn = atan2(sin(atan2(F.x, F.z) - star.yaw), cos(atan2(F.x, F.z) - star.yaw)); nod = Math.asin(clamp(F.y, -1, 1)); }
    else { const front = star.b.type === 'dornak' ? 2.6 : star.b.dims[0] * 1.3 + .2; P.set(star.at[0] + sin(star.yaw) * front, star.at[1] + tall * (star.down ? .35 : .86), star.at[2] + cos(star.yaw) * front); }
    e.on = false; // the body carries the head, and only the bobbing against it is softened
    P.sub(V.set(star.at[0], star.at[1], star.at[2])); if (jump) this.off.copy(P); else this.off.lerp(P, by(star.down ? .05 : soft ? .6 : .07)); const foe = star.down ? null : facing(r, star, player.cursor), T = this.turned; T.idle += dt; if (T.idle > 3) { T.yaw *= exp(-dt * 1.5); T.pitch *= exp(-dt * 1.5); }
    let want = star.yaw + clamp(turn, -1, 1) * (soft ? .15 : .45), tilt = clamp(nod, -.7, .5) * (soft ? .1 : .3) - .03; const y = star.at[1] + this.off.y;
    if (foe) { const dx = foe[0] - star.at[0], dz = foe[2] - star.at[2], to = atan2(sin(atan2(dx, dz) - want), cos(atan2(dx, dz) - want)); want += clamp(to, -.6, .6) * .7; tilt = tilt * .5 + clamp(atan2(foe[1] - y, max(1, hypot(dx, dz))), -.6, .6) * .6; }
    if (jump) { this.yaw = want; this.pitch = tilt; T.yaw = T.pitch = 0; } this.yaw = turnTo(this.yaw, want, by(soft ? .5 : .16)); this.pitch += (tilt - this.pitch) * by(soft ? .6 : .2);
    camera.position.copy(this.off).add(V); E.set(clamp(this.pitch + T.pitch, -1.35, 1.35), this.yaw + T.yaw + PI, 0); Q.setFromEuler(E);
    if (star.down && neck && !soft) { H.multiply(M2.setFromAxisAngle(UP, PI)); if (jump) this.lie.copy(H); this.lie.slerp(H, by(.12)); this.sunk = min(1, this.sunk + dt * 2.5); Q.slerp(this.lie, this.sunk * .8); } else { this.sunk = 0; this.lie.copy(Q); }
    camera.position.y = max(camera.position.y, star.at[1] + .16); camera.quaternion.copy(Q); lens(camera, T.fov); camera.updateMatrixWorld(); camera.getWorldDirection(F); o.target.copy(camera.position).addScaledVector(F, 4); live.eye[0] = camera.position.x; live.eye[1] = camera.position.y; live.eye[2] = camera.position.z;
  }
  private lie = new THREE.Quaternion(); private sunk = 0;
}
const V = new THREE.Vector3(), F = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), M2 = new THREE.Quaternion();
/** Changes the lens only when it is another one. */
export function lens(camera: THREE.PerspectiveCamera, fov: number) { if (Math.abs(camera.fov - fov) < .01) return; camera.fov = fov; camera.updateProjectionMatrix(); }
