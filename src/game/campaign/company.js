import * as T from 'three';
import { detach, fitHead, fitPrince } from './flow.js';
import { dressFigure } from './costume.js';
import { mantle } from './mantle.js';
import { speechPose } from './speech.js';
import { fitFace } from './face.js';
import { idle, perform } from './acting.js';

// Hero scale, with a measured lip line for the small jaw blend. None of
// these modifications are applied to the battle rigs or map miniatures.
const roles = {
  Mary:['goodwife',1.22,.89], Fenn:['villager',1.68,.88], Wenna:['goodwife',1.72,.89], Ungar:['orc',2.16,.84], Kael:['orc',1.85,.84], Lene:['goodwife',1.68,.89], Osk:['villager',1.74,.88],
  Maela: ['goodwife', 1.78, 0.86], Lieutenant: ['footman', 1.84, 0.879],

  Aldwyn: ['axeman', 1.91, 0.891],
  Teodor: ['archer', 1.81, 0.887],
  Varen: ['ladder', 1.88, 0.892],
  Brannoc: ['captain', 1.88, 0.851],
  Ilse: ['goodwife', 1.71, 0.891],
  Guard: ['footman', 1.82, 0.876],
  Sentry: ['guard', 1.93, 0.887],
  Mardek: ['guard', 1.93, 0.887],
  Hedda: ['goodwife', 1.7, 0.891],
  Tam: ['villager', 1.76, 0.881],
};
// Measured from the four full, unit-height supporting models, before posing.
// The archival guard and the helmeted sentry have different eye lines.
const supporting = {
  Hedda: { left: -0.0177, right: 0.0193, eyes: 0.9291, lip: 0.8959, mouthX: 0.0008, halfMouth: 0.0165 },
  Tam: { left: -0.0146, right: 0.0187, eyes: 0.9328, lip: 0.8974, mouthX: 0.0031, halfMouth: 0.0141 },
  Guard: { left: -0.0154, right: 0.0181, eyes: 0.9264, lip: 0.8919, mouthX: 0.0016, halfMouth: 0.0151 },
  Sentry: { left: -0.0193, right: 0.0138, eyes: 0.9066, lip: 0.8716, mouthX: -0.0002, halfMouth: 0.0162 },
};
const parent = [-1, 0, 0, 2, -1, 4, 0, 6, -1, 8, 3, 7, 10, 11];
const point = (m) => new T.Vector3().setFromMatrixPosition(new T.Matrix4().fromArray(m).invert());
const { sin, cos } = Math;
function costume(source, name, lip, measured) {
  const marks = measured ?? source.userData;
  const mouth = marks.lip ?? lip;
  const tailored = !!measured || !!marks.role;
  const geometry = source.geometry.clone();
  const { position: p, normal, _bones, _blend } = geometry.attributes;
  // Battle LODs duplicate vertices at UV seams. In a close-up their split
  // normals draw a line down the nose and chin. Share just the lighting,
  // keeping the texture islands, jaw weights and hard helmet rims intact.
  if (!tailored && ['Aldwyn', 'Varen', 'Teodor', 'Ilse', 'Hedda', 'Tam'].includes(name)) {
    const face = new Map();
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < mouth - 0.058 || p.getZ(i) < 0.009 || Math.abs(p.getX(i)) > 0.055) continue;
      const key = [p.getX(i), p.getY(i), p.getZ(i)].join(',');
      if (!face.has(key)) face.set(key, []);
      face.get(key).push(i);
    }
    const n = new T.Vector3(),
      sum = new T.Vector3();
    for (const group of face.values()) {
      if (group.length < 2) continue;
      sum.setScalar(0);
      for (const i of group) sum.add(n.fromBufferAttribute(normal, i));
      if (sum.length() < group.length * 0.48) continue;
      sum.normalize();
      for (const i of group) normal.setXYZ(i, sum.x, sum.y, sum.z);
    }
  }
  geometry.setAttribute('skinIndex', _bones);
  geometry.setAttribute('skinWeight', _blend);
  const jaw = new Float32Array(p.count * 3);
  const falloff = (x) => T.MathUtils.smoothstep(x, 0, 1);
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i) - (marks.mouthX ?? 0)),
      y = p.getY(i) - mouth - (marks.slope ?? 0) * (p.getX(i) - (marks.mouthX ?? 0)),
      z = p.getZ(i);
    const weight =
      falloff((0.042 - x) / 0.028) * falloff((z - 0.003) / 0.035) * falloff((0.008 - y) / 0.014) * falloff((y + 0.06) / 0.042);
    jaw[i * 3 + 1] = -0.0065 * weight;
    jaw[i * 3 + 2] = -0.002 * weight;
  }
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = [new T.BufferAttribute(jaw, 3)];
  const material = source.material.clone();
  const costumeColors = {Mary:0xd89da5,Fenn:0xadbfce,Wenna:0x97b4ab,Ungar:0xe7bd87,Kael:0xa8c8ca,Lene:0xb59586,Osk:0xa3afcc};
  if (!tailored && costumeColors[name]) material.color.setHex(costumeColors[name]);
  material.roughness = 0.76;
  const expression = tailored ? fitFace(material, marks) : null;
  // Maela rides for the king. Only the red cloth of the horse archer turns green, not her skin.
  if (name === 'Maela') {
    material.customProgramCacheKey = () => name;
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 cloth=sampledDiffuseColor.rgb;
        float dyed=smoothstep(3.6,5.,cloth.r/max(.002,cloth.g))*(1.-smoothstep(.26,.36,cloth.r));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.78,.6)*diffuseColor.r,dyed);`,
      );
    };
  }
  // Age Aldwyn's hair and give Ilse a blue mantle. Work in bind space so
  // these details stay on the same parts as the actors turn.
  if (!tailored && (name === 'Aldwyn' || name === 'Ilse')) {
    material.customProgramCacheKey = () => name;
    material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 rest;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nrest=position;');
      shader.fragmentShader =
        'varying vec3 rest;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          '#include <map_fragment>\n' +
            (name === 'Aldwyn'
              ? `
        vec3 c=diffuseColor.rgb;
        float hair=max(smoothstep(.947,.974,rest.y),(1.-smoothstep(.883,.904,rest.y))*smoothstep(.79,.86,rest.y));
        hair=max(hair,smoothstep(.042,.049,abs(rest.x))*smoothstep(.88,.92,rest.y));
        float mask=(1.-smoothstep(.055,.092,abs(rest.x)))*(1.-smoothstep(.19,.32,c.r));
        diffuseColor.rgb=mix(c,vec3(.92,.86,.75)*pow(max(c.r,.006),.49),hair*mask*.89);
      `
              : `
        vec3 c=diffuseColor.rgb;
        if((rest.y<.797 || rest.y>.928 || rest.z<-.002) && c.b>c.r*.45)
        diffuseColor.rgb=mix(c,vec3(.22,.49,.84)*c.g,.9);
      `),
        );
    };
  }
  const mesh = new T.SkinnedMesh(geometry, material);
  const joints = source.userData.inverseBind.map(point);
  const bones = joints.map(() => new T.Bone());
  bones.forEach((bone, i) => {
    const above = parent[i];
    (above < 0 ? mesh : bones[above]).add(bone);
    bone.position.copy(joints[i]);
    if (above >= 0) bone.position.sub(joints[above]);
  });
  mesh.bind(new T.Skeleton(bones));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const root = new T.Group();
  root.add(mesh);
  const trim = [];
  function circlet(y, radius, z, peaks) {
    const gold = new T.MeshStandardMaterial({ color: 0xeab454, metalness: 0.5, roughness: 0.32 });
    const jewel = new T.MeshStandardMaterial({ color: 0x148080, metalness: 0.28, roughness: 0.25 });
    const mount = (geom, m, x, dy, dz) => {
      const obj = new T.Mesh(geom, m);
      obj.position.set(x, y + dy, z + dz).sub(joints[1]);
      bones[1].add(obj);
      trim.push(obj);
      return obj;
    };
    const band = new T.CylinderGeometry(radius, radius * 0.99, 0.018, 40, 1, true);
    gold.side = T.DoubleSide;
    mount(band, gold, 0, 0, 0);
    for (const dy of [-0.009, 0.009]) mount(new T.TorusGeometry(radius, 0.0026, 6, 40), gold, 0, dy, 0).rotation.x = Math.PI / 2;
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5;
      const x = radius * sin(a),
        z = radius * cos(a);
      if (peaks) mount(new T.CylinderGeometry(0.001, 0.012, i % 2 ? 0.027 : 0.037, 5), gold, x, 0.018, z);
      mount(new T.OctahedronGeometry(i % 2 ? 0.004 : 0.007), i % 2 ? gold : jewel, x, 0, z);
    }
  }
  if (!tailored && name === 'Aldwyn') circlet(0.962, 0.057, 0.02, true);
  if (!tailored && name === 'Ilse') circlet(0.962, 0.061, -0.003, false);
  const ao = new T.Mesh(
    new T.PlaneGeometry(0.57, 0.33),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -2,
      vertexShader: 'varying vec2 xy;void main(){xy=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 xy;void main(){gl_FragColor=vec4(.052,.031,.015,.64*(1.-smoothstep(.08,1.,length(xy))));}',
    }),
  );
  ao.position.y = 0.012;
  ao.rotation.x = -Math.PI / 2;
  root.add(ao);
  trim.push(ao);
  // The guard starts with arms almost horizontal, the princes in a loose A.
  // Measure each bind angle before layering gestures or walking.
  const rest = joints.map((p, i) => {
    const towards = joints[i + 1];
    return towards ? Math.atan2(towards.x - p.x, p.y - towards.y) : 0;
  });
  return {
    root,
    expression,
    mesh,
    bones,
    rest,
    home: bones.map((bone) => bone.position.clone()),
    dispose() {
      mesh.skeleton.dispose();
      geometry.dispose();
      material.dispose();
      for (const t of trim) {
        t.geometry.dispose();
        t.material.dispose();
      }
    },
  };
}

export function company(models, detail = {}, wardrobe = {}) {
  const cast = new Map();
  const strands = [];
  function place(name, x, z, yaw, t, action = {}) {
    const [model, height, lip] = roles[name];
    if (!cast.has(name)) {
      const source = detail[name] || models[name] || models[model] || models.villager;
      const actor = costume(source, name, lip, detail[name] ? supporting[name] : null);
      if (detail[name]) {
        const { mesh, bones } = actor;
        if (name === 'Teodor' && mesh.geometry.attributes.position.count === 82057) {
          actor.locks = fitPrince(mesh, bones[1], wardrobe.locks, strands);
          actor.cloak = mantle(actor, wardrobe.wool);
        } else actor.locks = fitHead(mesh, bones[1], wardrobe[name], strands, name);
      }
      actor.role = name;
      cast.set(name, actor);
    }
    const { root, mesh, bones: b, rest, expression, home } = cast.get(name);
    root.performanceRig ??= { b, mesh, expression, name };
    root.userData.eyeHeight = (detail[name] || models[name])?.userData.eyes ?? (detail[name] && supporting[name]?.eyes);
    root.visible = true;
    root.position.set(x, 0, z);
    root.rotation.y = yaw;
    root.scale.setScalar(height);
    const { talk = false, look = 0, down = 0, mouth = 0, lean = 0 } = action;
    // A directed line brings its own gestures, nod and stride.
    const act = perform(name, { ...action, height }, t),
      a = act ?? idle;
    const gesture = act ? 0 : (action.gesture ?? 0),
      walk = a.gait ? 0 : (action.walk ?? 0);
    const actor = cast.get(name);
    actor.stride = action.stride ?? Math.abs(walk);
    const phase = name.charCodeAt(1) * 1.28;
    const breath = sin(t * 2.28 * (0.7 + 0.3 * a.breath) + phase) * (0.5 + 0.5 * a.breath);
    const nod = act ? a.nod : talk ? 0.047 * sin(t * 4.2) + 0.026 * sin(t * 6.7) : 0.013 * sin(t * 2.37 + phase);
    for (const i of [0, 2, 6]) b[i].position.copy(home[i]);
    b[0].rotation.set(
      0.014 * breath + 0.036 * gesture + lean + a.lean,
      0.017 * sin(t + phase) + gesture * 0.085 + (name === 'Aldwyn' && expression ? 0.3 * look : 0) + a.twist,
      0.012 * sin(t * 1.36 + phase) + a.bend,
    );
    b[1].rotation.set(
      down + nod - 0.012 * breath + a.pitch,
      look * (name === 'Aldwyn' && expression ? 0.7 : 1) + 0.031 * cos(1.32 * t + phase) + a.yaw - a.twist,
      -0.025 * cos(t + phase) + gesture * 0.045 + a.roll - a.bend,
    );
    const pose = talk && !action.calm && action.cue ? speechPose(action.cue, action.elapsed) : null;
    mesh.morphTargetInfluences[0] = talk && !action.calm ? (pose?.[0] ?? mouth) : 0;
    if (expression) {
      // Pausing freezes the same clock as the jaw. Keep still frames open-eyed.
      const cycle = (t + phase) % 3.89;
      const blink = action.calm ? 0 : 1 - T.MathUtils.smoothstep(Math.abs(cycle - 1.8), 0.013, 0.11);
      const glance = action.calm ? 0 : 0.043 * Math.tanh(5 * sin(t * 1.4 + phase));
      expression.set(look * 0.4 + (act ? a.gazeX : glance), act ? a.lid : blink, mesh.morphTargetInfluences[0]);
      expression.articulation.set(pose?.[1] ?? 0, pose?.[2] ?? 0, pose?.[3] ?? 0.34, pose?.[4] ?? 0);
      expression.brow.value = act ? a.brow : gesture * 0.75 + nod * 2.5 - 0.38 * down;
      expression.mood.set(a.inner, a.squint, a.smile, a.gazeY);
    }
    for (const side of [-1, 1]) {
      const arm = side < 0 ? 2 : 6,
        leg = arm + 2;
      const sweep = gesture * (side < 0 ? 1 : 0.24);
      const step = walk * side;
      // A tense walker keeps the arms close. The elbow gives on the way forward.
      const pace = a.gait ? side * sin(a.gait.phase - 0.35) * a.swing * (0.34 - 0.2 * a.fist) : 0;
      const shiver = a.tremor * (sin(t * 23 + side) * 0.6 + sin(t * 31.7 + phase) * 0.4) * (0.6 + 0.4 * sin(t * 2.9 + side));
      // Rounded shoulders come up and forward, and rise a little on each breath.
      b[arm].position.y += 0.011 * a.shrug + 0.0025 * breath * a.breath;
      b[arm].position.z += 0.012 * a.hunch;
      b[arm].position.x -= side * 0.004 * a.hunch;
      b[arm].rotation.set(
        0.08 - sweep * 0.55 + step * 0.29 + pace - 0.1 * a.hunch,
        side * (0.034 + 0.25 * a.hunch),
        -rest[arm] + side * (0.139 + 0.16 * sweep + 0.018 * breath + 0.05 * a.shrug),
      );
      b[arm + 1].rotation.set(
        -0.13 - sweep * 0.87 - 0.3 * a.fist - Math.max(0, -pace) * 0.9 - 0.02 * shiver,
        side * 0.14,
        -side * (0.15 + sweep * 0.34),
      );
      const hand = side < 0 ? 10 : 11;
      b[hand].rotation.set((action.tremble ?? 0) + 0.07 * shiver, 0, side * 0.04 * sweep);
      b[hand + 2].rotation.set(0, 0, -side * (0.11 + 0.12 * sweep + 0.95 * a.fist + 0.08 * shiver));
      b[leg].rotation.set(-step * 0.46, 0, 0);
      b[leg + 1].rotation.x = Math.max(0, -step) * 0.42;
      if (a.gait) {
        const stride = a.gait.legs[side < 0 ? 0 : 1];
        b[leg].rotation.x = stride.thigh;
        b[leg + 1].rotation.x = stride.knee;
        mesh.position.y = a.gait.drop;
      } else if (action.stride) {
        // Follow the distance travelled by the leader. Bend the knee
        // on the forward swing, keeping the support leg nearly straight.
        const swing = Math.max(0, side * cos(action.stepPhase));
        const flex = action.stride * 0.57 * swing * swing;
        b[leg].rotation.x = -step * 0.386 - flex * 0.53;
        b[leg + 1].rotation.x = flex;
        mesh.position.y = action.stride * (0.008 - 0.021 * walk * walk);
      } else mesh.position.y = 0;
      // The hips move over the standing foot and both feet stay where they are.
      const sit = action.sit ?? 0;
      b[leg].rotation.x -= sit * 1.32;
      b[leg].rotation.z = a.shift / 0.49 + side * (action.saddle ?? 0);
      b[leg + 1].rotation.x += sit * 1.4 + (action.kneel ?? 0) * 1.52;
    }
    mesh.position.x = a.shift;
    for (const move of a.arms) {
      const point = new T.Vector3(...move.at).sub(b[0].position).applyQuaternion(b[0].quaternion.clone().invert());
      bend(b, move.side, point, move.weight, move.palm);
      b[(move.side > 0 ? 11 : 10) + 2].rotation.z -= move.side * move.curl;
    }
    return root;
  }
  // Bring the palm to the stem, solving the elbow on a downward pole.
  // The forearm eases out of the constraint only after the cup lands.
  function palm(name, side) {
    const { bones: b } = cast.get(name);
    const hand = side > 0 ? 11 : 10;
    return b[hand].localToWorld(b[hand + 2].position.clone().multiplyScalar(0.55));
  }
  // point is in the chest bone's space. palm turns the wrist: 1 up, -1 down.
  function bend(b, side, point, weight, palm = 0) {
    const armIndex = side > 0 ? 6 : 2,
      hand = side > 0 ? 11 : 10;
    const start = b[armIndex].position.clone();
    const wrist = b[hand].position.clone().addScaledVector(b[hand + 2].position, 0.55);
    const a = b[armIndex + 1].position.length(),
      d = wrist.length();
    const axis = point.sub(start);
    const length = T.MathUtils.clamp(axis.length(), Math.abs(a - d) + 0.0001, a + d - 0.0001);
    axis.normalize();
    const pole = new T.Vector3(side * 0.75, -1, -0.42);
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    const h = (a * a - d * d + length * length) / (2 * length);
    const elbow = axis
      .clone()
      .multiplyScalar(h)
      .addScaledVector(pole, Math.sqrt(Math.max(0, a * a - h * h)));
    const arm = new T.Quaternion().setFromUnitVectors(b[armIndex + 1].position.clone().normalize(), elbow.clone().normalize());
    const aim = axis.multiplyScalar(length).sub(elbow).normalize().applyQuaternion(arm.clone().invert());
    const fore = new T.Quaternion().setFromUnitVectors(wrist.normalize(), aim);
    b[armIndex].quaternion.slerp(arm, weight);
    b[armIndex + 1].quaternion.slerp(fore, weight);
    if (palm) {
      const turn = new T.Quaternion().setFromAxisAngle(b[hand].position.clone().normalize(), -side * palm * 0.55);
      b[armIndex + 1].quaternion.multiply(turn);
      b[hand].quaternion.multiply(turn.setFromAxisAngle(b[hand + 2].position.clone().normalize(), -side * palm * 0.8));
    }
  }
  function grasp(name, grip, weight, side = 1) {
    if (weight <= 0) return;
    const { bones: b } = cast.get(name);
    const hand = side > 0 ? 11 : 10;
    bend(b, side, b[0].worldToLocal(grip.clone()), weight);
    b[hand + 2].rotation.z -= side * 0.78 * weight;
    b[hand].rotation.y = side * 0.16 * weight;
  }
  return {
    place,
    grasp,
    palm,
    headwear(name, object, offset) {
      const { bones, mesh } = cast.get(name);
      const skull = bones[1];
      const mount = new T.Vector3(0, 0.969, 0.006).applyMatrix4(mesh.skeleton.boneInverses[1]);
      object.position.copy(skull.localToWorld(mount));
      skull.getWorldQuaternion(object.quaternion);
      object.position.y += offset;
    },
    // Posing and the hand constraints must finish before sampling the skin.
    refreshLocks(wind) {
      // Refit the strands after rain changes the spine and head pose.
      for (const actor of cast.values()) if (actor.root.visible) actor.locks?.(wind, actor.stride);
    },
    dress(wind, strength, wet = false, shot = '') {
      for (const actor of cast.values()) if (actor.root.visible) {
        if (!actor.weave && wardrobe.dry && wardrobe.wool && actor.bones.length >= 12) {
          actor.weave = dressFigure(actor.role, actor.root.performanceRig, wardrobe, actor.panels);
        }
        if (actor.weave) actor.weave(wind, actor.root, strength, wet, shot, actor.stride);
        else actor.cloak?.(wind, actor.stride, strength);
        actor.locks?.(wind, actor.stride);
      }
    },
    hide() {
      for (const actor of cast.values()) actor.root.visible = false;
    },
    dispose() {
      detach(strands);
      for (const actor of cast.values()) {
        actor.root.removeFromParent();
        actor.weave?.dispose();
        actor.dispose();
      }
    },
  };
}
