// The holes of covered pits. The ground is one unbroken sheet, so whatever covers it leaves out the pixels over a pit,
// and what stands in the hole (shapes.ts, pitHoleGeo) is real and shows whoever fell in among the stakes.
import * as T from 'three';
import type { V3 } from '../../sim/model.ts';

/** Metres: half the mouth, half the floor, and how far down it is. Whoever falls comes to rest with their feet at the bottom. */
export const PIT = { mouth: .56, floor: .5, deep: 1.5 } as const;
/** As many holes as a small graphics card can be told about at once. */
export const PITS = 32;
const uniforms = { pitAt: { value: Array.from({ length: PITS }, () => new T.Vector4()) }, pitCount: { value: 0 } };

/** The pits of the frame that is being drawn. The painter fills it, the ground reads it. */
export const hollows = {
  /** what bare() told last */ mouths: [] as readonly V3[],
  begin() { uniforms.pitCount.value = 0; },
  /** False when there is no room for another. */
  add(x: number, y: number, z: number, yaw: number) {
    if (uniforms.pitCount.value >= PITS) return false; uniforms.pitAt.value[uniforms.pitCount.value++].set(x, y, z, yaw); return true;
  },
  /** Where nothing grows, as of the last frame drawn: middle, radius, middle. A new list each time it changes. */
  bare() {
    const n = uniforms.pitCount.value, at = uniforms.pitAt.value, was = hollows.mouths;
    if (was.length !== n || was.some((m, i) => m[0] !== at[i].x || m[2] !== at[i].z)) hollows.mouths = at.slice(0, n).map(p => [p.x, .82, p.z]); return hollows.mouths;
  },
  /** How many there are, for tests. */ get count() { return uniforms.pitCount.value; },
};

/** Teaches a material that lies on the ground to leave the pits open. */
export function pitted(material: T.Material) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-pitted';
  material.onBeforeCompile = (s, renderer) => {
    before.call(material, s, renderer); Object.assign(s.uniforms, uniforms);
    s.vertexShader = 'varying vec3 pitP;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 p = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
      #endif
      pitP = (modelMatrix * p).xyz; }`);
    s.fragmentShader = `varying vec3 pitP; uniform vec4 pitAt[${PITS}]; uniform int pitCount;\n` + s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      for (int i = 0; i < ${PITS}; i++) {
        if (i >= pitCount) break;
        vec3 d = pitP - pitAt[i].xyz; if (abs(d.y) > .5 || dot(d.xz, d.xz) > .8) continue;
        float cs = cos(pitAt[i].w), sn = sin(pitAt[i].w); vec2 q = vec2(cs * d.x - sn * d.z, sn * d.x + cs * d.z);
        // a spade cuts no straight line
        vec2 bite = .018 * sin(q.yx * 17. + pitAt[i].xz) + .01 * sin(q.yx * 41.);
        if (max(abs(q.x) + bite.x, abs(q.y) + bite.y) < ${PIT.mouth.toFixed(3)}) discard;
      }`);
  };
  material.needsUpdate = true; return material;
}
