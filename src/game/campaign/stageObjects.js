import { braid } from './braid.js';
import * as T from 'three';
import { finishes, regalia } from './regalia.js';
import { fitting } from './crossing.js';
const { PI, sin, cos, abs, max } = Math,
  τ = 2 * PI,
  e = T.MathUtils.smoothstep;
const V = (...a) => new T.Vector3(...a),
  up = V(0, 1, 0);
import { fallenCloak } from './aftermath.ts';
const available = (a, ...keys) => keys.every((k) => a['prop_' + k]);
const painted = (a, key) => available(a, key + 'D', key + 'N');

// Scope all new resources to the set. Shared templates belong to the wardrobe.
export function stageObjects(set, m, shot, ending) {
  const { scene, props } = set,
    a = m.weather?.assets ?? {};
  if (!set.objects) set.objects = makeStage(set, m, a);
  const pieces = set.objects;
  const ctx = { scene, set, m };
  if (
    props.markers &&
    !pieces.markers &&
    painted(a, 'rope') &&
    painted(a, 'skull') &&
    painted(a, 'bones') &&
    available(a, 'skull', 'bones')
  )
    pieces.markers = pieces.build.markers(ctx);
  if (props.spear && !pieces.tools && available(a, 'spear', 'spearD', 'spade') && painted(a, 'spade'))
    pieces.tools = pieces.build.cottage(ctx);
  if (props.cloak && !pieces.cloak && available(a, 'cloak') && painted(a, 'wool'))
    pieces.cloak = pieces.build.fallen(ctx);
  if (props.cup && !pieces.cup && m.kit.tableware?.getObjectByName('cup')) pieces.cup = pieces.build.cup(ctx);
  if (props.supper && !pieces.bowl && m.props?.bowl) pieces.bowl = pieces.build.bowl(ctx);
  if (props.bowl && !pieces.broth) pieces.broth = pieces.build.garnish(props.bowl, 0.037);
  if (props.crown && !pieces.crown) pieces.crown = pieces.build.crown(ctx);
  if (props.left && !pieces.ropes && painted(a, 'rope'))
    pieces.ropes = shot === 'tower' && ending ? pieces.build.cords(ctx) : pieces.build.bellLines(ctx, shot);
  return pieces;
}
function makeStage(set, m, assets) {
  const { own } = set;
  const geom = (name) => assets['prop_' + name];
  const tex = (name) => assets['prop_' + name];
  const mat = (color, roughness = 0.74, metalness = 0) =>
    own(new T.MeshStandardMaterial({ color, roughness, metalness }));
  function object(parent, geo, m, x = 0, y = 0, z = 0) {
    let a = new T.Mesh(own(geo), own(m));
    a.castShadow = a.receiveShadow = true;
    parent.add(a);
    a.position.set(x, y, z);
    return a;
  }
  function ring(o, R, r, m, x, y, z) {
    let b = object(o, new T.TorusGeometry(R, r, 8, 38), m, x, y, z);
    b.rotation.x = PI / 2;
    return b;
  }
  const brass = mat(0xd3933c, 0.39, 0.41),
    iron = mat(0x45372b, 0.57, 0.32),
    silk = mat(0x752117),
    leather = mat(0x49281b);
  function surface(name, color = 0xffffff, w = 1, h = 1) {
    let m = mat(color, 0.8);
    m.side = T.DoubleSide;
    const [a, b] = [tex(name + 'D'), name === 'spear' ? null : tex(name + 'N')];
    m.map = own(a.clone());
    m.map.repeat.set(w, h);
    if (b) {
      m.normalMap = own(b.clone());
      m.normalMap.repeat.set(w, h);
      m.normalScale.setScalar(0.79);
    }
    return m;
  }
  function cable(root, pts, r, m, count = 32) {
    return object(root, new T.TubeGeometry(new T.CatmullRomCurve3(pts), count, r, 8, false), m);
  }
  function tie(root, x, y, z, rad, n = 5, thick = 0.006, paint = leather) {
    let pts = [];
    for (let i = 0; i <= n * 24; i++) {
      let a = (i / 24) * τ;
      pts.push(V(x + rad * cos(a), y + thick * 1.85 * (i / 24 - n / 2), z + rad * sin(a)));
    }
    return cable(root, pts, thick, paint, 16 * n);
  }
  function adjustHands(cast, name, side, flex) {
    const b = cast[name].performanceRig.b,
      h = side > 0 ? 11 : 10;
    b[h + 2].rotation.z = -side * flex;
    b[h].updateMatrixWorld(true);
  }
  function grab(ctx, n, side, target, weight = 1, grip = 1.08) {
    const { cast, actors } = ctx;
    actors.grasp(n, target, weight, side);
    adjustHands(cast, n, side, weight * grip);
    return actors.palm(n, side);
  }
  function markers({ scene }) {
    for (const obj of set.props.markers) obj.visible = false;
    let holders = new T.Group();
    scene.add(holders);
    holders.name = 'painted-warnings';
    const [sk, bone, face, ivory, cord] = [
      geom('skull').clone(),
      geom('bones').clone(),
      surface('skull', 0xf2dabb),
      surface('bones', 0xf2dab5),
      surface('rope', 0x9e7142, 6, 1),
    ];
    face.onBeforeCompile = (s) => {
      s.vertexShader =
        'varying vec3 glyph;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n glyph=position;');
      s.fragmentShader =
        'varying vec3 glyph;\n' +
        s.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
  vec3 p=glyph;
  float v=abs(p.x)+.00078*sin(p.y*710.)+.00065*cos(p.z*523.);
  float h=abs(p.y-.024-abs(p.x)*.52);
  float paint=max(1.-smoothstep(.003,.0036,v),1.-smoothstep(.002,.003,h));
  paint*=smoothstep(.006,.016,p.y)*smoothstep(.012,.062,p.z)*(.5+.45*smoothstep(.28,.62,diffuseColor.r));
  diffuseColor.rgb*=mix(vec3(1.),vec3(.56,.057,.036),paint);`,
        );
    };
    for (let [a, x] of [-4.5, 3.8, 4.58].entries()) {
      let ob = object(holders, sk, face, x, 3.046, -1.745);
      ob.scale.setScalar(1.62);
      ob.rotation.set(0.08, a === 1 ? 0.17 : -0.29, a === 1 ? -0.108 : 0.08);
      for (let s of [-1, 1]) {
        const b = object(holders, bone, ivory, x, 2.657, -1.799 + s * 0.039);
        b.scale.set(0.87, 1.39, 0.84);
        b.rotation.set(0, 0, s * 1.01, 'ZYX');
        b.rotateY(s * 0.83);
      }
      for (let s of [-1, 1]) {
        let knot = tie(holders, 0, 0, 0, 0.078, 4, 0.009, cord);
        knot.position.set(x, 2.657, -1.79);
        knot.rotation.z = s * 0.8;
      }
      for (let dy of [3.047, 2.652]) {
        const pin = object(holders, new T.CylinderGeometry(0.039, 0.047, 0.306, 9), leather, x, dy, -1.877);
        pin.rotation.x = PI / 2;
      }
      for (let dy of [2.865, 2.437]) tie(holders, x, dy, -2, 0.052, 5, 0.008, cord);
      for (let s of [-1, 1])
        cable(
          holders,
          [V(x + s * 0.111, 2.98, -1.746), V(x + s * 0.095, 2.914, -1.792), V(x + s * 0.054, 2.85, -1.994)],
          0.009,
          cord,
        );
    }
    return () => {};
  }
  function cottage({ scene, set }) {
    const [S, sp, A, ironwood] = [geom('spear'), surface('spear'), geom('spade'), surface('spade', 0xffeee0)];
    set.props.head.visible = set.props.spear.visible = false;
    // Retain the forged head's width while fitting the narrower shaft to the hand.
    let g = S.clone(),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let y = -p.getY(i),
        blade = e(y, 0.326, 0.382),
        w = 1.19 + 1.71 * blade;
      const metal = g.attributes.normal;
      const nor = V(metal.getX(i) / w, -metal.getY(i) / 2.588, -metal.getZ(i) / (1.16 - 0.78 * blade)).normalize();
      metal.setXYZ(i, nor.x, nor.y, nor.z);
      p.setXYZ(i, p.getX(i) * w, (y + 0.5) * 2.588, -(p.getZ(i) + 0.002) * (1.16 - 0.78 * blade));
    }
    sp.roughness = 0.61;
    sp.metalness = 0.108;
    sp.onBeforeCompile = (s) => {
      s.vertexShader =
        'varying vec2 forge;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nforge=position.xy;');
      s.fragmentShader =
        'varying vec2 forge;\n' +
        s.fragmentShader
          .replace(
            '#include <map_fragment>',
            '#include <map_fragment>\nfloat steel=smoothstep(2.095,2.14,forge.y);float ridge=1.-smoothstep(.001,.008,abs(forge.x)); diffuseColor.rgb*=mix(vec3(.89,.90,.91),vec3(1.02,1.17,1.32)*(1.1+.43*ridge),steel);',
          )
          .replace(
            '#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.37,steel);',
          );
    };
    let staff = object(scene, g, sp);
    for (let y of [0.956, 1.482]) ring(staff, 0.022, 0.0028, brass, 0, y, 0);
    staff.name = 'wenna-spear';
    let shovel = object(scene, A.clone(), ironwood);
    shovel.name = 'hedda-spade';
    shovel.scale.setScalar(1.23);
    return (ctx) => {
      const { t, u, cue } = ctx,
        v = cue.line === 1 ? u : cue.line > 1 ? 1 : 0;
      const lean = 0.025 + 0.043 * e(v, 0.22, 0.97) + 0.009 * sin(t * 1.72),
        arm = V(0.089 - 0.13 * e(v, 0.28, 0.95), 1.204 + 0.017 * sin(t * 1.75), lean),
        base = V(-0.811, -0.006, -0.102);
      const palm = grab(ctx, 'Wenna', 1, arm.clone().add(base), 1, 1.24);
      staff.position.copy(base);
      staff.quaternion.setFromUnitVectors(up, palm.clone().sub(base).normalize());
      staff.rotateY(0.59 + 0.061 * sin(t * 1.1));
      const lift = 0.083 * sin(v * PI) + 0.012 * sin(t * 2.2);
      const middle = V(0.407 - 0.063 * sin(v * PI), 0.895 + lift, 0.674),
        axis = V(0.06, -0.486 + 0.23 * e(v, 0.38, 0.93), 1).normalize();
      const a = grab(ctx, 'Hedda', -1, middle.clone().addScaledVector(axis, -0.258)),
        b = grab(ctx, 'Hedda', 1, middle.clone().addScaledVector(axis, 0.247));
      const tangent = a.clone().sub(b).normalize();
      shovel.position.copy(a).lerp(b, 0.5).addScaledVector(tangent, -0.126);
      shovel.quaternion.setFromUnitVectors(up, tangent);
      shovel.rotateY(-1.39 + 0.12 * sin(t * 2));
    };
  }
  function fallen({ scene, set }) {
    set.props.cloak.visible = false;
    const [base, wool] = [geom('cloak'), surface('wool', 0xe3aca2, 6, 9)];
    const g = base.clone(),
      p = g.attributes.position,
      colors = [],
      heights = [],
      buff = [];
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i),
        x = p.getX(i),
        y = p.getY(i) + 0.162,
        s = e(z, -1.16, 1.14);
      const Y = y * 0.81 + 0.004 + 0.027 * (0.56 + s * 0.44) * sin(20 * x + 1.9 * z) ** 2;
      p.setXYZ(i, x * (0.92 + s * 0.61), Y, z * 0.674);
      const shade = 0.48 + 1.1 * e(Y, 0.009, 0.151),
        dirt = 1 - e(Y + 0.013 * cos(19 * z - 38 * x), 0.012, 0.093);
      colors.push(shade * (1 - 0.44 * dirt), shade * (1 - 0.08 * dirt), shade * (1 - 0.15 * dirt));
      heights.push(Y);
      buff.push(e(Y, 0, 0.096) * s * s);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    wool.vertexColors = true;
    wool.roughness = 0.91;
    const key = new T.PointLight(0xffdeb5, 2.35, 2.64);
    key.position.set(-1.51, 0.636, -0.973);
    scene.add(key);

    const heap = new T.Group();
    heap.position.set(-0.56, -0.016, -1.013);
    heap.rotation.y = 1.928;
    scene.add(heap);
    g.computeVertexNormals();
    const cloth = object(heap, g, wool);
    cloth.name = 'fallen-wool';
    set.props.stains = fallenCloak(cloth, own);
    const dark = new T.MeshBasicMaterial({ color: 0x1d0d08, transparent: true, opacity: 0.21, depthWrite: false });
    for (let i = 0; i < 4; i++) {
      let pad = object(heap, new T.CircleGeometry(0.34 + i * 0.033, 46), dark, 0, 0.031 + 0.001 * i, 0.07);
      pad.scale.y = 1.84;
      pad.rotation.x = -PI / 2;
      pad.castShadow = false;
    }
    heap.updateMatrixWorld(true);
    const ray = new T.Raycaster(heap.localToWorld(V(-0.163, 0.6, -0.229)), V(0, -1, 0));
    const hit = ray.intersectObject(cloth)[0];
    if (hit) {
      const pin = new T.Group();
      heap.add(pin);
      pin.position.copy(heap.worldToLocal(hit.point)).y += 0.012;
      pin.quaternion.setFromUnitVectors(up, hit.face.normal.multiplyScalar(Math.sign(hit.face.normal.y)));
      ring(pin, 0.062, 0.008, brass, 0, 0, 0);
      ring(pin, 0.051, 0.004, iron, 0, 0, 0);
      cable(pin, [V(-0.062, 0, -0.04), V(0, 0.016, 0), V(0.061, -0.012, 0.043)], 0.005, brass);
      for (let i = 0; i < 9; i++)
        object(
          pin,
          new T.SphereGeometry(0.006, 12, 8),
          brass,
          0.061 * sin((τ * i) / 9),
          0.009,
          0.061 * cos((τ * i) / 9),
        );
    }
    return ({ t }) => {
      for (let i = 0; i < p.count; i++)
        p.setY(i, heights[i] + buff[i] * 0.014 * (sin(t * 3 + p.getX(i) * 8) + 0.6 * sin(4 * t + p.getZ(i) * 10)));
      p.data.needsUpdate = true;
    };
  }
  function cup({ scene, set, m }) {
    let glass = new T.Group();
    glass.name = 'tomb-chalice';
    scene.add(glass);
    set.props.cup.visible = false;
    if (!fitting(glass, m.kit.tableware.getObjectByName('cup'), 0, 0, 0, 0.179, 0.259, 0.179)) {
      set.props.cup.visible = true;
      glass.removeFromParent();
      return null;
    }
    glass.traverse((b) => {
      if (b.isMesh) {
        b.material = own(b.material.clone());
        b.material.metalness = 0.46;
        b.material.roughness = 0.38;
        b.receiveShadow = b.castShadow = true;
      }
    });
    const red = object(
      glass,
      new T.CylinderGeometry(0.074, 0.068, 0.014, 48),
      mat(0x48080f, 0.15, 0.11),
      0,
      0.227,
      0,
    );
    const lid = scene.children.find((c) => c.userData.model === 'body_ashlar' && abs(c.position.y - 0.98) < 0.001);
    const stone = new T.Box3().setFromObject(lid, true).max.y;
    return (ctx) => {
      const { u, t, cast, cue } = ctx,
        down = cue.line < 6 ? 0 : cue.line === 6 ? u : 1;
      const step = e(down, 0.015, 0.535),
        lean = e(down, 0.23, 0.67),
        settle = e(down, 0.235, 0.728),
        away = e(down, 0.764, 0.997);
      const man = cast.Varen,
        b = man.performanceRig.b;
      man.position.z -= 0.667 * step - 0.049 * away;
      man.position.x += 0.067 * step;
      man.rotation.y -= 1.63 * step - 0.157 * away;
      for (let [j, d] of [
        [4, 1],
        [8, -1],
      ]) {
        b[j].rotation.x += d * 0.33 * sin(step * τ);
        b[j + 1].rotation.x += 0.35 * max(0, d * sin(step * τ));
      }
      man.position.y += 0.026 * sin(step * τ) ** 2;
      man.updateMatrixWorld(true);
      const stem = V(
        0.56 + 0.05 * step + 0.035 * sin(PI * settle),
        1.284 + 0.006 * sin(t * 1.7) + 0.038 * sin(PI * step),
        -0.264 - 0.675 * step,
      );
      const goal = V(0.614, stone + 0.095, -1.181);
      stem.lerp(goal, settle);
      const retreat = e(down, 0.757, 0.91);
      stem.add(V(0.022 * retreat, 0.038 * sin(PI * retreat), 0.318 * retreat));
      const contact = grab(ctx, 'Varen', -1, stem, 1 - e(down, 0.87, 1), 1.14 * (1 - e(down, 0.718, 0.839)));
      glass.position.copy(contact).lerp(goal, e(down, 0.629, 0.719)).y -= 0.095;
      glass.rotation.y = 0.4 + 0.25 * step;
      glass.rotation.z = 0.041 * sin(PI * step) + 0.013 * sin(t * 2) * (1 - lean);
      red.rotation.z = -glass.rotation.z;
    };
  }
  function crown({ set }) {
    const c = set.props.crown;
    c.clear();
    const { crown: batch, candle } = regalia(true, { accentsOnly: true });
    for (const g of Object.values(candle)) g.dispose();
    for (let [id, g] of Object.entries(batch)) {
      const m = mat(...finishes[id]);
      m.metalness *= 0.83;
      const a = object(c, g, m, 0, -0.024, 0);
      a.scale.set(0.946, 0.904, 0.946);
    }
    return (ctx) => {
      const placement = ctx.cue.line ? 1 : e(ctx.u, 0, 0.215);
      ctx.actors.headwear('Teodor', c, 0.139 * (1 - placement));
      if (ctx.cue.line !== 0) return;
      const { u, cast } = ctx,
        ilse = cast.Ilse,
        draw = e(u, 0.227, 0.347),
        step = e(u, 0.275, 0.46),
        weight = 1 - e(u, 0.355, 0.458);
      const stretch = 1 - e(u, 0.002, 0.215);
      c.position.y -= 0.022 * stretch;
      ilse.position.set(
        1.118 + 0.182 * step - 0.016 * stretch,
        0.029 * (1 - step) + 0.052 * stretch,
        -0.309 + 0.179 * step + 0.016 * stretch,
      );
      ilse.rotation.y = -0.812;
      ilse.updateMatrixWorld(true);
      for (const s of [-1, 1]) {
        const target = c.position
          .clone()
          .add(V(0.101 * s + 0.017 + 0.042 * draw, -0.001 + 0.085 * draw, 0.103 * s - 0.018 - 0.093 * draw));
        const retrieve = e(u, 0.246, 0.353);
        target.lerp(s > 0 ? V(1.151, 1.265, 0.034) : V(1.066, 1.26, -0.366), retrieve);
        grab(ctx, 'Ilse', s, target, weight, 0.5);
        const hand = cast.Ilse.performanceRig.b[s > 0 ? 11 : 10];
        hand.rotation.z += s * 0.31 * retrieve * weight;
      }
    };
  }
  function garnish(bowl, height) {
    for (let i = 0; i < 18; i++) {
      let a = i * 2.399,
        d = 0.088 * Math.sqrt(i / 18);
      const o = object(
        bowl,
        new T.IcosahedronGeometry(0.009 + (i % 4) * 0.002, 1),
        mat([0xe89329, 0x4e7026, 0xe6bd77][i % 3]),
        sin(a) * d,
        height,
        cos(a) * d,
      );
      o.scale.set(1, 0.4, 0.68);
      o.rotation.y = a;
    }

    return true;
  }
  function bowl({ scene, m, set }) {
    const bowl = new T.Group();
    bowl.name = 'first-bowl';
    scene.add(bowl);
    if (!fitting(bowl, m.props.bowl, 0, -0.056, 0, 0.253, 0.113, 0.253)) {
      bowl.removeFromParent();
      return null;
    }
    object(bowl, new T.CylinderGeometry(0.105, 0.094, 0.009, 50), mat(0x975a24, 0.23), 0, 0.028, 0);
    garnish(bowl, 0.032);
    return (ctx) => {
      const { u, t, cue } = ctx;
      bowl.visible = cue.line === 2;
      if (!bowl.visible) return;
      set.props.supper.visible = false;
      const near = e(u, 0.03, 0.56),
        pass = e(u, 0.63, 0.96),
        reach = e(u, 0.19, 0.55),
        release = e(u, 0.665, 0.947);
      ctx.cast.Mary.position.x += 0.079 * near;
      ctx.cast.Brannoc.position.x -= 0.044 * near * (1 - release);
      const pos = V(
        0.697 - 0.207 * near - 0.111 * pass,
        1.077 - 0.128 * near - 0.068 * pass + 0.019 * sin(PI * near),
        0.713 + 0.016 * near + 0.005 * sin(2 * t),
      );
      const hand = pos.clone().add(V(0.094, -0.034, 0.012));
      const recv = pos.clone().add(V(-0.084, -0.034, -0.018));
      const help = pos.clone().add(V(-0.033, -0.025, 0.079));
      const back = grab(ctx, 'Brannoc', -1, hand, 1 - release, 0.5);
      const a = grab(ctx, 'Mary', 1, recv, reach, 0.53);
      grab(ctx, 'Mary', -1, help, e(u, 0.247, 0.583), 0.51);
      bowl.position
        .copy(pos)
        .addScaledVector(back.clone().sub(hand), 1 - e(u, 0.49, 0.64))
        .addScaledVector(a.clone().sub(recv), e(u, 0.49, 0.64));
      bowl.rotation.z = 0.048 * sin(τ * near) + 0.027 * sin(PI * pass);
    };
  }
  function cords({ scene, set }) {
    const yarn = surface('rope', 0xffe0ae);
    yarn.normalScale.setScalar(0.33);
    yarn.roughness = 0.88;
    const both = [];
    for (let [name, s, stub] of [
      ['Varen', 1, 'left'],
      ['Teodor', -1, 'right'],
    ]) {
      set.props[stub].visible = false;
      const at = V(-s * 0.46, 3.18, 0.103);
      const draw = braid(scene, yarn, own),
        knot = new T.Group();
      scene.add(knot);
      const guide = object(scene, new T.CylinderGeometry(0.048, 0.048, 0.817, 32), iron, at.x, 3.307, -0.291);
      guide.rotation.x = PI / 2;
      const R = ring(scene, 0.077, 0.016, brass, at.x, 3.22, 0.102);
      R.rotation.x = 0;
      for (let j of [-0.08, 0, 0.08]) ring(scene, 0.054, 0.009, iron, at.x, 3.307, 0.01 + j).rotation.x = 0;
      for (let a of [-1, 1]) {
        let q = ring(knot, 0.026, 0.011, yarn, 0, a * 0.012, 0);
        q.rotation.z = a * 0.41;
      }
      tie(knot, 0, 0.058, 0, 0.021, 6, 0.003, silk);
      tie(knot, 0, -0.042, 0, 0.021, 4, 0.003, leather);
      both.push({ at, draw, knot, s, name });
    }
    return (ctx) => {
      const { cue, t, actors } = ctx;
      const k = cue.line >= 7 ? 'pull' : 'reach',
        u = cue.line === 5 || cue.line === 7 ? ctx.u : cue.line < 5 ? 0 : 1;
      const pull = k === 'pull' ? e(e(u, 0, 1), 0.14, 0.81) : 0,
        lag = k === 'pull' ? e(e(u, 0, 1), 0.2, 0.915) : 0;
      for (let { name, s, at, draw, knot } of both) {
        const reach = k === 'pull' || s < 0 ? 1 : e(u, 0.08, 0.92);
        const bb = ctx.cast[name].performanceRig.b;
        bb[0].rotation.x += 0.175 * pull;
        bb[1].rotation.x -= 0.107 * pull;
        const grip = V(
          -s * (0.29 + 0.054 * pull),
          1.83 - 0.708 * pull + 0.055 * set.props.gong.rotation.z,
          0.144 - 0.022 * pull,
        );
        grab(ctx, name, s, grip, reach, 1.11);
        const wrist = actors.palm(name, s),
          hand = grip.clone().lerp(wrist, e(reach, 0.65, 1));
        const second = hand.clone().add(V(-0.008 * s, -0.153, 0.013));
        const engage = k === 'pull' ? 1 : e(u, 0.52, 0.972);
        const palm2 = grab(ctx, name, -s, second, engage, 1.04);
        second.lerp(palm2, e(engage, 0.93, 1));
        adjustHands(ctx.cast, name, s, reach * 1.11);
        let slack = (1 - e(pull, 0.0, 0.42)) * (0.113 + 0.037 * sin(t * 2.1 + s)),
          swing = 0.269 * (pull - lag) + 0.025 * sin(t * 3.9 + s);
        const mid = at
          .clone()
          .lerp(hand, 0.52)
          .add(V(s * slack * 0.4, -slack * 0.36, slack));
        const end = second
          .clone()
          .add(V(-s * swing, -0.521 + 0.074 * abs(swing), 0.031 + 0.035 * cos(3 * t) + swing * 0.7));
        knot.position.copy(end);
        knot.rotation.z = -s * swing * 1.6;
        draw(
          [
            at,
            mid,
            hand.clone().add(V(-s * 0.013, 0.14, 0.005)),
            hand,
            second,
            second
              .clone()
              .lerp(end, 0.57)
              .add(V(-s * swing * 0.5, 0, swing * 0.44)),
            end,
            end.clone().add(V(-s * swing * 0.19, -0.088, 0.005)),
          ],
          hand,
        );
      }
    };
  }

  // Other bells travel with their cart or hang at rest. A touched rope changes
  // shape without moving its attachment to the crossbar.
  function bellLines({ set }, shot) {
    const cord = surface('rope', 0xefbe8b);
    const lines = [set.props.left, set.props.right].map((stub, i) => {
      stub.visible = false;
      const parent = stub.parent,
        anchor = stub.userData.hang.clone(),
        start = anchor.clone();
      start.y += stub.scale.y * 0.5;
      const draw = braid(parent, cord, own),
        knot = new T.Group();
      parent.add(knot);
      tie(knot, 0, 0.06, 0, 0.023, 6, 0.005, silk);
      ring(knot, 0.022, 0.013, cord, 0, 0.023, 0);
      return ({ cast, actors, t, cue, u }) => {
        const hand = anchor.clone();
        const grip =
          i === 1 && cast.Teodor
            ? shot === 'ropes'
              ? 1
              : shot === 'ash'
                ? cue.line === 4
                  ? e(e(u, 0, 1), 0.11, 0.79)
                  : cue.line > 4
                    ? 1
                    : 0
                : 0
            : 0;
        if (grip) {
          hand.lerp(actors.palm('Teodor', -1), grip);
          adjustHands(cast, 'Teodor', -1, grip * 1.08);
        }
        const end = hand.clone();
        end.y = max(0.29, hand.y - 0.96);
        end.x += 0.032 * sin(t * 2 + i) + 0.055 * grip;
        end.z += 0.027 * cos(t * 2.4 + i);
        knot.position.copy(end);
        draw(
          [
            start,
            start
              .clone()
              .lerp(hand, 0.56)
              .add(V(0, 0, 0.044 * (1 - grip))),
            hand,
            end,
          ],
          hand,
        );
      };
    });
    return (ctx) => lines.forEach((run) => run(ctx));
  }
  return {
    build: { markers, cottage, fallen, cup, cords, crown, bowl, bellLines, garnish },
    pose(ctx) {
      this.tools?.(ctx);
      this.cloak?.(ctx);
      this.cup?.(ctx);
      this.crown?.(ctx);
      this.bowl?.(ctx);
      this.ropes?.(ctx);
    },
  };
}
