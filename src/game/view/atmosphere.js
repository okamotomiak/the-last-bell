// Render-only sky. All weather and playback clocks belong to the caller.
// One instance per WebGL renderer, shared by the atlas and its outdoor shots.
import * as T from 'three';
import { clouds, lighting, composite } from './skylight.js';
import { grade, grading } from './grade.js';
import { glow } from './airGlow.ts';
import { moodOf } from './mood.ts';

const U = (value) => ({ value });
const vec = (...xyz) => new T.Vector3(...xyz);
const vertex = 'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}';
const smooth = T.MathUtils.smoothstep;
const day = {
  az: 0.345,
  climb: 1.22,
  exposure: 0.5,
  tint: [0.71, 0.99, 1.26],
  wind: [0.058, 0.032],
  patch: 0.092,
  shade: 0.86,
};
const ford = {
  ...day,
  az: 0.29,
  climb: 1.24,
  exposure: 0.56,
  tint: [0.71, 0.99, 1.18],
  wind: [0.028, 0.008],
  shade: 0.24,
};
const coast = {
  ...day,
  az: 0.285,
  climb: 1.22,
  rise: 0.065,
  exposure: 0.32,
  tint: [1.43, 0.7, 0.445],
  wind: [0.018, 0.009],
  mist: [0.98, 0.62, 0.36],
  shade: 0.34,
};
const wood = {
  ...day,
  az: 0.6 - (Math.atan2(1.8, -5) + 0.01) / (2 * Math.PI),
  climb: 0.7,
  rise: 0.045,
  exposure: 0.205,
  tint: [1, 0.96, 0.91],
  wind: [0.006, 0.003],
  shade: 0.12,
};

export function skyTier(quality, pixels, supported) {
  if (!supported || quality === 'low' || pixels > 5300000) return 0;
  return quality === 'high' && pixels <= 3000000 ? 2 : 1;
}

// A cyclic wind phase avoids stretching the hemisphere into a single cloud
// during a long siege. At the beginning of a shot velocity matches sky-lab.
export function drift(seconds) {
  const a = seconds / 12;
  return [12 * Math.sin(a), 12 * (1 - Math.cos(a))];
}

