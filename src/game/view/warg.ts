import * as THREE from 'three';
import type { Wound } from '../../sim/wounds.ts';
import { ANIM } from '../../sim/tune.ts';
import { clamp } from '../../sim/math.ts';
import { Kit } from './shapes.ts';
import { joint, span } from './engines.ts';
import { pen, type Batch } from './batch.ts';

const fur = '#51483f', dark = '#302f30', ruff = '#706155', chin = '#b2a28a', nose = '#211f20';
const shape = (f: (k: Kit) => void) => () => { const k = new Kit(); f(k); return k.done(); };
const tooth = '#f2deb1';

export const wargShapes = {
  barrel: shape(k => {
    k.ball(1, { c: fur, k: [.235, .255, .57] });
    k.ball(1, { c: dark, k: [.25, .32, .32], at: [0, .025, .3] });
    k.ball(1, { c: fur, k: [.22, .245, .25], at: [0, -.025, -.37] });
    for (let i = 0; i < 6; i++) {
      const z = -.27 + i * .13;
      k.geo(new THREE.ConeGeometry(.115, .22 + i * .016, 5),
        { c: i % 2 ? dark : '#423d3b', at: [0, .224 + i * .019, z], r: [-.99, 0, 0] });
    }
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
      k.geo(new THREE.ConeGeometry(.142, .37, 5), { c: i === 1 ? ruff : fur,
        at: [side * .175, .16 - i * .115, .28 + .04 * i], r: [-2.15, 0, .32 * side] });
    }
  }),
  wolf: shape(k => {
    k.ball(1, { c: fur, k: [.205, .21, .26] });
    k.box(.24, .135, .28, { c: ruff, at: [0, -.032, .228] }, .04);
    k.box(.168, .09, .094, { c: nose, at: [0, -.001, .351] }, .026);
    for (const side of [-1, 1]) {
      k.geo(new THREE.ConeGeometry(.096, .245, 4), { c: dark, at: [side * .133, .19, -.051], r: [-.28, 0, -.26 * side] });
      k.ball(.037, { c: '#ffb334', at: [side * .112, .047, .19], k: [1, .69, .64] });
      k.box(.142, .047, .087, { c: dark, at: [side * .115, .085, .17], r: [0, side * .27, side * .31] }, .013);
      k.geo(new THREE.ConeGeometry(.026, .114, 5), { c: tooth, at: [side * .087, -.124, .299], r: [Math.PI, 0, 0] });
      k.geo(new THREE.ConeGeometry(.106, .25, 5), { c: chin, at: [side * .148, -.089, .052], r: [-2.55, 0, side * .4] });
    }
  }),
  jaw: shape(k => {
    k.box(.178, .088, .285, { c: chin, at: [0, -.04, .131] }, .028);
    k.box(.159, .025, .244, { c: '#662e28', at: [0, .006, .136] }, .01);
  }),
  brush: shape(k => {
    k.ball(1, { c: fur, k: [.083, .1, .295], at: [0, 0, -.235] });
    k.geo(new THREE.ConeGeometry(.096, .34, 6), { c: dark, at: [0, 0, -.477], r: [-Math.PI / 2, 0, 0] });
  }),
  haunch: shape(k => k.pole(.94, .54, 1, 7, { c: fur })),
  hock: shape(k => k.pole(.88, .64, 1, 6, { c: dark })),
  paw: shape(k => k.box(.124, .1, .206, { c: nose, at: [0, 0, .036] }, .031)),
};

const body = new THREE.Matrix4(), head = new THREE.Matrix4(), limb = new THREE.Matrix4();
const hip = new THREE.Vector3(), knee = new THREE.Vector3(), paw = new THREE.Vector3();
type Parts = Record<keyof typeof wargShapes, Batch>;
const tau = Math.PI * 2;
// The rig faces +Z. Its right paws are at -X, front pair first.
const paws = ['armR', 'armL', 'legR', 'legL'] as const;

