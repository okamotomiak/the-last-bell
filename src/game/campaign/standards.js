import * as T from 'three';
import { sample } from './wind.js';
const { sin, cos, PI, floor } = Math,
  s = T.MathUtils.smoothstep;
function patch(w, h, mat, scene, x, y, z, flag = false) {
  const geo = new T.PlaneGeometry(1, 1, w - 1, h - 1),
    a = geo.attributes.position,
    t = geo.attributes.uv;
  if (flag)
    for (let j = 0; j < t.count; j++) {
      const u = t.getX(j),
        v = 1 - t.getY(j);
      t.setXY(j, 0.5 + (u - 0.5) * 0.938, 0.969 - 0.524 * v);
    }
  const obj = new T.Mesh(geo, mat);
  scene.add(obj);
  obj.position.set(x, y, z);
  obj.castShadow = obj.receiveShadow = true;
  obj.frustumCulled = false;
  return {
    a,
    update() {
      a.needsUpdate = true;
      geo.computeVertexNormals();
    },
    obj,
  };
}
function bannerMap(emerald) {
  const a = document.createElement('canvas');
  a.width = 768;
  a.height = 2400;
  const c = a.getContext('2d'),
    rnd = (i) => 0.5 + 0.5 * sin(2148.77 * i + 0.23 * cos(i * 2));
  c.fillStyle = emerald ? '#124e4d' : '#832727';
  c.fillRect(0, 0, 768, 2400);
  function line(path, weight = 5, hue = '#e5ae5d', dash = []) {
    c.setLineDash(dash);
    c.strokeStyle = hue;
    c.lineWidth = weight;
    c.lineJoin = 'round';
    c.stroke(new Path2D(path));
  }
  for (let x of [43, 725]) {
    line('M' + x + ' 0v2400', 28, '#4c2115');
    line('M' + x + ' 0v2400', 22, '#b17130');
    line('M' + x + ' 0v2400', 16, '#5b351c');
    line('M' + x + ' 0v2400', 10, '#edc276', [4, 4]);
    for (let y = 15; y < 2400; y += 45) line('M' + x + ' ' + y + 'l7 12 -7 12 -7 -12z', 2.7, '#f7d78f');
    for (let i of [-22, 22]) line('M' + (x + i) + ' 0v2400', 3, '#dc9b48', [8, 6]);
  }
  c.save();
  c.translate(384, 1460);
  for (let [r, w, col] of [
    [296, 3, '#dba351'],
    [277, 26, '#481e10'],
    [277, 21, '#b87d35'],
    [277, 7, '#fbda8e'],
    [250, 4, '#cd923a'],
  ]) {
    line('M0 -' + r + 'L' + r + ' 0 0 ' + r + ' -' + r + ' 0Z', w, col);
  }
  for (let j = 0; j < 4; j++) {
    c.rotate(PI / 2);
    line('M0 -215l14 29 -14 30 -14 -30Z', 7, '#ffd882');
    line('M0 -267v-19', 26, '#edbd63');
    for (let i = 0; i < 23; i++) {
      c.rotate(PI / 46);
      line('M0 -135v-9', 3, '#d9a355');
    }
  }
  for (let [r, w] of [
    [123, 3],
    [112, 6],
  ]) {
    c.beginPath();
    c.setLineDash([]);
    c.arc(0, 0, r, 0, 2 * PI);
    c.strokeStyle = '#e7b664';
    c.lineWidth = w;
    c.stroke();
  }
  c.fillStyle = '#df9a49';
  const d =
    'M-73 43 C-69 31 -55 27 -53 -9 Q-51 -59 -12 -63 L-9 -79 Q0 -90 9 -79 L12 -63 Q51 -59 53 -9 C55 27 69 31 73 43 Z';
  c.fill(new Path2D(d));
  line(d, 5, '#ffe5a2');
  line('M-77 52 H77', 7, '#f9cf81');
  c.fillStyle = '#f2bb56';
  c.beginPath();
  c.arc(0, 61, 15, 0, 2 * PI);
  c.fill();
  line('M-51 23 Q-38 15 -38 -13 Q-36 -43 -16 -49', 6, '#ffe7ab');
  line('M-64 32H64', 4, '#9d5228');
  c.restore();
  for (let j = 0; j < 2400; j += 2) {
    c.fillStyle = 'rgba(28,19,17,' + (0.075 + rnd(j) * 0.11) + ')';
    c.fillRect(0, j, 768, 1);
  }
  for (let j = 0; j < 768; j += 3) {
    c.fillStyle = 'rgba(251,227,172,' + (0.012 + rnd(j) * 0.056) + ')';
    c.fillRect(j, 0, 1, 2400);
  }
  const map = new T.CanvasTexture(a);
  map.anisotropy = 8;
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

// Replace only the hangings and the matching ornaments on their faces.
// Original props remain available if the optional bake fails.
export function hangings(scene, panels, assets, own, coronation = false) {
  const { hall: surf, wool: grain } = assets;
  if (!surf || !grain) return;
  for (const o of panels) o.visible = false;
  const mount = [-1, 1].map((dir) => {
    const grain2 = own(grain.clone());
    grain2.repeat.set(4.5, 14.83);
    grain2.needsUpdate = true;
    const mat = new T.MeshPhysicalMaterial({
      map: own(bannerMap(dir < 0)),
      roughness: 0.89,
      sheen: 0.55,
      sheenRoughness: 0.68,
      sheenColor: dir > 0 ? 0x682e2a : 0x12534b,
      bumpMap: grain2,
      bumpScale: 0.01,
      side: T.DoubleSide,
    });
    const sh = patch(39, 44, mat, scene, dir * 2.48, coronation ? 2.7 : 1.9, coronation ? -3.14 : -4.038);
    own(mat);
    own(sh.obj.geometry);
    return (t) => {
      const d = surf(t - (dir < 0 ? 1.33 : 0));
      for (let i = 0; i < d.length; i += 3) {
        const v = floor(i / 117) / 43,
          x = d[i],
          a = s(v, 0, 1);
        const roll = 0.045 * cos(23 * x + v * 1.93 + 0.54 * sin(t * 1.9 - v * 7) * v) + 0.018 * sin(x * 14 + v * 4.6);
        sh.a.setXYZ(
          i / 3,
          x +
            a * (0.036 * sin(1.7 * t - 2 * v + dir * 1.1) + 0.055 * sin(2.62 * t - 5 * v + dir)) +
            0.74 * (x - (((i / 3) % 39) / 38 - 0.5) * 1.26),
          d[i + 2] + 0.01 * sin(1.15 * t + 3 * x) * a,
          roll + 0.89 * d[i + 1] - 0.08 * v + 0.024 * sin(t * 2.3 - v * 5.5 + 8 * x) * a,
        );
      }
      sh.update();
    };
  });
  return (t) => mount.forEach((f) => f(t));
}

function standardMaterial({ silk0: map, silk1: normalMap, silk2: roughnessMap }) {
  const mat = new T.MeshPhysicalMaterial({
    map,
    normalMap: normalMap || null,
    normalScale: new T.Vector2(0.32, 0.32),
    roughnessMap: roughnessMap || null,
    roughness: 1,
    side: T.DoubleSide,
    sheen: 0.48,
    sheenColor: 0xa33d24,
    sheenRoughness: 0.84,
  });
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
    vec2 fc=vMapUv;
    vec2 st=vec2((fc.x-.5)/.938+.5,(.969-fc.y)/.524);
    vec2 hem=min(st,vec2(1.)-st)*vec2(1.83,1.06);
    float rim=min(hem.x,hem.y);
    float patchFade=max(smoothstep(.243,.276,abs(fc.x-.5)),smoothstep(.85,.925,st.y)*(1.-smoothstep(.045,.078,abs(fc.x-.5))));
    vec2 edgeTex=vec2(.5+(.269-abs(fc.x-.5))*(fc.x<.5?-1.:1.),.063+.19*abs(2.*fract((fc.y+.013)/.38)-1.));
    vec4 texel=mix(texture2D(map,fc),texture2D(map,edgeTex),patchFade);
    float shade=smoothstep(.0,.014,rim);
    float ornamental=1.-smoothstep(.003,.0055,abs(rim-.0215));
    ornamental+=.64*(1.-smoothstep(.0005,.0025,abs(rim-.037)));
    float stitch=.5+.5*cos((st.x*156.+st.y*97.)*6.283);
    texel.rgb=mix(texel.rgb*(.69+.31*shade),vec3(.617,.249,.05)*(.65+.35*stitch),ornamental*.79);
    diffuseColor*=texel;`,
      )
      // Keep the named chunks available to the wet-surface pass.
      .replace(
        '#include <normal_fragment_maps>',
        `
     #define vNormalMapUv mix(fc,edgeTex,patchFade)
     #include <normal_fragment_maps>
     #undef vNormalMapUv`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
     #define vRoughnessMapUv mix(fc,edgeTex,patchFade)
     #include <roughnessmap_fragment>
     #undef vRoughnessMapUv`,
      );
  };

  return mat;
}

