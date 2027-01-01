// A whole textured character per instance. Each row of the palette contains
// world-space joint transforms for one soldier, shared by both render passes.
import * as T from 'three';
import { loader, Retry } from './gltf.ts';
import { Batch, pen } from './batch.ts';
import { GAIT_JOINTS, refine, RIDERS, TOES, TOE_Z, type Leg } from './gait.ts';
import { affordable, closeup, DETAILED } from './closeup.ts';
import { bodyBall, Crowd, fits, jointBalls, lists, type Ball } from './lod.ts';
import { hangKilt } from './kilt.ts';
import { depth, modelMaterial } from './material.ts';
import { thin } from './surface.ts';
import { LOOKS, ROLES, vary, type Role } from './variety.ts';
import { WargRig } from './wargRig.ts';

const rowAt = new T.Matrix4(), scratch = new T.Matrix4();
const origin = new T.Vector3(), size = new T.Vector3(), turnA = new T.Quaternion(), turnB = new T.Quaternion(), to = new T.Vector3(), much = new T.Vector3(), BIND = (i: number) => i === 14 ? 5 : i === 15 ? 9 : i, /** and with the finer joints */ FINE = (i: number) => i < 16 ? BIND(i) : i < 18 ? (i === 16 ? 3 : 7) : i < 24 ? 0 : [3, 7, 5, 9][i - 24];
const ankle = .333;
// Each row ends in a reserved appearance slot after the last joint.
const plain = 18 + 1;
function palette(rows: number, joints: number) {
  const width = joints * 4;
  return new T.DataTexture(new Float32Array(rows * width * 4), width, rows, T.RGBAFormat, T.FloatType);
}

// People stand in the yard by their joints alone, so their instance matrix has nothing to say but which row is theirs: they are drawn in another order than
// they were stamped in (lod.ts). Engines have a place of their own and are drawn as they come.
const ROW = 'int lbRow() { return int(instanceMatrix[0][0] + .5); }\nconst mat4 lbHere = mat4(1.);\n#define instanceMatrix lbHere', PLAIN_ROW = 'int lbRow() { return gl_InstanceID; }';
const skin = (row: string) => /* glsl */ `
uniform highp sampler2D uPoses;
${row}
attribute vec4 _bones;
attribute vec4 _blend;
mat4 pose(float index) {
  int x = int(index) * 4, y = lbRow();
  return mat4(texelFetch(uPoses, ivec2(x, y), 0),
              texelFetch(uPoses, ivec2(x+1, y), 0),
              texelFetch(uPoses, ivec2(x+2, y), 0),
              texelFetch(uPoses, ivec2(x+3, y), 0));
}
void main() {
  mat4 worldPose = pose(_bones.x) * _blend.x;
  if (_blend.y > 0.) worldPose += pose(_bones.y) * _blend.y;
  if (_blend.z > 0.) worldPose += pose(_bones.z) * _blend.z;
  if (_blend.w > 0.) worldPose += pose(_bones.w) * _blend.w;
`;
/** Whoever has burnt is black with soot, in patches first and at the end all over. How much is in the same place as for timber: the second number of iA. */
function chars(shader: { vertexShader: string; fragmentShader: string }) {
  if (!shader.fragmentShader.includes('#include <lights_physical_fragment>')) return;
  const has = /attribute vec4 iA;/.test(shader.vertexShader);
  shader.vertexShader = (has ? '' : 'attribute vec4 iA;\n') + 'varying vec4 vSoot;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoot = vec4(position, iA.y);').replace('vec3 transformed = (worldPose', 'vSoot = vec4(position, iA.y);\nvec3 transformed = (worldPose');
  shader.fragmentShader = 'varying vec4 vSoot;\n' + shader.fragmentShader.replace('#include <lights_physical_fragment>', /* glsl */ `
if (vSoot.w > .001) {
  vec3 sp = vSoot.xyz * 9.;
  float soot = .5 + .25 * sin(sp.x * 1.7 + 2. * sin(sp.y * .9 + sp.z)) + .25 * sin(sp.y * 1.3 + sp.z * 2.1 + 1.6 * sin(sp.x * 1.1));
  soot = smoothstep(0., .45, vSoot.w * 1.45 - soot * .8);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .015, .013) + diffuseColor.rgb * .07, soot * .96);
  roughnessFactor = mix(roughnessFactor, .95, soot); metalnessFactor *= 1. - .8 * soot;
}
#include <lights_physical_fragment>`);
}
export function animate(mat: T.Material, poses: { value: T.DataTexture }, shadow: boolean, /** whether the instance says which row is his (people), or they are drawn as they come (engines). Said every time, as a program made for the one draws the other in pieces */ row: boolean) {
  const previous = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => (shadow ? 'lb-actor-depth' : 'lb-actor') + (row ? '' : '-siege');
  mat.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.uniforms.uPoses = poses;
    shader.vertexShader = shader.vertexShader.replace('void main() {', skin(row ? ROW : PLAIN_ROW))
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(mat3(worldPose) * objectNormal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = (worldPose * vec4(position, 1.)).xyz;')
      .replace('normal / (iSc * iSc)', 'objectNormal / (iSc * iSc)');
    if (row && !shadow) chars(shader);
  };
}

