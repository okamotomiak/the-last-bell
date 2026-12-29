// Reduced depth samples and lit face projections from the private rock study.
// The source scans are not served by the game. One texture covers all six tiles.
import * as T from 'three';
import profiles from './outcrop.json' with { type: 'json' };

type Stone = keyof typeof profiles;
const rows: Stone[] = ['moss', 'shale', 'boulder', 'slab', 'ridge', 'rune'];
let pending: Promise<T.Texture | null> | undefined;
export function outcropMap() {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  return (pending ??= new T.TextureLoader()
    .loadAsync('/campaign/outcrop.webp')
    .then((texture) => {
      texture.colorSpace = T.SRGBColorSpace;
      texture.anisotropy = 4;
      return texture;
    })
    .catch(() => {
      pending = undefined;
      return null;
    }));
}

export function reliefMesh(name: Stone, coarse = false, platform = false) {
  const pos: number[] = [],
    uv: number[] = [],
    color: number[] = [],
    indices: number[] = [];
  const joins = new Map<string, number[]>(),
    n = coarse ? 4 : 16;
  const row = rows.indexOf(name);
  for (let f = 0; f < 6; f++) {
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const a = (i * 2) / n - 1,
          b = 1 - (j * 2) / n;
        const [x, y, z] = [
          [a, b, 1],
          [1, b, -a],
          [-a, b, -1],
          [-1, b, a],
          [a, 1, -b],
          [a, -1, b],
        ][f];
        const d = profiles[name][f][((j * 17 + i) * 16) / n] / 255;
        const index = pos.length / 3;
        const key = [x, y, z].join(',');
        const edge = joins.get(key) ?? [];
        edge.push(index);
        joins.set(key, edge);
        // Preserve the playable surface. Only the apron below the lip follows
        // the photo scan, and never past the box, or walls built against it would
        // vanish into it. The upper ring rounds off over the outermost few cm.
        if (platform) {
          const corner = Math.pow(Math.abs(x * z), 6);
          const fit = 1 - corner * 0.043 - (1 - d) * (0.019 + 0.09 * (1 - y * y));
          const edge = Math.max(Math.abs(x), Math.abs(z));
          const lip = y === 1 && edge === 1 ? 0.014 + 0.031 * (1 - d) + 0.025 * corner : 0;
          // Keep the penultimate row level even where the side scan recedes.
          const top = y === 1 && edge < 1;
          pos.push(top ? x * 1.05 : x * fit, y - lip, top ? z * 1.05 : z * fit);
        } else {
          const r = Math.max(0.45, d);
          pos.push(x * r, y * r, z * r);
        }
        const shade = 0.54 + 0.46 * T.MathUtils.smoothstep(y, -0.91, 0.17);
        color.push(shade, shade, shade * 0.99);
        uv.push((f + (5.5 + (309 * i) / n) / 320) / 6, 1 - (row + (5.5 + (309 * j) / n) / 320) / 6);
        if (i && j) indices.push(index - n - 2, index - 1, index, index - n - 2, index, index - n - 1);
      }
  }
  // Weld position and lighting across UV cuts, keeping each face's own UVs.
  function weld(values: number[]) {
    for (const edge of joins.values()) {
      if (edge.length === 1) continue;
      for (let c = 0; c < 3; c++) {
        const avg = edge.reduce((sum, k) => sum + values[k * 3 + c], 0) / edge.length;
        for (const k of edge) values[k * 3 + c] = avg;
      }
    }
  }
  weld(pos);
  const geo = new T.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      pos.map((v) => v * 0.5),
      3,
    ),
  );
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  geo.computeVertexNormals();
  const normals = Array.from(geo.attributes.normal.array);
  weld(normals);
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geo.normalizeNormals();
  geo.name = 'Edrun ' + name;
  return geo;
}
export function stoneFinish(map: T.Texture, snow = false) {
  const mat = new T.MeshStandardMaterial({ map, roughness: 0.94, vertexColors: true });
  if (snow) {
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
        #include <normal_fragment_maps>
        float up = inverseTransformDirection(normal, viewMatrix).y;
        float fleck = dot(diffuseColor.rgb,vec3(.29,.58,.13));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.58,.66,.73)*(.76+fleck*.5),
          .89*smoothstep(.68,1.04,up+.47*(fleck-.2)));
      `,
      );
    };
  }
  return mat;
}

/** Bare rock in metres from three sides, so that a wide ledge does not stretch the scan drawn on it. Call it before snowed and turfed. */
export function cragged(material: T.MeshStandardMaterial, cliff: T.Texture, metres = 4.6) {
  const previous = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-crag' + metres;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms.cliff = { value: cliff };
    shader.vertexShader = 'varying vec3 cragAt, cragUp;\n' + shader.vertexShader.replace('#include <project_vertex>', `
        vec4 cragPoint=vec4(transformed,1.); vec3 cragN=normal;
        #ifdef USE_INSTANCING
          cragPoint=instanceMatrix*cragPoint; cragN=inverse(transpose(mat3(instanceMatrix)))*cragN;
        #endif
        cragAt=(modelMatrix*cragPoint).xyz; cragUp=inverse(transpose(mat3(modelMatrix)))*cragN;
        #include <project_vertex>`);
    shader.fragmentShader = `varying vec3 cragAt, cragUp; uniform sampler2D cliff;
      vec3 cragOf(vec3 p, vec3 w){ return texture2D(cliff,p.zy).rgb*w.x+texture2D(cliff,p.xz).rgb*w.y+texture2D(cliff,p.xy).rgb*w.z; }\n`
      + shader.fragmentShader.replace('#include <map_fragment>', `
        vec3 cragW=pow(abs(normalize(cragUp)),vec3(5.)); cragW/=cragW.x+cragW.y+cragW.z;
        vec3 cragRock=cragOf(cragAt/${metres.toFixed(2)},cragW)*(.55+2.1*cragOf(cragAt.yzx*.071+.3,cragW).g);
        diffuseColor.rgb*=cragRock*1.5; float cragBump=dot(cragRock,vec3(.34))*.07*(1.-smoothstep(.4,.75,cragUp.y/length(cragUp)));`)
        // after the snow and turf, which lie by the shape of the ledge alone
        .replace('#include <clearcoat_normal_fragment_begin>', `#include <clearcoat_normal_fragment_begin>
        { vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1);
          normal=normalize(abs(det)*normal-sign(det)*(dFdx(cragBump)*r1+dFdy(cragBump)*r2)*smoothstep(40.,10.,vViewPosition.z)); }`);
  };
  material.needsUpdate = true;
}

