import type RAPIER from '@dimforge/rapier3d-compat';
import { joint, stones, taper, type Ashlar } from './ashlar.ts';
import { add, clamp, dist, hash, mul, qo, rot, sub, v, yawQ } from './math.ts';
import type { Bay, MasonryState } from './masonry.ts';
import type { V3 } from './model.ts';
import type { Solid } from './nav.ts';
import type { RB, Simulation } from './sim.ts';

/** How well the stones of a falling tower hold on to anything, until they lie. */
const SLIP = 0.12;

interface Block extends Ashlar {
  rb: RB;
  col: RAPIER.Collider;
  wear: number;
  loose: boolean;
}

// Mortar fills the joints until a block moves. This prevents arrows and
// raycasts from slipping through the hairline seams of a sound wall.
function shapeOf(R: Simulation['R'], o: Ashlar, gap: number) {
  const [w, h, d] = o.dims.map((x) => (x - gap) / 2);
  return o.role !== 'ring'
    ? R.ColliderDesc.cuboid(w, h, d)
    : R.ColliderDesc.convexHull(
        new Float32Array([-1, 1].flatMap((y) => [-w * taper, y * h, -d, w * taper, y * h, -d, w, y * h, d, -w, y * h, d])),
      )!;
}

// Every stone owns its body from the start. Mortar locks it in place until
// impact or loss of bearing turns that same body into mobile rubble.
export class Stonework {
  blocks: Block[];
  private handles = new Map<number, Block>();
  roofLost = false;
  constructor(S: Simulation, layout: Ashlar[]) {
    const R = S.R;
    this.blocks = layout.map((o) => {
      const rb = S.w.createRigidBody(
        R.RigidBodyDesc.fixed()
          .setTranslation(...o.c)
          .setRotation(qo(yawQ(o.yaw))),
      );
      const shape = shapeOf(R, o, 0);
      const col = S.w.createCollider(shape.setDensity(2100).setFriction(S.grip(S.T.stoneFriction)), rb);
      const block = { ...o, rb, col, wear: 0, loose: false };
      this.handles.set(col.handle, block);
      return block;
    });
  }
  static build(S: Simulation, b: Bay) {
    const layout = stones(b);
    return layout.length ? new Stonework(S, layout) : undefined;
  }
  solids(): Solid[] {
    return this.blocks
      .filter((o) => !o.loose && o.role !== 'merlon')
      .map((o) => {
        const c = Math.cos(o.yaw),
          s = Math.sin(o.yaw);
        // Nav stores one walkable height per cell. The inaccessible air below
        // an intact tower floor is not a second route through the tower.
        const h = mul(o.dims, 0.5),
          centre: V3 = [...o.c];
        if (o.role === 'deck') centre[1] = h[1] = (centre[1] + h[1]) / 2;
        return {
          c: centre,
          h,
          ax: [
            [c, 0, -s],
            [0, 1, 0],
            [s, 0, c],
          ],
          id: 'rock',
          fixed: true,
          moving: false,
        };
      });
  }
  strike(S: Simulation, b: Bay, handle: number, p: V3, power: number, by: string) {
    const bonded = this.blocks.filter((o) => !o.loose);
    if (!bonded.length) return;
    // A roof carries its blow to the nearest bearing stone.
    const hit = this.handles.get(handle) ?? bonded.reduce((a, c) => (dist(a.c, p) < dist(c.c, p) ? a : c));
    if (hit.loose) return;
    const released: Block[] = [],
      ram = by.startsWith('ram-');
    const shaken: Block[] = [];
    const detach = (o: Block, force: number) => {
      o.loose = true;
      released.push(o);
      // A direct blow can crush the struck stone. Without a
      // fracture a tapered stone wedged between intact neighbours cannot
      // move inward at all. The largest fragments continue through Rapier.
      if (o === hit && (ram || force > 730 * S.T.stoneStrength)) {
        S.w.removeRigidBody(o.rb);
        const q = yawQ(o.yaw),
          [w, h, d] = o.dims;
        const outward = rot(q, [0, 0, 1]),
          side = (p[0] - o.c[0]) * outward[0] + (p[2] - o.c[2]) * outward[2] < 0 ? -1 : 1;
        const speed = Math.min(4.2, force / 460);
        for (const sign of [-1, 1]) {
          const id = 'chip-' + b.index + '-' + o.key + '-' + (sign + 1);
          const off: V3 = [sign * w * 0.21, sign * h * 0.1, side * d * 0.17];
          const chip = S.make(
            id,
            b.id,
            'stone',
            [Math.min(w * 0.34, 0.46), Math.min(h * 0.5, 0.32), Math.min(d * 0.47, 0.34)],
            add(o.c, rot(q, off)),
            q,
            false,
            { wear: 0.5, cut: [true, true] },
          );
          chip.shifted = true;
          const eject = b.kind === 'wall' || b.kind === 'parapet' || sign === 1;
          chip.rb.setLinvel(v(rot(q, [sign * speed * 0.23, 0.45 * sign, side * speed * (eject ? 1 : -1)])), true);
          chip.rb.setAngvel(v([sign * 3, sign, 2]), true);
        }
        return;
      }
      o.col.setShape(shapeOf(S.R, o, joint).shape);
      S.freeStone(
        o.rb,
        o.col,
        'ashlar-' + b.index + '-' + o.key,
        b.id,
        o.dims.map((d) => d - joint) as V3,
        Math.min(0.75, o.wear),
        o.role === 'ring',
      );
      if (dist(o.c, hit.c) < 1.6) shaken.push(o);
      if (!force) {
        // An undermined stone pitches toward the missing part of its bed.
        const lost = o.bearing.find(([key]) => this.blocks[key].loose);
        if (lost) {
          const [dx, , dz] = sub(this.blocks[lost[0]].c, o.c);
          o.rb.setAngvel({ x: clamp(dz, -1, 1), y: 0, z: clamp(-dx, -1, 1) }, true);
        }
      }
    };
    for (const o of bonded) {
      const d = dist(o.c, hit.c);
      if (d > 1.65) continue;
      const stress = o === hit ? 1 : Math.max(0, 1 - d / 1.65) * (ram ? 1.12 : 0.56);
      const strength = (o.role === 'merlon' ? 520 : 920) * (0.91 + 0.18 * hash(o.key, b.index)) * S.T.stoneStrength;
      o.wear += (power * stress) / strength;
      if (o.wear >= 1) detach(o, power * (o === hit ? 0.82 : 0.12));
    }
    // Courses are ordered bottom up. A stone can span a missing joint,
    // but cracked mortar needs more support than an intact bed.
    for (const o of bonded) {
      if (o.loose || !o.bearing.length) continue;
      const share = o.bearing.reduce((n, [key, f]) => n + (this.blocks[key].loose ? 0 : f), 0);
      if (share < (o.role === 'deck' ? 0.6 : 0.36 + 0.29 * o.wear)) detach(o, 0);
    }
    // Split the remaining shock between nearby broken joints. The outer
    // facing spalls towards free space, while the backing is driven inward.
    const weight = (o: Block) => 1 - dist(o.c, hit.c) / 1.6;
    const total = shaken.reduce((sum, o) => sum + weight(o), 0);
    for (const o of shaken) {
      const dir = rot(yawQ(o.yaw), [0, 0, 1]);
      const front = (p[0] - o.c[0]) * dir[0] + (p[2] - o.c[2]) * dir[2] > 0 ? 1 : -1;
      const direction = o.role === 'ring' ? 1 : b.kind === 'wall' && o.c[2] >= b.boxes.at(-1)!.c[2] - 0.01 ? 1 : -front;
      const arm = sub(p, o.c),
        k = Math.min(1, 0.42 / (Math.hypot(...arm) || 1));
      const at = add(o.c, mul(arm, k));
      o.rb.applyImpulseAtPoint(v(mul(dir, (direction * power * 0.72 * weight(o)) / total)), v(at), true);
    }
    return { state: this.state(b), released };
  }
  /** The lowest ring of a tower whose stones no longer hold its middle, if there is one, and the way everything over it will go. */
  leans(b: Bay): { way: V3; from: number } | null {
    const [x, , z] = b.boxes[0].c, rings = new Map<number, Block[]>();
    for (const o of this.blocks) if (o.role === 'ring') { const y = Math.round((o.c[1] - o.dims[1] / 2) * 100) / 100; rings.set(y, [...(rings.get(y) ?? []), o]); }
    for (const [from, ring] of [...rings].sort((p, q) => p[0] - q[0])) {
      const stand = ring.filter((o) => !o.loose);
      if (stand.length === ring.length) continue;
      if (!stand.length) return { way: [0, 0, 0], from };
      const around = stand.map((o) => Math.atan2(o.c[0] - x, o.c[2] - z)).sort((p, q) => p - q);
      // it stands as long as no side of it as wide as half the ring is without a stone
      let wide = 0, way = 0;
      around.forEach((a, i) => {
        const next = i + 1 < around.length ? around[i + 1] : around[0] + 2 * Math.PI;
        if (next - a > wide) { wide = next - a; way = (a + next) / 2; }
      });
      if (wide > Math.PI) return { way: [Math.sin(way), 0, Math.cos(way)], from };
    }
    return null;
  }
  /** Everything over the ring at height `from` goes over, away from the stones that still stand. Those stay as a stump. */
  topple(S: Simulation, b: Bay, way: V3, from: number) {
    const [x, , z] = b.boxes[0].c, a = b.boxes[0].h[0], released: Block[] = [], held: (() => void)[] = [], stump = from + 1.3, spin = 0.42;
    for (const o of this.blocks) {
      if (o.loose || o.c[1] < (Math.hypot(...way) ? stump : from)) continue;
      o.loose = true; released.push(o);
      o.col.setShape(shapeOf(S.R, o, joint).shape);
      S.freeStone(o.rb, o.col, 'ashlar-' + b.index + '-' + o.key, b.id, o.dims.map((d) => d - joint) as V3, Math.min(0.75, o.wear), o.role === 'ring');
      // it turns as one piece about its far edge to begin with, and comes apart on the way down
      const up = o.c[1] - from, ahead = (o.c[0] - x) * way[0] + (o.c[2] - z) * way[2] + a;
      o.rb.setLinvel(v([way[0] * spin * up, -spin * ahead * Math.hypot(...way), way[2] * spin * up]), true);
      o.rb.setAngvel(v([way[2] * spin, 0, -way[0] * spin]), true);
      // the mortar is dust now: between two walls they would jam and stay up as a column otherwise
      const grip = o.col.friction(), rule = o.col.frictionCombineRule();
      o.col.setFriction(SLIP); o.col.setFrictionCombineRule(S.R.CoefficientCombineRule.Min);
      held.push(() => { if (o.col.isValid()) { o.col.setFriction(grip); o.col.setFrictionCombineRule(rule); } });
    }
    if (b.boxes[0].roof) this.roofLost = true;
    return { state: this.state(b), released, settle: () => held.forEach((f) => f()) };
  }
  private state(b: Bay): MasonryState {
    const loose: number[] = [],
      cracked: [number, number][] = [];
    let height = b.base;
    for (const o of this.blocks) {
      if (o.loose) loose.push(o.key);
      else {
        height = Math.max(height, Math.min(b.crown, o.c[1] + o.dims[1] / 2));
        if (o.wear > 0.01) cracked.push([o.key, o.wear]);
      }
    }
    if (b.boxes[0].roof) {
      const rim = this.blocks.filter((o) => o.c[1] + o.dims[1] / 2 >= b.crown - 0.01);
      if (rim.filter((o) => o.loose).length > rim.length * 0.4) this.roofLost = true;
    }
    const wear = clamp(loose.length / this.blocks.length + Math.max(0, ...cracked.map((c) => c[1])) * 0.35, 0, 1);
    return { index: b.index, height, wear, loose, cracked, roofLost: this.roofLost };
  }
}
