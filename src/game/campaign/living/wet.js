import * as T from 'three';
const val = (value) => ({ value });
export function surface(scene, maps, weather, wide, renderer, moisture = 1) {
  const mirror = new T.WebGLRenderTarget(512, 288, { type: T.HalfFloatType, minFilter: T.LinearFilter });
  const cam = new T.PerspectiveCamera(),
    mp = new T.Matrix4();
  const u = {
    paved: val(maps.stone),
    rainBead: val(maps.bead),
    skySpec: val(maps.sky),
    earth: val(maps.earth),
    circles: val(maps.rings),
    poolView: val(mirror.texture),
    timeS: val(0),
    mp: val(mp),
    squall: val(0),
    soak: val((weather === 'ash' ? 0.72 : 0.98) * moisture),
    ink: val(weather === 'tower' ? 0.2 : 1),
  };
  const table = new Map(),
    targets = [],
    hidden = [],
    dispose = [];
  let floor;
  // Only materials shown in this shot are changed. Keep each of the original rigs' compile hooks.
  function coat(m, actor, ground) {
    const key = m.uuid + actor + ground;
    if (table.has(key)) return table.get(key);
    const n = m.clone();
    if (ground) {
      n.map = null;
      n.color.setHex(0x625344);
      n.roughness = 0.8;
    }
    n.customProgramCacheKey = () => m.customProgramCacheKey() + '-wet' + wide + actor + ground + weather + moisture;
    n.onBeforeCompile = (s, r) => {
      m.onBeforeCompile(s, r);
      Object.assign(s.uniforms, u);
      const vary = 'varying vec3 rainyPoint,uvWax;\n';
      s.vertexShader =
        vary +
        s.vertexShader.replace(
          '#include <project_vertex>',
          `
     #include <project_vertex>
     rainyPoint=(modelMatrix*vec4(transformed,1.)).xyz;
     uvWax=position;
   `,
        );
      s.fragmentShader =
        vary +
        `
     uniform sampler2D paved,rainBead,skySpec,earth,circles,poolView;
     uniform float timeS,soak,squall,ink;
     uniform mat4 mp;
     vec2 cloudPos(vec3 q){return vec2(.674+atan(q.x,-q.z)/6.2832,clamp(.516+q.y*.38,.52,.96));}
     float circlesAt(vec2 uv,float f){
       vec2 base=vec2(mod(f,8.),5.-floor(f/8.));
       return texture2D(circles,(base+.004+.992*uv)/vec2(8.,6.)).r;
     }
     float ringsAt(vec2 uv){
       ${moisture < 1 ? 'return 0.;' : ''}
       float tm=mod(timeS*19.,48.);
       vec2 R=abs(1.-abs(mod(uv,2.)-1.));
       return mix(circlesAt(R,floor(tm)),circlesAt(R,mod(floor(tm)+1.,48.)),fract(tm));
     }
    ` +
        s.fragmentShader;
      if (ground) {
        s.fragmentShader = s.fragmentShader
          .replace(
            '#include <roughnessmap_fragment>',
            `
     #include <roughnessmap_fragment>
     vec2 rw=rainyPoint.xz;
     vec2 mudUV=(rw+vec2(.69,1.37))*.244;
     vec3 dirt=texture2D(earth,mudUV).rgb;
     float low=texture2D(earth,rw*.095+vec2(.65,.33)).r;
     float banks=texture2D(earth,mudUV*1.31).b;
     float mask=dirt.g*5.15+dirt.r*2.18-low*.54+ .032*sin(6.*rw.x+2.*rw.y);
     float wetPool=(1.-smoothstep(${weather === 'ash' ? '.64,.718' : '.652,.72'},mask));
     wetPool *= ${moisture.toFixed(2)};
     float dt=texture2D(earth,mudUV*5.).b;
     vec3 baseMud=vec3(.115,.066,.038)*(.32+3.5*dirt.r+2.1*dt);
     ${weather === 'tower' ? 'vec3 stoneSet=texture2D(paved,rw*.48).rgb; baseMud=stoneSet*vec3(.55,.59,.67); wetPool*=.73;' : ''}
     diffuseColor.rgb=mix(baseMud,vec3(.032,.025,.021),wetPool);
     roughnessFactor=mix(.53,.13,wetPool);
    `,
          )
          .replace(
            '#include <normal_fragment_maps>',
            `
     #include <normal_fragment_maps>
     vec2 ringUV=rw*.64;
     float bump=mix(dirt.g*.35+dt*.07,ringsAt(ringUV)*.00135,wetPool);
     vec2 slope=vec2(dFdx(bump),dFdy(bump));
     normal=normalize(normal-vec3(slope.x,slope.y,0.)*min(99.,.11/max(.00012,length(fwidth(rw)))));
    `,
          )
          .replace(
            '#include <opaque_fragment>',
            `
     vec4 mpt=mp*vec4(rainyPoint,1.);
     vec2 screenP=mpt.xy/mpt.w*.5+.5;
     vec2 runoff=vec2(ringsAt(ringUV)-ringsAt(ringUV+vec2(.004,0.)),ringsAt(ringUV)-ringsAt(ringUV+vec2(0.,.004)));
     vec2 d=mix(slope*1.6,runoff*.052+vec2(.0015*sin(99.*rw.y+timeS),.0006*sin(38.*rw.x)),wetPool);
     vec3 refl=texture2D(poolView,clamp(screenP+d,.002,.998)).rgb;
     refl=min(refl,vec3(3.5));
     float gF=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
     float shine=mix(.012,.17+.39*gF*gF,wetPool);
     ${wide ? '' : 'refl=vec3(.23,.31,.4)*ink;'}
     outgoingLight=mix(outgoingLight,refl,shine);
     outgoingLight+=vec3(.46,.57,.68)*(.18+.7*squall)*wetPool*min(1.,length(runoff)*2.5);
     #include <opaque_fragment>
    `,
          );
      } else {
        s.fragmentShader = s.fragmentShader
          .replace(
            '#include <roughnessmap_fragment>',
            `
     #include <roughnessmap_fragment>
     vec3 bp=${actor ? 'uvWax*1.85' : 'rainyPoint'};vec2 wp=vec2(bp.x+.47*bp.z,bp.y-.67*bp.z);
     vec3 ritu=texture2D(rainBead,wp*.42).rgb;
     vec2 beadUV=wp*${actor ? '2.9' : '1.46'};
     float waterB=texture2D(rainBead,beadUV).b;
     ${actor ? 'waterB=max(waterB,texture2D(rainBead,beadUV.yx*1.67+.245).b*.94);' : ''}
     float wd=soak*${actor ? '.87' : '1.'};
     float pores=smoothstep(.16,.65,roughnessFactor);
     diffuseColor.rgb*=mix(1.,ritu.x,pores*wd);
     roughnessFactor=max(.25,roughnessFactor);
     roughnessFactor=mix(roughnessFactor,min(roughnessFactor,ritu.y*.68),wd)*(1.-.74*waterB);
    `,
          )
          .replace(
            '#include <normal_fragment_maps>',
            `
     #include <normal_fragment_maps>
     normal=normalize(normal+vec3(-dFdx(waterB),-dFdy(waterB),0.)*.92*wd);
    `,
          )
          .replace(
            '#include <opaque_fragment>',
            `
     vec3 v=normalize(vViewPosition);
     vec3 rwDir=inverseTransformDirection(reflect(-v,normal),viewMatrix);
     vec3 shineSky=texture2D(skySpec,cloudPos(rwDir)).rgb;
     float edge=1.-max(0.,dot(v,normal));
     float rainShine=.022+.27*pow(edge,4.)+waterB*1.11;
     outgoingLight+=rainShine*(shineSky+.06)*wd*(.44+ink*.47+squall*1.25)*smoothstep(-.5,.4,rwDir.y);
     #include <opaque_fragment>
    `,
          );
      }
    };
    table.set(key, n);
    dispose.push(n);
    return n;
  }
  scene.traverseVisible((o) => {
    if (o.userData.ground) floor = o;
    const h = o.position.y;
    if (
      o.userData.streaks ||
      o.userData.pool ||
      (weather === 'moor' && o.isMesh && h > 0 && h < 0.051 && o.scale.y < 0.1)
    )
      hidden.push(o);
    if (
      !o.isMesh ||
      !o.material?.isMeshStandardMaterial ||
      o.material.transparent ||
      o.material.alphaTest > 0 ||
      o.isInstancedMesh ||
      o.material.wireframe
    )
      return;
    let actor = o.isSkinnedMesh;
    if (!actor && Math.abs(o.position.x) > 11) return;
    targets.push([o, o.material, coat(o.material, actor, !!o.userData.ground)]);
  });
  return {
    on(t, s) {
      u.timeS.value = t;
      u.squall.value = s;
      for (const [o, m, n] of targets) {
        // Late portrait and cloth loads change the program of the dry material.
        if (o.isSkinnedMesh && n.userData.dryVersion !== m.version) {
          n.userData.dryVersion = m.version;
          n.needsUpdate = true;
        }
        o.material = n;
      }
      for (const o of hidden) o.visible = false;
    },
    off() {
      for (const [o, m] of targets) o.material = m;
      for (const o of hidden) o.visible = true;
    },
    reflection(camera) {
      if (!floor) return;
      cam.copy(camera);
      cam.position.y = -cam.position.y;
      const dir = camera.getWorldDirection(new T.Vector3());
      dir.y = -dir.y;
      cam.up.set(0, 1, 0);
      cam.lookAt(cam.position.clone().add(dir));
      cam.updateMatrixWorld(true);
      mp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      floor.visible = false;
      const previous = renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(mirror);
        renderer.render(scene, cam);
      } finally {
        renderer.setRenderTarget(previous);
        floor.visible = true;
      }
    },
    dispose() {
      mirror.dispose();
      for (const n of dispose) n.dispose();
    },
  };
}
