// A whole textured character per instance. Each row of the palette contains
// world-space joint transforms for one soldier, shared by both render passes.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Batch, pen } from './batch.ts';
import { depth, modelMaterial } from './material.ts';

const identity = new T.Matrix4(), scratch = new T.Matrix4();
const joints = 16, stride = joints * 16;
function palette(rows: number) {
  return new T.DataTexture(new Float32Array(rows * stride), joints * 4, rows, T.RGBAFormat, T.FloatType);
}

const skin = /* glsl */ `
uniform highp sampler2D uPoses;
attribute vec4 _bones;
attribute vec4 _blend;
mat4 pose(float index) {
  int x = int(index) * 4;
  return mat4(texelFetch(uPoses, ivec2(x, gl_InstanceID), 0),
              texelFetch(uPoses, ivec2(x+1, gl_InstanceID), 0),
              texelFetch(uPoses, ivec2(x+2, gl_InstanceID), 0),
              texelFetch(uPoses, ivec2(x+3, gl_InstanceID), 0));
}
void main() {
  mat4 worldPose = pose(_bones.x) * _blend.x;
  if (_blend.y > 0.) worldPose += pose(_bones.y) * _blend.y;
  if (_blend.z > 0.) worldPose += pose(_bones.z) * _blend.z;
  if (_blend.w > 0.) worldPose += pose(_bones.w) * _blend.w;
`;
function animate(mat: T.Material, poses: { value: T.DataTexture }, shadow: boolean) {
  const previous = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => shadow ? 'lb-actor-depth' : 'lb-actor';
  mat.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.uniforms.uPoses = poses;
    shader.vertexShader = shader.vertexShader.replace('void main() {', skin)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(mat3(worldPose) * objectNormal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = (worldPose * vec4(position, 1.)).xyz;')
      .replace('normal / (iSc * iSc)', 'objectNormal / (iSc * iSc)');
  };
}

export class ActorBatch extends Batch {
  private binds: T.Matrix4[] = [];
  private poses = { value: palette(16) };
  private started = false;
  private generation = 0;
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
      const { scene } = await new GLTFLoader().loadAsync('/actors/' + name + '.glb');
      const part = scene.children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
      const g = part.geometry, map = part.material.map;
      part.material.dispose();
      if (generation !== this.generation) { g.dispose(); map?.dispose(); return; }
      const inverse: number[][] = part.userData.inverseBind;
      const count = name === 'warg' ? 16 : name === 'zombie' ? 12 : 14;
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
      g.setAttribute('aS', flags);
      g.setAttribute('aOff', new T.BufferAttribute(new Float32Array(3 * n), 3));
      g.addGroup(0, g.index!.count, 0);
      this.surface.map = map;
      if (name === 'warg') this.surface.side = T.DoubleSide;
      this.surface.roughness = .82;
      this.surface.color.setScalar(1.25);
      animate(modelMaterial(this.surface), this.poses, false);
      this.shadow.onBeforeCompile = depth.onBeforeCompile;
      animate(this.shadow, this.poses, true);
      this.mesh.customDepthMaterial = this.shadow;
      this.install({ geometry: g, materials: [this.surface] });
      g.dispose();
      this.binds = inverse.map(m => new T.Matrix4().fromArray(m));
    } catch (error) {
      console.warn('Using modular rig for ' + name, error);
    }
  }

  start(name: string, dye?: T.Color) {
    if (!this.started && typeof window !== 'undefined') void this.load(name);
    if (!this.binds.length) return;
    const old = this.poses.value;
    if (this.n >= old.image.height) {
      const next = palette(old.image.height * 2);
      next.image.data!.set(old.image.data!);
      this.poses.value = next;
      old.dispose();
    }
    if (dye) pen.tint(dye, 1.68);
    else pen.r = pen.g = pen.b = 1;
    this.put(identity);
    return this;
  }

  bone(index: number, pose: T.Matrix4) {
    scratch.multiplyMatrices(pose, this.binds[index])
      .toArray(this.poses.value.image.data as Float32Array, (this.n - 1) * stride + index * 16);
  }
  override end() {
    super.end();
    if (this.n) this.poses.value.needsUpdate = true;
  }
  override dispose() {
    this.generation++;
    this.started = false;
    this.binds = [];
    this.surface.map?.dispose();
    this.surface.dispose();
    this.shadow.dispose();
    this.poses.value.dispose();
    super.dispose();
  }
}
