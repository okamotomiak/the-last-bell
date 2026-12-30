// What each graphics setting asks for, in one place. Everything that draws reads `graphics.now` when it needs it and never keeps a copy.
// Pictures only: nothing here may change the simulation, a save or what a replay shows happening.

/** 0 cheapest … 3 richest, the same scale for every setting. */
export type Step = 0 | 1 | 2 | 3;
export interface Graphics {
  /** how near somebody has to be for each model, and whether the detailed ones may load: low, adaptive, high, cinematic */
  detail: Step;
  /** reduced, standard, high, highest available */
  textures: Step;
  /** basic, soft, detailed, enhanced */
  shadows: Step;
  /** minimal, reduced, full, enhanced */
  occlusion: Step;
  /** sky only, reduced, dynamic, high quality */
  reflections: Step;
  /** mist, dust and sun shafts: minimal, reduced, adaptive, enhanced */
  volumetrics: Step;
  /** light through skin, ears and leaves: off, limited, close-up, enhanced */
  skin: Step;
  /** minimal, adaptive, full, enhanced */
  bloom: Step;
}
export type Preset = 'low' | 'medium' | 'high' | 'ultra';
const all = (n: Step): Graphics => ({ detail: n, textures: n, shadows: n, occlusion: n, reflections: n, volumetrics: n, skin: n, bloom: n });
export const PRESETS: Record<Preset, Graphics> = { low: all(0), medium: all(1), high: all(2), ultra: all(3) };
/** Graphics memory the detailed models may take, in megabytes, for each step of `detail`. */
export const MODEL_BUDGET: Record<Step, number> = { 0: 0, 1: 48, 2: 128, 3: 320 };

export const graphics = {
  now: { ...PRESETS.high } as Graphics,
  /** 1 when pictures come in time, down to .4 in a battle this machine struggles with. Detail by distance shrinks with it. */
  ease: 1,
  /** Counts up whenever `now` changes, for whoever has to rebuild something. */
  turn: 0,
  use(preset: Preset, own: Partial<Graphics> = {}) { Object.assign(graphics.now, PRESETS[preset], own); graphics.turn++; },
};
