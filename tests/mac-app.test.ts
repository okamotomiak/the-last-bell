// The Mac app without its window: how the game is packed, fetched from GitHub and answered to the page. See docs/mac-app.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
// @ts-ignore plain JavaScript, as the app runs it
import { pack, unpack } from '../mac/packs.mjs';
// @ts-ignore
import { serve } from '../mac/serve.mjs';
// @ts-ignore
import { SignIn, Updates } from '../mac/updates.mjs';
import { DELETE, GET, PUT } from '../src/app/saves/route.dev.ts';

const put = async (dir: string, files: Record<string, string>) => { for (const [n, s] of Object.entries(files)) { await mkdir(dirname(join(dir, n)), { recursive: true }); await writeFile(join(dir, n), s); } };
/** A GitHub with one private release. */
async function github(key: string) {
  const files = new Map<string, Buffer>(), asked: string[] = [], bad = { left: 0 };
  const s = createServer((q, r) => {
    if (q.headers.authorization !== 'Bearer ' + key) return r.writeHead(404).end();
    const at = `http://localhost:${(s.address() as { port: number }).port}`, json = (v: unknown) => r.end(JSON.stringify(v)), url = new URL(q.url!, at);
    if (url.pathname.endsWith('/tags/mac-app')) return json({ id: 7 });
    if (url.pathname.endsWith('/7/assets')) { const p = +url.searchParams.get('page')!; return json([...files.keys()].slice(p * 100 - 100, p * 100).map((name) => ({ name, state: 'uploaded', url: `${at}/file/${name}` }))); }
    const name = url.pathname.slice(6), b = files.get(name)!; asked.push(name); if (name.endsWith('.pack') && bad.left-- > 0) return r.end(b.subarray(0, 9)); r.end(b);
  }).listen(0); await new Promise((f) => s.once('listening', f));
  return { files, asked, bad, api: `http://localhost:${(s.address() as { port: number }).port}`, stop: () => { s.closeAllConnections(); s.close(); } };
}

test('The Mac app fetches the game, then only what changed, and never half of it', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'bell-mac-')), hub = await github('right'), out = join(dir, 'out'), packs = join(dir, 'made');
  const publish = async (build: number) => { const list = await pack(out, packs); for (const p of list) hub.files.set(p.id + '.pack', await readFile(join(packs, p.id + '.pack'))); hub.files.set(`build-${build}.json`, Buffer.from(JSON.stringify({ build, app: '1.0.0', packs: list }))); return list; };
  try {
    await put(out, { 'index.html': 'one', '_next/static/chunks/a.js': 'let a', '_next/static/media/f.woff2': 'font', 'music/bell.mp3': 'x'.repeat(5000), 'campaign/wolf road.mp4': '0123456789' });
    for (let i = 0; i < 120; i++) hub.files.set('old-' + i, Buffer.from('')); // more than one page of files
    const first = await publish(9), app = new Updates(join(dir, 'app'), async function* () { yield 'wrong'; yield 'right'; }, hub.api);
    assert.equal(await app.installed(), null);
    hub.bad.left = 1; const told: number[][] = [], next = await app.newer(); await app.fetch(next, (...n: number[]) => told.push(n)); // the first part breaks off, and is asked for again
    assert.equal((await app.installed()).build, 9); assert.equal(told.at(-1)![0], told.at(-1)![1]); assert.equal(await app.newer(), null);

    await put(out, { 'index.html': 'two', '_next/static/chunks/a.js': 'let b' }); const second = await publish(10); hub.asked.length = 0;
    const later = await app.newer(); hub.bad.left = 99; await assert.rejects(app.fetch(later), /damaged|unexpected end/i); assert.equal((await app.installed()).build, 9, 'the old game stays whole');
    hub.bad.left = 0; await app.fetch(later); assert.equal((await app.installed()).build, 10);
    const same = new Set(first.map((p: any) => p.id)); assert.ok(second.filter((p: any) => same.has(p.id)).length >= 3); assert.ok(!hub.asked.some((n) => same.has(n.slice(0, -5))), 'nothing that was here is fetched again');
    assert.ok((await readdir(app.packs())).length > second.length); await app.tidy(); assert.deepEqual((await readdir(app.packs())).sort(), second.map((p: any) => p.id).sort());
    await rm(join(app.packs(), second[0].id), { recursive: true }); assert.equal(await app.installed(), null, 'a game with a hole in it is not played');
    await assert.rejects(new Updates(join(dir, 'other'), async function* () { yield 'wrong'; }, hub.api).newer(), SignIn);
  } finally { hub.stop(); await rm(dir, { recursive: true }); }
});

test('The Mac app answers with files, pieces of films and the save folder', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'bell-mac-')), before = process.env.BELL_SAVES; process.env.BELL_SAVES = join(dir, 'saves');
  try {
    await put(join(dir, 'out'), { 'index.html': 'hello', 'campaign/wolf road.mp4': '0123456789' }); const list = await pack(join(dir, 'out'), join(dir, 'made')); await mkdir(join(dir, 'packs'));
    for (const p of list) await unpack(p.id, await readFile(join(dir, 'made', p.id + '.pack')), join(dir, 'packs'));
    const { answer } = serve({ packs: list }, join(dir, 'packs'), { GET, PUT, DELETE }), ask = (path: string, init?: RequestInit) => answer(new Request('bell://game' + path, init)) as Promise<Response>;
    const page = await ask('/?debug'); assert.equal(await page.text(), 'hello'); assert.match(page.headers.get('content-type')!, /html/);
    for (const [range, text, said] of [['bytes=2-4', '234', 'bytes 2-4/10'], ['bytes=7-', '789', 'bytes 7-9/10'], ['bytes=-2', '89', 'bytes 8-9/10']]) { const r = await ask('/campaign/wolf%20road.mp4', { headers: { range } }); assert.equal(r.status, 206); assert.equal(await r.text(), text); assert.equal(r.headers.get('content-range'), said); }
    assert.equal((await ask('/campaign/wolf%20road.mp4', { headers: { range: 'bytes=10-' } })).status, 416);
    for (const p of ['/nothing', '/..%2f..%2fetc%2fpasswd']) assert.equal((await ask(p)).status, 404);
    assert.equal((await answer(new Request('bell://elsewhere/saves'))).status, 404);
    assert.equal((await ask('/saves?player=&key=castle:one', { method: 'PUT', body: '{"a":1}' })).status, 204); assert.ok(existsSync(join(dir, 'saves', 'castle one.bell')));
    assert.deepEqual((await (await ask('/saves')).json()).keys, ['castle:one']); assert.equal(await (await ask('/saves?player=&key=castle:one')).text(), '{"a":1}');
  } finally { if (before === undefined) delete process.env.BELL_SAVES; else process.env.BELL_SAVES = before; await rm(dir, { recursive: true }); }
});
