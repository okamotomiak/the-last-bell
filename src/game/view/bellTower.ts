// The title screen: a bell tower with one way to play on each floor. Signs are real buttons, laid over the boards drawn here.
import { letGo, onLoan } from './letGo.ts';
import { loadField } from './field.ts';
import { loadWood } from './timberSkin.ts';
import { loadCut } from './cutStone.ts';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { hash } from '../../sim/math.ts';
import { Batch } from './batch.ts';
import { fxCloth, fxSmooth, uniforms } from './material.ts';
import { COL, Kit, bellGeo, clapperGeo } from './shapes.ts';
import { dress, type Block } from './towerArt.ts';
import { toys } from './towerPlay.ts';

/** Metres from one floor to the next, half the width, and the plane the signs hang in. */
const H = 1.9, W = 3.3, FACE = 2.95, BASE = 0.3, TOP = BASE + H * 6, FOV = 24;
export const COURSES = 15;
export type Room = 'bell' | 'campaign' | 'challenges' | 'survival' | 'long' | 'sandbox' | 'simulator' | 'designer' | 'lessons';
export interface Board { x: number; y: number; w: number; h: number }
const wide = (floor: number): Board => ({ x: 0, y: BASE + H * floor + 0.86, w: 4.6, h: 1.16 });
const half = (floor: number, side: number): Board => ({ x: side * 1.62, y: BASE + H * floor + 0.86, w: 3.06, h: 1.16 });
export const BOARDS: Record<Room, Board> = {
  bell: { x: 0, y: TOP + 0.72, w: 4.6, h: 1.1 }, campaign: wide(5), challenges: wide(4), survival: wide(3), long: wide(2),
  sandbox: half(1, -1), simulator: half(1, 1), designer: half(0, -1), lessons: half(0, 1),
};
/** How large the tower stands in the window. Pixels a metre, the middle of the tower across, and the height at mid screen. */
export function fit(w: number, h: number, done = false) {
  const beside = w >= 560 && w / h > 0.95, short = h < 600, top = beside ? 14 : 104, foot = beside ? 12 : 62;
  const tall = short ? 14 : done ? 19.4 : 16.7, scale = Math.min((h - top - foot) / tall, (w * (beside ? 0.56 : 0.98)) / 7.1);
  return { beside, scale, x: beside ? w * 0.67 : w / 2, y: (h / 2 - foot) / scale - 0.2 };
}
/** Courses of stone standing round the bell: one for every campaign yard held. */
export const courses = (wins: number) => Math.max(0, Math.min(COURSES, Math.floor(wins)));