// Cache the support points for each boot once at load time. Different
// greaves and the troll's long toes cannot use the modular boot's dimensions.
function sole(g: T.BufferGeometry, bone: number, inverse: T.Matrix4) {
  const { position, _bones, _blend } = g.attributes;
  const points: T.Vector3[] = [];
  for (let i = 0; i < position.count; i++) {
    if (_bones.getX(i) !== bone || _blend.getX(i) < .98) continue;
    points.push(new T.Vector3().fromBufferAttribute(position, i).applyMatrix4(inverse));
  }
  const rim = new Set<T.Vector3>();
  for (let i = -14; i <= 14 && points.length; i++) {
    const y = Math.cos(i / 10), z = -Math.sin(i / 10);
    const down = new T.Vector3(bone === 5 ? -.05 : .05, y, z);
    let low = points[0];
    for (const p of points) if (p.dot(down) < low.dot(down)) low = p;
    rim.add(low);
  }
  return [...rim];
}

/** Whose picture shows polished plate at the head, arms and shins. Anybody else's helmet is drawn as cloth, with a weave and every brush stroke raised. */
export const PLATED: ReadonlySet<string> = new Set(['knight', 'captain', 'guard', 'shield', 'footman', 'reliefCavalry']);

/** One mesh of somebody, with where its joints rest, the soles of its boots, its elbows and its picture. */
type Wear = { geometry: T.BufferGeometry; binds: T.Matrix4[]; soles: T.Vector3[][]; hinges: T.Matrix4[]; map: T.Texture };
export class ActorBatch extends Batch {
  private soles: T.Vector3[][] = [];

  // Same rotations and origins as the thigh and shin joints in PeopleArt.
  support(side: -1 | 1, hip: number, knee: number, rollFoot = 0) {
    const points = this.soles[side < 0 ? 0 : 1];
    if (!points?.length) return;
    const c = Math.cos(hip), s = Math.sin(hip), roll = side * .05;
    const upper = c * Math.cos(roll), x = c * Math.sin(roll);
    const y = upper * Math.cos(knee) - s * Math.sin(knee);
    const z = -upper * Math.sin(knee) - s * Math.cos(knee);
    let min = Infinity;
    const ca = Math.cos(rollFoot), sa = Math.sin(rollFoot);
    const dy = y * ca + z * sa, dz = z * ca - y * sa;
    for (const p of points) min = Math.min(min, x * p.x + dy * (p.y + ankle) + dz * p.z - ankle * y);
    return .41 * upper - min - .01;
  }

