// Gives the Chain Fiend the joints its clips need. Reads the first mesh of rigid parts, writes build/infernal/chainFiend.json.
//   node --experimental-strip-types art/infernal/chainFiend/rig.mjs
// The sculpt stays as it is. The waist, wrists, ankles, shoulder plates, yoke and every link of the chain
// get a pivot of their own, the greaves move back onto the shins, and more links are added to the chain.
import fs from 'node:fs';
import { loader } from '../../../src/game/view/gltf.ts';

export const LINKS = 22;
const file = process.argv[2] ?? 'build/infernal/chainFiend-before.glb', out = process.argv[3] ?? 'build/infernal/chainFiend.json';
const mesh = (await loader.parseAsync(Uint8Array.from(fs.readFileSync(file)).buffer, '')).scene.children[0];
const from = JSON.parse(mesh.userData.pivots), was = Object.keys(from), A = mesh.geometry.attributes;
if (from.link0) throw new Error(file + ' already has these joints');

const rig = {}, id = {};
const joint = (name, parent, ...p) => { id[name] = Object.keys(rig).length; rig[name] = [parent, p]; };
joint('base', '', 0, .9, -.01); joint('spine', 'base', 0, 1.0, -.01); joint('chest', 'spine', 0, 1.16, -.015); joint('head', 'chest', 0, 1.53, .02);
for (const s of [-1, 1]) {
  joint('hip' + s, 'base', .165 * s, .872, -.012); joint('knee' + s, 'hip' + s, .205 * s, .478, -.03); joint('foot' + s, 'knee' + s, .224 * s, .125, -.055); joint('spur' + s, 'foot' + s, .24 * s, .205, -.1);
  joint('pad' + s, 'chest', .335 * s, 1.396, -.015); joint('arm' + s, 'chest', .345 * s, 1.385, -.02); joint('elbow' + s, 'arm' + s, .445 * s, 1.08, .012); joint('hand' + s, 'elbow' + s, .457 * s, .868, .115);
}
joint('yoke', 'chest', 0, 1.47, -.17);
joint('ring-1', 'yoke', -.695, 1.51, -.226); joint('ring1', 'yoke', .695, 1.51, -.226); joint('cage', 'ring1', .695, 1.3, -.226); joint('prisoner', 'cage', .695, 1.06, -.226);
joint('drum', 'elbow-1', -.49, .95, .106);
joint('dangle0', 'hand1', .47, .79, .171); joint('dangle1', 'dangle0', .47, .62, .171); joint('tooth', 'dangle1', .47, .47, .171);
// At rest the chain hangs before him, the spare links hidden in the first ones. The game lays it anew for every picture.
for (let i = 0; i < LINKS; i++) { const u = (i % 12 + .5) / 12; joint('link' + i, '', -.5 + .957 * u, .81 - .36 * u * (1 - u), .185 + .5 * u * (1 - u)); }
// no shape hangs on this one: how far the belly of the chain lags behind the hands
joint('sway', '', 0, 0, 0);

const P = [], N = [], U = [], J = [], K = [], M = [], index = [], n = A.position.count, moved = new Int32Array(n).fill(-1);
const put = (p, i, a, b = a, mix = 0) => { P.push(...p); N.push(A.normal.getX(i), A.normal.getY(i), A.normal.getZ(i)); U.push(A.uv.getX(i), A.uv.getY(i)); if (mix > .5) [a, b, mix] = [b, a, 1 - mix]; J.push(id[a]); K.push(id[b]); M.push(mix); return M.length - 1; };
const at = i => [A.position.getX(i), A.position.getY(i), A.position.getZ(i)], step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
let sculpt = 0; while (A.uv.getX(sculpt) >= .5) sculpt++;

