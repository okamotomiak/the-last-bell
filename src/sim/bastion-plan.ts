// The measures of the stone siege tower, which the rules and the drawing share. All seen from its middle on the ground, ahead being +z.
/** The floor of the gallery above the ground, and where the six stand: left and forward of the middle. The middle stays free for those who climb through. */
export const GALLERY = 4.3, PLACES: readonly (readonly [number, number])[] = [[.93, 1.02], [-.93, 1.02], [.93, .08], [-.93, .08], [.93, -.86], [-.93, -.86]];
/** Where he who pushes stands. He leans in from here, one hand on the corner post and one on the grate. A troll's arms are shorter, and he comes nearer. */
export const SHOVE: readonly [number, number] = [.34, -3.45], NEARER = .55;
/** The walls its ramp reaches. */
export const RISE = [2, 5.6] as const;
/** The hole at the back that the grate leaves open: how high its sill is, and the foot of the rungs below it. */
export const SILL = 2.7;
/** The grate at the back is open once the ramp is this far on its way. */
export const HATCH = .12;
