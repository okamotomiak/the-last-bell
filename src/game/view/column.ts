import * as T from 'three';
import type { Scenario } from '../../sim/model.ts';
import { ANIM, HZ } from '../../sim/tune.ts';
import { carts, chapter, gateX, roadZ } from '../../sim/campaign.ts';
import { hash } from '../../sim/math.ts';
import { Batch, pen } from './batch.ts';
import { newWalk, type PeopleArt } from './people.ts';
import type { Part } from './field-kit.ts';
import type { Retinue } from './retinue.ts';
import { placeOf } from './places.ts';

// Scenery behind the fighting line. The same cursor drives wheels, footsteps
// and the number across, so replay seeks need no stored animation history.
export class Column {
  group = new T.Group();
  private batches: Batch[] = [];
  private wheel = new T.Group();
  private carts: { body: T.Group; axle: T.Group; walk: ReturnType<typeof newWalk> }[] = [];
  private stair = new T.Group();
  /** What stands along the road. */
  private roadside = new T.Group();
  private far = 0;
  private pose = new T.Matrix4();
  private seconds = 0;
  private tick = -1;
  private readonly s: Scenario;
  constructor(s: Scenario) {
    this.s = s;
  }
  get millTowers() {
    return chapter(this.s.id) === 2;
  }
  /** The wheels of the carts and of the mill are those of a siege engine, whose file nobody else may have asked for yet. */
  get parts(): Part[] { return this.s.convoy || this.millTowers ? ['castle', 'engines'] : ['castle']; }
  installKit(kit: Retinue) {
    const turn = Math.PI / 2;
    const at = new T.Object3D();
    const stamp = (group: T.Group) => {
      const meshes = new Map<string, Batch>();
      return (key: string, x: number, y: number, z: number, w = 1, h = w, d = w, angle = 0, pitch = 0) => {
        let b = meshes.get(key);
        if (!b) {
          b = new Batch(new T.BufferGeometry(), { cap: 4 });
          b.install(kit.get(key)!);
          meshes.set(key, b);
          group.add(b.mesh);
          this.batches.push(b);
        }
        at.position.set(x, y, z);
        at.scale.set(w, h, d);
        at.rotation.set(pitch, angle, 0, 'YXZ');
        at.updateMatrix();
        pen.reset();
        b.put(at.matrix);
      };
    };
    this.group.add(this.roadside);
    const put = stamp(this.roadside);
    put('castle_arch', gateX, 1.63, roadZ, 3.1, 3.28, 1.14, turn);
    for (const side of [-1, 1]) {
      put('body_post', gateX, 3.87, roadZ + side * 1.22, 0.043, 1.62, 0.043);
      put('land_flag', gateX, 4.37, roadZ + side * 1.22, 0.89);
      for (let i = 0; i < 19; i++) put('body_ashlar', i - 9, -0.052, roadZ + side * 0.42, 0.992, 0.12, 0.826);
    }
    for (let i = 0; i < (this.s.convoy ?? 0); i++) {
      const body = new T.Group(),
        axle = new T.Group();
      body.rotation.y = -turn;
      body.add(axle);
      this.group.add(body);
      this.carts.push({ body, axle, walk: newWalk() });
      const cart = stamp(body),
        wheel = stamp(axle);
      axle.position.y = 0.366;
      for (const sign of [-1, 1]) {
        wheel('engine_ramWheels', sign * 0.53, 0, 0, 0.95);
        cart('body_deck', sign * 0.41, 0.68, 0, 0.068, 0.42, 1.37);
        cart('body_deck', sign * 0.36, 0.86, -0.68, 0.073, 0.94, 0.073);
      }
      cart('body_deck', 0, 1.26, -0.72, 0.96, 0.16, 0.1);
      cart('body_deck', 0, 0.43, 0, 0.88, 0.14, 1.37);
      cart('body_deck', 0, 0.68, 0.63, 0.86, 0.42, 0.08);
      cart('live_crate', 0, 0.5, -0.28);
      cart('live_coil', 0, 0.92, -0.28);
      cart('live_barrel', 0, 0.5, 0.26, i % 2 ? 1 : 0.86);
    }
    for (const { c: [x, , z], h: [w, h, d] } of placeOf(this.s)?.homes ?? []) put('castle_house', x, h + 0.55, z, 2 * w, 2 * h + 1.1, 2 * d);
    switch (chapter(this.s.id)) {
      case 1:
        // roofs over the two gate towers, which stand in the city wall
        for (const side of [-1, 1]) put('castle_spire', side * 4.55, 6.1, -1.18, 2.9, 3.8, 2.9);
        break;
      case 2: {
        // Clad the two standing platforms in staggered courses. Keep the
        // entire top walkable and derive every dimension from the collider.
        for (const {
          c: [x, y, z],
          h: [rx, ry, rz],
        } of this.s.terrain) {
          const course = (ry * 2) / 7;
          for (let i = 0; i < 7; i++) {
            const level = y - ry + (i + 0.5) * course;
            for (const side of [-1, 1]) {
              const offset = (i % 2 ? 0.19 : -0.19) * side;
              put(
                'body_ashlar',
                x + side * rx * 0.5 - offset * 0.5,
                level,
                z,
                rx + offset - 0.009,
                course - 0.006,
                2 * rz,
              );
            }
          }
        }
        for (let i = 0; i < 7; i++)
          for (let j = -1; j <= 1; j++) put('body_ashlar', j * 1.1, -0.054, 0.7 + i * 0.6, 1.09, 0.13, 0.59);
        put('castle_house', -7.94, 1.93, -1.5, 3.65, 3.95, 3.62);
        this.wheel.position.set(-7.64, 1.04, 0.91);
        this.wheel.rotation.order = 'YXZ';
        this.wheel.rotation.y = -turn;
        put('body_deck', -7.64, 1.04, 0.55, 0.24, 0.24, 1.38);
        this.roadside.add(this.wheel);
        const mill = stamp(this.wheel);
        mill('engine_ramWheels', 0, 0, 0, 2.95, 2.95, 2.95);
        for (let i = 0; i < 12; i++) {
          const a = (Math.PI * i) / 6;
          mill('body_deck', 0, Math.cos(a) * 1.06, Math.sin(a) * 1.06, 0.89, 0.34, 0.13, 0, a);
        }
        break;
      }
      case 3:
        break;
      case 5:
        put('castle_abbey', 7.24, 4.13, -3.42, 3.86, 2.05, 4.89, turn);
        put('castle_portal', 7.24, 2.17, -1.16, 1.24, 2.03, 0.37);
        put('castle_roof', 5.62, 5.41, -1.61, 1.55, 1.61, 1.62);
        put('body_post', 5.62, 6.48, -1.61, 0.063, 1.17, 0.063);
        put('land_flag', 5.62, 6.75, -1.61, 0.81);
        break;
      case 6:
        for (const side of [-1, 1]) {
          put('land_brazier', side * 6.21, 1.38, 1.68, 0.86);
        }
        break;
      case 7: {
        // the long stair the village lets down from the right-hand terrace
        this.roadside.add(this.stair);
        this.stair.position.set(5.3, 1.81, 2.06);
        const tread = stamp(this.stair);
        for (let i = 0; i < 7; i++) tread('body_deck', 0, -0.13 - i * 0.26, 0.18 + i * 0.32, 1.4, 0.09, 0.36);
        for (const side of [-1, 1]) tread('body_deck', side * 0.74, -0.96, 1.14, 0.1, 0.22, 2.75, 0, Math.atan2(0.26, 0.32));
        break;
      }
      case 8:
        for (const side of [-1, 1])
          for (let i = 0; i < 8; i++) {
            const size = 0.45 + 0.7 * hash(i, side + 4);
            put('land_rock', side * (7.6 + 1.9 * hash(i, side + 2)), 0.02, i * 1.05 - 4.4 + 0.5 * hash(i, side + 8), size, size * 0.5, size * 0.85, i * 2.4);
          }
        break;
      case 10:
        for (const side of [-1, 1]) {
          // what the fire left standing beside the two houses
          for (const [x, z] of [[4.7, 2.7], [6.2, 2.5], [9.4, 2.2], [9.6, 5.1]]) put('body_post', side * x, 0.9, z, 0.16, 1.5 + 0.13 * x, 0.16);
        }
        break;
      case 11:
        for (const side of [-1, 1]) {
          put('land_camp', side * 7.68, 1.33, -1.43, 1.02);
          put('body_post', side * 6.81, 3.25, -0.31, 0.079, 4, 0.079);
          put('land_raider', side * 6.81, 4.92, -0.31, 1.2);
        }
        break;
      case 12:
        // roofed towers along the city wall
        for (const x of [-7.6, 0, 7.6]) {
          put('castle_spire', x, 4.5, -1.5, 2.7, 3.2, 2.2);
          put('land_flag', x, 6.2, -1.5, 0.94);
        }
        break;
      case 13:
        for (const side of [-1, 1]) {
          put('castle_spire', side * 8.1, 6.21, -1.72, 3.61, 3.39, 3.41);
          put('land_flag', side * 8.1, 8.05, -1.72, 0.94);
        }
        break;
      case 16:
        // an old keep nobody has manned for thirty years: one flag, fires on the gate towers
        put('land_flag', 6.9, 3.1, -2.5, 1);
        for (const side of [-1, 1]) put('land_brazier', side * 3.5, 3.2, -3.4, 0.6);
        break;
      case 17:
        // the eagles' nest on the tall rock, branches laid round in a ring
        for (let i = 0; i < 26; i++) {
          const a = i * 2.4, r = 0.78 + 0.16 * Math.sin(i * 5);
          put('body_post', 5.9 + Math.cos(a) * r, 3.46 + 0.07 * (i % 4), -1.4 + Math.sin(a) * r, 0.07, 0.95, 0.07, a + 1.4, Math.PI / 2 - 0.14);
        }
        break;
      case 18:
        // the other bank, where Mardek's hundred made camp
        for (const x of [-8.2, 8.2]) put('land_camp', x, 0.02, 11.4, 0.95);
        for (const x of [-4.4, 4.4]) put('land_raider', x, 0.02, 11.6, 1.3);
        break;
    }
    for (const b of this.batches) b.end();
    this.update(this.seconds);
  }
  /** In open country there is no gate to pass: the carts come out of the woods and drive on until they are out of sight. */
  open(country: boolean) {
    this.roadside.visible = !country;
    this.far = country ? 27 : 0;
    this.update(this.seconds);
  }
  update(seconds: number) {
    this.seconds = seconds;
    if (this.stair.parent)
      this.stair.rotation.x =
        -2.22 * (1 - T.MathUtils.smoothstep(seconds, this.s.duration / 2 - 2.1, this.s.duration / 2));
    if (!this.carts.length) return;
    this.wheel.rotation.x = seconds * 0.49;
    const { wagons } = carts(this.s, seconds);
    this.carts.forEach(({ body, axle, walk }, i) => {
      const { x, visible } = wagons[i];
      body.visible = this.far ? Math.abs(x) < this.far : visible;
      body.position.set(x, 0, roadZ);
      walk.d = 12 - x;
      axle.rotation.x = walk.d / 0.35;
    });
  }
  draw(people: PeopleArt) {
    // Any clock will do, as long as it says how long ago the last picture was and never stands at 0, which means no clock at all.
    const tick = 1 + this.seconds * HZ, gone = tick - this.tick, dt = Math.min(Math.abs(gone), 30) / HZ;
    this.tick = tick;
    this.carts.forEach(({ body, walk }, i) => {
      if (!body.visible) return;
      this.pose.makeRotationY(-Math.PI / 2).setPosition(body.position.x + 1.53, 0, roadZ);
      pen.reset();
      if (gone < 0 || gone > 30) walk.fresh = true;
      people.draw(
        'villager',
        this.pose,
        ANIM.push,
        walk.d % 1,
        this.seconds > 0 ? 1.1 : 0,
        walk,
        this.seconds,
        dt,
        (i + 1) * 0.133,
        1,
        0,
        0,
        0.96,
        undefined,
        tick,
      );
    });
  }
  dispose() {
    for (const b of this.batches) b.dispose();
  }
}
