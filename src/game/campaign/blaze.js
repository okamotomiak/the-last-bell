import * as T from 'three';
import { sample } from './wind.js';

const { sin, cos, PI, max, min } = Math,
  ease = T.MathUtils.smoothstep;
// The 96 frames are baked from the original volume caches. Sample inside
// each tile, with explicit crossfades at the ends of the fire and smoke loops.
export function blaze(map, hot, rolling) {
  const { scene, sun, hm } = map,
    fire = [],
    smoke = [],
    sparks = [],
    lamps = [];
  let seed = 1011;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  const root = new T.Group();
  root.name = 'Burning barley';
  const wind = { value: 0 },
    time = { value: 0 };
  const yard = map.cropRows.filter(([x, y, z]) => x < -26 && z < 11.4);
  const plane = new T.PlaneGeometry(1, 1, map.low ? 3 : 8, map.low ? 5 : 12);
  const make = (x, y, z, size, kind, lift = false) => {
    const flame = kind === 'flame',
      depth = rand();
    const g = plane;
    const uniforms = {
      sheet: { value: flame ? hot : rolling },
      a: { value: 0 },
      b: { value: 0 },
      blend: { value: 0 },
      wind,
      time,
      phase: { value: rand() * 6 },
      rise: { value: lift ? 1 : 0 },
    };
    const material = volumeMaterial(uniforms, flame);
    const ob = new T.Mesh(g, material);
    ob.scale.set(size * (flame ? 0.94 : lift ? 1.34 : 2.98), size, 1);
    ob.renderOrder = flame ? 12 : 15;
    const off = flame ? 0.382 : lift ? 0.2 : 0.3;
    ob.position.set(x, y + off * size, z);
    root.add(ob);
    (flame ? fire : smoke).push({ ob, phase: rand(), depth, size, x, y, z, lift, off });
  };
  for (let [cx, cy, cz, rot] of yard) {
    for (let i = 0; i < 17; i += map.low ? 2 : 1) {
      const dx = ((i % 9) - 4) * 0.29 + 0.09 * rand(),
        dz = (i < 9 ? 0.5 : -0.47) + 0.08 * rand();
      const x = cx + dx * cos(rot) + dz * sin(rot),
        z = cz + dz * cos(rot) - dx * sin(rot);
      let near = cx > -31 && cx < -29;
      const y = hm.h(x, z);
      const size = (near ? 1.37 : 1.16) * (0.56 + rand() * 0.85);
      make(x, y + 0.08, z, size, 'flame');
      for (let j = 0; j < 10; j++) sparks.push([x, y + 0.25, z, rand(), rand(), rand()]);
    }
    for (let n = 0; n < 3; n += map.low ? 2 : 1) {
      let x = cx - 1.14 + n * 0.83,
        z = cz + 0.1 - (n % 2) * 0.5;
      make(x, cy + 0.12, z, 2.26 + rand() * 0.65, 'smoke');
      make(x, cy + 0.35, z, 3.88 + rand() * 1.76, 'smoke', true);
    }
    const l = new T.PointLight(0xff6621, 3, 4.2, 1.8);
    l.position.set(cx, cy + 0.92, cz + 0.33);
    root.add(l);
    lamps.push(l);
  }
  const sparkGeo = new T.BufferGeometry(),
    pos = new T.BufferAttribute(new Float32Array(sparks.length * 3), 3),
    tone = new T.BufferAttribute(new Float32Array(sparks.length * 3), 3);
  sparkGeo.setAttribute('position', pos);
  sparkGeo.setAttribute('color', tone);
  const glow = new T.Points(
    sparkGeo,
    new T.PointsMaterial({
      vertexColors: true,
      size: 0.017,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  glow.renderOrder = 18;
  glow.frustumCulled = false;
  root.add(glow);
  const bounce = new T.PointLight(0xff7c33, 0.38, 2.34, 1.86);
  bounce.position.set(-29.94, hm.h(-30.56, 9.38) + 0.98, 8.87);
  root.add(bounce);

  const hemi = scene.children.find((o) => o.isHemisphereLight);
  const old = {
    sky: hemi.color.clone(),
    ambient: hemi.intensity,
    sun: sun.color.clone(),
    direct: sun.intensity,
    fog: scene.fog.color.clone(),
    density: scene.fog.density,
  };
  function enable(on) {
    if (on === !!root.parent) return;
    if (on) scene.add(root);
    else root.removeFromParent();
    hemi.color.copy(old.sky);
    hemi.intensity = old.ambient;
    sun.color.copy(old.sun);
    sun.intensity = old.direct;
    scene.fog.color.copy(old.fog);
    scene.fog.density = old.density;
    if (on) {
      hemi.color.setHex(0xb7c2db);
      hemi.intensity = 1.09;
      sun.color.setHex(0xffd59c);
      sun.intensity = 2.37;
      scene.fog.color.setHex(0xb49377);
    }
  }
  function tick(t, cam, wide) {
    const i = Math.floor(t * 24);
    time.value = t;
    wind.value = sample(0, t);
    scene.fog.density = wide ? 0.027 : 0.042;
    bounce.intensity = wide ? 0.2 : 0.42 + 0.084 * sin(t * 9.1) + 0.13 * cos(t * 13.6);
    lamps.forEach((l, j) => (l.intensity = 4.85 + 1.23 * sin(t * 10 + j * 3) + 0.77 * sin(t * 17 + j * 8)));
    for (let r of [...fire, ...smoke]) {
      const { ob, phase, x, y, z, size, lift, off } = r,
        isFire = ob.renderOrder === 12;
      ob.rotation.y = Math.atan2(cam.position.x - x, cam.position.z - z);
      if (isFire) {
        const phaseIndex = (i + Math.floor(phase * 88)) % 88;
        ob.material.uniforms.a.value = phaseIndex + 8;
        ob.material.uniforms.b.value = max(0, phaseIndex - 80);
        ob.material.uniforms.blend.value = ease(phaseIndex, 80, 88);
        let h = 0.97 + 0.13 * sin(t * 6.86 + phase * 32) + 0.14 * sin(t * 4.12 + phase * 11);
        ob.scale.y = size * h;
        ob.position.y = y + off * size * h;
      } else {
        const frame = (t * 10 + phase * 22) % 88;
        ob.material.uniforms.a.value = frame + 8;
        ob.material.uniforms.b.value = max(0, frame - 80);
        ob.material.uniforms.blend.value = ease(frame, 80, 88);
        const d = (wide ? 0.47 : 0.28) * sin(phase * 10 + t * 1.03) + (lift ? 0.28 : 0.18) * wind.value;
        ob.position.x = x + d + 0.19;
        ob.position.y = y + off * size + 0.081 * sin(t * 2 + phase * 8);
        ob.position.z = z;
      }
    }
    for (let j = 0; j < sparks.length; j++) {
      let [x, y, z, off, a, b] = sparks[j],
        u = (off + t * (0.48 + 0.47 * a)) % 1,
        f = sin(PI * u) * (0.47 + 0.46 * sin(14 * t + b * 65));
      pos.setXYZ(
        j,
        x + u * u * (0.4 + 1.45 * a + 0.32 * wind.value) + 0.14 * u * sin(b * 18 + u * 9),
        y + u * (0.68 + 1.53 * b),
        z - 0.38 * u - 0.21 * u * cos(b * 41 + t * 3),
      );
      tone.setXYZ(j, f * 4.7, f * 0.88, f * 0.05);
    }
    tone.needsUpdate = true;
    pos.needsUpdate = true;
  }

  return {
    tick,
    enable,
    dispose() {
      enable(false);
      plane.dispose();
      for (const { ob } of [...fire, ...smoke]) ob.material.dispose();
      sparkGeo.dispose();
      glow.material.dispose();
    },
  };
}

// Torches use the same volume frames as the fields, facing the camera.
export function volumeMaterial(uniforms, flame, billboard = false) {
  return new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `varying vec2 v;uniform float wind,time,phase,rise;
   void main(){v=uv;vec3 p=position;
    ${flame ? 'p.x+=v.y*v.y*(.05+.12*wind+.064*sin(5.2*time+phase+v.y*3.));p.y+=v.y*.067*sin(10.*time+phase);' : 'p.x+=v.y*(.063+.049*wind);p.y+=.07*sin(phase+time*1.53+v.x*6.)*v.y+rise*.54*v.x;'}
    ${billboard ? 'vec4 centre=modelViewMatrix*vec4(0.,0.,0.,1.);centre.xy+=p.xy*vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));gl_Position=projectionMatrix*centre;' : 'gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);'}
   }`,
    fragmentShader: `varying vec2 v;uniform sampler2D sheet;uniform float a,b;uniform float time,phase,rise,blend;
   vec3 tileSample(float frame) {
     vec2 inset=.5/vec2(textureSize(sheet,0))*vec2(12.,8.);
     vec2 tile=vec2(mod(frame,12.),7.-floor(frame/12.));
     return texture2D(sheet,(tile+mix(inset,1.-inset,clamp(v,0.,1.)))/vec2(12.,8.)).rgb;
   }
   void main(){
    vec3 pixel=mix(tileSample(floor(a)),tileSample(min(95.,floor(a)+1.)),fract(a));
    if(blend>0.) pixel=mix(pixel,mix(tileSample(floor(b)),tileSample(floor(b)+1.),fract(b)),blend);
    ${
      flame
        ? `
      float k=clamp(pixel.r*1.08+pixel.g*.16,0.,1.);

      float j=sin(phase+time*9.+v.x*4.)*.08+1.;
      vec3 heat=vec3(.96+3.7*k,.067+1.18*pow(k,3.5),.005+.105*pow(k,5.2))*j;
      float veil=smoothstep(.035,.145,v.y)*smoothstep(.003,.09,pixel.b);
      gl_FragColor=vec4(heat,veil*clamp(k*1.45,0.,.99));
    `
        : `
      float w=smoothstep(.1,.86,v.x);
      float shade=mix(.38,1.,pixel.r);
      vec3 smoke=mix(vec3(.055,.042,.04),vec3(.24,.201,.188),shade*shade);
      smoke+=vec3(.41,.093,.01)*pow(max(0.,1.-v.y*1.66),2.)*(.84+.12*sin(time*6.+phase));
      gl_FragColor=vec4(smoke,${billboard ? '.22*' : ''}min(.94,pixel.b*(.96-.33*rise)*(1.1-.24*w)));
    `
    }
   }`,
  });
}
