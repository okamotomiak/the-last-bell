// Direction for the dialogue actors: a mood for each line, gestures that
// land on its stressed words, eyes that hold and jump, and a walk measured
// from the ground covered. Everything is a function of the cue and its clock,
// so pausing, seeking and replaying give the same performance.
import tracks from './speech.json' with { type: 'json' };

const { sin, cos, PI, max, min, exp, floor, sign } = Math;
const ease = (x, a = 0, b = 1) => {
  const k = min(1, max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const hash = (n) => {
  const s = sin(n * 12.9898) * 43758.5453;
  return s - floor(s);
};
/** Smooth wander in -1..1, for the motion nobody decides to make. */
const drift = (t, seed) => {
  const i = floor(t),
    u = ease(t - i);
  return (hash(i + seed) * (1 - u) + hash(i + 1 + seed) * u) * 2 - 1;
};
const R = -1,
  L = 1;

// Offsets from the neutral actor. brow and inner move the eyebrows (inner
// up is grief, down is anger), pitch drops the chin, away turns from the
// other speaker, slump rounds the shoulders, fist closes the hands.
const moods = {
  neutral: {},
  plead: { brow: 1.2, inner: 1.5, smile: -0.5, pitch: -0.04, roll: 0.06, lean: 0.075, breath: 1.5 },
  hurt: { brow: 0.2, inner: 1.5, heavy: 0.22, smile: -0.9, pitch: 0.12, roll: -0.05, slump: 0.5, gazeY: 0.5, away: 0.2, breath: 1.4 },
  stung: { brow: -0.9, inner: -1.3, squint: 0.5, smile: -0.9, pitch: 0.1, slump: 0.4, fist: 1, away: 0.5, gazeY: 0.7, lean: -0.035, breath: 1.9 },
  tender: { brow: 0.7, inner: 0.9, smile: 1, squint: 0.3, roll: -0.075, pitch: 0.035, lean: 0.05 },
  grave: { brow: -0.5, inner: -0.4, smile: -0.4, heavy: 0.14, pitch: 0.045, lean: -0.015 },
  sorrow: { brow: 0.4, inner: 1.4, heavy: 0.3, smile: -0.7, pitch: 0.1, slump: 0.55, roll: 0.04 },
  command: { brow: -0.6, inner: -0.6, squint: 0.2, smile: -0.3, pitch: -0.02, lean: 0.03, breath: 1.1 },
  wry: { brow: 0.2, inner: -0.2, squint: 0.45, smile: 0.5, roll: 0.06, pitch: 0.02 },
  urgent: { brow: 0.9, inner: 1.3, smile: -0.6, pitch: -0.02, lean: 0.05, breath: 1.8 },
  resolve: { brow: -0.4, inner: -0.5, smile: -0.3, pitch: -0.04, fist: 0.8, breath: 1.2 },
  torn: { brow: 0.5, inner: 1.2, smile: -0.6, pitch: 0.07, roll: 0.05, slump: 0.3, away: 0.3, gazeY: 0.4, breath: 1.3 },
  anger: { brow: -1.1, inner: -1.5, squint: 0.45, smile: -1, pitch: -0.02, lean: 0.06, fist: 0.5, breath: 2 },
  zeal: { brow: 1.1, inner: 0.3, smile: 1.3, squint: 0.3, pitch: -0.06, lean: 0.03, breath: 1.6 },
  sly: { brow: -0.2, inner: -0.5, squint: 0.55, smile: 0.7, pitch: 0.05, roll: 0.07, lean: 0.05 },
  ask: { brow: 1, inner: 0.6, pitch: -0.03, roll: 0.06, lean: 0.03 },
};

// Where the palm goes, in the actor's own unit-height space, written for a
// hand on the +X side. palm turns the forearm (1 up, -1 down), push is how
// far a stressed word carries the hand.
const gestures = {
  offer: { at: [0.15, 0.665, 0.2], palm: 1.5, curl: -0.45, push: [0.03, 0.014, 0.04] },
  heart: { at: [-0.03, 0.775, 0.145], palm: 0.25, curl: 0.12, push: [0, 0.004, -0.004] },
  reach: { at: [0.17, 0.71, 0.27], palm: 1, curl: -0.4, push: [0.01, 0.008, 0.02] },
  calm: { at: [0.15, 0.615, 0.17], palm: -1, curl: -0.3, push: [0, -0.022, 0.01] },
  // Out to the side at something off the stage, or straight at the listener.
  aside: { at: [0.31, 0.7, 0.13], palm: 0.3, curl: -0.35, push: [0.02, 0.01, 0] },
  point: { at: [0.19, 0.75, 0.3], palm: -0.4, curl: -0.2, push: [0, 0, 0.03] },
  chop: { at: [0.13, 0.69, 0.21], palm: 0.1, curl: -0.3, push: [0, -0.05, 0.03] },
  fist: { at: [0.13, 0.7, 0.18], palm: -0.3, curl: 0.95, push: [0, -0.035, 0.025] },
  spread: { at: [0.25, 0.6, 0.13], palm: 1.5, curl: -0.5, push: [0.03, 0.012, 0.02] },
  up: { at: [0.2, 0.9, 0.15], palm: 0.6, curl: -0.45, push: [0.01, 0.03, 0] },
};
const both = (kind, from, to, size = 1) => [
  [kind, R, from, to, size],
  [kind, L, from + 0.07, to - 0.05, size * 0.92],
];
/** A small nod, for the word that earns one. */
const dip = (...times) => times.flatMap((t) => [[t, 0], [t + 0.16, 0.08], [t + 0.5, 0]]);
const watch = { mood: 'grave' };

// mood: one name, or [seconds, name] keys. do: [gesture, hand, from, to, size].
// keys: extra eased curves on any channel. shake: a small "no" between two times.
// take is the recording the seconds were set against. After a rewrite the
// line falls back to the stock pose until it is timed again.
// The actor on the left of a pair has L upstage, towards the other; the actor
// on the right has R upstage.
export const notes = {
  // The night square: three walkers on their own business.
  '1b0-0': { Guard: { mood: 'grave', walk: true }, Hedda: { mood: 'tender', walk: true }, Tam: { mood: 'neutral', walk: true } },
  '1b2-0': { Varen: { mood: 'hurt', keys: { pitch: [[0, -0.1]] } }, Aldwyn: { mood: 'tender' } },
  '1b2-1': {
    take: 'aldwyn-uokoc9',
    Aldwyn: { mood: 'tender', do: [['offer', L, 2.35, 3.55, 0.7]], keys: { pitch: dip(0.95), roll: [[2, 0], [2.6, 0.1]], lean: [[2, 0], [2.7, 0.03]] } },
    Varen: { mood: 'hurt', keys: { yaw: [[0, 0.25], [1.1, 0.25], [1.9, 0.05]] } },
  },
  '1b2-2': {
    take: 'varen-fqp5km',
    Varen: {
      mood: [[0, 'hurt'], [2.2, 'hurt'], [2.9, 'stung']],
      do: [['heart', R, 0.65, 1.5, 0.85]],
      shake: [2.75, 3.5],
      keys: { pitch: [[3.3, 0], [3.9, 0.08]], yaw: [[3.5, 0], [4.3, 0.25]], shrug: [[2.4, 0], [2.8, 0.7], [3.4, 0.7], [3.9, 0]] },
    },
    Aldwyn: { mood: [[0, 'tender'], [2.4, 'tender'], [3.4, 'sorrow']] },
  },
  '1b2-3': {
    take: 'aldwyn-ksfjf3',
    Aldwyn: {
      mood: [[0, 'grave'], [0.9, 'grave'], [1.6, 'tender']],
      shake: [0.25, 1.05],
      do: [['reach', L, 2.75, 4.4, 0.85]],
      keys: { lean: [[1.2, 0], [2.5, 0.05]], pitch: dip(3.3) },
    },
    Varen: { mood: 'hurt', keys: { yaw: [[0, 0.25], [2.8, 0.25], [3.6, 0]] } },
  },
  '1b3-0': {
    take: 'varen-pkwgl9',
    Varen: {
      mood: [[0, 'hurt'], [0.45, 'plead']],
      do: [['offer', R, 0.32, 1.1, 0.8], ['offer', R, 1.3, 3.85], ['offer', L, 1.38, 3.7, 0.85]],
      keys: { lean: [[0, 0], [0.5, 0.03], [1.4, 0.07], [3.9, 0.07], [4.5, 0.02]], roll: [[3.6, 0], [4.3, 0.07]] },
    },
    Aldwyn: { mood: [[0, 'tender'], [1.6, 'sorrow']], keys: { pitch: [[1.2, 0], [2.4, 0.07]], roll: [[1.4, 0], [2.6, -0.06]] } },
  },
  '1b3-1': {
    take: 'aldwyn-1vzuab9',
    Aldwyn: {
      mood: [[0, 'tender'], [1.7, 'grave'], [3.8, 'tender']],
      do: [['calm', R, 1.45, 3.35], ['heart', R, 3.8, 5.6]],
      shake: [2.95, 3.65],
      keys: { pitch: [[0.2, 0.05], [0.6, 0], [1.3, -0.02]], roll: [[0, -0.07], [1.5, 0], [3.9, -0.08]] },
    },
    Varen: { mood: 'hurt' },
  },
  '1b3-2': {
    take: 'aldwyn-1vueml8',
    Aldwyn: {
      mood: [[0, 'grave'], [3.1, 'tender']],
      do: [['offer', L, 1.95, 3.25, 0.9]],
      // The kingdom is out past the window. He looks to it, then back to his son.
      keys: { yaw: [[1.6, 0], [2.3, 0.5], [2.9, 0.5], [3.5, 0]], pitch: [[1.6, 0], [2.3, -0.07], [2.9, -0.07], [3.4, 0.06], [3.9, 0]], gazeX: [[1.5, 0], [1.8, 0.5], [2.9, 0.5], [3.2, 0]] },
    },
    Varen: { mood: 'hurt' },
  },
  '1b4-0': {
    take: 'varen-1wypetg',
    Varen: {
      mood: [[0, 'plead'], [3.75, 'hurt'], [4.45, 'plead'], [6.1, 'hurt']],
      do: [['heart', R, 1.25, 2.5], ['offer', R, 2.62, 3.5, 1.1], ['offer', R, 4.55, 5.7, 0.55], ['offer', L, 4.6, 5.7, 0.55]],
      shake: [4.55, 5.5],
      keys: { shrug: [[4.4, 0], [4.9, 1], [5.5, 1], [6, 0]], lean: [[0, 0.02], [0.6, 0.07], [3.6, 0.07], [4.1, 0], [4.6, 0.05]], pitch: [[3.55, 0], [3.95, 0.12], [4.4, 0]] },
    },
    Aldwyn: { mood: 'sorrow' },
  },
  '1b4-1': {
    take: 'aldwyn-uf6unf',
    Aldwyn: {
      mood: 'tender',
      do: [['reach', L, 0.95, 4.7]],
      keys: { pitch: [[2.4, 0], [2.6, 0.07], [2.95, 0]], lean: [[0.6, 0], [1.4, 0.05]] },
    },
    // He takes the kindness like a blow: the head turns from the offered hand.
    Varen: { mood: [[0, 'hurt'], [1.9, 'stung']], keys: { yaw: [[2, 0], [3.4, 0.3]], lean: [[1, 0], [2.2, -0.04]] } },
  },
  '1b4-2': {
    Varen: {
      mood: 'stung',
      walk: true,
      // A stiff bow of the head, then the eyes go before the shoulders.
      keys: { pitch: [[0.05, 0], [0.32, 0.16], [0.7, 0.05]], tremor: [[0, 0.5], [0.6, 1]] },
    },
    Aldwyn: {
      mood: [[0, 'tender'], [0.9, 'sorrow']],
      do: [['reach', L, -0.5, 0.95]],
      keys: { yaw: [[0.5, 0], [1.6, 0.16], [3.2, 0.42]] },
    },
  },
  // The court: Ilse brings the news and will not let him stay.
  '1b5-1': {
    take: 'ilse-jatap3',
    Ilse: {
      mood: [[0, 'sorrow'], [1.5, 'sorrow'], [2, 'urgent']],
      do: [['reach', L, 0.45, 1.6, 0.8], ['aside', R, 2.1, 3.2], ['reach', L, 3.5, 5], ['reach', R, 3.6, 4.9, 0.9]],
      keys: { yaw: [[1.9, 0], [2.4, 0.35], [3.1, 0.35], [3.45, 0]] },
    },
    Teodor: { mood: [[0, 'ask'], [1.1, 'ask'], [1.7, 'hurt']], keys: { pitch: [[1.1, 0], [1.9, 0.08]] } },
  },
  '1b6-0': {
    take: 'teodor-8gd8l',
    Teodor: { mood: [[0, 'hurt'], [0.4, 'resolve']], shake: [0.5, 1.3], keys: { pitch: [[0, 0.06], [0.6, -0.03]], lean: [[0.3, 0], [0.9, 0.03]] } },
    Ilse: { mood: 'urgent' },
  },
  '1b6-1': {
    take: 'ilse-gvjl6p',
    Ilse: {
      mood: [[0, 'urgent'], [3.3, 'urgent'], [3.8, 'plead'], [4.9, 'plead'], [5.5, 'tender']],
      do: [...both('spread', 1.25, 3.2, 0.8), ['aside', R, 3.85, 4.8], ['reach', L, 5.1, 6.9]],
      shake: [1.9, 2.9],
      keys: { pitch: dip(4.3) },
    },
    Teodor: { mood: [[0, 'resolve'], [2, 'resolve'], [3, 'hurt'], [4.4, 'hurt'], [5.2, 'torn']], keys: { yaw: [[4.4, 0], [5.3, 0.3]] } },
  },
  // The postern gate: Brannoc gives orders with his hands.
  '1b8-0': {
    take: 'brannoc-1fs9ty0',
    Brannoc: {
      mood: 'command',
      do: [['aside', R, 0.4, 1.6], ['chop', L, 1.9, 2.8, 0.9], ['aside', L, 3.25, 4.6]],
      keys: { yaw: [[0.2, 0], [0.55, 0.3], [1.5, 0.3], [1.9, 0]] },
    },
    Teodor: { mood: 'torn' },
    Guard: watch,
    Sentry: watch,
  },
  '1b8-1': {
    take: 'brannoc-code0d',
    Brannoc: { mood: 'command', do: [['fist', R, 0.45, 3.1]], keys: { pitch: dip(0.95), lean: [[0, 0], [0.5, 0.04]] } },
    Teodor: { mood: 'torn' },
    Guard: watch,
    Sentry: watch,
  },
  '1b8-2': {
    take: 'teodor-1kqjst0',
    Teodor: { mood: 'plead', do: both('offer', 0.5, 2), shake: [0.75, 1.7], keys: { roll: [[2, 0], [2.5, 0.07]] } },
    Brannoc: { mood: 'grave', keys: { pitch: [[1.6, 0], [2.3, 0.05]] } },
    Guard: watch,
    Sentry: watch,
  },
  '1b8-3': {
    take: 'brannoc-1l14rcy',
    Brannoc: {
      mood: [[0, 'grave'], [2, 'grave'], [2.4, 'command'], [4.2, 'command'], [4.6, 'wry'], [5, 'wry'], [5.3, 'command']],
      do: [['aside', L, 0.45, 2], ['fist', R, 2.45, 3.2], ['aside', R, 3.4, 4.2, 0.85], ['point', L, 5.15, 6.6]],
      keys: { pitch: dip(1.3, 5.65) },
    },
    Teodor: { mood: [[0, 'torn'], [5.4, 'torn'], [6.2, 'resolve']], keys: { pitch: [[2.3, 0], [3.2, 0.08], [5.4, 0.08], [6.1, -0.02]] } },
    Guard: watch,
    Sentry: watch,
  },
  '1e0-0': {
    take: 'teodor-10nwz3c',
    Teodor: { mood: 'sorrow', keys: { yaw: [[0, 0.4], [1.3, 0.4], [2.3, 0.15]], tremor: [[0, 0.3]] } },
    Brannoc: watch,
    Guard: watch,
    Sentry: watch,
  },
  '1e0-1': {
    take: 'brannoc-1qgzkzx',
    Brannoc: { mood: 'grave', do: [['offer', L, 0.7, 1.6, 0.6]], keys: { roll: [[0.5, 0], [1, 0.07]], shrug: [[0.8, 0], [1.1, 0.7], [1.6, 0.7], [2, 0]] } },
    Teodor: { mood: 'sorrow', keys: { yaw: [[0, 0.15], [1, 0]] } },
    Guard: watch,
    Sentry: watch,
  },
  '1e0-2': {
    Teodor: { mood: [[0, 'sorrow'], [1.2, 'hurt']], keys: { yaw: [[0.6, 0], [1.8, 0.3]] } },
    Brannoc: { mood: 'grave', keys: { pitch: [[1.2, 0], [1.9, 0.06]] } },
    Guard: watch,
    Sentry: watch,
  },
  // Millford: Hedda decides for the village before Teodor can answer.
  '2b1-0': {
    take: 'hedda-15upg75',
    Hedda: {
      mood: [[0, 'ask'], [2.4, 'ask'], [2.9, 'command']],
      do: [['offer', L, 0.4, 1.3, 0.7], ['point', L, 1.55, 2.5, 0.8], ['heart', R, 2.9, 3.45, 0.9], ['point', L, 3.5, 4.4, 0.8]],
      keys: { lean: [[0, 0.03], [1.4, 0.06], [2.7, 0.02]], pitch: dip(3.15) },
    },
    Teodor: { mood: [[0, 'neutral'], [2.8, 'neutral'], [3.6, 'torn']], keys: { yaw: [[3.4, 0], [4.3, 0.25]] } },
    Brannoc: watch,
  },
  '2b1-1': {
    take: 'teodor-sdkfsw',
    Teodor: { mood: 'hurt', shake: [0.35, 1.3], do: both('spread', 1.45, 2.4, 0.7), keys: { pitch: [[0, -0.08], [1.9, -0.08], [2.6, 0.02]] } },
    Hedda: { mood: 'tender' },
    Brannoc: watch,
  },
  '2b1-2': {
    take: 'hedda-1samzn1',
    Hedda: { mood: 'wry', shake: [0.3, 1.05], keys: { pitch: [[1.1, 0], [1.5, -0.05]], shrug: [[0.6, 0], [1, 0.8], [1.6, 0.8], [2.1, 0]] } },
    Teodor: { mood: [[0, 'torn'], [1.2, 'torn'], [1.8, 'ask']] },
    Brannoc: { mood: 'wry' },
  },
  '2b2-0': {
    take: 'brannoc-dshh88',
    Brannoc: { mood: 'command', do: [['up', L, 0.5, 2.3], ['fist', R, 3.05, 5.2]], keys: { pitch: [[0.4, 0], [0.9, -0.1], [2.2, -0.1], [2.6, 0]] } },
    Teodor: { mood: 'grave', keys: { pitch: [[0.9, 0], [1.5, -0.1], [2.4, -0.1], [2.9, 0], [4.6, 0], [4.76, 0.08], [5.1, 0]] } },
  },
  '2e0-0': {
    take: 'teodor-1wk9usj',
    Teodor: { mood: 'tender', do: [['aside', L, 0.5, 1.8, 0.7]], keys: { yaw: [[0, 0.45]] } },
    Brannoc: watch,
  },
  '2e0-1': {
    take: 'brannoc-91jiv0',
    Brannoc: { mood: 'grave', do: [['chop', L, 1.1, 2, 0.7]], keys: { pitch: dip(1.3), roll: [[0.2, 0], [0.7, 0.06]] } },
    Teodor: { mood: [[0, 'tender'], [1, 'tender'], [1.6, 'grave']], keys: { yaw: [[0, 0.45], [0.9, 0.45], [1.6, 0]] } },
  },
  '2e0-2': {
    take: 'teodor-6p4kz6',
    Teodor: { mood: [[0, 'command'], [1.7, 'command'], [2.2, 'tender']], do: [['offer', L, 0.9, 1.9, 0.8]], keys: { lean: [[0.2, 0], [0.8, 0.04]], pitch: dip(1.2) } },
    Brannoc: { mood: [[0, 'grave'], [1.6, 'grave'], [2.3, 'wry']], keys: { pitch: dip(2.3) } },
  },
  // The burning fields: Tam's grief comes out as blame.
  '3b1-0': {
    take: 'brannoc-1a298sb',
    Brannoc: { mood: 'command', do: [['aside', L, 0.9, 2.9], ['calm', R, 3.6, 5.6]], keys: { yaw: [[0.8, 0], [1.2, 0.3], [2.6, 0.3], [3.2, 0]] } },
    Tam: { mood: [[0, 'hurt'], [1.4, 'anger']], keys: { yaw: [[1, 0], [1.6, 0.4]] } },
  },
  '3b1-1': {
    take: 'tam-k52sdu',
    Tam: {
      mood: [[0, 'anger'], [1.9, 'anger'], [2.4, 'plead'], [4.1, 'plead'], [4.5, 'anger'], [6.2, 'anger'], [6.8, 'sorrow']],
      do: [['aside', R, 0.35, 1.9], ...both('spread', 2.4, 4.1), ['point', L, 4.45, 6.1], ...both('spread', 6.6, 7.9, 0.8)],
      shake: [6.5, 7.6],
      keys: { yaw: [[0.2, 0], [0.5, 0.35], [1.6, 0.35], [2.1, 0]], lean: [[4.3, 0], [4.7, 0.05], [6.1, 0.05], [6.6, 0]], pitch: [[7.3, 0], [8, 0.1]] },
    },
    Brannoc: { mood: 'grave', keys: { pitch: [[4.6, 0], [5.2, 0.06]] } },
  },
  '3b2-0': {
    take: 'teodor-1rwoe96',
    Teodor: { mood: [[0, 'hurt'], [0.4, 'plead']], do: [['aside', R, 0.5, 1.8, 0.8], ['heart', L, 2, 3, 0.9]], shake: [1.85, 2.6] },
    Tam: { mood: 'anger' },
  },
  '3b2-1': {
    take: 'tam-1awdmfu',
    Tam: { mood: [[0, 'stung'], [0.8, 'anger'], [2.8, 'anger'], [3.5, 'sorrow']], do: [['heart', R, 1, 1.9, 0.9], ['chop', L, 2.1, 3.2]], keys: { lean: [[0.9, 0], [1.3, 0.05]] } },
    Teodor: { mood: [[0, 'hurt'], [1.4, 'hurt'], [2.2, 'sorrow']], keys: { pitch: [[1.9, 0], [2.7, 0.1]] } },
  },
  // The road north: the horse changes hands. Each keeps one hand on the rein.
  '3e0-0': { Teodor: { mood: 'tender' }, Tam: { mood: [[0, 'anger'], [2.4, 'anger'], [3.2, 'ask']] } },
  '3e0-1': {
    take: 'teodor-1ff464i',
    Teodor: { mood: 'tender', do: [['offer', L, 0.4, 1.6, 0.7]], keys: { pitch: dip(0.7) } },
    Tam: { mood: [[0, 'ask'], [1.5, 'ask'], [2.3, 'hurt']] },
  },
  '3e0-2': {
    take: 'tam-1wo2qrx',
    Tam: { mood: [[0, 'ask'], [1.2, 'plead']], shake: [0.4, 1.3], do: [['offer', R, 0.7, 2.4, 0.7]], keys: { lean: [[0, 0], [0.6, -0.03]] } },
    Teodor: { mood: 'tender' },
  },
  '3e0-3': {
    take: 'teodor-13dif3i',
    Teodor: { mood: 'tender', keys: { pitch: dip(0.7) } },
    Tam: { mood: [[0, 'ask'], [0.9, 'ask'], [1.6, 'tender']], keys: { pitch: [[1.3, 0], [2, 0.1]] } },
  },
  // The throne room: Mardek flatters, slips, and covers it with a bow.
  '3e1-0': {
    take: 'mardek-1f2sovd',
    Mardek: {
      mood: 'sly',
      do: [['offer', L, 0.5, 1.9, 0.8], ['heart', R, 2.2, 3.2, 0.75], ...both('spread', 4.95, 6.5, 0.8), ['offer', L, 6.9, 9.3]],
      shake: [4.9, 5.7],
      keys: { pitch: [[2.1, 0], [2.5, 0.12], [3.2, 0]], lean: [[6.6, 0], [7.2, 0.04]] },
    },
    Varen: { mood: [[0, 'grave'], [1.2, 'grave'], [1.7, 'ask'], [2.4, 'anger']], keys: { lean: [[1.4, 0], [2, 0.04]] } },
  },
  '3e1-1': {
    take: 'varen-kqza6e',
    Varen: { mood: 'anger', do: [['point', R, 0.3, 1], ...both('spread', 1.3, 2.4, 0.9), ['chop', R, 2.7, 4.8]], shake: [2.65, 3.4], keys: { lean: [[0, 0.02], [1.2, 0.05]] } },
    Mardek: { mood: [[0, 'sly'], [0.5, 'ask'], [2.4, 'ask'], [3, 'sly']], keys: { lean: [[0.3, 0], [0.8, -0.04]], pitch: [[2.6, 0], [3.2, 0.08]] } },
  },
  '3e2-0': {
    take: 'mardek-1gdcnf8',
    Mardek: {
      mood: [[0, 'anger'], [2.1, 'anger'], [2.7, 'sly'], [4.6, 'sly'], [5, 'command']],
      do: [['fist', R, 0.6, 2.2], ['offer', L, 2.9, 4.6, 0.8], ['heart', R, 6.3, 6.95, 0.8], ['offer', L, 6.9, 8]],
      keys: { pitch: [[2.6, 0], [3, 0.12], [4.4, 0.1], [4.9, 0]], yaw: [[1.9, 0], [2.3, 0.25], [2.8, 0]] },
    },
    Varen: { mood: [[0, 'anger'], [3.6, 'anger'], [4.6, 'hurt']], keys: { yaw: [[3.8, 0], [5, 0.3]] } },
  },
  '3e2-1': {
    take: 'mardek-1g0a863',
    Mardek: { mood: 'sly', do: [['offer', L, 0.6, 1.8, 0.6], ['calm', R, 4.7, 6.4, 0.9]], keys: { pitch: [[4.4, 0], [5, 0.08]], roll: [[2, 0], [2.6, 0.07]] } },
    Varen: { mood: [[0, 'hurt'], [2.5, 'hurt'], [3.2, 'stung'], [4.6, 'stung'], [5.6, 'sorrow']], keys: { tremor: [[2.7, 0], [3.5, 0.6]] } },
  },
  '3e2-2': { take: 'varen-1y7eska', Varen: { mood: 'sorrow', keys: { pitch: [[0, -0.1]], tremor: [[0, 0.5]] } } },
  '3e2-3': { take: 'varen-ockt2r', Varen: { mood: 'sorrow', keys: { pitch: [[0, -0.08]], tremor: [[0, 0.7]], yaw: [[1.6, 0], [2.5, 0.3]] } } },
  // Greywater: Brannoc points the way, then owns up.
  '4b1-0': {
    take: 'brannoc-12ir7x6',
    Brannoc: { mood: 'command', do: [['aside', L, 0.6, 2], ['aside', R, 2.5, 3.8], ['calm', R, 4.1, 5.4, 0.9]], shake: [4.05, 4.8] },
    Teodor: { mood: [[0, 'ask'], [2.2, 'torn']] },
  },
  '4b1-1': {
    take: 'teodor-1o0aelq',
    Teodor: { mood: 'ask', do: [['offer', R, 0.45, 1.3, 0.6]], keys: { roll: [[0.2, 0], [0.7, 0.07]], lean: [[0.2, 0], [0.8, 0.03]] } },
    Brannoc: { mood: [[0, 'command'], [0.9, 'grave']], keys: { yaw: [[1, 0], [1.7, 0.3]] } },
  },
  '4b1-2': {
    take: 'brannoc-17at0vb',
    // He cannot look at the boy until the last three words.
    Brannoc: {
      mood: [[0, 'grave'], [1.9, 'grave'], [2.5, 'hurt']],
      do: [['heart', R, 0.45, 1.2, 0.8]],
      keys: { yaw: [[0, 0.3], [0.6, 0.3], [1.3, 0.12], [2.3, 0]], pitch: [[2.9, 0], [3.5, 0.08]] },
    },
    Teodor: { mood: [[0, 'ask'], [1.4, 'ask'], [2, 'hurt']] },
  },
  '4e0-0': {
    take: 'teodor-12arfk',
    Teodor: { mood: 'zeal', do: [['aside', L, 0.4, 1.4, 0.8], ...both('up', 1.7, 3), ...both('offer', 3.3, 4.9, 1.1)], keys: { lean: [[1.5, 0], [2, 0.03]] } },
    Brannoc: { mood: 'grave', keys: { pitch: [[2.4, 0], [3.2, 0.06]] } },
  },
  '4e0-1': {
    take: 'brannoc-6dmglk',
    Brannoc: { mood: [[0, 'grave'], [1.8, 'grave'], [2.2, 'wry']], do: [['aside', L, 0.5, 1.7, 0.7]], keys: { pitch: dip(1.3), roll: [[1.9, 0], [2.3, 0.05]] } },
    Teodor: { mood: [[0, 'zeal'], [0.9, 'zeal'], [1.7, 'torn']], keys: { pitch: [[1.4, 0], [2.2, 0.08]] } },
  },
  '4e1-0': {
    take: 'brannoc-lp6itf',
    Brannoc: {
      mood: [[0, 'grave'], [2.9, 'grave'], [3.4, 'wry'], [5.2, 'wry'], [5.8, 'tender']],
      shake: [1.2, 2],
      do: [['chop', L, 3.9, 5.2, 0.8], ['reach', L, 5.7, 7.6, 0.8]],
      keys: { pitch: dip(4.85), lean: [[5.3, 0], [6, 0.04]] },
    },
    Teodor: { mood: [[0, 'torn'], [2.2, 'torn'], [2.9, 'hurt'], [5.6, 'hurt'], [6.4, 'tender']], keys: { yaw: [[2.2, 0], [3, 0.25], [5.6, 0.25], [6.4, 0]] } },
  },
};

// Teodor's painted mouth turns up at rest. His sad lines need the corners pulled further.
const frown = { Teodor: 2.6 };
const channels = ['brow', 'inner', 'heavy', 'squint', 'smile', 'gazeY', 'pitch', 'roll', 'away', 'lean', 'slump', 'fist', 'breath'];
function curve(keys, e) {
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1][0] <= e) i++;
  const [t0, v0] = keys[i],
    next = keys[i + 1];
  return next && e > t0 ? v0 + (next[1] - v0) * ease(e, t0, next[0]) : v0;
}
function feeling(mood, e) {
  const out = {};
  const keys = typeof mood === 'string' ? [[0, mood]] : mood;
  for (const c of channels) out[c] = curve(keys.map(([t, name]) => [t, moods[name][c] ?? (c === 'breath' ? 1 : 0)]), e);
  return out;
}

