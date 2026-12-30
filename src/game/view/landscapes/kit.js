// The pieces that Rook Keep, The Eyrie and Harl's Ford are made of: ground, running water, cut stone, rock, plants
// and birds. One unit is one grown person's height, as everywhere in the yard. Nothing here takes part in the battle.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { woodland } from '../../campaign/woodland.ts';
import { Batch, pen } from '../batch.ts';
import { tiles } from '../cull.ts';
import { pitted } from '../pitfall.ts';

const { sin, cos, abs, min, max, PI, hypot, floor } = Math;
export const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = (a, b, t) => a + (b - a) * t;
export const hash = (x, z = 0) => {
  const s = sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - floor(s);
};
export function noise(x, z) {
  const i = floor(x),
    j = floor(z),
    u = smooth(0, 1, x - i),
    v = smooth(0, 1, z - j);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v) * 2 - 1;
}
export const fbm = (x, z, n = 4) => {
  let s = 0,
    a = 0.5;
  for (let i = 0; i < n; i++) {
    s += a * noise(x, z);
    x = x * 2.03 + 17;
    z = z * 2.03 - 9;
    a *= 0.5;
  }
  return s;
};
export const ridge = (x, z, n = 5) => {
  let s = 0,
    a = 0.5;
  for (let i = 0; i < n; i++) {
    s += a * (1 - abs(noise(x, z))) ** 2;
    x = x * 2.07 + 31;
    z = z * 2.07 + 5;
    a *= 0.5;
  }
  return s;
};
/** Level ground along the cart road, as far as the carts can be seen. */
export const roadbed = (x, z) => inside(x, z, -28, 28, -9.9, -7.6, 2.2);
/** 1 inside the rectangle, falling to 0 over `soft` outside it. */
export const inside = (x, z, x0, x1, z0, z1, soft = 1) => {
  const d = hypot(max(x0 - x, 0, x - x1), max(z0 - z, 0, z - z1));
  return 1 - smooth(0, soft, d);
};
export function rng(seed) {
  let k = seed;
  return () => hash(++k, seed * 3.7);
}

/** Turns the brightness of a surface into small bumps, so a photograph catches the light. Needs a float called bumpy. */
const BUMP = `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
  float near = smoothstep(46., 12., vViewPosition.z); vec3 grad = sign(det) * (dFdx(bumpy) * r1 + dFdy(bumpy) * r2) * near;
  normal = normalize(abs(det) * normal - grad); }`;
