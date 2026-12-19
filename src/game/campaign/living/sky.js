import * as T from 'three';
const V = (...a) => new T.Vector3(...a);
import { lightning as st } from './cues.js';
export function heavens(root, scene, zone, k, assets) {
  const night = zone === 'tower' || k === 'nightMoor',
    ash = zone === 'ash',
    [when, peak, sx] = st[k] || [-10, 0, 0.6];
  const mir = !!(k === 'keep' || k === 'toll');
  const skyU = {
    base: { value: assets.sky },
    lightning: { value: 0 },
    elapsed: { value: 0 },
    axis: { value: V() },
    mode: { value: night ? 2 : ash ? 1 : 0 },
  };
  const vault = new T.Mesh(
    new T.SphereGeometry(127, 60, 40),
    new T.ShaderMaterial({
      uniforms: skyU,
      depthWrite: false,
      side: T.BackSide,
      vertexShader: `varying vec3 rd; void main(){rd=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
    varying vec3 rd;
    uniform float lightning,elapsed,mode;uniform sampler2D base;uniform vec3 axis;
    void main(){
     vec3 d=normalize(rd);
     float h=max(.0,d.y);
     vec2 c=vec2(.706+atan(d.x,-d.z)*.135+elapsed*.0016,.506+asin(h)*.192);
     vec3 a=texture2D(base,c).rgb;float val=dot(a,vec3(.27,.58,.15));
     vec3 air=mode>1.5?vec3(.052,.092,.17):mode>.5?vec3(.52,.58,.62):vec3(.29,.36,.45);
     vec3 sky=air*(.18+val*2.38);
     vec3 ll=vec3(.47,.65,.93)*lightning*exp(-3.9*distance(d,axis))*(.71+2.1*val);
     sky+=ll;
     sky=mix(air,sky,smoothstep(-.06,.21,d.y));
     gl_FragColor=vec4(sky,1.);
    }`,
    }),
  );
  vault.renderOrder = -105;
  vault.frustumCulled = false;
  root.add(vault);
  const boltParent = new T.Group();
  const [verts, tri] = assets.light[0];
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  geo.setIndex(tri);
  geo.computeBoundingBox();
  const bolt = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, fog: false }));
  bolt.rotation.x = -Math.PI / 2;
  bolt.position.set(-0.22, -1.62, -0.08);
  boltParent.add(bolt);
  root.add(boltParent);
  let lights = [];
  scene.traverseVisible((o) => {
    if (o.isDirectionalLight || o.isHemisphereLight) lights.push([o, o.color.clone(), o.intensity]);
  });
  const strike = new T.DirectionalLight(0xb8d6ff, 0);
  strike.castShadow = peak > 0;
  strike.position.set(k === 'varen' ? 5.9 : mir ? 7 : 5.1, k === 'varen' ? 4.55 : 4.1, k === 'varen' ? -0.2 : 1.1);
  strike.target.position.set(-0.54, 1.3, 0);
  strike.shadow.mapSize.set(1536, 1536);
  const e = k === 'varen' || k === 'brannoc' ? 1.4 : 8;
  Object.assign(strike.shadow.camera, { near: 0.3, far: 30, left: -e, right: e, top: e, bottom: -e });
  strike.shadow.normalBias = 0.0028;
  strike.shadow.bias = -0.000073;
  strike.shadow.camera.updateProjectionMatrix();
  root.add(strike, strike.target);
  const fog = scene.fog.clone();
  const fill = new T.DirectionalLight(0xffdfbb, night ? 0.68 : 0.78);
  fill.position.set(1.4, 3, 4);
  root.add(fill);
  function frame(t, camera) {
    const d = t - when;
    const peakAt = d >= 0 ? Math.exp(-d * 4.9) : Math.exp(d * 47);
    const flash = peak * peakAt;
    skyU.elapsed.value = t;
    skyU.lightning.value = flash;
    vault.position.copy(camera.position);
    let dir = V(sx * 2 - 1, k === 'keep' ? 0.69 : 0.28, 0.6)
      .unproject(camera)
      .sub(camera.position)
      .normalize();
    skyU.axis.value.copy(dir);
    boltParent.position.copy(camera.position).addScaledVector(dir, 59);
    boltParent.scale.setScalar(k === 'keep' ? 16.2 : 15.3);
    boltParent.rotation.y = -0.48;
    boltParent.visible = flash > 0.045 && (k === 'keep' || k === 'bog' || k === 'toll');
    bolt.material.color.setRGB(10 * flash, 12 * flash, 19 * flash);
    if (k === 'varen') strike.position.z = 1.75 - 3.4 * T.MathUtils.smoothstep(t, 1.925, 2.31);
    strike.intensity = flash * (night ? 10 : 8.5);
    strike.shadow.autoUpdate = flash > 0.002;
    const nightTint = night ? 0xacc9ff : 0xc9daf0;
    let n = 0;
    for (const [o, col, strength] of lights) {
      if (o.isDirectionalLight) {
        o.color.set(n++ === 0 ? nightTint : night ? 0xd2dafa : 0xffe0c3);
        o.intensity = n === 1 ? (night ? 1.46 : ash ? 1.31 : 1.85) : night ? 0.82 : ash ? 0.94 : 0.88;
      }
      if (o.isHemisphereLight) {
        o.color.set(night ? 0x94b6ee : 0xcadff8);
        o.intensity = (night ? 0.96 : ash ? 1.59 : 1.67) + flash * 1.55;
      }
    }
    scene.fog.color
      .set(night ? 0x394e6b : ash ? 0x9ca8ad : 0x8194a0)
      .lerp(new T.Color(0.56, 0.67, 0.92), flash * 0.23);
    scene.fog.density = k === 'gates' ? fog.density : night ? 0.053 : ash ? 0.102 : 0.097;
    return flash;
  }
  return {
    frame,
    restore() {
      scene.fog.copy ? scene.fog.copy(fog) : (scene.fog = fog.clone());
      for (const [o, c, v] of lights) {
        o.color.copy(c);
        o.intensity = v;
      }
    },
    dispose() {
      strike.shadow.dispose();
    },
  };
}
