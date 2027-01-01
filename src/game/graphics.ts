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
/** The settings as the player sees them, from cheapest to richest. */
export const SETTINGS: { key: keyof Graphics; name: string; steps: [string, string, string, string]; help: string }[] = [
  { key: 'detail', name: 'Character detail', steps: ['Low', 'Adaptive', 'High', 'Cinematic'], help: 'How fine soldiers and creatures are close up and far away' },
  { key: 'textures', name: 'Textures', steps: ['Reduced', 'Standard', 'High', 'Highest'], help: 'Sharpness of ground, stone, wood and metal' },
  { key: 'shadows', name: 'Shadows', steps: ['Basic', 'Soft', 'Detailed', 'Enhanced'], help: 'The sun’s shadows' },
  { key: 'occlusion', name: 'Contact shadows', steps: ['Minimal', 'Reduced', 'Full', 'Enhanced'], help: 'Darkening where things meet' },
  { key: 'reflections', name: 'Reflections', steps: ['Sky', 'Reduced', 'Dynamic', 'High quality'], help: 'What water mirrors' },
  { key: 'volumetrics', name: 'Mist and light', steps: ['Minimal', 'Reduced', 'Adaptive', 'Enhanced'], help: 'Mist, dust and rays of sun' },
  { key: 'skin', name: 'Skin and leaves', steps: ['Off', 'Limited', 'Close-up', 'Enhanced'], help: 'Light shining through ears, hides and leaves' },
  { key: 'bloom', name: 'Glow', steps: ['Minimal', 'Adaptive', 'Full', 'Enhanced'], help: 'Glow around fire and magic' },
];
const ORDER: Preset[] = ['low', 'medium', 'high', 'ultra'];
export const isPreset = (v: unknown): v is Preset => ORDER.includes(v as Preset);
/** The preset `n` steps below this one. */
export const lower = (p: Preset, n: number): Preset => ORDER[Math.max(0, ORDER.indexOf(p) - n)];
/** What was stored, without anything that is not a setting. */
export function readFine(v: unknown): Partial<Graphics> {
  const x = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, out: Partial<Graphics> = {};
  for (const { key } of SETTINGS) if ([0, 1, 2, 3].includes(x[key] as number)) out[key] = x[key] as Step; return out;
}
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