export function atmosphere(renderer, quality, mode = 'all', invalidate = () => {}, yard = false) {
  const enabled = (part) => mode === 'all' || mode === part;
  const shadows = enabled('clouds'),
    reflections = enabled('reflections'),
    shafts = enabled('shafts');
  const canvas = renderer.domElement;
  const supported = renderer.extensions.has('EXT_color_buffer_float') && renderer.capabilities.maxSamples > 0;
  let budget = quality === 'high' ? 2 : quality === 'medium' ? 1 : 0;
  let disposed = false,
    slow = 0,
    elapsed = 0,
    samples = 0,
    lastTier = budget;
  const textures = {};
  const width = quality === 'high' ? 2048 : 1024;
  const ready = Promise.all(
    (yard ? ['storm'] : ['storm', 'gold']).map(async (name) => {
      try {
        const tex = await new T.TextureLoader().loadAsync('/fx/sky-' + name + '-' + width + '.jpg');
        if (disposed) {
          tex.dispose();
          return;
        }
        tex.flipY = false;
        tex.wrapS = T.RepeatWrapping;
        textures[name] = tex;
        invalidate();
      } catch {
        /* The native sky and original water remain usable offline. */
      }
    }),
  );
  const u = {
    airDome: U(null),
    skyClock: U(0),
    solarVector: U(vec()),
    skyBias: U(vec()),
    hazeTint: U(vec()),
    azimuth: U(0),
    climb: U(1),
    verticalOffset: U(0.045),
    powerScale: U(1),
    draft: U(new T.Vector2()),
    skyMix: U(1),
  };
  const dome = new T.Mesh(
    new T.SphereGeometry(1, 32, 18),
    new T.ShaderMaterial({
      depthWrite: false,
      side: T.BackSide,
      uniforms: u,
      vertexShader:
        'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix * mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader:
        clouds +
        `
      varying vec3 vD;
      void main(){gl_FragColor=vec4(daySky(vD),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  dome.raycast = () => {};
  const mist = new T.ShaderMaterial({
    uniforms: u,
    vertexColors: true,
    side: T.DoubleSide,
    vertexShader:
      'varying vec3 bearing,rock;void main(){vec4 w=modelMatrix*vec4(position,1.);bearing=w.xyz-cameraPosition;rock=color;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:
      clouds +
      `
    varying vec3 bearing,rock;
    void main(){
      float lift=.24+.46*smoothstep(185.,352.,length(bearing));
      gl_FragColor=vec4(mix(rock*vec3(.81,.62,.53),daySky(bearing),lift),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const v = {
    ...u,
    distTex: U(null),
    lightDepth: U(null),
    fromEye: U(new T.Matrix4()),
    lightMatrix: U(new T.Matrix4()),
    eye: U(vec()),
    shadowDensity: U(0),
    shaftAmount: U(0),
    altitude: U(26),
    patchScale: U(0.051),
    coverMid: U(1.25),
    cloudLod: U(width === 2048 ? 3.3 : 2.3),
    steps: U(32),
  };
  const surface = { image: U(null), airLight: U(null), solarTint: U(vec(1, 0.65, 0.31)), hasAir: U(true) };
  const last = yard ? grade((material, to) => { renderer.setRenderTarget(to); const clear = renderer.autoClear; renderer.autoClear = !material.transparent && !to.scissorTest; plane.material = material; renderer.render(screen, ortho); renderer.autoClear = clear; }, (to) => {
    to.scissorTest = false; renderer.setRenderTarget(to); renderer.getClearColor(paper); const see = renderer.getClearAlpha(); renderer.setClearColor(0, 0); renderer.clear(); renderer.setClearColor(paper, see);
  }) : null;
  if (last) Object.assign(surface, last.uniforms);
  const scatter = new T.ShaderMaterial({
    uniforms: v,
    vertexShader: vertex,
    fragmentShader: lighting,
    depthTest: false,
    depthWrite: false,
  });
  const finish = new T.ShaderMaterial({
    uniforms: surface,
    depthTest: false,
    depthWrite: false,
    vertexShader: vertex,
    fragmentShader:
      (yard ? grading : composite) +
      `
      uniform sampler2D image; varying vec2 st;
      void main(){${yard ? 'vec2 uv=bend(st);gl_FragColor=vec4(toned(bloomed(murky(graded(lensed(image,uv),uv,texture2D(image,uv).a),uv),uv))*barred(st),1.);' : 'gl_FragColor=vec4(illuminate(texture2D(image,st).rgb,st),1.);'}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const screen = new T.Scene(),
    plane = new T.Mesh(new T.PlaneGeometry(2, 2), scatter),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  plane.frustumCulled = false;
  screen.add(plane);
  let target, rays, ridge, currentWorld;
  function release() {
    target?.dispose();
    rays?.dispose();
    last?.release();
    target = rays = undefined;
  }
  function observe(dt, cut = false) {
    // Ignore tab switches and initial asset compilation. Allow the yard's
    // existing global quality controller to act only after air gets cheaper.
    if (!budget || dt <= 0 || dt > 0.25) return;
    elapsed += dt;
    samples++;
    if (elapsed < 1.25) return;
    slow = elapsed / samples > 1 / (cut ? 23 : 44) ? slow + 1 : 0;
    elapsed = samples = 0;
    if (slow >= 2) {
      budget--;
      slow = 0;
      release();
    }
  }
  // The atlas normally caches its noon shadow. Frame a lower, warmer sun
  // for the hill country without disturbing actor lights in separate sets.
  const angle = Math.atan2(1.8, -5) + 0.01;
  const direction = vec(Math.cos(angle), 0.35, Math.sin(angle)).normalize();
  let woodlandShadow;
  function woodland(sun, place) {
    if (woodlandShadow && (woodlandShadow.sun !== sun || woodlandShadow.place !== place)) {
      woodlandShadow.sun.shadow.needsUpdate = true;
      woodlandShadow = null;
    }
    if (!place) return;
    const pos = sun.position.clone(),
      aim = sun.target.position.clone(),
      tint = sun.color.clone();
    const lux = sun.intensity,
      extent = sun.shadow.camera.right;
    sun.target.position.set(-34.5, 2, place === 'abbey' ? 19 : 4.12);
    sun.position.copy(sun.target.position).addScaledVector(direction, 66);
    sun.color.set('#ffdfa2');
    sun.intensity = 4.8;
    resizeSun(sun, 25);
    if (!woodlandShadow) {
      woodlandShadow = { sun, place };
      sun.shadow.needsUpdate = true;
    }
    // Return ownership before the director chooses the next actor or fire rig.
    return () => {
      sun.position.copy(pos);
      sun.target.position.copy(aim);
      sun.color.copy(tint);
      sun.intensity = lux;
      resizeSun(sun, extent);
    };
  }
  function resizeSun(sun, e) {
    Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e });
    sun.shadow.camera.updateProjectionMatrix();
  }
  function finished(scene, camera, tier, time, options, lightPass, world) {
    target ??= new T.WebGLRenderTarget(1, 1, {
      type: T.HalfFloatType,
      depthTexture: new T.DepthTexture(1, 1),
      samples: Math.min(2, renderer.capabilities.maxSamples),
    });
    target.setSize(canvas.width, canvas.height);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    surface.image.value = target.texture;
    const lit = lightPass?.(target);
    surface.hasAir.value = !!lit;
    last?.run(target, camera, tier, time, options.air, lit ? v : null, surface.solarTint.value, world);
    renderer.setRenderTarget(null);
    plane.material = finish;
    renderer.render(screen, ortho);
  }
  function draw(scene, camera, world, time, options = {}) {
    if (yard) glow.forget();
    const { glass, focus, dusk = 0, cut = false, battle = false, calm = false, shot = '' } = options;
    const raw = () => (glass ? glass.shoot(scene, camera, focus, dusk) : renderer.render(scene, camera));
    const sun = world?.sun,
      sky = world?.w?.sky;
    const grove = shot === 'forest';
    const forest = grove || shot === 'spring' || shot === 'abbey';
    const tex = (forest ? textures.gold : textures.storm) ?? textures.storm ?? textures.gold;
    if (!tex || !sun || sky === 'night' || dusk > 0.5 || disposed) {
      woodland(null, null);
      // Night has no sky map or sun shafts, but it is where fire shows best.
      const night = last && sun && !disposed ? Math.min(budget, skyTier(quality, canvas.width * canvas.height, supported)) : 0;
      return night ? finished(scene, camera, night, time, options, null, world) : raw();
    }
    const { width: w, height: h } = canvas;
    if (!w || !h) return;
    const tier = Math.min(budget, skyTier(quality, w * h, supported));
    if (tier !== lastTier) {
      release();
      lastTier = tier;
    }
    const wet = world.country ? undefined : (world.rivers ?? world.water);
    const native = world.vault ?? world.dome;
    const vars = native?.material.uniforms;
    const rain = sky === 'storm' ? 1 : shot === 'moor' ? 0.85 : (vars?.cloud?.value ?? 0);
    const warm = sky === 'dawn' || sky === 'dusk' ? 1 : Math.min(1, (vars?.stars?.value ?? 0) * 4);
    const salt = world.s?.land === 'sea';
    const profile = forest
      ? wood
      : salt && warm === 1
        ? coast
        : shot === 'ford' || shot === 'bank' || (world.s?.convoy && wet)
          ? ford
          : day;
    const restore = woodland(
      sun,
      shafts && tier && world.hm && (grove || shot === 'abbey') ? (grove ? 'hill' : 'abbey') : null,
    );
    u.solarVector.value.subVectors(sun.position, sun.target.position).normalize();
    const phase = calm ? 0 : time - 9;
    const [wind, turn] = drift(phase);
    u.airDome.value = tex;
    u.skyClock.value = wind;
    u.draft.value.fromArray(profile.wind);
    if (battle && world.w.wind) {
      const a =
        Math.atan2(options.wind?.z ?? world.w.wind[1], options.wind?.x ?? world.w.wind[0]) -
        Math.atan2(u.draft.value.y, u.draft.value.x);
      u.draft.value.rotateAround(origin, a).multiplyScalar(1 + 0.27 * rain);
    }
    u.skyBias.value.fromArray(profile.tint);
    u.hazeTint.value.fromArray(profile.mist ?? [0.77, 0.76, 0.72]);
    if (warm && profile !== coast) {
      u.skyBias.value.lerp(warmColor, warm);
      u.hazeTint.value.lerp(warmHaze, warm);
    }
    if (rain > 0) {
      u.skyBias.value.lerp(rainColor, rain);
      u.hazeTint.value.lerp(rainHaze, rain);
    }
    u.powerScale.value = profile.exposure * (1 - 0.55 * rain) + (world.flash ?? 0) * 0.27;
    u.azimuth.value = profile.az + turn * 0.002;
    u.verticalOffset.value = profile.rise ?? 0.045;
    u.climb.value = profile.climb;
    u.skyMix.value = 1;
    const highView = !cut && !battle;
    v.shadowDensity.value = shadows ? profile.shade * (battle ? 0.5 : highView ? 0.57 : 1) * (1 - 0.88 * rain) : 0;
    v.patchScale.value = highView ? 0.038 : profile.patch;
    v.altitude.value = forest ? 19 : battle ? 23 : 26;
    v.coverMid.value = profile === wood ? 1 : 1.25;
    surface.solarTint.value.set(sun.color.r, sun.color.g, sun.color.b).lerp(gold, forest ? 0.94 : 0.52);
    const beam = forest ? 0.047 : highView ? 0.0025 : battle ? 0.008 * moodOf(world).beam : profile === ford ? 0.005 : 0.012;
    const intensity = shafts ? beam * (1 - 0.93 * rain) : 0;
    const usePost = tier && (last || intensity > 0.001 || v.shadowDensity.value > 0.001);
    if (currentWorld !== world) {
      currentWorld = world;
      ridge = undefined;
      if (salt)
        world.group.traverse((o) => {
          if (o.renderOrder === -9 && o.material?.vertexColors) ridge = o;
        });
    }
    const pale = ridge?.material,
      visible = native?.visible;
    if (shadows) {
      if (native) native.visible = false;
      scene.add(dome);
      if (ridge) ridge.material = mist;
    }
    try {
      if (reflections) wet?.reflectSky(renderer, scene, camera, u, tier);
      if (!usePost) return raw();
      const lightPass = (source) => {
        const depth = sun.shadow.map?.depthTexture;
        if (!depth?.compareFunction) return null;
        v.fromEye.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
        v.eye.value.copy(camera.position);
        v.lightMatrix.value.copy(sun.shadow.matrix);
        v.lightDepth.value = depth;
        v.distTex.value = source.depthTexture;
        v.shaftAmount.value = intensity;
        if (last) return surface; // the yard looks into its air and its corners in one go, see airPass.js
        v.steps.value = tier === 2 ? (cut ? 64 : 28) : 14;
        const scale = Math.min(tier === 2 ? (cut ? 0.65 : 0.45) : 0.32, (cut ? 980 : 640) / w);
        rays ??= new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
        rays.setSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
        renderer.setRenderTarget(rays);
        plane.material = scatter;
        renderer.render(screen, ortho);
        surface.airLight.value = rays.texture;
        return surface;
      };
      if (glass) return glass.shoot(scene, camera, focus, dusk, lightPass);
      finished(scene, camera, tier, time, options, lightPass, world);
    } finally {
      restore?.();
      if (shadows) {
        dome.removeFromParent();
        if (native) native.visible = visible;
        if (ridge) ridge.material = pale;
      }
    }
  }
  const paper = new T.Color();
  const gold = vec(1, 0.65, 0.31),
    rainColor = vec(0.52, 0.69, 0.84),
    rainHaze = vec(0.21, 0.26, 0.31),
    warmColor = vec(1.34, 0.71, 0.5),
    warmHaze = vec(0.98, 0.62, 0.36),
    origin = new T.Vector2();
  return {
    draw,
    ready,
    observe,
    get tier() {
      return lastTier;
    },
    dispose() {
      woodland(null, null);
      disposed = true;
      release();
      last?.dispose();
      for (const texture of Object.values(textures)) texture.dispose();
      for (const resource of [mist, dome.material, dome.geometry, plane.geometry, scatter, finish]) resource.dispose();
    },
  };
}
