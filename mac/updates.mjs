// Finds the newest game among the files of a private GitHub release and brings the parts of it that are not here yet.
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { unpack } from './packs.mjs';

export const REPO = 'okamotomiak/the-last-bell', TAG = 'mac-app';
/** GitHub does not show the release to whoever is asking. It says "not found" for what is private. */
export class SignIn extends Error {}

export class Updates {
  /** @param {string} dir where the game is kept. @param {() => AsyncIterable<string>} logins every GitHub login there is to try */
  constructor(dir, logins, api = 'https://api.github.com') { this.dir = dir; this.logins = logins; this.api = api; this.login = undefined; }
  packs() { return join(this.dir, 'packs'); }
  /** The game that is here, whole, or null. */
  async installed() {
    try { const m = JSON.parse(await readFile(join(this.dir, 'current.json'), 'utf8')), has = new Set(await readdir(this.packs())); return m.packs.every(p => has.has(p.id)) ? m : null; } catch { return null; }
  }
  /** Lets go of what the installed game does not use. Only before the game opens: one that is running may still need it. */
  async tidy() { const m = await this.installed(); if (m) for (const n of await readdir(this.packs())) if (!m.packs.some(p => p.id === n)) await rm(join(this.packs(), n), { recursive: true, force: true }); }

  async get(url, login, accept = 'application/vnd.github+json', signal = AbortSignal.timeout(20_000)) {
    const r = await fetch(url, { signal, headers: { accept, authorization: 'Bearer ' + login, 'user-agent': 'the-last-bell-mac', 'x-github-api-version': '2022-11-28' } });
    if (r.status === 401 || r.status === 404 || (r.status === 403 && r.headers.get('x-ratelimit-remaining') !== '0')) throw new SignIn('GitHub does not show the game to this login.');
    if (!r.ok) throw new Error('GitHub answered ' + r.status + '.'); return r;
  }
  /** The first login that can see the release, and the release. */
  async release() {
    const at = `${this.api}/repos/${REPO}/releases/tags/${TAG}`;
    if (this.login) try { return await (await this.get(at, this.login)).json(); } catch (e) { if (!(e instanceof SignIn)) throw e; this.login = undefined; }
    for await (const login of this.logins()) try { const r = await (await this.get(at, login)).json(); this.login = login; return r; } catch (e) { if (!(e instanceof SignIn)) throw e; }
    throw new SignIn('Sign in to GitHub to get the game.');
  }
  /** What GitHub has that is newer than what is here, or null. */
  async newer() {
    const { id } = await this.release(), assets = new Map();
    for (let page = 1; ; page++) { const l = await (await this.get(`${this.api}/repos/${REPO}/releases/${id}/assets?per_page=100&page=${page}`, this.login)).json(); for (const a of l) if (a.state === 'uploaded') assets.set(a.name, a.url); if (l.length < 100) break; }
    const n = Math.max(0, ...[...assets.keys()].map(k => +(/^build-(\d+)\.json$/.exec(k)?.[1] ?? 0))), here = await this.installed(); if (!n || here && here.build >= n) return null;
    const next = await (await this.get(assets.get(`build-${n}.json`), this.login, 'application/octet-stream')).json(); return { ...next, assets };
  }
  /** Brings a build here. The one that was here stays in use until every part has come. */
  async fetch(next, tell = () => {}) {
    await mkdir(this.packs(), { recursive: true }); const has = new Set(await readdir(this.packs())), want = next.packs.filter(p => !has.has(p.id)), all = want.reduce((n, p) => n + p.size, 0); let got = 0; tell(0, all);
    const one = async () => {
      for (let p; (p = want.shift());) {
        const url = next.assets.get(p.id + '.pack'); if (!url) throw new Error('A part of the game is missing on GitHub.');
        for (let go = 1; ; go++) {
          let mine = 0; const stop = new AbortController(), idle = () => setTimeout(() => stop.abort(new Error('The download stopped.')), 30_000); let clock = idle(); // slow is fine, silent is not
          try { const r = await this.get(url, this.login, 'application/octet-stream', stop.signal), parts = []; for await (const b of r.body) { clearTimeout(clock); clock = idle(); parts.push(b); mine += b.length; got += b.length; tell(got, all); } clearTimeout(clock); await unpack(p.id, Buffer.concat(parts), this.packs()); break; }
          catch (e) { got -= mine; if (go === 3 || e instanceof SignIn) throw e; } finally { clearTimeout(clock); }
        }
      }
    };
    await Promise.all([one(), one(), one()]);
    const { assets: _, ...keep } = next, to = join(this.dir, 'current.json'); await writeFile(to + '.new', JSON.stringify(keep)); await rename(to + '.new', to); return keep;
  }
}
