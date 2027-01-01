import * as T from 'three';
import { Batch } from './batch.ts';
import { depth } from './material.ts';
import type { Bow } from '../../sim/timber.ts';

// Subdivide only triangles that span long stretches of the grain. Original
// bevel offsets, face colours and grain coordinates travel with each slice.
export function sliceTimber(source: T.BufferGeometry, axis: number) {
  const attrs = Object.entries(source.attributes).filter(([k]) => !['iA', 'iB', 'iCol'].includes(k));
  const pos = source.getAttribute('position');
  const out = new T.BufferGeometry();
  const data = attrs.map(([, a]) =>
    Array.from({ length: a.count * a.itemSize }, (_, i) => a.getComponent(Math.floor(i / a.itemSize), i % a.itemSize)),
  );
  const along = data[attrs.findIndex(([key]) => key === 'position')];
  const indices: number[] = [];
  const cut = (a: number, b: number, c: number, depth: number) => {
    const x = along[a * 3 + axis],
      y = along[b * 3 + axis],
      z = along[c * 3 + axis];
    const ab = Math.abs(x - y),
      bc = Math.abs(y - z),
      ca = Math.abs(z - x);
    if (depth > 9 || Math.max(ab, bc, ca) <= 0.085) {
      indices.push(a, b, c);
      return;
    }
    if (bc > ab && bc >= ca) [a, b, c] = [b, c, a];
    else if (ca > ab && ca > bc) [a, b, c] = [c, a, b];
    const m = along.length / 3;
    attrs.forEach(([, attr], i) => {
      const vals = data[i],
        n = attr.itemSize;
      for (let j = 0; j < n; j++) vals.push((vals[a * n + j] + vals[b * n + j]) * 0.5);
    });
    cut(a, m, c, depth + 1);
    cut(m, b, c, depth + 1);
  };
  const count = source.index?.count ?? pos.count;
  for (let i = 0; i < count; i += 3)
    cut(source.index?.getX(i) ?? i, source.index?.getX(i + 1) ?? i + 1, source.index?.getX(i + 2) ?? i + 2, 0);
  attrs.forEach(([key, a], i) => out.setAttribute(key, new T.Float32BufferAttribute(data[i], a.itemSize)));
  out.setIndex(indices);
  return out;
}

// Only bent batches use the additional attribute. The depth pass follows
// the same curve, including during the elastic return.
function bendMaterial<TM extends T.Material>(base: TM, axis: number) {
  const mat = base.clone();
  // MeshStandardMaterial.copy resets custom defines. Preserve the Tripo
  // material path and its texture maps on flexed posts and logs.
  if (mat instanceof T.MeshStandardMaterial && base instanceof T.MeshStandardMaterial) mat.defines = { ...base.defines };
  const grain = axis === 1 ? 'y' : 'x';
  mat.customProgramCacheKey = () => base.customProgramCacheKey() + '-bend-' + grain;
  mat.onBeforeCompile = (s, renderer) => {
    base.onBeforeCompile(s, renderer);
    s.vertexShader =
      'attribute vec4 iBow; varying vec4 vBow;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `
     float along=position.${grain};
     float profile=max(0.,1.-6.25*along*along);
     transformed+=iBow.xyz*profile*profile/iSc;
     transformed.${grain}+=25.*along*profile*dot(iBow.xyz,position*iSc)/(iSc.${grain}*iSc.${grain});
     vBow=vec4(along,position.${axis === 1 ? 'x' : 'y'},position.z,iBow.w);
     #include <project_vertex>`,
      );
    if (!(base instanceof T.MeshDepthMaterial))
      s.fragmentShader =
        'varying vec4 vBow;\n' +
        s.fragmentShader.replace(
          'diffuseColor.rgb = c;',
          `
    if(vBow.w>.01){
      float face=vBow.y*${axis === 1 ? '0.48' : '0.95'};
      float spread=vBow.w;
      float splinter=abs(vBow.x+.026*sin(11.*face)+.009*sin(32.*face+vBow.z)+.009*sin(73.*face));
      float cut=(1.-smoothstep(.002,.005+spread*.005,splinter))*smoothstep(face+.45,face+.62,spread*1.45);
      float along=abs(face+.29+.05*sin(30.*vBow.x+vBow.z));
      cut=max(cut,(1.-smoothstep(.008,.041,along))*(1.-smoothstep(.01,.26*spread+.011,abs(vBow.x))));
      c=mix(c,vec3(.036,.013,.003),cut*.96);
    }
    diffuseColor.rgb = c;`,
        );
  };
  return mat;
}

class CurvedBatch extends Batch {
  readonly source:T.BufferGeometry;
  constructor(
    source: T.BufferGeometry,
    axis: number,
    material: T.Material | T.Material[],
  ) {
    super(sliceTimber(source, axis), { mat: bendMaterial(Array.isArray(material) ? material[0] : material, axis) });
    this.source=source;
    this.mesh.customDepthMaterial = bendMaterial(depth, axis);
  }
  stamp(matrix: T.Matrix4, bend: Bow) {
    this.put(matrix);
    const g = this.mesh.geometry;
    let att = g.getAttribute('iBow');
    if (!att || att.count !== this.mesh.instanceMatrix.count) {
      const next = new T.InstancedBufferAttribute(new Float32Array(this.mesh.instanceMatrix.count * 4), 4);
      if (att) next.array.set(att.array);
      g.setAttribute('iBow', next);
      att = next;
    }
    att.setXYZW(this.n - 1, ...bend);
  }
  override end() {
    super.end();
    if (this.n) this.mesh.geometry.getAttribute('iBow').needsUpdate = true;
  }
  override dispose() {
    super.dispose();
    (this.mesh.material as T.Material).dispose();
    this.mesh.customDepthMaterial?.dispose();
  }
}
export class TimberArt {
  private active = new Map<Batch, CurvedBatch>();
  private group:T.Group;
  constructor(group: T.Group) {this.group=group;}
  begin() {
    for (const b of this.active.values()) b.begin();
  }
  put(batch: Batch, m: T.Matrix4, axis: number, bend?: Bow) {
    if (!bend) return batch.put(m);
    let draw = this.active.get(batch);
    if (!draw || draw.source !== batch.mesh.geometry) {
      if (draw) {
        this.group.remove(draw.mesh);
        draw.dispose();
      }
      draw = new CurvedBatch(batch.mesh.geometry, axis, batch.mesh.material);
      this.active.set(batch, draw);
      this.group.add(draw.mesh);
    }
    draw.stamp(m, bend);
  }
  end() {
    for (const b of this.active.values()) b.end();
  }
  /** A batch that is no more takes its bent ones with it. */
  forget(batch: Batch) {
    const draw = this.active.get(batch); if (!draw) return;
    this.group.remove(draw.mesh); draw.dispose(); this.active.delete(batch);
  }
  dispose() {
    for (const b of this.active.values()) b.dispose();
    this.active.clear();
  }
}
