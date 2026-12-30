// The built game travels in packs, so that an update fetches only what changed. A pack is named after what is in it.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';

/** About as much as one pack holds, before it is packed. */
const FULL = 24 * 2 ** 20;
const sha = b => createHash('sha256').update(b).digest('hex');
/** Things that change together: a folder, or a folder in one. The code changes every time, the media beside it seldom. */
const group = path => { const at = path.split('/'); if (at.length === 1) return /\.(html|txt)$/.test(path) ? 'page' : 'root'; return at[0] === '_next' ? at.slice(0, 3).join('/') : at.slice(0, Math.min(2, at.length - 1)).join('/'); };

/** Writes a built game as packs into a folder. Returns what a build needs to say about itself. */
export async function pack(from, to) {
  await mkdir(to, { recursive: true }); const groups = new Map();
  for (const e of await readdir(from, { recursive: true, withFileTypes: true })) {
    if (!e.isFile() || e.name === '.DS_Store') continue;
    const path = relative(from, join(e.parentPath, e.name)).split(sep).join('/'), g = group(path); (groups.get(g) ?? groups.set(g, []).get(g)).push({ path, bytes: await readFile(join(from, path)) });
  }
  const packs = [];
  for (const files of groups.values()) {
    // a file goes by its name, so that a new one moves none of the others
    const parts = Math.ceil(files.reduce((n, f) => n + f.bytes.length, 0) / FULL) || 1, bins = Array.from({ length: parts }, () => []);
    for (const f of files) bins[parseInt(sha(f.path).slice(0, 8), 16) % parts].push(f);
    for (const bin of bins) if (bin.length) {
      bin.sort((a, b) => a.path < b.path ? -1 : 1);
      const raw = Buffer.concat([Buffer.from(JSON.stringify(bin.map(f => [f.path, f.bytes.length])) + '\n'), ...bin.map(f => f.bytes)]), id = sha(raw), body = await promisify(gzip)(raw, { level: 6 });
      await writeFile(join(to, id + '.pack'), body); packs.push({ id, size: body.length, files: bin.map(f => f.path) });
    }
  }
  return packs.sort((a, b) => a.id < b.id ? -1 : 1);
}

/** Opens a pack into dir/id. It is there whole or not at all. */
export async function unpack(id, body, dir) {
  const raw = await promisify(gunzip)(body); if (sha(raw) !== id) throw new Error('A part of the game arrived damaged.');
  const end = raw.indexOf(10), to = join(dir, id), half = to + '.new'; let at = end + 1; await rm(half, { recursive: true, force: true });
  for (const [path, size] of JSON.parse(raw.toString('utf8', 0, end))) {
    const file = resolve(half, path); if (!file.startsWith(resolve(half) + sep)) throw new Error('A part of the game points outside its folder.');
    await mkdir(dirname(file), { recursive: true }); await writeFile(file, raw.subarray(at, at += size));
  }
  await rm(to, { recursive: true, force: true }); await rename(half, to);
}
