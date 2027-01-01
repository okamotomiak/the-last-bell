// The surface of everything the player builds from wood, laid on in metres like cut stone (cutStone.ts): grain, knots and nails keep their size on a peg and on a five metre post.
// public/surfaces/wood.webp holds four pictures from the owner's sheet: a rough-hewn log, six sawn boards side by side, weathered timber and the end of a log. scripts/make-surfaces.py makes them.
// charred.webp holds the same four burnt, line for line, so fire turns one into the other where it stands: see vA.y in material.ts.
import * as THREE from 'three';
import { hash } from '../../sim/math.ts';
import { swap } from './field.ts';
import { Sheets, sheet } from './sheet.ts';

export const wood = { woodColor: { value: null as THREE.DataArrayTexture | null }, woodRelief: { value: null as THREE.DataArrayTexture | null }, woodCharred: { value: null as THREE.DataArrayTexture | null }, woodReady: { value: false } };
const sound = new Sheets(async () => {
  const [color, relief] = await Promise.all([sheet('/surfaces/wood.webp', 4, 1024, true), sheet('/surfaces/wood-relief.webp', 4, 1024)]);
  const old = swap([wood.woodColor, color], [wood.woodRelief, relief]); wood.woodReady.value = true; return old;
}), burnt = new Sheets(async () => swap([wood.woodCharred, await sheet('/surfaces/charred.webp', 4, 512, true)]));
/** Never fails: without its maps wood is drawn in one plain colour. */
export const loadWood = () => sound.load().catch(error => console.warn('Using plain wood', error));
/** Until this is there, burnt wood is simply black. */
export const loadCharred = () => burnt.load().catch(error => console.warn('Burnt wood stays black', error));

/** What a corner belongs to, in the first channel of aWood. The second is the place of its board across the grain, in the unit piece, the third tells the boards of a piece apart. */
export const KIND = { log: 0, board: 1, grey: 2, pole: 3, fitting: 4, /** the weathered face of a broken end, and what was inside until now: tornBoard.ts */ skin: 5, torn: 6 } as const;
/** A broken end is told through the pen's bite how far from the middle of its timber it stands, so that the grain runs on from one to the other. */
export const placed = (metres: number) => -300 + metres * 10;
/** Boards that run along the longer side of whatever box they are stretched to have this much added to the third channel. */
export const FREE = 100;
/** And rails, which lie across the upright boards of a shield. */
const RAIL = 50;
const SURFACE = { wood: 1, iron: 3, rope: 6 };
type P3 = readonly [number, number, number];

