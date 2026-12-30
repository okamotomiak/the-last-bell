// node tools/graphics-bench/serve.mjs folder port: serves a static build the way a plain host does, text packed with gzip and everything cached.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
const [root, port] = process.argv.slice(2), T = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', wasm: 'application/wasm', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', woff2: 'font/woff2', mp3: 'audio/mpeg', ktx2: 'image/ktx2', glb: 'model/gltf-binary' }, kept = new Map();
http.createServer((q, r) => {
  let f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0]))); if (f.endsWith('/')) f += 'index.html';
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } const x = f.split('.').pop(), h = { 'content-type': T[x] ?? 'application/octet-stream', 'cache-control': x === 'html' ? 'no-cache' : 'max-age=3600' }; if (['js', 'css', 'json', 'svg', 'html', 'wasm'].includes(x)) { h['content-encoding'] = 'gzip'; if (!kept.has(f)) kept.set(f, zlib.gzipSync(d)); d = kept.get(f); } h['content-length'] = d.length; r.writeHead(200, h); r.end(d); });
}).listen(+port);