/** Bare rock drawn from three sides, so tall faces do not stretch. */
export function rockface(material, maps, { snow = 0, moss = 0, color = '#a9a7a0' } = {}) {
  material.map = null;
  material.color.set(color);
  material.onBeforeCompile = (s) => {
    s.uniforms.tRock = { value: maps.rock };
    s.uniforms.tGrass = { value: maps.grass };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vUp;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vAt = (modelMatrix * instanceMatrix * vec4(position,1.)).xyz; vUp = normalize(mat3(modelMatrix) * inverse(transpose(mat3(instanceMatrix))) * normal);
      #else
        vAt = (modelMatrix * vec4(position,1.)).xyz; vUp = normalize(mat3(modelMatrix) * normal);
      #endif`,
    );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      varying vec3 vAt, vUp; uniform sampler2D tRock, tGrass;
      vec3 tri(sampler2D t, vec3 p, vec3 n, float k){ vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; return texture2D(t,p.zy*k).rgb*w.x+texture2D(t,p.xz*k).rgb*w.y+texture2D(t,p.xy*k).rgb*w.z; }`,
      )
      .replace(
        '#include <map_fragment>',
        `vec3 up = normalize(vUp); vec3 rk = tri(tRock, vAt, up, .21) * (.42 + 1.3*tri(tRock, vAt+3., up, .74).g) * 1.7;
        rk *= .8 + .34*sin(vAt.y*5.2 + 2.6*tri(tRock, vAt, up, .05).r*4.);
        float m = ${moss.toFixed(2)} * smoothstep(.45,.85, up.y + (rk.g-.4)*.5); rk = mix(rk, texture2D(tGrass, vAt.xz*.3).rgb*vec3(.95,1.08,.5), m);
        float w = ${snow.toFixed(2)} * smoothstep(.45,.8, up.y + (rk.g-.4)*.35); rk = mix(rk, vec3(1.02,1.1,1.2), w);
        diffuseColor.rgb *= rk; float bumpy = dot(rk, vec3(.34)) * .08 * (1.-.7*w);`,
      )
      .replace('#include <normal_fragment_maps>', BUMP);
  };
  material.customProgramCacheKey = () => 'rockface' + snow + moss;
  return material;
}

// ---------------------------------------------------------------- ground
const REACH = 95;
function warp(u) {
  const s = Math.sign(u),
    a = abs(u);
  return s * (a < 0.62 ? (a / 0.62) * 21 : 21 + ((a - 0.62) / 0.38) ** 2.1 * (REACH - 21));
}
export function ground(kit, { height, paint, grass = '#7f8f4c', grass2 = '#a39a58', mud = '#a38a6c', rock = '#a9a49a', snow = 0, detail = 250 }) {
  const { maps } = kit,
    n = kit.high ? detail : Math.round(detail * 0.7),
    pos = [],
    mix = [],
    shade = [],
    index = [];
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const x = warp((i / n) * 2 - 1),
        z = warp((j / n) * 2 - 1);
      pos.push(x, height(x, z), z);
      const p = paint(x, z);
      mix.push(p.mud ?? 0, p.rock ?? 0, p.gravel ?? 0, p.bare ?? 0);
      shade.push(p.dark ?? 0);
      if (i && j) {
        const k = pos.length / 3 - 1;
        index.push(k - n - 2, k - 1, k, k - n - 2, k, k - n - 1);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('mixing', new T.Float32BufferAttribute(mix, 4));
  g.setAttribute('wet', new T.Float32BufferAttribute(shade, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  const m = new T.MeshStandardMaterial({ roughness: 0.95 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      tGrass: { value: maps.grass },
      tTurf: { value: maps.turf },
      tMud: { value: maps.mud },
      tRock: { value: maps.rock },
      tGravel: { value: maps.gravel },
      cGrass: { value: new T.Color(grass) },
      cGrass2: { value: new T.Color(grass2) },
      cMud: { value: new T.Color(mud) },
      cRock: { value: new T.Color(rock) },
      uSnow: { value: snow },
    });
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 mixing; attribute float wet; varying vec4 vMix; varying float vWet; varying vec3 vAt; varying vec3 vUp;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMix = mixing; vWet = wet; vAt = position; vUp = normal;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      varying vec4 vMix; varying float vWet; varying vec3 vAt; varying vec3 vUp;
      uniform sampler2D tGrass, tTurf, tMud, tRock, tGravel; uniform vec3 cGrass, cGrass2, cMud, cRock; uniform float uSnow;
      float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }
      vec3 tri(sampler2D t, vec3 p, vec3 n, float k){ vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; return texture2D(t,p.zy*k).rgb*w.x+texture2D(t,p.xz*k).rgb*w.y+texture2D(t,p.xy*k).rgb*w.z; }`,
      )
      .replace(
        '#include <map_fragment>',
        `
      vec3 up = normalize(vUp); vec2 q = vAt.xz;
      float big = ns(q*.11)*.6+ns(q*.37)*.4, small = ns(q*2.7)*.5+ns(q*7.1)*.5;
      float blades = texture2D(tTurf, q*.31).r*.6 + texture2D(tTurf, q.yx*.13+.3).r*.4;
      vec3 g = texture2D(tGrass, q*.41).rgb * 1.5;
      g = g * mix(cGrass, cGrass2, smoothstep(.35,.75,big)) * (.62 + 1.5*blades);
      vec3 rk = tri(tRock, vAt, up, .17); rk = mix(rk, tri(tRock, vAt+7., up, .047), .38); rk = mix(rk, rk * (.45 + 1.25*tri(tRock, vAt*1.0+3., up, .63).g), .75) * cRock * 1.6;
      rk *= .74 + .5*ns(vec2(vAt.y*2.6 + big*2., big*3.));
      vec3 md = texture2D(tMud, q*.36).rgb * cMud * 1.5; md *= .8 + .35*small;
      vec3 gr = texture2D(tGravel, q*.45).rgb * vec3(1.05,1.,.92) * 1.15;
      float edge = (small-.5)*.55 + (blades-.3)*.5;
      float kr = clamp(max(vMix.y, smoothstep(.8,.62,up.y + (small-.5)*.12)),0.,1.);
      vec3 c = mix(g, md, smoothstep(.32,.68, vMix.x - edge*.7));
      c = mix(c, gr, smoothstep(.35,.65, vMix.z - edge*.5));
      c = mix(c, rk, smoothstep(.3,.7, kr + edge*.25));
      float white = uSnow * smoothstep(.52,.78, up.y + (small-.5)*.22 + (big-.5)*.1) * (1.-smoothstep(.25,.8, vMix.w + edge*.6));
      c = mix(c, vec3(.80,.86,.94)*(.9+.12*small), white);
      c *= 1. - .55*vWet;
      diffuseColor.rgb *= c; float bumpy = dot(c, vec3(.34)) * mix(.16, .5, smoothstep(.3,.7,kr)) * (1. - .6*white);`,
      )
      .replace('#include <normal_fragment_maps>', BUMP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.96, .38, vWet) - .14*white;');
  };
  m.customProgramCacheKey = () => 'ground';
  pitted(m);
  // Four parts each way, with as many triangles in each.
  const part = (k) => Math.floor((k * 4) / n);
  const land = tiles(g, (v) => part(v % (n + 1)) * 4 + part(Math.floor(v / (n + 1))), m);
  g.dispose();
  return land;
}
/** Running water. `spans` go along the river, each from the near bank to the far one. `rise` lifts the middle of a span. */
export function river(spans, { color = '#22383d', flow = [0.02, 0], opacity = 0.86, rough = 0.1 } = {}) {
  const pos = [],
    thin = [],
    index = [],
    across = 8;
  spans.forEach(({ x, z0, z1, y, rise = 0, shallow = 0 }, i) => {
    for (let k = 0; k <= across; k++) {
      const v = (k / across) * 2 - 1,
        n = pos.length / 3;
      pos.push(x, y + rise * (1 - v * v), lerp(z0, z1, k / across));
      thin.push(shallow);
      if (i && k) index.push(n - across - 2, n, n - 1, n - across - 2, n - across - 1, n);
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('thin', new T.Float32BufferAttribute(thin, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  const u = { t: { value: 0 }, go: { value: new T.Vector2(...flow) } };
  const m = new T.MeshStandardMaterial({ color, roughness: rough, metalness: 0.05, transparent: true, opacity, envMapIntensity: 1.5 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float thin; varying vec3 vAt; varying float vThin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vThin = thin;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= mix(.62, 1.5, vThin); diffuseColor.a *= mix(1.12, .5, vThin);')
      .replace(
        '#include <common>',
        `#include <common>
      varying vec3 vAt; varying float vThin; uniform float t; uniform vec2 go;
      float wh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float wn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(wh(i),wh(i+vec2(1,0)),f.x),mix(wh(i+vec2(0,1)),wh(i+vec2(1,1)),f.x),f.y); }
      float waves(vec2 p){ p.y*=1.5; return wn(p*1.6+go*t*26.)*.5 + wn(p.yx*3.7-go.yx*t*22.+t*.25)*.28 + wn(p*8.3+go*t*60.-t*.3)*.13; }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{ vec2 q = vAt.xz; float e = .05, c0 = waves(q); vec2 d = vec2(waves(q+vec2(e,0.))-c0, waves(q+vec2(0.,e))-c0)/e;
        d *= .15 * smoothstep(60., 8., vViewPosition.z); normal = normalize((viewMatrix * vec4(normalize(vec3(-d.x, 1., -d.y)), 0.)).xyz); }`,
      );
  };
  m.customProgramCacheKey = () => 'place-river';
  const mesh = new T.Mesh(g, m);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  mesh.userData.tick = (t) => (u.t.value = t % 1000);
  return mesh;
}

// ---------------------------------------------------------------- stone
export class Masonry {
  constructor() {
    this.stone = [];
    this.dark = [];
    this.wood = [];
  }
  box(x0, x1, y0, y1, z0, z1, into = this.stone, taper = 0) {
    const g = new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0, 1, 1, 1).toNonIndexed();
    const p = g.attributes.position,
      n = g.attributes.normal,
      uv = [],
      tone = [],
      k = 0.42,
      c = 0.86 + 0.26 * hash(x0 * 3.1 + y0, z0 * 5.3 + x1);
    for (let i = 0; i < p.count; i++) {
      if (taper && p.getY(i) > 0) {
        p.setX(i, p.getX(i) * (1 - taper));
        p.setZ(i, p.getZ(i) * (1 - taper));
      }
      const X = p.getX(i) + (x0 + x1) / 2,
        Y = p.getY(i) + (y0 + y1) / 2,
        Z = p.getZ(i) + (z0 + z1) / 2;
      p.setXYZ(i, X, Y, Z);
      const ax = abs(n.getX(i)),
        ay = abs(n.getY(i));
      uv.push((ax > 0.5 ? Z : X) * k, (ay > 0.5 ? Z : Y) * k);
      const grime = into === this.stone ? 0.62 + 0.38 * smooth(-0.2, 1.3, Y) : 1;
      tone.push(c * grime, c * grime, c * grime * 0.99);
    }
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(tone, 3));
    if (taper) g.computeVertexNormals();
    into.push(g);
    return this;
  }
  /** A turned or leaning piece: the same box, moved by a matrix. */
  put(w, h, d, matrix, into = this.stone) {
    const mark = into.length;
    this.box(-w / 2, w / 2, -h / 2, h / 2, -d / 2, d / 2, into);
    into[mark].applyMatrix4(matrix);
    return this;
  }
  beam(a, b, r = 0.08, into = this.wood) {
    const A = new T.Vector3(...a),
      B = new T.Vector3(...b),
      dir = B.clone().sub(A),
      len = dir.length();
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
    return this.put(r * 2, len, r * 2, new T.Matrix4().compose(A.lerp(B, 0.5), q, new T.Vector3(1, 1, 1)), into);
  }
  /** Teeth along the front edge, with a walk behind them. */
  teeth(x0, x1, y, z, along = 'x', depth = 0.26, tall = 0.42) {
    const len = x1 - x0,
      n = max(1, Math.round((len + 0.32) / 0.82)),
      w = 0.5,
      gap = n > 1 ? (len - n * w) / (n - 1) : 0;
    for (let i = 0; i < n; i++) {
      const a = x0 + i * (w + gap) + (n === 1 ? (len - w) / 2 : 0),
        h = tall * (0.94 + 0.12 * hash(i, x0 + z));
      if (along === 'x')
        this.box(a, a + w, y, y + h, z - depth / 2, z + depth / 2).box(
          a - 0.03,
          a + w + 0.03,
          y + h,
          y + h + 0.06,
          z - depth / 2 - 0.03,
          z + depth / 2 + 0.03,
        );
      else
        this.box(z - depth / 2, z + depth / 2, y, y + h, a, a + w).box(
          z - depth / 2 - 0.03,
          z + depth / 2 + 0.03,
          y + h,
          y + h + 0.06,
          a - 0.03,
          a + w + 0.03,
        );
    }
    return this;
  }
  /** Dressed corner stones, long and short in turn. */
  quoins(x0, x1, y0, y1, z0, z1) {
    const c = 0.3;
    let i = 0;
    for (let y = y0; y < y1 - 0.05; y += c, i++)
      for (const X of [x0, x1])
        for (const Z of [z0, z1]) {
          const l = i % 2 ? 0.42 : 0.24,
            s = i % 2 ? 0.24 : 0.42,
            e = 0.035;
          this.box(
            X === x0 ? X - e : X - l,
            X === x0 ? X + l : X + e,
            y + 0.012,
            min(y1, y + c - 0.012),
            Z === z0 ? Z - e : Z - s,
            Z === z0 ? Z + s : Z + e,
          );
        }
    return this;
  }
  slit(x, y, z, side = 1) {
    return this.box(x - 0.055, x + 0.055, y, y + 0.62, z - 0.02, z + 0.02 + side * 0.012, this.dark).box(
      x - 0.16,
      x + 0.16,
      y - 0.09,
      y,
      z - 0.05,
      z + 0.05,
    );
  }
  mesh(kit, { stone = '#c3beb2', snow = false } = {}) {
    const group = new T.Group();
    for (const [list, name] of [
      [this.stone, 'wall'],
      [this.wood, 'wood'],
      [this.dark, 'dark'],
    ]) {
      if (!list.length) continue;
      const m = new T.Mesh(mergeGeometries(list), kit.finish(name, name === 'wall' ? stone : '', snow));
      for (const g of list) g.dispose();
      m.castShadow = m.receiveShadow = true;
      group.add(m);
    }
    return group;
  }
}
/** Snow lies on whatever faces up. */
export function snowy(material, much = 1) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (s, r) => {
    before?.call(material, s, r);
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      { float up = inverseTransformDirection(normal, viewMatrix).y; float f = dot(diffuseColor.rgb, vec3(.33));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80,.86,.94), ${much.toFixed(2)}*smoothstep(.42,.8, up + (f-.3)*.3)); }`,
    );
  };
  material.customProgramCacheKey = () => 'snowy' + much + material.type + !!material.map;
  return material;
}
/** The same cut stone for walls that the battle can break: the picture is laid by where a stone sits in the wall. */
export function cladding(maps, color = '#b9b8b2') {
  const m = new T.MeshStandardMaterial({ color, roughness: 0.95 });
  m.onBeforeCompile = (s) => {
    s.uniforms.tWall = { value: maps.wall };
    s.uniforms.tWallN = { value: maps['wall-n'] };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 iCol; varying vec3 vAt, vUp, vTone;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
        vAt = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz; vTone = iCol;
        vUp = normalize(mat3(instanceMatrix) * (normal / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz))));`,
    );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt, vUp, vTone; uniform sampler2D tWall, tWallN;')
      .replace(
        '#include <map_fragment>',
        `vec3 side = pow(abs(normalize(vUp)), vec3(6.)); side /= side.x + side.y + side.z;
        vec3 face = texture2D(tWall, vAt.zy * .42).rgb * side.x + texture2D(tWall, vAt.xz * .42).rgb * side.y + texture2D(tWall, vAt.xy * .42).rgb * side.z;
        float tone = dot(vTone, vec3(.333)); face *= mix(1., clamp(tone * 1.6, .45, 1.15), .55) * (.62 + .38 * smoothstep(-.2, 1.3, vAt.y));
        diffuseColor.rgb *= face;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{ vec2 nx = texture2D(tWallN, vAt.zy * .42).xy * 2. - 1., ny = texture2D(tWallN, vAt.xz * .42).xy * 2. - 1., nz = texture2D(tWallN, vAt.xy * .42).xy * 2. - 1.;
        vec3 lean = vec3(0., nx.y, nx.x) * side.x + vec3(ny.x, 0., ny.y) * side.y + vec3(nz.x, nz.y, 0.) * side.z;
        normal = normalize(normal + (viewMatrix * vec4(lean * 1.1, 0.)).xyz); }`,
      );
  };
  m.customProgramCacheKey = () => 'place-cladding';
  return m;
}