/** Collects parts of a piece that is one by one by one. `off` is in metres and does not stretch with the piece. */
class Joinery {
  private pos: number[] = []; private nor: number[] = []; private off: number[] = []; private what: number[] = []; private surf: number[] = []; private col: number[] = []; private index: number[] = [];
  private corner(p: P3, n: P3, o: P3, w: P3, grain: number, surface: number, color: THREE.Color) { this.pos.push(...p); this.nor.push(...n); this.off.push(...o); this.what.push(...w); this.surf.push(surface, grain, 0, 0); this.col.push(color.r, color.g, color.b); return this.pos.length / 3 - 1; }
  private quad(a: number, b: number, c: number, d: number) { this.index.push(a, b, c, a, c, d); }
  /** A box with rounded edges: `half` stretches with the piece, `metres` does not. */
  box(at: P3, half: P3, o: { metres?: P3; shift?: P3; grain?: number; what?: P3; color?: string; iron?: boolean; round?: number } = {}) {
    const m = o.metres ?? [0, 0, 0], s = o.shift ?? [0, 0, 0], round = o.round ?? .01, c = new THREE.Color(o.color ?? '#ffffff'), w: P3 = o.what ?? [KIND.fitting, 0, 0];
    for (let k = 0; k < 3; k++) for (const side of [-1, 1]) {
      const u = (k + 1) % 3, v = (k + 2) % 3, ids: number[] = [];
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const e = [0, 0, 0], n = [0, 0, 0]; e[k] = side; e[u] = i < 2 ? -1 : 1; e[v] = j < 2 ? -1 : 1;
        n[k] = side; if (i % 3 === 0) n[u] = e[u]; if (j % 3 === 0) n[v] = e[v];
        const l = Math.hypot(...n), N = n.map(x => x / l) as unknown as P3;
        ids.push(this.corner(e.map((x, a) => at[a] + x * half[a]) as unknown as P3, N, e.map((x, a) => s[a] + x * m[a] + round * (N[a] - x)) as unknown as P3, w, o.grain ?? 0, o.iron ? SURFACE.iron : SURFACE.wood, c));
      }
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const a = j * 4 + i, q = [ids[a], ids[a + 1], ids[a + 5], ids[a + 4]]; if (side < 0) q.reverse(); this.quad(q[0], q[1], q[2], q[3]); }
    }
    return this;
  }
  /** Something round about an axis. `rows`: place along it, radius as part of the piece, then metres along and outward. */
  round(axis: number, at: P3, sides: number, rows: P3[], metres: number[], w: P3, o: { color?: string; wobble?: (i: number, r: number) => number; rope?: boolean; caps?: boolean } = {}) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3, c = new THREE.Color(o.color ?? '#ffffff'), surface = o.rope ? SURFACE.rope : SURFACE.wood;
    const put = (i: number, r: number, k: number, up: number) => {
      const a = i / sides * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), wob = o.wobble?.(i % sides, r) ?? 1, p = [...at] as number[], n = [0, 0, 0], f = [0, 0, 0];
      p[axis] += rows[r][0]; p[u] += x * rows[r][1] * wob * k; p[v] += y * rows[r][1] * wob * k; f[axis] = rows[r][2]; f[u] = x * metres[r] * k; f[v] = y * metres[r] * k;
      n[axis] = up; n[u] = x * (1 - Math.abs(up)); n[v] = y * (1 - Math.abs(up)); const l = Math.hypot(...n);
      return this.corner(p as unknown as P3, n.map(q => q / l) as unknown as P3, f as unknown as P3, w, axis, surface, c);
    };
    const last = rows.length - 1, lines = rows.map((_, r) => Array.from({ length: sides + 1 }, (_, i) => put(i, r, 1, o.caps === false ? 0 : r === 0 ? -.45 : r === last ? .45 : 0)));
    for (let r = 0; r < last; r++) for (let i = 0; i < sides; i++) this.quad(lines[r][i], lines[r][i + 1], lines[r + 1][i + 1], lines[r + 1][i]);
    if (o.caps !== false) for (const r of [0, last]) {
      const up = r ? 1 : -1, rim = Array.from({ length: sides + 1 }, (_, i) => put(i, r, 1, up)), mid = put(0, r, 0, up);
      for (let i = 0; i < sides; i++) this.index.push(...(r ? [rim[i], rim[i + 1], mid] : [rim[i + 1], rim[i], mid]));
    }
    return this;
  }
  done() {
    const g = new THREE.BufferGeometry(), put = (k: string, a: number[], n: number) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n));
    put('position', this.pos, 3); put('normal', this.nor, 3); put('aOff', this.off, 3); put('aWood', this.what, 3); put('aS', this.surf, 4); put('aCol', this.col, 3); put('uv', this.pos.flatMap((_, i) => i % 3 ? [] : [0, 0]), 2);
    g.setIndex(this.index); g.addGroup(0, this.index.length, 0); return g;
  }
}

const IRON = '#3c444b';
/** Radius and height of one, standing on end. Hewn, so no quite round section, and never outside the round body that the battle knows. */
const logShape = () => new Joinery().round(1, [0, 0, 0], 16, [[-.5, .965, 0], [-.5, 1, .018], [-.24, 1, 0], [.03, 1, 0], [.27, 1, 0], [.5, 1, -.018], [.5, .965, 0]], [-.008, 0, 0, 0, 0, 0, -.008], [KIND.log, 0, 0],
  { wobble: (i, r) => i % 4 ? 1 - .065 * hash(i * 3 + 1, Math.min(5, Math.max(1, r)) * 7) : 1 }).done();