// The jaw track is loud where the vowels are. Its peaks are the stressed
// syllables; its gaps are the breaths between phrases.
const cache = new Map();
export function prosody(voice) {
  if (cache.has(voice)) return cache.get(voice);
  const track = tracks[voice];
  if (!Array.isArray(track)) return null;
  const open = track.map((f) => f[0] / 100);
  const smooth = open.map((_, i) => (open[i - 1] ?? 0) * 0.25 + open[i] * 0.5 + (open[i + 1] ?? 0) * 0.25);
  const top = max(...smooth, 0.01);
  const peaks = [];
  smooth.forEach((v, i) => {
    if (v > 0.42 * top && v >= (smooth[i - 1] ?? 0) && v > (smooth[i + 1] ?? 0)) peaks.push({ at: i / 24, weight: v / top });
  });
  const beats = [];
  for (const p of peaks.sort((a, b) => b.weight - a.weight)) if (beats.every((b) => Math.abs(b.at - p.at) > 0.36)) beats.push(p);
  const voiced = open.map((_, i) => (open.slice(max(0, i - 5), i + 6).some((v) => v > 0.1) ? 1 : 0));
  const sample = (list, e) => {
    const x = max(0, e * 24),
      i = floor(x);
    return (list[i] ?? 0) + ((list[i + 1] ?? 0) - (list[i] ?? 0)) * (x - i);
  };
  const result = {
    beats,
    // The stroke arrives a little before the vowel and settles after it.
    stress(e) {
      let sum = 0;
      for (const b of beats) {
        const x = e - b.at + 0.07;
        sum += b.weight * (x < 0 ? ease(x, -0.17, 0) : exp(-x / 0.26));
      }
      return min(1.25, sum);
    },
    speaking: (e) => (sample(voiced, e - 0.12) + sample(voiced, e) + sample(voiced, e + 0.12)) / 3,
  };
  cache.set(voice, result);
  return result;
}

