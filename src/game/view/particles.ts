// Fire, smoke, dust, chips, sparks, splashes and arrows. Everything is a pure function of the recording time, so scrubbing works both ways.
import type { Glow } from './airGlow.ts';
import { stirs } from './rises.ts';
import { SETTLES, under } from './shooting.ts';
import { WICK } from './footPoses.ts';
import { heels } from './pikework.ts';
import { strikes } from './unhorsed.ts';
import { clods } from './clods.ts';
import { earthUp } from './uproot.ts';
import { stirs as crumbles } from './holes.ts';
import { SWIM } from '../../sim/zombear.ts';
import { CHEST } from './dornakMotion.ts';
import { Climbs } from './zombearMotion.ts';
import { DWARF } from './dwarfBlows.ts';
import { ARMED, BEATS, DROPS_FALL, LAIDS, STUMPS, lyingAt, fateAt, closed, KNOCKS, parted, partHeight, slumps, tossed, type Fate } from './gore.ts';
import { floorUnder, tornOff, type Loss } from './creatureLimbs.ts';
import { jerked, maw, teeth } from './bites.ts';
import { pulledDown, woundIn } from './brawl.ts';
import { hulk } from '../../sim/roster.ts';
import { STRIKES, bowled, grounded, lifted, shoved } from './deaths.ts';
import { bloodMaps, groundShader } from './blood.ts';
import * as THREE from 'three';
import { LEAD, strainPulse } from './response.ts';
import { treatment } from '../trials.ts';
import { waterline } from '../coast.ts';
import { MOAT, inRect, isBuilding, isPlated } from '../../sim/model.ts';
import { spinPhase } from './vanguardRig.ts';
import { BITE_AFTER, hooks } from './cables.ts';
import type { Punctures } from './barbs.ts';
import { axeBite, rideOf, tensionAt } from './riding.ts';
import { REEL } from '../../sim/vanguard.ts';
import { FUSE } from '../../sim/fuse.ts';
import { FUSE_TIP, LAID } from './kegs.ts';
import { LIFE, plume, boundary, type Cloud } from '../../sim/smoke.ts';
import { ANIM } from '../../sim/tune.ts';
import { hash } from '../../sim/math.ts';
import { blowWay, POSE, alive, flops, frameAt, indexOf, joinKind, pose as recorded, since, type Recording, type Thump } from '../recording.ts';
import type { Wound } from '../../sim/wounds.ts';
import { Batch, pen } from './batch.ts';
import { ROCK } from './deaths.ts';
import { near, shotOf } from './shot.ts';
import { STRIKES as THROWN, lags, outBy, riddenOf, struckAt, thrownOn } from './ridden.ts';
import { floorsAt, heightOn, sole, type Floors } from './contact.ts';
import { arrowGeo } from './shapes.ts';
import type { Flame } from './painter.ts';
import { HZ, QP, STRIDE, type BodyMeta, type SimEvent } from './types.ts';