/** Along the body: hips, waist, ribs. Two joints at most, as the shader reads. */
const trunk = y => y < 1.06 ? ['base', 'spine', step(.93, 1.06, y)] : ['spine', 'chest', step(1.06, 1.22, y)];
// parts that are not the sculpt, told by where build.py put them
const LINK = 66, chain = [8814, 9672], tooth = [9672, 9738, 9804, 9870, 9936];
for (let i = 0; i < n; i++) {
  if (i >= chain[0] && i < chain[1]) continue;
  let p = at(i), a = was[A._joint.getX(i)], b = was[A._second.getX(i)], w = A._mix.getX(i); const s = p[0] < 0 ? -1 : 1, y = p[1];
  if (i < sculpt) {
    const leg = /^(hip|knee)/, arm = /^(arm|elbow)/;
    if (leg.test(a) || leg.test(b)) {
      const side = (leg.test(a) ? a : b).replace(/^[a-z]+/, '');
      if (a.startsWith('knee') && b.startsWith('knee') || (a.startsWith('knee') && y < .3)) [a, b, w] = ['foot' + side, 'knee' + side, step(.085, .175, y)];
      else { if (a === 'chest') a = 'base'; if (b === 'chest') b = 'base'; }
    } else if (arm.test(a) || arm.test(b)) {
      const side = (arm.test(a) ? a : b).replace(/^[a-z]+/, '');
      if (a.startsWith('elbow') && y < .98) [a, b, w] = ['hand' + side, 'elbow' + side, step(.8, .92, y)];
    } else if (a === 'chest') [a, b, w] = trunk(y);
    moved[i] = put(p, i, a, b, w); continue;
  }
  b = a; w = 0;
  if (a.startsWith('arm')) a = 'pad' + s;
  else if (a.startsWith('knee')) {
    const boot = i >= 6850 && i < 6910 || i >= 7032 && i < 7092;
    p = boot ? [p[0] + .05 * s, p[1] + .006, p[2] - .052] : [p[0] + .014 * s, p[1], p[2] - .058]; a = (boot ? 'foot' : 'knee') + s;
  } else if (a.startsWith('elbow')) { a = (i >= 7152 && i < 7356 || i >= 7378 && i < 7582 ? 'hand' : 'elbow') + s; }
  else if (a === 'chest' && i >= 7892) a = i >= 7916 && i < 7982 ? 'ring-1' : i >= 8022 && i < 8088 ? 'ring1' : 'yoke';
  else if (a === 'tooth') a = i < tooth[2] ? 'dangle0' : i < tooth[4] ? 'dangle1' : 'tooth';
  if (a.startsWith('spur')) p[2] -= .05;
  moved[i] = put(p, i, a);
}
const ix = mesh.geometry.index.array;
for (let t = 0; t < ix.length; t += 3) if (moved[ix[t]] >= 0) index.push(moved[ix[t]], moved[ix[t + 1]], moved[ix[t + 2]]);
// One link of the old chain, set upright about its own middle, is the pattern for all of them.
const one = [...Array(LINK).keys()].map(k => at(chain[0] + k)), mid = [0, 1, 2].map(k => (Math.min(...one.map(p => p[k])) + Math.max(...one.map(p => p[k]))) / 2), faces = [];
for (let t = 0; t < ix.length; t += 3) if (ix[t] >= chain[0] && ix[t] < chain[0] + LINK) faces.push(ix[t] - chain[0], ix[t + 1] - chain[0], ix[t + 2] - chain[0]);
for (let l = 0; l < LINKS; l++) {
  const o = M.length, c = rig['link' + l][1];
  one.forEach((p, k) => put([c[0] + (p[0] - mid[0]) * .96, c[1] + (p[1] - mid[1]) * .8, c[2] + p[2] - mid[2]], chain[0] + k, 'link' + l));
  index.push(...faces.map(k => o + k));
}

// as plain numbers, the way kit.py reads them
const round = a => a.map(v => +v.toFixed(6));
fs.writeFileSync(out, JSON.stringify({ kind: 'chainFiend', joints: Object.entries(rig).map(([k, [up, p]]) => [k, up || null, ...p]), p: round(P), n: round(N), uv: round(U), idx: index, bones: J.flatMap((j, i) => [j, K[i], 0, 0]), blend: M.flatMap(m => round([1 - m, m, 0, 0])) }));
console.log(M.length, 'corners', Object.keys(rig).length, 'joints', index.length / 3, 'triangles');
