import * as T from 'three';
import { bloodMaps, groundShader } from '../view/blood.ts';

// Story scenes have no simulated combatants or wound logs. Use only the
// traces called for in the scene, never assign a random soldier's injuries
// to a named speaker. The marks are already dry at daybreak.
type Own = <A extends { dispose(): void }>(item: A) => A;
export function snowTrail(scene: T.Scene, own: Own, random: () => number) {
  const geo = own(new T.PlaneGeometry(2, 2));
  const mat = own(
    new T.ShaderMaterial({
      uniforms: { ...bloodMaps },
      transparent: true,
      depthWrite: false,
      vertexShader: `
      varying vec2 pt; varying float seed;
      void main(){
        seed=fract(float(gl_InstanceID)*.618+.13);
        pt=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
      fragmentShader:
        groundShader +
        `
      varying vec2 pt; varying float seed;
      void main(){
        float grain=texture2D(tFine,pt*1.31+seed).r;
        vec4 stain=spatter(pt,seed,vec3(.17,.014,.008),.22,grain,seed>.67);
        gl_FragColor=vec4(stain.rgb,.93*stain.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  const prints = own(new T.InstancedMesh(geo, mat, 12));
  const stamp = new T.Object3D();
  for (let i = 0; i < 12; i++) {
    const x = 0.23 + 0.22 * (random() - 0.5),
      radius = 0.13 + 0.19 * random(),
      turn = random();
    stamp.rotation.set(-Math.PI / 2, 0, turn * Math.PI * 2);
    stamp.position.set(x, 0.016, -2 - i * 0.372);
    stamp.scale.set(radius, radius * (0.73 + 0.29 * turn), 1);
    stamp.updateMatrix();
    prints.setMatrixAt(i, stamp.matrix);
  }
  prints.visible = false;
  scene.add(prints);
  return (show: boolean) => {
    prints.visible = show;
  };
}

// Only the abandoned cloak at the north wall, not the other red cloth
// sharing its original material. Object coordinates travel with the fabric.
export function fallenCloak(mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>, own: Own) {
  const cloth = (mesh.material = own(mesh.material.clone()));
  const enabled = { value: false };
  cloth.customProgramCacheKey = () => 'camp-cloak';
  cloth.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, bloodMaps, { stained: enabled });
    s.vertexShader =
      'varying vec3 clothP;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nclothP=position;');
    s.fragmentShader =
      'uniform bool stained;uniform sampler2D tLarge,tFine;varying vec3 clothP;\n' +
      s.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        `
      if(stained) {
        vec2 q=vec2(clothP.x+.17,clothP.z-.09)*vec2(1.32,.87);
        float edge=1.-smoothstep(.19,.54,length(q));
        float stain=max(texture2D(tLarge,q+.5).r,texture2D(tFine,clothP.xz*1.6).r*.74)*edge;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.038,.003,.002),stain);
        roughnessFactor=mix(roughnessFactor,.61,stain);
      }
      #include <lights_physical_fragment>`,
      );
  };
  return (show: boolean) => {
    enabled.value = show;
  };
}
