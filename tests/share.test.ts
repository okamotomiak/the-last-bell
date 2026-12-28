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

test('the first scene opened from a link is the shared yard, even on a fresh visit', async () => {
  const { useGame } = await import('../src/game/store.ts');
  const initial = useGame.getState(), first: string[] = [];
  const unsubscribe = useGame.subscribe((s, p) => {
    if (s.loaded && !p.loaded) first.push(`${s.screen}/${s.sid}/${s.bp.units?.[0]?.kind}`);
  });
  const bp = { ...SCENARIOS.sandbox.starter, pieces: [], fastenings: [], units: [{ kind: 'vanguard', id: 'vanguard-1', x: -4, y: 0, z: 0, yaw: 90 }] };
  const url = new URL('https://game.test/yard/?view=1#castle=' + await pack(JSON.stringify(bp)));
  const old = { location: Object.getOwnPropertyDescriptor(globalThis, 'location'), history: Object.getOwnPropertyDescriptor(globalThis, 'history') };
  try {
    Object.assign(globalThis, { location: url, history: { replaceState(_: unknown, _title: string, next: string) { url.href = new URL(next, url).href; } } });
    await Promise.all([initial.boot(), initial.boot()]);
    assert.deepEqual(first, ['play/sandbox/vanguard']);
    assert.equal(useGame.getState().past.length, 1);
    assert.equal(url.href, 'https://game.test/yard/?view=1');
    for (const hash of ['', '#castle=corrupt!']) {
      useGame.setState(initial);
      url.hash = hash;
      await initial.boot();
      assert.equal(useGame.getState().loaded, true);
      assert.equal(useGame.getState().screen, 'title');
    }
  } finally {
    unsubscribe();
    useGame.setState(initial);
    for (const k of ['location', 'history'] as const) {
      const d = old[k];
      if (d) Object.defineProperty(globalThis, k, d);
      else Reflect.deleteProperty(globalThis, k);
    }
  }
});