// ---------------------------------------------------------------- models
export class Kit {
  /**
   * @param {{ maps: Record<string, T.Texture>, models: Record<string, T.Object3D>, clips: T.AnimationClip[], parts: import('../retinue.ts').Retinue, high: boolean }} from
   */
  constructor({ maps, models, clips, parts, high }) {
    Object.assign(this, { maps, models, clips, parts, high });
    /** @type {T.AnimationMixer[]} */ this.mixers = [];
    /** @type {((t: number) => void)[]} */ this.ticks = [];
    /** @type {{ dispose(): void }[]} */ this.junk = [];
    /** Burning things, for the yard's own flames and lamps. */
    this.fires = [];
    /** Flags, flown by the yard's own cloth. */
    this.flags = [];
    /** What makes way for whatever the player puts on top of it. */
    this.growth = [];
    this.finishes = new Map();
    this.stamps = new Map();
  }
  finish(name, color, snow) {
    const key = name + color + snow;
    let m = this.finishes.get(key);
    if (m) return m;
    if (name === 'wall')
      m = new T.MeshStandardMaterial({
        map: this.maps.wall,
        normalMap: this.maps['wall-n'],
        normalScale: new T.Vector2(1.2, 1.2),
        roughness: 0.95,
        color,
        vertexColors: true,
      });
    else if (name === 'wood') m = new T.MeshStandardMaterial({ map: this.maps.wood, roughness: 0.9, color: '#8a6a4b', vertexColors: true });
    else m = new T.MeshStandardMaterial({ color: '#0d0c0b', roughness: 1, vertexColors: true });
    if (snow && name !== 'dark') snowy(m);
    this.finishes.set(key, m);
    return m;
  }
  /** One of the yard's own props. All copies are drawn together when `done` is called. */
  stamp(name, x, y, z, s = 1, yaw = 0, sx = s, sy = s, sz = s) {
    this.set(
      name,
      new T.Matrix4()
        .makeRotationY(yaw)
        .scale(new T.Vector3(sx, sy, sz))
        .setPosition(x, y, z),
    );
  }
  set(name, matrix) {
    if (!this.stamps.has(name)) this.stamps.set(name, []);
    this.stamps.get(name).push(matrix);
  }
  done() {
    const group = new T.Group();
    for (const [name, at] of this.stamps) {
      const model = this.parts.get(name);
      if (!model) continue;
      const b = Batch.still(new T.BufferGeometry(), {}, at);
      b.install(model);
      this.junk.push(b);
      b.mesh.userData.shared = 'all';
      group.add(b.mesh);
    }
    this.stamps.clear();
    return group;
  }
  /** What stands or burns on a wall that can fall. It goes when the wall does. */
  hang(ward, make) {
    const { stamps, fires, flags } = this;
    Object.assign(this, { stamps: new Map(), fires: [], flags: [] });
    const m = new Masonry();
    make(m);
    ward.group.add(this.done(), m.mesh(this));
    (ward.fires ??= []).push(...this.fires);
    (ward.flags ??= []).push(...this.flags);
    fires.push(...this.fires);
    flags.push(...this.flags);
    Object.assign(this, { stamps, fires, flags });
  }
  /** Props lying about where the player may build. */
  loose(name, list) {
    const b = new Batch(new T.BufferGeometry(), { cap: list.length }),
      model = this.parts.get(name);
    if (model) b.install(model);
    this.junk.push(b);
    this.growth.push((taken) => {
      pen.reset();
      b.begin();
      for (const m of list) if (!taken(m.elements[12], m.elements[14])) b.put(m);
      b.end();
    });
    b.mesh.userData.shared = 'all';
    return b.mesh;
  }
  /** Many copies of one plain model in a single draw. `list` holds matrices. */
  many(file, list, change) {
    const root = this.models[file],
      group = new T.Group();
    root.updateMatrixWorld(true);
    root.traverse((c) => {
      if (!c.isMesh) return;
      const mesh = new T.InstancedMesh(c.geometry, change ? change(c.material.clone()) : c.material, list.length);
      mesh.userData.shared = change ? 'shape' : 'all';
      list.forEach((m, i) => mesh.setMatrixAt(i, m.clone().multiply(c.matrixWorld)));
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    });
    return group;
  }
  brazier(x, y, z, s = 1) {
    this.stamp('land_brazier', x, y, z, s);
    this.fires.push({ x, y: y + 0.95 * s, z, k: 0.5 * s, r: 0.1 * s, seed: hash(x, z) });
  }
  /** A pole with a flag. The pole goes into `m`. */
  flag(m, x, y, z, tall = 1.8, size = 0.9, raid = false) {
    m.beam([x, y, z], [x, y + tall, z], 0.028);
    this.flags.push({ p: [x, y + tall - 0.36 * size, z], size, raid });
  }
  glow(x, y, z, color = '#ff8a3a', power = 9, reach = 8) {
    const l = new T.PointLight(color, power, reach, 1.7),
      k = hash(x, z) * 9;
    l.position.set(x, y, z);
    this.ticks.push((t) => {
      l.intensity = power * (0.88 + 0.12 * sin(t * 9 + k) * sin(t * 5.3 + k * 2));
    });
    return l;
  }
  /** One of the two eagle brothers. */
  eagle(clip, x, y, z, yaw, scale, offset = 0) {
    const o = cloneSkinned(this.models.eagles),
      g = new T.Group();
    g.add(o);
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    g.scale.setScalar(scale);
    g.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.frustumCulled = false;
        c.userData.shared = 'all';
      }
    });
    const m = new T.AnimationMixer(o);
    m.clipAction(this.clips.find((c) => c.name === clip)).play();
    m.setTime(offset);
    g.userData.mixer = m;
    this.mixers.push(m);
    return g;
  }
  /** The eagle as a carving: the same bird, held still, in stone. */
  carving(x, y, z, yaw, scale) {
    const g = this.eagle('Perch', x, y, z, yaw, scale, 0.3),
      stone = (this.stoneBird ??= new T.MeshStandardMaterial({
        map: this.maps.rock,
        color: new T.Color('#fff6e4').multiplyScalar(1.05),
        roughness: 1,
      }));
    this.mixers.pop();
    g.traverse((c) => {
      if (c.isMesh) {
        c.material = stone;
        c.userData.shared = 'shape';
      }
    });
    return g;
  }
  /** Grass, flowers and rubble step aside under player pieces. `taken(x, z)` says where those are. */
  groom(taken) {
    for (const g of this.growth) g(taken);
  }
}
/** Small flames far down a road, all in one draw. */
export function torches(kit, list, tint = '#ff9a3c') {
  const g = new T.InstancedBufferGeometry(),
    q = new T.PlaneGeometry(1, 1);
  q.translate(0, 0.42, 0);
  g.index = q.index;
  g.setAttribute('position', q.attributes.position);
  g.setAttribute('uv', q.attributes.uv);
  g.setAttribute('spot', new T.InstancedBufferAttribute(new Float32Array(list.flat()), 4));
  g.instanceCount = list.length;
  const u = { t: { value: 0 }, map: { value: kit.maps.fire }, tint: { value: new T.Color(tint) } };
  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `attribute vec4 spot; varying vec2 v; varying float k; uniform float t;
      void main(){ v=uv; k=fract(spot.x*3.7+spot.z*1.3); vec4 p=viewMatrix*vec4(spot.xyz,1.); vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);
      p.xyz+=vec3(1.,0.,0.)*position.x*spot.w*.8+up*position.y*spot.w*1.5; gl_Position=projectionMatrix*p; }`,
      fragmentShader: `uniform float t; uniform sampler2D map; uniform vec3 tint; varying vec2 v; varying float k;
      float cell(float n){ n=mod(n,32.); vec2 c=vec2(mod(n,8.),floor(n/8.)); vec2 q=(vec2(v.x,1.-v.y)*.96+.02+c)/vec2(16.,4.); return texture2D(map,vec2(q.x,1.-q.y)).r; }
      void main(){ float n=t*15.+k*32.; float f=mix(cell(floor(n)),cell(floor(n)+1.),fract(n)); f*=smoothstep(0.,.08,v.x)*smoothstep(1.,.92,v.x);
      vec3 c=mix(tint*vec3(1.,.42,.2),vec3(1.,.86,.55),smoothstep(.35,1.,f))*f*2.3; gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  kit.ticks.push((t) => {
    u.t.value = t % 1000;
  });
  return mesh;
}
export const at = (x, y, z, s = 1, yaw = 0, tilt = 0, sy = s) =>
  new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(tilt, yaw, tilt * 0.6)), new T.Vector3(s, sy, s));
/** Squeezes the outer fifth of `limit` and all that lies past it into that fifth. */
const within = (v, limit) => {
  const over = Math.abs(v) - 0.8 * limit;
  return over > 0 ? Math.sign(v) * (0.8 * limit + 0.2 * limit * (1 - Math.exp(-over / (0.2 * limit)))) : v;
};
/** The scanned crag has a bumpy top, which would grow with its height. Press it nearly flat, once. */
function flatten(scene) {
  if (scene.userData.flat) return;
  scene.userData.flat = true;
  scene.updateMatrixWorld(true);
  scene.traverse((c) => {
    if (!c.isMesh) return;
    const p = c.geometry.attributes.position,
      q = new Float32Array(p.count * 3),
      v = new T.Vector3(),
      back = c.matrixWorld.clone().invert();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(c.matrixWorld);
      if (v.y > 0.09) v.y = 0.142 + (v.y - 0.09) * 0.15;
      else if (v.y > 0.06) v.y = lerp(v.y, 0.142, (v.y - 0.06) / 0.03);
      // crag() draws it 1.22 times as wide as its perch. Pull the spread of the foot back in, or walls built against it vanish into it.
      v.x = within(v.x, 0.47 / 1.22);
      v.z = within(v.z, 0.5 / 1.22);
      v.applyMatrix4(back).toArray(q, i * 3);
    }
    c.geometry.setAttribute('position', new T.BufferAttribute(q, 3));
    c.geometry.deleteAttribute('normal');
    c.geometry.computeVertexNormals();
  });
}
/** Set a flat topped crag to fill a perch exactly, a little wider at its foot. */
export function crag(kit, x0, x1, z0, z1, top, { snow = false, sink = 0.5 } = {}) {
  const w = (x1 - x0) * 1.22,
    d = (z1 - z0) * 1.22,
    h = top + sink;
  const m = new T.Matrix4().compose(
    new T.Vector3((x0 + x1) / 2, top - h / 2 + 0.02, (z0 + z1) / 2),
    new T.Quaternion(),
    new T.Vector3(w / 0.94, h / 0.31, d),
  );
  flatten(kit.models.crag);
  return kit.many('crag', [m], (a) => rockface(a, kit.maps, snow ? { snow: 0.95, color: '#9aa0a8' } : { moss: 0.95, color: '#b5b1a4' }));
}
export function trees(kit, all, only, frosty) {
  const near = [],
    far = [];
  for (const m of all.filter((_, i) => kit.high || i % 2)) (hypot(m.elements[12], m.elements[14]) < 19 ? near : far).push(m);
  const g = new T.Group();
  if (near.length) g.add(grove(kit, near, kit.high, only, frosty));
  if (far.length) g.add(grove(kit, far, false, only, frosty));
  return g;
}
function grove(kit, list, high, only, frosty) {
  const group = new T.Group();
  const w = woodland(group, list, kit.maps.canopy, high, undefined, only);
  if (frosty)
    group.traverse((c) => {
      if (c.material && !c.material.userData.frost) {
        c.material.userData.frost = 1;
        frost(c.material);
      }
    });
  kit.ticks.push((t) => w.tick(t));
  kit.junk.push(w);
  return group;
}
function frost(mat) {
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r);
    s.fragmentShader = s.fragmentShader.replace(
      '#include <alphatest_fragment>',
      '#include <alphatest_fragment>\nfloat lit = dot(diffuseColor.rgb, vec3(.33)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72,.79,.87), smoothstep(.055,.2,lit)*.78);',
    );
  };
  mat.customProgramCacheKey = () => 'woodland-frost';
}
/** Tufts and flowers from the game's verge sheet, 4 by 4 pictures. */
export function tufts(kit, list, frosty = false) {
  const g = new T.BufferGeometry(),
    pos = [],
    uv = [],
    nor = [],
    ix = [];
  for (const { x, y, z, w, tile } of list) {
    const c = tile % 4,
      r = floor(tile / 4),
      a0 = hash(x, z) * PI;
    for (let k = 0; k < 2; k++) {
      const a = a0 + (k * PI) / 2,
        dx = (cos(a) * w) / 2,
        dz = (sin(a) * w) / 2,
        b = pos.length / 3;
      pos.push(x - dx, y - 0.03, z - dz, x + dx, y - 0.03, z + dz, x + dx, y + w, z + dz, x - dx, y + w, z - dz);
      const e = 0.006,
        u0 = c / 4 + e,
        u1 = (c + 1) / 4 - e,
        v0 = 1 - (r + 1) / 4 + e,
        v1 = 1 - r / 4 - e;
      uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
      for (let i = 0; i < 4; i++) nor.push(0, 1, 0);
      ix.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  const m = new T.Mesh(
    g,
    new T.MeshLambertMaterial({
      map: kit.maps.verges,
      alphaTest: 0.3,
      side: T.DoubleSide,
      color: new T.Color(kit.verge ?? '#c9c6a8').multiplyScalar(2.1),
    }),
  );
  m.material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''),
    );
  };
  m.receiveShadow = true;
  const all = Array.from(g.index.array);
  kit.growth.push((taken) => {
    const free = list.map((o) => !taken(o.x, o.z)),
      kept = all.filter((_, i) => free[floor(i / 12)]);
    g.index.array.set(kept);
    g.index.needsUpdate = true;
    g.setDrawRange(0, kept.length);
  });
  return m;
}

/** Dark birds going round, a wing beat each. */
export function rooks(kit, n, cx, cy, cz, r = 6) {
  const g = new T.BufferGeometry();
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [0, 0, 0.2, 0, 0, -0.16, -0.42, 0, 0, 0, 0, 0.2, 0.42, 0, 0, 0, 0, -0.16, -0.05, 0, 0.22, 0.05, 0, 0.22, 0, 0.02, -0.3],
      3,
    ),
  );
  g.computeVertexNormals();
  const u = { t: { value: 0 } },
    m = new T.MeshBasicMaterial({ color: '#07080b', side: T.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.t = u.t;
    s.vertexShader =
      'uniform float t;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nfloat k=instanceMatrix[3].x*3.; transformed.y+=abs(position.x)*sin(t*(7.+fract(k)*3.)+k)*.75;',
      );
  };
  const mesh = new T.InstancedMesh(g, m, n),
    q = new T.Object3D();
  mesh.frustumCulled = false;
  const go = (t) => {
    u.t.value = t;
    for (let i = 0; i < n; i++) {
      const a = t * (0.22 + 0.12 * hash(i)) * (i % 3 ? 1 : -1) + i * 2.4,
        R = r * (0.45 + 0.75 * hash(i, 2));
      q.position.set(cx + cos(a) * R, cy + 2.4 * hash(i, 5) + sin(t * 0.6 + i) * 0.4, cz + sin(a) * R);
      q.rotation.set(0, -a + (i % 3 ? 0 : PI), 0);
      q.updateMatrix();
      mesh.setMatrixAt(i, q.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  go(0);
  kit.ticks.push(go);
  return mesh;
}
export function nest(kit, x, y, z, r = 1.15) {
  const n = 520,
    g = new T.CylinderGeometry(0.018, 0.03, 1, 5);
  const mesh = new T.InstancedMesh(g, new T.MeshStandardMaterial({ map: kit.maps.wood, color: '#96795a', roughness: 1 }), n),
    q = new T.Object3D();
  for (let i = 0; i < n; i++) {
    const a = i * 2.399,
      lay = i / n,
      R = r * (0.62 + 0.42 * lay + 0.1 * (hash(i, 4) - 0.5)),
      h = 0.05 + 0.42 * lay + 0.1 * (hash(i, 6) - 0.5);
    q.position.set(x + cos(a) * R, y + h, z + sin(a) * R);
    q.rotation.set(PI / 2 + (hash(i, 1) - 0.5) * 0.65, 0, 0);
    q.rotation.order = 'YXZ';
    q.rotation.y = -a + (hash(i, 2) - 0.5) * 1.1;
    const l = 0.7 + 0.75 * hash(i, 3);
    q.scale.set(1, l, 1);
    q.updateMatrix();
    mesh.setMatrixAt(i, q.matrix);
    mesh.setColorAt(i, new T.Color().setScalar(0.55 + 0.6 * hash(i, 8)));
  }
  mesh.castShadow = mesh.receiveShadow = true;
  const bed = new T.Mesh(
    new T.SphereGeometry(r * 0.92, 24, 10, 0, PI * 2, PI / 2, PI / 2),
    new T.MeshStandardMaterial({ map: kit.maps.gravel, color: '#c2ae84', side: T.DoubleSide, roughness: 1 }),
  );
  bed.scale.y = 0.28;
  bed.position.set(x, y + 0.36, z);
  const group = new T.Group();
  group.add(mesh, bed);
  return group;
}

/** Up to `n` things on free ground, always in the same places. */
export function scatter(n, seed, area, accept, make) {
  const r = rng(seed),
    out = [];
  for (let i = 0, tries = 0; i < n && tries < n * 14; tries++) {
    const x = lerp(area[0], area[1], r()),
      z = lerp(area[2], area[3], r());
    if (accept(x, z, r)) {
      out.push(make(x, z, r));
      i++;
    }
  }
  return out;
}
export const boulders = (kit, list, h, snow) =>
  kit.many(
    'rock',
    list.map(([x, z, s, sink = 0.2]) =>
      at(x, h(x, z) + s * (0.28 - sink), z, s, hash(x, z) * 6.3, (hash(z, x) - 0.5) * 0.5, s * (0.8 + 0.5 * hash(x + z))),
    ),
    snow ? (m) => snowy(m) : undefined,
  );
