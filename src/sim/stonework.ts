import type RAPIER from '@dimforge/rapier3d-compat';
import { joint, stones, taper, type Ashlar } from './ashlar.ts';
import { add, clamp, dist, hash, mul, qo, rot, sub, v, yawQ } from './math.ts';
import { rough, solid } from './shards.ts';
import { roofOf, type Bay, type MasonryState } from './masonry.ts';
import { Mortar } from './mortar.ts';
import type { Slabs } from './slabs.ts';
import type { V3 } from './model.ts';
import type { Solid } from './nav.ts';
import type { RB, Simulation } from './sim.ts';

/** What a tower's roof weighs, kg per cubic metre of its cone. */
export const ROOF = 160;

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
  private mortar?: Mortar;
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
    const shaken: Block[] = []; let ground = false as boolean;
    const detach = (o: Block, force: number) => {
      o.loose = true;
      released.push(o);
      // A direct blow can crush the struck stone. Without a
      // fracture a tapered stone wedged between intact neighbours cannot
      // move inward at all. The largest fragments continue through Rapier.
      if (o === hit && (ram || force > 730 * S.T.stoneStrength)) {
        S.w.removeRigidBody(o.rb); ground = true;
        const q = yawQ(o.yaw),
          [w, h, d] = o.dims;
        const outward = rot(q, [0, 0, 1]),
          side = (p[0] - o.c[0]) * outward[0] + (p[2] - o.c[2]) * outward[2] < 0 ? -1 : 1;
        const speed = Math.min(4.2, force / 460);
        for (const sign of [-1, 1]) {
          const id = 'chip-' + b.index + '-' + o.key + '-' + (sign + 1);
          const off: V3 = [sign * w * 0.21, sign * h * 0.1, side * d * 0.17];
          const shard = rough([Math.min(w * 0.34, 0.46), Math.min(h * 0.5, 0.32), Math.min(d * 0.47, 0.34)], o.key * 7 + sign + b.index * 131);
          const chip = S.make(
            id,
            b.id,
            'stone',
            solid(shard)!.dims,
            add(o.c, rot(q, off)),
            q,
            false,
            { wear: 0.5, cut: [true, true], shard },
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
    };
    for (const o of bonded) {
      const d = dist(o.c, hit.c);
      if (d > 1.65) continue;
      const stress = o === hit ? 1 : Math.max(0, 1 - d / 1.65) * (ram ? 1.12 : 0.56);
      const strength = (o.role === 'merlon' ? 520 : 650) * (0.91 + 0.18 * hash(o.key, b.index)) * S.T.stoneStrength;
      o.wear += (power * stress) / strength;
      if (o.wear >= 1) detach(o, power * (o === hit ? 0.82 : 0.12));
    }
    // What still stands has to carry on without them, see `settle`.
    const m = (this.mortar ??= this.lay(b));
    for (const o of bonded) if (o.loose) m.remove(o.key); else if (o.wear) m.shake(o.key, 1 - 0.95 * o.wear);
    m.wake();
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
    return { state: this.state(b), released, crushed: ground ? hit.dims : undefined };
  }
  private lay(b: Bay) {
    const t = b.boxes[0], posts = this.blocks.filter((o) => o.role === 'merlon'), { r, h } = roofOf(t.h[0], undefined);
    const roof = t.roof && b.kind === 'tower' && posts.length ? (ROOF * 9.81 * Math.PI * r * r * h) / 3 / posts.length : 0;
    return new Mortar(this.blocks, (o) => (o.role === 'merlon' ? roof : 0));
  }
  get busy() { return !!this.mortar?.busy; }
  /** One tick of how the load finds its way down after a blow. What nothing holds any more comes off, in as large pieces as the mortar keeps together. */
  settle(S: Simulation, b: Bay, slabs: Slabs) {
    const m = this.mortar!, released = m.step().map((i) => this.blocks[i]);
    if (!released.length) {
      if (m.busy) return;
      let more = false; m.cracked().forEach((c, i) => { const o = this.blocks[i], w = 0.5 * c; if (!o.loose && w > o.wear + 0.08) { o.wear = w; more = true; } });
      return more ? { state: this.state(b), released } : undefined;
    }
    const laid = released.map((o) => {
      o.loose = true; o.col.setShape(shapeOf(S.R, o, joint).shape);
      return { key: o.key, shape: shapeOf(S.R, o, joint), b: S.freeStone(o.rb, o.col, 'ashlar-' + b.index + '-' + o.key, b.id, o.dims.map((d) => d - joint) as V3, Math.min(0.75, o.wear), o.role === 'ring') };
    });
    slabs.take(laid, m, b.index);
    return { state: this.state(b), released };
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