function flutter(sh, t, d, lite, mix = 0, scale = 1) {
  const a = sh.a;
  const gust = sample(-1, t);
  for (let j = 0; j < d.length; j += 3) {
    const u = ((j / 3) % 33) / 32,
      v = floor(j / 99) / 20;
    const w = s(u, 0, 0.096),
      f = s(u, 0.35, 1) * (0.036 + 0.043 * gust);
    const ripple =
      f *
      (0.49 * sin(7 * t - 11 * u + 1.9 * v) + 0.31 * sin(10.1 * t - 19 * u - 1.3 * v) + 0.2 * sin(t * 3.7 - 6 * u));
    const x = d[j] + mix * (lite[j] - d[j]),
      y = d[j + 1] + mix * (lite[j + 1] - d[j + 1]),
      z = d[j + 2] + mix * (lite[j + 2] - d[j + 2]);
    a.setXYZ(
      j / 3,
      scale * (x * w + (1 - w) * u * 1.83),
      scale * (z * w + (1 - w) * 1.06 * (1 - v) + ripple) - (scale < 1 ? 0.29 : 0),
      scale * (-y * w + ripple * (0.48 - v)),
    );
  }
  sh.update();
}

export function standards(scene, posts, assets, own) {
  if (!posts.length || !assets.silk0 || !(assets.lite || assets.flag)) return;
  const mat = own(standardMaterial(assets));
  const metal = new T.MeshStandardMaterial({ color: 0xa5753d, roughness: 0.47, metalness: 0.65 });
  const straps = new T.MeshStandardMaterial({ color: 0x553018, roughness: 0.83 });
  function piece(g, m, x, y, z) {
    const o = new T.Mesh(own(g), own(m));
    o.position.set(x, y, z);
    o.castShadow = true;
    scene.add(o);
    return o;
  }
  const motions = posts.map((o) => {
    o.visible = false;
    const p = o.position,
      x = p.x - 0.6,
      z = p.z,
      lo = p.y - 0.57;
    for (let h of [0, 0.54, 1.06]) {
      piece(new T.CylinderGeometry(0.047, 0.047, 0.059, 14), metal, x, lo + h, z);
      piece(new T.BoxGeometry(0.126, 0.042, 0.02), straps, x + 0.064, lo + h, z);
      piece(new T.SphereGeometry(0.016, 8, 6), metal, x + 0.097, lo + h, z + 0.009);
    }
    const sh = patch(33, 21, mat, scene, x + 0.079, lo, z, true);

    own(sh.obj.geometry);
    return (clock, camera) => {
      const t = clock - (x > 0 ? 0.375 : 0);
      const near = assets.flag,
        far = assets.lite;
      // Blend to the compact rig before the weave falls below screen size.
      const mix = !near ? 1 : !far ? 0 : s(camera.position.distanceTo(p), 7, 11);
      const light = mix ? far(t) : null;
      const full = mix === 1 ? light : near(t);
      flutter(sh, t, full, light || full, mix);
    };
  });
  return (t, camera) => motions.forEach((f) => f(t, camera));
}

