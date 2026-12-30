import { perform } from './facialActing.js';
import { distantFlags } from './standards.js';
import { roadCompany } from './roadCompany.js';
import { leadHorse } from './horse.js';
import * as T from 'three';
import { company } from './company.js';
import { ford } from './land.js';

const ease = (x, a = 0, b = 1) => T.MathUtils.smoothstep(x, a, b);
const { sin, cos, PI } = Math;
const indoor = new Set(['feast', 'brothers', 'wine', 'throne']);
const close = new Set(['1b2-1', '1b3-0', '1b4-1', '3e2-1', '1b8-2', '2b1-1', '3b2-0', '4b1-2']);
const chambers = {
  feast: [[0, -0.92, 0], 1],
  wine: [[0, -0.92, 0], 1],
  throne: [[0, -0.92, 0], 1],
  court: [[0, -0.92, 0], 1],
  square: [[0, 3.17, 19.13], 0.49],
  gate: [[-5, 3.1, 22.49], 0.509],
  mill: [[-20.36, 2.361, 15.07], 0.455],
  fields: [[-31, 1.15, 9.38], 0.505],
  ford: [[-36.46, 0, ford(-35) + 5.94], 0.49],
  bank: [[-33.15, 0, ford(-35) - 6.53], 0.49],
};
// Directors use metres relative to the conversational pair. X is the
// eye-line. Stay on the positive Z side, including the over-shoulders.
export function director(models, map, hall, detail = {}) {
  const stage = new T.Group();
  const flags = distantFlags(map.scene, map.weather?.assets);
  let troupe, location, horse;
  // A late decode may be used at the next change of set, never halfway
  // through a conversation. Extras do not replace their map miniatures.
  function wrap() {
    horse?.dispose();
    horse = undefined;
    troupe?.dispose();
    troupe = location = undefined;
  }
  const subject = new T.Vector3(),
    focus = new T.Vector3(),
    eye = new T.Vector3();
  // Pin warm light to the gates and keep. These share one material and
  // are visible only in the night establishing shot.
  const lights = new T.Group();
  const texture = document.createElement('canvas');
  texture.width = texture.height = 64;
  const ctx = texture.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, '#ffc9658c');
  gradient.addColorStop(0.1, '#ffb3595a');
  gradient.addColorStop(0.21, '#ff9e322e');
  gradient.addColorStop(0.49, '#ff711910');
  gradient.addColorStop(1, '#ff6a0000');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  // Keep a recognisable lit slit inside a much dimmer halo.
  ctx.fillStyle = '#ffe18d';
  ctx.fillRect(28, 20, 8, 24);
  ctx.fillStyle = '#fff4c2';
  ctx.fillRect(30, 22, 4, 19);
  const flame = new T.SpriteMaterial({
    map: new T.CanvasTexture(texture),
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    color: 0xffffff,
  });
  flame.color.setRGB(4.5, 2.2, 1.1);
  for (const sign of [-1, 1]) {
    for (const [x, y, z] of [
      [1.49, 4.55, 15.78],
      [2.02, 7.17, 15.07],
      [0.86, 8.26, 15.1],
      [7.95, 5.94, 22.1],
      [2.99, 5.44, 21.94],
      [4.06, 4.83, 21.72],
      [5.97, 4.83, 21.72],
      [5.09, 6.26, 21.77],
    ]) {
      const glow = new T.Sprite(flame);
      glow.position.set(x * sign, y, z);
      lights.add(glow);
    }
  }
  lights.visible = false;
  map.scene.add(lights);
  // Centre the existing sun map on the actors during dialogue. The atlas
  // normally reuses a single static shadow covering 108 metres.
  const sun = map.sun;
  const oblique = new T.DirectionalLight(0xffe8cb, 0.79);
  oblique.position.set(1, 1.1, 2);
  const daylight = sun && {
    origin: sun.position.clone(),
    target: sun.target.position.clone(),
    bias: sun.shadow.normalBias,
    extent: sun.shadow.camera.right,
  };
  let exterior;
  function light(room) {
    if (!sun || exterior === room) return;
    exterior = room;
    const target = room ? new T.Vector3(...chambers[room][0]) : daylight.target;
    sun.target.position.copy(target);
    sun.position.copy(daylight.origin).sub(daylight.target).add(target);
    const extent = room ? 9 : daylight.extent;
    Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = room ? 0.007 : daylight.bias;
    sun.shadow.autoUpdate = !!room;
    sun.shadow.needsUpdate = true;
    if (room) map.scene.add(oblique);
    else oblique.removeFromParent();
    map.groundDetail.value = room ? 1 : 0;
  }
  let later;
  let active = false;
  function clear() {
    flags.reset();
    later?.dispose(); later=undefined;
    if (!active) return;
    if (map.pursuit) map.pursuit.visible = true;
    map.weather?.cue('', 0);
    map.sets?.cue('', 0);
    light(null);
    lights.visible = false;
    stage.removeFromParent();
    wrap();
    active = false;
  }
  function film(camera, frame, calm, time) {
    if (Number.parseInt(frame.cue.id,10)>=6) {
      if (!later) {
        clear();
        later=roadCompany(map,models,detail);
      }
      return later.film(camera,frame,calm,time);
    }
    if(later) clear();
    const { cue, progress, time: elapsed } = frame;
    const { id, speaker, shot } = cue;
    const air = calm ? 0 : time;
    if (map.pursuit) map.pursuit.visible = false;
    map.weather?.cue(id, air);
    const handoff = id.startsWith('3e0-') && !!map.props?.stallion;
    map.sets?.cue(id, calm ? 0 : elapsed);
    const royal = id === '1b5-1' || shot === 'bell';
    const inside = (indoor.has(shot) && id !== '1b0-0') || royal;
    if (inside) hall.drape?.(map.weather?.assets, air);
    else flags.draw(air);
    let room;
    if (id === '1b0-0') room = !calm && progress > 0.51 ? 'square' : null;
    else if (royal) room = 'court';
    else if (inside) room = shot === 'brothers' ? 'feast' : shot;
    else if (handoff) room = 'fields';
    else if (cue.saying || !speaker || id === '1b5-0') room = null;
    else if (id.startsWith('1')) room = 'gate';
    else if (id.startsWith('2')) room = 'mill';
    else if (id.startsWith('3')) room = 'fields';
    else room = id.startsWith('4e') ? 'bank' : 'ford';
    light(!inside && room !== 'square' ? room : null);
    active = true;
    lights.visible = id === '1b0-0';
    if (lights.visible) {
      const size = room === 'square' ? 0.51 : 0.94;
      lights.children.forEach((node, i) => node.scale.setScalar(size * (1 + 0.031 * sin(time * 6 + i * 17))));
    }
    const setId = id.slice(0, 2) + room;
    if (setId !== location) {
      wrap();
      troupe = company(models, { ...detail }, map.weather?.assets);
      location = setId;
    }
    troupe.hide();
    if (!room && map.props) {
      const u = calm ? 0.48 : ease(progress);
      const wideView = (position, look, fov) => {
        camera.position.set(...position);
        focus.set(...look);
        camera.lookAt(focus);
        camera.fov = fov * (camera.aspect < 1 ? 1.34 : 1);
        camera.near = 0.04;
        camera.updateProjectionMatrix();
        return { scene: map.scene, approaching: map.sets?.lead, distance: camera.position.distanceTo(focus) };
      };
      if (id === '2b0-0' && map.props.mill)
        return wideView([-28.9 + 1.32 * u, 5.55 - 1.76 * u, 16.6 + u], [-21.88 - u, 2.49, 13.66 + u], 43);
      if (id === '5b0-0' && map.props.lesson)
        return wideView([-36.32 - 0.27 * u, 2.56 - 0.17 * u, 20.88 - 0.33 * u], [-36.5, 2.1, 19.96], 42);
      // The second abbey card looks down the wooded evacuation route.
      if (id === '5b0-1') {
        const y = map.hm.h(-34.5, 4.12) + 0.77;
        return wideView([-34.5 - 0.41 * u, y + 0.06 * u, 4.12 - 0.5 * u],
          [-39.5 - 0.24 * u, y + 0.6 + 0.06 * u, 5.92 - 0.32 * u], 52);
      }
      if (id === '5e0-0' && map.props.team)
        return wideView([-36.5 + 1.1 * u, 3.31 + 0.44 * u, 25.91], [-39.8 + (calm ? 0 : elapsed) * 0.372, 2.26, 21.75], 36);
      if (id === '4b0-0' && map.props.tent)
        return wideView([-38.67 + 0.69 * u, 5.13 - u, ford(-35) + 5.6], [-35.04, 1.22, ford(-35) - 2.8 * u], 43);
    }
    if (!room) {
      stage.removeFromParent();
      return null;
    }
    const scene = inside ? hall.scene : map.scene;
    if (stage.parent !== scene) scene.add(stage);
    const [base, scale] = chambers[room];
    stage.scale.setScalar(scale);
    stage.rotation.y = room === 'bank' ? PI : 0;
    stage.position.set(...base);
    if (room === 'ford' || room === 'gate' || room === 'fields' || room === 'bank') stage.position.y = map.hm.h(base[0], base[2]);
    if (inside) hall.stage(cue, calm ? 1.7 : elapsed);
    const u = calm ? 0.53 : ease(progress),
      t = calm ? 1.6 : elapsed;
    const accent = calm ? 0 : Math.pow(sin(PI * u), 2) * (0.77 + 0.23 * cos(t * 3.45));
    const cast = {};
    const add = (name, x, z, yaw, look, opts = {}) => {
      const talk = name === speaker;
      const actor = troupe.place(name, x, z, yaw, time, {
        talk,
        cue,
        elapsed,
        calm,
        look,
        mouth: calm ? 0 : frame.mouth,
        gesture: talk ? accent : 0,
        ...opts,
      });
      if (!inside && room !== 'mill') {
        const step = room === 'bank' ? -scale : scale;
        const ground = map.hm.h(base[0] + x * step, base[2] + z * step);
        actor.position.y = (ground - stage.position.y) / scale - 0.006;
      }
      cast[name] = actor;
      if (actor.parent !== stage) stage.add(actor);
    };
    const chamber = room === 'wine' || room === 'throne';
    const reaction = id === '1b1-1';
    const exit = id === '1b4-2';
    const pour = id === '1b2-0' || id === '3e2-2';
    let crossing;
    if (handoff) {
      horse ??= leadHorse(map.props, stage, map.weather?.assets.locks);
      crossing = horse.pose(frame, calm, add, troupe, air);
    } else if (room === 'square') {
      const step = elapsed - 4.8;
      add('Guard', -3.7 + step * 1.35, 0.06, PI * 0.5, -0.23, { walk: sin(step * 5.7), travel: 1 + elapsed * 1.35 });
      add('Hedda', 1.87 - step * 1.12, 0.77, -PI * 0.5, 0.05, { walk: sin(step * 5.5 + 0.4), travel: 1.3 + elapsed * 1.12 });
      add('Tam', 3.64 - step * 1.16, 0.74, -PI * 0.5, 0.39, { walk: sin(step * 5.7), travel: 1 + elapsed * 1.16 });
    } else if (room === 'feast') {
      add('Aldwyn', 0, -1.13, -0.05, id === '1b1-2' ? -0.66 : 0.4 * cos(PI * u), { down: id === '1b1-2' ? 0.08 : 0 });
      add('Teodor', -1.39, -1.01, 0.78, 0.44, { down: id === '1b1-0' ? -0.06 : 0.05 });
      add('Varen', 1.42, -1, -0.85, -0.43 + (reaction ? 0.34 * u : 0), {
        down: reaction ? 0.02 + 0.39 * u : 0.05,
        gesture: id === '1b1-0' ? 0.61 : reaction ? 0.61 * (1 - ease(t, 0.21, 0.92)) : 0,
      });
      add('Ilse', -2.19, -1.06, 1.05, 0.32);
      add('Guard', 2.04, -2.21, -0.66, 0.22);
      add('Sentry', -2.04, -2.21, 0.62, -0.23);
      add('Brannoc', 2.51, -1.58, -1.07, -0.12);
    } else if (chamber) {
      const throne = room === 'throne';
      const leave = exit ? ease(t, 0.44, 1.62) : 0;
      // He gathers speed over the first step instead of starting at full pace.
      const going = Math.max(0, t - 1.05);
      const distance = exit ? going - 0.25 * (1 - Math.exp(-going / 0.25)) : 0;
      if (!throne) add('Aldwyn', -0.77, -1.09, 0.91, 0.42, { down: id === '1b4-1' ? 0.065 : 0 });
      else if (cue.page === 1 || cue.line < 2) add('Mardek', -1.31, -1.25, 0.84, 0.5, { lean: id === '3e2-1' ? 0.12 * u : 0 });
      // Insert shot. Varen is at the table, his palm around the ewer.
      const draw = pour ? ease(t, 2.56, 3.28) : 0;
      add(
        'Varen',
        pour ? 0.034 + 0.18 * draw : 0.78 + 0.86 * distance,
        pour ? -0.943 : -1.09 - 0.2 * distance,
        pour ? -0.7 : -0.93 + leave * 2.68,
        pour ? 0.17 : -0.41 + 0.32 * leave,
        {
          lean: pour ? 0.08 * (1 - draw) : 0,
          tremble: exit && !calm ? Math.sin(t * 24) * 0.036 : 0,
          walk: distance ? sin(distance * 6.5) : 0,
          travel: 0.883 * distance,
          turn: leave,
          down: exit || pour ? 0.31 : throne && cue.line === 3 ? 0.32 : id === '1b4-0' ? 0.28 * u : 0.035,
          gesture: speaker === 'Varen' && !pour ? accent * 0.63 : 0,
        },
      );
    } else {
      const first =
        room === 'mill' && id.startsWith('2b1') ? 'Hedda' : room === 'fields' ? 'Tam' : room === 'court' ? 'Ilse' : 'Brannoc';
      const right = id.startsWith('3b1') ? 'Brannoc' : 'Teodor';
      const lineZ = room === 'court' ? -1.12 : 0.03;
      add(first, -0.84, lineZ, 0.88, 0.46, { lean: room === 'court' ? 0.08 : 0 });
      if (first !== right) add(right, 0.84, lineZ, -0.92, -0.36, { down: id === '1e0-2' ? 0.12 + u * 0.32 : 0.025 });
      if (room === 'gate') {
        add('Guard', -2.42, -1.19, 0.39, 0.32);
        add('Sentry', 2.37, -1.26, -0.57, -0.32);
      }
      if (room === 'mill' && first === 'Hedda') add('Brannoc', 1.76, 0.2, -1.4, -0.08);
    }
    stage.updateMatrixWorld(true);
    if (pour) troupe.grasp('Varen', hall.handle, 1 - ease(t, 3.37, 3.89));
    if (reaction || id === '1b1-0') {
      const release = reaction ? 1 - ease(t, 0.89, 1.54) : 1;
      troupe.grasp('Varen', hall.grip, release);
      // Keep the fingers closed on the stem until the foot rests on the table.
      cast.Varen.performanceRig.b[13].rotation.z = -1.14 * (reaction ? 1 - ease(t, .82, 1.1) : 1);
    }
    const named = cast[speaker] || cast.Varen || cast.Teodor || cast.Guard;
    // Resolve facial landmarks and head turns before sampling hair and beard roots.
    if (map.weather?.assets.iris0) perform(cast, map.weather.assets, frame, time, calm, inside);
    troupe.dress(inside ? air * 0.36 : air, inside ? 0.14 : 1, false, shot);
    const subjectName = reaction || exit ? 'Varen' : speaker;
    const target = cast[subjectName] || named;
    const [x, , z] = target.position.toArray();
    const sign = x > 0 ? -1 : 1;
    const face = target.position.y + target.scale.y * (target.userData.eyeHeight ?? (subjectName === 'Brannoc' ? 0.864 : 0.907));
    const portrait = camera.aspect < 1.02;
    const wide =
      id === '1b0-1' || id === '1b8-0' || (id === '1b8-3' && u > 0.62) || id === '2b2-0' || id === '4e0-0' || id === '3e1-0';
    const set = (a, b, c, d, e, f, fov) => {
      eye.set(a, b, c);
      focus.set(d, e, f);
      camera.fov = fov;
    };
    if (handoff) {
      const { remaining } = crossing;
      if (!cue.line) {
        const follow = remaining * 0.91;
        set(
          -0.55 + follow * 1.49,
          (portrait ? 2.14 : 1.67) + 0.37 * u,
          portrait ? 7.35 : 6.36 + u * 0.51,
          (portrait ? 0.19 : -0.49) + follow * (portrait ? 1.65 : 1.7),
          1.04,
          -0.59,
          portrait ? 66 : 39,
        );
      } else if (cue.line === 1) {
        set(-0.35 + 0.47 * u, 1.47, portrait ? 4.74 : 2.74, -0.05, 1.34, -0.24, portrait ? 47 : 35);
      } else if (cue.line === 2) {
        set(0.41, 1.51, 1.73 - u * 0.14, -0.61, 1.44, 0.02, portrait ? 38 : 30);
      } else {
        set(-0.55, 1.66, 1.91 - 0.16 * u, 0.57, 1.43, -0.02, portrait ? 38 : 32);
      }
    } else if (room === 'square') {
      const k = ease(progress, 0.51, 1);
      set(-2.6 + 2.46 * k, 1.07 + 1.6 * k, 2.56 - 0.42 * k, 0, 2.35 + 0.72 * k, -2.3, portrait ? 71 : 59);
    } else if (pour) {
      // Keep the hand and the lip in profile. Leave space on the right as
      // the pitcher returns upright, particularly on a narrow phone.
      const follow = ease(t, portrait ? 1.9 : 2.36, 3.32);
      if (portrait) set(-0.13 + 0.16 * follow, 1.71, 1.03 + 1.26 * follow, -0.274 + 0.285 * follow, 1.33, -0.29, 56);
      else set(-0.07 - 0.13 * u, 1.6, 0.69 + 0.076 * follow, -0.3 + 0.16 * follow, 1.345, -0.29, 47);
    } else if (exit) {
      set(-1.8, 1.58, 0.52, 1.06 + 1.35 * u, 1.31, -1.34, 34);
    } else if (wide && !portrait) {
      const feast = room === 'feast';
      const road = id === '1b8-3';
      const k = road ? ease(progress, 0.58, 1) : u;
      set(
        feast ? -1.52 + 0.99 * k : -1.13 + 0.42 * k,
        feast ? 2.28 - k * 0.59 : road ? 2 + 4.7 * k : 2.53 - 0.77 * k,
        (feast ? 5.49 : 4.74) + (road ? 6 * k : -1.08 * k),
        0,
        feast ? 1.54 : 1.02,
        feast ? -1.11 : -0.37,
        feast ? 38 : 34,
      );
    } else if (id === '1b0-2' || id === '1b1-2') {
      set(0.41 - 0.63 * u, 1.66, 1.04 - 0.24 * u, -0.025, 1.57, -1.12, 30);
    } else if (reaction) {
      set(1.9 - 0.68 * u, 1.32 + 0.41 * u, 1.12 - 0.2 * u, 1.41, 1.27 + 0.25 * ease(u, 0.53, 1), -0.93, 38);
    } else if (close.has(id) && !portrait) {
      set(x + sign * (2.67 - 0.18 * u), 1.73, z + 0.81 - 0.18 * u, x + sign * 0.34, face - 0.196, z, 27);
    } else {
      const distance = id === '1b2-3' || reaction || id === '3e2-3' ? 1.43 : 1.82;
      const dx = portrait ? 0.94 : 1.27;
      set(
        x + sign * (dx + 0.2 * u),
        1.52 + 0.12 * u,
        z + distance - 0.38 * u,
        x + sign * (portrait ? 0.013 : 0.185),
        face - (portrait ? 0.13 : 0.158),
        z,
        portrait ? 36 : 29,
      );
    }
    camera.position.copy(stage.localToWorld(eye));
    camera.lookAt(stage.localToWorld(focus));
    camera.near = 0.032 * scale;
    camera.updateProjectionMatrix();
    subject.set(x, face, z);
    return {
      scene,
      approaching: handoff ? cast.Teodor : map.sets?.lead,
      distance: camera.position.distanceTo(handoff || pour || room === 'square' ? focus : stage.localToWorld(subject)),
    };
  }
  return {
    film,
    clear,
    dispose() {
      clear();
      lights.removeFromParent();
      oblique.dispose();
      flame.map.dispose();
      flame.dispose();
      wrap();
    },
  };
}