  private foot = new T.Matrix4();
  shin(right: boolean, shin: T.Matrix4, roll: number, leg?: Leg) {
    const bone = right ? 5 : 9;
    this.bone(bone, shin);
    if (!this.soles.length) return;
    if (leg) {
      this.set(right ? 14 : 15, leg.heel, bone);
      this.set(TOES[right ? 0 : 1], leg.toe, bone);
      return;
    }
    this.bone(right ? 14 : 15, this.boot(shin, roll), bone);
  }
  boot(shin: T.Matrix4, roll: number) {
    const ca = Math.cos(roll), sa = Math.sin(roll);
    return this.foot.makeRotationX(roll).setPosition(0, ankle*(ca-1), ankle*sa).premultiply(shin);
  }
  /** Lowest point under a boot that bends at the toes, along the upright of the ground it stands on. */
  lowest(right: boolean, heel: T.Matrix4, toe: T.Matrix4, ground: T.Matrix4) {
    let low = Infinity;
    // Only the upright matters, so lay it along the boot instead of moving every point to the ground and back.
    const g = ground.elements, x = g[4], y = g[5], z = g[6], k = 1 / (x * x + y * y + z * z), under = x * g[12] + y * g[13] + z * g[14];
    const h = heel.elements, t = toe.elements;
    const hx = x * h[0] + y * h[1] + z * h[2], hy = x * h[4] + y * h[5] + z * h[6], hz = x * h[8] + y * h[9] + z * h[10], ho = x * h[12] + y * h[13] + z * h[14];
    const tx = x * t[0] + y * t[1] + z * t[2], ty = x * t[4] + y * t[5] + z * t[6], tz = x * t[8] + y * t[9] + z * t[10], to = x * t[12] + y * t[13] + z * t[14];
    const points = this.soles[right ? 0 : 1];
    if (points) for (let i = 0; i < points.length; i++) {
      const p = points[i], up = p.z > TOE_Z ? tx * p.x + ty * p.y + tz * p.z + to : hx * p.x + hy * p.y + hz * p.z + ho;
      if (up < low) low = up;
    }
    return (low - under) * k;
  }

  // The scanned upper arm and forearm can have very different lengths.
  // Blending their stretched bind matrices flattens the sleeve during a
  // turn. Give the elbow its own unstretched frame, centred on the hinge.
  private hinges: T.Matrix4[] = [];
  private sleeve(g: T.BufferGeometry, binds: T.Matrix4[], hinges: T.Matrix4[], upper: number, slot: number) {
    const { position, _bones: ids, _blend: weights } = g.attributes;
    const arm = binds[upper].clone().invert();
    const fore = binds[upper + 1].clone().invert();
    // On steep A-poses the fitted elbow can sit almost at the shoulder.
    // Redistribute the length between the two links, keeping both sockets.
    const shoulder = new T.Vector3().setFromMatrixPosition(arm);
    const wrist = new T.Vector3(0, -.255, 0).applyMatrix4(fore);
    const pivot = new T.Vector3().setFromMatrixPosition(fore);
    const ratio = shoulder.distanceTo(pivot) / wrist.distanceTo(pivot);
    if (ratio < .975 || ratio > 1.12) {
      const delta = wrist.clone().sub(shoulder);
      const shift = .27 / .525 - pivot.clone().sub(shoulder).dot(delta) / delta.lengthSq();
      pivot.addScaledVector(delta, shift);
      for (const m of [arm, fore]) {
        const start = m === arm ? shoulder : pivot, end = m === arm ? pivot : wrist;
        const dir = end.clone().sub(start), unit = new T.Vector3(0, -1, 0);
        const axial = dir.length() / (m === arm ? .27 : .255);
        m.compose(start, new T.Quaternion().setFromUnitVectors(unit,dir.normalize()), new T.Vector3(1/1.72, axial, 1/1.72));
        binds[m === arm ? upper : upper+1].copy(m).invert();
      }
    }
    const p = new T.Vector3(), scale = new T.Vector3(), rotation = new T.Quaternion();
    arm.decompose(p, rotation, scale);
    const origin = new T.Vector3().setFromMatrixPosition(fore);
    const armLength = p.distanceTo(origin);
    const rotation2 = new T.Quaternion();
    fore.decompose(p, rotation2, scale);
    rotation.slerp(rotation2, .5);
    const frame = new T.Matrix4().compose(origin, rotation, scale.setScalar(scale.x)).invert();
    hinges[slot] = frame;
    for (let i = 0; i < position.count; i++) {
      const main = ids.getX(i);
      if ((main !== upper && main !== upper + 1) || weights.getW(i)) continue;
      const y = p.fromBufferAttribute(position, i).applyMatrix4(frame).y;
      const reach = y > 0 ? Math.min(.185, armLength * 1.45) : .19;
      const f = 1 - T.MathUtils.smoothstep(Math.abs(y), .042, reach);
      if (!f) continue;
      // Keep the four byte weights summing to precisely 255, including
      // vertices shared with the torso or glove.
      let left = 255;
      for (let j = 0; j < 3; j++) {
        const id = ids.getComponent(i, j);
        const w = weights.getComponent(i, j);
        const next = Math.round(255 * (id === upper || id === upper + 1 ? w * (1 - f) : w));
        weights.setComponent(i, j, next / 255);
        left -= next;
      }
      ids.setW(i, 16 + slot);
      weights.setW(i, left / 255);
    }
  }
  /** A recorded arm also twists, so its elbow sits half way between both links. */
  elbow(right: boolean, forearm: T.Matrix4, bend: number, upper?: T.Matrix4) {
    this.bone(right ? 3 : 7, forearm);
    const i = right ? 0 : 1;
    if (!this.hinges[i]) return;
    if (upper) {
      upper.decompose(origin, turnA, size);
      forearm.decompose(origin, turnB, size);
      scratch.compose(origin, turnA.slerp(turnB, .5), size);
    } else scratch.makeRotationX(-bend * .5).premultiply(forearm);
    scratch.multiply(this.hinges[i])
      .toArray(this.poses.value.image.data as Float32Array, this.row + (16 + i) * 16);
  }

