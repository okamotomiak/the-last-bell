// The three later stops have a landscape of their own, in place of the yard's usual hillside. The battle never sees
// it: every wall, rock and stretch of water stands on the measures in src/sim/campaign.ts.
import * as T from 'three';
import { obb, aabbHalf, type Piece, type Scenario } from '../../../sim/model.ts';
import { bays } from '../../../sim/masonry.ts';
import type { SimEvent } from '../../../sim/tune.ts';
import { canopyMap, foliageMap, turfMap } from '../../campaign/foliage.ts';
import { loader } from '../gltf.ts';
import { loadKit } from '../field-kit.ts';
import type { Flame } from '../painter.ts';
import type { Sky } from '../world.ts';
import * as eyrie from './eyrie.js';
import * as harl from './harl.js';
import * as keep from './keep.js';
import { Kit } from './kit.js';

export interface Flag {
  p: [number, number, number];
  size: number;
  raid: boolean;
}
interface Ward {
  from: number;
  to: number;
  group: T.Group;
  fires?: Flame[];
  flags?: Flag[];
}
interface Built {
  scene: T.Group;
  wards?: Ward[];
  birds?: T.Group;
  cladding?: T.Material;
}
interface Land {
  build(kit: Kit): Built;
  height(x: number, z: number): number;
  air: Partial<Sky>;
  models: string[];
}

const LANDS: Record<string, Land> = {
  'edrun-keep': {
    ...keep,
    models: ['rock', 'eagles'],
    air: {
      top: '#0d1730',
      mid: '#22304e',
      low: '#2f4060',
      sun: [-16, 17, 13],
      light: '#b4c9ff',
      power: 2.6,
      fill: '#6f8ac0',
      under: '#38342f',
      amb: 1.45,
      near: 26,
      far: 105,
      exp: 1.3,
    },
  },
  'edrun-eyrie': {
    ...eyrie,
    models: ['crag', 'rock', 'eagles'],
    air: {
      mid: '#b9c6d6',
      low: '#b9c6d6',
      sun: [-15, 15, 12],
      light: '#ffe3c0',
      power: 3.3,
      fill: '#cbdcf5',
      under: '#6d7686',
      amb: 1.25,
      near: 26,
      far: 120,
      exp: 0.9,
    },
  },
  'edrun-harl': {
    ...harl,
    models: ['crag', 'rock'],
    air: {
      mid: '#c3c9c9',
      low: '#c3c9c9',
      sun: [-13, 12, 14],
      light: '#ffe6bd',
      power: 3.4,
      fill: '#d4dde0',
      under: '#6b6a4c',
      amb: 1.15,
      near: 24,
      far: 100,
      exp: 1.02,
    },
  },
};
export const hasLandscape = (s: Scenario) => Object.hasOwn(LANDS, s.id);
export const landscapeAir = (s: Scenario) => (hasLandscape(s) ? LANDS[s.id].air : {});
export const landscapeHeight = (s: Scenario) => (hasLandscape(s) ? LANDS[s.id].height : undefined);

const once = <V>(make: (name: string) => Promise<V>) => {
  const kept = new Map<string, Promise<V>>();
  return (name: string) => {
    let p = kept.get(name);
    if (!p)
      kept.set(
        name,
        (p = make(name).catch((e) => {
          kept.delete(name);
          throw e;
        })),
      );
    return p;
  };
};
const picture = once(async (path) => {
  const t = await new T.TextureLoader().loadAsync(path);
  if (!/_nor_|fire/.test(path)) t.colorSpace = T.SRGBColorSpace;
  if (!/fire/.test(path)) t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  return t;
});
const model = once((name) => loader.loadAsync(`/campaign/places/${name}.glb`));
const sure = async (map: Promise<T.Texture | null>) => {
  const t = await map;
  if (!t) throw Error('A picture is missing');
  return t;
};
const named = async <V>(list: [string, Promise<V>][]) => Object.fromEntries(await Promise.all(list.map(async ([k, v]) => [k, await v] as const)));

