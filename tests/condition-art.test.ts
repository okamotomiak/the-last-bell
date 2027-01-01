import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { readdir } from 'node:fs/promises';
import sharp from 'sharp';
import { portraitFor, engineChart } from '../src/game/condition.ts';
import { UNIT_SPEC, type EngineType, type RaiderType, type UnitKind } from '../src/sim/model.ts';
import { ENGINE } from '../src/sim/tune.ts';
import { FOLK } from '../src/sim/units.ts';
import { PARTS } from '../src/sim/wounds.ts';

const units = Object.keys({ ...UNIT_SPEC, ...FOLK }) as (UnitKind | RaiderType)[];
const engines = Object.keys(ENGINE) as EngineType[];
const shared: Record<string, string> = { orcbow: 'orc', longbow: 'bowman' }; // these two wear somebody else's body, and show his plate
const dyed = ['blackKnight']; // a knight's body in other colours, with a plate of his own
const actors = [...units.filter((u) => !shared[u] && !dyed.includes(u)), 'goodwife', 'bear', 'dog'];

test('each fitted actor and engine has a condition plate, including the two villager bodies', async () => {
  const files = async (folder: string, ext: string) =>
    (await readdir(new URL('../public/' + folder, import.meta.url))).filter((n) => n.endsWith(ext)).sort();
  assert.deepEqual(await files('actors', '.glb'), [...actors, 'orcUngar', 'orcKael' /* two more bodies of an orc, who show his plate */].map((n) => n + '.glb').sort());
  assert.deepEqual(await files('condition', '.webp'), [...actors, ...dyed, ...engines].map((n) => n + '.webp').sort());
  for (const type of units) assert.equal(portraitFor(type, type + '-1'), shared[type] ?? type);
  assert.equal(portraitFor('villager', 'villager-6'), 'goodwife');
  assert.equal(portraitFor('villager', 'villager-6-arm'), 'goodwife');
  assert.equal(portraitFor(undefined, 'missing'), 'guard');
  assert.equal(portraitFor('tower', 'tower-2'), 'guard');
});

async function regions(name: string, count: number) {
  const image = sharp(fileURLToPath(new URL('../public/condition/' + name + '.webp', import.meta.url)));
  const { data, info } = await image.extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  const width = info.width / (count + 1),
    height = info.height;
  assert.ok(Number.isInteger(width) && width >= 200 && height >= 200, name);
  const centers = [];
  for (let slot = 0; slot <= count; slot++) {
    let pixels = 0,
      x = 0,
      y = 0;
    for (let j = 0; j < height; j++)
      for (let i = 0; i < width; i++) {
        const base = j * info.width + i;
        if (data[base + slot * width] < 128) continue;
        assert.ok(data[base], name + ' mask outside silhouette');
        pixels++;
        x += i;
        y += j;
      }
    assert.ok(pixels > 100, name + ' missing slot ' + slot);
    centers.push({ x: x / pixels, y: y / pixels });
  }
  return centers.slice(1);
}

test('six injury masks stay inside the correct figure and preserve anatomical sides', async () => {
  for (const name of actors) {
    const [head, chest, left, right, leftLeg, rightLeg] = await regions(name, PARTS.length);
    assert.ok(left.x > right.x && leftLeg.x > rightLeg.x, name);
    if (['griffin', 'warhorse', 'bayHorse'].includes(name) || name === 'hellhound' || name === 'warg' || name === 'dog' || name === 'bear' || name === 'dornak' || name === 'zombear') {
      assert.ok(head.x < chest.x && left.x < rightLeg.x && right.x < leftLeg.x, name);
      assert.ok(
        [left, right, leftLeg, rightLeg].every((leg) => leg.y > chest.y),
        name,
      );
    } else {
      assert.ok(head.y < chest.y && leftLeg.y > left.y && rightLeg.y > right.y, name);
    }
  }
});

test('every detachable engine component matches a visible mask and the correct loss bit', async () => {
  for (const name of engines) {
    const rows = engineChart(name, 0).rows;
    const centers = await regions(name, rows.length);
    for (const { slot } of rows) {
      const lost = engineChart(name, 1 << (slot - 1)).rows.filter((row) => row.state === 'hurt');
      assert.deepEqual(
        lost.map((row) => row.slot),
        [slot],
      );
    }
    if (name === 'tower' || name === 'ram') {
      const [top, mid, wheels] = centers;
      assert.ok(top.y < mid.y && mid.y < wheels.y, name);
    }
  }
});