  private binds: T.Matrix4[] = [];
  /** The body of a warg, which moves on clips of its own. */
  beast?: WargRig;
  private joints = plain;
  private get row() { return (this.n - 1) * this.joints * 16; }
  private get appearance() { return this.row + (this.joints - 1) * 16; }
  /** The mesh carries the finer skeleton that recorded strides need. */
  get fine() { return this.joints > plain; }
  private poses = { value: palette(16, plain) };
  private started = false;
  private generation = 0;
  private retry = new Retry();
  private surface = new T.MeshStandardMaterial();
  private shadow = new T.MeshDepthMaterial();

  constructor() {
    super(new T.BufferGeometry(), { cap: 16 });
  }

  // Only fetch units present on this map. The existing modular rig remains
  // usable throughout loading and on devices that cannot decode the pack.
  private async load(name: string) {
    this.started = true;
    const generation = this.generation;
    try {
      const skin = await this.ready(name, '/actors/' + name + '.glb', generation);
      if (!skin) return;
      this.dress(name, skin.map);
      this.wear(skin);
      this.levels(name, generation);
    } catch (error) {
      console.warn('Using modular rig for ' + name, error);
      this.retry.later(() => { if (generation === this.generation) this.started = false; });
    }
  }

  private wear({ geometry, binds, soles, hinges, map }: Wear) {
    this.surface.map = map; this.binds = binds; this.soles = soles; this.hinges = hinges;
    this.install({ geometry, materials: [this.surface] }, true);
  }