const load = (id: string) =>
  Promise.all([
    named([
      ...['grass', 'mud', 'rock', 'gravel', 'wood'].map((n): [string, Promise<T.Texture>] => [n, picture(`/campaign/places/${n}.webp`)]),
      ['wall', picture('/campaign/castle_wall_slates_Diffuse.webp')],
      ['wall-n', picture('/campaign/castle_wall_slates_nor_gl.webp')],
      ['fire', picture('/fx/fire.webp')],
      ['turf', sure(turfMap())],
      ['canopy', sure(canopyMap())],
      ['verges', sure(foliageMap())],
    ]),
    named(LANDS[id].models.map((n) => [n, model(n)])),
    loadKit('yard', 'land', 'castle', 'town'),
  ]);
/** Starts the downloads before the yard opens, for instance while the story is told. */
export const prepareLandscape = (id: string) => {
  if (typeof Image !== 'undefined' && Object.hasOwn(LANDS, id)) void load(id).catch(() => {});
};

export class Landscape {
  group: T.Group;
  fires: Flame[] = [];
  flags: Flag[] = [];
  cladding?: T.Material;
  private kit: Kit;
  private wards: { ward: Ward; bays: number[] }[];
  private birds?: T.Group;
  private events?: SimEvent[];
  private read = 0;
  private called = Infinity;
  private clock = 0;

  static async open(s: Scenario, high: boolean) {
    const [maps, models, parts] = await load(s.id);
    return new Landscape(
      s,
      new Kit({
        maps,
        parts,
        high,
        clips: models.eagles?.animations ?? [],
        models: Object.fromEntries(Object.entries(models).map(([k, m]) => [k, m.scene])),
      }),
    );
  }
  private constructor(s: Scenario, kit: Kit) {
    const { scene, wards = [], birds, cladding } = LANDS[s.id].build(kit),
      all = bays(s);
    this.kit = kit;
    this.group = scene;
    this.birds = birds;
    this.cladding = cladding;
    this.wards = wards.map((ward) => ({
      ward,
      bays: all.filter(({ boxes: [b] }) => b.c[0] > ward.from && b.c[0] < ward.to).map((b) => b.index),
    }));
    scene.traverse((o) => {
      o.raycast = () => {};
    });
    this.standing(() => false);
    this.groom([]);
    this.update(0, true);
  }
  /** Takes away what hung on a stretch of wall that has lost its first stones. */
  standing(broken: (bay: number) => boolean) {
    const gone = this.wards.filter(({ bays }) => bays.some(broken)).map(({ ward }) => ward);
    for (const { ward } of this.wards) ward.group.visible = !gone.includes(ward);
    this.fires = this.kit.fires.filter((f) => !gone.some((w) => w.fires?.includes(f)));
    this.flags = this.kit.flags.filter((f) => !gone.some((w) => w.flags?.includes(f)));
  }
  /** The brothers leave the nest once they have been called into the battle. */
  battle(events: SimEvent[], tick: number) {
    if (!this.birds) return;
    if (events !== this.events) {
      this.events = events;
      this.read = 0;
      this.called = Infinity;
    }
    for (; this.read < events.length; this.read++) {
      const e = events[this.read];
      if (e.type === 'order' && e.other === 'eagle') this.called = Math.min(this.called, e.tick);
    }
    this.birds.visible = tick < this.called;
  }
  update(t: number, calm: boolean) {
    const now = calm ? 0 : t,
      dt = Math.max(0, Math.min(0.1, now - this.clock));
    this.clock = now;
    for (const tick of this.kit.ticks) tick(now);
    if (this.birds?.visible !== false) for (const m of this.kit.mixers) m.update(dt);
  }
  groom(pieces: Piece[]) {
    const low = pieces.map((p) => ({ p, h: aabbHalf(obb(p)) })).filter(({ p, h }) => p.y - h[1] < 0.15);
    this.kit.groom((x: number, z: number) => low.some(({ p, h }) => Math.abs(x - p.x) < h[0] + 0.15 && Math.abs(z - p.z) < h[2] + 0.15));
  }
  /** Models and pictures stay for the next visit. Everything made for this one goes. */
  dispose() {
    for (const j of this.kit.junk) j.dispose();
    this.group.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      if (o instanceof T.InstancedMesh) o.dispose();
      if (!o.userData.shared) o.geometry.dispose();
      if (o.userData.shared !== 'all') for (const m of [o.material].flat()) m.dispose();
    });
    this.cladding?.dispose();
  }
}
