import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { Vector3 } from 'three';
import { Particles } from '../src/game/view/particles.ts';
import { assemble, brazierParts, potParts } from '../src/game/view/vessels.ts';
import { fittings } from '../src/sim/fittings.ts';
import { LIFE, plume, type Cloud } from '../src/sim/smoke.ts';

const cloud = (limit = 6): Cloud => ({ start: 0, origin: [0, 0, 0], wind: [1, 0], limits: Array(32).fill(limit) });
const draw = (c: Cloud, s: number, reduced = false) => { const out: number[][] = [], fx = Object.assign(Object.create(Particles.prototype), { reduced, eye: new Vector3(9, 5, 0), sun: new Vector3(-.5, .8, .4), sparks() {}, put: (type: number, x: number, y: number, z: number, size: number, _c: unknown, alpha: number) => { if (type >= 9) out.push([x, y, z, size, type, alpha]); } }); fx.cloud([0, 0, 0], s, 7, c); return out; };

test('smoke is drawn where it hides people, and the same on every scrub', () => {
  for (const s of [.1, 1, 4, 7]) {
    const c = cloud(), f = plume(c, s), puffs = draw(c, s); assert.ok(puffs.length > 40);
    for (const [x, y, z, size] of puffs) { assert.ok(Math.hypot(x - f.dx, z - f.dz) + size * .5 < f.radius * 1.25, `${s}: too wide`); assert.ok(y > 0 && y + size * .5 < f.height * 1.35 + 1.3 * (1 - f.density) /* it lifts off as it goes */, `${s}: too high`); }
    assert.deepEqual(draw(c, s), puffs);
    const far = puffs.map(([x, y, z]) => Math.hypot(x - 9, y - 5, z)); assert.ok(far.every((d, i) => !i || d <= far[i - 1] + 1e-9), 'back to front');
  }
});
test('smoke stays on its side of a wall, thins out at the end and is lighter work with reduced effects', () => {
  for (const [x, , z, size] of draw(cloud(1), 2)) assert.ok(Math.hypot(x, z) + size <= 1 + 1e-9);
  const early = draw(cloud(), 3)[0], late = draw(cloud(), 7)[0]; assert.ok(late[4] > early[4] && late[5] < early[5]);
  assert.equal(draw(cloud(), LIFE).length, 0); assert.ok(draw(cloud(), 2, true).length <= 24);
});
test('the pot and the brazier fill the box they collide with', () => {
  for (const [kind, parts] of [['smokePot', potParts()], ['brazier', brazierParts()]] as const) {
    const { geometry, materials } = assemble(parts, Array(4).fill({})); geometry.computeBoundingBox(); const size = geometry.boundingBox!.getSize(new Vector3()), [w, h] = fittings[kind].size;
    assert.ok(Math.abs(size.x - w) < .05, `${kind} ${size.x} wide`); assert.ok(Math.abs(size.y - h) < .05, `${kind} ${size.y} high`); assert.equal(geometry.groups.length, materials.length);
    assert.ok(existsSync(`public/ui/icons/shop-${kind}.webp`));
  }
  for (const f of ['workshop/clay', 'workshop/iron', 'workshop/coals', 'fx/smoke', 'ui/icons/shop-powderKeg']) assert.ok(existsSync(`public/${f}.webp`), f);
});
