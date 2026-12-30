// Puts a built game into the private release that the Mac app reads: `node mac/publish.mjs out <build number>`. Needs gh, signed in.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pack } from './packs.mjs';
import { REPO, TAG } from './updates.mjs';

const [from, build] = process.argv.slice(2), dir = 'build/mac-packs', KEEP = 3; if (!from || !(+build > 0)) throw new Error('Say which folder and which number.');
const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8', maxBuffer: 2 ** 26 }), git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
const list = () => { const { id } = JSON.parse(gh('api', `repos/${REPO}/releases/tags/${TAG}`)), all = []; for (let page = 1; ; page++) { const l = JSON.parse(gh('api', `repos/${REPO}/releases/${id}/assets?per_page=100&page=${page}`)); all.push(...l); if (l.length < 100) return all; } };
const drop = a => gh('api', '-X', 'DELETE', `repos/${REPO}/releases/assets/${a.id}`);

mkdirSync(dir, { recursive: true }); const packs = await pack(from, dir);
let there = list(); for (const a of there.filter(a => a.state !== 'uploaded')) drop(a); there = there.filter(a => a.state === 'uploaded'); // an upload that was cut off
const has = new Set(there.map(a => a.name)), fresh = packs.filter(p => !has.has(p.id + '.pack'));
for (let i = 0; i < fresh.length; i += 10) gh('release', 'upload', TAG, '-R', REPO, ...fresh.slice(i, i + 10).map(p => join(dir, p.id + '.pack')));
// The list of parts goes up last: until it is there, nobody looks for them.
const name = `build-${build}.json`, app = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8')).version;
writeFileSync(join(dir, name), JSON.stringify({ build: +build, app, commit: git('rev-parse', 'HEAD'), subject: git('log', '-1', '--format=%s'), date: git('log', '-1', '--format=%cI'), packs })); gh('release', 'upload', TAG, '-R', REPO, join(dir, name));
console.log(`Build ${build}: ${fresh.length} of ${packs.length} parts are new, ${(fresh.reduce((n, p) => n + p.size, 0) / 1e6).toFixed(1)} MB.`);

// The last few builds stay, for somebody who is fetching one right now.
const number = a => +(/^build-(\d+)\.json$/.exec(a.name)?.[1] ?? 0), builds = there.filter(number).sort((a, b) => number(b) - number(a)), kept = builds.slice(0, KEEP - 1), used = new Set(packs.map(p => p.id + '.pack'));
for (const a of kept) for (const p of JSON.parse(gh('api', '-H', 'Accept: application/octet-stream', `repos/${REPO}/releases/assets/${a.id}`)).packs) used.add(p.id + '.pack');
for (const a of there) if (number(a) ? !kept.includes(a) : a.name.endsWith('.pack') && !used.has(a.name)) drop(a);
