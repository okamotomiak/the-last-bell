// The cover over a new yard goes when there is something to see under it. See docs/rendering.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { arrivals } from '../src/game/arrivals.ts';

const turn = () => new Promise<void>(r => { setTimeout(r, 5); });

test('on a slow line the cover waits for the first picture, and not for the clock alone', async t => {
  let now = 1000; t.mock.method(performance, 'now', () => now); let came!: () => void, up = false;
  arrivals.begin(); void arrivals.hold(new Promise<void>(r => { came = r; })); void arrivals.until(2000).then(() => { up = true; });
  now += 3000; assert.equal(arrivals.early, true); arrivals.drawn(); await turn(); assert.equal(up, false, 'not before its time');
  now += 4000; assert.equal(arrivals.early, false); await turn(); assert.equal(up, false, 'nothing has been drawn yet');
  arrivals.drawn(); await turn(); assert.equal(up, true, 'drawn as far as it is there'); assert.equal(arrivals.ready, false, 'and still not complete');
  came(); await turn(); arrivals.drawn(); assert.equal(arrivals.ready, true);
});

test('with everything there it goes at once', async () => {
  let up = false; arrivals.begin(); void arrivals.until(2000).then(() => { up = true; }); await turn(); assert.equal(up, false);
  arrivals.drawn(); await turn(); assert.equal(up, true); assert.equal(arrivals.ready, true);
});
