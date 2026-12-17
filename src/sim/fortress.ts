import type RAPIER from '@dimforge/rapier3d-compat';
import type { Box, V3 } from './model.ts';
import type { Solid } from './nav.ts';
import type { Body, RB, Simulation } from './sim.ts';
import { bays, permanent, remaining, top, type Bay } from './masonry.ts';
import { hash, v } from './math.ts';

interface Section extends Bay {
  height: number; wear: number; solids: Solid[]; colliders: RAPIER.Collider[];
}
const name = { wall: 'Wall', tower: 'Tower', keep: 'Keep', arch: 'Gate arch', parapet: 'Battlement', house: 'House', abbey: 'Abbey', spire: 'Spire', step: 'Stairs', court: 'Court' };
const resistance = { wall: 2850, tower: 4300, keep: 4800, arch: 2800, parapet: 1500, house: 1800, abbey: 3700, spire: 2700, step: 2150, court: Infinity };
const solid = ({ c, h }: Box): Solid => ({ c, h, ax: [[1,0,0],[0,1,0],[0,0,1]], id: 'rock', moving: false, fixed: true });

export class Fortress {
  private S: Simulation;
  private ground: RB;
  private fixed: Solid[];
  private sections: Section[];
  private byHandle = new Map<number, Section>();
  private rubble: Body[] = [];
  private serial = 0;

  constructor(S: Simulation, ground: RB) {
    this.S = S; this.ground = ground;
    this.fixed = S.s.terrain.filter(permanent).map(solid);
    this.sections = bays(S.s).map(b => ({ ...b, height: b.crown, wear: 0, solids: [], colliders: [] }));
    for (const b of this.sections) this.fit(b);
    this.nav();
  }
  private nav() {
    this.S.nav.setFixed(this.fixed.concat(this.sections.flatMap(b => b.solids)));
    this.S.navChangedAt = this.S.tick;
  }
  private fit(b: Section) {
    const S = this.S, R = S.R;
    for (const col of b.colliders) { this.byHandle.delete(col.handle); S.w.removeCollider(col, true); }
    const boxes = remaining(b, b.height);
    b.solids = boxes.map(solid);
    b.colliders = [];
    const add = (shape: RAPIER.ColliderDesc, c: V3) => {
      const col = S.w.createCollider(shape.setTranslation(...c).setFriction(S.grip(0.8)), this.ground);
      this.byHandle.set(col.handle, b); b.colliders.push(col);
    };
    for (const t of boxes) {
      const [a, h, d] = t.h, [x, y, z] = t.c;
      if (b.kind === 'spire') {
        const body = h * 0.62, roof = 2 * h - body;
        add(R.ColliderDesc.cuboid(a, body / 2, d), [x, y - h + body / 2, z]);
        add(R.ColliderDesc.cone(roof / 2, a * 1.12), [x, y + h - roof / 2, z]);
      } else {
        add(R.ColliderDesc.cuboid(a, h, d), t.c);
        if (t.roof && (b.kind === 'house' || b.kind === 'abbey')) {
          const along = b.kind === 'abbey' || hash(b.seed, 3) > 0.5, rise = (along ? d : a) * (b.kind === 'abbey' ? 1.3 : 1.25);
          const hull = R.ColliderDesc.convexHull(new Float32Array([-a,0,-d, -a,0,d, a,0,-d, a,0,d, ...(along ? [-a,rise,0, a,rise,0] : [0,rise,-d, 0,rise,d])]));
          if (hull) add(hull, [x, top(t), z]);
        }
        if (t.roof && b.kind === 'tower') {
          const rise = a * 1.14 * 2.1 + 1;
          add(R.ColliderDesc.cone(rise / 2, a * 1.14 + 0.66), [x, top(t) + 1.84 + rise / 2, z]);
          add(R.ColliderDesc.cylinder(0.92, a), [x, top(t) + 0.92, z]);
        }
      }
    }
  }

  struckByRam(handle: number, point: V3, power: number, by: string) {
    const b = this.byHandle.get(handle);
    if (!b) return false;
    this.S.emit('chop', by, 'Ram struck the ' + name[b.kind].toLowerCase(), point, { other: b.id, power });
    this.S.later(() => this.strike(b, point, power * 0.46, by));
    return true;
  }
  section(handle: number) { return this.byHandle.get(handle)?.id; }

