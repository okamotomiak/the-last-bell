import { aerialPerspective } from './haze.ts';
import * as T from 'three';
import { sites, story } from '../../sim/campaign.ts';
import { TerrainNS as Terrain, createSeededRandom } from 'three.terrain.js';
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  C = (v) => new T.Color(v);
const { sin, cos, sqrt, max, min, abs, pow, floor, exp, hypot } = Math;
export const clamp = (x) => max(0, min(1, x)),
  lerp = (a, b, t) => a + (b - a) * t;
export function ss(a, b, x) {
  let f = clamp((x - a) / (b - a));
  return f * f * (3 - 2 * f);
}
export function rng(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const r0 = rng(117),
  points = Float32Array.from({ length: 65536 }, () => r0() * 2 - 1);
function hash(x, y) {
  return points[(x & 255) + ((y & 255) << 8)];
}
export function noise(x, y) {
  let i = floor(x),
    j = floor(y),
    u = ss(0, 1, x - i),
    v = ss(0, 1, y - j);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
export const ford = (x) => -4 + sin(x * 0.18) * 1.56 + cos(0.29 * x + 0.91) * 1.28,
  waterWidth = (x) => 2.12 + 0.43 * cos(x * 0.35) + 0.38 * sin(x * 0.16);
const millZ = 15,
  ridgeZ = -26,
  creek = (z) => -22 + sin((z - millZ) * 0.31) * 1.8,
  rift = (z) => 22 + sin((z - ridgeZ) * 0.29) * 1.3;
export { creek, rift };
// Drawn first: the twelve stops of the first story, then the optional visits.
// Rook Keep, The Eyrie and Harl's Ford came later. Read them through `places`.
export const stops = [
  [-5, 21],
  [-22, 15],
  [-31, 8],
  [-35, ford(-35)],
  [-33, -15],
  [-19, -26],
  [1, -29],
  [22, -26],
  [36, 6],
  [24, 16],
  [5, 21],
  [0, 18.01],
  [-39, 19],
  [-45, -20],
  [45, 12],
  [-28, 3.5],
  [-8.2, -33.4],
  [36, -10.6],
];
// Where each stop of the campaign stands, by its slot.
export const places = [0, 1, 2, 3, 12, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17].map((i) => stops[i]);
/** Where each defense stands, in the order the story reaches them. */
export const defended = story.map((id) => places[sites.indexOf(id)]);
const clearings = [
  [0, 15, 12, 10],
  [-22, 15, 9, 7],
  [-31, 8, 7, 6],
  [-39, 19, 5, 5],
  [-45, -20, 4, 4],
  [-19, -27, 7, 6],
  [36, 6, 7, 6],
  [24, 16, 7, 6],
  [45, 12, 4, 4],
  [-28, 3.5, 3.6, 3.2],
  [-8.2, -33.4, 3.4, 3],
  [36, -10.6, 3.2, 2.8],
];
// Blend out the seeded relief before reaching any built footprint or road.
export function wildness(x, z, d) {
  let t = ss(0.72, 3.2, d);
  for (const [cx, cz, rx, rz] of clearings) {
    if (abs(x - cx) > rx * 1.75 || abs(z - cz) > rz * 1.75) continue;
    t = min(t, ss(1, 1.75, hypot((x - cx) / rx, (z - cz) / rz)));
  }
  return t;
}
export const routes = [
  [
    [-5, 19],
    [-5, 23],
    [-8, 24.6],
    [-14, 21],
    [-17, 15.2],
    [-22, 15],
    [-26, 15],
    [-31, 12],
    [-31, 8],
    [-34, 4],
    [-35, ford(-35)],
    [-36, -10],
    [-33, -15],
    [-29, -19],
    [-25, -20],
    [-19, -26],
    [-13, -25],
    [-6, -29],
    [1, -29],
    [5.8, -29],
    [7.9, -25.52],
    [8.85, -22.48],
    [10.7, -22.2],
    [14.6, -26],
    [17, -26],
    [22, -26],
    [28, -26],
    [33, -22],
    [35, -16],
    [33, -12],
    [33, -3],
    [34, 3],
    [36, 6],
    [34, 11],
    [28, 15],
    [24, 16],
    [20, 17],
    [15, 20],
    [10, 24],
    [6, 24],
    [5, 21],
    [5, 19],
  ],
  [
    [-27, 14.8],
    [-29, 16.5],
    [-35, 19.5],
    [-39, 19],
  ],
  [
    [-33, -15],
    [-39, -14],
    [-41, -15],
    [-45, -20],
  ],
  [
    [36, 6],
    [40, 6.5],
    [41, 10.5],
    [45, 12],
  ],
  [
    [-12, 21],
    [-16, 27],
    [-26, 31],
    [-33, 39],
    [-54, 51],
  ],
  [
    [-5, 21],
    [-5, 18],
    [0, 17],
    [5, 18],
    [5, 21],
  ],
  [
    [-35, 2],
    [-41, 4],
    [-52, 1],
    [-59, 4],
  ],
  [
    [10, 24],
    [14, 29],
    [20, 34],
    [31, 36],
    [48, 50],
  ],
];
const N = 512,
  span = 208,
  step = span / N,
  dim = N + 1,
  L = dim * dim;
const dt = new Float32Array(L).fill(100);
for (const [k, points] of routes.entries()) {
  const spline = new T.CatmullRomCurve3(points.map(([x, z]) => V(x, 0, z)));
  for (const p of spline.getSpacedPoints(Math.ceil(spline.getLength() * 8))) {
    const u = p.x / step + N / 2,
      v = p.z / step + N / 2;
    for (let j = floor(v) - 7; j <= v + 7; j++)
      for (let i = floor(u) - 7; i <= u + 7; i++) {
        const id = i + j * dim,
          d = sqrt((u - i) ** 2 + (v - j) ** 2) * step * (k ? 1.36 : 1);
        if (d < dt[id]) dt[id] = d;
      }
  }
}
function sample(field, x, z) {
  const u = max(0.001, min(N - 0.001, x / step + N / 2)),
    v = max(0.001, min(N - 0.001, z / step + N / 2)),
    i = floor(u),
    j = floor(v),
    dx = u - i,
    dz = v - j,
    t = i + j * dim;
  return dx + dz < 1
    ? field[t] + dx * (field[t + 1] - field[t]) + dz * (field[t + dim] - field[t])
    : field[t + dim + 1] + (1 - dx) * (field[t + dim] - field[t + dim + 1]) + (1 - dz) * (field[t + 1] - field[t + dim + 1]);
}
export const road = (x, z) => sample(dt, x, z);
function terrace(x, z, cx, cz, rx, rz, fade) {
  return ss(1 + fade, 1, sqrt(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2));
}
function mountain(x, z, cx, cz, rx, rz) {
  return max(0, 1 - sqrt(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2));
}
const summits = [
  [-49, -42, 17, 24, 22],
  [-28, -45, 14, 14, 15],
  [-18, -54, 13, 24, 23],
  [-16, -42, 10, 13, 14],
  [-12, -66, 18, 29, 31],
  [3, -50, 14, 22, 19],
  [16, -44, 24, 18, 20],
  [24, -51, 18, 22, 25],
  [32, -40, 19, 14, 17],
  [43, -47, 25, 20, 24],
  [52, -35, 16, 23, 16],
  [61, -14, 17, 22, 19],
  [-64, -17, 18, 22, 25],
  [76, 8, 22, 31, 24],
  [-76, 42, 18, 29, 27],
];
function bands(x, z) {
  return max(ss(42, 77, abs(x)), ss(-30, -57, z), ss(33, 70, z));
}
export function heights() {
  const values = new Float32Array(L);
  const detail = new Float32Array(L);
  {
    const random = createSeededRandom(1989);
    for (const [frequency, strength] of [
      [14, 1],
      [28, 0.53],
      [56, 0.27],
      [112, 0.135],
      [224, 0.07],
    ]) {
      Terrain.Simplex(detail, { xSegments: N, ySegments: N, minHeight: -strength, maxHeight: strength, random, frequency });
    }
  }
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      const t = j * dim + i,
        x = (i - N / 2) * step,
        z = (j - N / 2) * step,
        edge = bands(x, z),
        r = ford(x),
        bank = abs(z - r) - waterWidth(x);
      const west = abs(x - creek(z)) - 0.86,
        east = abs(x - rift(z)) - 0.78;
      const north = ss(-8, -25, z),
        gorge = ss(-11, -22, z);
      const grain = noise(x * 0.8, z * 0.8);
      const d = dt[t],
        track = ss(1.9, 0.22, d + 0.12 * grain);
      const wobble = sin(z * 0.28 + x * 0.13) * 2.1 + sin(x * 0.5 + z * 0.26) * 0.9;
      let alpine = 0;
      if (edge > 0 || z < -18) {
        for (const [cx, cz, h, rx, rz] of summits)
          alpine = max(alpine, mountain(x + wobble, z + sin(x * 0.41) * 1.4, cx, cz, rx, rz) * h);
      }
      const base = 1.6 + north * 1.5 + gorge * ss(2, 16, x) * 5 + 1.1 * sin(0.127 * x + 0.4) * cos(0.17 * z) + edge * 2.25;
      let h = base + max(0, alpine) * 0.75;
      const wild = wildness(x, z, d),
        rough = detail[t] * wild;
      h += rough * (1.88 + 0.73 * north + 2.7 * edge + alpine * 0.22) * (1 - 0.56 * track);
      h += grain * (0.1 + 0.5 * edge) * (1 - track);
      h += wild * pow(1 - min(1, abs(rough)), 3) * (alpine * 0.25 + edge * 1.4);
      h = max(0.48 + 0.09 * grain, h);
      h = lerp(h, 3.12 + 0.1 * sin(x * 0.6 + z * 0.4), terrace(x, z, 0, 15, 10.35, 8.15, 0.62));
      h = lerp(h, 2.25, terrace(x, z, -22, 15, 7.7, 5.8, 0.5));
      h = lerp(h, 1.15, terrace(x, z, -31, 8, 5, 4, 0.66));
      h = lerp(h, 1.65, terrace(x, z, -39, 19, 4.0, 3.87, 0.8));
      h = lerp(h, 2, terrace(x, z, -45, -20, 2.7, 2.7, 1.1));
      h = lerp(h, 2.18, terrace(x, z, -33, -15, 4, 3.45, 0.84));
      h = lerp(h, 1.95, terrace(x, z, 45, 12, 2.6, 3, 1));
      h = lerp(h, 1.55, terrace(x, z, 36, 6, 5.5, 4.6, 0.55));
      h = lerp(h, 3.8, terrace(x, z, 24, 16, 4.9, 4.3, 0.65));
      h = lerp(h, 3.1 + 2.95 * ss(-27.7, -30.05, z) + 1.4 * ss(-30.4, -32.31, z), terrace(x, z, -19, -28.6, 6.3, 5.1, 0.56));
      h = lerp(h, 2.21, terrace(x, z, -16.72, 22.04, 1.95, 1.72, 0.54));
      h = lerp(h, 0.14 + 0.16 * grain + 0.38 * rough, terrace(x, z, 1, -29, 6.8, 5, 0.62));
      h = lerp(h, 8.32, terrace(x, z, 22, -26, 9.5, 3.4, 0.96));
      if (x > 4 && x < 16 && z < -18 && z > -34) {
        const climb = ss(4.5, 7, x) * ss(16, 13.6, x);
        const grade = ss(5.33, 14.63, x);
        const y = 0.24 + grade * 8.09;
        h = lerp(h, y, ss(3.35, 0.76, d) * climb);
      }
      h = lerp(h, 1.8, terrace(x, z, 33, r, 3.25, 6, 0.59));
      for (const [px, pz] of [
        [-2, -25.3],
        [1, -25.7],
        [3, -33.1],
      ])
        h = lerp(h, 0.53, terrace(x, z, px, pz, 1.6, 1.46, 0.8));
      h = lerp(h, 2.7, terrace(x, z, -28, 3.5, 2.7, 2.3, 0.55));
      h = lerp(h, 2.3, terrace(x, z, 36, -10.6, 2.5, 2, 0.7));
      const coast = (h, delta, w = 3) => lerp(-1.15, h, ss(-0.92, w, delta));
      h = coast(h, bank, 2.9);
      if (z > r) h = coast(h, west, 1.65);
      if (z < -30) h = lerp(h, max(0.72, h * 0.34), ss(-29, -49, z) * ss(17, 4, east));
      if (z < r) h = lerp(h, coast(h, east, 2 + gorge * 2.2), ss(-83, -53, z));
      if (z < r - 7) h = lerp(h, -1.1, ss(2.1, -1, east - 1.8 * gorge) * ss(-83, -53, z));
      h = lerp(
        h,
        -0.163 + grain * 0.27,
        ss(2.05, 0.56, abs(x + 35 - sin((z - ford(-35)) * 0.47) * 0.55)) * ss(6.4, 2.75, abs(z - r)),
      );
      // A flat shelf high over the sunken moor, where the eagles nest.
      h = lerp(h, 6.6, terrace(x, z, -8.2, -33.4, 2.6, 2.1, 0.5));
      if (z < -29.21 && h > 4) h += ss(-29.21, -32, z) * (1.08 * noise(x * 0.63, z * 0.52) + 0.54 * noise(x * 1.35, z * 0.97));
      values[t] = h;
    }
  return { values, h: (x, z) => sample(values, x, z) };
}
export function landscape(hm, tex, detail = {value:0}, turf, atlas, ticks) {
  const { values } = hm;
  const g = new T.PlaneGeometry(span, span, N, N).rotateX(-Math.PI * 0.5);
  const pos = g.attributes.position;
  for (let t = 0; t < L; t++) pos.setY(t, values[t]);
  g.computeVertexNormals();
  const a = new Float32Array(L * 3),
    mats = new Float32Array(L * 3);
  const col = C('#fff'),
    grass = C('#708c4e'),
    gold = C('#ac9847'),
    pines = C('#254e39'),
    rock = C('#656562'),
    chalk = C('#a39a88'),
    snow = C('#e9eee6'),
    mud = C('#82745c'),
    roadColor = C('#be8c5b'),
    ash = C('#776e5f'),
    shore = C('#796a4d');
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      const t = i + j * dim,
        x = pos.getX(t),
        y = values[t],
        z = pos.getZ(t),
        ny = g.attributes.normal.getY(t),
        hard = 1 - ny,
        d = dt[t];
      const variation = noise(x * 0.16 + 0.9, z * 0.15) + noise(x * 0.49, z * 0.51) * 0.35,
        v = noise(x * 0.94, z * 1.18);
      const slope = ss(0.085, 0.41, hard + 0.06 * variation),
        high = ss(8, 16, y + variation * 1.2),
        ice = ss(11, 15, y + variation * 2.2 - (1 - ny) * 7 + v);
      const forest = ss(-4, -21, z + variation * 3),
        dry = ss(0, 17, z + variation * 8),
        east = ss(10, 25, x + variation * 4);
      col
        .copy(grass)
        .lerp(gold, 0.17 + dry * 0.47 + 0.21 * variation)
        .lerp(pines, forest * 0.8)
        .lerp(ash, east * ss(-13, 0, z) * 0.86);
      col
        .lerp(mud, 0.82 * terrace(x, z, 1, -29, 9.2, 5, 0.87))
        .lerp(rock, slope * 0.94)
        .lerp(chalk, 0.25 * high)
        .lerp(rock, high * 0.67)
        .lerp(snow, ice);
      const underSpan =
        terrace(x, z, 22, -26, 5.56, 1.8, 0.24) +
        terrace(x, z, -22, 15, 2.68, 1.25, 0.19) +
        terrace(x, z, 32.8, ford(33), 1.42, 4.1, 0.16);
      const gravel = ss(1.08, 0.28, d + 0.18 * v) * ss(-0.38, 0.14, y) * (1 - min(1, underSpan)) * ss(0.28, 0.66, ny);
      col.lerp(shore, 0.72 * ss(0.57, 0.03, y)).lerp(roadColor, gravel);
      const snowline = ss(7.6, 1.2, hypot(x + 45, z + 20) + variation * 1.81 + v * 0.58);
      col.lerp(snow, snowline * (1 - gravel * 0.51) * (0.86 - 0.5 * hard));
      col.multiplyScalar(1 + 0.22 * variation + 0.088 * v);
      col.toArray(a, t * 3);
      mats[t * 3] = gravel;
      mats[t * 3 + 1] = max(slope, high);
      mats[t * 3 + 2] = ss(0.56, 0, y);
    }
  g.setAttribute('color', new T.BufferAttribute(a, 3));
  g.setAttribute('layer', new T.BufferAttribute(mats, 3));
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.97 });
  mat.onBeforeCompile = (s) => {
    if (turf) {
      s.uniforms.turf = { value: turf };
      s.fragmentShader = 'uniform sampler2D turf;\n' + s.fragmentShader;
    }
    s.uniforms.atlasView = atlas;
    s.uniforms.seconds = ticks;
    s.uniforms.detail = detail;
    s.uniforms.surf = { value: tex };
    s.vertexShader =
      'attribute vec4 countryside; varying vec4 atlasLand; attribute vec3 layer; varying vec3 layers, wpt;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n layers=layer;wpt=position;atlasLand=countryside;');
    s.fragmentShader =
      'uniform float detail, atlasView, seconds; varying vec4 atlasLand; uniform highp sampler2DArray surf; varying vec3 layers, wpt;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
     #include <color_fragment>
     vec2 c=wpt.xz; float grit=texture(surf,vec3((wpt.xz+vec2(wpt.y*.64,wpt.y*.47))/12.,5.)).r; diffuseColor.rgb*=.89+(.6*(grit-.5)+.07*sin(wpt.y*2.17+sin(wpt.x*.26+wpt.z*.3)+.5*sin(wpt.x*.92)+grit*2.4))*layers.y;
     vec2 p=vec2(c.x*.817-c.y*.576,c.y*.817+c.x*.576);
     vec3 grass=texture(surf, vec3(c/4.7,6.)).rgb;
     ${turf ? `
     float blades = texture(turf, c/1.12).r;
     float cover = texture(turf, p/2.57).r;
     // Darker thatch under the near blades blends into the sunlit distant turf.
     float rootLight = mix(.56,1.,smoothstep(1.,11.,distance(wpt,cameraPosition)));
     grass *= vec3(.56,.82,.61)*clamp(.39+1.86*blades+.75*cover,.43,1.57)*rootLight;
     ` : ''}
     vec3 axe=abs(cross(dFdx(wpt),dFdy(wpt)));
     axe=pow(normalize(axe),vec3(3.));axe/=max(.0001,axe.x+axe.y+axe.z);
     vec3 rock=texture(surf,vec3(wpt.yz/4.,5.)).rgb*axe.x+texture(surf,vec3(wpt.xz/4.,5.)).rgb*axe.y+texture(surf,vec3(wpt.xy/4.,5.)).rgb*axe.z;
     vec3 dirt=texture(surf,vec3(p/3.25,7.)).rgb;
     vec3 finish=mix(mix(grass,rock,layers.y),dirt,max(layers.x,layers.z));
     diffuseColor.rgb*=clamp(.06+finish*1.86,.19,1.6);
     if (detail > .5) {
       float nearLens = 1.-smoothstep(2.,6.,distance(wpt,cameraPosition));
       vec3 grain = mix(texture(surf,vec3(p/.82,6.)).rgb, texture(surf,vec3(c/.63,7.)).rgb, max(layers.x,layers.z));
       diffuseColor.rgb *= mix(vec3(1.), clamp(grain*1.95,.55,1.37),.57*nearLens);
     }
     diffuseColor.rgb*=1.+.7*(texture(surf,vec3(p/13.,6.)).r-.5);
     if (atlasView > .001) {
       // Relief and weathering must read from a hundred units away.
       float shelter = atlasLand.x;
       vec3 land = diffuseColor.rgb;
       float flakes = texture(surf,vec3((p+vec2(wpt.y*.63,0.))/14.,5.)).r;
       float stone = layers.y;
       float edge = smoothstep(.18,.8,stone);
       float weather = clamp((flakes-.45)*1.3+shelter,-.65,.55);
       float aspect = smoothstep(.07,.72,1.-edge);
       float snow = smoothstep(10.,15.,wpt.y + 3.*weather - 3.*(1.-aspect));
       float east = smoothstep(10.,31.,c.x)*smoothstep(-9.,2.,c.y);
       float north = 1.-smoothstep(-21.,-3.,c.y);
       land *= mix(vec3(.91,1.015,.94),vec3(.75,.84,.99),edge);
       land *= mix(vec3(1.),vec3(.65,.81,.92),north*.85);
       land = mix(land,vec3(.148,.14,.127),east*.5);
       land = mix(land,vec3(.68,.79,.9),snow*.68);
       land *= 1.+clamp(shelter*.52+weather*edge*.57,-.54,.55);
       float pasture = atlasLand.z;
       if(pasture > .0){
         float row = dot(c,vec2(.23,1.))+sin(c.x*.76)*.09;
         float straw = sin(row*19.+grit*3.)*.11+sin(row*6.4)*.07+grit*.45;
         vec3 field = mix(vec3(.155,.206,.042),vec3(.66,.36,.054),atlasLand.w);
         if(atlasLand.w < 0.) field = vec3(.061,.041,.033);
         land = mix(land,field*(.74+straw),pasture*.87*(1.-.7*east));
       }
       land *= mix(vec3(1.),vec3(.17,.27,.19),atlasLand.y);
       // A buff crown and dark worn wheel tracks along the King's road.
       float way = layers.x;
       land = mix(land,vec3(.53,.336,.143)*(.63+grit*.6),smoothstep(.51,.97,way)*.72);
       land *= 1.-.23*smoothstep(.15,.42,way)*(1.-smoothstep(.47,.76,way));
       float ripple = texture(surf,vec3((p+seconds*vec2(.32,.17))/48.,6.)).r;
       land *= .80+.44*smoothstep(.26,.66,ripple);
       diffuseColor.rgb = mix(diffuseColor.rgb,land,atlasView);
     }
   `,
      ).replace('#include <opaque_fragment>', `
        ${aerialPerspective('wpt')}
        #include <opaque_fragment>
      `);
  };
  const land = new T.Mesh(g, mat);
  land.receiveShadow = true;
  land.castShadow = true;
  return land;
}