/** Seconds since a rock, a log or a deck came down on whoever is under it, less than none while they are still up: see press in gore.ts. */
const WAKE = 26, afloat = new Float32Array(POSE); // ticks between the ripples a swimmer leaves: three of them fill the 1.3 s one lasts
const squeezed = (f: Fate, tick: number) => f.pressed === undefined ? -1 : (tick - f.pressed) / HZ;
/** A neck that only snapped hardly bleeds. */
const dry = (f: Fate | undefined, w: Wound) => w.part === 'head' && closed(f);
/** How a part that came off falls: not known while somebody still has hold of it. */
const falling = (f: Loss | Fate): Fate | undefined => 'held' in f ? f.drop : f;
/** The great beasts: they tear at each other, and that is bloodier than a blade. */
const FLYERS = new Set(['giantEagle', 'wyvern', 'harpy']), great = (b?: BodyMeta) => !!b && (b.animal === 'bear' || b.type === 'zombear' || b.type === 'warg' && !b.animal || FLYERS.has(b.type ?? ''));
const keg = new THREE.Quaternion(), fuse = new THREE.Vector3();
const BQ = new THREE.Quaternion(), BV = new THREE.Vector3(), BC = new THREE.Color();
export const air = { uLight: { value: new THREE.Color('#fff') }, uPx: { value: 1 } };
const VERT = /* glsl */ `
attribute vec4 iP; attribute vec4 iV; attribute vec4 iC; attribute vec4 iT;
varying vec2 vUv; varying vec4 vC; varying vec4 vT; varying float vFog;
void main() {
  vUv = uv * 2.0 - 1.0; vC = iC; vT = iT;
  vec4 c = viewMatrix * vec4(iP.xyz, 1.0); vec2 q = position.xy * 2.0;
  if (iT.x > 3.5 && iT.x < 5.5) {
    if (iT.x > 4.5) {
      float cs = cos(iT.y), sn = sin(iT.y);
      q = mat2(cs, sn, -sn, cs) * (q * vec2(1., iV.x > 0. ? iV.x : .65 + .34 * iT.w));
    }
    vec4 w = viewMatrix * vec4(iP.xyz + vec3(q.x, 0.0, q.y) * iP.w, 1.0); gl_Position = projectionMatrix * w; vFog = -w.z; return;
  }
  if (iV.w > 0.0) { // a spark is never rolled: that says how much larger it is drawn from where the whole battle is seen, or it would be lost there, and then it is a little nearer too, over a collar or a beard
    float far = iT.x > 2.5 && iT.x < 3.5 ? iT.y : 0.0;
    vec3 a = (viewMatrix * vec4(iV.xyz, 0.0)).xyz; float L = max(length(a.xy), 0.001); vec2 d = a.xy / L; float off = smoothstep(6.0, 16.0, -c.z); q *= far < -9.0 ? off * max(1.0, -c.z / 16.0) : far < 0.0 ? 1.0 - off : 1.0 + far * off; c.xyz *= 1.0 - min(0.5, 0.18 * (far < -10.0 ? far + 10.0 : far) / max(0.1, length(c.xyz))); // below nothing it is as much further away, behind what it must not hide
    c.xy += (d * q.y * (iP.w + iV.w * L) + vec2(d.y, -d.x) * q.x * iP.w);
  } else { float s = sin(iT.y), k = cos(iT.y); c.xy += mat2(k, s, -s, k) * q * iP.w; }
  if (iT.x > 5.5) c.xyz *= 1.0 - min(0.5, (iT.x > 8.5 ? 0.45 : iT.x > 7.5 ? 0.7 : 0.15) * iP.w / max(0.1, length(c.xyz))); // a little nearer, so walls and ground do not slice it
  vFog = -c.z; gl_Position = projectionMatrix * c;
}`;
const FRAG = /* glsl */ `
${groundShader}
uniform sampler2D uTex, uFire, uSmoke; uniform vec3 uLight; uniform vec3 fogColor; uniform float fogNear, fogFar;
varying vec2 vUv; varying vec4 vC; varying vec4 vT; varying float vFog;
// one cell of a looping sheet, blended into the next. at: corner, cell: size of a cell in the picture, n: columns and frames
float cell(vec2 at, vec2 cell, vec2 n, float f, vec2 uv) { return texture2D(uFire, at + (vec2(mod(f, n.x), floor(f / n.x)) + uv) * cell).r; }
float film(vec2 at, vec2 size, vec2 n, float u, vec2 uv) { float f = fract(u) * n.y, i = floor(f); return mix(cell(at, size, n, i, uv), cell(at, size, n, mod(i + 1.0, n.y), uv), f - i); }
void main() {
  float r = length(vUv), a = 0.0, glow = vT.z; vec3 c = vC.rgb;
  if (vT.x < 0.5) { float n = texture2D(uTex, vUv * 0.22 + vT.w).r; a = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.9); c *= 0.8 + 0.35 * n + 0.18 * vUv.y; }
  else if (vT.x < 1.5) {
    float t = vUv.y * .5 + .5;
    float n = texture2D(uTex, vec2(vUv.x * .31, vUv.y * .19) + vT.w).r - .5;
    float eddy = texture2D(uTex, vec2(vUv.x * .93, vUv.y * .43) - vT.w).r - .5;
    float d = abs(vUv.x + n * .72 + eddy * .23) / mix(.58, .04, t);
    float heat = 1. - smoothstep(.32, 1.06, d + eddy * .75);
    a = heat * smoothstep(0., .2, t) * (1. - smoothstep(.64, 1., t + n * .16));
    c = mix(vec3(.82, .087, .009), c, heat);
    c = mix(c, vec3(1., .65, .19), (1. - smoothstep(.02, .54, d)) * (1. - smoothstep(.24, .76, t)));
    glow *= .71;
  } else if (vT.x < 1.9) {
    // A drop is round at the leading edge and tapers along its velocity.
    float edge = length(vec2(vUv.x * (1.22 - .36 * vUv.y), vUv.y));
    a = 1. - smoothstep(.70, 1., edge);
    c *= .34 + .23 * smoothstep(-.6, .7, vUv.y);
  } else if (vT.x < 2.5) {
    // Taper the ends of flying splinters instead of scattering square confetti.
    float edge = abs(vUv.y + vUv.x * .09) * (1.85 + vT.w) + abs(vUv.x) * .58;
    a = 1. - smoothstep(.85, .97, max(abs(vUv.x), edge));
    c *= .72 + .23 * step(.0, vUv.y);
  }
  else if (vT.x < 3.5) { a = smoothstep(1.0, 0.0, abs(vUv.x)) * smoothstep(1.0, 0.2, abs(vUv.y)); a *= a; }
  else if (vT.x < 4.5) {
    float eddy = texture2D(uTex, vUv * .78 + vT.w).r;
    float crest = abs(r - .89 + (eddy - .5) * .072);
    a = (1. - smoothstep(.008, .055, crest)) * (.18 + .82 * eddy);
  }
  else if (vT.x > 8.5) {
    // One of four painted billows. The part after 9 eats it away from its thin edges, so that it goes in wisps.
    vec2 stir = vec2(texture2D(uTex, vUv * .21 + vec2(vT.y, vT.w)).r, texture2D(uTex, vUv * .21 + vec2(vT.w, .5 - vT.y)).r) - .5;
    vec2 uv = clamp(vec2(fract(vT.w * 8.) < .5 ? vUv.x : -vUv.x, vUv.y) * .5 + .5 + stir * .11, .01, .99);
    float cell = floor(vT.w * 3.999), thick = texture2D(uSmoke, (uv + vec2(mod(cell, 2.), floor(cell * .5))) * .5).r, gone = vT.x - 9.;
    a = smoothstep(gone * .7, gone * .7 + .3, thick) * (1. - smoothstep(.8, 1., r));
    c *= mix(1., .3 + 1.25 * thick, smoothstep(.18, .5, thick)); // no dark line around the edge
  }
  else if (vT.x > 7.5) { a = max(0.0, 1.0 - r); a *= a; }
  else if (vT.x > 6.5) {
    vec2 uv = clamp(vec2(vUv.x, -vUv.y) * 0.5 + 0.5, 0.01, 0.99); vec2 n = vec2(8.0, 64.0), k = vec2(1.0 / 32.0, 1.0 / 16.0);
    a = film(vec2(0.5, 0.5), k, n, vT.w, uv); float lit = film(vec2(0.75, 0.5), k, n, vT.w, uv); c *= 0.45 + 1.1 * lit;
  } else if (vT.x > 5.5) {
    vec2 uv = clamp(vec2(mod(vT.y, 2.0) < 0.5 ? vUv.x : -vUv.x, -vUv.y) * 0.5 + 0.5, 0.01, 0.99);
    float h = vT.y < 1.5 ? film(vec2(0.0), vec2(1.0 / 16.0, 0.25), vec2(8.0, 32.0), vT.w, uv) : film(vec2(0.5, 0.0), vec2(1.0 / 32.0, 1.0 / 8.0), vec2(16.0, 64.0), vT.w, uv);
    h *= smoothstep(0.0, 0.34, 1.0 - uv.y - 2.6 * (uv.x - 0.5) * (uv.x - 0.5)); // round off the burner the film was shot on
    a = smoothstep(0.04, 0.6, h); c = vC.rgb * vec3(0.3 + 1.25 * h, 1.2 * h * h, 0.65 * h * h * h * h);
  } else if(vT.x>5.1) {
    float grain=texture2D(uTex,vUv*1.36+vT.w).r;
    vec4 drop=spatter(vUv,vT.w,c,smoothstep(.05,.31,c.r),grain,vT.x>5.3);
    c=drop.rgb; a=drop.a;
  } else { float n = texture2D(uTex, vUv * .47 + vT.w).r;
    float grain = texture2D(uTex, vUv * 2.6 - vT.w).r;
    float edge = r + .53 * (n - .5) + .24 * (grain - .5);
    if (vT.x > 5.02) { edge = max(edge, r * .8); a = 1. - smoothstep(.74, .8, edge); c *= .7 + .5 * smoothstep(.62, .8, edge) + .3 * n; } else {
    a = (1. - smoothstep(.48, .99, edge)) * (.54 + .46 * grain);
    c *= .64 + .51 * smoothstep(.18, .86, edge) + .24 * n; } }
  a *= vC.a; if (a < 0.004) discard;
  c *= mix(uLight, vec3(1.0), glow); float f = smoothstep(fogNear, fogFar, vFog); c = mix(c, fogColor, f * (1.0 - glow)); a *= 1.0 - f * 0.4;
  float thin = vT.x < 0.5 || vT.x > 8.5 ? a : 1.0; // tone dust and mist before thinning them, or their edges light up
  gl_FragColor = vec4(c * a / thin, a * (1.0 - glow * 0.85));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= thin;
}`;
function blob() {
  const n = 64, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d')!; x.fillStyle = '#808080'; x.fillRect(0, 0, n, n);
  for (let i = 0; i < 260; i++) { const r = 3 + hash(i, 5) * 11, u = hash(i, 1) * n, v = hash(i, 2) * n, g = hash(i, 3) > 0.5 ? 255 : 0; for (const a of [-n, 0, n]) for (const b of [-n, 0, n]) { const d = x.createRadialGradient(u + a, v + b, 0, u + a, v + b, r); d.addColorStop(0, `rgba(${g},${g},${g},.2)`); d.addColorStop(1, `rgba(${g},${g},${g},0)`); x.fillStyle = d; x.fillRect(u + a - r, v + b - r, r * 2, r * 2); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
/** Flames and smoke filmed from a fluid simulation: Unity Labs' free VFX image sequences (CC0), packed into one grey picture. */
function sheet() { const t = new THREE.TextureLoader().load('/fx/fire.webp'); t.flipY = false; t.format = THREE.RedFormat; t.unpackAlignment = 1; return t; }
/** Four billows of thick smoke, see public/fx/CREDITS.md. */
function billows() { const t = new THREE.TextureLoader().load('/fx/smoke.webp'); t.format = THREE.RedFormat; t.unpackAlignment = 1; return t; }
const PUFF = 0, FLAME = 1, DROP = 1.8, CHIP = 2, SPARK = 3, RING = 4, POOL = 5, /** one with a clean, wet edge */ WET = 5.05, FINE = 5.2, LARGE = 5.4, FIRE = 6, SMOKE = 7, HALO = 8, BILLOW = 9, GROUND = 0.03, /** the light after a sword lies this far behind it, so that no head is ever under it: see far in VERT */ BEHIND = -8.5, /** and so does the thin line that stands for it from where the whole battle is seen */ LINE = -9.5, /** but hardly at all where it goes on down to the grass, or that hides it */ LOW = -11;
const EARTH = ['#4d3a26', '#66503a', '#3b2d1e', '#4a3b28'], WOOD = ['#d9ab6d', '#b98548', '#8a5c34'], STONE = ['#c4beae', '#a39d90', '#8a857c'], DUST = ['#b7a886', '#a69878', '#c6b998'], lin = (h: string) => new THREE.Color(h);
export const cBLOOD = [lin('#9a1512'), lin('#7c0f0d'), lin('#b5211a')];
const cPOWDER = [lin('#b9b2a4'), lin('#98907f'), lin('#cfc8b8')], cWOOD = WOOD.map(lin), cSTONE = STONE.map(lin), cDUST = DUST.map(lin), cSAND = [lin('#d8bd84'), lin('#c4a76e'), lin('#e3cd9b')], cEARTH = EARTH.map(lin), cSTEAM = [lin('#e6ebea')], cROPE = [lin('#d8c79a')], cWATER = [lin('#bcd6d8'), lin('#dfeced')], cSMOKE = [lin('#2c2725'), lin('#3a3431')], cSHADE = lin('#787f8b'), cCROWN = lin('#fffdf8').multiplyScalar(1.5), cHUE = lin('#fff'), cBURST = lin('#ffb85c').multiplyScalar(5), cCLAY = [lin('#b4552f'), lin('#8f4023'), lin('#cb7248')], cHEARTH = [lin('#cfc9bf'), lin('#b9b3aa')], cRUNE = [lin('#8fffd4'), lin('#53ffbe')], cLEAF = [lin('#5d7a3a'), lin('#7d9a4c'), lin('#d9d3e6')], cPALE = [lin('#8acbae'), lin('#b9b39a')], cFIRE = [lin('#ff8a1e'), lin('#ff5a12')], cGLOW = [lin('#ffc24a'), lin('#ff8a2a')], cMORTAR = [lin('#fff0c8'), lin('#ffd98a')], DRIED = lin('#4a0e0b'), WHITE = lin('#fff');
type Cols = THREE.Color[];
const SHARDS = ['#d3e9f3', '#a9d2e6', '#7fb9d6'], POWDER = ['#e4edf2', '#d3e0e8', '#f0f5f8'], SLUSH = ['#9fb6c4', '#c3d3dc', '#879fae', '#b3c6d1'];
/** In the ice land walls burst into shards, feet kick up snow and spades turn slush. Everything else keeps its colours. */
export function snowbound(icy: boolean) {
  const paint = (cols: Cols, warm: string[], cold: string[]) => cols.forEach((c, i) => c.set((icy ? cold : warm)[i]));
  paint(cSTONE, STONE, SHARDS); paint(cDUST, DUST, POWDER); paint(cEARTH, EARTH, SLUSH);
}
/** Blood hanging in the air is darker than drops of it. */
/** What is left in a dead bear: nearly black, and too thick to spurt. */
const cFOUL = [lin('#1f0f0c'), lin('#150b0a'), lin('#2c1510')];
const cCLOD = [lin('#5a4630'), lin('#6e573b'), lin('#46362a')];
const cFOAM = [lin('#f4fafa'), lin('#dcebed')];
const cSPRAY = [lin('#a3130d'), lin('#6d0c0b'), lin('#c41c12')], cMIST = cBLOOD.map(c => c.clone().multiplyScalar(0.4)), /** as it leaves the wound */ cFRESH = lin('#cf1c14'), RUNS = new THREE.Color();

/** Which way the blood of a wound goes: on with the blade or the club, like what it took off. */
export const splashed = (f: Fate | undefined, w: Wound, p: Float32Array) => f?.maul?.toward /* what is torn off bleeds after the beast that has it */ || f?.seat?.way /* or after the head */ || (f?.swung && f.at ? f.at[3] + f.swung : Math.atan2(2 * (p[4] * p[6] + p[3] * p[5]), 1 - 2 * (p[3] * p[3] + p[4] * p[4]))) + w.yaw;
/** Ticks before it takes hold of a wall that it plants its forepaws to stop. */
const BRAKES = 23;
/** The tick at which a zombie bear that comes to a wall at full run plants its forepaws, or -1. buf is left with its pose then. */
export function planted(r: Recording, e: Recording['events'][number], buf: Float32Array) {
  const at = e.tick - BRAKES, slot = e.claws && indexOf(r).slot.get(e.id); if (slot === undefined || r.bodies[slot].type !== 'zombear' || at < 6 || !pose(r, slot, at - 6, frameAt(r, at - 6), buf)) return -1;
  const x = buf[0], z = buf[2]; pose(r, slot, at, frameAt(r, at), buf); return Math.hypot(buf[0] - x, buf[2] - z) < .25 ? -1 : at; // it came at a walk
}
const HE = new Float32Array(POSE);
/** The blow is noted in the heart of the post: where the wood flies from is its face, on the side of whoever strikes. */
function bark(r: Recording, e: { from: number; to: number; tick: number }, at: readonly number[]) {
  if (!pose(r, e.from, e.tick, frameAt(r, e.tick), HE)) return at; const x = HE[0] - at[0], z = HE[2] - at[2], by = (r.bodies[e.to]!.dims[0] + .04) / Math.max(.1, Math.hypot(x, z)); return [at[0] + x * by, at[1], at[2] + z * by];
}
/** Where each drop left a warg's teeth, by the bite and the tick. */
const MOUTHS = new WeakMap<object, Map<number, [number, number, number]>>();
/** Whoever a blade beheads stoops over his guard: his neck is a little ahead of him and lower. */
/** Where the battle has a body, or where it is drawn if that is somewhere else. */
const pose = (r: Recording, slot: number, tick: number, fi: number, out: Float32Array) => recorded(r, slot, tick, fi, out) && (LAIDS.get(r)?.get(slot)?.(tick, out), true);
const stooped = (f: Fate, p: number[]) => { if (f.swung && !f.flung && f.at && !f.seat) { p[0] += Math.sin(f.at[3]) * .24; p[1] -= .14; p[2] += Math.cos(f.at[3]) * .24; } return p; };
const PATH = new Float32Array(POSE);
export class Particles {
  mesh: THREE.InstancedMesh; /** all that does not shine, drawn apart so that warm ground seen through it is not taken for fire */ private soft: THREE.InstancedMesh; private sn = 0; private hn = 0; private sa: THREE.InstancedBufferAttribute[]; /** blood, chips and all that is hard among what does not shine: the dust is drawn over it */ private b: Float32Array[]; private sb: Float32Array[]; private ha = [0, 1, 2, 3].map(() => new Float32Array(4 * 6000)); arrows = new Batch(arrowGeo(), { cap: 128 }); private n = 0; private a: THREE.InstancedBufferAttribute[]; private cap = 6000; reduced = false; private fragments = 0; density = 1; /** blood and gore */ gore = false; private buf = new Float32Array(POSE); private trails = new WeakMap<Wound, { fi: number; at: [number, number, number, number][] }>();
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private d = new THREE.Vector3(); private one = new THREE.Vector3(1, 1, 1); private up = new THREE.Vector3(0, 1, 0);
  constructor() {
    const g = new THREE.PlaneGeometry(1, 1), sg = g.clone(), mk = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.a = [mk(), mk(), mk(), mk()]; this.sa = [mk(), mk(), mk(), mk()]; this.b = this.a.map(a => a.array as Float32Array); this.sb = this.sa.map(a => a.array as Float32Array); ['iP', 'iV', 'iC', 'iT'].forEach((k, i) => { g.setAttribute(k, this.a[i]); sg.setAttribute(k, this.sa[i]); });
    const look: THREE.ShaderMaterialParameters = { vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...bloodMaps, uTex: { value: blob() }, uFire: { value: sheet() }, uSmoke: { value: billows() }, ...air, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 100 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor /* over 1 tells the last pass where fire is */ }, mat = new THREE.ShaderMaterial(look), smat = new THREE.ShaderMaterial({ ...look, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }); smat.uniforms = mat.uniforms;
    this.mesh = new THREE.InstancedMesh(g, mat, this.cap); this.mesh.frustumCulled = false; this.mesh.raycast = () => {}; this.mesh.renderOrder = 5; this.mesh.count = 0;
    this.soft = new THREE.InstancedMesh(sg, smat, this.cap); this.soft.frustumCulled = false; this.soft.raycast = () => {}; this.soft.renderOrder = 5; this.soft.count = 0; this.mesh.add(this.soft);
    this.soft.onBeforeRender = gl => { smat.blendSrcAlpha = gl.getRenderTarget()?.depthTexture ? THREE.ZeroFactor : THREE.OneFactor; }; // tells the last pass how much it hides, but never makes a hole in the page
  }
  put(type: number, x: number, y: number, z: number, size: number, c: THREE.Color, alpha: number, glow = 0, rot = 0, seed = 0, vx = 0, vy = 0, vz = 0, stretch = 0) {
    const soft = !glow /* a drop of blood or a chip over something red would be taken for fire as well */, hard = soft && type !== PUFF && type < BILLOW; if ((soft ? this.sn + this.hn : this.n) >= this.cap || alpha <= 0.004 || size <= 0) return; const o = (hard ? this.hn++ : soft ? this.sn++ : this.n++) * 4, B = hard ? this.ha : soft ? this.sb : this.b, P = B[0], V = B[1], C = B[2], T = B[3];
    P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = size; V[o] = vx; V[o + 1] = vy; V[o + 2] = vz; V[o + 3] = stretch; C[o] = c.r; C[o + 1] = c.g; C[o + 2] = c.b; C[o + 3] = alpha; T[o] = type; T[o + 1] = rot; T[o + 2] = glow; T[o + 3] = seed;
  }
  // Share four recent impacts with the water normal pass. Rebuilt by play()
  // on every seek, including when moving backwards or stepping a single frame.
  readonly ripples = new Float32Array(16);
  rippleCount = 0;
  /** Where it is seen from: thick smoke is drawn from the back to the front. */
  readonly eye = new THREE.Vector3(); /** the way to the sun */ readonly sun = new THREE.Vector3(-11, 16, 8).normalize();
  /** Tells the glow what shines among all this. */
  shine(glow: Glow) { glow.sparks(this.a[0].array, this.a[1].array, this.a[2].array, this.a[3].array, this.n); }
  begin() { this.rippleCount = this.fragments = this.n = this.sn = this.hn = 0; this.arrows.begin(); }
  end() { if (this.hn) { const h = this.hn * 4; this.sa.forEach((a, i) => { const to = a.array as Float32Array; to.copyWithin(h, 0, this.sn * 4); to.set(this.ha[i].subarray(0, h)); }); this.sn += this.hn; this.hn = 0; }
    this.mesh.count = this.n; this.soft.count = this.sn; this.mesh.visible = this.n + this.sn > 0; for (const [n, set] of [[this.n, this.a], [this.sn, this.sa]] as const) if (n) for (const a of set) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } this.arrows.end(); }

  // ---- bursts: s is seconds since the burst ----
  /** Blood off the edge of a blade: fine drops drawn out along the way they fly. */ private fine = false;
  chips(p: readonly number[], s: number, key: number, n: number, cols: Cols, v: number, size: number, dx = 0, dy = 0, dz = 0, streak = 0) {
    if (s < 0) return;
    if (cols === cBLOOD) { n *= 1.7; size *= 0.58; s += 0.03; } // drops, not petals, and out through the skin by the first picture
    const g = cols === cBLOOD ? 13 : cols === cFOUL ? 7 : 4.9; // and heavy ones
    n = Math.ceil(n * this.density * (this.reduced ? .2 : 1)); for (let i = 0; i < n; i++) {
      const life = 0.7 + hash(key, i * 5) * 1.3; if (s > life) continue; const a = hash(key, i * 5 + 1) * 6.283, k = v * (0.3 + hash(key, i * 5 + 2) * 0.9), vy = v * (0.25 + hash(key, i * 5 + 3) * 0.85) + dy, vx = Math.cos(a) * k * 0.6 + dx, vz = Math.sin(a) * k * 0.6 + dz;
      let t = s, y = p[1] + vy * s - g * s * s; if (y < GROUND) { if (p[1] < 0) continue; /* out of the water and back into it */ t = (vy + Math.sqrt(vy * vy + 4 * g * Math.max(0, p[1] - GROUND))) / (2 * g); y = GROUND; }
      const wet = t < s && cols === cBLOOD ? 1 - (s - t) * 4 : 1; if (wet <= 0) continue; // a drop is part of the stain a quarter of a second after it falls
      if (this.fragments >= (this.reduced ? 12 : this.gore ? 340 : 96)) return;
      this.fragments++;
      if (streak) {
        const drop = .28 + hash(key, i * 5 + 4);
        this.put(DROP, p[0] + vx * t, y, p[2] + vz * t, size * drop, cols[i % cols.length], Math.min(wet, (life - s) * 4), 0, 0, 0, vx, vy - 2 * g * t, vz, t < s ? 0 : streak * drop / (1 + 3 * t));
        continue;
      }
      if (this.fine && cols === cBLOOD) { this.put(SPARK, p[0] + vx * t, y, p[2] + vz * t, size * (.24 + .8 * hash(key, i * 5 + 4) ** 3), cols[i % cols.length], Math.min(wet, (life - s) * 4), 0, 0, 0, t < s ? .01 : vx, t < s ? 0 : vy - 2 * g * t, t < s ? 0 : vz, t < s ? 0 : .006); continue; }
      this.put(CHIP, p[0] + vx * t, y, p[2] + vz * t, size * (0.5 + hash(key, i * 5 + 4)), cols[i % cols.length], Math.min(wet, (life - s) * 4), 0, i + (t < s ? 0 : s * 9 * (i % 2 ? 1 : -1)), i % 3);
    }
  }
  dust(p: readonly number[], s: number, key: number, n: number, cols: Cols, spread: number, size: number, alpha = 0.5, rise = 0.5, life = 1.6) {
    n = Math.ceil(n * this.density * (this.reduced ? .25 : 1)); for (let i = 0; i < n; i++) {
      const L = life * (0.6 + hash(key, i * 4) * 0.7), u = s / L; if (u > 1) continue; const a = hash(key, i * 4 + 1) * 6.283, k = spread * (0.35 + hash(key, i * 4 + 2) * 0.8) * (1 - (1 - u) ** 3), h = hash(key, i * 4 + 3);
      this.put(PUFF, p[0] + Math.cos(a) * k, Math.max(0.08, p[1] + rise * u * (0.3 + h) + 0.1), p[2] + Math.sin(a) * k, size * (0.45 + u * 1.2) * (0.7 + h * 0.6), cols[i % cols.length], alpha * Math.min(1, s * 14) * (1 - u) ** 1.6, 0, a + u * (h - 0.5), h);
    }
  }
  /** Smoke somebody can hide in: billows that fill the very shape the sim says nobody sees through, light on top and dark below. */
  private cloud(p: readonly number[], s: number, key: number, c: Cloud) {
    const f = plume(c, s), n = this.reduced ? 24 : 56, puffs: number[][] = [], S = this.sun; if (!f.density) return;
    const wane = 1 - f.density, roll = 2.7 * (1 - Math.exp(-s * .55)) + .16 * s, shown = Math.min(1, s * 12);
    for (let i = 0; i < n; i++) {
      // One great ring that turns over: up through the middle, out on top, down the outside. Nothing starts over, so nothing pops.
      const h = hash(key, i + 117), a = i * 2.4 + s * .05, q = Math.sqrt((i * .7549 + h * .1) % 1), at = i * 1.9 - roll * (1.15 - .4 * q), lobe = 1 + .13 * Math.sin(a * 3 + key) + .07 * Math.sin(a * 5 - key);
      const low = i % 4 === 0, r = f.radius * (low ? .25 + .52 * q : .45 + .4 * q * Math.cos(at)) * lobe * (1 + .16 * wane), x = f.dx + r * Math.cos(a), z = f.dz + r * Math.sin(a), room = boundary(c, x, z) - Math.hypot(x, z); if (room <= 0) continue;
      const size = Math.min(room, (low ? .36 : .27 + .33 * h * h) * f.height * (this.reduced ? 1.2 : 1) * (1 + .22 * wane)), y = low ? size * (.45 + .2 * h) : Math.max(size * .42, (.45 + .37 * q * Math.sin(at)) * f.height * lobe + wane * wane * (.35 + .9 * h));
      const lit = .5 + .72 * (S.x * r * Math.cos(a) / f.radius + S.y * (y / f.height - .5) * 1.7 + S.z * r * Math.sin(a) / f.radius);
      puffs.push([x, y, z, size, h, i, lit, (p[0] + x - this.eye.x) ** 2 + (p[1] + y - this.eye.y) ** 2 + (p[2] + z - this.eye.z) ** 2]);
    }
    puffs.sort((a, b) => b[7] - a[7]);
    if (s < 1.7 && !this.reduced) this.streamers(p, s, key, c);
    if (!this.reduced) for (let i = 0; i < 12; i++) { // thin haze round its foot
      const h = hash(key, i + 401), a = i * 2.4, r = f.radius * (.62 + .3 * h), x = f.dx + r * Math.cos(a), z = f.dz + r * Math.sin(a), room = boundary(c, x, z) - Math.hypot(x, z);
      if (room > 0) this.put(PUFF, p[0] + x, p[1] + .3, p[2] + z, Math.min(room, .75 + .5 * h), cSHADE, .42 * shown * Math.sqrt(f.density), 0, a + s * .1, h);
    }
    for (const [x, y, z, size, h, i, lit] of puffs)
      this.put(BILLOW + Math.min(.95, wane * (.7 + .45 * h)), p[0] + x, p[1] + y, p[2] + z, size, cHUE.lerpColors(cSHADE, cCROWN, Math.max(0, Math.min(1, lit))).lerp(cBURST, this.reduced ? 0 : .8 * Math.max(0, 1 - s / .28)), shown * (.4 + .52 * f.density), 0, (h - .5) * .9 + (i % 2 ? .16 : -.16) * roll, h);
  }
  /** The first moment: threads of smoke shot out like the spokes of a fan, that stop dead in the air, hang and grow soft. */
  private streamers(p: readonly number[], s: number, key: number, c: Cloud) {
    if (s < .16) { this.put(HALO, p[0], p[1] + .15, p[2], .5 + 5 * s, cGLOW[0], .8 * (1 - s / .16), .9); this.sparks(p, s, key, 14, cGLOW, 4.5, .2); }
    for (let i = 0; i < 110; i++) {
      const h = hash(key, i + 503), a = i * 2.4 + h, rise = .3 + 1.15 * hash(key, i + 607), out = Math.cos(rise), dx = out * Math.cos(a), dz = out * Math.sin(a), room = boundary(c, dx, dz);
      const reach = Math.min(room / Math.max(.05, out), 1.3 + 2.7 * h * hash(key, i + 709) ** .5) * (1 - Math.exp(-s * 13)), fade = 1 - s / (.8 + .9 * h); if (fade <= 0) continue;
      const near = reach * .1, mid = (near + reach) / 2, up = Math.sin(rise), fall = .35 * s * s;
      this.put(PUFF, p[0] + dx * mid, p[1] + up * mid - fall, p[2] + dz * mid, (.02 + .02 * h + .13 * s) * (1 + s), cCROWN, .9 * fade / (1 + 2.2 * s), 0, 0, h, dx, up, dz, (reach - near) / 2);
    }
  }
  sparks(p: readonly number[], s: number, key: number, n: number, cols: Cols, v: number, life = 0.6, g = 6, far = 0) {
    for (let i = 0; i < n; i++) { const L = life * (0.5 + hash(key, i * 4)), u = s / L; if (u > 1) continue; const a = hash(key, i * 4 + 1) * 6.283, k = v * (0.4 + hash(key, i * 4 + 2)), vy = v * (0.2 + hash(key, i * 4 + 3)), vx = Math.cos(a) * k * 0.7, vz = Math.sin(a) * k * 0.7; this.put(SPARK, p[0] + vx * s, Math.max(GROUND, p[1] + vy * s - (g / 2) * s * s), p[2] + vz * s, 0.028, cols[i % cols.length], 1 - u, 1, far, 0, vx, vy - g * s, vz, 0.025); }
  }
  // A falling drop disappears into the surface. Ground debris would
  // instead come to rest on an invisible shelf above the moat.
  /** Behind a swimming bear the water stays troubled between its strokes: ripples left where it was, fainter than a splash. */
  private wakes(r: Recording, tick: number) {
    if (this.reduced) return;
    for (const b of r.bodies) if (b?.type === 'zombear' && alive(b, tick)) for (let at = Math.floor(tick / WAKE) * WAKE; at > tick - 3 * WAKE && at >= b.born && this.rippleCount < 4; at -= WAKE) {
      if (!pose(r, b.slot, at, frameAt(r, at), afloat) || sole(afloat, b.dims) > -.2 || !r.scenario.moats!.some(m => inRect(m, afloat[0], afloat[2]))) break;
      this.ripples.set([afloat[0], afloat[2], (tick - at) / HZ, .62], 4 * this.rippleCount++);
    }
  }
  private level?: number;
  private splash(p: readonly number[], age: number, key: number, power: number) {
    if (age > 1.6) return;
    if (!this.reduced && age < 1.3 && this.rippleCount < 4) {
      const offset = this.rippleCount++ * 4;
      this.ripples[offset] = p[0];
      this.ripples[offset+1] = p[2];
      this.ripples[offset+2] = age;
      this.ripples[offset+3] = power;
    }
    const water = (this.level ?? MOAT.water) + .009;
    for (let i = 0; i < 3; i++) {
      const t = age - i * .135;
      if (t < 0) break;
      const fade = Math.max(0, 1 - t / 1.3);
      this.put(RING, p[0], water, p[2], (.14 + 1.65 * t) * power, cWATER[i % 2], .48 * fade * fade, 0, 0, i * .33);
      if (i === 0) this.put(RING, p[0], water, p[2], (.22 + 1.55 * t) * power, cWATER[1], .34 * fade ** 3, 0, 0, .76);
    }
    if (age > 1) return;
    if (power > .7) this.whiteWater(p[0], water, p[2], age, key + 7, power);
    for (let i = 0; i < 32 * power * this.density; i++) {
      const angle = hash(key, i * 3) * 2 * Math.PI;
      const speed = (1.4 + hash(key, i * 3 + 1) * 2.5) * power;
      const flight = speed / 4.9, t = Math.min(age, flight);
      const outward = .45 + hash(key, i * 3 + 2) * 1.3, radius = .08 + t * outward;
      const x = p[0] + Math.cos(angle) * radius, z = p[2] + Math.sin(angle) * radius;
      if (age < flight) {
        const size = (.012 + .017 * hash(key + 1, i)) * power;
        this.put(SPARK, x, water + (speed - 4.9 * t) * t, z, size, cWATER[i % 2], .75,
          0, 0, 0, outward * Math.cos(angle), speed - 9.8 * t, outward * Math.sin(angle), .013);
      } else if (i % 4 === 0 && age - flight < .25) {
        const u = (age - flight) * 4;
        this.put(RING, x, water, z, .035 + .19 * u, cWATER[0], .22 * (1 - u));
      }
    }
  }
  /** What a man or a boulder throws up: a crown of white water that stands for a moment and falls back, the higher the heavier. */
  private whiteWater(x: number, y: number, z: number, age: number, key: number, power: number) {
    const n = Math.ceil(64 * power * this.density * (this.reduced ? .25 : 1));
    for (let i = 0; i < n; i++) {
      const h = hash(key, i * 4), foam = i % 4 === 0, up = (foam ? .9 + h : 1.5 + 2.7 * h) * Math.sqrt(power), flight = up / 4.9, t = Math.min(age, flight), a = hash(key, i * 4 + 1) * 6.283, v = (foam ? 1.3 : 1.25 - .8 * h) * power, out = .16 * power + t * v;
      const left = age < flight ? 1 : foam ? 1 - (age - flight) * 2.5 : 0; if (left <= 0) continue; // the drops are gone where they fall, the foam lies on the water for a moment
      const px = x + Math.cos(a) * out, py = y + .02 + (up - 4.9 * t) * t, pz = z + Math.sin(a) * out, w = .6 + .8 * hash(key, i * 4 + 2);
      if (foam) this.put(PUFF, px, py, pz, (.07 + .07 * Math.min(1, age * 3)) * w * power, cFOAM[1], .6 * left, 0, a, h);
      else this.put(SPARK, px, py, pz, .034 * w * power, cFOAM[i % 2], .9, 0, 0, 0, v * Math.cos(a), up - 9.8 * t, v * Math.sin(a), .035);
    }
  }
  /** A keg of powder: the flash, then a ball of fire, and only out of that the smoke. */
  private blast(p: readonly number[], s: number, k: number) {
    const flash = 1 - s / .13, fire = s / .5; if (flash > 0) { this.put(HALO, p[0], p[1], p[2], this.reduced ? 1 : 1.5, cMORTAR[0], (this.reduced ? .4 : .85) * flash, 1); this.put(PUFF, p[0], Math.max(p[1], .8 + 3 * s), p[2], .75 + 3 * s, WHITE, flash, 1); }
    if (fire < 1) for (let i = 0; i < (this.reduced ? 5 : 11); i++) { const a = i * 2.4 + k, out = (i ? .25 + .75 * hash(k, 40 + i) : 0) * (1 - (1 - fire) ** 3), up = (.2 + .9 * hash(k, 60 + i)) * fire, wide = .3 + .5 * Math.sqrt(fire); this.put(PUFF, p[0] + Math.cos(a) * out, Math.max(wide * .95, p[1] - .2 + up + (i % 3) * .3 * fire), p[2] + Math.sin(a) * out, wide, fire < .25 ? cMORTAR[1] : fire < .55 ? cGLOW[i % 2] : cFIRE[i % 2], .95 * (1 - fire) ** .7, 1, a, hash(k, i)); }
    this.sparks(p, s, k, 30, cGLOW, 6, .7, 1.4); this.chips(p, s, k, 16, cWOOD, 5.5, .06); const late = s - .16; if (late <= 0) return;
    // powder smoke is pale and comes in lumps: seven of them round the keg, two with soot in them, each going its own way
    for (let i = 0; i < 7; i++) { const a = i * 2.4 + k, o = i ? .42 : 0, far = o + late * (.5 + .5 * hash(k, 70 + i)) * Math.exp(-late); this.dust([p[0] + Math.cos(a) * far, p[1] - .35 + i % 3 * .42, p[2] + Math.sin(a) * far], late, k + i * 11, 5, i % 4 === 1 ? cSMOKE : cPOWDER, .95, .82, (i % 4 === 1 ? .5 : .85) * Math.min(1, late * 5), 1.1 + .3 * (i % 3), 2.4); }
    this.dust([p[0], .1, p[2]], late, k + 5, 14, cDUST, 3.4, .8, .35, .3, 1.4);
  }
  /** The end of a fuse as it burns: a white point in a glow, sparks that fly off it and a thread of smoke. */
  private spits(f: { x: number; y: number; z: number }, time: number) {
    const on = .8 + .2 * Math.sin(time * 47), n = 8; this.put(HALO, f.x, f.y, f.z, .075 * on, cGLOW[0], .55, 1); this.put(HALO, f.x, f.y, f.z, .026, WHITE, 1, 1);
    for (let j = 0; j < (this.reduced ? 3 : n); j++) { const c = time / .24 + j / n, id = Math.floor(c), t = (c - id) * .24, a = hash(id, j) * 6.283, v = .5 + .8 * hash(id, j + 31), up = 1.5 * hash(id, j + 57); this.put(SPARK, f.x + Math.cos(a) * v * t, f.y + (up - 4.9 * t) * t, f.z + Math.sin(a) * v * t, .017, cMORTAR[j % 2], 1 - t / .24, 1, 0, 0, v * Math.cos(a), up - 9.8 * t, v * Math.sin(a), .022); }
    for (let j = 0; j < (this.reduced ? 1 : 4); j++) { const u = (time * 1.3 + j / 4) % 1; this.put(PUFF, f.x + .08 * Math.sin(j * 2 + time), f.y + .05 + .55 * u, f.z, .03 + .08 * u, cPOWDER[j % 3], .3 * (1 - u), 0, u * 2, j / 4); }
  }
  /** The fuse of a demolitionist's barrel: it burns down toward the bung while the barrel falls, lies there or flies. */
  private lit(b: BodyMeta, r: Recording, tick: number) {
    const q = this.buf; if (tick < b.born || tick >= b.died || !pose(r, b.slot, tick, frameAt(r, tick), q)) return; const at = keg.fromArray(q, 3).multiply(LAID), left = 1 - .35 * Math.min(1, (tick - b.born) / HZ / FUSE);
    const tip = fuse.copy(FUSE_TIP).multiplyScalar(left).applyQuaternion(at); tip.x += q[0]; tip.y += q[1]; tip.z += q[2]; this.spits(tip, tick / HZ + b.slot);
  }
  /** What held the join that is breaking now. Lines and catches have none. */
  private kind?: string;
  private readonly way = { x: 0, y: 0, z: 0 };
  private event(e: SimEvent, s: number, k: number) {
    const way = this.way, gust = 1.3 * (1 - Math.exp(-s * 3)); // dust goes the way of the blow and slows
    const p = e.pos, stone = /^(stone|block|wedge)/.test(e.id), w = Math.min(1.6, 0.8 + (e.power ?? 0) * 0.0002);
    switch (e.type) {
      case 'strain':
        // Strain is independently recorded. An impact alone never earns a warning.
        if (treatment(4) && !this.reduced) {
          const pulse = strainPulse(s * HZ);
          this.put(RING, p[0], p[1], p[2], .19 + .18 * pulse, cGLOW[0], .88 * pulse, .58);
          this.put(HALO, p[0], p[1], p[2], .38, cGLOW[0], .52 * pulse, .82);
        }
        if (e.masonry) { this.dust(p, s, k, 11, cSTONE, 0.85, 0.8); this.chips(p, s, k, 15, cSTONE, 2.8, 0.07); break; }
        this.dust(p, s, k, 9, cDUST, 0.32, 0.38, 0.55, 0.34); this.chips(p, s, k, 6, cROPE, 1.3, 0.024); break;
      case 'smoulder':
        if (e.cloud) {
          this.cloud(p, s, k, e.cloud);
          break;
        }
        if (e.smokeBomb) {
          this.dust(p, s, k, 24, cSMOKE, 1.55, 1.05, .82, .85, 2.1);
          this.dust(p, s, k + 17, 14, cPOWDER, 2, .78, .6, .45, 1.7);
          break;
        } // a fuse spits and a cracked bell shakes the dust up: neither burns like a house
        if (e.id.startsWith('powderGoblin')) break; /* what burns is the fuse on its back, see spits */
        if (e.id.startsWith('necromancer')) { this.dust([p[0], .08, p[2]], s, k, 10, cDUST, 1.6, .4, .3, .15, 1.2); break; }
        this.dust(p, s, k, 14, cSMOKE, 0.42, 0.8, 0.5, 2.1, 2.5); break;
      case 'ruin': case 'wrecked': {
        if (!isBuilding(e.id.split('-')[0])) { this.dust(p, s, k, 22, cDUST, 2.2, 1.2, .5, .9, 2.4); this.chips(p, s, k, 40, cWOOD, 5, .09); break; }
        // dust where it breaks, then a wider, slower cloud along the ground as the roof and the walls land
        const all = e.type === 'wrecked', low = [p[0], .25, p[2]], land = s - (all ? .75 : .45);
        this.dust(p, s, k, 18, cDUST, 1.9, .9, .55, .5, 1.9); this.chips(p, s, k, all ? 40 : 18, cWOOD, all ? 5 : 3.6, .085);
        if (land > 0) { this.dust(low, land, k + 31, all ? 26 : 16, cDUST, all ? 3.2 : 2.6, 1.25, .5, .35, 2.3); this.chips(low, land, k + 57, all ? 16 : 9, cWOOD, 2.4, .06); }
        break;
      }
      case 'split':
        if (e.how === 'fire') { // it burnt through and dropped: smoke, sparks and flakes of charcoal
          this.dust(p, s, k, 8, cSMOKE, .6, .5, .4, 1.1, 1.8); this.sparks(p, s, k, this.reduced ? 5 : 20, cGLOW, 2.2, 1.1, 3); this.chips(p, s, k, (treatment(4) ? 8 : 4) * w, cSMOKE, 1.6, .045); break;
        }
        if (e.how === 'axe') { // clean chips, hardly any dust
          this.dust(p, s, k, 5, cDUST, .4, .35, .3, .3, .9); this.chips(p, s, k, (treatment(4) ? 16 : 7) * w, cWOOD, 2.2, .06, way.x * .9, -.4, way.z * .9); break;
        }
        this.dust(p, s, k, 12, cDUST, .8, .5, .42, .4, 1.1); this.dust([p[0] + way.x * gust, p[1], p[2] + way.z * gust], s, k + 3, 7, cDUST, .7, .6, .3, .4, 1.3);
        this.chips(p, s, k, (treatment(4) ? 12 : 6) * w, cWOOD, 2.6, .05, way.x * 1.8, -.4, way.z * 1.8);
        break;
      case 'fracture':
        if (e.masonry?.fallen) {
          const { c, h } = e.masonry.fallen;
          const y = c[1] - h[1], span = Math.min(3.6, h[0] + 1);
          this.dust(c, s, k, 24, cSTONE, span, 2.2, 0.58, 0.8, 1.9);
          for (let j = 0; j < 3; j++) {
            const age = s - Math.sqrt((0.2 + 0.6 * j) * h[1] / 4.905);
            if (age > 0) this.dust([c[0], y, c[2]], age, k + 77 * j, 15, cDUST, span, 2.6, 0.64, 1.3, 1.8);
          }
        }
        const made = e.observed.startsWith('Smoke pot') ? cCLAY : cSTONE;
        this.dust(p, s, k, 12, made, 1.2, 0.75, 0.5); this.dust([p[0] + way.x * gust, p[1], p[2] + way.z * gust], s, k + 3, 7, made, .8, .8, .36, .4, 1.3); this.chips(p, s, k, 15 * w, made, 2.7, .068, way.x * 1.8, -.5, way.z * 1.8); this.sparks(p, s, k, 8, cMORTAR, 3); break;
      case 'chip': {
        const wood = /^(post|beam|brace)/.test(e.id);
        this.dust(p, s, k, 4, wood ? cDUST : cSTONE, .4, .3, .4, .3, .8);
        this.chips(p, s, k, this.reduced ? 3 : 8, wood ? cWOOD : cSTONE, 2.4, .03, way.x, -.2, way.z); break;
      }
      case 'release':
        if (this.kind) {
          if (!this.reduced && s < .2) this.put(HALO, p[0], p[1], p[2], .3 + 2.4 * s, cGLOW[0], .75 * (1 - s / .2) ** 2, .9);
          if (this.kind === 'iron') { this.sparks(p, s, k, this.reduced ? 5 : 18, cGLOW, 4.2, .5, 9); this.chips(p, s, k, 5, cWOOD, 2.2, .03); this.dust(p, s, k, 4, cDUST, .3, .26, .3, .2, .6); }
          else if (this.kind === 'rope') { this.chips(p, s, k, 16, cROPE, 2.4, .034, 0, .2); this.dust(p, s, k, 7, cROPE, .42, .24, .38, .2, .7); }
          else { this.dust(p, s, k, 14, cSTONE, .9, .5, .5, .3, 1.3); this.chips(p, s, k, 14, cSTONE, 2.2, .045); }
          break;
        }
        if (stone) { this.dust(p, s, k, 5, cSTONE, 0.5, 0.35, 0.4); this.sparks(p, s, k, 9, cMORTAR, 2.4, 0.5); } else this.chips(p, s, k, treatment(4) ? 5 : 2, cROPE, 1.9, .035, 0, -.5); break;
      case 'chop':
        if (e.haul) break; // Only the actual rupture sheds rope fibres.
        if (/^(stone|block|wedge)-/.test(e.other ?? '')) {
          if (e.power) {
            this.chips(p, s, k, this.reduced ? 4 : 11, cSTONE, 2.8, .04);
            this.dust(p, s, k, 6, cSTONE, .45, .4, .38, .6, .65);
          }
          break;
        }
        if (e.id.startsWith('vanguard')) { if (e.other?.startsWith('golem')) { this.chips(p, s, k, this.reduced ? 3 : 10, cSTONE, 2.4, .045); this.sparks(p, s, k, this.reduced ? 2 : 6, cGLOW, 2.4, .35); } break; } // a neck is no wood
        if (e.power) {
          this.chips(p, s, k, 13, cWOOD, 3, .055);
          this.dust(p, s, k, 7, cDUST, .48, .4, .42, .68, .65);
        } else this.chips(p, s, k, 7, cWOOD, 2.1, 0.042, 0, 0.5, 1.1);
        break;
      case 'splash': this.splash(p, s, k, e.id.startsWith('zombear') ? e.power ?? 1 : 1); break;
      case 'slam': if (e.id.startsWith('siegeGiant') || e.id.startsWith('troll')) break; /* his fall raises its own dust */ if (e.id.startsWith('wyvern')) { this.heap(p, s, k); break; } if (e.id.startsWith('reliefCavalry')) { const low = [p[0], .15, p[2]]; this.dust(low, s, k, 7, cDUST, 2.2, .5, .3, .3, 1); this.chips(low, s, k, this.reduced ? 3 : 16, cDUST, 4.2, .06); break; } /* turf and a little dust, so the men who are thrown can be seen */ this.slam(p, s, k, e.power ?? 1, e.id.startsWith('dornak')); break;
      case 'blast': this.blast(p, s, k); if ((e.power ?? 1) > 1.2) { const wide = .9; for (let i = 0; i < 3; i++) { const a = i * 2.1 + k; this.blast([p[0] + Math.cos(a) * wide, p[1] + .25 * i, p[2] + Math.sin(a) * wide], s - .03 * (i + 1), k + 31 * (i + 1)); } } break; // a whole barrel of it
      case 'skid': this.dust(p, s, k, (e.power ?? 0) < .05 ? 4 : this.reduced ? 5 : 14, cDUST, .9, .3, .5, .35, 1); break;
      case 'boot': if (!e.inferred) { this.dust(p, s, k, 9, cDUST, .8, .4, .5, .3, 1); this.chips(p, s, k, this.reduced ? 1 : 4, cWOOD, 2.2, .03); } break;
      case 'mine': { const step = e.hole!.step, low = [p[0], p[1] + .1, p[2]];
        if (step === 'stroke') { this.chips(low, s, k, 9, cEARTH, 2.2, .045, 0, 1.6); this.dust(low, s, k, 3, cDUST, .5, .3, .35, .3, .7); }
        else if (step === 'fill') {} // it is told on the clock, not when the stone goes in: holes.ts throws chips and dust as it lands and at each blow
        else if (step === 'crushed') { this.dust(low, s, k, 16, cDUST, 1.7, .8, .6, .6, 1.6); this.chips(low, s, k, 30, cEARTH, 4.2, .07, 0, 2); }
        else if (step === 'enter') { this.chips(low, s, k, 8, cEARTH, 1.1, .04, 0, .9); this.dust(low, s, k, 4, cDUST, .6, .35, .35, .3, .8); }
        else if (step === 'clash') { this.dust(low, s, k, 5, cDUST, .7, .35, .3, .5, 1); this.chips(low, s, k, 6, cEARTH, 1.7, .035, 0, 1.3); } // nothing of the fight shows but what flies out of the mouth
        else if (step === 'filled') this.dust(low, s, k, 8, cDUST, .9, .5, .4, .4, 1.1);
        else if (step === 'fall') { this.dust(low, s, k, 26, cDUST, 2.6, 1.3, .65, 1, 2.6); this.dust([p[0], p[1] + .9, p[2]], s - .3, k + 9, 14, cSTONE, 1.8, 1.1, .5, .7, 2.2); this.chips(low, s, k, 26, cEARTH, 3.4, .07, 0, 2); }
        break; }
      case 'shatter': this.dust(p, s, k, 12, cSTONE, 1.3, 0.6, 0.45); this.chips(p, s, k, 28, cSTONE, 5, 0.08); break;
      case 'burnt': this.dust(p, s, k, 8, cSMOKE, 0.9, 0.7, 0.5, 1.6, 2.2); this.sparks(p, s, k, 22, cGLOW, 2.6, 1.3, 2); break;
      case 'doused': this.dust(p, s, k, 12, cSTEAM, 0.6, 0.6, 0.45, 2.2, 1.9); break;
      case 'part': if (e.id.startsWith('golem')) break; this.sparks(p,s,k,5,cGLOW,2.1,.28); this.dust(p, s, k, 8, cDUST, 1.2, 0.8, 0.4); this.chips(p, s, k, 22, cWOOD, 4, 0.07); break;
      case 'trap': if (e.device === 'sand') { const low = [p[0], .2, p[2]]; this.dust(low, s, k, 14, cSAND, 1.5, .5, .4, .5, 1.3); this.chips(low, s, k, 34, cSAND, 3, .035, 0, 1.6); break; } this.dust(p, s, k, 9, cDUST, 0.9, 0.5, 0.4); break;
      case 'down': if (e.id.startsWith('wyvern')) { if (p[1] < 1.6 && (s -= 52 / 60) > 0) this.heap(p, s, k); break; } if (e.id.startsWith('dornak')) { if ((s -= CHEST) > 0) { const low = [p[0], Math.max(.1, p[1] - .95), p[2]]; this.dust(low, s, k, 18, cDUST, 2.6, .95, .6, .6, 1.6); this.chips(low, s, k, this.reduced ? 3 : 14, cDUST, 3, .05); } } else if (p[1] > 0 && !e.id.startsWith('zombear') /* it is still on its feet, and gets its own dust as it lands */) this.dust([p[0], Math.max(0.1, p[1] - 0.7), p[2]], s, k, 6, cDUST, 0.6, 0.4, 0.3); break;
      case 'heave': { const low = [p[0], Math.max(.05, p[1] - .15), p[2]]; this.dust(low, s, k, this.reduced ? 4 : 14, cDUST, .8, .45, .5, .5, 1.2); this.chips(low, s, k, this.reduced ? 4 : 18, cEARTH, 2.2, .04, 0, 1.4); break; }
      case 'halt': case 'swerve': this.dust(p, s, k, this.reduced ? 4 : 14, cSTONE, 1.1, .4, .45, -.2, .9); this.chips(p, s, k, this.reduced ? 3 : 12, cSTONE, 1.8, .035); break; /* what was loose on it flies on */
      case 'settle': { const low = [p[0], Math.max(.05, p[1] - .3), p[2]]; this.dust(low, s, k, 6, cSTONE, .5, .4, .35, .1, .9); break; }
      case 'ignite': this.sparks(p, s, k, 14, cGLOW, 2.4, 0.8, 1); break;
      case 'repair': this.sparks(p, s, k, 6, cMORTAR, 1.8, 0.4); break;
      case 'docked': this.dust(p, s, k, 10, cDUST, 1.3, 0.6, 0.4); this.chips(p, s, k, 8, cWOOD, 2, 0.05); break;
      case 'fired': if (e.spray !== undefined) { // grit and a gust of dust go along with the stones, and the ground jumps under his foot
          const x = Math.sin(e.spray), z = Math.cos(e.spray), y = Math.max(.1, p[1] - 3.8), far = 3.4 * (1 - Math.exp(-3.2 * s)), n = this.reduced ? 2 : 6;
          for (let i = 0; i < n; i++) { const u = (i + 1) / n, a = far * u; this.dust([p[0] + x * a, Math.max(y + .3, p[1] - .5 * far * u * u), p[2] + z * a], s, k + i, 4, cSTONE, .35 + .5 * u, .5, .5, .1, 1.1); }
          this.chips(p, s, k, this.reduced ? 5 : 22, cSTONE, 2.4, .05, x * 7, -.6, z * 7); this.dust([p[0], y, p[2]], s, k + 9, 14, cDUST, 1.5, .7, .6, .45, 1.3); break; }
        this.dust([p[0], Math.max(0.15, p[1] - 1), p[2]], s, k, 8, cDUST, 1.3, 0.55, 0.28); break;
    }
  }
  /** Half a tonne of wyvern on the ground: dust all round it, no cold light. */
  private heap(p: readonly number[], s: number, k: number) { const low = [p[0], Math.max(.08, p[1] - .8), p[2]]; this.dust(low, s, k, 20, cDUST, 2.6, .9, .55, .4, 1.4); this.chips(low, s, k, this.reduced ? 3 : 14, cDUST, 3, .05); }
  /** A golem's fists, or the golem itself, coming down: dust along the ground, broken stone, and on a full slam a ring of cold light. */
  private slam(p: readonly number[], s: number, k: number, power: number, beast = false) {
    const w = .5 + power * .7, pale = beast ? cDUST : cPALE; // no cold light in a beast's blow
    if (power < .5) { this.dust(p, s, k, 6, cSTONE, .9, .6, .42); this.chips(p, s, k, 10, cSTONE, 3.2, .06); if (!beast) this.sparks(p, s, k, 6, cRUNE, 2.4, .5, 4); return; }
    const low = [p[0], p[1] + .12, p[2]];
    this.dust(low, s, k, 22, cDUST, 3.4 * w, 1.5 * w, .6, .7, 1.9); this.dust(low, s, k + 5, 14, pale, 4.2 * w, 1.1 * w, .42, .35, 1.5);
    this.chips(low, s, k, 40 * w, cSTONE, 6 * w, .1); this.chips(low, s, k + 9, 16, cLEAF, 3.4, .045, 0, 1.2);
    if (power < 1 || beast) return;
    this.sparks(low, s, k + 3, this.reduced ? 5 : 26, cRUNE, 5.4, .8, 7);
    if (s < .85) { const u = s / .85; for (let i = 0; i < (this.reduced ? 1 : 2); i++) this.put(RING, p[0], p[1] + .05, p[2], .6 + 5.6 * u - i * .5, cRUNE[i], .8 * (1 - u) ** 1.5, .9, 0, .4 * i); if (!this.reduced) this.put(HALO, p[0], p[1] + 1.1, p[2], 1.9, cRUNE[0], .34 * Math.exp(-4.3 * s), .9); }
  }
  /** Half a tonne of dead bear meets the ground. */
  private drop(r: Recording, id: string, tick: number) {
    const at = grounded(r, id), slot = indexOf(r).slot.get(id); if (at === undefined || tick < at || !pose(r, slot!, at, frameAt(r, at), this.buf)) return;
    // It is driven out from under it all round. A cloud that begins inside the body would be cut off along its hide.
    const [x, y, z, , sin, , cos] = this.buf, f = 2 * Math.atan2(sin, cos), s = (tick - at) / HZ, out = .8 * (1 - Math.exp(-3 * s));
    for (let i = 0; i < 16; i++) { const a = f + (i + hash(at, i)) * Math.PI / 8, far = 1 + .5 * hash(at, i + 40) + out; this.dust([x + Math.sin(a) * far, Math.max(.05, y - .7), z + Math.cos(a) * far], s, at * 7 + i, 1, cDUST, .3, .3 + .4 * hash(at, i + 80), .36, .3, 1.4); }
  }
  /** Every step of the siege giant beats dust out of the ground. */
  trodden(steps: readonly (readonly number[])[], tick: number) { for (const p of steps) { const s = (tick - p[3]) / HZ, k = Math.round(p[3] * 7 + p[0] * 31); if (s < 0 || s > 1.2) continue; this.dust(p, s, k, 16, cDUST, 1.25, .75, .7, .45, 1.2); this.chips([p[0], p[1] + .05, p[2]], s, k, this.reduced ? 2 : 9, cCLOD, 1.9, .045); } }
  /** What his hand sweeps up with the men, and what the stone and his foot throw up as he hurls. */
  private sweeps(b: BodyMeta, r: Recording, tick: number) {
    const q = this.buf; if (tick < b.born || tick >= b.died || !pose(r, b.slot, tick, frameAt(r, tick), q)) return; const code = Math.floor(q[8] + 1e-3), p = q[8] - code, swat = code === ANIM.strike; if (code === ANIM.shield && p > .06 && p < .31) { const age = (p - .06) * 176 / HZ, yaw = Math.atan2(2 * (q[3] * q[5] + q[6] * q[4]), 1 - 2 * (q[3] * q[3] + q[4] * q[4])); for (let i = 0; i < (this.reduced ? 1 : 4); i++) { const s = age - .17 * i; this.chips([q[0] + Math.sin(yaw) * .95, q[1] + .1, q[2] + Math.cos(yaw) * .95], s, Math.round(tick - s * HZ) + i, 5, cSTONE, .7, .035); } return; } if (!swat && code !== ANIM.roof) return;
    const s = (p - (swat ? .5 : .57)) * (swat ? 104 : 76) / HZ; if (s < 0 || s > 1.2) return; const at = Math.round(tick - s * HZ), yaw = Math.atan2(2 * (q[3] * q[5] + q[6] * q[4]), 1 - 2 * (q[3] * q[3] + q[4] * q[4])), n = this.reduced ? 4 : 14, y = Math.max(.06, q[1] - 2);
    for (let i = 0; i < n; i++) { const late = s - .012 * i; if (late < 0) continue; const w = yaw + (swat ? .9 - 1.9 * i / n : (hash(at, i) - .5) * 5), d = (swat ? 1.9 : .8) + .5 * hash(at, i + 20) + .9 * (1 - Math.exp(-3 * late)); this.dust([q[0] + Math.sin(w) * d, y, q[2] + Math.cos(w) * d], late, at + i, 1, cDUST, .5, .7, .55, .5, 1.1); }
    if (swat) this.chips([q[0] + Math.sin(yaw) * 2, y + .1, q[2] + Math.cos(yaw) * 2], s, at, this.reduced ? 3 : 14, cDUST, 3.5, .05);
  }
  /** Reconstruct the wake from earlier poses. The two exhausts spiral with
   * the gear, then thin out when he releases the line and coasts. */
  private steams(r: Recording, b: BodyMeta, tick: number) {
    const q = this.buf, every = this.reduced ? 4 : 1, pulls = indexOf(r).pulls.get(b.id);
    let i = pulls ? since(pulls, Math.floor(tick) + 1) - 1 : -1;
    let lastX = 0, lastY = 0, lastZ = 0, newer = false;
    for (let at = Math.floor(tick / every) * every; at >= Math.max(b.born, tick - 48); at -= every) {
      if (at >= b.died || !pose(r, b.slot, at, frameAt(r, at), q)) continue;
      const dx = lastX - q[0], dy = lastY - q[1], dz = lastZ - q[2], len = newer ? Math.hypot(dx, dy, dz) : 0;
      newer = true; lastX = q[0]; lastY = q[1]; lastZ = q[2];
      const code = Math.floor(q[8] + 1e-3), p = q[8] - code, age = (tick - at) / HZ, key = at * 3 + b.slot;
      const jet = code === REEL.fly || code === REEL.flip;
      const puff = code === REEL.aim && p > .55 && p < .9 || (code === REEL.alight || code === REEL.slide) && p < .3;
      if (!jet && !puff) continue;
      const f = Math.atan2(2 * (q[3] * q[5] + q[6] * q[4]), 1 - 2 * (q[3] * q[3] + q[4] * q[4]));
      const sin = Math.sin(f), cos = Math.cos(f);
      if (puff) {
        if (at % 4 === 0) this.dust([q[0] - sin * .27, q[1] + .1, q[2] - cos * .27], age, key, 2, cSTEAM, .26, .26, .43, .63, .7);
        continue;
      }
      if (age > .52 || len < .008) continue;
      while (pulls && i >= 0 && pulls[i].tick > at) i--;
      const e = pulls?.[i], a = e?.steam?.swing, k = e ? at - e.tick : 0;
      const arc = code === REEL.fly && a && k <= a.ticks ? a : undefined;
      const roll = arc?.move === 'roll' ? -arc.side * 2 * Math.PI * spinPhase(k / arc.ticks, arc.linked) : 0;
      const power = arc ? 1 - .83 * Math.min(1, Math.max(0, (k - arc.release) / 8)) : 1 - .75 * p;
      const fade = (1 - age / .52) ** 2 * power;
      const x = dx / len, y = dy / len, z = dz / len;
      const drag = .28 + .58 * (1 - Math.exp(-age * 6)), width = .06 + age * .48;
      for (let side = -1; side <= 1; side += 2) {
        const h = hash(key, 3 + side), off = side * (.235 + age * .28), spread = off * Math.cos(roll);
        const px = q[0] - x * drag + cos * spread + (h - .5) * age * .55;
        const py = q[1] - y * drag + off * Math.sin(roll) + age * (.6 + h * .45);
        const pz = q[2] - z * drag - sin * spread + (h - .5) * age * .55;
        this.put(PUFF, px, Math.max(.06, py), pz, width * (.86 + .32 * h), cSTEAM[0],
          fade * (.74 - .28 * age), 0, 0, h, x, y, z, .095 * every);
      }
    }
  }
  /** The grappler comes down off the wall: a puff from under her boots as they strike. */
  private alights(r: Recording, b: BodyMeta, tick: number) {
    const q = this.buf; if (tick < b.born || tick >= b.died || !pose(r, b.slot, tick, frameAt(r, tick), q)) return; const p = q[8] - ANIM.leap; if (p < .53 || p >= 1) return;
    const s = (p - .53) * 96 / HZ, at = [q[0], Math.max(.06, q[1] - .78), q[2]], k = Math.round(tick - s * HZ); this.dust(at, s, k, 14, cDUST, .8, .34, .6, .3, .85); this.chips(at, s, k, this.reduced ? 1 : 6, cDUST, 1.6, .03);
  }
  /** The siege giant goes down: earth from under the knee, and then all along the length of him. */
  private topple(r: Recording, b: BodyMeta, tick: number) {
    const down = indexOf(r).down.get(b.id), q = this.buf, { slot, id } = b; if (down === undefined || tick < down || tick > down + 600) return; const s = (tick - down - STRIKES) / HZ, pulled = pulledDown(indexOf(r), slot, down);
    if (!pulled && s >= 0 && s < 1.6 && pose(r, slot, down, frameAt(r, down), q)) { const p = [q[0], Math.max(.05, q[1] - 2), q[2]]; this.dust(p, s, down, this.reduced ? 5 : 14, cDUST, 2, .8, .5, .5, 1.3); this.chips(p, s, down, this.reduced ? 2 : 10, cDUST, 2.6, .05); }
    const at = grounded(r, id); if (at === undefined || tick < at || tick > at + 120 || !pose(r, slot, at, frameAt(r, at), q)) return;
    const u = (tick - at) / HZ, low = pulled ? sole(q, b.dims) + .05 : Math.max(.05, q[1] - .3), a = Math.atan2(2 * (q[3] * q[5] + q[6] * q[4]), 1 - 2 * (q[3] * q[3] + q[4] * q[4])), x = pulled ? Math.sin(a) : 2 * (q[3] * q[4] - q[6] * q[5]), z = pulled ? Math.cos(a) : 2 * (q[4] * q[5] + q[6] * q[3]), n = pulled ? this.reduced ? 5 : 16 : this.reduced ? 10 : 40, out = 1.9 * (1 - Math.exp(-3 * u));
    for (let i = 0; i < n; i++) { const along = ((i + hash(at, i)) / n * 2 - 1) * 2.1, side = i % 2 ? 1 : -1, far = side * (.55 + .4 * hash(at, i + 40) + out); this.dust([q[0] + x * along + z * far, low, q[2] + z * along - x * far], u, at * 7 + i, 1, cDUST, .7, (.9 + .8 * hash(at, i + 80)) * (pulled ? .6 : 1), .72, .8, 1.7); }
    this.chips([q[0] + x, low, q[2] + z], u, at, this.reduced ? 4 : 22, cDUST, 4, .06);
  }
  /** Earth goes forward from under both forepaws as it digs them in. */
  private brakes(r: Recording, tick: number) {
    for (let i = since(r.events, tick - 60); i < r.events.length && r.events[i].tick - BRAKES <= tick; i++) {
      const e = r.events[i], at = planted(r, e, this.buf); if (at < 0) continue; const [x1, y1, z1, , sin, , cos] = this.buf;
      const f = 2 * Math.atan2(sin, cos), s = (tick - at) / HZ;
      for (const side of [-.34, .34]) { const out = .7 + .6 * (1 - Math.exp(-4 * s)), p = [x1 + Math.sin(f) * out + Math.cos(f) * side, Math.max(.05, y1 - .7), z1 + Math.cos(f) * out - Math.sin(f) * side], k = at * 11 + (side > 0 ? 1 : 0); this.dust(p, s, k, 8, cDUST, .6, .5, .62, .7, 1.1); this.chips(p, s, k, this.reduced ? 2 : 9, cDUST, 2.6, .04); }
    }
  }
  private climbs?: Climbs;
  /** Down off a wall: earth goes up all round the forepaws, and once more round the hind paws. */
  private thumps(r: Recording, b: BodyMeta, tick: number) {
    (this.climbs ??= new Climbs()).thumps(r, b, tick, (x, y, z, at, front) => { const s = (tick - at) / HZ, k = b.slot * 26 + +front; if (s < 1.2) { this.dust([x, y + .05, z], s, k, front ? 16 : 11, cDUST, front ? 2.4 : 1.8, .75, .62, .6, 1.5); this.chips([x, y + .05, z], s, k, this.reduced ? 3 : front ? 16 : 9, cDUST, 3, .045); } });
  }
  /** The forepaws of a zombie bear come down after a blow, see SLAM in zombearMotion.ts. */
  private paws(r: Recording, tick: number) {
    const all = indexOf(r).exchanges; for (let i = since(all, tick - 90); i < all.length && all[i].tick + 15 <= tick; i++) {
      const e = all[i], at = e.tick + 15, b = r.bodies[e.from], q = this.buf; if (e.result === 'windup' || b?.type !== 'zombear' || indexOf(r).down.get(b.id)! <= at || !pose(r, e.from, at, frameAt(r, at), q)) continue;
      const f = 2 * Math.atan2(q[4], q[6]), s = (tick - at) / HZ, k = at * 13 + e.from, p = [q[0] + Math.sin(f) * .45, Math.max(0, q[1] - .77) + .05, q[2] + Math.cos(f) * .45];
      this.dust(p, s, k, 14, cDUST, 1.7, .62, .55, .45, 1.2); this.chips(p, s, k, this.reduced ? 2 : 10, cDUST, 2.4, .04);
    }
  }
  /** Water runs out of its coat after it has climbed out, wherever it goes by then. */
  private runoff(r: Recording, id: string, out: number, tick: number) {
    const slot = indexOf(r).slot.get(id)!, few = this.reduced ? 3 : 1;
    for (let at = Math.max(out, tick - 32); at <= Math.min(tick, out + 120); at++) for (let i = 0; i < 3; i++) {
      const k = at * 7 + i, s = (tick - at) / HZ; if (k % few || hash(k, 1) < (at - out) / 120 || !pose(r, slot, at, frameAt(r, at), this.buf)) continue;
      const q = this.buf, f = 2 * Math.atan2(q[4], q[6]), a = (hash(k, 2) - .5) * 1.9, b = (hash(k, 3) - .5) * .8, y = q[1] - .05 + .25 * hash(k, 4) - 4.9 * s * s; if (y < q[1] - .72) continue;
      this.put(SPARK, q[0] + Math.sin(f) * a + Math.cos(f) * b, y, q[2] + Math.cos(f) * a - Math.sin(f) * b, .014 + .014 * hash(k, 5), cWATER[k % 2], .8, 0, 0, 0, 0, -9.8 * s, 0, .016);
    }
  }
  private tread(t: Thump, s: number, k: number) {
    if (t.water) return this.splash(t.p, s, k, 1.2);
    this.dust(t.p, s, k, 8, cDUST, 1.15, .62, .42, .35, 1.1); this.chips([t.p[0], t.p[1] + .05, t.p[2]], s, k, 7, cSTONE, 1.7, .045);
  }
  /** Dust from under feet as wide as a shield. */
  prints(all: readonly (readonly number[])[], n: number) { if (!this.reduced) for (let i = 0; i < n; i++) this.dust(all[i], all[i][3], all[i][4], 5, cDUST, .8, .4, .3, .2, .8); }
  /** Stone, not blood, comes off a golem. */
  private stonework(r: Recording, tick: number) {
    const ix = indexOf(r);
    if (!this.reduced) for (const b of ix.golemsAt(tick)) for (const w of ix.wounds.get(b.id) ?? []) if (w.off && tick > w.tick + 20 && tick < w.tick + 5 * HZ) for (let i = 0; i < 6; i++) {
      // small spits, each from where the stump was when it left
      const at = w.tick + 20 + i * 14 + Math.floor((tick - w.tick - 20 - i * 14) / 84) * 84, s = (tick - at) / HZ; if (at < w.tick || at > w.tick + 4 * HZ || at >= b.died || s < 0 || !pose(r, b.slot, at, frameAt(r, at), this.buf)) continue;
      const q = this.buf, f = 2 * Math.atan2(q[4], q[6]), arm = w.part.startsWith('arm'), low = ix.wounds.get(b.id)!.some(x => x.off && x.part.startsWith('leg') && x.tick + 70 < at), side = (w.part.endsWith('L') ? 1 : -1) * (arm ? 1.25 : .55), fore = low ? arm ? .5 : -1.1 : 0, y = q[1] + (low ? arm ? -.7 : -1.7 : arm ? 1.2 : -.5);
      const p = [q[0] + Math.cos(f) * side + Math.sin(f) * fore, y, q[2] - Math.sin(f) * side + Math.cos(f) * fore]; this.sparks(p, s, at * 13 + b.slot + i, 5, cRUNE, 1.7, .5, 6); this.chips(p, s, at * 17 + i, 3, cSTONE, .9, .04);
    }
    for (const b of ix.golemsAt(tick)) for (const w of ix.wounds.get(b.id) ?? []) {
      const s = (tick - w.tick) / HZ; if (s < 0 || s > 2 || !pose(r, b.slot, w.tick, frameAt(r, w.tick), this.buf)) continue;
      const q = this.buf, k = w.tick * 31 + b.slot, yaw = 2 * Math.atan2(q[4], q[6]) + w.yaw, side = w.part.endsWith('L') ? 1 : w.part.endsWith('R') ? -1 : 0, up = w.part === 'head' ? 1.7 : w.part === 'body' ? .7 : w.part.startsWith('arm') ? 1.2 : -1.1;
      const face = 2 * Math.atan2(q[4], q[6]), arm = w.part.startsWith('arm'), out = side * (arm ? 1.5 : 1.1), near = arm ? -.25 : -.6, p = [q[0] + Math.cos(face) * out + Math.sin(yaw) * near, q[1] + up, q[2] - Math.sin(face) * out + Math.cos(yaw) * near]; // an arm breaks at its shoulder joint, not in front of the chest
      if (w.off) { // the limb goes: a burst of stone, dust and torn moss, then the stump spits sparks and grit until it cools
        const few = this.reduced ? .3 : 1; this.chips(p, s, k, 46 * few, cSTONE, 5.2, .12); this.chips(p, s, k + 5, 14 * few, cSTONE, 3.4, .27); this.chips(p, s, k + 7, 24 * few, cLEAF, 3, .05, 0, 1.4); this.dust(p, s, k + 1, 9 * few, cSTONE, 2.1, .6, .4, .1, 1.8); this.sparks(p, s, k + 2, 30 * few, cRUNE, 4.8, .8, 6);
        if (!this.reduced && s < .3) this.put(HALO, p[0], p[1], p[2], 1.3, cRUNE[0], .5 * (1 - s / .3), .9);
        continue;
      }
      const n = w.how === 'blow' || w.how === 'bolt' ? 26 : 9; this.chips(p, s, k, n, cSTONE, 2.6, .085); this.dust(p, s, k + 1, n / 4, cSTONE, .8, .6, .5, 0, .9); this.sparks(p, s, k + 2, n / 3, cRUNE, 2.2, .6, 5);
    }
  }
  /** Whether his fall is acted (headsman.ts): what the ground gives off is then in KNOCKS, not where the battle has the body. */
  private acted(r: Recording, t: { tick: number; slot: number }) { const b = r.bodies[t.slot]; return this.gore && !!b && !!fateAt(r, b.id, t.tick)?.acted; }
  private thump(t: Thump, s: number, k: number, limb = false, /** somebody lies dead where it lands: more than a wisp would hide him */ veils = false) {
    if (t.water) return this.splash(t.p, s, k, t.power);
    if (limb) return this.slam([t.p[0], 0, t.p[2]].map((v, i) => i === 1 ? Math.max(0, t.p[1] - .42) : v), s, k, this.reduced ? .3 : .55, true); // a golem's arm or leg weighs what a man and his horse do
    const low = Math.min(t.p[1], 0.25 + t.power * 0.2), p = t.p[1] < 1.2 ? [t.p[0], low, t.p[2]] : t.p;
    const scale = t.p[1] > .8 ? .46 : .78;
    // a rock that lands right on the ground, not on somebody, drives the dust out from under its rim: from its middle it would not be seen before it is over
    const bare = t.stone && t.p[1] < .45;
    this.dust(p, bare ? s + .08 : s, k, 3 + t.power * (bare ? 6 : 3), t.stone ? cSTONE : cDUST, .32 + t.power * .42 + (bare ? .6 : 0),
      (.4 + t.power * .35) * scale * (veils ? .6 : 1), (.13 + t.power * .08 + (bare ? .42 : 0)) * (veils ? .35 : 1), .3, .54 + t.power * .14);
    if (t.stone && t.power > 1) { this.chips(p, s, k, t.power * 3, t.p[1] < .8 ? cDUST : cSTONE, 1.6 + t.power, .038); if (t.p[1] >= .8) this.sparks(p, s, k, 6, cMORTAR, 3.5, 0.35); /* no sparks off grass */ }
  }
  /** Whether anybody lies dead about there. */
  private dead(r: Recording, tick: number, x: number, z: number) {
    const ix = indexOf(r); for (const [id, down] of ix.down) { const f = down < tick && fateAt(r, id, tick); if (f && f.at && Math.hypot(f.at[0] - x, f.at[2] - z) < 1.4) return true; } return false;
  }
  /** A deck that comes down flat drives the dust out from under its edges all the way round: from its middle nobody would see it. */
  private rim(r: Recording, t: Thump, tick: number) {
    const { dims } = r.bodies[t.slot], p = this.buf, s = (tick - t.tick) / HZ, k = t.tick * 23 + t.slot; if (s > 1.7 || !pose(r, t.slot, t.tick, frameAt(r, t.tick), p)) return; BQ.set(p[3], p[4], p[5], p[6]);
    const tip = Math.abs(BV.set(1, 0, 0).applyQuaternion(BQ).y) * dims[0] / 2 + Math.abs(BV.set(0, 0, 1).applyQuaternion(BQ).y) * dims[2] / 2; // how far its lowest corner hangs below its middle
    for (let j = 0; j < 12; j++) { const a = j * Math.PI / 6, c = Math.cos(a), d = Math.sin(a), m = 1 / Math.max(Math.abs(c), Math.abs(d)); BV.set(c * m * (dims[0] / 2 + .1), 0, d * m * (dims[2] / 2 + .1)).applyQuaternion(BQ);
      this.dust([p[0] + BV.x, .05, p[2] + BV.z], s, k + j, 3, cDUST, .8, .3, .3, .2, 1.1);
      // the edge that comes down first drives out most of the dust, and blood if it comes down on the dead
      const low = Math.max(0, 1 - (tip + BV.y) / .5), l = Math.hypot(BV.x, BV.z) || 1, out = .2 + .7 * (1 - (1 - Math.min(1, s * 1.6)) ** 2); if (low <= 0) continue; this.dust([p[0] + BV.x * (1 + out / l), .05, p[2] + BV.z * (1 + out / l)], s, k + j + 40, 3 * low, cDUST, .6, .4, .4, .35, 1);
      if (this.gore && s < 1.5 && this.dead(r, t.tick, p[0] + BV.x, p[2] + BV.z)) this.chips([p[0] + BV.x, .12, p[2] + BV.z], s, k + j + 60, 12 * low, cBLOOD, 1.6, .045, BV.x / l * 1.6, .7, BV.z / l * 1.6); }
  }
  /** One filmed flame standing on x, y, z. w is half its width, look picks the sheet and which way round, u runs through the loop. */
  private flame(x: number, y: number, z: number, w: number, alpha: number, look: number, u: number, wx: number, wz: number) {
    const L = Math.hypot(wx, 1, wz); this.put(FIRE, x + (wx / L) * w * 2, y + (w * 2) / L, z + (wz / L) * w * 2, w, WHITE, alpha, 0.62, look, u % 1, wx / L, 1 / L, wz / L, w);
  }
  /** Thin pale smoke from chimneys. k is how busy the hearth is. */
  hearths(list: Flame[], n: number, time: number, wx: number, wz: number) {
    for (let i = 0; i < n; i++) { const f = list[i], N = Math.ceil(5 * Math.max(0.6, this.density)); for (let j = 0; j < N; j++) { const L = 3.4, c = time / L + j / N + f.seed, id = Math.floor(c), u = c - id, h = hash(id * 13 + j, Math.floor(f.seed * 9973)), y = u * (1 + 0.5 * f.k); this.put(PUFF, f.x + wx * u * u * 2.6 + Math.sin(u * 5 + h * 6) * 0.05 * (1 + u), f.y + y, f.z + wz * u * u * 2.6 + (h - 0.5) * 0.12 * u, f.r * (0.8 + u * 3.4), cHEARTH[j % 2], (0.2 + 0.3 * f.k) * Math.min(1, u * 8) * (1 - u) ** 1.4, 0, h * 6 + u, h); } }
  }
  /** time in seconds, the same clock the fires were painted with. Smoke first so flames sit on top. */
  fires(list: Flame[], n: number, time: number, wx: number, wz: number) {
    const few = n > 40 ? 0.6 : 1;
    for (let i = 0; i < n; i++) {
      const f = list[i], k = Math.sqrt(f.k), N = this.reduced ? 1 : Math.ceil(3 * this.density * few); if (f.k < 0.15 || f.licks) continue;
      for (let j = 0; j < N; j++) { const L = 2.6, c = time / L + j / N + f.seed, id = Math.floor(c), u = c - id, h = hash(id * 13 + j, Math.floor(f.seed * 9973)), y = u * 3.4; this.put(SMOKE, f.x + wx * u * u * 4 + (h - 0.5) * 0.5, f.y + .68 + y, f.z + wz * u * u * 4 + (hash(id, j + 7) - 0.5) * 0.5, (.28 + u * 1.08) * (.6 + k * .5), cSMOKE[j % 2], (this.reduced ? .28 : .74) * k * Math.min(1, u * 5) * (1 - u) ** 1.3, 0, (h - 0.5) * 2 + u * (h - 0.5), h + u * 0.7); }
    }
    for (let i = 0; i < n; i++) {
      const f = list[i], k = Math.sqrt(f.k), N = this.reduced || f.licks || this.density * few < .6 ? 1 : 2, sc = Math.max(.16, f.r) * .75 + .08;
      let stage = f.stage ?? 1;
      // Only shade pockets that already exist on two distinct burning pieces.
      // Near the older fire, the newly lit face catches first. Never add a source.
      if (treatment(5) && f.source && stage < 1 && stage > 0) {
        for (let j = 0; j < n; j++) {
          const other = list[j];
          if (!other.source || other.source === f.source || (other.stage ?? 0) <= (f.stage ?? 0)) continue;
          const d = Math.hypot(f.x-other.x, f.y-other.y, f.z-other.z);
          if (d < 1.6) stage = Math.max(stage, Math.min(1, (f.stage ?? 0) * (1 + (1.6 - d)*2.4)));
        }
      }
      if (stage < 1) {
        // A low, churning column marks the ignition point before flame sheets appear.
        for (let j = 0; j < (this.reduced ? 1 : 3); j++) {
          const u = (time * .91 + j * .25 + f.seed) % 1;
          this.put(PUFF, f.x + wx * u * .35, f.y + .12 + .95 * u, f.z + wz * u * .35, .13 + .36 * u,
            cSMOKE[j % 2], .58 * (1 - stage) * (1 - u), 0, u * 2, f.seed);
        }
        this.put(HALO, f.x, f.y, f.z, .28, cGLOW[0], .51 + .14 * Math.sin(time * 16 + i), 1);
        if (stage < .04) continue;
      }
      if (!f.r && f.k < .08) {
        if (Math.abs(f.k - WICK) < 1e-4) { this.spits(f, time); continue; }
        const w = f.k < .04 ? .5 : 1; // a wick on a helmet
        this.put(HALO, f.x, f.y, f.z, .21 * w, cGLOW[0], .56 * w, 1);
        this.put(FLAME, f.x, f.y + .025 * w, f.z, .069 * w, cFIRE[0], .95, 1, 0, time * .33);
        continue;
      }
      if (!f.r) { // a torch in someone's hand
        this.put(HALO, f.x, f.y + 0.15, f.z, 0.55, cGLOW[1], 0.2 + 0.04 * Math.sin(time * 13 + f.seed * 40), 1);
        this.flame(f.x, f.y - 0.04, f.z, 0.13, 1, 2, time * 1.1 + f.seed * 7, wx * 0.3, wz * 0.3); this.flame(f.x, f.y - 0.04, f.z, 0.1, 0.8, 1, time * 0.9 + f.seed * 3, wx * 0.3, wz * 0.3);
        const c = time / 0.9 + f.seed * 5, id = Math.floor(c), u = c - id; if (hash(id, 9) < 0.6) this.put(SPARK, f.x + Math.sin(u * 8 + id) * 0.05 + wx * u * 0.4, f.y + 0.1 + u * 0.8, f.z + wz * u * 0.4, 0.016, cGLOW[id & 1], 1 - u, 1, 0, 0, wx, 2, wz, 0.02); continue;
      }
      if (!f.licks) this.put(HALO, f.x, f.y + 0.35 * k, f.z, (.42 + sc * .8) * k * stage, cGLOW[1], (.095 + .022 * Math.sin(time * 11 + f.seed * 50)) * k, 1);
      for (let j = 0; j < N; j++) {
        const h = hash(j, Math.floor(f.seed * 9973)), g = hash(j + 5, Math.floor(f.seed * 997)), w = (.145 + sc * .31) * (.48 + .58 * k) * (.23 + .77 * stage) * (1.15 - 0.3 * g);
        this.flame(f.x + (h - 0.5) * sc * 1.3, f.y - 0.035 - w * 0.15, f.z + (g - 0.5) * sc * 1.3, w, f.licks ? .5 : .95, (j + Math.floor(h * 2) * 2) % 4, time * (0.65 + 0.2 * h) + g * 5 + f.seed * 7, wx * 0.35, wz * 0.35);
      }
      for (let j = 0; j < (this.reduced || f.licks ? 0 : 2 * this.density); j++) { const L = 1.7, c = time / L + j * 0.5 + f.seed * 3, id = Math.floor(c), u = c - id, h = hash(id * 7 + j, Math.floor(f.seed * 997)); if (h > 0.2 + k * 0.6) continue; this.put(SPARK, f.x + Math.sin(u * 9 + h * 20) * 0.16 + wx * u * 2.4, f.y + 0.2 + u * 2.6, f.z + Math.cos(u * 7 + h * 30) * 0.16 + wz * u * 2.4, 0.026, cGLOW[j % 2], (1 - u) * 1, 1, 0, 0, wx * 2, 2, wz * 2, 0.02); }
    }
  }
  /** A pair of small spurts back along the lines. The hooks track their target until contact, the drops fall freely afterwards. */
  private punctures(r: Recording, tick: number, contacts?: Punctures) {
    const ix = indexOf(r), shots = ix.barbs, fired = tick - BITE_AFTER;
    for (let i = since(shots, fired - 1.5 * HZ); i < shots.length && shots[i].tick + BITE_AFTER <= tick; i++) {
      const shot = shots[i], hit = shot.tick + BITE_AFTER, target = r.bodies[ix.slot.get(shot.other!) ?? -1], dwarf = r.bodies[ix.slot.get(shot.id) ?? -1];
      if (!target || !hulk(target.type) || !dwarf || !alive(target, hit) || !alive(dwarf, hit)
        || (ix.down.get(target.id) ?? Infinity) <= hit || (ix.down.get(dwarf.id) ?? Infinity) <= hit) continue;
      if (!hooks(r, shot.id, hit, this.v, this.d, shot) || !pose(r, dwarf.slot, hit, frameAt(r, hit), this.buf)) continue;
      const s = (tick - hit) / HZ;
      // Start exactly on the painted holes. The older, airborne drops
      // separate from the moving actor and follow the recorded trajectory.
      const bites = contacts?.get(shot);
      if (bites && s < .35) {
        const w = 1 - s / .35;
        this.v.lerp(bites[0].at, w); this.d.lerp(bites[1].at, w);
      }
      for (const [j, hook] of [this.v, this.d].entries()) {
        const p = hook.toArray(), key = shot.tick * 31 + dwarf.slot + 97 * j;
        BV.fromArray(this.buf).sub(hook).normalize().multiplyScalar(1.65);
        BV.addScaledVector(hook, .9).addScaledVector(j ? this.v : this.d, -.9);
        this.chips(p, s, key, 9, cBLOOD, 1.65, .034, BV.x, .55 + BV.y, BV.z, .006);
        this.dust(p, s + .03, key + 1, 3, cMIST, .16, .16, .65, 0, .23);
      }
    }
  }
  private readonly floors = { n: 0, at: new Float64Array(640), ground: [] } as Floors;
  /** Blood on the ground first, then what is still in the air. Drips follow whoever is hurt, a pool grows under whoever falls. */
  private blood(r: Recording, tick: number, contacts?: Punctures) {
    this.punctures(r, tick, contacts); this.spurts(r, tick); this.fine = false; this.losses(r, tick);
    const ix = indexOf(r), fi = frameAt(r, tick), floors = floorsAt(r, tick, fi, this.floors);
    const mark = (x: number, base: number, z: number, radius: number, alpha: number, seed: number, large = false, whole: boolean | typeof WET = false) => {
      radius *= .78 + .32 * seed;
      const kind = whole === WET ? WET : bloodMaps.tLarge.value && !whole ? (large ? LARGE : FINE) : POOL;
      let size = kind < FINE ? radius : radius * 2.35;
      let y = heightOn(r, floors, x, base, z, size);
      // Keep the core on narrow planks without projecting spray beyond their edges.
      if (y === null && size > radius) {
        size = radius;
        y = heightOn(r, floors, x, base, z, size);
      }
      // at the edge of the moat a pool stays as small as the ground it has, it does not vanish as it grows
      for (let i = 0; large && y === null && i < 4; i++) y = heightOn(r, floors, x, base, z, size *= .75);
      if (y !== null) for (let i = whole ? 2 : 1; i--;) this.put(kind, x, y + .012, z, size, whole ? BC.copy(this.tone).multiplyScalar(.5) : this.tone, alpha, 0, seed * 6.283, seed); // deep enough to hide the grass
    };
    for (const w of r.wounds ?? []) {
      if (w.tick > tick) break;
      let age = tick - w.tick; const slot = ix.slot.get(w.id);
      if (w.part === 'shield' || w.how === 'burn' || w.old || slot === undefined || age > 3000 || r.bodies[slot].type === 'golem') continue;
      // what is only held in a warg's jaws does not bleed before it tears
      const bitten = w.last ? fateAt(r, w.id, tick) : undefined, opens = bitten?.maul && !bitten.maul.dog && bitten.off ? bitten.tick : w.tick; age = tick - opens;
      const b = r.bodies[slot], torn = great(b) && great(r.bodies[ix.slot.get(w.by) ?? -1]), k = w.tick * 31 + slot, fade = Math.min(1, (3000 - age) / 600);
      const red = b.type === 'zombear' ? cFOUL : cBLOOD, gone = w.off ? tornOff(r, w.id, tick).find(l => l.wound === w) : undefined;
      this.tone.copy(red[0]).lerp(DRIED, Math.min(1, age / 1500));
      if (!w.last) {
        let t = this.trails.get(w);
        if (!t) this.trails.set(w, t = { fi: frameAt(r, w.tick), at: [] });
        const stop = Math.min(b.died, w.tick + 600, ix.down.get(b.id) ?? Infinity);
        for (; t.fi <= fi && t.at.length < 14 && r.frames[t.fi].tick < stop; t.fi += 4) {
          const at = r.frames[t.fi].tick, p = this.buf, l = t.at.at(-1);
          if (pose(r, slot, at, t.fi, p) && (!l || Math.hypot(p[0] - l[0], p[2] - l[2]) > .45))
            t.at.push([p[0], FLYERS.has(b.type ?? '') ? floorUnder(r, at, p[0], p[2], p[1]) : sole(p, b.dims), p[2], at]);
        }
        for (let i = 0; i < t.at.length; i++) {
          const [x, base, z, at] = t.at[i]; if (at > tick) break;
          mark(x + (hash(k, i) - .5) * .25, base, z + (hash(k, i + 40) - .5) * .25,
            (.07 + .1 * hash(k, i + 80)) * (torn ? 1.7 : 1), .85 * fade, hash(k, i), i === 0 && (w.how === 'blow' || w.how === 'cut' || !!gone));
        }
        if (gone) this.under(gone, tick, k, fade, mark);
      } else if (fateAt(r, w.id, tick)?.bleeds) { // drawn drop by drop: a mark where each of the larger ones came down, from then on, and a pool where the wound lies
        const { drops, pools } = fateAt(r, w.id, tick)!.bleeds!(tick); for (const [i, [x, y, z, wide]] of pools.entries()) mark(x, y, z, .9 * wide /* it is full right up to its edge */, .92 * fade, hash(k, 3 + i), true, WET); let few = 0;
        for (const [i, d] of drops.entries()) { if (d.size < .017 || few >= 34) continue; few++; if (d.lands < tick) mark(d.on[0], d.on[1], d.on[2], (1.6 + 1.6 * hash(k, i)) * d.size, .85 * fade * Math.min(1, (tick - d.lands) / 2), hash(k, i + 9)); }
        continue;
      } else if (age > 14) {
        const at = lyingAt(r, slot, Math.min(tick, b.died - 1, w.tick + 280)), p = this.buf;
        if (pose(r, slot, at, frameAt(r, at), p)) {
          const shot = shotOf(r, w.id); if (shot) { const at = { x: p[0], z: p[2] }; if (shot.over) near(shot, at); p[0] = at.x + Math.sin(shot.way) * shot.lies; p[2] = at.z + Math.cos(shot.way) * shot.lies; } // knocked over backwards he lies further back
          const rode = riddenOf(r, b); if (rode) { p[0] += rode.x; p[2] += rode.z;
            // the point went through him: he leaves a streak where he skids, thick at first
            if (!dry(fateAt(r, w.id, tick), w)) for (let i = 0; i < 9; i++) { const on = THROWN + 1 + i * (rode.rolls ? 6 : 4); if (age < on || !pose(r, slot, w.tick + lags(on), frameAt(r, w.tick + Math.floor(lags(on))), PATH)) break; const off = .3 * (hash(k, 40 + i) - .5); mark(PATH[0] + rode.x + off * Math.cos(rode.way), rode.floor, PATH[2] + rode.z - off * Math.sin(rode.way), (.34 - .02 * i) * (.6 + .7 * hash(k, 50 + i)), .85 * fade, hash(k, 60 + i), i % 2 === 0); } }
          const fate = fateAt(r, w.id, tick), hit = fate?.fell && tick >= fate.landed! ? fate.landed : undefined /* from a height it all comes out where and when he hits the ground */, base = hit === undefined ? fate?.seat ? floorUnder(r, tick, p[0], p[2], fate.at![1] + .35) /* crouching the battle may have him 20 cm in the ground */ : sole(p, b.dims) : fate!.fell![1], wood = !!fate?.falls && !fate.aside, u = wood ? Math.min(1, Math.max(0, squeezed(fate!, tick) * HZ) / 190) : Math.min(1, (hit === undefined ? fate?.flung || rode ? Math.max(0, age - 44) /* nothing under him while he is in the air */ : age - 14 : fate?.flung ? tick - hit + 2 /* it spreads from where he strikes, it is not there already */ : tick - hit + 30) / (fate?.flung || rode ? 75 : fate?.maul && fate.off ? 100 : 190)), flat = fate?.flat ? 1.7 : fate && (parted(fate) || fate.flung) ? 1.35 : 1;
          if (!dry(fate, w) && !fate?.seat /* all of it comes out of his neck */) mark(p[0], base, p[2], flat * (.3 + .5 * hash(k, 2)) * Math.max(wood ? .2 * Math.min(1, (age - 14) / 90) : 0, 1 - (1 - u) ** 3), .92 * fade, hash(k, 3), true);
          // A heavy blow throws most of it the way it was going.
          const face = splashed(fate, w, p), far = w.how !== 'arrow';
          // whatever was opened empties itself where it lies: under the stump, under the other half, under the part
          if (fate && parted(fate)) { const sat = !!fate.seat, grow = sat ? 1 - (1 - Math.min(1, Math.max(0, age - 28) / 110)) ** 2 : 1 - (1 - u) ** 3, off = fate.burst ? 'head' : fate.off;
            if (fate.half) { const way = (fate.at?.[3] ?? 0) + fate.yaw, d = fate.driven ? 2.1 : 1.15; mark((fate.at?.[0] ?? p[0]) + Math.sin(way) * d, base, (fate.at?.[2] ?? p[2]) + Math.cos(way) * d, (.5 + .25 * hash(k, 4)) * grow, .92 * fade, hash(k, 5), true); }
            else if (off) { const arm = off.startsWith('arm'), side = off.endsWith('L') ? 1 : off.endsWith('R') ? -1 : 0; BQ.set(p[3], p[4], p[5], p[6]); BV.set(side * (arm ? .26 : .11), off === 'head' ? .72 : arm ? .42 : -.5, 0).applyQuaternion(BQ);
              // under the raw end as it is drawn: that is up to a metre from where the battle has it while the body is still being dropped
              const raw = STUMPS.get(w.id), seen = raw && Math.abs(raw.tick - tick) < 2; mark(seen ? raw.x : p[0] + BV.x, base, seen ? raw.z : p[2] + BV.z, (.42 + .25 * hash(k, 4)) * grow * (sat ? 1.5 : 1), .92 * fade, hash(k, 5), true, sat /* one pool, not drops all round that grow with it */);
              const K = fate.size ?? fate.seat?.k ?? 1, end = tossed(fate, w.tick + 3000, partHeight(fate) * K, K), wait = Math.min(1, Math.max(0, age - end.T * HZ) / 120); if (!fate.maul && !fate.burst /* an empty helmet does not bleed */ && !end.wet && wait) mark(end.x, fate.size ? fate.at?.[1] ?? base : base, end.z, .3 * (fate.size ? 1.4 : 1) * (1 - (1 - wait) ** 3), .92 * fade, hash(k, 6), true, sat); } }
          for (let i = 0; i < (dry(fate, w) ? 0 : far ? flat > 1 ? 17 : 11 : 5); i++) {
            const a = far && i > 2 ? Math.PI / 2 - face + (hash(k, i + 10) - .5) * 1.1 : hash(k, i + 10) * 6.283, q = .5 + hash(k, i + 20) * (far && i > 2 ? 1.7 : .6);
            mark(p[0] + Math.cos(a) * q, base, p[2] + Math.sin(a) * q,
              (.05 + .1 * hash(k, i + 30)) * flat, .85 * fade * Math.min(1, fate?.seat ? Math.max(0, age - 14 - 14 * q) / 2 /* each as it lands */ : u * 5), hash(k, i));
          }
        }
      }
      if (age >= 0 && age < 190 && pose(r, slot, opens, frameAt(r, opens), this.buf)) {
        const ride = w.how === 'cut' && w.part === 'head' && hulk(b.type) && rideOf(ix, b.id, w.tick);
        if (ride && ride.by === w.by && ride.to >= w.tick) {
          // The ordinary head burst would be inside his chest. Follow the alternating axe strokes instead.
          if (age < 1.5 * HZ) {
            axeBite(b, this.buf, w.tick - ride.from, this.v, this.d, tensionAt(ix, b.id, w.tick));
            const p = this.v.toArray(), s = age / HZ, force = w.last ? 3.6 : 2.7;
            this.chips(p, s, k, w.last ? 40 : 23, cBLOOD, 2.6, .04, force * this.d.x, .8 + force * this.d.y, force * this.d.z, .008);
            this.dust(p, s + .03, k + 1, 5, cMIST, .35, .28, .66, .1, .32);
          }
          continue;
        }
        const q = this.buf, fate = w.last ? fateAt(r, w.id, tick) : undefined, yaw = splashed(fate, w, q), big = w.last && w.how !== 'arrow', under = big && w.how === 'blow' && fate?.flat && squeezed(fate, tick) >= 0, s = under ? squeezed(fate!, tick) : age / HZ, held = fate?.maul && !fate.maul.dog && fate.off; let y = under ? sole(q, b.dims) + 0.12 : DWARF.has(b.type ?? '') ? q[1] - b.dims[0] - b.dims[1] + (w.part === 'head' ? 1.2 : w.part === 'body' ? .9 : w.part[0] === 'a' ? .84 : .4) : q[1] + (w.part === 'head' ? 0.65 : w.part === 'body' ? 0.25 : w.part[0] === 'a' ? 0.2 : -0.45); const v = w.how === 'arrow' ? 1 : 1.7;
        this.fine = !!fate?.seat; const near = hulk(b.type) ? woundIn(ix, slot, opens, w.part, (b.dims[0] + b.dims[1]) * 2 / 1.74) : undefined; if (near) { [q[0], y, q[2]] = near; }
        if (fate?.seat && w.part === 'head') { BV.set(0, .62, 0).applyQuaternion(BQ.set(q[3], q[4], q[5], q[6])); q[0] += BV.x; y = q[1] + BV.y; q[2] += BV.z; } // out of the neck as it is drawn
        if (fate?.seat && w.last) continue; /* see spurts */ if (fate?.off === 'head') [q[0], y, q[2]] = stooped(fate, [q[0], y, q[2]]) as [number, number, number];
        if (big && fate?.flat && (fate.slow ?? 0) > 3) { if (!under) continue; /* a log only takes his feet away at first */ q[0] += Math.sin(yaw) * .6; q[2] += Math.cos(yaw) * .6; /* it bleeds at the shins it has gone over, which lie behind him by then */ }
        // it runs off whoever is up there and rains down
        if (torn && !w.last && !this.reduced) for (let j = 1; j < 9; j++) { const t = w.tick + j * 11; if (tick >= t && tick < t + 70 && t < (ix.down.get(b.id) ?? Infinity) && pose(r, slot, t, frameAt(r, t), afloat)) this.chips([afloat[0], afloat[1] - .15, afloat[2]], (tick - t) / HZ, k + 300 + j, 3, red, .5, .036); }
        if (held || torn && !FLYERS.has(b.type ?? '') && ix.wounds.get(w.id)?.some(o => o.off && !o.last && o.tick === w.tick) /* see gush */) continue; /* see parts */ if (fate?.hung) { this.struck(r, fate, slot, tick, k, yaw, dry(fate, w)); continue; } if (s < 2.17) this.chips([q[0], y, q[2]], s, k, dry(fate, w) ? 0 : big && fate?.falls && !under ? 8 : big ? 44 : w.last ? 22 : torn ? this.reduced ? 14 : 38 : 14, red, big ? 2.5 : torn ? 2.3 : 1.8, big ? 0.03 : w.last ? 0.034 : torn ? .042 : 0.024, Math.sin(yaw) * v, under ? -0.6 : 0.5, Math.cos(yaw) * v); if (s < 2.17) this.dust([q[0], y - 0.1, q[2]], s, k + 1, dry(fate, w) ? 0 : big || w.last ? 5 : 2, cMIST, big ? 0.35 : 0.25, big ? 0.24 : 0.2, 0.4, 0, 0.35);
      }
    }
  }
  /** The pool where a creature stood when it lost a limb, and the one the limb lies in. */
  private under(f: Fate, tick: number, k: number, fade: number, mark: (x: number, base: number, z: number, radius: number, alpha: number, seed: number, large?: boolean) => void) {
    if (!f.at) return; const falls = falling(f), K = f.size ?? 1, end = tossed(falls ?? f, f.tick + 3000, partHeight(falls ?? f) * K, K), age = tick - f.tick, grow = (a: number, b: number) => 1 - (1 - Math.min(1, Math.max(0, age - a) / b)) ** 3, [x, y, z] = f.at;
    mark(x, y, z, .62 * grow(6, 90), .92 * fade, hash(k, 3), true);
    for (let i = 0; i < 8; i++) { const a = f.at[3] + f.yaw + (hash(k, i + 10) - .5) * 1.2, q = .7 + 1.6 * hash(k, i + 20); mark(x + Math.sin(a) * q, y, z + Math.cos(a) * q, .06 + .12 * hash(k, i + 30), .85 * fade * grow(8 + i * 2, 10), hash(k, i)); }
    if (falls && !end.wet) mark(end.x, falls.at![1], end.z, .42 * grow(falls.tick - f.tick + end.T * HZ, 150), .92 * fade, hash(k, 6), true);
  }
  private seat = new THREE.Vector3();
  /** A creature's limb or head comes off: a burst the way of the blow, drops off the part as it turns, and a stump that pumps ever weaker. */
  private gush(r: Recording, f: Fate, slot: number, key: string, tick: number) {
    const b = r.bodies[slot], foul = b.type === 'zombear', cols = foul ? cFOUL : cBLOOD, slow = foul ? .5 : 1, rich = great(b) ? 1.9 : 1, K = f.size!, up = partHeight(f) * K, s = (tick - f.tick) / HZ, k = f.tick * 37 + slot + key.length, way = (f.at?.[3] ?? 0) + f.yaw, dx = Math.sin(way), dz = Math.cos(way), end = tossed(f, tick, up, K), from = tossed(f, f.tick, up, K), few = this.reduced ? .4 : 1;
    const start = (f as Loss).start ?? [from.x, from.y + (f.off!.startsWith('leg') ? .25 : .1), from.z], falls = falling(f);
    if (s < 2) { this.chips(start, s, k, Math.round(46 * few * rich), cols, 2.4 * slow, .048 * Math.sqrt(rich), dx * 2.6 * slow, 1.1 * slow, dz * 2.6 * slow); if (!foul) this.dust([start[0] + dx * .3, start[1], start[2] + dz * .3], s, k + 3, Math.round(5 * rich), cMIST, .4 * rich, .28 * rich, .5, -.5, .35); }
    if (falls) { const up = partHeight(falls) * K, { T } = falls === f ? end : tossed(falls, tick, up, K); for (let j = 1; j < 9 && j * 4 < T * HZ; j++) { const t = falls.tick + j * 4; if (tick < t || tick > t + 70) continue; const q = tossed(falls, t, up, K); this.chips([q.x, q.y, q.z], (tick - t) / HZ, k + 200 + j, 3, cols, .5 * slow, .034); } }
    for (const [x, z, at, size] of f.wash ?? []) if (tick > at) this.splash([x, 0, z], (tick - at) / HZ, k + at, size);
    // The raw end is known as it is drawn now. It sits on the body where it sat a moment ago.
    const raw = STUMPS.get(key); if (!raw || Math.abs(raw.tick - tick) > 1 || !pose(r, slot, tick, frameAt(r, tick), this.buf)) return;
    const body = () => BQ.set(this.buf[3], this.buf[4], this.buf[5], this.buf[6]), at = this.seat; at.set(raw.x - this.buf[0], raw.y - this.buf[1], raw.z - this.buf[2]).applyQuaternion(body().invert());
    for (let j = foul ? 2 : 1; j < 20; j += foul ? 2 : 1) {
      const t = f.tick + j * 14; if (tick < t || tick > t + 80 || !pose(r, slot, t, frameAt(r, t), this.buf)) continue;
      BV.copy(at).applyQuaternion(body()); const p = [this.buf[0] + BV.x, this.buf[1] + BV.y, this.buf[2] + BV.z], w = 1 - j / 21, out = Math.hypot(BV.x, BV.z) || 1, v = 1.5 * w * slow;
      for (let q = 0; q < (foul ? 1 : 3); q++) this.chips(p, (tick - t) / HZ - q * .035, k + j * 11 + q, tick - t < q * 2.7 ? 0 : Math.round((4 + 5 * w) * few * rich), cols, .5 * slow, .034 * Math.sqrt(rich) + .014 * hash(k, j + 20), BV.x / out * v, (f.off === 'head' ? 1.7 : .5) * w * slow, BV.z / out * v);
    }
  }
  /** Limbs lost by those who fight on. */
  private losses(r: Recording, tick: number) {
    // where somebody a horseman threw strikes the ground, and all along the way he skids on it
    for (const w of r.wounds ?? []) { if (w.tick > tick) break; if (!w.last || tick - w.tick > 130 || !w.by.startsWith('reliefCavalry')) continue; const slot = indexOf(r).slot.get(w.id), b = r.bodies[slot ?? -1], rode = b && riddenOf(r, b); if (!rode) continue;
      const since = tick - w.tick; if (!dry(fateAt(r, w.id, tick), w)) for (let t = 1; t < THROWN; t += 3) { const age = since - t; if (age < 0 || age > 60 || !pose(r, slot!, w.tick + t, frameAt(r, w.tick + t), this.buf)) continue; this.chips([this.buf[0] + rode.x * outBy(t), this.buf[1] + .15 - .5 * (t / THROWN) ** 2, this.buf[2] + rode.z * outBy(t)], age / HZ, w.tick * 31 + slot! + 700 + t, t < 3 ? 16 : 5, cBLOOD, t < 3 ? 1.6 : .7, .032, Math.sin(rode.way) * 1.6, .6, Math.cos(rode.way) * 1.6); }
      for (const [on, n, fast, size] of struckAt(rode)) { const age = tick - w.tick - on, p = age >= 0 && age < 46 ? this.buf : undefined; if (!p || !pose(r, slot!, w.tick + on, frameAt(r, w.tick + on), p)) continue; const low = [p[0] + rode.x, rode.floor + .06, p[2] + rode.z], key = w.tick * 31 + slot! + 900 + on; this.dust(low, age / HZ + .04, key, n, cDUST, fast, size, .55, .12, .8); if (n > 6) this.chips(low, age / HZ, key + 1, this.reduced ? 4 : 14, cDUST, 2.6, .055, Math.sin(rode.way) * 1.6, 1, Math.cos(rode.way) * 1.6); } }
    for (const w of r.wounds ?? []) { if (w.tick > tick) break; if (!w.off || w.old || w.last || tick - w.tick > 6 * HZ) continue; const f = tornOff(r, w.id, tick).find(l => l.wound === w), slot = indexOf(r).slot.get(w.id); if (f && slot !== undefined) this.gush(r, f, slot, w.id + f.off, tick); }
  }
  /** Where the teeth were as a drop left them at `t`: where they were seen, or about there after a jump. */
  private mouth(r: Recording, f: Fate, t: number, tick: number): [number, number, number] | undefined {
    const m = f.maul!, guess = maw(r, f, t), raw = m.dog ? undefined : STUMPS.get(m.by + ' jaws'); if (!guess || !raw) return guess;
    let at = MOUTHS.get(m); if (!at) MOUTHS.set(m, at = new Map());
    if (raw.tick === tick && tick - t < 2 && !at.has(t)) at.set(t, [raw.x, raw.y, raw.z]);
    return at.get(t) ?? guess;
  }
  /** What leaves a neck as a sword goes through it, on the side where that comes out: a thin dark line round it where the edge is in, and as the head parts from it, streaks that are torn off one after the other, each on a way of its own round that of the blade, up and out, quick at its tip and slow where it lets go. Every third drop flies by itself. All of it falls like water. */
  private sprays(p: readonly number[], s: number, key: number, way: number, /** how far it is to the ground */ high = 1.4) {
    const cut = [Math.sin(way), Math.cos(way)], swells = 1 + .8 * Math.exp(-(((s - .058) / .03) ** 2)); if (s < .03) for (let i = 0; i < 9; i++) { const a = i / 9 * 2 * Math.PI, x = Math.sin(a), z = Math.cos(a), on = .09 * x, by = .16 * z /* longer the way the blade lies */; this.put(SPARK, p[0] + cut[0] * on + cut[1] * by, p[1] + 1.6 * s + .004 * Math.sin(5 * a), p[2] + cut[1] * on - cut[0] * by, .009, cSPRAY[i % 2], 1 - s / .03, 0, .6, 0, cut[0] * z - cut[1] * x, 0, cut[1] * z + cut[0] * x, .04); } for (let i = 0; i < (this.reduced ? 40 : 200); i++) {
      const h = (n: number) => hash(key, i * 9 + n), j = i % 7, of = (n: number) => hash(key + 7, j * 5 + n), lone = i % 3 === 0, back = h(0) /* from the tip of its streak, 0, to the end of it */, born = lone ? .008 + .034 * h(1) : (.004 + .003 * j + .024 * back), t = s - born; if (t < 0) continue;
      const thick = h(2) ** 3, v = lone ? (.8 + 5.4 * h(3) ** 1.6) * (1 - .4 * thick) : (5 + 4 * of(0)) * (1 - .75 * back), a = way + (lone ? h(4) + h(5) - 1 : (j / 6 - .5) * 1.3 + .2 * (of(1) - .5) + (h(4) - .5) * (.04 + .16 * back)), slow = v * Math.exp(-t / .2), out = .04 + (v - slow) * .2 + (lone ? 0 : (h(5) - .5) * t * .9), vy = lone ? .1 + 2.3 * h(6) ** 1.4 : .3 + 1.9 * of(2) * (1 - .35 * back) + .9 * (h(6) - .5) /* so a streak comes apart into drops */, L = (vy + Math.sqrt(vy * vy + 32 * high)) / 16 /* down to the grass: none of it goes out in the air */, side = ((lone ? h(7) : of(4)) - .5) * .09; if (t > L) continue;
      this.put(SPARK, p[0] + cut[1] * side + Math.sin(a) * out, p[1] + (h(8) - .5) * .04 + vy * t - 8 * t * t /* as heavy as the drops of the neck */, p[2] - cut[0] * side + Math.cos(a) * out, swells * (1 - .7 * t) * (lone ? .01 + .03 * thick : .013 + .016 * (1 - back) * (.4 + .6 * h(2))), cSPRAY[lone ? i % 3 : (j + (i % 5 ? 0 : 1)) % 3], Math.min(1, (L - t) * 30), 0, .6, 0, Math.sin(a) * slow, vy - 16 * t, Math.cos(a) * slow, lone ? .003 + .007 * h(7) ** 2 : .012);
    }
  }
  /** What the worst deaths add: a wide burst, a pumping stump, and a splash where a falling body lands. */
  private spurts(r: Recording, tick: number) {
    for (const { tick: at, pos, grinds = [pos], name, rate } of KNOCKS.get(r) ?? []) { const s = (tick - at) / HZ, k = at * 23; if (s < (name === 'swing' ? -.1 : 0) || s > 1.4) continue;
      if (name === 'swing') { // Light along the way the edge has just come, from where it is now: two and a half ticks of it, and nothing once the blade slows down or the head is on its way. From where the whole battle is seen the sword itself is a hair.
        const now = s * HZ + 5 /* since the first of them */, shows = Math.min(1, Math.max(0, now)) * Math.min(1, Math.max(0, 9.5 - now) / 2.5), on = (i: number, k: number, c: number) => { const n = Math.min(grinds.length / 2 - 1, i), a = Math.floor(n) * 2, b = Math.min(grinds.length - 2, a + 2), f = n % 1, of = (j: number) => grinds[j][c] + (grinds[j + 1][c] - grinds[j][c]) * k; return of(a) * (1 - f) + of(b) * f; };
        for (let n = 0; n < 10 && shows; n++) for (let j = 0; j < 14 && now * 4 - n >= 1; j++) { const i = now * 4 - n, p = [0, 1, 2].map(c => on(i, j / 13, c)), q = [0, 1, 2].map(c => on(i - 1, j / 13, c)), d = p.map((v, c) => v - q[c]), quick = Math.min(1, Math.hypot(...d) / .08);
          this.put(SPARK, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, .08, cMORTAR[0], .32 * shows * quick * (1 - n / 10) ** 1.6 * (.3 + .05 * j) * Math.min(1, (14 - j) / 4) /* no edge where it ends, or it is a pane of glass */, 0, BEHIND, 0, d[0], d[1], d[2], .5); }
        // Drawn larger from far off that light is a puff of mist. There it is one line instead, on the way the end of the edge has come in three ticks, that runs out at both ends.
        const long = Math.min(12, Math.floor(now * 4)); for (let n = 0; n < long && shows; n++) { const i = now * 4 - n, arm = rate < 1 /* down through an arm: from the very point of the blade, and widest there, or it stays hanging over his head */, far = arm ? 1.2 : .85, p = [0, 1, 2].map(c => on(i, far, c)), q = [0, 1, 2].map(c => on(i - 1, far, c)), d = p.map((v, c) => v - q[c]), wide = arm ? (1 - (n + .5) / long) ** .6 : Math.sin(Math.PI * ((n + .5) / long) ** .7);
          this.put(SPARK, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, .049 * wide, WHITE, shows * wide * Math.min(1, Math.hypot(...d) / (arm ? .04 : .08)), .7, arm ? LOW : LINE, 0, d[0], d[1], d[2], 1); } }
      else if (name === 'clash') { const wood = rate < 1 /* the rim of a shield: less light, and splinters off it */; if (wood) this.chips(pos, s, k + 9, this.reduced ? 5 : 16, cWOOD, 2.6, .034, 0, .8); grinds.forEach((p, i) => { const u = s - i / HZ; if (u >= 0) this.sparks(p, u + .01, k + i, this.reduced ? 3 : (i ? 6 : 14) >> +wood, cMORTAR, 4, .055, 9, .4); }); const now = grinds[Math.round(s * HZ)]; if (now && !this.reduced) this.put(HALO, ...now, .11, cMORTAR[0], .55 * Math.exp(-s * 24), 1); } /* where the two cross for as long as they do, and gone before the cut */
      else { // The ground jumps out from under him, low and to all sides, pale over the earth it comes from: a ring that runs outwards, since puffs on top of him would be cut by his coat and hide him.
        const chest = name === 'thud', n = chest ? 9 : 6, out0 = chest ? .3 : .16, out = out0 + (chest ? .32 : .22) * (1 - Math.exp(-s / .13)); for (let i = 0; i < n; i++) { const a = (i + .6 * hash(k, i)) * 2 * Math.PI / n; this.dust([pos[0] + Math.cos(a) * out, pos[1] - .02, pos[2] + Math.sin(a) * out], s + .03, k + i, 2, cDUST, .3, chest ? .2 : .17, chest ? .7 : .6, .1, chest ? .55 : .45);
          if (!this.reduced && (chest || i % 2)) this.chips([pos[0] + Math.cos(a) * out0, pos[1] + .03, pos[2] + Math.sin(a) * out0], s, k + 40 + i, chest ? 2 : 1, cDUST, .7, .02, Math.cos(a) * 1.1, chest ? .7 : .3, Math.sin(a) * 1.1); } } }
    const ix = indexOf(r);
    for (let i = since(r.events, tick - 6 * HZ); i < r.events.length && r.events[i].tick <= tick; i++) {
      const e = r.events[i], f = e.type === 'down' ? fateAt(r, e.id, tick) : undefined, slot = ix.slot.get(e.id); if (!f || slot === undefined) continue;
      if (f.size && parted(f)) { this.gush(r, f, slot, e.id, tick); continue; }
      if (f.bleeds) { this.fine = true; for (const [n, d] of f.bleeds(tick).drops.entries()) { const t = (tick - d.at) / HZ; if (t < 0 || tick > d.lands || this.reduced && n % 2) continue; const [x, y, z] = d.p, [vx, vy, vz] = d.v; const fresh = .5 * Math.max(0, 1 - t * 12); /* for a moment it is as bright as it gets, or nobody sees it from where the whole battle is seen */ this.put(SPARK, x + vx * t, y + vy * t - DROPS_FALL / 2 * t * t, z + vz * t, d.size * (1 + .7 * fresh), d.dark !== undefined ? RUNS.lerpColors(cSPRAY[n % 3], cFRESH, .8 * (1 - d.dark) /* the heavy ones stay bright all the way down, to be seen from far off */).multiplyScalar(1 - .5 * d.dark) : fresh ? RUNS.lerpColors(cSPRAY[n % 3], cFRESH, fresh) : cSPRAY[n % 3], Math.min(1, (d.lands - tick) / 1.5 + .3) * (1 - .3 * (d.dark ?? 0)), 0, .6 + 2 * fresh, 0, vx, vy - DROPS_FALL * t, vz, .006 + .02 * fresh /* and drawn out, so that they are one spurt there and drops only later */); } continue; } // see bleeds in headsman.ts
      // `side` and `up` are measured on the body itself, so a stump is found however it lies
      const rode = riddenOf(r, r.bodies[slot]), at = (t: number, side: number, up: number, lift = 0) => { if (!pose(r, slot, t, frameAt(r, t), this.buf)) return null; const b = this.buf; if (rode && t >= rode.down) { const half = b[1] - sole(b, r.bodies[slot].dims); thrownOn(r, r.bodies[slot], { ...rode }, t, BV, BQ, half > .5 ? half : .85, rode.floor); const [x, y, z] = [BV.x, BV.y, BV.z]; BV.set(side, up + .85, 0).applyQuaternion(BQ); return [x + BV.x, Math.max(rode.floor + .05, y + BV.y) + lift, z + BV.z]; } BQ.set(b[3], b[4], b[5], b[6]); BV.set(side, up, 0).applyQuaternion(BQ); return [b[0] + BV.x, b[1] + BV.y + lift, b[2] + BV.z]; };
      const s = (tick - f.tick) / HZ, k = f.tick * 37 + slot, open = parted(f), m = f.maul, off = f.burst ? 'head' : f.off, side = off === 'armL' || off === 'legL' ? 1 : off === 'armR' || off === 'legR' ? -1 : 0, arm = off === 'armL' || off === 'armR';
      const [sx, sy] = off === 'head' ? [0, 0.62] : arm ? [side * 0.26, 0.42] : side ? [side * 0.11, -0.42] : [0, 0.05], way = m ? m.toward : f.seat?.way ?? (f.at?.[3] ?? 0) + f.yaw, dx = Math.sin(way), dz = Math.cos(way); this.fine = !!f.seat;
      // squeezed out from between the teeth at every jerk
      if (m) for (let j = 0; j < (m.dog ? 4 : 8); j++) {
        const t = m.dog ? m.from + j * 7 : jerked(f, j); if (!m.dog && f.off && t >= f.tick) break; if (tick < t || tick > t + 80) continue;
        const p = m.dog ? at(t, sx, m.part === 'body' ? 0.35 : sy) : teeth(r, f, t), out = j % 2 ? 1 : -1, far = m.dog ? 1.1 : 2.1, on = m.dog ? .9 : .4;
        if (p) this.chips(p, (tick - t) / HZ, k + 60 + j, m.dog ? j ? 7 : 12 : 5 + j, cBLOOD, 0.9, m.dog ? 0.026 : 0.034, dx * on + dz * out * far, m.dog ? 0.5 : 1, dz * on - dx * out * far);
      }
      // what comes off leaves a trail, and so does what the beast runs off with
      if (f.off && !m) { const K = f.seat?.k ?? 1, up = partHeight(f) * K, end = tossed(f, tick, up, K); for (let j = 1; j < 9 && f.tick + j * 4 < f.tick + end.T * HZ; j++) { const t = f.tick + j * 4; if (tick < t || tick > t + 70) continue; const q = tossed(f, t, up, K); this.chips([q.x, q.y, q.z], (tick - t) / HZ, k + 200 + j, 3, cBLOOD, 0.5, 0.026); } }
      for (const [x, z, at, size] of f.wash ?? []) if (tick > at) this.splash([x, 0, z], (tick - at) / HZ, k + at, size);
      if (m?.torn) for (let t = f.tick + 4; t < Math.min(tick + 1, m.drop); t += 5) { const p = tick > t + 60 ? undefined : this.mouth(r, f, t, tick); if (p) this.chips(p, (tick - t) / HZ, k + t, 2, cBLOOD, 0.3, 0.026); }
      // the crack of a neck throws a puff off the collar
      if (f.neck !== undefined && !f.flat && !open && tick >= f.neck && tick < f.neck + 40) { const p = at(f.neck, 0, .5); if (p) this.dust(p, (tick - f.neck) / HZ + .05, k + 31, 6, cPOWDER, .28, .15, .75, .2, .5); }
      // and where the man whose neck gave lands
      if (f.neck !== undefined && !f.flat && !f.maul && tick >= f.neck + 36 && f.cues.some(c => c[1] === 'snap')) { const p = at(f.neck + 36, 0, .35); if (p) { p[1] = Math.max(.05, p[1] - .25); this.dust(p, (tick - f.neck - 36) / HZ + .04, k + 51, 9, cDUST, .9, .34, .5, .15, .9); } }
      // off the side of a skull: chips and a flash of grit on the very tick they touch, gone in a fifth of a second
      if (f.neck !== undefined && !f.flat && !f.maul && s >= 0 && s < .2 && f.cues.some(c => c[1] === 'snap')) { const p = at(f.tick, 0, .72); if (p) { this.sparks(p, s + .04, k + 41, 5, cMORTAR, 2.2, .08, 6); this.chips(p, s + .03, k + 42, 11, cSTONE, 3, .045); } }
      // thrown or fallen, he throws up the ground where he comes down
      { const on = f.fell ? f.landed : f.flung && !f.hung ? f.tick + 36 : undefined; if (on !== undefined && tick >= on && tick < on + 40) { const p = at(on, 0, 0); if (p) { p[1] = (f.fell?.[1] !== undefined ? Math.max(.05, p[1] - .3) : .05); this.dust(p, (tick - on) / HZ + .04, k + 61, 20, cDUST, 2.6, .42, .6, .08, .8); this.chips(p, (tick - on) / HZ, k + 62, 14, cDUST, 2.8, .06); } } }
      // a rock is dusty: it shows at the first touch, over the head it comes down on
      if (f.flat && f.slow === ROCK && s >= 0 && s < .5) { const p = at(f.tick, 0, 0.86); if (p) this.dust(p, s + 0.07, k + 13, 5, cSTONE, 0.5, 0.2, 0.45, 0.1, 0.4); /* a small puff off the blow itself, gone at once */ }
      if (f.flat && f.slow === ROCK && f.pressed !== undefined && tick >= f.pressed && tick < f.pressed + HZ) { const p = at(f.tick, 0, 0); if (p) { p[1] = (f.at?.[1] ?? 0) + .03; /* out along the ground as it has him down: up in the air it would hang there with nothing to come from */ this.dust(p, (tick - f.pressed) / HZ + .07, k + 12, 4, cSTONE, 1.9, 0.14, 0.3, 0.05, 0.6); this.dust(p, (tick - f.pressed) / HZ + .07, k + 14, 10, cDUST, 2.2, .18, .24, .04, .6); /* thin and fast outwards, so that he is seen under it */ /* what is in him leaves at once, out from under it all round */ this.chips([p[0], p[1] + .14, p[2]], (tick - f.pressed) / HZ + .03, k + 15, 30, cBLOOD, 2.6, .036); } }
      // a deck strikes the head first. What runs out along the ground comes once the body has folded up under it
      const under = f.flat ? squeezed(f, tick) : -1;
      if (under >= 0 && under < 2) { const p = at(f.tick, 0, 0); if (p) { p[1] = (f.at?.[1] ?? p[1]) + 0.12; if ((f.slow ?? 0) > 3) { p[0] += dx * .6; p[2] += dz * .6; } /* a log drives it out ahead of itself */ if (f.slow) this.chips(p, under, k, 64, cBLOOD, 2.6, 0.05, dx * 3, 1.1, dz * 3); else this.chips(p, under, k, 64, cBLOOD, 5.6, 0.038, 0, -1.3); this.dust(p, under, k + 3, 4, cMIST, 1.1, 0.24, 0.4, -0.1, 0.6); /* a deck that hung first drives it out from under its edges, a rock would only veil whoever it lies on */ if (f.whole && f.pressed! - f.whole.tick > 40) { /* low, so that it is seen to come from under there */ this.dust(p, under, k + 9, 20, cDUST, 3.4, 0.6, 0.8, 0.12, 1.3); this.chips(p, under, k + 11, 26, cDUST, 5, 0.04, 0, -1); } else this.dust(p, under, k + 9, 3, cDUST, 2.4, 0.22, 0.3, 0.05, 0.6); } }
      if (!(m && f.off) && !(f.flat && f.slow) && open && s >= 0 && s < 2) { const p = at(f.tick, sx, sy); if (p) { if (off === 'head') stooped(f, p); if (f.seat) { /* off the far side with the blade. What makes the red cloud is the neck itself, a moment later */ const a = f.seat.cut - .5 /* the edge comes out of the neck a little away from the one who holds it */, x = Math.sin(a), z = Math.cos(a); this.sprays(p, s, k + 90, a, p[1] - f.at![1]); for (const [i, v] of [1, 2, 3.2].entries()) this.chips(p, s - (i + 1) / HZ, k + 31 + i, 6, cBLOOD, .9 + .3 * i, .032, x * v, .3, z * v); /* some drops further than others, or they fly off as one lump */ } if (f.half) { p[0] += dx * .1; p[1] += .04; p[2] += dz * .1; /* a sheet of it flies off with the blade, out of the gap as that opens */ this.chips(p, s, k + 21, 50, cBLOOD, 1.5, 0.05, dx * 4.2, 1.1, dz * 4.2); /* and it wells out where the blade went in */ this.chips([p[0] - dx * .14, p[1], p[2] - dz * .14], s, k + 22, 34, cBLOOD, 1.6, 0.05, -dx * 1.4, 1.1, -dz * 1.4); } if (!f.seat) { this.chips(p, s, k, 40, cBLOOD, 1.7, 0.036, dx * 2.4, 0.7, dz * 2.4); this.dust([p[0] + dx * 0.3, p[1], p[2] + dz * 0.3], s, k + 3, 4, cMIST, 0.3, 0.2, 0.45, -0.5, 0.35); } } }
      // the body is not drawn exactly where the battle has it, least of all while it flies: the blood comes from the end that is seen
      const raw = open && !f.half ? STUMPS.get(e.id) : undefined, from = raw && Math.abs(raw.tick - tick) < 2 ? at(tick, sx, sy) : null, ox = from ? raw!.x - from[0] : 0, oy = from ? raw!.y - from[1] : 0, oz = from ? raw!.z - from[2] : 0;
      if (m && f.off && s >= 0 && s < 1.6) this.parts(r, f, tick, k, t => { const p = at(t, sx, sy); if (p) { p[0] += ox; p[1] = Math.max(p[1] + oy, (f.at?.[1] ?? 0) + .06); p[2] += oz; } return p; }, dx, dz);
      // Whoever is thrown takes their blood along. Whoever sinks down where they stand does so sooner than the battle has them fall: what left the stump was never higher over it than it has dropped since.
      const thrown = f.flung || f.half;
      // A neck that a sword went through is drawn where LAIDS has it at every tick: each drop leaves it from there, the way it points then and as fast as he falls, or a column of it stays in the air behind him.
      if (f.seat) for (let t = tick; t > tick - 40 && t >= f.tick + 5; t--) { const i = t - f.tick, w = Math.max(...BEATS.map(([beat, w]) => i < beat - 3 ? 0 : w * Math.exp((beat - 3 - i) / 5))), n = 8 * w; if (n < .8) continue; const p = at(t, sx, sy, .02); if (!p) continue; BV.set(0, (.7 + 2.1 * w) * (.65 + .7 * hash(k, i + 50)) /* no two alike, or they fly in a row */, 0).applyQuaternion(BQ); const { x, y, z } = BV, was = at(t - 1, sx, sy, .02) ?? p; this.chips(p, (tick - t) / HZ, k + i * 7, n, cBLOOD, .8, .046 + .014 * hash(k, i), x + (p[0] - was[0]) * HZ, y + (p[1] - was[1]) * HZ, z + (p[2] - was[2]) * HZ); }
      else if (open) for (let j = BEATS.length - 1; j >= 0; j--) { /* the newest first: there is only so much blood to draw, and what lies there already is missed least */ const [beat, w] = BEATS[j], t = f.tick + beat, lies = j > 0; if (tick < t || tick > t + 80) continue; const p = at(t, sx, sy, 0.05 + oy); if (!p) continue; const was = at(t - 4, sx, sy, 0.05 + oy) ?? p, on = thrown ? 15 : 0, mx = (p[0] - was[0]) * on, my = (p[1] - was[1]) * on, mz = (p[2] - was[2]) * on; at(t, sx, sy); /* it goes on with the body it leaves */ /* all of it on the stump as it is drawn: left where the battle had the neck, it is a cloud beside him */ p[0] += ox; p[2] += oz; if (raw && from) p[1] = Math.min(p[1], raw.y + 0.05 + 4.9 * ((tick - t) / HZ) ** 2); BV.set(arm ? side : 0, arm ? 0 : side ? -1 : 1, 0).applyQuaternion(BQ).multiplyScalar((lies ? 2.3 : 1.7) * w); /* out of a neck that lies on the ground it still jumps, lower every time */ if (off === 'head' && !thrown) BV.y = Math.max(BV.y, (j === 1 || j === 2 ? 2 : 1.6) * w * w); for (let q = 0; q < (off === 'head' && !thrown ? 6 /* a short jet, so that there is air between one beat and the next */ : lies ? 8 : 4); q++) this.chips(p, (tick - t) / HZ - q * (off === 'head' && !thrown ? 0.045 /* one after the other out of the neck: a jet that hangs together back to it */ : 0.024), k + (j + 1) * 11 + q, tick - t < q * 2.1 ? 0 : (off === 'head' && !thrown ? 7 : lies ? 4 : 3) + 5 * w, cBLOOD, 0.45 + 0.4 * hash(k, j), (off === 'head' && !thrown ? 0.048 : lies ? 0.034 : 0.026) + 0.014 * hash(k, j + 20), mx + BV.x * (1 - q * 0.16), my + (Math.max(0, BV.y) + (1.1 - q * 0.2) * w) * (thrown ? 1 : .6), mz + BV.z * (1 - q * 0.16)); }
      const hit = f.landed; if (hit !== undefined && tick >= hit && tick < hit + 120) { const p = at(hit, 0, 0); if (p) { p[1] = 0.12 + (slumps(f) ? f.at![1] : sole(this.buf, r.bodies[slot].dims)); /* whoever lands on his head has his middle far up */ this.chips(p, (tick - hit) / HZ, k + 5, 44, cBLOOD, 3, 0.045, 0, 0.5); const steel = f.flung && !f.hung && ARMED.has(r.bodies[slot].type!); /* armour hurled that far comes down hard. Around anybody else so much dust would hide what became of him */ for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, far = steel ? 1.1 : .8; /* a low ring, clear of him: more would hide what became of him */ this.dust([p[0] + Math.cos(a) * far, .03, p[2] + Math.sin(a) * far], (tick - hit) / HZ, k + 6 + i, 1, cDUST, steel ? .7 : .5, steel ? .3 : f.flung ? .24 : .13 /* off a wall the legs and the neck give as he strikes: that has to be seen */, steel ? .6 : .55, .08, steel ? 1 : .8); } } }
    }
  }
  /** Whom a hanging log hits is off with it in the same tick: the blood comes out of the back the log is at, wherever that is by then, and not where he stood. */
  private struck(r: Recording, f: Fate, slot: number, tick: number, k: number, way: number, dry: boolean) {
    const sx = Math.sin(way), sz = Math.cos(way);
    for (let j = 0; j < 8 && f.tick + j <= tick; j++) {
      const t = f.tick + j, s = (tick - t) / HZ, over = bowled(f, t), by = shoved(f, t) + .67 * Math.sin(over) - .14; if (s > 2.1 || !pose(r, slot, t, frameAt(r, t), this.buf)) continue;
      const p = [this.buf[0] + sx * by, this.buf[1] + .25 + lifted(f, t) - .3 * (1 - Math.cos(over)), this.buf[2] + sz * by];
      if (!dry) this.chips(p, s, k + j, 6, cBLOOD, 1.1, .034, sx * 1.7, .4, sz * 1.7); if (j === 3) this.dust(p, s, k + 1, dry ? 0 : 3, cMIST, .2, .2, .4, 0, .3);
    }
  }
  /** A limb comes away between two who go apart: each end bleeds for a moment from where it is by then, and what falls goes on with whoever has that end. */
  private parts(r: Recording, f: Fate, tick: number, k: number, stump: (t: number) => number[] | null, dx: number, dz: number) {
    for (let j = 0; j < 6; j++) {
      const t = f.tick + j * 2, s = (tick - t) / HZ, n = 9 - j; if (s < 0) break;
      const a = stump(t), b = this.mouth(r, f, t, tick), now = maw(r, f, t), was = now && maw(r, f, Math.max(f.tick, t - 2)), on = now && was ? [(now[0] - was[0]) * 12, (now[2] - was[2]) * 12] : [0, 0];
      if (a) this.chips(a, s, k + 40 + j, n + 4, cBLOOD, 1.2, .046, dx * .7, .2, dz * .7);
      if (b) this.chips(b, s, k + 50 + j, n, cBLOOD, .8, .046, on[0], 0, on[1]);
      if (!j) for (const p of [a, b]) if (p) this.dust(p, s, k + 3, 3, cMIST, .1, .17, .4, -.5, .3);
    }
  }
  private tone = new THREE.Color();
  private rut = lin('#46331f');
  private soot = lin('#201b16');
  private tracks(r: Recording, tick: number) {
    const ix = indexOf(r), start = frameAt(r, tick - 720), end = frameAt(r, tick);
    for (const b of ix.carts) {
      if (tick < b.born || tick > b.died + 720) continue;
      let lastX = Infinity, lastZ = Infinity;
      // Sample on a fixed frame grid, independent of scrub direction or FPS.
      for (let i = start + (3 - start % 3) % 3; i <= end; i += 3) {
        const f = r.frames[i];
        if (!alive(b, f.tick) || b.slot >= f.n) continue;
        const o = b.slot * STRIDE, x = f.xf[o] / QP, z = f.xf[o + 2] / QP;
        if (Math.abs(f.xf[o+1] / QP - b.dims[1] / 2) > .15 || Math.hypot(x-lastX, z-lastZ) < .075) continue;
        const yaw = Math.atan2(x-lastX, z-lastZ), fade = 1 - (tick - f.tick) / 720;
        const moved = Number.isFinite(lastX);
        lastX = x; lastZ = z;
        if (!moved || fade <= 0) continue;
        const burnt = (ix.scorch(b.id, f.tick) > .035);
        for (const side of [-1, 1]) {
          const offset = side * b.dims[0] * .45;
          const px = x + offset * Math.cos(yaw), pz = z - offset * Math.sin(yaw);
          if (r.scenario.moats?.some(m => px > m.x0 - .28 && px < m.x1 + .28 && pz > m.z0 - .28 && pz < m.z1 + .28)) continue;
          this.put(POOL, px, .009, pz, .27, burnt ? this.soot : this.rut, (burnt ? .43 : .24) * fade, 0,
            Math.PI / 2 - yaw, hash(i, b.slot + side), .23 + .085 * hash(i, side));
        }
      }
    }
  }
  play(r: Recording, tick: number, ghost = 0, contacts?: Punctures) {
    this.level = waterline(r.scenario);
    crumbles(r, tick, (p, s, k, what) => what === 'smoke' ? this.dust(p, s, k, 3, cSMOKE, .3, .42, .42, 1.5, 1.7) : this.dust(p, s, k, 2, cDUST, .32, .22, .4, .25, .8));
    if (!this.reduced) clods(r, tick, (p, s, k, by, vx, vz) => { this.chips(p, s, k, 20 * by, cEARTH, 2.1 * by, .032, vx, 1, vz); this.dust(p, s, k + 3, 7 * by, cDUST, .6, .55, .62 * by, .55, .9); });
    earthUp(indexOf(r), tick, (what, p, s, k, wide) => {
      if (what === 'crack') this.dust(p, s, k, this.reduced ? 2 : 5, cDUST, wide * 3.4, .3, .3, .2, .9);
      else if (what === 'burst') { this.dust(p, s, k, this.reduced ? 6 : 20, cDUST, wide * 6, .6, .5, .8, 1.6); this.dust(p, s, k + 60, this.reduced ? 3 : 10, cEARTH, wide * 3, .4, .34, 1.1, 1); }
      else if (!this.reduced && s >= 0) this.dust(p, s, k, 2, cDUST, wide, .24, .32, -.5, .9);
    });
    this.tracks(r, tick); this.brakes(r, tick); this.paws(r, tick); heels(r, tick, (p, s, k) => { this.dust(p, s, k, this.reduced ? 4 : 11, cDUST, .8, .34, .5, .35, .9); this.chips(p, s, k, this.reduced ? 1 : 6, cDUST, 1.6, .03); }); strikes(r, tick, (p, s, k) => { this.dust(p, s, k, this.reduced ? 5 : 18, cDUST, 1.2, .5, .55, .45, 1.2); this.chips(p, s, k, this.reduced ? 2 : 8, cEARTH, 1.6, .03); }); for (const b of r.bodies) if (b?.type === 'zombear') this.thumps(r, b, tick); else if (b?.type === 'stealthGrappler') this.alights(r, b, tick); else if (b?.type === 'vanguard' || b?.type === 'demolitionist') this.steams(r, b, tick); else if (b?.type === 'barrel') this.lit(b, r, tick); else if (b?.type === 'zombie') stirs(r, b, tick, (p, s, k, much) => { this.dust(p, s, k, this.reduced ? 3 : 8, cDUST, .45, .3 * much, .5, .3, 1); this.chips([p[0], p[1] + .04, p[2]], s, k, this.reduced ? 2 : 6, cCLOD, 1.4 * much, .032); }); else if (b?.type === 'siegeGiant') { this.sweeps(b, r, tick); this.topple(r, b, tick); }
    const ix = indexOf(r), P = this.arrows; let i = since(ix.thumps, tick - 150);
    for (; i < ix.thumps.length && ix.thumps[i].tick <= tick; i++) if (flops(r, ix.thumps[i])) this.rim(r, ix.thumps[i], tick); // before the stains of long ago, or there is nothing left to draw it with
    if (this.gore) this.blood(r, tick, contacts); i = since(ix.loud, tick - LIFE * HZ);
    for (; i < ix.loud.length; i++) { const e = ix.loud[i]; if (e.tick > tick) break; if (!e.cloud && tick - e.tick > 160) continue; this.kind = e.type === 'release' ? joinKind(r, e) : undefined; if (e.type === 'split' || e.type === 'fracture') blowWay(r, ix, e, this.way); if (e.type !== 'down' || !this.acted(r, { tick: e.tick, slot: ix.slot.get(e.id)! })) this.event(e, (tick - e.tick) / HZ, e.tick * 31 + i * 7); if (e.type === 'down' && e.id.startsWith('zombear')) this.drop(r, e.id, tick); if (e.type === 'splash' && e.power === SWIM.leave && e.id.startsWith('zombear')) this.runoff(r, e.id, e.tick, tick); }
    // about to give way: grit runs out of the joint before it goes
    if (!this.reduced) for (let n = 0; i < ix.loud.length && ix.loud[i].tick <= tick + LEAD && n < 24; i++) {
      const e = ix.loud[i], s = (tick + LEAD - e.tick) / HZ;
      if (e.type !== 'split' && e.type !== 'release' && e.type !== 'fracture' || e.manualRelease || e.other?.startsWith('boulder')) continue;
      n++; this.dust(e.pos, s, e.tick * 31 + i, 5, cDUST, .16, .17, .6, -.5, .7); this.chips(e.pos, s, e.tick * 31 + i, 4, cWOOD, .5, .03, 0, -.3);
    }
    for (i = since(ix.exchanges, tick - 33); i < ix.exchanges.length; i++) {
      const e = ix.exchanges[i];
      if (e.tick > tick) break;
      if (e.result === 'windup' || e.result === 'grapple') continue;
      const age = (tick - e.tick) / HZ, key = e.tick * 31 + e.to;
      if (e.result === 'parry') this.sparks([e.pos[0], e.pos[1] + .12, e.pos[2]], age, key, 6, cMORTAR, 2.7, .17, 9);
      if (e.result === 'chop') {
        if (r.bodies[e.to]?.kind === 'stone') this.chips(e.pos, age, key, 5, cMORTAR, 1.7, .024);
        else if (r.bodies[e.from]?.type === 'sapper') { const at = bark(r, e, ix.chops.get(r.bodies[e.to]!.id) ?? e.pos); this.chips(at, age, key, 12, cWOOD, 2.4, .055, .5); this.dust(at, age, key, 3, cMORTAR, .3, .12, .3, .1, .4); }
        else this.chips(e.pos, age, key, 6, cWOOD, 2.2, .035);
      }
      if (e.result === 'block') this.chips(e.pos, age, key, 4, cWOOD, 1.35, .021);
      if (e.bash || e.result === 'evade') this.dust([e.pos[0], Math.max(.03, e.pos[1] - 1.25), e.pos[2]], age, key, 4, cDUST, .32, .18, .34, .17, .36);
    }
    for (i = since(ix.treads, tick - 120); i < ix.treads.length; i++) { const t = ix.treads[i]; if (t.tick > tick) break; this.tread(t, (tick - t.tick) / HZ, t.tick * 19 + t.slot); }
    this.stonework(r, tick);
    if (r.scenario.moats?.length) this.wakes(r, tick);
    for (i = since(ix.thumps, tick - 150); i < ix.thumps.length; i++) { const t = ix.thumps[i]; if (t.tick > tick) break; if (!this.acted(r, t)) this.thump(t, (tick - t.tick) / HZ, t.tick * 17 + t.slot, r.bodies[t.slot]?.id.startsWith('limb-'), this.gore && t.stone && !t.water && this.dead(r, tick, t.p[0], t.p[2])); }
    if (!this.reduced) for (i = since(ix.rolls, tick - 126); i < ix.rolls.length; i++) { const t = ix.rolls[i]; if (t.tick > tick) break; if (this.acted(r, t)) continue; const s = (tick - t.tick) / HZ, k = t.tick * 13 + t.slot; this.dust(t.p, s, k, 5 + t.power * 6, cDUST, 0.4 + t.power * 0.5, 0.3 + t.power * 0.4, 0.3 + t.power * 0.2 /* thin: it must not veil what the stone has just done */, 0.7); if (t.power > 0.15) this.chips(t.p, s, k, 4, cDUST, 1.4 + t.power, 0.035); }
    const fi = frameAt(r, tick); for (const b of r.bodies) if (b && b.kind === 'boulder' && alive(b, tick)) for (let j = 1; j < 9; j++) { // a pale streak behind a flying stone
      const f = r.frames[fi - j], g = r.frames[fi - j + 1], o = b.slot * STRIDE; if (!f || !g || b.slot >= f.n || f.tick < b.born) break; const x = f.xf[o] / QP, y = f.xf[o + 1] / QP, z = f.xf[o + 2] / QP, vx = g.xf[o] / QP - x, vy = g.xf[o + 1] / QP - y, vz = g.xf[o + 2] / QP - z; if (vx * vx + vy * vy + vz * vz < 0.12) continue;
      this.put(SPARK, x, y, z, b.dims[0] * 0.9 * (1 - j / 10), cDUST[2], 0.13 * (1 - j / 9), 0, 0, 0, vx, vy, vz, 0.6);
    }
    pen.reset(); for (const s of ix.shotList) { if (s.what) { // drawn with whoever threw it, but a knife that glances off plate strikes sparks
        const since = tick - s.end, on = s.what === 'knife' && since >= 0 && since < 22 && s.hit ? r.bodies[ix.slot.get(s.hit) ?? -1] : undefined, t = (s.end - s.born) / HZ;
        if (on && isPlated(on.type)) this.sparks([s.from[0] + s.vel[0] * t + s.acc[0] * t * t / 2, s.from[1] + s.vel[1] * t + s.acc[1] * t * t / 2, s.from[2] + s.vel[2] * t + s.acc[2] * t * t / 2], since / HZ, s.id, 7, cGLOW, 2.45, .24, 10);
        continue;
      }
      const end = s.end, age = tick - s.born; if (age < 0 || tick > end + 240) continue; const stuck = tick > end, t = (Math.min(tick, end) - s.born) / HZ; const target = s.hit ? r.bodies[ix.slot.get(s.hit) ?? -1] : undefined; if (age > 900) continue;
      const start = s.from[1] - (age < SETTLES ? under(r.bodies[ix.slot.get(s.by) ?? -1]?.type, age) : 0), x = s.from[0] + s.vel[0] * t + (s.acc[0] * t * t) / 2, y = start + s.vel[1] * t + (s.acc[1] * t * t) / 2, z = s.from[2] + s.vel[2] * t + (s.acc[2] * t * t) / 2; this.d.set(s.vel[0] + s.acc[0] * t, s.vel[1] + s.acc[1] * t, s.vel[2] + s.acc[2] * t); const sp = this.d.length() || 1; this.d.divideScalar(sp);
      if (target && tick >= end && tick < end + 22) {
        const u = (tick - end) / HZ;
        const shield = target.kind === 'unit' && ix.wounds.get(target.id)?.some(w => w.part === 'shield' && w.tick === end);
        if (s.fire || shield || isPlated(target.type)) this.sparks([x,y,z], u, s.id, 7, cGLOW, 2.45, .24, 10);
        if (shield || ['board','log','engine','gate','bridge'].includes(target.kind)) this.chips([x,y,z], u, s.id, 5, cWOOD, 1.4, .016);
      }
      if (stuck && target?.kind === 'unit') continue;
      if (stuck) this.d.x += Math.sin((tick - end) * 1.3) * 0.12 * Math.exp((end - tick) / 9); this.q.setFromUnitVectors(this.up, this.d); pen.ghost = Math.max(ghost, stuck ? Math.max(0, (tick - end - 180) / 60) : 0); pen.seed = hash(s.id, 1); P.put(this.m.compose(this.v.set(x, y, z), this.q, this.one));
      if (!stuck) for (let j = 1; j < 4; j++) this.put(SPARK, x - this.d.x * j * 0.45, y - this.d.y * j * 0.45, z - this.d.z * j * 0.45, 0.028, s.side === 'home' ? cWATER[1] : cGLOW[1], 0.62 * (1 - j / 4), 0.6, 0, 0, this.d.x, this.d.y, this.d.z, 0.3);
      if (s.fire && !stuck) {
        this.put(HALO, x,y,z, .23, cGLOW[1], .6, 1);
        for (let j = 1; j <= 10; j++) {
          const delta = j * .009, a = t - delta;
          if (a < 0) break;
          const sx = s.from[0] + s.vel[0]*a + .5*s.acc[0]*a*a;
          const sy = start + s.vel[1]*a + .5*s.acc[1]*a*a;
          const sz = s.from[2] + s.vel[2]*a + .5*s.acc[2]*a*a;
          this.put(SPARK, sx,sy,sz, .025, cGLOW[1], .9 - .08*j, 1, 0, 0, this.d.x,this.d.y,this.d.z,.27);
          this.put(PUFF, sx,sy + .008*j,sz, .05 + .009*j, cSMOKE[1], .38 - .028*j, 0, j, hash(s.id,j));
        }
      }
      if (s.fire && tick < end + 60) for (let j = 0; j < 9; j++) { const tj = t - j * 0.009, k = stuck ? 1 - (tick - end) / 60 : 1; if (tj < 0) break; const fx = s.from[0] + s.vel[0] * tj + (s.acc[0] * tj * tj) / 2, fy = start + s.vel[1] * tj + (s.acc[1] * tj * tj) / 2, fz = s.from[2] + s.vel[2] * tj + (s.acc[2] * tj * tj) / 2; this.put(FLAME, fx, fy + j * 0.015, fz, 0.095 * (1 - j / 11) * (0.8 + 0.4 * hash(tick | 0, j)), cFIRE[j % 2], 0.9 * k * (1 - j / 9), 1, 0, hash(tick | 0, j + 9), stuck ? 0 : -this.d.x, stuck ? 1 : -this.d.y, stuck ? 0 : -this.d.z, 0.12); }
    }
  }
  dispose() { this.soft.geometry.dispose(); (this.soft.material as THREE.Material).dispose(); this.soft.dispose(); this.mesh.geometry.dispose(); const m = this.mesh.material as THREE.ShaderMaterial; m.uniforms.uTex.value.dispose(); m.uniforms.uFire.value.dispose(); m.uniforms.uSmoke.value.dispose(); m.dispose(); this.mesh.dispose(); this.arrows.dispose(); }
}
