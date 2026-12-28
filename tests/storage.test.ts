import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { newPlayer, pack, unpack } from '../src/game/storage.ts';
import { DELETE, GET, PUT } from '../src/app/saves/route.dev.ts';

const dir = process.env.BELL_SAVES = await mkdtemp(join(tmpdir(), 'bell-'));
after(() => rm(dir, { recursive: true }));
const ask = (query: string, method = 'GET', body?: BodyInit, headers: Record<string, string> = {}) =>
  new Request('http://localhost/saves' + query, { method, body, headers: { host: 'localhost:4450', 'sec-fetch-site': 'same-origin', ...headers } });

test('a recording comes back from a file as it was', async () => {
  const all = new Int16Array([9, 1, -2, 3]), r = { name: 'Bär 🐻\n', died: Infinity, frames: [{ tick: 1, xf: all.subarray(1) }, { tick: 2, xf: new Float64Array([0.1, NaN]) }], none: null };
  assert.equal((await PUT(ask('?key=best:timber', 'PUT', pack(r)))).status, 204);
  assert.deepEqual(unpack(await (await GET(ask('?key=best:timber'))).arrayBuffer()), r);
  assert.deepEqual((await (await GET(ask(''))).json()).keys, ['best:timber']);
  for (const v of ['timber', 3, null, [], { a: { $: '' } }]) assert.deepEqual(unpack(await pack(v).arrayBuffer()), v);
});
test('the first change of a day keeps the save before it', async () => {
  for (const v of ['one', 'two', 'three']) await PUT(ask('?key=sid', 'PUT', pack(v)));
  const [day] = await readdir(join(dir, 'backups'));
  assert.equal(await readFile(join(dir, 'backups', day, 'sid.bell'), 'utf8'), '"one"');
  await DELETE(ask('', 'DELETE'));
  assert.deepEqual((await (await GET(ask(''))).json()).keys, []);
  assert.equal((await GET(ask('?key=sid'))).status, 204);
});
test('each player has their own saves, and clearing one leaves the others and the list', async () => {
  const list = [{ id: '', name: 'Player 1' }], kai = newPlayer('Kai!', list); assert.equal(kai.id, 'kai');
  assert.equal(newPlayer('KAI', [...list, kai]).id, 'kai-2'); assert.equal(newPlayer('さくら', list).id, 'player'); assert.equal(newPlayer('José', list).id, 'jose');
  await PUT(ask('?player=&key=players', 'PUT', pack([...list, kai]))); await PUT(ask('?player=&key=progress', 'PUT', pack(1))); await PUT(ask('?player=kai&key=progress', 'PUT', pack(2)));
  const has = async (who: string) => (await (await GET(ask('?player=' + who))).json()).keys;
  assert.equal(unpack(await (await GET(ask('?player=kai&key=progress'))).arrayBuffer()), 2);
  await DELETE(ask('?player=', 'DELETE')); assert.deepEqual([await has(''), await has('kai')], [[], ['progress']]);
  assert.equal((await GET(ask('?player=&key=players'))).status, 200);
});
test('nobody else reads or writes the folder', async () => {
  assert.equal((await GET(ask('', 'GET', undefined, { 'sec-fetch-site': 'cross-site' }))).status, 403);
  assert.equal((await PUT(ask('?key=sid', 'PUT', '1', { host: 'evil.example' }))).status, 403);
  assert.equal((await DELETE(ask('', 'DELETE', undefined, { 'sec-fetch-site': 'same-site' }))).status, 403);
  for (const key of ['../x', 'a/b', '', 'a b']) assert.equal((await PUT(ask('?key=' + encodeURIComponent(key), 'PUT', '1'))).status, 400);
  assert.equal((await PUT(ask('?key=sid&player=../x', 'PUT', '1'))).status, 400);
  assert.equal((await PUT(ask('?key=sid', 'PUT', 'not a save'))).status, 400);
});