// Legs follow the ground covered, so the feet do not slide. phase is half
// a turn per step; the hips fall as the legs split and rise as they pass.
export function gait(travel, turn, height) {
  const step = 0.3 * height,
    going = ease(travel, 0, 0.12 * height);
  // Two small steps carry the turn on the spot before the stride opens.
  const pivot = sin(PI * turn) * (1 - going);
  const phase = (PI * travel) / step + 2 * PI * ease(turn, 0.1, 0.95) * 0.999;
  const reach = 0.31 * going + 0.1 * pivot;
  const legs = [R, L].map((side) => {
    const forward = side * sin(phase),
      lifting = max(0, side * cos(phase));
    return { side, thigh: -forward * reach - 0.1 * lifting * (going + pivot), knee: (0.72 * going + 0.5 * pivot) * lifting * lifting + 0.07 * going * max(0, forward) };
  });
  return {
    going,
    legs,
    phase,
    drop: -0.49 * (1 - cos(reach)) * sin(phase) ** 2,
    sway: -0.011 * cos(phase) * (going + pivot),
    twist: 0.075 * sin(phase) * going,
  };
}

const none = { arms: [], gait: null };
for (const key of ['nod', 'brow', 'inner', 'squint', 'smile', 'gazeX', 'gazeY', 'pitch', 'yaw', 'roll', 'lean', 'twist', 'bend', 'shift', 'shrug', 'hunch', 'fist', 'tremor', 'swing']) none[key] = 0;
none.breath = 1;
export const idle = none;

