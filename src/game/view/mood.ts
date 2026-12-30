// The air and the exposure that go with each kind of weather: how much mist lies on the ground, how plainly the sun's rays show, and how the last pass tones the picture.
import * as THREE from 'three';

export interface Mood {
  /** how thick ground mist is, per metre, and how fast it thins with height */ mist: number; deep: number;
  /** how much stronger than by day the sun's rays show in the air */ beam: number;
  /** what the light is multiplied by, contrast around middle grey, and saturation */ lift: number; contrast: number; colour: number;
}
export const MOODS: Record<'day' | 'dawn' | 'dusk' | 'night' | 'storm', Mood> = {
  day: { mist: 0, deep: 1.4, beam: 1, lift: 1, contrast: 1.04, colour: 1.03 },
  dawn: { mist: .034, deep: 1.5, beam: 2.4, lift: 1.03, contrast: 1.03, colour: 1 },
  dusk: { mist: .014, deep: 1.3, beam: 1.8, lift: 1.05, contrast: 1, colour: .94 },
  night: { mist: .019, deep: 1.2, beam: 0, lift: 1.12, contrast: .92, colour: .96 },
  storm: { mist: .018, deep: 2.6, beam: 1, lift: 1.08, contrast: 1, colour: .97 },
};
const KEYS = Object.keys(MOODS.day) as (keyof Mood)[];
/** What snow on the ground does to it. */
const SNOW: Partial<Mood> = { mist: .016, deep: 1.1 }, GLARE = .93; // so much white is turned down a little, or its hollows drown in it
const out = { ...MOODS.day };
interface Yard { w?: { sky?: string; wind?: ArrayLike<number> }; s?: { snow?: boolean; land?: string }; /** the Long Siege's weather, which comes and goes */ turn?: { rain: number; dusk: number } }
export function moodOf(world: Yard): Mood {
  const base = MOODS[(world.w?.sky ?? 'day') as keyof typeof MOODS] ?? MOODS.day, t = world.turn, cold = world.s?.snow || world.s?.land === 'ice';
  for (const k of KEYS) { out[k] = cold ? Math.max(base[k], SNOW[k] ?? -1) : base[k]; if (t) out[k] += (MOODS.storm[k] - out[k]) * t.rain + (MOODS.dusk[k] - out[k]) * t.dusk; }
  if (cold && out.lift < 1.05) out.lift *= GLARE;
  const w = world.w?.wind; if (w) out.mist /= 1 + Math.max(0, Math.hypot(w[0], w[1]) - 1.5) * .22; // a stiff wind clears it
  return out;
}
const DUST = new THREE.Color(.56, .45, .32), SNOWY = new THREE.Color(.82, .87, .93), SMOKE = new THREE.Color(.13, .12, .115), HAZE = new THREE.Color(.8, .84, .88), V = new THREE.Vector3(), C = new THREE.Color();
/** What dust, smoke and mist look like in this light. */
export function tints(sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight | undefined, cold: boolean, to: { dust: THREE.Vector3; smoke: THREE.Vector3; mist: THREE.Vector3 }) {
  const high = Math.max(.25, V.copy(sun.position).sub(sun.target.position).normalize().y), a = sun.intensity * high / 3.14, b = (hemi?.intensity ?? 1) / 3.14 * 1.1, h = hemi?.color ?? HAZE;
  const mix = (c: THREE.Color, s: number, k: number, v: THREE.Vector3) => { C.copy(sun.color).multiplyScalar(a * s); v.set(c.r * (C.r + h.r * b * k), c.g * (C.g + h.g * b * k), c.b * (C.b + h.b * b * k)); };
  mix(cold ? SNOWY : DUST, .85, 1, to.dust); mix(SMOKE, .8, 1, to.smoke); mix(HAZE, .5, .95, to.mist);
}