  // For the levels (lod.ts): the balls around the joints, how tall they are at rest, what turns a joint of the light model into that of the detailed
  // one, and the rows below everybody's own, in which those near by have their joints for the detailed one.
  private balls: Float32Array = new Float32Array(0); private tall = 1; private turns: T.Matrix4[] = []; private extra = 0; private own: number[] = [];
  private levels(name: string, generation: number) {
    const g = this.mesh.geometry, size = new T.Vector3(); this.balls = jointBalls(g, this.joints - 1); g.computeBoundingBox(); g.boundingBox!.getSize(size); this.tall = Math.max(size.x, size.y, size.z);
    const crowd = this.crowd = new Crowd(this.mesh, { ball: (i, out) => this.ball(i, out), row: i => this.nearRow(i) }, DETAILED.has(name) ? { name, free: f => { f.geometry.dispose(); f.map?.dispose(); }, fetch: async () => {
      const [skin, l] = await Promise.all([this.ready(name, '/campaign/detail/' + name + '.glb', generation), lists('detail/' + name)]); if (!skin) throw Error('no longer wanted'); skin.map.anisotropy = 8;
      this.turns = Array.from({ length: this.joints - 1 }, (_, i) => { if (this.beast) return this.binds[i].clone().invert().multiply(skin.binds[i]); const at = i - 16, light = this.hinges[at], fine = skin.hinges[at]; return light && fine ? light.clone().invert().multiply(fine) : this.binds[FINE(i)].clone().invert().multiply(skin.binds[FINE(i)]); });
      return { geometry: skin.geometry, map: skin.map, lists: l };
    } } : undefined);
    void lists(name).then(l => { if (this.crowd !== crowd) return; if (l && !fits(l, g)) console.warn('The levels of ' + name + ' are of another model: run scripts/make-lods.ts'); crowd.give(l); });
  }
  private ball(i: number, out: Ball) { bodyBall(this.poses.value.image.data as Float32Array, i * this.joints * 16, this.balls, this.tall, out); }
  /** The row with the joints of the ith for the detailed model. Made when it is first asked for in a picture. */
  private nearRow(i: number) {
    let row = this.own[i]; if (row !== undefined) return row; row = this.own[i] = this.n + this.extra++; this.room(row + 1);
    const data = this.poses.value.image.data as Float32Array, w = this.joints * 16, from = i * w, to = row * w;
    for (let j = 0; j < this.joints - 1; j++) scratch.fromArray(data, from + j * 16).multiply(this.turns[j]).toArray(data, to + j * 16);
    for (let k = w - 16; k < w; k++) data[to + k] = data[from + k]; return row;
  }
  private room(rows: number) {
    const old = this.poses.value; if (rows <= old.image.height) return; let height = old.image.height; while (height < rows) height *= 2;
    const next = palette(height, this.joints); next.image.data!.set(old.image.data!); this.poses.value = next; old.dispose();
  }

  // The light mesh is kept while the detailed one is worn, and comes back as soon as nobody looks closely any more.
  private light?: Wear;
  private asked = false;
  private async sharpen(name: string) {
    this.asked = true;
    const generation = this.generation;
    try {
      const skin = await this.ready(name, '/campaign/detail/' + name + '.glb', generation);
      if (!skin) return;
      if (!this.asked || this.light) { skin.geometry.dispose(); skin.map.dispose(); return; }
      skin.map.anisotropy = 8;
      this.light = { geometry: this.mesh.geometry, binds: this.binds, soles: this.soles, hinges: this.hinges, map: this.surface.map! };
      this.wear(skin);
    } catch (error) { console.warn('Keeping the light model of ' + name, error); }
  }
  private soften() {
    this.asked = false;
    if (!this.light) return;
    const { map } = this.surface;
    this.wear(this.light); // which drops the detailed mesh
    this.light = undefined; map?.dispose();
  }
  override begin() {
    if (this.asked && !(closeup.on && this.n)) this.soften();
    super.begin();
  }

