// What hands turn at the engines: the windlass of a catapult or a trebuchet, and the cranks of a ballista. The machine and those who work it both go by this.
/** The windlass: where its axle is above the ground and ahead of the middle, in which plane its handspikes are, how long they are, quarter turns for one winding, and the share of the work that is winding. */
export const WINDLASS = { catapult: { y: .591, z: -1.223, x: 1, R: .57, turns: 6, wound: .78 }, trebuchet: { y: .64, z: -1.36, x: 1.3, R: .62, turns: 8, wound: .84 } } as const;
/** The cranks of the ballista: axle, how far out the handles are, how long the arms are, whole turns, and the share that is winding. */
export const CRANK = { y: .83, z: -.8, x: .3, grip: .13, R: .17, turns: 3, wound: .68 } as const;
/** How far round the windlass is, in radians, once so much of the winding is done. Its spokes end up where they began. */
export const spun = (type: 'catapult' | 'trebuchet', drawn: number) => Math.max(0, Math.min(1, drawn)) * WINDLASS[type].turns * (Math.PI / 2);
/** The first spoke, from straight ahead of the axle and up. */
export const FROM = .12;
export const spoke = (turned: number) => FROM + turned;