// The stride follows distance travelled. Offset the hind pair from the
// forelegs, fold them towards the belly in flight and reach before landing.
export function drawWarg(parts: Parts, feet: THREE.Matrix4, code: number, p: number,
  distance: number, speed: number, time: number, seed: number, flop: number, wounds: readonly Wound[], tick: number) {
  pen.r = pen.g = pen.b = 1;
  const leap = code === ANIM.leap, down = code === ANIM.down || flop > .1;
  let injured = -1;
  if (!leap && !down) {
    // Favor one paw at a time, even when several legs are wounded.
    for (let i = wounds.length - 1; i >= 0 && injured < 0; i--) {
      const w = wounds[i];
      if (w.tick <= tick) injured = paws.findIndex(part => part === w.part);
    }
  }
  const run = leap || down ? 0 : clamp(speed / 3.5, 0, 1);
  const phase = distance / 2.14 + seed, beat = phase * tau;
  const spring = leap ? Math.sin(p * Math.PI) : 0;
  const bite = code === ANIM.strike ? Math.pow(Math.sin(p * Math.PI), 6) : 0;
  const breath = Math.sin(time * 3.6 + seed * 9);
  const h = .727 + run * .052 * Math.cos(beat) + .012 * breath - .064 * bite - .09 * flop;
  const pitch = leap ? -.41 * Math.cos(p * Math.PI) : .108 * run * Math.sin(beat) + .09 * bite;
  joint(body, feet, 0, h, 0, pitch, .04 * run * Math.sin(beat), injured < 0 ? 0 : injured % 2 ? .08 : -.08);
  parts.barrel.put(body);
  joint(limb, body, 0, .04, -.51, -.33 + .26 * spring + .14 * Math.sin(beat), .2 * breath);
  parts.brush.put(limb);
  joint(head, body, 0, .191 - .07 * bite, .548 + .146 * bite, .055 + .08 * breath - pitch * .45, .048 * breath);
  parts.wolf.put(head);
  joint(limb, head, 0, -.093, .057, .06 + .11 * run + .45 * Math.sin(Math.min(1, p * 1.9) * Math.PI) * Number(code === ANIM.strike));
  parts.jaw.put(limb);
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1, front = i < 2, sign = front ? 1 : -1;
    const t = (phase + .13 * (i % 2) + (front ? 0 : .49)) % 1;
    const contact = .355, swing = Math.max(0, (t - contact) / (1 - contact));
    const step = t < contact ? .5 - t / contact : -.5 * Math.cos(swing * Math.PI);
    let lift = .19 * Math.sin(swing * Math.PI) * run;
    if (injured === i) lift += .11;
    const stretch = front ? .34 - .37 * spring : -.41 + .45 * p;
    const dz = leap ? stretch : step * .76 * run;
    const z = front ? .319 : -.367, y = h - Math.sin(pitch) * z;
    const footY = down ? .38 : leap ? .06 + .31 * spring + (front ? 1 - p : p) * .09 : .052 + lift;
    const footZ = z + (leap ? dz - .12 * sign * spring : dz + sign * .06);
    const dy = y - footY, stride = footZ - z, len = Math.max(.001, Math.hypot(dy, stride));
    const bend = sign * Math.sqrt(Math.max(.003, .405 ** 2 - len * len * .25));
    const x = side * .166;
    hip.set(x, y, z).applyMatrix4(feet);
    knee.set(x, (y + footY) / 2 - stride * bend / len, (z + footZ) / 2 - dy * bend / len).applyMatrix4(feet);
    paw.set(x, footY, footZ).applyMatrix4(feet);
    span(parts.haunch, knee, hip, front ? .111 : .143);
    span(parts.hock, paw, knee, .072);
    joint(limb, feet, x, footY, footZ, leap ? .45 : lift * 1.35);
    parts.paw.put(limb);
  }
}