// During map-based cuts reuse each instance buffer and its faction texture.
// Leave the atlas and the gameplay renderer entirely independent.
export function distantFlags(scene, assets) {
  let pairs;
  function reset() {
    if (!pairs) return;
    for (const { mesh, original, material, surface } of pairs) {
      mesh.geometry = original;
      mesh.material = material;
      if (mesh.name === 'land_flag') surface.obj.material.map.dispose();
      surface.obj.geometry.dispose();
      surface.obj.material.dispose();
    }
    pairs = null;
  }
  function draw(t) {
    if (!assets?.lite || !assets.silk0) return;
    if (!pairs) {
      pairs = [];
      scene.traverse((mesh) => {
        if (!mesh.isInstancedMesh || !['land_raider', 'land_flag'].includes(mesh.name)) return;
        const original = mesh.geometry,
          material = mesh.material;
        const royal = mesh.name === 'land_flag';
        const obj = royal
          ? new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.88, map: bannerMap(true) })
          : standardMaterial(assets);
        const surface = patch(33, 21, obj, new T.Group(), 0, 0, 0, !royal);
        if (royal) {
          obj.map.repeat.set(1, 0.36);
          obj.map.offset.y = 0.21;
        }
        mesh.geometry = surface.obj.geometry;
        mesh.material = obj;
        pairs.push({ mesh, original, material, surface });
      });
    }
    for (const { surface } of pairs) {
      const d = assets.lite(t);
      flutter(surface, t, d, d, 0, 0.54);
    }
  }
  return { draw, reset };
}
