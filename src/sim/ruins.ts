// What village buildings leave when they give way. The parts of a model that is cut are listed in ruinCells.ts, `RUINS` holds the box each of them gets in the battle.
import { CELLS, type Cell, type CutKind } from './ruinCells.ts';
import type { BuildingKind, Kind, Q4, V3 } from './model.ts';

/** Where a part was in the whole building, from the ground in the middle: length along x of its own frame, thickness along y. */
export interface Ruin { at: V3; turn: Q4; size: V3 }
export type RuinName = `${CutKind}-${number}`;
/** The part a name stands for. Names come out of saves, so anything may be asked. */
export function ruinOf(name: unknown): { kind: CutKind; i: number; cell: Cell; box: Ruin } | undefined {
  const m = typeof name === 'string' ? /^([a-z]+)-(\d{1,2})$/.exec(name) : null, kind = m?.[1] as CutKind, i = m ? +m[2] : -1;
  return m && Object.hasOwn(CELLS, kind) && CELLS[kind][i] && RUINS[kind][i] ? { kind, i, cell: CELLS[kind][i], box: RUINS[kind][i] } : undefined;
}
/** Boards, straw and plaster with a lot of air between them, kg. */
export const ruinMass = ([x, y, z]: V3) => Math.min(45, Math.max(8, x * y * z * 90));
/** The share of a plank's price each part is worth to whoever carts it off. */
export const RUIN_SHARE = 0.35;

/** Loose material of the buildings that are drawn from single stones and boards. `at` is measured like in `RUINS`. */
export interface Loose { stage: 1 | 2 | 3; kind: 'log' | 'board' | 'stone'; type: Kind; size: V3; at: V3; /** lies along x or z instead of standing up */ lies?: 'x' | 'z' }
const around = (n: number, x: number, z: number, y: number, one: (i: number, x: number, z: number) => Omit<Loose, 'at' | 'stage'>, stage: Loose['stage']): Loose[] => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * Math.PI * 2, at: V3 = [Math.cos(a) * x, y + 0.02 * i, Math.sin(a) * z - 0.36]; return { stage, at, ...one(i, at[0], at[2]) }; });
const ashlar = (i: number): Omit<Loose, 'at' | 'stage'> => ({ kind: 'stone', type: 'stone', size: [0.44 + 0.05 * (i % 3), 0.24 + 0.02 * (i % 2), 0.3] });
export const LOOSE: Record<Exclude<BuildingKind, CutKind>, Loose[]> = {
  // merlons and the boards of the platform, then the upper courses, then the rest of the hall
  barracks: [
    ...around(4, 1.25, 0.8, 1.95, ashlar, 1), { stage: 1, kind: 'board', type: 'plank', size: [1.7, 0.08, 0.4], at: [0.1, 1.7, -0.36] },
    ...around(5, 1.3, 0.85, 1.05, ashlar, 2), { stage: 2, kind: 'board', type: 'plank', size: [1.5, 0.08, 0.42], at: [-0.2, 1.2, -0.3] },
    ...around(7, 1.25, 0.8, 0.35, ashlar, 3), { stage: 3, kind: 'log', type: 'beam', size: [0.08, 1.6, 0.08], at: [0.2, 0.75, -0.4], lies: 'x' }, { stage: 3, kind: 'board', type: 'plank', size: [0.95, 0.07, 0.5], at: [-0.2, 0.9, 0.55] },
  ],
  // fence rails and the boards round the beds
  farm: [
    { stage: 1, kind: 'log', type: 'post', size: [0.045, 1.25, 0.045], at: [-1.45, 0.42, 0.5], lies: 'z' }, { stage: 1, kind: 'log', type: 'post', size: [0.045, 1.15, 0.045], at: [0.7, 0.42, -1.25], lies: 'x' },
    { stage: 2, kind: 'log', type: 'post', size: [0.045, 1.2, 0.045], at: [1.45, 0.42, -0.4], lies: 'z' }, { stage: 2, kind: 'board', type: 'plank', size: [1.15, 0.05, 0.17], at: [-0.8, 0.3, 1.2] },
    { stage: 3, kind: 'log', type: 'post', size: [0.045, 1.3, 0.045], at: [-0.8, 0.35, -1.2], lies: 'x' }, { stage: 3, kind: 'log', type: 'post', size: [0.045, 1.1, 0.045], at: [1.4, 0.35, 0.7], lies: 'z' },
    { stage: 3, kind: 'board', type: 'plank', size: [1.2, 0.05, 0.17], at: [0.8, 0.2, 0.1] }, { stage: 3, kind: 'board', type: 'plank', size: [1.1, 0.05, 0.17], at: [-0.8, 0.2, 0.2] },
  ],
  // the frame the logs lean on, and stones of the kerb
  pile: [
    { stage: 1, kind: 'log', type: 'post', size: [0.05, 0.9, 0.05], at: [-1.0, 0.5, -0.95] },
    { stage: 2, kind: 'log', type: 'post', size: [0.05, 0.9, 0.05], at: [0, 0.5, -0.95] },
    { stage: 3, kind: 'log', type: 'post', size: [0.045, 1.1, 0.045], at: [-0.5, 0.5, -0.9], lies: 'x' }, { stage: 3, kind: 'stone', type: 'stone', size: [0.42, 0.18, 0.2], at: [0.9, 0.3, 0.9] }, { stage: 3, kind: 'stone', type: 'stone', size: [0.42, 0.18, 0.2], at: [-0.8, 0.3, 1.0] },
  ],
};

