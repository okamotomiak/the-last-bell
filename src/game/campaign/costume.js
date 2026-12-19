import * as T from 'three';
import { sample } from './wind.js';
const { sin, cos, min, abs } = Math,
  s = T.MathUtils.smoothstep,
  V = (...a) => new T.Vector3(...a);
// A small floating-point displacement field drives all the original garment
// vertices. Apply the same pre-skin displacement in the light and shadow passes.
const motion = /* glsl */ `
attribute vec3 wardWeights;
uniform sampler2D drapeField;
uniform vec4 clothAir, clothTurn, clothBend;
uniform vec3 pivots[2], axes[2];
uniform float fallTime, wetWool;
void moveCloth(inout vec3 offset, inout vec3 tilt){
 vec3 p=position;
 int side=p.x>0.?1:0;
 float flex=clothBend[side], stretch=clothBend[2+side];
 float time=fallTime,wind=clothAir.x, draft=clothAir.y;
 if(wardWeights.x>.0){
  float v=clamp((.735-p.y)/clothAir.w,0.,1.);
  float a=p.x/(.113+.06*v);
  #ifdef PRINCE
   a=p.x/(.102+.055*(.74-p.y)/.43);
  #endif
  vec2 uv=(clamp(vec2(.5+.48*a,v),0.,1.)*vec2(22.,32.)+.5)/vec2(23.,33.);
  vec3 bake=texture2D(drapeField,uv).xyz;
  float f=wardWeights.x*smoothstep(0.,.38,v);
  float amt=clothAir.z*f;
  float swing=clothTurn.x-v*clothTurn.y*.075;
  float lag=f*v*v*(.124*swing+.012*sin(3.*time-3.*v+1.4*a)*mix(1.,.32,wetWool));
  float l=10.6*a+v*4.36+1.47*sin(time*3.3-v*5.6);
  float ripple=(.012*sin(l)+.0053*sin(2.*l+1.4*time))*v*mix(1.,.33,wetWool);
  offset.x+=amt*(.5*bake.x+(.021*wind+.009*(a+sin(l*.55)))*v*v)+lag*draft;
  offset.y+=amt*(.5*bake.z+v*v*(.0031*sin(l)+.021*swing*swing+.0053*wind));
  float dz=amt*(max(-.005,.484*bake.y)+v*v*(.023*swing*swing+.014*wind)+ripple);
  // Keep the original back clearance even at a wind reversal. The
  // walking knee needs extra clearance below the waist.
  dz=max(f*v*(.004+clothTurn.z*.044),dz);
  offset.z-=dz;
  float wr=amt*v*(.29*cos(l)+.082*cos(l*2.+1.4*time))*mix(1.,.48,wetWool);
  tilt+=vec3(wr*normal.z,-.61*dz*abs(normal.z),-wr*normal.x);
 }
 if(wardWeights.y>0.){
  vec3 axis=axes[side],d=p-pivots[side];
  float along=dot(d,axis);
  vec3 radial=normalize(d-axis*along);
  float phase=along*172.+2.23*radial.x+1.22*radial.z;
  float r=phase*(.87+.191*flex)+2.83*flex+.93*stretch+.115*sin(time*2.3+float(side));
  float pinch=(.18+flex*.81+.36*stretch)*(.84+.24*radial.z);
  float amp=clothTurn.w*wardWeights.y*pinch;
  float thickness=amp*(.48+sin(r)+.33*sin(2.1*r+.72));
  float glide=wardWeights.y*(.0039*flex+.001*stretch)*sin(45.*along);
  offset+=thickness*radial-glide*axis;
  tilt-=amp*88.*(cos(r)+.55*cos(2.1*r+.72))*axis;
 }
 if(wardWeights.z>0.){
  float mt=wardWeights.z;
  float f=(.34+.46*wind+.57*stretch+abs(clothTurn.x)*.33)*mix(1.,.73,wetWool);
  float ripple=.96*sin(time*2.28+float(side)-12.*p.x+16.*p.z)+.68*cos(28.*p.y-24.*p.z+time*1.37);
  float roll=mt*((draft<.1?.009:.006)*f*ripple+.007*stretch);
  offset+=vec3(sign(p.x)*.51,1.,p.z<0.?-.47:.33)*roll;
  tilt+=vec3(normal.z,.79,-normal.x)*mt*f*.19*cos(34.*p.y+16.*p.z+time*1.37);
 }
}
`;
function deform(shader, uniforms, prince) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader =
    (prince ? '#define PRINCE\n' : '') +
    motion +
    shader.vertexShader
      .replace(
        'void main() {',
        'void main() { vec3 foldOffset=vec3(0.), foldTilt=vec3(0.);moveCloth(foldOffset,foldTilt);',
      )
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal+=foldTilt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed+=foldOffset;');
}
function surface(mesh, grain, w, actor, uniforms) {
  const mat = mesh.material,
    base = mat.onBeforeCompile,
    code = mat.customProgramCacheKey();
  const clock = uniforms.fallTime,
    soak = uniforms.wetWool;
  const depth = (mesh.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }));
  depth.customProgramCacheKey = () => (actor === 'Teodor' ? 'royal-cloth' : 'wool-cloth');
  depth.onBeforeCompile = (shader) => deform(shader, uniforms, actor === 'Teodor');
  mat.customProgramCacheKey = () => code + '-cloth-' + actor;
  mesh.geometry.setAttribute('wardWeights', new T.BufferAttribute(w, 3));
  mat.onBeforeCompile = (shader, r) => {
    base.call(mat, shader, r);
    shader.uniforms.fibre = { value: grain };
    shader.uniforms.fallTime = clock;
    shader.uniforms.wetWool = soak;
    deform(shader, uniforms, actor === 'Teodor');
    shader.vertexShader =
      'varying vec3 fibreZone,fibreCoord;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
     fibreZone=wardWeights;
     fibreCoord=position;
   `,
      );
    shader.fragmentShader =
      'varying vec3 fibreZone,fibreCoord;uniform sampler2D fibre;uniform float fallTime,wetWool;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
    #include <color_fragment>
    vec2 wtc=vec2(fibreCoord.x+.69*fibreCoord.z,fibreCoord.y);
    vec3 yarn=texture2D(fibre,wtc*6.4).rgb;
    float wgt=clamp(max(fibreZone.x,max(fibreZone.y,fibreZone.z)),0.,1.);
    float damp=wetWool;
    float gleam=smoothstep(.675,.79,fibreCoord.y);
    vec2 band=vec2(wtc.x*1.6,wtc.y*1.31);
    float d=texture2D(fibre,band).r;
    float sparkle=smoothstep(.57,.79,texture2D(fibre,vec2(wtc.x*6.,wtc.y*1.24+fallTime*.121)).r);
    float through=wgt*max(.0,damp*(.87+.12*d));
    float labWoven=clamp(.66+.68*yarn.r+.37*(yarn.b-.5),.61,1.34);
    diffuseColor.rgb*=mix(1.,labWoven,wgt*${actor === 'Teodor' ? '.34' : '.94'});
    diffuseColor.rgb*=mix(vec3(1.),vec3(.48,.52,.58),through);
    diffuseColor.rgb*=1.+(.13*fibreZone.y+.075*fibreZone.z);
   `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
    float rimCloth=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.6);
    vec3 rimHue=mix(vec3(1.,.70,.41),vec3(.56,.75,1.),damp);
    float levelCloth=max(.05,dot(outgoingLight,vec3(.36,.5,.14)));
    outgoingLight+=rimHue*wgt*levelCloth*(.27*rimCloth+(.56*rimCloth+.39*gleam+.086)*sparkle*damp);
    outgoingLight+=through*vec3(.017,.03,.056)*(.077+gleam*max(.05,sparkle)*.74+.28*rimCloth);
    #include <opaque_fragment>`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
     roughnessFactor=mix(roughnessFactor,clamp(.52-.16*sparkle-.05*gleam,.3,.59),through);`,
        );
  };
  mat.needsUpdate = true;
  return { clock, soak };
}
// Use the existing rest positions, not last frame's deformed surface.
// Only costume backs with a hanging silhouette get the free hem.
const backs = new Set(['Brannoc', 'Aldwyn', 'Varen', 'Mardek', 'Mary', 'Ilse', 'Hedda', 'Wenna', 'Lene']);
export function dressFigure(name, rig, assets, panels) {
  const { mesh, b } = rig,
    geo = mesh.geometry,
    { position: q } = geo.attributes;
  const isT = name === 'Teodor',
    heavy = name === 'Brannoc';
  const w = new Float32Array(q.count * 3);

  const bind = mesh.skeleton.boneInverses.map((m) => V().setFromMatrixPosition(m.clone().invert()));
  const joint = [2, 6].map((j, k) => {
    let pivot = bind[j + 1].clone();
    return { pivot, axis: bind[10 + k].clone().sub(bind[j]).normalize() };
  });
  if (isT && panels) {
    // The live fallback may already have run while the bake was in flight.
    for (const [i, x, y, z, , , mask] of panels) {
      q.setXYZ(i, x, y, z);
      w[i * 3] = mask;
    }
    q.needsUpdate = true;
  }
  let base = V();
  for (let i = 0; i < q.count; i++) {
    const x = q.getX(i),
      y = q.getY(i),
      z = q.getZ(i),
      ab = abs(x);
    if (y > 0.834 || y < 0.135) continue;
    const limb = geo.attributes.skinIndex.getX(i);
    if (limb === 1) continue;
    if (backs.has(name)) {
      const gate =
        s(-z, 0.038 - 0.018 * s(ab, 0.08, 0.17), 0.071 - 0.022 * s(ab, 0.08, 0.17)) *
        (1 - s(ab, 0.166, 0.197)) *
        (1 - s(y, 0.733, 0.793)) *
        s(y, heavy ? 0.272 : 0.115, heavy ? 0.298 : 0.16);
      if (gate > 0.001 && limb !== 2 && limb !== 3 && limb !== 6 && limb !== 7)
        w[i * 3] = gate * (['Brannoc', 'Varen', 'Aldwyn'].includes(name) ? 1 : 0.46);
    }
    const mantle =
      s(ab, 0.054, 0.103) *
      (1 - s(ab, 0.184, 0.229)) *
      s(y, 0.631, 0.723) *
      (1 - s(y, 0.79, 0.828)) *
      (1 - s(z, 0.063, 0.122));
    if (mantle > 0.001) {
      w[i * 3 + 2] = mantle;
    }
    if (ab < 0.103 || y > 0.731 || y < 0.526) continue;
    const side = x > 0 ? 1 : 0,
      { pivot, axis } = joint[side];
    const along = base.set(x, y, z).sub(pivot).dot(axis);
    const radial = base.addScaledVector(axis, -along),
      rad = radial.length();
    const mask =
      (1 - s(rad, 0.051, 0.076)) *
      s(rad, 0.011, 0.032) *
      s(ab, 0.103, 0.137) *
      (1 - s(abs(along), 0.048, 0.1)) *
      (1 - w[3 * i]);
    if (mask < 0.001) continue;
    w[i * 3 + 1] = mask;
  }

  const data = new Uint16Array(23 * 33 * 4);
  const field = new T.DataTexture(data, 23, 33, T.RGBAFormat, T.HalfFloatType);
  field.minFilter = field.magFilter = T.LinearFilter;
  const air = new T.Vector4(),
    turn = new T.Vector4(),
    bend = new T.Vector4();
  const { clock, soak } = surface(mesh, assets.wool, w, name, {
    fallTime: { value: 0 },
    wetWool: { value: 0 },
    drapeField: { value: field },
    clothAir: { value: air },
    clothBend: { value: bend },
    clothTurn: { value: turn },
    pivots: { value: joint.map((j) => j.pivot) },
    axes: { value: joint.map((j) => j.axis) },
  });
  let lastCache,
    yaw,
    lagYaw = 0,
    velocity = 0,
    previous,
    scene;
  const tick = (t, root, strength, wet, shot, walk) => {
    clock.value = t;
    soak.value = wet ? 1 : 0;
    const cache = (wet && assets.wet) || assets.dry;
    const hall = strength < 0.25,
      diff = cache(t - (heavy ? 0.58 : 0));
    const heading = root.rotation.y + b[0].rotation.y,
      dt = t - previous;
    // Integrate a damped angular lag from the actual pose after blocking
    // and hand constraints. Cuts, seeks and restarts carry no old impulse.
    if (scene !== shot || !(dt >= 0 && dt < 0.18)) {
      lagYaw = velocity = 0;
    } else if (dt > 0) {
      const delta = Math.atan2(sin(heading - yaw), cos(heading - yaw));
      if (abs(delta) > 0.73) lagYaw = velocity = 0;
      else {
        lagYaw = T.MathUtils.clamp(lagYaw + delta, -0.86, 0.86);
        const steps = Math.ceil(dt * 90),
          h = dt / steps;
        for (let j = 0; j < steps; j++) {
          velocity -= h * ((heavy ? 19 : 31) * lagYaw + (wet ? 10 : 6) * velocity);
          lagYaw += velocity * h;
        }
      }
    }
    previous = t;
    yaw = heading;
    scene = shot;
    const wind = sample(root.position.x * 0.32, t) * strength;
    const weight = hall ? 0.084 : heavy ? 0.54 : 1;
    const stride = abs(walk ?? 0);

    air.set(wind, hall ? 0.03 : wet ? 0.31 : 1, weight, isT ? 0.391 : heavy ? 0.43 : 0.553);
    turn.set(lagYaw, velocity, stride, heavy ? 0.0035 : name === 'Varen' ? 0.008 : 0.0052);
    if (dt !== 0 || field.version === 0 || cache !== lastCache) {
      for (let i = 0, j = 0; i < diff.length; i += 3, j += 4) {
        data[j] = T.DataUtils.toHalfFloat(diff[i]);
        data[j + 1] = T.DataUtils.toHalfFloat(diff[i + 1]);
        data[j + 2] = T.DataUtils.toHalfFloat(diff[i + 2]);
      }
      field.needsUpdate = true;
      lastCache = cache;
    }
    for (let j = 0; j < 2; j++) {
      const elbow = b[3 + j * 4].quaternion,
        upper = b[2 + j * 4].quaternion;
      bend.setComponent(j, s(2 * Math.acos(min(1, abs(elbow.w))), 0.012, 1.65));
      bend.setComponent(j + 2, s(2 * Math.acos(min(1, abs(upper.w))), 0.061, 1.42));
    }
  };
  tick.dispose = () => {
    field.dispose();
    mesh.customDepthMaterial.dispose();
  };
  return tick;
}