  /** The mesh of a file, ready for the yard's poses. Nothing if it is no longer wanted. */
  private async ready(name: string, url: string, generation: number): Promise<Wear | undefined> {
    const { scene } = await loader.loadAsync(url);
    const part = scene.children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
    const g = part.geometry, map = part.material.map;
    part.material.dispose();
    if (generation !== this.generation) { g.dispose(); map?.dispose(); return; }
    const inverse: number[][] = part.userData.inverseBind;
    const count = name === 'warg' ? 44 : name === 'zombie' ? 12 : 14;
    if (!map || !g.index || !g.attributes._bones || !g.attributes._blend || inverse?.length !== count) {
      g.dispose();
      map?.dispose();
      throw new Error('Missing actor skin or texture');
    }
    const n = g.attributes.position.count;
    g.setAttribute('aCol', new T.BufferAttribute(new Float32Array(3 * n).fill(1), 3));
    // Dye only the smock or rags, in bind space. Leave faces, hands and
    // boots untouched as the original per-person colours vary by seed.
    const flags = new T.BufferAttribute(new Float32Array(4 * n), 4);
    if (name === 'villager' || name === 'goodwife' || name === 'zombie') {
      const pos = g.attributes.position;
      for (let i = 0; i < n; i++) {
        const y = pos.getY(i);
        if (y > .43 && y < .81 && Math.abs(pos.getX(i)) < .135) flags.setZ(i, .79);
      }
    }
    // Mark plausible regions in bind space, then reject coloured pixels
    // in the fragment shader. Do not turn the white cross into steel.
    const plate = PLATED.has(name);
    const mail = ['axeman','crossbow','orc','troll','ladder'].includes(name);
    const pos = g.attributes.position;
    for (let i=0;i<n;i++) {
      const y=pos.getY(i), x=Math.abs(pos.getX(i));
      const helmet = plate && y > .88 && name !== 'captain';
      const armour = (plate || mail) && (x > .128 && y > .54 && y < .84 || y > .13 && y < .32);
      const boot = y < .235 && name !== 'warg' && name !== 'zombie';
      const belt = y > .465 && y < .55 && x < .14 && name !== 'warg';
      flags.setY(i,helmet || armour ? (plate ? -1 : -.7) : boot || belt ? .85 : 0);
    }
    g.setAttribute('aS', flags); thin(g);
    g.setAttribute('aOff', new T.BufferAttribute(new Float32Array(3 * n), 3));
    g.addGroup(0, g.index!.count, 0);
    const binds = inverse.map(m => new T.Matrix4().fromArray(m)), hinges: T.Matrix4[] = [];
    const soles = name === 'warg' ? [] : [5, 9].map(i => sole(g, i, binds[i]));
    if (!['warg', 'goodwife', 'captain', 'zombie'].includes(name)) {
      this.sleeve(g, binds, hinges, 2, 0);
      this.sleeve(g, binds, hinges, 6, 1);
    }
    // Two unused palette slots become ankle pivots. Derive the cuff in
    // shin space so the transition follows each model's proportions.
    if (name !== 'warg') {
      const {position,_bones,_blend} = g.attributes, v = new T.Vector3();
      for(let i=0;i<n;i++){
        const j = _bones.getX(i);
        if ((j !== 5 && j !== 9) || _blend.getX(i) < .98) continue;
        const y = v.fromBufferAttribute(position,i).applyMatrix4(binds[j]).y;
        const f = T.MathUtils.smoothstep(-y, ankle-.07, ankle+.035);
        if (f > 0) {
          _bones.setXY(i,j,j===5?14:15);
          _blend.setXYZW(i,1-f,f,0,0);
        }
      }
    }
    let joints = count + 1;
    if (name === 'warg') this.beast ??= new WargRig(part.userData as ConstructorParameters<typeof WargRig>[0]);
    else {
      if (name === 'siegeGiant') hangKilt(g);
      refine(g, binds, plate);
      joints = GAIT_JOINTS + 1;
    }
    if (this.joints !== joints) { this.joints = joints; this.poses.value.dispose(); this.poses.value = palette(16, joints); }
    return { geometry: g, binds, soles, hinges, map };
  }

