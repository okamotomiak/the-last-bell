import { rough, solid as shapeOf } from './shards.ts';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { Box, V3 } from './model.ts';
import type { Solid } from './nav.ts';
import type { Body, RB, Simulation } from './sim.ts';
import { bays, permanent, remaining, roofOf, top, type Bay, type MasonryState } from './masonry.ts';
import { ROOF, Stonework } from './stonework.ts';
import { Slabs } from './slabs.ts';
import { hash, rot, v } from './math.ts';

/** So many stones at once is a fall worth telling. */
const LARGE = 25;

interface Section extends Bay {
  stones?: Stonework; height: number; wear: number; solids: Solid[]; colliders: RAPIER.Collider[];
}
const name = { wall: 'Wall', tower: 'Tower', keep: 'Keep', arch: 'Gate arch', parapet: 'Battlement', house: 'House', abbey: 'Abbey', spire: 'Spire', step: 'Stairs', court: 'Court', tree: 'Tree', hill: 'Hill' };
const resistance: Partial<Record<Section['kind'], number>> = { arch: 2800, house: 1800, spire: 2700, step: 2150 };
const solid = ({ c, h, as }: Box): Solid => ({ c, h, step: as === 'step', ax: [[1,0,0],[0,1,0],[0,0,1]], id: 'rock', moving: false, fixed: true });

export class Fortress {
  private S: Simulation;
  private ground: RB;
  private fixed: Solid[];
  private sections: Section[];
  private byHandle = new Map<number, Section>();
  private rubble: Body[] = [];
  private serial = 0;
  private slabs: Slabs;
  /** who struck a section last, and where */
  private blame = new Map<Section, { p: V3; by: string }>();
  /** the roofs that are on their way down */
  private roofs: { b: Body; since: number }[] = [];

  constructor(S: Simulation, ground: RB) {
    this.S = S;
    this.slabs = new Slabs(S);
    this.ground = ground;
    this.fixed = S.s.terrain.filter((b) => permanent(b) && b.as !== 'hill').map(solid);
    this.sections = bays(S.s).map((b) => ({ ...b, height: b.crown, wear: 0, solids: [], colliders: [] }));
    for (const b of this.sections) {
      b.stones = Stonework.build(S, b);
      if (b.stones) for (const o of b.stones.blocks) this.byHandle.set(o.col.handle, b);
      this.fit(b);
    }
    this.nav();
  }
  private nav() {
    this.S.nav.setFixed(this.fixed.concat(this.sections.flatMap((b) => b.solids)));
    this.S.navChangedAt = this.S.tick;
  }
  private fit(b: Section) {
    const S = this.S,
      R = S.R;
    for (const col of b.colliders) {
      this.byHandle.delete(col.handle);
      S.w.removeCollider(col, true);
    }
    const boxes = remaining(b, b.height);
    b.solids = boxes.map(solid);
    b.colliders = [];
    const add = (shape: RAPIER.ColliderDesc, c: V3) => {
      const col = S.w.createCollider(shape.setTranslation(...c).setFriction(S.grip(0.8)), this.ground);
      this.byHandle.set(col.handle, b);
      b.colliders.push(col);
    };
    for (const t of boxes) {
      const [a, h, d] = t.h,
        [x, y, z] = t.c;
      if (b.kind === 'spire') {
        const body = h * 0.62,
          roof = 2 * h - body;
        add(R.ColliderDesc.cuboid(a, body / 2, d), [x, y - h + body / 2, z]);
        add(R.ColliderDesc.cone(roof / 2, a * 1.12), [x, y + h - roof / 2, z]);
      } else {
        if (!b.stones) add(R.ColliderDesc.cuboid(a, h, d), t.c);
        if (t.roof && (b.kind === 'house' || b.kind === 'abbey')) {
          const along = b.kind === 'abbey' || hash(b.seed, 3) > 0.5,
            rise = (along ? d : a) * (b.kind === 'abbey' ? 1.3 : 1.25);
          const hull = R.ColliderDesc.convexHull(
            new Float32Array([
              -a,
              0,
              -d,
              -a,
              0,
              d,
              a,
              0,
              -d,
              a,
              0,
              d,
              ...(along ? [-a, rise, 0, a, rise, 0] : [0, rise, -d, 0, rise, d]),
            ]),
          );
          if (hull) add(hull, [x, top(t), z]);
        }
        if (t.roof && b.kind === 'tower') {
          const rise = a * 2.35 + 1;
          add(R.ColliderDesc.cone(rise / 2, a + 0.24), [x, top(t) + 1.84 + rise / 2, z]);
        }
      }
    }
  }

