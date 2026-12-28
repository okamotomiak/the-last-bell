// Authored beats from the three performance studies, timed in audio seconds.
import * as T from 'three';
import { fitPortrait } from './portrait.js';
const { sin, cos, abs, max, min, atan2 } = Math,
  s = T.MathUtils.smoothstep;
const bound = (x, lo, hi) => min(hi, max(lo, x));
const beats = {
  '1b0-1': ['oath', 'Aldwyn'],
  '1b1-0': ['jest', 'Teodor'],
  '1b1-1': ['slight', 'Varen'],
  '1b1-2': ['rebuke', 'Aldwyn'],
  '8e0-1': ['leave', 'Teodor'],
  '8e0-2': ['loss', 'Brannoc'],
  '8e0-3': ['bowl', 'Teodor'],
  '8e0-4': ['king', 'Brannoc'],
  '8e0-5': ['eat', 'Teodor'],
  '11b1-1': ['banner', 'Brannoc'],
  '11b1-2': ['hold', 'Teodor'],
  '11b1-3': ['dark', 'Brannoc'],
  '11b1-4': ['anger', 'Hedda'],
  '11b1-5': ['mercy', 'Teodor'],
  '11b1-6': ['resolve', 'Teodor'],
};
// Affect and addressee changes within a conversation. A listener responds
// to what was just said, even during a silent reverse shot.
const pages = {
  '1b0': 'warm',
  '1b1': 'warm',
  '1b2': 'guarded',
  '1b3': 'hurt',
  '1b4': 'grief',
  '1b5': 'shock',
  '1b6': 'urgent',
  '1b8': 'urgent',
  '1e0': 'grief',
  '2b1': 'guarded',
  '2b2': 'urgent',
  '2e0': 'relief',
  '3b1': 'shock',
  '3b2': 'hurt',
  '3e0': 'warm',
  '3e1': 'anger',
  '3e2': 'guarded',
  '4b1': 'urgent',
  '4e0': 'grief',
  '4e1': 'warm',
  '6b1': 'fear',
  '6e0': 'grief',
  '7b1': 'guarded',
  '7e0': 'relief',
  '7e1': 'hurt',
  '7e2': 'anger',
  '8b1': 'urgent',
  '8e0': 'grief',
  '9b1': 'anger',
  '9e0': 'guarded',
  '9e1': 'hurt',
  '10b1': 'fear',
  '10e0': 'grief',
  '11b1': 'urgent',
  '11b2': 'anger',
  '11e0': 'guarded',
  '11e1': 'hurt',
  '12b1': 'urgent',
  '12e0': 'hurt',
  '13b1': 'urgent',
  '13e0': 'grief',
  '13e1': 'relief',
  '13e2': 'warm',
  '14b0': 'fear',
  '14e0': 'hurt',
  '15b0': 'guarded',
  '15e0': 'warm',
  '16b1': 'curious',
  '16e0': 'warm',
  '17b1': 'curious',
  '17e0': 'relief',
  '17e1': 'hurt',
  '18b1': 'guarded',
  '18e0': 'hurt',
};
const changes = {
  '1b2-0': 'fear',
  '1b2-1': 'warm',
  '1b3-0': 'anger',
  '1b4-0': 'fear',
  '1b4-1': 'warm',
  '1b6-0': 'anger',
  '2b1-2': 'warm',
  '3e0-2': 'shock',
  '3e2-3': 'fear',
  '6b1-1': 'curious',
  '6b1-4': 'warm',
  '6b1-9': 'warm',
  '6b1-11': 'relief',
  '6e0-4': 'anger',
  '7b1-6': 'hurt',
  '7b1-9': 'urgent',
  '7b1-11': 'urgent',
  '7e1-3': 'anger',
  '7e1-4': 'anger',
  '7e1-10': 'fear',
  '7e1-11': 'warm',
  '8e0-7': 'warm',
  '8e0-8': 'curious',
  '8e0-9': 'relief',
  '9b1-6': 'shock',
  '9e0-5': 'shock',
  '9e0-9': 'anger',
  '9e0-10': 'warm',
  '10b1-4': 'curious',
  '10b1-7': 'anger',
  '10e0-3': 'anger',
  '10e0-6': 'hurt',
  '11e0-2': 'hurt',
  '11e0-7': 'warm',
  '11e0-10': 'hurt',
  '11e1-4': 'relief',
  '11e1-7': 'urgent',
  '12e0-2': 'relief',
  '12e0-6': 'fear',
  '12e0-7': 'shock',
  '12e0-8': 'anger',
  '12e0-9': 'grief',
  '13b1-4': 'warm',
  '13b1-5': 'warm',
  '13b1-6': 'grief',
  '13e0-3': 'fear',
  '13e0-5': 'anger',
  '13e0-7': 'relief',
  '13e0-8': 'relief',
  '13e0-9': 'warm',
  '14e0-2': 'shock',
  '15b0-4': 'curious',
  '15b0-5': 'warm',
  '16b1-5': 'fear',
  '16b1-6': 'urgent',
  '16b1-7': 'resolve',
  '16e0-3': 'hurt',
  '17b1-6': 'fear',
  '17b1-7': 'shock',
  '17b1-9': 'grief',
  '17b1-10': 'guarded',
  '17b1-11': 'resolve',
  '17b1-13': 'hurt',
  '18b1-4': 'anger',
  '18b1-6': 'jest',
  '18b1-7': 'warm',
  '18b1-10': 'warm',
  '18b1-11': 'resolve',
  '18e0-3': 'anger',
  '18e0-4': 'fear',
  '18e0-6': 'guarded',
  '18e0-9': 'warm',
};
const temperament = {
  Aldwyn: 0.76,
  Teodor: 0.96,
  Varen: 0.78,
  Ilse: 0.73,
  Mardek: 0.66,
  Brannoc: 0.8,
  Hedda: 1.08,
  Tam: 0.9,
  Mary: 1.13,
  Fenn: 1.1,
  Ungar: 0.68,
  Kael: 0.81,
  Wenna: 0.75,
  Lene: 0.84,
  Osk: 0.62,
  Guard: 0.6,
  Sentry: 0.5,
};
function phase(key) {
  let seed = 13;
  for (const ch of key) seed = (Math.imul(seed, 16777619) ^ ch.charCodeAt(0)) >>> 0;
  return (seed % 1013) / 1013;
}
const blinks = {
  oath: [0.75, 2.93, 5.96],
  jest: [1.87, 4.78],
  slight: [0.61, 1.95],
  rebuke: [0.182],
  leave: [1.22],
  loss: [1.15, 3.7, 5.77, 6.18, 9.64, 11.12],
  bowl: [0.72, 2.91],
  king: [0.48],
  eat: [1.24, 2.64],
  banner: [1.43],
  hold: [0.19],
  dark: [0.98, 2.36],
  anger: [0.86, 3.31, 4.9],
  mercy: [1.56],
  resolve: [0.36],
};
function acting(k, x, name, t, lead, cue) {
  const go = (a, b) => s(x, a, b),
    inout = (a, b, c, d) => go(a, b) - go(c, d);
  let rise = 0,
    down = 0,
    inside = 0,
    one = 0,
    curl = 0,
    tension = 0,
    smile = 0,
    sq = 0,
    eyes = 0,
    lip = 0,
    tilt = 0,
    chin = 0,
    glanceX = 0,
    glanceY = 0,
    head = 0,
    roll = 0,
    sneer = 0,
    follow = 1;
  const seed = phase(name + cue.id);
  const blinkTimes =
    lead && blinks[k]
      ? blinks[k]
      : [0.53 + 2.1 * seed, 3.58 + 2.34 * seed, 6.98 + 1.65 * seed, 10.05 + 2 * seed, 13.21 + 2 * seed];
  function close(delay) {
    let w = 0;
    for (let p of blinkTimes) {
      let l = p + delay,
        F = k === 'loss' ? 1.3 : 1;
      w = max(w, inout(l - 0.083 * F, l - 0.001, l + 0.046 * F, l + 0.171 * F));
    }
    return w;
  }
  let bl = close(0.008),
    br = close(0);
  if (!lead) {
    rise = 0.12 + 0.08 * sin(t * 1.7);
    sq = 0.11 + 0.09 * sin(t * 0.83);
    if (k === 'jest' && name === 'Varen') {
      down = 0.46 * go(2.3, 3.45);
      tension = 0.7 * go(3.19, 4.22);
    }
    if (k === 'loss') {
      inside = 0.66 * go(3.5, 6);
      smile = -0.58 * go(4.9, 6);
      chin = 0.064 * go(4.1, 6) + 0.049 * inout(6.68, 7.33, 7.74, 8.66);
      glanceY = -0.18 * inout(7.04, 7.17, 7.81, 7.95);
    }
  } else
    switch (k) {
      case 'oath': {
        const a = inout(0.15, 0.82, 2.49, 3.62),
          b = inout(2.83, 3.53, 5.05, 5.88);
        rise = 0.14 + 0.64 * a + 0.32 * b;
        inside = 0.28 * a + 0.47 * b;
        smile = 0.072 + 0.58 * inout(1.1, 2.52, 4.22, 5.7) + 0.28 * go(5.58, 6.18);
        one = 0.28 * sin(x * 1.67);
        sq = 0.2 + smile * 0.33;
        eyes = 0.17 * a;
        glanceX = -0.22 * inout(0.33, 0.44, 1.07, 1.2) + 0.083 * inout(3.32, 3.43, 4.45, 4.57);
        roll = -0.035 * a + 0.019 * b;
        head = -0.064 * a + 0.048 * b;
        chin = -0.021 + 0.045 * b;
        break;
      }
      case 'jest': {
        rise = 0.12 + 0.53 * inout(0.06, 0.62, 1.13, 1.57);
        one = 0.64 * inout(1.66, 2.41, 3.42, 4.46);
        smile = 0.16 + 0.24 * go(0.32, 1.22) + 0.42 * go(2.16, 3.18) - 0.12 * go(4.51, 5.11);
        tilt = 0.39;
        sq = 0.14 + smile * 0.45;
        curl = 0.32 * inout(2.4, 2.89, 4.27, 4.86);
        glanceX = 0.111 * inout(1.79, 1.91, 3.65, 3.82);
        chin = 0.052 * go(2.4, 3.27);
        roll = 0.075 * go(1.92, 2.96);
        break;
      }
      case 'slight': {
        const dip = go(0.39, 1.46);
        down = 0.2 + 0.63 * dip;
        inside = 0.18 * go(1.27, 2.19);
        sq = 0.09 + 0.45 * dip;
        smile = -0.62 * dip;
        tension = 0.89 * go(0.2, 0.94);
        lip = 0.67 * dip;
        curl = 0.19 * inout(0.2, 0.58, 1.18, 1.56);
        glanceY = -0.57 * go(0.32, 0.55) + 0.18 * go(1.71, 2.24);
        follow = 1 - 0.88 * dip;
        chin = 0.071 * dip;
        head = -0.044 * inout(0.2, 0.54, 1.02, 1.68);
        break;
      }
      case 'rebuke':
        rise = 0.12;
        one = -0.29;
        down = 0.57 * go(0.02, 0.48);
        smile = 0.36 - 0.79 * go(0.02, 0.43);
        tension = 0.53 * go(0.62, 1.36);
        eyes = 0.21;
        chin = 0.023;
        break;
      case 'leave':
        inside = 0.76 * go(0.0, 0.34);
        eyes = 0.5;
        one = 0.57;
        smile = -0.23;
        roll = 0.053;
        chin = -0.049;
        break;
      case 'loss': {
        let retreat = inout(1.28, 2.33, 3.01, 3.68),
          memory = inout(4.15, 5.42, 7.51, 9.11),
          end = go(9.38, 10.57);
        inside = 0.38 + 0.35 * retreat + 0.51 * memory + 0.18 * end;
        down = 0.23 + 0.28 * inout(3.46, 4.51, 5.12, 5.72) + 0.36 * end;
        rise = 0.27 * inout(0.25, 0.74, 1.1, 1.64);
        smile = -0.32 - 0.45 * memory - 0.14 * end;
        sq = 0.21 + 0.47 * memory + 0.25 * end;
        lip = 0.37 * retreat + 0.65 * memory + 0.46 * end;
        tension = 0.27 + 0.66 * memory + 0.61 * end;
        glanceX = -0.21 * inout(1.25, 1.39, 3.13, 3.24) - 0.27 * inout(4.22, 4.4, 8.57, 8.75);
        glanceY = -0.4 * inout(1.23, 1.41, 3.06, 3.26) - 0.6 * inout(4.08, 4.35, 8.68, 8.91) - 0.27 * end;
        follow = 1 - 0.9 * memory;
        chin = 0.097 * retreat + 0.185 * memory + 0.051 * end;
        head = -0.14 * memory;
        roll = -0.048 * memory;
        break;
      }
      case 'bowl':
        inside = 0.52;
        smile = -0.18;
        tension = 0.48;
        sq = 0.19;
        glanceY = -0.54 * inout(0.21, 0.49, 1.82, 2.22);
        chin = 0.14 * inout(0.4, 1.12, 1.96, 2.51);
        break;
      case 'king':
        inside = 0.48 + 0.25 * go(0.56, 1.04);
        rise = 0.33 * go(0.57, 0.98);
        sq = 0.2;
        smile = -0.21;
        tension = 0.47;
        chin = 0.13 * (1 - go(0.68, 1.25));
        glanceY = -0.49 * (1 - go(0.48, 0.68));
        break;
      case 'eat':
        curl = 0.42 * inout(1.06, 1.63, 2.42, 2.98);
        inside = 0.39;
        one = 0.37 * inout(0.21, 0.58, 1.39, 1.94);
        smile = 0.07 + 0.51 * inout(1.21, 1.76, 2.65, 3.26);
        sq = 0.27 + 0.31 * smile;
        chin = 0.078 * inout(2.41, 2.89, 3.05, 3.54);
        glanceY = -0.36 * inout(2.25, 2.53, 2.82, 3.06);
        roll = 0.043 * go(0.59, 1.71);
        break;
      case 'banner': {
        let edge = 1 - go(1.43, 1.96);
        sq = 0.24 + 0.51 * edge;
        down = 0.15 + 0.38 * edge;
        inside = 0.32 * (1 - edge);
        smile = -0.27;
        chin = -0.04 * edge;
        head = 0.18 * edge;
        glanceX = 0.37 * (1 - go(1.28, 1.43));
        glanceY = 0.16 * edge;
        follow = 1 - edge;
        break;
      }
      case 'hold':
        eyes = 0.46;
        one = -0.25;
        inside = 0.62;
        rise = 0.24;
        smile = -0.33;
        chin = -0.041;
        head = -0.24 * (1 - go(0.41, 0.96));
        glanceX = -0.36 * (1 - go(0.095, 0.23));
        break;
      case 'dark':
        sq = 0.24 + 0.51 * inout(0.58, 1.08, 1.67, 2.22);
        inside = 0.28;
        down = 0.46;
        smile = -0.59;
        lip = 0.42;
        tension = 0.68 * go(0.64, 1.18);
        glanceX = 0.28 * inout(0.63, 0.76, 1.62, 1.75);
        roll = 0.087 * inout(0.9, 1.38, 2.1, 2.7);
        one = 0.34 * go(1.6, 1.98);
        break;
      case 'anger':
        rise = 0.6 * inout(0.06, 0.21, 0.42, 0.78);
        one = 0.22;
        down = 0.32 + 0.54 * go(0.73, 1.38);
        curl = 0.54 + 0.32 * inout(1.22, 2.31, 3.1, 3.96);
        sq = 0.32 + 0.39 * go(0.73, 1.83);
        smile = 0.64 - 1.43 * go(0.44, 1.15) - 0.17 * go(3.37, 3.98);
        tilt = 0.38;
        lip = 0.39;
        sneer = 0.55;
        tension = 0.44 * go(3.31, 4.1);
        head = -0.073 * go(1.37, 1.79);
        chin = -0.079 * inout(0.17, 0.39, 0.6, 0.94);
        break;
      case 'mercy':
        one = 0.51;
        inside = 0.31;
        down = 0.24;
        sq = 0.26;
        roll = -0.046;
        head = 0.14 * go(0.34, 0.91);
        glanceX = 0.25 * inout(0.03, 0.16, 0.63, 1);
        break;
      case 'resolve':
        down = 0.23 + 0.52 * go(0.46, 0.97);
        inside = 0.14;
        sq = 0.18 + 0.31 * go(0.69, 1.29);
        tension = 0.78 * go(1.75, 2.26);
        lip = 0.57 * go(2.1, 2.5);
        smile = -0.28;
        head = -0.17 * go(0.51, 1.13);
        glanceX = -0.32 * go(0.23, 0.43);
        chin = -0.039 * go(0.63, 1.12);
        break;
    }

  if (!k) {
    const tone = cue.saying ? 'warm' : changes[cue.id] || pages[cue.id.split('-')[0]] || 'guarded';
    const reply = lead ? 0 : 0.15 + seed * 0.26;
    const accent = go(reply, reply + 0.44);
    const q =
      (temperament[name] ?? 0.8) * (lead ? 1 : 0.68) * (0.32 + 0.68 * accent) * (0.9 + 0.1 * cos(x * 2 + seed * 8));
    const side = phase(name) < 0.5 ? -1 : 1;
    const beat = inout(0.09 + reply, 0.53 + reply, 1.12 + reply, 1.56 + reply);
    const drop = inout(0.64 + reply, 0.79 + reply, 1.61 + reply, 1.8 + reply);
    one = side * q * (0.095 + 0.29 * beat);
    switch (tone) {
      case 'warm':
      case 'relief':
        smile = q * (tone === 'relief' ? 0.54 : 0.39);
        sq = 0.47 * smile;
        curl = 0.24 * smile;
        tilt = 0.22;
        inside = 0.27 * q;
        roll = 0.035 * q * side;
        chin = 0.038 * q * drop;
        break;
      case 'shock':
      case 'fear':
        eyes = q * (tone === 'shock' ? 0.78 : 0.48);
        rise = q * (0.4 + 0.44 * beat);
        inside = 0.5 * q;
        tension = 0.54 * q;
        smile = -0.36 * q;
        glanceX = side * 0.15 * q * drop;
        chin = -0.06 * q;
        break;
      case 'hurt':
      case 'grief':
        inside = 0.82 * q;
        smile = -0.57 * q;
        lip = 0.46 * q;
        tension = 0.72 * q;
        sq = 0.22 * q;
        glanceY = -0.43 * q * drop;
        chin = 0.11 * q * inout(0.83, 1.25, 1.79, 2.34);
        roll = 0.034 * q * side;
        break;
      case 'anger':
      case 'urgent':
        down = 0.79 * q;
        tension = 0.7 * q;
        sq = 0.39 * q;
        lip = 0.42 * q;
        smile = -0.34 * q;
        sneer = tone === 'anger' ? 0.39 * q : 0;
        curl = 0.25 * q;
        chin = -0.038 * q;
        break;
      case 'curious':
        one = 0.51 * q * side;
        eyes = 0.31 * q;
        rise = 0.33 * q;
        roll = 0.065 * q * side;
        break;
      default:
        down = 0.34 * q;
        tension = 0.43 * q;
        sq = 0.24 * q;
        glanceY = -0.09 * q * drop;
    }
    if (name === 'Varen' || name === 'Mardek') {
      tension += 0.14 * q;
      down += 0.1 * q;
    }
    if (name === 'Hedda' || name === 'Fenn') {
      one += 0.23 * side * q;
      tilt = 0.28;
    }
    if (name === 'Brannoc' || name === 'Wenna') sq += 0.12 * q;
    if (name === 'Mary') eyes += 0.21 * q;
    if (lead && cue.words.includes('?')) one += 0.26 * side * beat;
  }
  return {
    bl,
    br,
    rise,
    down,
    inside,
    one,
    curl,
    tension,
    smile,
    sq,
    eyes,
    lip,
    tilt,
    chin,
    glanceX,
    glanceY,
    head,
    roll,
    sneer,
    follow,
  };
}
function aim(k, x, name, cast, role) {
  if (k === 'oath' && name === 'Aldwyn') return x < 2.88 ? 'Teodor' : 'Varen';
  if (name !== role) return role;
  if (!k) {
    if (cast.Teodor && name !== 'Teodor') return 'Teodor';
    return Object.keys(cast).find((n) => n !== name);
  }
  if (name === 'Varen') return 'Teodor';
  if (name === 'Hedda' || name === 'Brannoc' || name === 'Aldwyn') return 'Teodor';
  if (k === 'jest') return x < 1.92 ? 'Aldwyn' : 'Varen';
  if (k === 'mercy') return 'Hedda';
  return 'Brannoc';
}
function headPoint(o) {
  return o.performanceRig.b[1].localToWorld(new T.Vector3(0, 0.073, 0.051));
}
export function perform(cast, assets, frame, clock, calm, inside = false) {
  const { cue } = frame;
  const [k, role] = beats[cue.id] || [null, cue.speaker];
  const x = calm ? 1.35 : frame.time,
    t = calm ? 0 : clock;
  const night = cue.id.startsWith('8') || ['tomb2', 'tomb3', 'council'].includes(cue.shot);
  const interior = inside;
  const targets = {};
  for (const [name, root] of Object.entries(cast))
    if (root?.visible && root.performanceRig) targets[name] = headPoint(root);
  for (const [name, root] of Object.entries(cast)) {
    const rig = root?.performanceRig;
    if (!targets[name] || !rig.expression) continue;
    rig.face ??= fitPortrait(rig, assets);
    if (!rig.face) continue;
    const { apply, surface: f } = rig.face;
    const lead = name === role;
    let {
      bl,
      br,
      rise,
      down,
      inside: concern,
      one,
      curl,
      tension,
      smile,
      sq,
      eyes,
      lip,
      tilt,
      chin,
      glanceX,
      glanceY,
      head,
      roll,
      sneer,
      follow,
    } = acting(k, x, name, t, lead, cue);
    if (calm) bl = br = 0;
    const who = aim(k, x, name, cast, role);
    const r = rig.b[1],
      dest = targets[who];
    let yaw = 0,
      pitch = 0;
    if (dest && who !== name) {
      let p = r.worldToLocal(dest.clone()).sub(new T.Vector3(0, 0.073, 0.051));
      yaw = abs(p.x) < 0.025 && p.z < 0 ? 0 : atan2(p.x, p.z);
      pitch = atan2(p.y, Math.hypot(p.x, p.z));
    }
    const weight = lead ? 0.86 : 0.72;
    const delay = !k
      ? s(x, 0.13, 0.52)
      : k === 'oath'
        ? s(abs(x - 2.88), 0.07, 0.55)
        : k === 'jest'
          ? s(abs(x - 1.92), 0.09, 0.43)
          : 1;
    const faceYaw = bound(yaw * 0.28, -0.197, 0.197) * delay * follow;
    r.rotation.y += weight * (faceYaw + head);
    r.rotation.x += weight * (chin - pitch * 0.21 * follow);
    r.rotation.z += weight * roll;
    r.updateMatrixWorld(true);
    const seed = name.charCodeAt(0) * 0.2357;
    const micro =
      (s(sin(3.8 * x + seed), -0.12, 0.13) - 0.5) * 0.048 + (s(sin(7.81 * x - seed), -0.27, 0.24) - 0.5) * 0.027;
    const gx = bound((yaw - faceYaw) * 0.43 * follow + glanceX + micro, -0.322, 0.322);
    const gy = bound(pitch * 1.65 * follow + glanceY + 0.047 * sin(t * 2.12 + seed) + 0.24 * chin, -0.57, 0.39);
    const pupil = bound(
      (night ? 0.74 : interior ? 0.57 : 0.31) + 0.058 * concern + 0.031 * cos(t * 1.26 + seed),
      0.05,
      0.91,
    );
    const style =
      name === 'Osk'
        ? -1
        : name === 'Brannoc'
          ? 0.84
          : name === 'Aldwyn'
            ? 0.72
            : name === 'Hedda'
              ? 0.8
              : name === 'Teodor'
                ? 0.32
                : 0.1;
    f.trackEyes.value.set(gx, gy, 0.032, pupil);
    f.lidPose.value.set(bl, br, sq, eyes);
    f.actPhase.value.set(night ? 0.54 : interior ? 1.06 : 0.89, night ? 0.11 : -0.102, style, t);
    const l = bound(rise + max(0, one), 0, 1),
      rr = bound(rise + max(0, -one), 0, 1);
    f.creases.value.set(l + 0.29 * concern, rr + 0.29 * concern, down, max(sq, smile));
    const talk = rig.mesh.morphTargetInfluences[0] || 0,
      rest = 1 - 0.65 * talk,
      pl = max(0, smile),
      mn = max(0, -smile);
    rig.expression.brow.value *= 0.11;
    const weights = [
      concern,
      0.66 * bl,
      0.66 * br,
      eyes,
      eyes,
      sq,
      sq * 0.93,
      down * (1 - 0.47 * l),
      down * (1 - 0.47 * rr),
      l,
      rr,
      pl * (0.56 + tilt * 0.29),
      pl * (0.53 - tilt * 0.44),
      mn * 0.89,
      mn * 0.78,
      lip * rest * 0.59,
      lip * rest * 0.63,
      sq * 0.42 + pl * 0.44,
      sq * 0.4 + pl * 0.36,
      sneer + 0.19 * curl,
      sneer * 0.48,
      curl * 0.86 * rest,
      tension * 0.85 * rest,
    ];
    apply(weights);
  }
}
