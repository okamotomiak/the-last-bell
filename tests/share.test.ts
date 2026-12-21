import assert from 'node:assert/strict';
import test from 'node:test';
import { pack, unpack } from '../src/game/share.ts';
import { readDesign, SIEGE0 } from '../src/game/siege.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';

test('a castle survives the trip through a link', async () => {
  for (const id of ['timber', 'narrows']) {
    const bp = SCENARIOS[id].starter, code = await pack(JSON.stringify(bp));
    assert.match(code, /^[\w-]+$/); assert.ok(code.length < 6000, `${id}: ${code.length}`);
    assert.equal(readDesign(JSON.parse(await unpack(code)), SIEGE0).bp.pieces.length, bp.pieces.length);
  }
});
test('a damaged or swollen link is refused', async () => {
  const code = await pack(JSON.stringify(SCENARIOS.timber.starter));
  await assert.rejects(unpack(code.slice(0, code.length >> 1))); await assert.rejects(unpack('not a castle!'));
  await assert.rejects(unpack(await pack('0'.repeat(5e6))), /too large/);
});