  // Only fresh impulses count. Static pressure from a crowd cannot mine a wall.
  hit(handle: number, body: Body, impulse: number) {
    const b = this.byHandle.get(handle);
    if (!b || impulse < 380 || (body.kind !== 'boulder' && body.kind !== 'stone')) return;
    const p = this.S.pos(body), j = body.kind === 'stone' ? Math.min(1200, impulse * 0.26) : impulse;
    if (j >= 380) this.S.later(() => this.strike(b, p, j, body.id));
  }
  private strike(b: Section, p: V3, j: number, by: string) {
    if (b.height <= b.base || p[1] > b.height + 0.8 && b.height < b.crown) return;
    const S = this.S, high = (p[1] - b.base) / (b.height - b.base);
    b.wear += j / (resistance[b.kind] * S.T.stoneStrength);
    if (b.wear < 1) {
      S.emit('strain', b.id, name[b.kind] + ' cracked', p, { power: j, other: by, masonry: { index: b.index, height: b.height, wear: b.wear } });
      return;
    }
    // Knock out high courses first. A failed footing takes its entire stack.
    const trim = high > 0.5 && b.height - b.base > 2.6 && b.wear < 1.85 && ['wall','tower','keep','abbey'].includes(b.kind);
    const height = trim ? b.base + Math.floor((b.height - b.base) * 0.52 / 0.6) * 0.6 : b.base;
    this.collapse(b, height, p, j, by);
    for (const o of this.sections) if (o.height > o.base && o.supports.includes(b.index) && height < o.base + (o.kind === 'arch' ? 0.3 : 0)) {
      this.collapse(o, o.base, o.boxes[0].c, 0, b.id);
    }
    this.nav();
  }
  private collapse(b: Section, height: number, p: V3, j: number, by: string) {
    const S = this.S, old = b.height, gone = height === b.base;
    b.height = height; b.wear = gone ? 0 : 0.25;
    this.fit(b);
    const t = b.boxes[0], [x,,z] = t.c, [a,,d] = t.h;
    const fallen: Box = { as: b.kind, roof: t.roof, c: [x, (height + old) / 2, z], h: [a, (old - height) / 2, d] };
    const outcome = gone ? (b.kind === 'wall' ? 'Wall breached' : b.kind === 'keep' || b.kind === 'abbey' ? name[b.kind] + ' section collapsed' : name[b.kind] + ' collapsed') : name[b.kind] + ' lost its upper courses';
    S.emit('fracture', b.id, outcome, p,
      { other: by, power: j, inferred: j ? 'Masonry gave way under impact' : 'Lost its support', masonry: { index: b.index, height, wear: b.wear, fallen } });
    // Simulate the largest surviving blocks. The rest is chips and mortar dust.
    // Separate spawn cells keep pieces from exploding out of each other.
    const rows = Math.min(5, Math.ceil((old - height) / 1.6));
    // A thin curtain wall sheds flatter facing stones than a solid tower.
    const wall = b.kind === 'wall', count = a > 1.4 ? 3 : 2;
    for (let row = 0; row < rows; row++) for (let i = 0; i < count; i++) {
      const id = ++this.serial, rand = (n: number) => S.rand(id + 719, n), width = Math.min(wall ? 0.62 : 0.95, a * 1.55 / count);
      const at: V3 = [x + ((i + 0.5) * 2 / count - 1) * a * 0.86, height + (row + 0.52) * (old - height) / rows, z + (rand(1) - 0.5) * d];
      const dims: V3 = [width * (0.72 + 0.28 * rand(2)), Math.min((wall ? 0.16 : 0.28) + rand(3) * 0.14, (old - height) / rows * 0.74), Math.min((wall ? 0.32 : 0.46) + rand(4) * 0.22, d)];
      const block = S.make('rubble-' + id, b.id, 'stone', dims, at, [0,0,0,1], false, { wear: 0.45 });
      block.shifted = true;
      const push = Math.min(2.8, j / 1600) / (1 + Math.abs(at[1] - p[1]));
      block.rb.setLinvel(v([(rand(5) - 0.5) * 2, -rand(6), (rand(7) - 0.5) * 3 + Math.sign(z - p[2]) * push]), true);
      block.rb.setAngvel(v([rand(8) * 4 - 2, rand(9) - 0.5, rand(10) * 3 - 1.5]), true);
      this.rubble.push(block);
      if (this.rubble.length > 64) S.remove(this.rubble.shift()!);
    }
  }

  targets(from: V3, deep: boolean) {
    return this.sections.filter(b => b.height > b.base && (deep ? ['keep','abbey','spire'].includes(b.kind) :
      (b.kind === 'wall' || b.kind === 'tower') && b.boxes[0].c[2] > -4)).map(b => {
      const t = b.boxes.at(-1)!, p: V3 = [t.c[0], b.base + (b.height - b.base) * 0.32, t.c[2] + t.h[2]];
      return { b: null, p, target: b.id, score: Math.abs(p[0] - from[0]) - 4 * b.wear + (b.kind === 'tower' ? 1 : 0) };
    }).sort((a, b) => a.score - b.score);
  }
}