export function perform(name, action, t) {
  const { cue, calm, talk, look = 0 } = action;
  const scene = cue && notes[cue.id];
  const note = scene && (!scene.take || scene.take === cue.voice) ? scene[name] : null;
  if (!note) return null;
  // Reduced motion keeps the feeling and one held gesture, without the beats.
  const e = calm ? 1.6 : (action.elapsed ?? 0),
    seed = name.charCodeAt(0) * 7.3 + name.charCodeAt(2);
  const m = feeling(note.mood ?? 'neutral', e);
  const key = (channel) => (note.keys?.[channel] ? curve(note.keys[channel], e) : 0);
  for (const c of channels) m[c] += key(c);
  if (m.smile < 0) m.smile = max(-2.4, m.smile * (frown[name] ?? 1));
  const voice = talk && !calm ? prosody(cue.voice) : null;
  const stress = voice?.stress(e) ?? 0,
    speaking = voice?.speaking(e) ?? 0;
  const from = -sign(look) || 1;
  const live = calm ? 0 : 1;

  // Eyes rest on a point and jump to the next. Upset people look away more.
  let at = 0,
    slot = 0,
    span;
  while (at + (span = 0.55 + 1.7 * hash(seed + slot * 3.1)) < e) {
    at += span;
    slot++;
  }
  const aim = (k) => {
    const averted = hash(seed + k * 7.7) < 0.12 + 0.75 * m.away;
    return averted ? [from * (0.2 + 0.25 * hash(seed + k)), 0.25 + m.gazeY] : [0.07 * (hash(seed + k * 1.9) - 0.5), m.gazeY * 0.4];
  };
  const [x0, y0] = slot ? aim(slot - 1) : aim(0),
    [x1, y1] = aim(slot),
    jump = ease(e - at, 0, 0.07);
  const gazeX = (x0 + (x1 - x0) * jump) * live + key('gazeX') * from,
    gazeY = (y0 + (y1 - y0) * jump) * live;
  // A blink hides every large jump, and another comes every few seconds.
  const shut = (x) => (x < 0 ? 0 : x < 0.06 ? x / 0.06 : 1 - ease(x, 0.07, 0.23));
  const every = 3.4 / (0.6 + 0.4 * m.breath),
    blink = live * max(Math.abs(x1 - x0) + Math.abs(y1 - y0) > 0.18 ? shut(e - at + 0.02) : 0, shut(((e + seed) % every) - 0.5));

  const shake = note.shake && !calm ? ease(e, note.shake[0], note.shake[0] + 0.15) * (1 - ease(e, note.shake[1] - 0.2, note.shake[1])) * sin((e - note.shake[0]) * 13.5) : 0;
  const walk = note.walk && action.travel !== undefined ? gait(action.travel, action.turn ?? 0, action.height ?? 1.85) : null;
  const going = walk?.going ?? 0;
  // Weight settles on one leg, then the other, every few seconds.
  const lean = (k) => (hash(k + seed) > 0.5 ? 1 : -1),
    beat = (t + seed) / 4.3,
    shift = live * (1 - going) * 0.011 * (lean(floor(beat)) + (lean(floor(beat) + 1) - lean(floor(beat))) * ease(beat % 1, 0.78, 1));

  const arms = [];
  for (const [kind, side, start, end, size = 1] of note.do ?? []) {
    const weight = calm ? (e >= start && e <= end ? 1 : 0) : ease(e, start - 0.4, start) * (1 - ease(e, end, end + 0.6));
    if (weight <= 0) continue;
    const g = gestures[kind],
      beat = stress * size;
    // Lifted in an arc: the hand drops back through the low point as it leaves.
    const raise = 0.045 * (1 - weight) * weight * 4;
    arms.push({
      side,
      weight: weight * (0.86 + 0.14 * min(1, size)),
      palm: g.palm * weight,
      curl: g.curl * weight,
      at: [
        side * (g.at[0] * (0.75 + 0.25 * size) + g.push[0] * beat) + live * 0.004 * drift(t * 0.9, seed + side),
        g.at[1] - (1 - size) * 0.03 + g.push[1] * beat + raise + live * 0.003 * drift(t * 0.7, seed + 4 + side),
        g.at[2] * (0.8 + 0.2 * size) + g.push[2] * beat,
      ],
    });
  }
  const turned = m.away * 0.42 * from + key('yaw') * from;
  return {
    arms,
    gait: walk,
    breath: m.breath,
    // The chin dips on the stressed word and floats up while the phrase runs.
    nod: 0.075 * stress - 0.03 * speaking + live * 0.012 * drift(t * 0.8, seed),
    brow: m.brow + (m.inner >= 0 ? 0.9 : -0.5) * stress,
    inner: m.inner + 0.25 * stress * sign(m.inner),
    squint: m.squint,
    smile: m.smile,
    heavy: m.heavy,
    lid: max(blink, m.heavy),
    gazeX,
    gazeY,
    pitch: m.pitch + 0.05 * going,
    yaw: turned + 0.1 * shake + live * 0.02 * drift(t * 0.5, seed + 9) + 0.3 * gazeX * live + (walk ? 0.45 * sin(PI * (action.turn ?? 0)) : 0),
    roll: m.roll + 0.03 * shake + live * 0.012 * drift(t * 0.4, seed + 17),
    lean: m.lean + 0.02 * stress * sign(m.lean || 1) + 0.07 * going,
    twist: 0.35 * turned + (walk?.twist ?? 0),
    bend: -shift * 2.2,
    shift: shift + (walk?.sway ?? 0),
    shrug: 0.5 * m.slump + key('shrug'),
    hunch: m.slump,
    fist: m.fist,
    tremor: live * key('tremor'),
    swing: going,
  };
}