/** Lays the painted turf over a yard: blades and worn patches in the grass, or a grass cap on top of scanned rock. */
export function turfed(material: T.MeshStandardMaterial, turf: T.Texture, cap = false) {
  const previous = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + (cap ? '-turf-cap' : '-turf');
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms.turf = { value: turf };
    shader.vertexShader =
      'varying vec2 turfXZ;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
        vec4 turfPoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          turfPoint=instanceMatrix*turfPoint;
        #endif
        turfXZ=(modelMatrix*turfPoint).xz;
        #include <project_vertex>`,
      );
    const sample = `
        float blade=texture2D(turf,turfXZ/1.9).r, cover=texture2D(turf,turfXZ.yx/6.7).r, worn=texture2D(turf,turfXZ/23.).r;
        float lush=.34+1.9*blade+.8*cover;`;
    shader.fragmentShader = 'varying vec2 turfXZ; uniform sampler2D turf;\n' + (cap
      ? shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${sample}
        float level=inverseTransformDirection(normal,viewMatrix).y;
        diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.86,.80,.70),
          mix(vec3(.075,.105,.034),vec3(.165,.175,.060),clamp(worn*1.5,0.,1.))*lush,smoothstep(.52,.80,level+(cover-.4)*.5));`)
      : shader.fragmentShader.replace('#include <opaque_fragment>', `${sample}
        float green=smoothstep(-.03,.03,diffuseColor.g-diffuseColor.r);
        // the maps of the soil have blades of their own
        if (soilReady && uSoil>.5) lush=mix(.55,lush,.22);
        #ifdef BARE_SOIL
          green*=1.-BARE_SOIL;
        #endif
        float laidTurf=mix(.86+.55*cover,(.66+.55*worn)*lush,green);
        #ifdef BARE_SOIL
          laidTurf=mix(laidTurf,1.,.85*BARE_SOIL);
        #endif
        outgoingLight*=laidTurf;
        #include <opaque_fragment>`));
  };
  material.needsUpdate = true;
}

