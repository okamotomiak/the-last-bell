// The save folder on this computer. Only `npm run dev` has a server to write it, so next.config leaves this file out of the export.
import { copyFile, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** The first player's saves are in the folder itself, everyone else has one of their own inside it. */
const home = (player: string) => join(process.env.BELL_SAVES || join(homedir(), 'The Last Bell Saves'), ...(player ? ['players', player] : []));
const LIST = 'players.bell'; // who plays here, which is nobody's save
const KEPT = 7; // days of backups
const file = (key: string) => key.replaceAll(':', ' ') + '.bell';
const no = (status: number) => new Response(null, { status });

/** Other sites, and other machines on the network, may not read or write here. */
function ours(q: Request) {
  const host = (q.headers.get('host') ?? '').replace(/:\d+$/, '');
  return ['localhost', '127.0.0.1', '[::1]'].includes(host) && q.headers.get('sec-fetch-site') === 'same-origin';
}
/** The first change of a day keeps what was there, so a bad save never costs more than that day. */
async function backUp(dir: string, name: string) {
  if (name.startsWith('last ')) return; // the replay of the latest run, large and soon replaced
  const all = join(dir, 'backups'), today = join(all, new Date().toLocaleDateString('sv'));
  if (await mkdir(today, { recursive: true }))
    for (const old of (await readdir(all)).filter(d => /^\d{4}-\d\d-\d\d$/.test(d)).sort().slice(0, -KEPT)) await rm(join(all, old), { recursive: true });
  await copyFile(join(dir, name), join(today, name), 1 /* never over an earlier copy */).catch(e => { if (e.code !== 'ENOENT' && e.code !== 'EEXIST') throw e; });
}
let writing: Promise<unknown> = Promise.resolve();
/** One change at a time, or two tabs could share a half written file. */
const inTurn = (f: () => Promise<Response>) => { const p = writing.then(f); writing = p.catch(() => {}); return p; };
const names = async (dir: string) => (await readdir(dir).catch(e => { if (e.code === 'ENOENT') return []; throw e; })).filter(n => n.endsWith('.bell') && n !== LIST);
/** Where and what is asked for, or null when it makes no sense. */
function wanted(q: Request) {
  const at = new URL(q.url).searchParams, key = at.get('key'), player = at.get('player') ?? '';
  return (key === null || /^[\w:-]{1,80}$/.test(key)) && /^[a-z0-9-]{0,40}$/.test(player) ? { key, dir: home(player) } : null;
}

export async function GET(q: Request) {
  if (!ours(q)) return no(403);
  const w = wanted(q); if (!w) return no(400);
  if (w.key === null) return Response.json({ folder: w.dir, keys: (await names(w.dir)).map(n => n.slice(0, -5).replaceAll(' ', ':')) });
  try { return new Response(await readFile(join(w.dir, file(w.key))), { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' } }); }
  catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return no(204); throw e; }
}
export async function PUT(q: Request) {
  if (!ours(q)) return no(403);
  const w = wanted(q), body = Buffer.from(await q.arrayBuffer()), end = body.indexOf('\n');
  if (!w?.key) return no(400);
  const { dir } = w, name = file(w.key);
  try { JSON.parse(body.toString('utf8', 0, end < 0 ? undefined : end)); } catch { return no(400); }
  return inTurn(async () => {
    await mkdir(dir, { recursive: true });
    await backUp(dir, name);
    const to = join(dir, name); await writeFile(to + '.new', body); await rename(to + '.new', to);
    return no(204);
  });
}
/** One save, or all a player has when no key is given. */
export async function DELETE(q: Request) {
  if (!ours(q)) return no(403);
  const w = wanted(q); if (!w || w.key === '') return no(400);
  return inTurn(async () => {
    for (const name of w.key === null ? await names(w.dir) : [file(w.key)]) { await backUp(w.dir, name); await rm(join(w.dir, name), { force: true }); }
    return no(204);
  });
}