/** Boards along x. */
const deckShape = (n: number) => {
  const g = new Joinery();
  for (let i = 0; i < n; i++) {
    const z = (i + .5) / n - .5, short = (k: number) => n > 1 ? .03 * hash(i, k) : 0, a = short(4), b = short(9);
    g.box([0, 0, z], [.5, .5, .5 / n], { metres: [-(a + b) / 2, 0, n > 1 ? -.003 : 0], shift: [(a - b) / 2, n > 1 ? -.004 * hash(i, 2) : 0, 0], what: [KIND.board, z, i + (n > 1 ? 0 : FREE)], round: n > 1 ? .009 : .006 });
    if (n > 1) for (const s of [-1, 1]) for (const k of [-1, 1]) g.box([s * .5, .5, z + k * .22 / n], [0, 0, 0], { metres: [.011, .004, .011], shift: [-s * (.15 + .02 * hash(i, k + s * 3)), 0, .012 * (hash(i * 5 + k, s) - .5)], iron: true, color: IRON, round: .003 });
  }
  return g.done();
};
/** Cover for a wall walk: weathered uprights on two rails. The enemy is on the side of +z. */
const shieldShape = () => {
  const g = new Joinery();
  for (let i = 0; i < 4; i++) { const x = (i + .5) / 4 - .5, low = .05 * hash(i, 6); g.box([x, 0, .02], [.125, .5, .48], { metres: [-.003, -low / 2, 0], shift: [0, -low / 2, -.012 * hash(i, 8)], grain: 1, what: [KIND.grey, x, i], round: .012 }); }
  for (const y of [-.31, .31]) {
    g.box([0, y, -.4], [.49, .07, .1], { metres: [0, 0, .012], grain: 0, what: [KIND.board, y, RAIL + y], round: .01, color: '#b9a48c' });
    for (let i = 0; i < 4; i++) g.box([(i + .5) / 4 - .5, y, .5], [0, 0, 0], { metres: [.017, .017, .006], iron: true, color: IRON, round: .005 });
  }
  return g.done();
};
const RUNGS = 13;
/** Two rails and rungs through them, lashed. Only the spacing changes with the length. */
const ladderShape = () => {
  const g = new Joinery(), thin = (x: number) => [x, 0, 0] as P3;
  for (const s of [-1, 1]) g.round(1, [s * .24, 0, 0], 9, [[-.5, 0, 0], [-.5, 0, .008], [.5, 0, -.008], [.5, 0, 0]], [.034, .041, .036, .029], [KIND.pole, 0, s]);
  for (let i = 0; i < RUNGS; i++) {
    const y = (i + .5) / RUNGS - .5; g.round(0, [0, y, 0], 7, [thin(-.285), thin(.285)], [.022, .022], [KIND.pole, 0, i + 3]);
    for (const s of [-1, 1]) for (const k of [-1, 0, 1]) g.round(1, [s * .24, y, 0], 8, [[0, 0, k * .016 - .007], [0, 0, k * .016], [0, 0, k * .016 + .007]], [.042, .048, .042], [KIND.fitting, 0, 0], { rope: true, color: '#b39a6a', caps: false });
  }
  return g.done();
};
/** The models of field-kit.glb that these take the place of, and the two that had none. */
export const TIMBER: Record<string, () => THREE.BufferGeometry> = {
  body_post: logShape, body_beam: logShape, body_brace: logShape, body_roller: logShape, body_log: logShape, body_deck: () => deckShape(4), body_slab: () => deckShape(1), body_merlon: shieldShape, body_ladder: ladderShape,
};

