import * as T from 'three';
const { sin, cos, PI, abs, max, min, sqrt, pow } = Math,
  V = (...a) => new T.Vector3(...a),
  ease = T.MathUtils.smoothstep;
import { sample } from './wind.js';
// Verified against the dense Teodor topology. The split UVs of the mantle
// are welded for the flood fill only, leaving all original UVs intact.
export function mantle(human, wool) {
  const geo = human.mesh.geometry,
    q = geo.attributes.position;
  const mask = new Float32Array(q.count);
  const weld = new Map(),
    tag = [],
    near = [];
  // Weld split UVs across the garment only. Stop the flood below the collar seam.
  const base = geo.index;
  for (let i = 0; i < q.count; i++) {
    if (q.getY(i) > 0.632 || q.getY(i) < 0.29 || q.getZ(i) > 0 || Math.abs(q.getX(i)) > 0.16) continue;
    const hash = q.getX(i) + ',' + q.getY(i) + ',' + q.getZ(i);
    if (!weld.has(hash)) {
      weld.set(hash, i);
      near[i] = [];
    }
    tag[i] = weld.get(hash);
  }
  for (let j = 0; j < base.count; j += 3)
    for (let k = 0; k < 3; k++) {
      const u = tag[base.getX(j + k)],
        b = tag[base.getX(j + ((k + 1) % 3))];
      if (u != null && b != null) {
        near[u].push(b);
        near[b].push(u);
      }
    }
  const seedCloth = tag.find((i) => i != null && q.getZ(i) < -0.081 && q.getY(i) < 0.44);
  if (seedCloth == null) return;
  const draping = new Set([seedCloth]);
  for (const i of draping) for (const n of near[i]) draping.add(n);

  const cloth = [];
  for (let i = 0; i < q.count; i++) {
    const x = q.getX(i),
      y = q.getY(i),
      z = q.getZ(i);
    if (y < 0.321 || y > 0.787 || abs(x) > 0.159) continue;
    const threshold =
      0.026 + 0.014 * ease(y, 0.426, 0.539) + 0.007 * ease(y, 0.502, 0.557) - 0.013 * ease(abs(x), 0.087, 0.11);
    const w = y < 0.631 ? (draping.has(tag[i]) ? 1 : 0) : ease(-z, threshold, threshold + 0.011);
    if (w < 0.001) continue;
    mask[i] = w;
    const a = x / (0.102 + (0.055 * (0.74 - y)) / 0.43);
    const v = 1 - ease(y, 0.347, 0.642);
    if (y < 0.631) {
      // The free end belongs to the mantle instead of pulling with alternating thighs.
      geo.attributes.skinIndex.setXYZW(i, 0, 0, 0, 0);
      geo.attributes.skinWeight.setXYZW(i, 1, 0, 0, 0);
    }
    cloth.push([i, x, y, z, a, v, w]);
  }
  human.panels = cloth;
  geo.setAttribute('clothMask', new T.BufferAttribute(mask, 1));
  if (wool) {
    wool.wrapS = wool.wrapT = T.RepeatWrapping;
    const surface = human.mesh.material,
      previous = surface.onBeforeCompile;
    surface.customProgramCacheKey = () => 'Teodor-woven';
    surface.onBeforeCompile = (s, r) => {
      previous.call(surface, s, r);
      s.uniforms.wool = { value: wool };
      s.vertexShader =
        'attribute float clothMask;varying float weave;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nweave=clothMask;');
      s.fragmentShader =
        'varying float weave;uniform sampler2D wool;\n' +
        s.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
    // Soften the old painted specular streaks under the new locks.
    float underHair=max(smoothstep(.943,.965,rest.y),smoothstep(.009,.029,-rest.z)*smoothstep(.876,.895,rest.y));
    vec3 dark=diffuseColor.rgb;
    diffuseColor.rgb=mix(dark,dark*vec3(.94,.89,.88)/(1.+2.25*dark.r),underHair);
    // Keep texture detail while rolling off bright baked streaks above the brow.
    float peak=smoothstep(.11,.33,diffuseColor.r);
    diffuseColor.rgb=mix(diffuseColor.rgb,min(diffuseColor.rgb,vec3(.122,.054,.026)),underHair*peak*.94);
    vec2 woven=vec2(rest.x+.32*rest.z,rest.y)*5.;
    vec3 threads=texture2D(wool,woven).rrr;
    float warpN=texture2D(wool,woven).b;
    diffuseColor.rgb*=mix(vec3(1.),vec3(.68)+.69*threads+vec3((warpN-.5)*.41),weave*.83);`,
        );
      s.fragmentShader = s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
     // Compress white streaks in the original hair texture, preserving the face.
     float streak=smoothstep(.112,.37,outgoingLight.r)*underHair;
     outgoingLight=mix(outgoingLight, min(outgoingLight,vec3(.127,.062,.030)),.91*streak);
     #include <opaque_fragment>
   `,
      );
      s.fragmentShader = s.fragmentShader.replace(
        'metalnessFactor = .49 * trim;',
        'metalnessFactor = .49 * trim * (1.-underHair); roughnessFactor = mix(roughnessFactor,.82,underHair);',
      );
    };
    surface.needsUpdate = true;
  }
  return (time, walk, strength) => {
    for (let [i, x, y, z, a, v, mask] of cloth) {
      const wave = sin(a * 8.7 + 2 * v + 1.21 * sin(time * 3 - v));
      const wind = strength * sample(1.42 * v + 0.12 * a, time);
      const f = v ** 1.08 * mask;
      const depth = 0.047 + 0.094 * wind + 0.045 * walk + 0.015 * sin(5.63 * time - 5.7 * v + a) + 0.009 * wave;
      const lift = 1.78 * depth * depth + 0.0065 * wave + 0.003 * a * a;
      q.setXYZ(i, x + f * (0.011 * sin(3 * time - 2 * v) + 0.008 * a), y + f * lift, z - f * depth);
    }
    q.needsUpdate = true;
  };
}