  struckByRam(handle: number, point: V3, power: number, by: string) {
    const b = this.byHandle.get(handle);
    if (!b) return false;
    this.S.emit('chop', by, 'Ram struck the ' + name[b.kind].toLowerCase(), point, { other: b.id, power });
    this.S.later(() => this.strike(b, point, power * 0.46, by, handle));
    return true;
  }
  section(handle: number) {
    return this.byHandle.get(handle)?.id;
  }

  // Only fresh impulses count. Static pressure from a crowd cannot mine a wall.
  hit(handle: number, body: Body, impulse: number) {
    const b = this.byHandle.get(handle);
    if (!b || impulse < 380 || (body.kind !== 'boulder' && body.kind !== 'stone')) return;
    const p = this.S.pos(body),
      j = body.kind === 'stone' ? Math.min(1200, impulse * (body.parent?.startsWith('masonry-') ? 0.055 : 0.26)) : impulse;
    if (j >= 380) this.S.later(() => this.strike(b, p, j, body.id, handle));
  }
  /** A blow at a point, by a thing with no body of its own to measure. False if that is not masonry. */
  blow(handle: number, p: V3, power: number, by: string) {
    const b = this.byHandle.get(handle);
    if (b) this.S.later(() => this.strike(b, p, power, by, handle));
    return !!b;
  }
  private strike(b: Section, p: V3, j: number, by: string, handle: number) {
    if (b.stones) {
      const S = this.S,
        change = b.stones.strike(S, b, handle, p, j, by);
      if (change) { this.blame.set(b, { p, by }); this.lost(b, change, p, j, by); }
      return;
    }
    if (b.height <= b.base || (p[1] > b.height + 0.8 && b.height < b.crown)) return;
    const S = this.S;
    b.wear += j / ((resistance[b.kind] ?? Infinity) * S.T.stoneStrength);
    if (b.wear < 1) {
      S.emit('strain', b.id, name[b.kind] + ' cracked', p, {
        power: j,
        other: by,
        masonry: { index: b.index, height: b.height, wear: b.wear },
      });
      return;
    }
    // Only auxiliary structures (stairs, houses, arches and spires) use a single piece.
    this.collapse(b, p, j, by);
    this.nav();
  }
  /** What a blow or a pit has done to a section of single stones: told, taken off the map, and passed on to what rested on it. */
  private lost(b: Section, { state, released, crushed }: { state: MasonryState; /** the size of a stone the blow went right into */ crushed?: V3; released: { col: RAPIER.Collider; c: V3; dims: V3 }[] }, p: V3, j: number, by: string, falls?: Box) {
    const S = this.S;
    b.wear = state.wear;
    b.height = state.height;
    const count = released.length;
    const line = falls ? (b.kind === 'tower' ? ' toppled' : ' came down') : !count ? ' mortar cracked' : count === 1 ? ' lost a stone' : ' lost ' + count + ' stones';
    S.emit(count ? 'fracture' : 'strain', b.id, name[b.kind] + line, p, { power: j, other: by, masonry: falls ? { ...state, fallen: falls } : state, ...(crushed && { crumbs: crushed }) });
    if (!count) return;
    for (const o of released) this.byHandle.delete(o.col.handle);
    b.solids = b.stones!.solids();
    if (state.roofLost) {
      if (b.colliders.length && b.kind === 'tower' && b.boxes[0].roof) this.unroof(b);
      for (const col of b.colliders) {
        this.byHandle.delete(col.handle);
        S.w.removeCollider(col, true);
      }
      b.colliders = [];
    }
    for (const o of this.sections)
      if (o.height > o.base && o.supports.includes(b.index)) {
        const seats = b.stones!.blocks.filter((q) =>
          o.kind === 'spire'
            ? q.c[1] > b.crown - 0.65
            : Math.abs(q.c[1] - o.base) < 0.7 && Math.abs(q.c[0] - o.boxes[0].c[0]) < o.boxes[0].h[0] + 0.8,
        );
        if (seats.length && seats.filter((q) => q.loose).length >= seats.length * 0.5) this.collapse(o, o.boxes[0].c, 0, b.id);
      }
    this.nav();
  }
  private collapse(b: Section, p: V3, j: number, by: string) {
    const S = this.S,
      old = b.height,
      height = b.base;
    b.height = height;
    b.wear = 0;
    this.fit(b);
    const t = b.boxes[0],
      [x, , z] = t.c,
      [a, , d] = t.h;
    const fallen: Box = { as: b.kind, roof: t.roof, c: [x, (height + old) / 2, z], h: [a, (old - height) / 2, d] };
    const outcome = name[b.kind] + ' collapsed';
    S.emit('fracture', b.id, outcome, p, {
      other: by,
      power: j,
      inferred: j ? 'Masonry gave way under impact' : 'Lost its support',
      masonry: { index: b.index, height, wear: b.wear, fallen },
    });
    // Simulate the largest surviving blocks. The rest is chips and mortar dust.
    // Separate spawn cells keep pieces from exploding out of each other.
    const rows = Math.min(5, Math.ceil((old - height) / 1.6));
    const count = a > 1.4 ? 3 : 2;
    for (let row = 0; row < rows; row++)
      for (let i = 0; i < count; i++) {
        const id = ++this.serial,
          rand = (n: number) => S.rand(id + 719, n),
          width = Math.min(0.95, (a * 1.55) / count);
        const at: V3 = [
          x + (((i + 0.5) * 2) / count - 1) * a * 0.86,
          height + ((row + 0.52) * (old - height)) / rows,
          z + (rand(1) - 0.5) * d,
        ];
        const dims: V3 = [
          width * (0.72 + 0.28 * rand(2)),
          Math.min(0.28 + rand(3) * 0.14, ((old - height) / rows) * 0.74),
          Math.min(0.46 + rand(4) * 0.22, d),
        ];
        const shard = rough(dims, id), block = S.make('rubble-' + id, b.id, 'stone', shapeOf(shard)!.dims, at, [0, 0, 0, 1], false, { wear: 0.45, shard });
        block.shifted = true;
        const push = Math.min(2.8, j / 1600) / (1 + Math.abs(at[1] - p[1]));
        block.rb.setLinvel(v([(rand(5) - 0.5) * 2, -rand(6), (rand(7) - 0.5) * 3 + Math.sign(z - p[2]) * push]), true);
        block.rb.setAngvel(v([rand(8) * 4 - 2, rand(9) - 0.5, rand(10) * 3 - 1.5]), true);
        this.rubble.push(block);
        if (this.rubble.length > 64) S.remove(this.rubble.shift()!);
      }
  }