export const WOOD_VERT_HEAD = /* glsl */ `
attribute vec3 aWood;
varying vec3 vAx, vAy, vRel, vWood; varying float vThick;
`;
/** Goes in ahead of everything that reads the normal. The normals are those of the real piece, at any size. */
export const WOOD_NORMAL = /* glsl */ `
vec3 woodSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
objectNormal *= woodSize;
vAx = normalize(normalMatrix * instanceMatrix[0].xyz); vAy = normalize(normalMatrix * instanceMatrix[1].xyz);
vWood = vec3(aWood.x, aS.y, aWood.z); vThick = woodSize.x; vRel = position * woodSize + aOff;
if (aWood.x > 4.5) { vRel.x += (iB.z + 300.) * .1; vRel.z -= aWood.y; }
else if (aWood.x == 1. && abs(aWood.z - ${RAIL}.) < 1.) vRel.y -= aWood.y * woodSize.y;
else if (aWood.x == 1.) {
  // along the longer side, where a board is put to some other use
  float turned = aWood.z >= ${FREE}. ? 1.2 : 2.5;
  if (aS.y == 0. && woodSize.z > turned * max(woodSize.x, woodSize.y)) vWood.y = 2.;
  else if (aS.y == 0. && woodSize.y > turned * max(woodSize.x, woodSize.z)) vWood.y = 1.;
  else vRel.z -= aWood.y * woodSize.z;
  vThick = vWood.y == 0. ? woodSize.y : woodSize.x;
} else if (aWood.x == 2.) vRel.x -= aWood.y * woodSize.x;
else if (aWood.x == 3.) vRel = aOff + (aS.y == 1. ? vec3(0., position.y * woodSize.y, 0.) : vec3(position.x * woodSize.x, 0., 0.));
`;
export const WOOD_HEAD = /* glsl */ `
uniform highp sampler2DArray woodColor, woodRelief, woodCharred; uniform bool woodReady;
varying vec3 vAx, vAy, vRel, vWood; varying float vThick; vec3 woodLean, woodCoal; float woodRough;
`;
// The pictures are 2 m long, the log 1.7 m. Across, a log takes a whole number of them, so that they close behind it.
export const WOOD_COLOR = /* glsl */ `
woodLean = vec3(0.); woodRough = .9; woodCoal = vec3(-1.);
if (vS.x > .5 && vS.x < 1.5) {
  int grain = int(vWood.y + .5), kind = int(vWood.x + .5); bool torn = kind == 6; if (kind == 5) kind = 1;
  vec3 n = normalize(vLN), an = abs(n), color = vec3(.27, .17, .1);
  vec2 own = fract(vec2(vA.z * 57.19 + vWood.z * .377, vA.z * 83.71 + vWood.z * .619));
  vec3 dx = dFdx(vRel), dy = dFdy(vRel);
  bool end = an[grain] > .75;
  vec3 at = vec3(0.); vec2 gx = vec2(0.), gy = vec2(0.); vec3 across = vec3(0.), along = vec3(0.); along[grain] = 1.;
  if (torn) { // split along the grain: one clean strip of a board, and no weather on it yet
    int a = (grain + 1) % 3, b = (grain + 2) % 3, u = an[a] > an[b] ? b : a; end = false; vec2 per = vec2(.55, .5);
    at = vec3(vec2(vRel[u], vRel[grain]) * per + vec2(vWood.z * .381, vWood.z * .617), 1.);
    gx = vec2(dx[u], dx[grain]) * per; gy = vec2(dy[u], dy[grain]) * per; across[u] = 1.;
  } else if (kind == 0 || kind == 3) {
    int u = (grain + 1) % 3, v = (grain + 2) % 3;
    vec2 q = vec2(vRel[u], vRel[v]), qx = vec2(dx[u], dx[v]), qy = vec2(dy[u], dy[v]);
    if (end) {
      float a = own.x * 6.283, r = (kind == 0 ? .485 / vThick : 5.); mat2 turn = mat2(cos(a), sin(a), -sin(a), cos(a)) * r;
      at = vec3(.5 + turn * q, 3.); gx = turn * qx; gy = turn * qy;
    } else {
      float r2 = max(1e-5, dot(q, q)), turns = kind == 0 ? max(1., floor(6.283 * vThick / .6 + .5)) / 6.283 : .058;
      float side = own.y > .5 ? 1. : -1.; vec2 per = vec2(turns, side / (kind == 0 ? 1.7 : 2.));
      at = vec3(vec2(atan(q.y, q.x), vRel[grain]) * per + own, kind == 0 ? 0. : 1.);
      if (kind == 3) at.x = (atan(q.y, q.x) / 6.283 * .9 + .5 + floor(own.x * 6.)) / 6.;
      gx = vec2((q.x * qx.y - q.y * qx.x) / r2, dx[grain]) * per; gy = vec2((q.x * qy.y - q.y * qy.x) / r2, dy[grain]) * per;
      across[u] = -q.y / sqrt(r2); across[v] = q.x / sqrt(r2); along *= side;
    }
  } else {
    int face = an.x > an.y ? (an.x > an.z ? 0 : 2) : (an.y > an.z ? 1 : 2);
    if (face == grain) { // sawn off: some part of the rings of a much thicker log
      int u = (grain + 1) % 3, v = (grain + 2) % 3; end = true;
      // a thick one takes in the heart, and never more than the one log it was sawn from
      float big = smoothstep(.35, .8, vThick), per = mix(1.05, min(1.05, .84 / max(vThick, .1)), big);
      vec2 off = vec2(.5 + .16 * (own.x - .5), mix(.22 + .1 * own.y, .5, big)); if (grain == 0) off = off.yx;
      at = vec3(off + vec2(vRel[u], vRel[v]) * per, 3.);
      gx = vec2(dx[u], dx[v]) * per; gy = vec2(dy[u], dy[v]) * per;
    } else {
      int u = 3 - face - grain; float side = own.y > .5 ? 1. : -1.;
      vec2 per = kind == 1 ? vec2(1. / (6. * .235), side * .5) : vec2(1.6, side * .5);
      at = vec3(vec2(vRel[u], vRel[grain]) * per + vec2(kind == 1 ? (floor(own.x * 6.) + .5) / 6. : own.x, own.y * 7.3 + float(face) * .37), kind == 1 ? 1. : 2.);
      gx = vec2(dx[u], dx[grain]) * per; gy = vec2(dy[u], dy[grain]) * per; across[u] = 1.; along *= side;
    }
  }
  if (woodReady) {
    color = textureGrad(woodColor, at, gx, gy).rgb; vec3 r = textureGrad(woodRelief, at, gx, gy).rgb; r.xy = r.xy * 2. - 1.;
    if (end) { vec3 e = vec3(1.); e[grain] = 0.; woodLean = vec3(r.x, r.y, r.x) * e * .4; } else woodLean = across * r.x - along * r.y;
    woodRough = .98 - .2 * r.z;
    if (vA.y > .001) {
      // charcoal is black in its cracks and grey where ash clings to the ridges; what bark the picture has left goes black too
      vec3 k = textureGrad(woodCharred, at, gx, gy).rgb; float v = dot(k, vec3(.3, .59, .11));
      woodCoal = mix(k, vec3(v) * vec3(1.04, 1., .96), .65) * mix(.12, 1.15, smoothstep(.006, .05, v)) * mix(.35, 1., r.z);
      woodLean *= 1. + .7 * smoothstep(.3, .9, vA.y);
    }
  }
  if (torn) {
    float v = woodReady ? dot(color, vec3(.3, .59, .11)) : .2;
    // fibres, finer than the picture has them
    vec2 fibre = vec2(vRel[(grain + 1) % 3], vRel[(grain + 2) % 3]);
    float fine = texture(uN, vec3(fibre * 5.5, vRel[grain] * .22) + vWood.z * .13).r, thread = texture(uN, vec3(fibre * 16., vRel[grain] * .5) + vWood.z * .29).r;
    color = mix(vec3(.33, .165, .06), vec3(.70, .44, .20), clamp(smoothstep(.05, .3, v) * .6 + (fine - .5) * .9 + .22, 0., 1.)) * (.8 + .4 * thread); woodRough = .95;
  }
  if (end && kind == 0) { float rim = length(vRel - along * vRel[grain]) / vThick; color *= 1.12 - .45 * smoothstep(.86, 1., rim); }
  if (end && kind == 2) color = mix(color, vec3(dot(color, vec3(.3, .59, .11))) * vec3(1.05, 1., .93), .75);
  // no two trees and no two boards are quite the same colour, and those that lie in the yard for long go darker
  vec2 tone = fract(own * vec2(7.31, 3.77) + .13);
  diffuseColor.rgb *= color * (.8 + .36 * tone.x) * mix(vec3(1.05, 1., .92), vec3(.96, 1., 1.06), tone.y);
}
`;
export const WOOD_LEAN = /* glsl */ `
normal = normalize(normal + (vAx * woodLean.x + vAy * woodLean.y + cross(vAx, vAy) * woodLean.z) * .8);
`;
