import * as T from 'three';
const V = (...a) => new T.Vector3(...a);
// Decode once, before attaching any temporary materials or lights.
export function rainFrames(ar) {
  const frames = [];
  let p = 0;
  while (p < ar.byteLength) {
    const [n, m] = new Int32Array(ar, p, 2);
    if (n < 0 || m < 0 || m > n) throw new Error('Invalid rain particle count');
    p += 8;
    frames.push({ n, m, v: new Float32Array(ar, p, n * 3) });
    p += 12 * n;
  }
  if (!frames.length) throw new Error('Missing rain frames');
  return frames;
}

export function rainfall(root, zone, k, assets) {
  let night = zone === 'tower' || k === 'nightMoor',
    ash = zone === 'ash',
    large = k === 'keep';
  const n = 18500,
    geo = new T.InstancedBufferGeometry(),
    quad = new T.PlaneGeometry(1, 1);
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  const loc = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4);
  geo.setAttribute('offsetP', loc);
  const u = {
    power: { value: 0 },
    speed: { value: ash ? 0.076 : night ? 0.168 : 0.153 },
    depth: { value: 0 },
    slope: { value: ash ? 0.085 : night ? -0.32 : 0.265 },
    strength: { value: ash ? 0.3 : large ? 0.28 : night ? 0.38 : 0.48 },
  };
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: u,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
  uniform float speed,slope,depth; attribute vec4 offsetP;varying vec2 tex;varying float op;
  void main(){
    tex=position.xy*2.;
    float seed=abs(offsetP.w);bool spray=offsetP.w<0.;
    vec4 cp=viewMatrix*vec4(offsetP.xyz,1.);float d=-cp.z;
    float near=1.-smoothstep(.03,.76,abs(1.-depth/max(.01,d)));
    vec3 vel=mat3(viewMatrix)*vec3(slope,-1.,.04);
    float w=(.0027+.0023*d+.003*(1.-near))*(.77+.49*seed);
    cp.xy+=position.xy*vec2(w,spray?w*1.5:0.);
    cp.xyz+=vel*position.y*(spray?.004:speed*(.45+.65*seed));
    op=(.36+.64*near)*smoothstep(.32,1.26,d)*(1.-smoothstep(6.,23.,d))*(.35+.65*seed);
    gl_Position=projectionMatrix*cp;
  }`,
    fragmentShader: `varying vec2 tex;varying float op;uniform float power,strength;
  void main(){float a=pow(max(0.,1.-tex.x*tex.x),1.8)*(1.-tex.y*tex.y)*op;
   gl_FragColor=vec4(vec3(.7,.87,1.)*(.85+power*1.28),a*strength);}`,
  });
  const rain = new T.Mesh(geo, mat);
  rain.frustumCulled = false;
  rain.renderOrder = 15;
  root.add(rain);
  const frames = assets.showers;
  const count = large ? 7 : ['sentry', 'brannoc', 'varen', 'brothers', 'hedda', 'tam'].includes(k) ? 5 : 3;
  return (i, flash, distance, camera, reduced) => {
    let q = 0;
    u.power.value = flash;
    u.depth.value = distance;
    const t = i / 24;
    u.slope.value = (ash ? 0.092 : night ? -0.32 : 0.31) + 0.068 * Math.sin(t * 2.7);
    for (let j = 0; j < (reduced ? 2 : count); j++) {
      let { n, m, v } = frames[(i + 37 * j + 19 * k.length) % frames.length];
      for (let a = 0; a < n && q < 18500; a++) {
        const seed = ((a * 7919 + 553 * j + 10) % 1327) / 1327;
        if (j >= 3 && !large && seed < 0.48) continue;
        if (seed < (ash ? 0.53 : night ? 0.31 : 0.13)) continue;
        let x = v[a * 3],
          z = -v[a * 3 + 1],
          y = v[a * 3 + 2];
        let spray = a >= m;
        x = (night ? -x : x) + (j === 1 ? -0.63 : 0) + Math.sin(t * 2.7 + 0.58 * y) * 0.087;
        if (j === 1) {
          z -= 8.9;
          x += 0.68;
        }
        if (j === 2) {
          z += 3.78;
          x += 1.24;
        }
        if (j >= 3 && !large) {
          if (spray) continue;
          x = x * 0.48;
          z = z * 0.52 + 0.84;
          y *= 0.67;
        }
        if (j >= 3 && large) {
          if (spray) continue;
          y += 5.65 * (j >= 5 ? 2 : 1);
          z += j % 2 ? 5 : -3;
        }
        if (spray && z < -3) continue;
        if (spray && ((zone === 'tower' && z < -1.4) || (ash && z < -1))) continue;
        if (ash && x > -3.18 && x < 1.5 && z < -1.1 && z > -5.12 && y < 4.2) continue;
        if (night && z < -3.3 && y < 5.86) continue;
        if (!spray && y < 0.09) continue;
        loc.setXYZW(q++, x, y, z, spray ? -seed : seed);
      }
    }
    geo.instanceCount = q;
    loc.needsUpdate = true;
  };
}
