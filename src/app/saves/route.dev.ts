// The save folder on this computer. Only `npm run dev` has a server to write it, so next.config leaves this file out of the export.
import { copyFile, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = () => process.env.BELL_SAVES || join(homedir(), 'The Last Bell Saves');
const KEPT = 7; // days of backups
const file = (key: string) => key.replaceAll(':', ' ') + '.bell';
const no = (status: number) => new Response(null, { status });

/** Other sites, and other machines on the network, may not read or write here. */
function ours(q: Request) {
  const host = (q.headers.get('host') ?? '').replace(/:\d+$/, '');
  return ['localhost', '127.0.0.1', '[::1]'].includes(host) && q.headers.get('sec-fetch-site') === 'same-origin';
}
/** The first change of a day keeps what was there, so a bad save never costs more than that day. */
async function backUp(name: string) {
  if (name.startsWith('last ')) return; // the replay of the latest run, large and soon replaced
  const all = join(root(), 'backups'), today = join(all, new Date().toLocaleDateString('sv'));
  if (await mkdir(today, { recursive: true }))
    for (const old of (await readdir(all)).filter(d => /^\d{4}-\d\d-\d\d$/.test(d)).sort().slice(0, -KEPT)) await rm(join(all, old), { recursive: true });
  await copyFile(join(root(), name), join(today, name), 1 /* never over an earlier copy */).catch(e => { if (e.code !== 'ENOENT' && e.code !== 'EEXIST') throw e; });
}
let writing: Promise<unknown> = Promise.resolve();
/** One change at a time, or two tabs could share a half written file. */
const inTurn = (f: () => Promise<Response>) => { const p = writing.then(f); writing = p.catch(() => {}); return p; };
const names = async () => (await readdir(root()).catch(e => { if (e.code === 'ENOENT') return []; throw e; })).filter(n => n.endsWith('.bell'));

export async function GET(q: Request) {
  if (!ours(q)) return no(403);
  const key = new URL(q.url).searchParams.get('key');
  if (key === null) return Response.json({ folder: root(), keys: (await names()).map(n => n.slice(0, -5).replaceAll(' ', ':')) });
  if (!/^[\w:-]{1,80}$/.test(key)) return no(400);
  try { return new Response(await readFile(join(root(), file(key))), { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' } }); }
  catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return no(204); throw e; }
}
export async function PUT(q: Request) {
  if (!ours(q)) return no(403);
  const at = new URL(q.url).searchParams, key = at.get('key') ?? '', aside = at.get('aside'), body = Buffer.from(await q.arrayBuffer()), end = body.indexOf('\n');
  if (!/^[\w:-]{1,80}$/.test(key) || (aside !== null && !/^[\w-]{1,60}$/.test(aside))) return no(400);
  try { JSON.parse(body.toString('utf8', 0, end < 0 ? undefined : end)); } catch { return no(400); }
  return inTurn(async () => {
    const dir = aside ? join(root(), 'other saves', aside) : root(), to = join(dir, file(key));
    await mkdir(dir, { recursive: true });
    if (!aside) await backUp(file(key));
    await writeFile(to + '.new', body); await rename(to + '.new', to);
    return no(204);
  });
}
/** One save, or all of them when no key is given. */
export async function DELETE(q: Request) {
  if (!ours(q)) return no(403);
  const key = new URL(q.url).searchParams.get('key');
  if (key !== null && !/^[\w:-]{1,80}$/.test(key)) return no(400);
  return inTurn(async () => {
    for (const name of key === null ? await names() : [file(key)]) { await backUp(name); await rm(join(root(), name), { force: true }); }
    return no(204);
  });
}