  /** The wall or tower that stands on this spot, if any. */
  footing(x: number, z: number): string | undefined {
    const n = this.S.nav, c = n.cell(x, z), ground = c < 0 ? 0 : Math.max(0, n.base[c]); // a castle on a hill stands on the hill
    return this.sections.find((b) => b.stones && b.height > b.base && b.base < ground + 1 && b.solids.some((s) => Math.abs(s.c[0] - x) < s.h[0] + 0.1 && Math.abs(s.c[2] - z) < s.h[2] + 0.1))?.id;
  }
  kind(id: string) { return this.sections.find((b) => b.id === id)?.kind; }
  /** The ground gives way: the lowest stones over it come out, and what lay on them follows. */
  undermine(p: V3, wide: number, by: string) {
    for (const b of this.sections) {
      // stairs built against the wall lean on it, and go with it
      if (b.kind === 'step' && b.height > b.base && b.base < p[1] + 0.5 && b.boxes.some((t) => Math.hypot(Math.max(0, Math.abs(t.c[0] - p[0]) - t.h[0]), Math.max(0, Math.abs(t.c[2] - p[2]) - t.h[2])) < wide + 0.3)) {
        this.collapse(b, p, 0, by); this.nav(); continue;
      }
      const beds = b.stones?.blocks.filter((o) => !o.loose && o.c[1] - o.dims[1] / 2 < p[1] + 0.5 && Math.hypot(o.c[0] - p[0], o.c[2] - p[2]) < wide + Math.max(o.dims[0], o.dims[2]) / 2) ?? [];
      for (const o of beds) if (!o.loose) this.strike(b, o.c, 1700, by, o.col.handle);
    }
  }
  /** The roof of a tower that no longer holds it up. It lies on whatever is left under it. */
  private unroof(b: Section) {
    const S = this.S, t = b.boxes[0], { r, h } = roofOf(t.h[0], S.s.land);
    const roof = S.make('roof-' + b.index, b.id, 'stone', [2 * r, h, 2 * r], [t.c[0], b.crown + 1.85 + h / 2, t.c[2]], [0, 0, 0, 1], false, { shape: S.R.ColliderDesc.cone(h / 2, r).setDensity(ROOF).setFriction(0.6) });
    roof.shifted = true;
    this.roofs.push({ b: roof, since: S.tick });
  }
  /** A roof on its way down breaks up where it lands, or once it has come to rest on something. */
  before() {
    const S = this.S;
    if (this.slabs.any) this.slabs.before();
    for (const b of this.sections) {
      if (!b.stones?.busy) continue;
      const change = b.stones.settle(S, b, this.slabs), { p, by } = this.blame.get(b) ?? { p: b.boxes[0].c, by: 'ground' };
      if (!change) continue;
      const n = change.released.length, low = Math.min(...change.released.map((o) => o.c[1] - o.dims[1] / 2)), t = b.boxes[0];
      this.lost(b, change, p, 0, by, n >= LARGE ? { as: b.kind, roof: t.roof, c: [t.c[0], (low + b.crown) / 2, t.c[2]], h: [t.h[0], (b.crown - low) / 2, t.h[2]] } : undefined);
    }
    for (const { b, since } of [...this.roofs]) {
      const age = S.tick - since, l = b.rb.linvel(), p = S.pos(b), [w, h] = b.dims, up = rot(S.rotation(b), [0, 1, 0])[1];
      const low = p[1] - Math.max((Math.abs(up) * h) / 2, (up * h) / 2 + (Math.sqrt(Math.max(0, 1 - up * up)) * w) / 2);
      if (b.gone || age >= 900 || low < S.floor(p[0], p[2], 0) + 0.5 || (age > 360 && Math.hypot(l.x, l.y, l.z) < 0.4)) this.shatter(b);
    }
  }
  /** Breaks a fallen roof into slabs. False if this is not one. */
  shatter(b: Body): boolean {
    const S = this.S, at = this.roofs.findIndex((o) => o.b === b);
    if (at < 0) return false;
    this.roofs.splice(at, 1);
    if (b.gone) return true;
    const p = S.pos(b), q = S.rotation(b), l = b.rb.linvel(), [w, h] = b.dims;
    S.emit('fracture', b.id, 'The roof broke up', p, { other: b.parent ?? undefined, inferred: 'It fell with its tower' });
    S.remove(b);
    for (let i = 0; i < 8; i++) {
      const id = ++this.serial, turn = (i * Math.PI) / 4, y = (i % 2 ? 0.05 : -0.3) * h, r = (w / 2) * (0.5 - y / h) * 0.7;
      const off = rot(q, [Math.sin(turn) * r, y, Math.cos(turn) * r]);
      const slab = S.make('rubble-' + id, b.parent, 'stone', [0.75 + 0.3 * S.rand(id, 1), 0.16, 0.6 + 0.3 * S.rand(id, 2)], [p[0] + off[0], Math.max(0.3, p[1] + off[1]), p[2] + off[2]], q, false, { wear: 0.6 });
      slab.shifted = true;
      slab.rb.setLinvel(v([l.x * 0.4 + off[0], Math.max(-3, l.y * 0.3), l.z * 0.4 + off[2]]), true);
      this.rubble.push(slab);
      if (this.rubble.length > 64) S.remove(this.rubble.shift()!);
    }
    return true;
  }

