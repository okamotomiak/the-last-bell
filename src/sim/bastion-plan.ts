// The measures of the stone siege tower, which the rules and the drawing share. All seen from its middle on the ground, ahead being +z.
/** The floor of the gallery above the ground, and where the six stand: left and forward of the middle. The middle stays free for those who climb through. */
export const GALLERY = 4.3, PLACES: readonly (readonly [number, number])[] = [[.93, 1.02], [-.93, 1.02], [.93, .08], [-.93, .08], [.93, -.86], [-.93, -.86]];
/** Where he who pushes stands. He leans in from here, one hand on the corner post and one on the grate. A troll's arms are shorter, and he comes nearer. */
export const SHOVE: readonly [number, number] = [.34, -3.45], NEARER = .55;
/** The walls its ramp reaches. */
export const RISE = [2, 5.6] as const;
/** The hole at the back that the grate leaves open: how high its sill is, and its upper edge. */
export const SILL = 2.7, LINTEL = 4.04;
/** The ladder up to it. A rung every so high from the ground, as far back as this at the ground and nearer by so much for every metre up. Its two poles go on beside the hole. */
export const LADDER = { step: .27, foot: -1.865, lean: .055 } as const;
/** The ladder behind the hole, upright, from the sill to the gallery in as many steps. Its poles go on above the floor. */
export const LOFT = { steps: 6, z: -.48 } as const;
/** Where the middle of a climber is on the one and on the other. */
export const BACK = -2.12, INNER = -.8;
/** How far one is up before the next one starts, so that nobody has a boot on his head. */
export const APART = 1.9;
/** The grate at the back is open once the ramp is this far on its way. */
export const HATCH = .12;
/** The foot of a taller one is longer, so the ladder at its back stands further back by this much, for `D` metres more of height. */
export const widens = (D: number) => D ? .049 + .038 * D : 0, backOf = (D: number) => BACK - widens(D);
/** The steps of the ladder inside. */
export const loftOf = (D: number) => LOFT.steps + Math.round(D / .267);