// Everything below is written by scripts/fit-ruins.ts.
export const RUINS: Record<CutKind, Ruin[]> = {
  house: [
    { at: [-0.663, 2.034, -0.54], turn: [0.2706, -0.6533, 0.2706, 0.6533], size: [1.031, 0.145, 1.537] }, // 1 slide
    { at: [-0.647, 2.05, 0.559], turn: [0.2706, -0.6533, 0.2706, 0.6533], size: [0.976, 0.145, 1.56] }, // 1 drop
    { at: [0.664, 2.096, -0.548], turn: [0.2706, 0.6533, -0.2706, 0.6533], size: [1.01, 0.194, 1.565] }, // 1 drop
    { at: [0.639, 2.074, 0.528], turn: [0.2706, 0.6533, -0.2706, 0.6533], size: [1.026, 0.158, 1.578] }, // 1 slide
    { at: [0.292, 2.804, -0.847], turn: [0.7071, 0, 0, 0.7071], size: [0.353, 0.127, 0.511] }, // 1 stack
    { at: [0, 1.582, -0.896], turn: [0.7071, 0, 0, 0.7071], size: [2.057, 0.138, 1.529] }, // 2 in
    { at: [0, 1.494, 0.869], turn: [0.7071, 0, 0, 0.7071], size: [2.109, 0.193, 1.384] }, // 2 out
    { at: [-1.106, 1.057, -0.001], turn: [-0.5, -0.5, 0.5, -0.5], size: [1.291, 0.08, 0.599] }, // 2 in
    { at: [1.113, 1.066, 0.024], turn: [-0.5, -0.5, 0.5, -0.5], size: [1.324, 0.08, 0.576] }, // 2 out
    { at: [0.07, 1.134, 0.45], turn: [0, 0, 0, 1], size: [0.72, 0.27, 0.392] }, // 2 drop
    { at: [-0.001, 0.414, -0.862], turn: [0.7071, 0, 0, 0.7071], size: [2.083, 0.181, 0.755] }, // 3 out
    { at: [0.002, 0.423, 0.909], turn: [0.7071, 0, 0, 0.7071], size: [2.082, 0.214, 0.753] }, // 3 out
    { at: [-1, 0.413, 0.003], turn: [-0.5, -0.5, 0.5, -0.5], size: [1.301, 0.182, 0.741] }, // 3 out
    { at: [0.986, 0.413, -0.012], turn: [-0.5, -0.5, 0.5, -0.5], size: [1.341, 0.201, 0.755] }, // 3 out
    { at: [-0.003, 0.011, -0.014], turn: [0, 0, 0, 1], size: [1.528, 0.08, 1.416] }, // 3 drop
  ],
  store: [
    { at: [-0.609, 1.94, -0.498], turn: [0.2706, -0.6533, 0.2706, 0.6533], size: [0.987, 0.1, 1.5] }, // 1 slide
    { at: [-0.569, 2.014, 0.445], turn: [0.2706, -0.6533, 0.2706, 0.6533], size: [0.805, 0.127, 1.692] }, // 1 drop
    { at: [0.596, 1.954, -0.521], turn: [0.2706, 0.6533, -0.2706, 0.6533], size: [0.934, 0.101, 1.545] }, // 1 drop
    { at: [0.564, 2.054, 0.436], turn: [0.2706, 0.6533, -0.2706, 0.6533], size: [0.818, 0.154, 1.714] }, // 1 slide
    { at: [-0.001, 1.432, -0.757], turn: [0.7071, 0, 0, 0.7071], size: [1.859, 0.208, 1.337] }, // 2 in
    { at: [-0.011, 1.461, 0.755], turn: [0.7071, 0, 0, 0.7071], size: [1.837, 0.251, 1.277] }, // 2 out
    { at: [-0.855, 1.15, 0.014], turn: [-0.5, -0.5, 0.5, -0.5], size: [0.982, 0.226, 0.791] }, // 2 in
    { at: [0.91, 1.046, -0.015], turn: [-0.5, -0.5, 0.5, -0.5], size: [1.032, 0.16, 0.6] }, // 2 out
    { at: [-0.001, 1.728, 0.495], turn: [0, 0, 0, 1], size: [1.143, 0.195, 0.214] }, // 2 drop
    { at: [0.021, 0.39, -0.644], turn: [0.7071, 0, 0, 0.7071], size: [1.574, 0.166, 0.704] }, // 3 out
    { at: [-0.014, 0.389, 0.793], turn: [0.7071, 0, 0, 0.7071], size: [1.689, 0.297, 0.71] }, // 3 out
    { at: [-0.797, 0.376, -0.014], turn: [-0.5, -0.5, 0.5, -0.5], size: [1.069, 0.157, 0.677] }, // 3 out
    { at: [0.778, 0.399, 0.022], turn: [-0.5, -0.5, 0.5, -0.5], size: [1.023, 0.161, 0.72] }, // 3 out
    { at: [0.017, 0.007, -0.007], turn: [0, 0, 0, 1], size: [1.203, 0.08, 1.061] }, // 3 drop
  ],
  healer: [
    { at: [-0.427, 1.661, -0.95], turn: [0.2252, -0.7336, 0.2884, 0.5727], size: [0.986, 0.207, 1.811] }, // 1 slide
    { at: [-0.689, 1.579, 0.185], turn: [0.2252, -0.7336, 0.2884, 0.5727], size: [1.207, 0.124, 1.376] }, // 1 drop
    { at: [0.726, 1.784, -0.724], turn: [0.2884, 0.5727, -0.2252, 0.7336], size: [1.084, 0.226, 1.586] }, // 1 drop
    { at: [0.574, 1.585, 0.441], turn: [0.2884, 0.5727, -0.2252, 0.7336], size: [1.108, 0.167, 1.495] }, // 1 slide
    { at: [0.37, 2.499, -1.063], turn: [0.7018, -0.0864, 0.0864, 0.7018], size: [0.189, 0.152, 0.194] }, // 1 stack
    { at: [0.365, 1.291, -1.174], turn: [0.7018, -0.0864, 0.0864, 0.7018], size: [1.427, 0.234, 1.139] }, // 2 in
    { at: [-0.098, 1.203, 0.74], turn: [0.7018, -0.0864, 0.0864, 0.7018], size: [1.826, 0.364, 1.064] }, // 2 out
    { at: [-0.874, 0.914, -0.545], turn: [0.5574, 0.4352, -0.4352, 0.5574], size: [1.203, 0.323, 0.526] }, // 2 in
    { at: [1.089, 0.897, -0.056], turn: [0.5574, 0.4352, -0.4352, 0.5574], size: [1.398, 0.198, 0.483] }, // 2 out
    { at: [-0.279, 1.315, -0.366], turn: [0, 0, 0, 1], size: [0.726, 0.728, 1.458] }, // 2 drop
    { at: [0.375, 0.369, -1.146], turn: [0.7018, -0.0864, 0.0864, 0.7018], size: [1.418, 0.219, 0.669] }, // 3 out
    { at: [-0.059, 0.332, 0.691], turn: [0.7018, -0.0864, 0.0864, 0.7018], size: [1.886, 0.316, 0.601] }, // 3 out
    { at: [-0.903, 0.372, -0.502], turn: [0.5574, 0.4352, -0.4352, 0.5574], size: [1.291, 0.287, 0.675] }, // 3 out
    { at: [1.019, 0.367, -0.036], turn: [0.5574, 0.4352, -0.4352, 0.5574], size: [1.371, 0.281, 0.672] }, // 3 out
    { at: [-0.072, 0.355, -0.314], turn: [0, 0, 0, 1], size: [1.335, 0.387, 1.507] }, // 3 drop
  ],
  study: [
    { at: [0.546, 1.727, -0.531], turn: [0, 0.9145, -0.4046, 0], size: [1.038, 0.082, 1.338] }, // 1 slide
    { at: [-0.6, 1.737, -0.523], turn: [0, 0.9145, -0.4046, 0], size: [1.061, 0.083, 1.346] }, // 1 drop
    { at: [0.561, 1.741, 0.512], turn: [0.4046, 0, 0, 0.9145], size: [1.001, 0.08, 1.395] }, // 1 drop
    { at: [-0.561, 1.808, 0.565], turn: [0.4046, 0, 0, 0.9145], size: [1.137, 0.17, 1.391] }, // 1 slide
    { at: [0.945, 1.345, 0.005], turn: [0.5, -0.5, 0.5, 0.5], size: [1.639, 0.138, 1.285] }, // 2 in
    { at: [-1.003, 1.322, 0.005], turn: [0.5, -0.5, 0.5, 0.5], size: [1.635, 0.189, 1.24] }, // 2 out
    { at: [-0.007, 0.93, -0.696], turn: [0.7071, 0, 0, 0.7071], size: [1.5, 0.232, 0.548] }, // 2 in
    { at: [0.008, 0.943, 0.714], turn: [0.7071, 0, 0, 0.7071], size: [1.625, 0.241, 0.53] }, // 2 out
    { at: [-0.021, 1.665, 0.013], turn: [0, 0, 0, 1], size: [1.52, 0.532, 1.029] }, // 2 drop
    { at: [0.94, 0.359, 0.004], turn: [0.5, -0.5, 0.5, 0.5], size: [1.64, 0.129, 0.659] }, // 3 out
    { at: [-0.979, 0.367, 0.005], turn: [0.5, -0.5, 0.5, 0.5], size: [1.635, 0.184, 0.675] }, // 3 out
    { at: [-0.019, 0.361, -0.705], turn: [0.7071, 0, 0, 0.7071], size: [1.463, 0.222, 0.663] }, // 3 out
    { at: [0.014, 0.38, 0.71], turn: [0.7071, 0, 0, 0.7071], size: [1.645, 0.241, 0.698] }, // 3 out
    { at: [-0.001, 0.216, -0.012], turn: [0, 0, 0, 1], size: [1.559, 0.237, 1.004] }, // 3 drop
  ],
  lumber: [
    { at: [-0.747, 1.729, -0.012], turn: [0.2058, 0, 0, 0.9786], size: [0.728, 0.104, 1.857] }, // 1 slide
    { at: [-0.007, 1.732, -0.041], turn: [0.2058, 0, 0, 0.9786], size: [0.752, 0.095, 1.958] }, // 1 drop
    { at: [0.766, 1.72, 0.006], turn: [0.2058, 0, 0, 0.9786], size: [0.724, 0.103, 2.007] }, // 1 slide
    { at: [-0.01, 1.371, -0.807], turn: [0.7071, 0, 0, 0.7071], size: [1.798, 0.235, 1.141] }, // 2 out
    { at: [-0.813, 1.34, 0.122], turn: [-0.5, -0.5, 0.5, -0.5], size: [1.325, 0.22, 0.965] }, // 2 in
    { at: [0.782, 1.277, 0.131], turn: [-0.5, -0.5, 0.5, -0.5], size: [1.413, 0.268, 1.02] }, // 2 out
    { at: [0.028, 1.301, 0.128], turn: [0, 0, 0, 1], size: [1.034, 0.607, 1.425] }, // 2 drop
    { at: [0.013, 0.415, -0.806], turn: [0.7071, 0, 0, 0.7071], size: [1.772, 0.246, 0.75] }, // 3 out
    { at: [-0.783, 0.406, 0.101], turn: [-0.5, -0.5, 0.5, -0.5], size: [1.397, 0.237, 0.734] }, // 3 out
    { at: [0.77, 0.412, 0.171], turn: [-0.5, -0.5, 0.5, -0.5], size: [1.327, 0.248, 0.73] }, // 3 out
    { at: [0.034, 0.418, 0.137], turn: [0, 0, 0, 1], size: [1.057, 0.452, 1.388] }, // 3 drop
  ],
  quarry: [
    { at: [0.589, 1.971, -0.103], turn: [-0.5, -0.5, 0.5, -0.5], size: [1.501, 0.447, 0.73] }, // 1 out
    { at: [0.594, 1.199, -0.507], turn: [-0.5, -0.5, 0.5, -0.5], size: [0.929, 0.52, 0.822] }, // 2 out
    { at: [0.552, 0.44, -0.054], turn: [-0.5, -0.5, 0.5, -0.5], size: [1.834, 0.586, 0.734] }, // 3 out
    { at: [-0.539, 0.591, 0.544], turn: [0, 0, 0, 1], size: [1.006, 0.604, 0.837] }, // 3 drop
    { at: [-0.558, 0.418, -0.481], turn: [0, 0, 0, 1], size: [1.04, 0.427, 1.091] }, // 3 drop
  ],
};
