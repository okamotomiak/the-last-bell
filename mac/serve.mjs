// Answers bell://game/... with the files of the installed game, and /saves with the folder the browser version uses.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { Readable } from 'node:stream';

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', ico: 'image/x-icon', woff2: 'font/woff2', wasm: 'application/wasm', glb: 'model/gltf-binary', mp3: 'audio/mpeg', ogg: 'audio/ogg', m4a: 'audio/mp4', wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm' };

export function serve(manifest, packs, saves) {
  const where = new Map(manifest.packs.flatMap(p => p.files.map(f => [f, join(packs, p.id, f)])));
  const busy = { n: 0, last: 0 };
  async function answer(q) {
    const url = new URL(q.url); if (url.host !== 'game') return new Response(null, { status: 404 });
    if (url.pathname === '/saves') {
      busy.n++; // the save folder's own code asks who is calling, and only this app can call here
      try { return await saves[q.method](new Request('http://localhost/saves' + url.search, { method: q.method, headers: { host: 'localhost', 'sec-fetch-site': 'same-origin' }, body: q.method === 'PUT' ? await q.arrayBuffer() : undefined })); }
      catch (e) { console.error(e); return new Response(null, { status: 500 }); } finally { busy.n--; busy.last = Date.now(); }
    }
    const path = decodeURIComponent(url.pathname).slice(1) || 'index.html', file = where.get(path); if (!file) return new Response(null, { status: 404 });
    const { size } = await stat(file), headers = { 'content-type': TYPES[extname(path).slice(1)] ?? 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'no-cache' };
    const part = /^bytes=(\d*)-(\d*)$/.exec(q.headers.get('range') ?? ''); let from = 0, to = size - 1, status = 200; // films are read in pieces
    if (part && (part[1] || part[2])) { if (part[1]) { from = +part[1]; if (part[2]) to = Math.min(to, +part[2]); } else from = Math.max(0, size - +part[2]); if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } }); status = 206; headers['content-range'] = `bytes ${from}-${to}/${size}`; }
    headers['content-length'] = String(to - from + 1);
    return new Response(q.method === 'HEAD' || !size ? null : Readable.toWeb(createReadStream(file, { start: from, end: to })), { status, headers });
  }
  return { answer, busy };
}