/** Snow lies on whatever faces up and leaves the steep sides bare. */
export function snowed(material: T.MeshStandardMaterial) {
  const previous = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-snow';
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
        float laid=inverseTransformDirection(normal,viewMatrix).y;
        diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.80,.86,.95),vec3(.80,.86,.92),smoothstep(.42,.74,laid));`,
    );
  };
  material.needsUpdate = true;
}

// Build an occlusion field once in ground space. Sampling the receiver's own
// shader keeps the contact on steep hills and avoids coplanar overlay flicker.
export class GroundContacts {
  pixels: Uint8Array;
  size: number;
  width: number;
  x: number;
  z: number;
  constructor(width: number, size: number, x = 0, z = 0) {
    this.width = width;
    this.size = size;
    this.x = x;
    this.z = z;
    this.pixels = new Uint8Array(size * size);
  }
  stamp(x: number, z: number, w: number, d: number, yaw = 0, strength = 0.58, box = false) {
    const scale = this.size / this.width,
      n = this.size;
    const u = (x - this.x) * scale + n / 2 - 0.5,
      v = (z - this.z) * scale + n / 2 - 0.5;
    const s = Math.sin(yaw),
      c = Math.cos(yaw);
    const feather = Math.max(1.5, Math.min(w, d, 0.82) * 0.36 * scale);
    const a = w * 0.48 * scale,
      b = d * 0.48 * scale,
      r = Math.ceil(Math.hypot(a, b) + feather);
    for (let j = Math.max(0, Math.floor(v - r)); j <= Math.min(n - 1, v + r); j++)
      for (let i = Math.max(0, Math.floor(u - r)); i <= Math.min(n - 1, u + r); i++) {
        const dx = Math.abs((i - u) * c - (j - v) * s),
          dz = Math.abs((i - u) * s + (j - v) * c);
        const gap = box
          ? Math.hypot(Math.max(0, dx - a), Math.max(0, dz - b))
          : (Math.hypot(dx / a, dz / b) - 0.86) * Math.min(a, b);
        const weight = 1 - T.MathUtils.smoothstep(gap, 0, feather);
        const k = i + j * n;
        this.pixels[k] = Math.max(this.pixels[k], Math.round(255 * strength * weight * weight));
      }
  }
  bind(material: T.MeshStandardMaterial) {
    const tex = new T.DataTexture(this.pixels, this.size, this.size, T.RedFormat);
    tex.minFilter = tex.magFilter = T.LinearFilter;
    tex.needsUpdate = true;
    const previous = material.onBeforeCompile,
      key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + '-ground-contact';
    material.onBeforeCompile = (shader, renderer) => {
      previous.call(material, shader, renderer);
      shader.uniforms.nearGround = { value: tex };
      shader.uniforms.nearRegion = { value: new T.Vector3(this.x, this.z, this.width) };
      shader.vertexShader =
        'varying vec2 toeXZ;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
        vec4 contactPoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          contactPoint=instanceMatrix*contactPoint;
        #endif
        toeXZ=(modelMatrix*contactPoint).xz;
        #include <project_vertex>`,
        );
      shader.fragmentShader =
        'varying vec2 toeXZ; uniform vec3 nearRegion; uniform sampler2D nearGround;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        vec2 contactUV=(toeXZ-nearRegion.xy)/nearRegion.z+.5;
        float shadeToe=texture2D(nearGround,clamp(contactUV,0.,1.)).r;
        outgoingLight*=1.-vec3(.98,.94,.86)*shadeToe*step(max(abs(contactUV.x-.5),abs(contactUV.y-.5)),.499);
        #include <opaque_fragment>`,
        );
    };
    material.needsUpdate = true;
    return tex;
  }
}