  /** Castle blocks have their own colliders, outside the construction body list.
   * A released stone loses its entry in byHandle, even if the rest of the bay stands. */
  grappleStone(handle: number) {
    const b = this.byHandle.get(handle);
    return !!b && (b.kind === 'wall' || b.kind === 'parapet' ||
      ((b.kind === 'tower' || b.kind === 'keep') && !b.boxes[0].roof));
  }

  grappleTops(x: number, z: number): V3[] {
    const tops: V3[] = [];
    for (const b of this.sections) {
      if (b.height <= b.base) continue;
      for (const block of b.stones?.blocks ?? []) {
        const [cx, cy, cz] = block.c, y = cy + block.dims[1] / 2;
        if (block.loose || y < b.height - .05 || Math.hypot(cx - x, cz - z) >= 20 || !this.grappleStone(block.col.handle)) continue;
        tops.push([cx, y, cz]);
      }
    }
    return tops;
  }

  /** Battlements that still stand, on the side the raiders come from. */
  merlons(): V3[] {
    return this.sections.flatMap((b) => (b.boxes[0].c[2] > -4 ? (b.stones?.blocks.filter((o) => o.role === 'merlon' && !o.loose).map((o) => o.c) ?? []) : []));
  }
  targets(from: V3, deep: boolean) {
    return this.sections
      .filter(
        (b) =>
          b.height > b.base &&
          (deep
            ? ['keep', 'abbey', 'spire'].includes(b.kind)
            : (b.kind === 'wall' || b.kind === 'tower') && b.boxes[0].c[2] > -4),
      )
      .map((b) => {
        const t = b.boxes.at(-1)!,
          p: V3 = [t.c[0], b.base + (b.height - b.base) * 0.32, t.c[2] + t.h[2]];
        return { b: null, p, target: b.id, score: Math.abs(p[0] - from[0]) - 4 * b.wear + (b.kind === 'tower' ? 1 : 0) };
      })
      .sort((a, b) => a.score - b.score);
  }
}