  private dress(name: string, map: T.Texture) {
    this.surface.name = name;
    this.surface.map = map;
    if (name === 'warg') this.surface.side = T.DoubleSide;
    this.surface.roughness = .82;
    this.surface.color.setScalar(1.25);
    animate(modelMaterial(this.surface), this.poses, false, true);
    this.shadow.onBeforeCompile = depth.onBeforeCompile;
    animate(this.shadow, this.poses, true, true);
    if (ROLES.includes(name as Role)) { vary(this.surface, name as Role, false); vary(this.shadow, name as Role, true); }
    this.mesh.customDepthMaterial = this.shadow;
  }
  /** The picture on it, once it is there. */
  get hide() { return this.surface.map; }
  /** The same model with the same look on other bones, all of it or only the triangles of `index`. It shares what the other has loaded. */
  static onto(from: ActorBatch, name: string, binds: T.Matrix4[], bones: T.BufferAttribute | T.InterleavedBufferAttribute, blend: T.BufferAttribute | T.InterleavedBufferAttribute, index: T.BufferAttribute, joints: number) {
    const b = new ActorBatch(), g = new T.BufferGeometry(); b.started = true; b.lent = true; b.binds = binds; b.joints = joints + 1; b.poses.value.dispose(); b.poses.value = palette(16, b.joints);
    for (const k of ['position', 'normal', 'uv', 'aCol', 'aS', 'aOff']) if (from.mesh.geometry.attributes[k]) g.setAttribute(k, from.mesh.geometry.attributes[k]);
    g.setAttribute('_bones', bones); g.setAttribute('_blend', blend); g.setIndex(index); g.addGroup(0, index.count, 0); b.dress(name, from.surface.map!); b.install({ geometry: g, materials: [b.surface] }, true); return b;
  }
  private lent = false;

  /** look 0 is the model as made; 1..11 are the approved variations. */
  start(name: string, dye?: T.Color, look = 0, longbow = false) {
    if (!this.started && typeof window !== 'undefined') void this.load(name);
    if (!this.binds.length) return;
    if (closeup.on && !this.asked && DETAILED.has(name) && affordable()) void this.sharpen(name);
    this.room(this.n + 1);
    if (dye) pen.tint(dye, 1.68);
    else pen.r = pen.g = pen.b = 1;
    rowAt.elements[0] = this.n;
    this.put(rowAt);
    // Castle longbowmen and raider bowmen share a rig and a draw call.
    const data = this.poses.value.image.data as Float32Array;
    data[this.appearance] = look % LOOKS;
    data[this.appearance + 1] = +longbow;
    return this;
  }