const STONE = ['#bdb7a6', '#aca797', '#c6bda3', '#b3ab98'], stone = (i: number, j: number) => STONE[Math.floor(hash(i * 13 + 5, j * 7 + 3) * 4)];
type P3 = [number, number, number];
const D = 2.6, WALLS = [[0, 3.4], [1, W], [3, W], [4, W]] as const;
/** Plain blocks, until the scanned stone is in. */
function masonry(k: Kit, y0: number, w: number, d: number, seed: number) {
  k.box(w * 2 - 0.1, H, d * 2 - 0.1, { s: 'stone', c: '#8f8a7c', at: [0, y0 + H / 2, 0] }, 0);
  for (let r = 0; r < 4; r++) for (const [len, turn, off] of [[w, 0, d], [d, 1, w], [d, -1, w]] as const) {
    const n = Math.round(len * 2), step = (len * 2) / n;
    k.group(0, 0, 0, turn, () => { for (let i = 0; i < n; i++) k.box(step - 0.03, H / 4 - 0.03, 0.16, { s: 'stone', c: stone(i + seed * 9, r), at: [-len + (i + 0.5) * step, y0 + (r + 0.5) * (H / 4), off] }, 0.03); });
  }
}
/** Dressed stones bind the corners, long and short by turns. */
function corners(k: Kit) {
  for (const [f, w] of WALLS) for (let r = 0; r < 5; r++) for (const x of [-1, 1]) { const long = r % 2 ? 0.34 : 0.56, h = H / 5; k.box(long, h - 0.03, 0.9 - long, { s: 'stone', c: stone(f * 5 + r, x + 4), at: [x * (w + 0.05 - long / 2), BASE + H * f + (r + 0.5) * h, D + 0.09 - (0.9 - long) / 2] }, 0.035); }
}
function timbered(k: Kit, y0: number, w: number, d: number, c: string) {
  k.box(w * 2 - 0.12, H, d * 2 - 0.12, { s: 'plaster', c, at: [0, y0 + H / 2, 0] }, 0);
  const wood = { c: COL.frame, s: 'wood' } as const;
  for (const z of [d]) {
    for (const x of [-w, -w + 0.95, w - 0.95, w]) k.timber([x, y0, z], [x, y0 + H, z], 0.2, wood);
    for (const s of [-1, 1]) k.timber([s * w, y0 + 0.15, z], [s * (w - 0.95), y0 + H - 0.2, z], 0.13, wood);
  }
  for (const x of [-w, w]) { k.timber([x, y0 + 0.2, d], [x, y0 + H - 0.2, -d], 0.14, wood); k.timber([x, y0, -d], [x, y0 + H, -d], 0.2, wood); }
}
const ledge = (k: Kit, y: number, w: number, d: number) => { k.box(w * 2 + 0.36, 0.17, d * 2 + 0.36, { s: 'wood', c: COL.sawnB, ax: 0, at: [0, y, 0] }, 0.03); for (let i = -3; i <= 3; i++) k.box(0.2, 0.2, 0.36, { s: 'wood', c: COL.dark, at: [i * (w / 3.1), y - 0.15, d + 0.18] }); };
function sign(k: Kit, b: Board) {
  for (const s of [-1, 1]) k.bar([b.x + s * b.w * 0.38, b.y + b.h / 2, FACE], [b.x + s * b.w * 0.38, b.y + b.h / 2 + 0.22, FACE - 0.1], 0.03, { s: 'iron', c: COL.ironL });
  for (let i = 0; i < 2; i++) k.box(b.w, b.h / 2 - 0.02, 0.11, { s: 'wood', ax: 0, c: i ? '#59402b' : '#4f3826', at: [b.x, b.y + (i - 0.5) * b.h / 2, FACE] }, 0.03);
  for (const s of [-1, 1]) k.box(0.1, b.h + 0.06, 0.15, { s: 'bronze', c: COL.ochre, at: [b.x + s * (b.w / 2 - 0.1), b.y, FACE] }, 0.02);
}
/** Everything that stands still, up to the bell. */
function body(k: Kit) {
  const d = D, f = (n: number) => BASE + H * n;
  k.box(8, 0.34, 6.6, { s: 'stone', c: '#8b8677', at: [0, 0.12, 0] }, 0.08); // footing
  corners(k); timbered(k, f(2), 3.4, d, '#d8c7a2'); timbered(k, f(5), 3.42, d, '#c9ab86');
  for (let i = 1; i <= 6; i++) ledge(k, f(i), W + 0.08, d);
  // workshop: logs one side, a cart wheel and dressed stone the other
  for (const [x, y] of [[-4.3, 0.24], [-4.75, 0.24], [-5.2, 0.24], [-4.52, 0.62], [-4.98, 0.62], [-4.75, 1]]) k.pole(0.21, 0.22, 3, 8, { s: 'bark', c: COL.bark, at: [x, y, 1.2], r: [Math.PI / 2, 0, 0] }).pole(0.17, 0.17, 0.02, 8, { s: 'wood', c: COL.cutWood, at: [x, y, 2.72], r: [Math.PI / 2, 0, 0] });
  k.group(4.15, 0.62, 2.3, 1, () => k.wheel(0.6, 0.12)); for (const [x, y] of [[4.9, 0.25], [5.5, 0.25], [5.15, 0.75]]) k.box(0.56, 0.48, 0.6, { s: 'stone', c: stone(x * 10, 1), at: [x, y, 1.3] }, 0.04);
  // drawing floor: a hoist reaches out
  k.timber([3.1, f(1) + 1.45, 1.9], [4.75, f(1) + 1.45, 1.9], 0.18, { c: COL.sawn }).timber([3.3, f(1) + 0.6, 1.9], [4.2, f(1) + 1.4, 1.9], 0.12, { c: COL.sawnB });
  // the village floor has a lean-to and a chimney
  for (let i = 0; i < 6; i++) k.box(1.35, 0.07, 0.62, { s: 'thatch', c: i % 2 ? '#b0904f' : '#a28346', at: [-3.95, f(2) + 1.25, -1.5 + i * 0.6], r: [0, 0, 0.5] }, 0.02);
  for (const z of [-1.6, 1.6]) k.timber([-4.45, f(2) + 0.1, z], [-4.45, f(2) + 0.98, z], 0.11, { c: COL.frame }).timber([-3.3, f(2) + 0.02, z], [-4.5, f(2) + 0.12, z], 0.12, { c: COL.frame });
  k.box(0.78, 0.16, 0.88, { s: 'stone', c: '#877f70', at: [3.75, f(2) + 2.7, 0.8] }, 0.04);
  // survival: shields along the wall and spikes under them
  for (const s of [-1, 1]) { k.pole(0.36, 0.36, 0.07, 10, { s: 'wood', c: s < 0 ? COL.emberD : COL.verdD, at: [s * 2.86, f(3) + 0.5, 2.78], r: [Math.PI / 2, 0, 0] }).ball(0.1, { s: 'iron', c: COL.ironL, at: [s * 2.86, f(3) + 0.5, 2.83] }); for (let i = 0; i < 4; i++) k.bar([s * 3.3, f(3) + 0.35, 2 - i * 1.1], [s * 4.1, f(3) + 0.75, 2 - i * 1.1], 0.06, { s: 'wood', c: COL.cutWood }, 5); }
  // the bell floor, its rail, and the frame that carries the bell
  k.box(7.2, 0.22, 5.8, { s: 'wood', c: COL.sawnB, ax: 0, at: [0, TOP + 0.08, 0] }, 0.03);
  for (const s of [-1, 1]) { k.timber([s * 1.45, TOP + 0.1, 0], [s * 1.45, TOP + 3.75, 0], 0.27, { c: COL.frame }); for (const z of [-1, 1]) k.timber([s * 1.45, TOP + 0.2, z * 1.4], [s * 1.45, TOP + 1.9, 0], 0.16, { c: COL.frame }); k.timber([s * 1.45, TOP + 2.9, 0], [s * 0.8, TOP + 3.6, 0], 0.15, { c: COL.sawnB }); }
  k.timber([-1.8, TOP + 3.72, 0], [1.8, TOP + 3.72, 0], 0.3, { c: COL.frame });
}
/** The stone going up round the bell. */
const piers = (n: number) => Array.from({ length: n * 4 }, (_, i): Block => { const c = i >> 2, w = 0.92 - (c % 2) * 0.05; return [(i & 1 ? 1 : -1) * 2.95, TOP + 0.34 + c * 0.31, (i & 2 ? 1 : -1) * 2.05, w, 0.29, w]; });
/** Scaffolding over the bell, then the roof once it is all there. */
function crown(k: Kit, n: number) {
  const roof = (y: number, w: number, d: number, h: number) => { const g = new THREE.ConeGeometry(1, h, 4, 1).rotateY(Math.PI / 4).scale(w * 1.414, 1, d * 1.414); k.geo(g, { s: 'thatch', c: '#8a3d2f', at: [0, y + h / 2, 0] }); };
  if (n >= COURSES) {
    k.box(7.1, 0.24, 5.3, { s: 'wood', c: COL.frame, ax: 0, at: [0, TOP + 4.12, 0] }, 0.03); roof(TOP + 4.2, 3.9, 3, 2.9);
    k.pole(0.04, 0.05, 1, 6, { s: 'iron', c: COL.ironL, at: [0, TOP + 7.4, 0] }).ball(0.15, { s: 'bronze', c: COL.ochre, at: [0, TOP + 7, 0] });
    return;
  }
  for (const s of [-1, 1]) k.box(1.5, 0.08, 1.8, { s: 'wood', c: s < 0 ? '#7a4a34' : '#6d4230', ax: 0, at: [s * 0.62, TOP + 4.18, 0], r: [0, 0, -s * 0.55] }, 0.02); // boards over the bell for now
  for (const x of [-1, 1]) { for (const z of [-2.75, 2.75]) k.bar([x * 3.75, TOP - 0.5, z], [x * 3.75, TOP + 4.5, z], 0.07, { s: 'wood', c: COL.barkB }); for (const y of [1.55, 3.3]) { k.box(0.5, 0.06, 6, { s: 'wood', c: COL.sawn, ax: 2, at: [x * 3.68, TOP + y, 0] }, 0.01); k.bar([x * 3.75, TOP + y, 2.75], [x * 2.2, TOP + y, 2.75], 0.05, { s: 'wood', c: COL.barkB }); } k.bar([x * 3.75, TOP + 1.5, 2.75], [x * 3.75, TOP + 3.3, -2.75], 0.045, { s: 'wood', c: COL.barkB }); }
}
function pines(k: Kit) {
  for (let i = 0; i < 46; i++) { // pines, thickest at the sides
    const a = hash(i, 1), x = (i % 2 ? 1 : -1) * (6.5 + a * 24), z = -5 - hash(i, 2) * 26, h = 2.6 + hash(i, 3) * 3.4;
    k.pole(0.12, 0.17, h * 0.3, 5, { s: 'bark', c: COL.dark, at: [x, h * 0.14, z] }); for (let j = 0; j < 3; j++) k.geo(new THREE.ConeGeometry(h * (0.26 - j * 0.06), h * 0.42, 6), { c: ['#2c4a3d', '#335344', '#27433a'][(i + j) % 3], at: [x, h * (0.42 + j * 0.24), z], r: [0, i + j, 0] });
  }
}
function hills(k: Kit) {
  for (let i = 0; i < 9; i++) k.geo(new THREE.ConeGeometry(11 + hash(i, 5) * 7, 7 + hash(i, 6) * 9, 5), { c: i % 2 ? '#4d5f73' : '#43546a', at: [-50 + i * 12.5, 2, -48 - hash(i, 7) * 8], r: [0, i, 0] });
}
function drawn(w: number, h: number, f: (c: CanvasRenderingContext2D) => void) { const e = document.createElement('canvas'); e.width = w; e.height = h; f(e.getContext('2d')!); const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; return t; }
const aura = () => drawn(64, 64, c => { const g = c.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.35, '#555'); g.addColorStop(1, '#000'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
/** A leaded window with a candle low behind it. */
const leaded = () => drawn(64, 128, c => { const g = c.createRadialGradient(32, 88, 4, 32, 76, 78); g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#e8c9a8'); g.addColorStop(1, '#7a5648'); c.fillStyle = g; c.fillRect(0, 0, 64, 128); c.strokeStyle = '#2a1a12'; c.lineWidth = 6; c.strokeRect(2, 2, 60, 124); c.lineWidth = 3; c.beginPath(); c.moveTo(32, 0); c.lineTo(32, 128); for (const y of [32, 64, 96]) { c.moveTo(0, y); c.lineTo(64, y); } c.stroke(); });
const made = (f: (k: Kit) => void) => { const k = new Kit(); f(k); return k.done(); };

export interface TowerView { hover: (r: Room | null) => void; enter: (r: Room, done: () => void) => void; /** steps back out when a room did not open */ stay: () => void; play: Omit<ReturnType<typeof toys>, 'tick' | 'dispose' | 'bell' | 'load' | 'view'>; dispose: () => void }
/** Draws the tower on a canvas and tells `place` where each sign is, in pixels. */
export function raiseTower(canvas: HTMLCanvasElement, o: { wins: number; high: boolean; calm: () => boolean; from: Room | null; toll: (loud: number) => void; say: (text: string) => void; /** centre and full size of a sign, how much the view narrows it, and its slope */ place: (r: Room, x: number, y: number, w: number, h: number, squash: number, slope: number) => void }): TowerView {
  // what the tower itself is made of; the ground's own pictures do not show here and wait for a yard
  for (const load of [loadWood, loadField, loadCut]) load().catch(error => console.warn('Plain surfaces on the tower', error));
  const gl = onLoan(new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }));
  gl.setPixelRatio(Math.min(devicePixelRatio, o.high ? 1.75 : 1.25)); gl.toneMapping = THREE.ACESFilmicToneMapping; gl.shadowMap.enabled = o.high; gl.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, 1, 0.5, 220), n = courses(o.wins), done = n >= COURSES;
  scene.fog = new THREE.Fog('#94808a', 46, 135);
  const pm = new THREE.PMREMGenerator(gl), room = new RoomEnvironment(), env = pm.fromScene(room, 0.04); pm.dispose(); room.dispose(); scene.environment = env.texture; scene.environmentIntensity = 0.24;
  const sun = new THREE.DirectionalLight('#ffab6b', 2.1); sun.position.set(-20, 15, 18); sun.target.position.set(0, 7, 0); sun.castShadow = o.high; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 14, bottom: -12, near: 1, far: 60 });
  const lamp = new THREE.PointLight('#ffb45e', 0, 9, 1.6); scene.add(sun, sun.target, new THREE.HemisphereLight('#8fa6d8', '#57483f', 0.95), lamp);
  const still = [Batch.still(made(body)), Batch.still(made(k => crown(k, n))), Batch.still(made(k => (Object.values(BOARDS)).forEach(b => sign(k, b))))];
  const stones: Block[] = [...piers(n), [3.75, BASE + H * 2 + 1.2, 0.8, 0.6, 2.9, 0.7]], walls = Batch.still(made(k => { WALLS.forEach(([f, hw], i) => masonry(k, BASE + H * f, hw, D, i + 1)); stones.forEach(([x, y, z, sw, sh, sd], i) => k.box(sw, sh, sd, { s: 'stone', c: stone(i, 5), at: [x, y, z] }, 0.035)); }));
  const wild = [Batch.still(made(k => k.geo(new THREE.CircleGeometry(60, 40).rotateX(-Math.PI / 2), { s: 'ground', c: '#4a5a3c' })), { cast: false }), Batch.still(made(pines), { cast: false }), Batch.still(made(hills), { cast: false })];
  still.push(walls, ...wild);
  const art = dress(scene, { walls: walls.mesh, ground: wild[0].mesh, pines: wild[1].mesh, hills: wild[2].mesh }, [...WALLS.map(([f, hw]): Block => [0, BASE + H * (f + 0.5), 0, hw * 2, H, D * 2]), ...stones], { base: BASE, h: H }, o.high);
  const flags = Batch.still(made(k => {
    for (const s of [-1, 1]) { k.cloth(1.5, 0.62, { c: COL.ember, at: [s * 2.86, BASE + H * 5 - 0.12, 2.86], r: [0, 0, -Math.PI / 2] }, 'tail', 0.12); k.cloth(1.6, 0.66, { c: COL.verd, at: [s * 3.72, BASE + H * 6 - 0.25, 2.7], r: [0, 0, -Math.PI / 2] }, 'point', 0.12); }
    if (done) k.cloth(1.5, 0.6, { c: COL.ember, at: [0, TOP + 7.62, 0] }, 'tail', 0.8);
  }), { mat: fxCloth });
  const bell = new THREE.Group(), hung = [Batch.still(bellGeo(), { mat: fxSmooth }), Batch.still(clapperGeo())]; bell.position.set(0, TOP + 3.5, 0); const tongue = new THREE.Group(); tongue.position.y = -0.53; hung.forEach((b, i) => { b.mesh.matrix.compose(new THREE.Vector3(0, i ? -0.47 : -1, 0), new THREE.Quaternion(), new THREE.Vector3(2.35, 2.35, 2.35)); (i ? tongue : bell).add(b.mesh); }); bell.add(tongue);
  const load = new THREE.Group(), crate = Batch.still(made(k => k.bar([0, 0, 0], [0, -1.05, 0], 0.025, { s: 'rope', c: COL.rope }).box(0.5, 0.42, 0.5, { s: 'stone', c: COL.stone, at: [0, -1.25, 0] }, 0.04))); load.position.set(4.6, BASE + H + 1.4, 1.9); load.add(crate.mesh);
  // lit windows: each room has its own, so the one you point at burns brighter
  const pane = new THREE.PlaneGeometry(0.36, 0.72), glass = new Map<Room, THREE.MeshBasicMaterial>(), glow = new THREE.Color('#ffb04c');
  const lit = leaded(), halo = new THREE.MeshBasicMaterial({ map: aura(), color: '#ff8f35', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }), haze = new THREE.PlaneGeometry(1.5, 1.7);
  const window_ = (m: THREE.Material, x: number, y: number, sx = 1, sy = 1) => { const p = new THREE.Mesh(pane, m), g = new THREE.Mesh(haze, halo); p.position.set(x, y, 2.83); p.scale.set(sx, sy, 1); g.position.set(x, y, 2.86); g.scale.set(sx, sy, 1); scene.add(p, g); };
  for (const [r, b] of Object.entries(BOARDS) as [Room, Board][]) {
    if (r === 'bell') continue; const m = new THREE.MeshBasicMaterial({ map: lit, color: glow, fog: false, toneMapped: false }); glass.set(r, m);
    if (r === 'campaign' || r === 'long') for (const x of [-2.82, 2.82]) window_(m, x, b.y + 0.28);
    for (const x of b.w > 4 ? [-1.5, -0.5, 0.5, 1.5] : [b.x - 0.5, b.x + 0.5]) window_(m, x, b.y + 0.76, 1.2, 0.3);
  }
  scene.add(...still.map(b => b.mesh), flags.mesh, bell, load);
  // the big windows can be put out, one by one
  const out = new Map<Room, boolean>();
  const play = toys(scene, cam, canvas, TOP, { ...art, secrets: say => [...art.secrets(say), ...(['campaign', 'long'] as const).flatMap(r => [-2.82, 2.82].map((x): [number, number, number, number, number, number, () => void] => [x, BOARDS[r].y + 0.28, 2.9, 0.62, 0.95, 0.3, () => { out.set(r, !out.get(r)); say(!out.get(r) ? 'Someone lights the candle again.' : out.get('campaign') && out.get('long') ? 'All asleep. Try the bell.' : 'Someone blows out the candle.'); }]))] }, { toll: o.toll, say: o.say, still: o.calm });
  let hot: Room | null = null, going: Room | null = null, timer: ReturnType<typeof setTimeout> | undefined, near = 0, at: Room = o.from ?? 'campaign', last = 0, raf = 0, w = 0, h = 0, t = 0;
  if (o.from && !o.calm()) near = 1;
  const look = new THREE.Vector3(), eye = new THREE.Vector3(), v = new THREE.Vector3(), warm = new THREE.Vector3(), edge = new THREE.Vector3();
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame); const dt = Math.min(0.3, (now - last) / 1000 || 0), calm = o.calm(); last = now; if (!calm) t += dt;
    const cw = canvas.clientWidth, ch = canvas.clientHeight; if (!cw || !ch) return; if (cw !== w || ch !== h) { w = cw; h = ch; gl.setSize(w, h, false); }
    near = going ? Math.min(1, near + dt / 0.95) : Math.max(0, near - dt / 0.75);
    const f = fit(w, h, done), e = near * near * (3 - 2 * near), b = BOARDS[at], back = h / (2 * f.scale * Math.tan((FOV * Math.PI) / 360)), dist = THREE.MathUtils.lerp(back, 4.5, e), yaw = ((0.13 + Math.sin(t * 0.21) * 0.055) * (f.beside ? 1 : 0.45) + play.view.yaw) * (1 - e), tilt = play.view.tilt * (1 - e), mid = FACE * e, reach = dist + FACE - mid;
    play.tick(dt, t);
    look.set(THREE.MathUtils.lerp(0, b.x, e), THREE.MathUtils.lerp(f.y, b.y, e), mid); eye.set(look.x - Math.sin(yaw) * Math.cos(tilt) * reach, look.y + (1 - e) * 0.4 + Math.sin(tilt) * reach, mid + Math.cos(yaw) * Math.cos(tilt) * reach);
    cam.aspect = w / h; cam.setViewOffset(w, h, (w / 2 - f.x) * (1 - e), 0, w, h); cam.position.copy(eye); cam.lookAt(look); cam.updateMatrixWorld();
    for (const [r, m] of glass) { const was = m.color.r / glow.r; m.color.copy(glow).multiplyScalar(THREE.MathUtils.lerp(was, out.get(r) && going !== r ? 0.07 : hot === r || going === r ? 1.75 : 0.86 + 0.07 * Math.sin(t * 2.3 + r.length * 2), Math.min(1, dt * 7))); }
    const s = hot && BOARDS[hot]; if (s) warm.set(s.x, s.y + 0.4, FACE + 1.5); if (!lamp.intensity) lamp.position.copy(warm); else lamp.position.lerp(warm, Math.min(1, dt * 9)); lamp.intensity = THREE.MathUtils.lerp(lamp.intensity, s ? 16 : 0, Math.min(1, dt * 7));
    bell.rotation.x = play.bell.a + (calm ? 0 : Math.sin(t * 3.4) * (hot === 'bell' ? 0.09 : 0.025)); tongue.rotation.x = THREE.MathUtils.clamp(-play.bell.v * 0.09, -0.32, 0.32); load.rotation.z = play.load.a + Math.sin(t * 1.1) * 0.06;
    uniforms.uTime.value = t % 1000; art.tick(t, cam.position); gl.render(scene, cam);
    for (const [r, q] of Object.entries(BOARDS) as [Room, Board][]) { v.set(q.x - q.w / 2, q.y, FACE + 0.06).project(cam); edge.set(q.x + q.w / 2, q.y, FACE + 0.06).project(cam);
      const x = ((v.x + edge.x) / 4 + 0.5) * w, y = (0.5 - (v.y + edge.y) / 4) * h, across = ((edge.x - v.x) / 2) * w, down = ((v.y - edge.y) / 2) * h; v.set(q.x, q.y + q.h / 2, FACE + 0.06).project(cam); const tall = Math.abs(y - (0.5 - v.y / 2) * h) * 2, full = (tall * q.w) / q.h; o.place(r, x, y, full, tall, across / full, down / across); }
  };
  raf = requestAnimationFrame(frame);
  return {
    hover: r => { hot = r; },
    // a clock, not the frames, opens the door: a slow machine still gets in on time
    enter: (r, finish) => { clearTimeout(timer); if (o.calm() || going) return finish(); at = hot = going = r; play.drop(); if (r === 'bell') play.bell.v -= 2.4; timer = setTimeout(finish, 950); },
    stay: () => { clearTimeout(timer); going = hot = null; }, play,
    dispose: () => { clearTimeout(timer); cancelAnimationFrame(raf); art.dispose(); play.dispose(); for (const b of [...still, flags, ...hung, crate]) b.dispose(); pane.dispose(); haze.dispose(); lit.dispose(); halo.map!.dispose(); halo.dispose(); for (const m of glass.values()) m.dispose(); env.dispose(); sun.shadow.dispose(); letGo(gl); },
  };
}