  /** Folds every bone away to one point, so that a single limb can then be drawn by itself. */
  shut(at: T.Matrix4) {
    const data = this.poses.value.image.data as Float32Array, row = this.row, e = at.elements;
    data.fill(0, row, this.appearance);
    // never quite nothing: a normal of no length at all lights up as a white hole
    for (let i = row; i < this.appearance; i += 16) { data[i] = data[i + 5] = data[i + 10] = 1e-3; data[i + 12] = e[12]; data[i + 13] = e[13]; data[i + 14] = e[14]; data[i + 15] = 1; }
  }
  bone(index: number, pose: T.Matrix4, bind = index) {
    this.set(index, pose, bind);
    if (this.fine && RIDERS[index]) { const data = this.poses.value.image.data as Float32Array, row = this.row, from = row + index * 16; for (const slot of RIDERS[index]) data.copyWithin(row + slot * 16, from, from + 16); } // the same turn and place for each of them
  }
  set(slot: number, pose: T.Matrix4, bind: number) {
    // pose times bind, straight into the palette
    const a = pose.elements, b = this.binds[bind].elements, out = this.poses.value.image.data as Float32Array, o = this.row + slot * 16;
    const a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3], a4 = a[4], a5 = a[5], a6 = a[6], a7 = a[7], a8 = a[8], a9 = a[9], a10 = a[10], a11 = a[11], a12 = a[12], a13 = a[13], a14 = a[14], a15 = a[15];
    for (let i = 0; i < 16; i += 4) {
      const x = b[i], y = b[i + 1], z = b[i + 2], w = b[i + 3];
      out[o + i] = a0 * x + a4 * y + a8 * z + a12 * w; out[o + i + 1] = a1 * x + a5 * y + a9 * z + a13 * w;
      out[o + i + 2] = a2 * x + a6 * y + a10 * z + a14 * w; out[o + i + 3] = a3 * x + a7 * y + a11 * z + a15 * w;
    }
  }
  /** Puts the left arm of the nth of those drawn somewhere else, or the right one: upper arm, forearm, hand and fingers. `alone`: that is all there is of that one. */
  arm(n: number, [upper, fore, hand, fingers]: T.Matrix4[], alone: boolean, right = false) { const all = this.n; this.n = n + 1; if (alone) this.shut(upper); this.bone(right ? 2 : 6, upper); this.elbow(right, fore, 0, upper); this.bone(right ? 10 : 11, hand); this.bone(right ? 12 : 13, fingers); this.n = all; }
  /** How the bones of the nth of those drawn lie, for another model to start from. */
  lies(n: number): (T.Matrix4 | undefined)[] { return Array.from({ length: 16 }, (_, i) => this.binds[BIND(i)] && new T.Matrix4().fromArray(this.poses.value.image.data as Float32Array, (n * this.joints + i) * 16).multiply(scratch.copy(this.binds[BIND(i)]).invert())); }
  /** Takes the nth of those drawn only `k` of the way from where the bones of another lay to its own pose. A limb the other had lost comes with it at once. */
  wakes(n: number, bed: (T.Matrix4 | undefined)[], k: number) {
    const all = this.n, own = this.lies(n); this.n = n + 1;
    for (const [i, was] of bed.entries()) { const mine = own[i]; if (!was || !mine) continue; was.decompose(origin, turnA, size); mine.decompose(to, turnB, much); if (size.x > .5 * much.x) mine.compose(origin.lerp(to, k), turnA.slerp(turnB, k), size.lerp(much, k)); }
    for (const [i, m] of own.entries()) if (m && i !== 3 && i !== 7) this.bone(i, m, BIND(i)); this.elbow(true, own[3]!, 0, own[2]); this.elbow(false, own[7]!, 0, own[6]); this.n = all;
  }
  /** All the bones of the nth of those drawn, the finer ones too, and then that one put `1 - k` of the way back to how others lie. */
  /** Takes a point on one bone of somebody drawn here to the yard. False while the model is not there. */
  spot(n: number, bone: number, at: T.Vector3) { const bind = this.binds[bone]; if (!bind || n >= this.n) return false; at.applyMatrix4(scratch.copy(bind).invert()).applyMatrix4(scratch.fromArray(this.poses.value.image.data as Float32Array, (n * this.joints + bone) * 16)); return true; }
  bones(n: number) { const data = this.poses.value.image.data as Float32Array; return Array.from({ length: this.joints - 1 }, (_, i) => new T.Matrix4().fromArray(data, (n * this.joints + i) * 16).multiply(scratch.copy(this.binds[FINE(i)]).invert())); }
  eases(n: number, was: T.Matrix4[], k: number) {
    const all = this.n, own = this.bones(n); this.n = n + 1;
    for (const [i, m] of own.entries()) { was[i].decompose(origin, turnA, size); m.decompose(to, turnB, much); this.set(i, m.compose(origin.lerp(to, k), turnA.slerp(turnB, k), size.lerp(much, k)), FINE(i)); }
    this.n = all;
  }
  /** The skinning matrix of a joint. The cable pass runs after the last
   * actor, so it also needs to be able to read earlier rows of the palette. */
  joint(index: number, out: T.Matrix4, instance = this.n - 1) {
    return out.fromArray(this.poses.value.image.data as Float32Array, (instance * this.joints + index) * 16);
  }
  override end() {
    this.extra = this.own.length = 0;
    super.end();
    if (this.n) this.poses.value.needsUpdate = true;
  }
  override dispose() {
    this.generation++;
    this.started = false;
    this.binds = [];
    this.soles = [];
    this.hinges = [];
    if (this.light) { this.light.geometry.dispose(); this.light.map.dispose(); this.light = undefined; }
    if (!this.lent) this.surface.map?.dispose();
    this.surface.dispose();
    this.shadow.dispose();
    this.poses.value.dispose();
    super.dispose();
    this.crowd = undefined;
  }
}
