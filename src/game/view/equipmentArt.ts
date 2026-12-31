import * as T from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit, COL, type Put } from './shapes.ts';

// What each defender's upgrade looks like (sim/equipment.ts). Every shape is cut to the model it is worn on or fixed to, in the frame it is drawn in:
// the trunk (y up from the hips, z ahead), the shaft of a weapon (z along it), a dwarf's joint, or the seat of the griffin.
// The shaders are those of the standard kit: weathered iron, bronze, hide, wood and wool.
type Finish = Pick<Put, 'c' | 's'>;
type P3 = [number, number, number];
const steel = { c: '#98958e', s: 'forged' } as const;
const dark = { c: '#4d4a47', s: 'forged' } as const;
const edge = { c: '#b9b5aa', s: 'forged' } as const;
const trim = { c: '#b98a49', s: 'bronze' } as const;
const hide = { c: '#6b472f', s: 'hide' } as const;
const strap = { c: '#4a3021', s: 'hide' } as const;
const oak = { c: '#7d5839', s: 'wood' } as const;
const rope = { c: COL.rope, s: 'rope' } as const;
const across = Math.PI / 2;

/** Edges sharper than this stay sharp. The rest is shaded round, see fxSmooth. */
const CREASE = .62;
const make = (build: (k: Kit) => void) => () => {
  const k = new Kit();
  build(k);
  return toCreasedNormals(k.done(), CREASE);
};

/** Turns a stepped profile about local z. Each change of finish is a bevel or seam. */
function turn(k: Kit, sides: number, rings: [number, number, Finish][], x = 0, y = 0) {
  for (let i = 1; i < rings.length; i++) {
    const [z, r] = rings[i - 1], [end, rim, finish] = rings[i];
    const body = new T.CylinderGeometry(rim, r, end - z, sides, 1, true);
    k.geo(body.rotateX(across), { ...finish, at: [x, y, (z + end) / 2] });
  }
}
function rivet(k: Kit, x: number, y: number, z: number, r: number, metal: Finish) {
  k.geo(new T.SphereGeometry(r, 7, 3, 0, Math.PI * 2, 0, across).scale(1, .62, 1), { ...metal, at: [x, y, z], r: [across, 0, 0] });
}
/** Joins rows of points into one skin. Its outside is where the rows run to the right and the next row is above. */
function skin(k: Kit, rows: number[][][], finish: (row: number) => Finish, flip = false) {
  for (let r = 1; r < rows.length; r++) for (let i = 1; i < rows[r].length; i++) {
    const a = rows[r - 1][i - 1], b = rows[r - 1][i], c = rows[r][i], d = rows[r][i - 1];
    k.raw(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d], finish(r));
  }
}
/** Draws a section along a path: straps, cords, horns and hooks. Each radius is [towards `ref`, across it]. */
function sweep(k: Kit, path: P3[], radii: [number, number][], finish: Finish | ((i: number) => Finish), sides = 6, ref: P3 = [0, 1, 0]) {
  const at = path.map(p => new T.Vector3(...p)), rings = at.map((p, i) => {
    const t = at[Math.min(i + 1, at.length - 1)].clone().sub(at[Math.max(i - 1, 0)]).normalize(), u = new T.Vector3(...ref);
    u.addScaledVector(t, -u.dot(t)).normalize();
    const v = new T.Vector3().crossVectors(t, u), [a, b] = radii[Math.min(i, radii.length - 1)];
    return Array.from({ length: sides + 1 }, (_, j) => {
      const q = (j % sides + .5) / sides * Math.PI * 2;
      return p.clone().addScaledVector(u, a * Math.cos(q)).addScaledVector(v, b * Math.sin(q)).toArray();
    });
  });
  skin(k, rings, i => typeof finish === 'function' ? finish(i - 1) : finish);
  for (const [ring, last] of [[rings[0], false], [rings.at(-1)!, true]] as const) for (let j = 1; j < sides - 1; j++)
    k.raw(last ? [ring[0], ring[j], ring[j + 1]] : [ring[0], ring[j + 1], ring[j]], typeof finish === 'function' ? finish(last ? path.length - 2 : 0) : finish);
}
const mirror = (path: P3[], s: number) => path.map(([x, y, z]) => [x * s, y, z] as P3);

// The heater crowns at 66 mm and falls away toward the edges. The flange sits on the painted boards and leaves the arms and the binding to be seen.
function shieldBoss(k: Kit) {
  turn(k, 20, [
    [.037, .111, dark], [.068, .111, dark], [.072, .106, steel], [.073, .102, trim],
    [.0735, .081, dark], [.077, .077, steel], [.079, .074, edge], [.08, .071, dark],
    [.098, .063, steel], [.112, .051, steel], [.119, .036, steel], [.12, .032, dark],
    [.124, .032, trim], [.126, .03, edge], [.127, .022, dark],
  ]);
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) * Math.PI / 4;
    rivet(k, .092 * Math.cos(a), .092 * Math.sin(a), .073, .0085, edge);
  }
  // A long bodkin of square section on a stout socket.
  turn(k, 4, [[.117, .031, dark], [.134, .039, dark], [.15, .034, steel], [.33, 0, edge]]);
}

/** How far the archer's body stands out from its middle at a height: every 20 degrees, from the front round to the back. */
const CUIRASS: [number, number[], Finish][] = [
  [.035, [.170, .172, .196, .211, .216, .218, .198, .178, .160, .146], dark],
  [.045, [.171, .173, .197, .212, .217, .219, .199, .179, .161, .147], edge],
  [.108, [.160, .161, .180, .196, .200, .198, .183, .166, .148, .135], steel],
  [.109, [.164, .165, .184, .200, .204, .202, .187, .170, .152, .139], dark],
  [.119, [.164, .165, .184, .199, .203, .201, .186, .169, .151, .138], edge],
  [.172, [.147, .148, .164, .182, .185, .182, .167, .150, .130, .121], steel],
  [.173, [.153, .154, .170, .187, .190, .187, .172, .155, .136, .127], strap],
  [.206, [.151, .151, .160, .175, .177, .172, .158, .137, .117, .113], strap],
  [.207, [.146, .146, .155, .169, .171, .166, .152, .131, .111, .107], dark],
  [.245, [.150, .151, .154, .157, .157, .152, .134, .119, .102, .097], steel],
  [.300, [.169, .167, .164, .158, .150, .146, .125, .108, .094, .088], steel],
  [.350, [.174, .171, .166, .157, .144, .140, .130, .116, .103, .094], steel],
  [.395, [.163, .161, .162, .155, .143, .143, .141, .127, .111, .099], steel],
  [.425, [.137, .138, .150, .150, .145, .145, .146, .136, .118, .105], steel],
  [.470, [.112, .112, .126, .132, .132, .132, .136, .128, .114, .104], dark],
];
function cuirass(k: Kit) {
  const out = (r: number[], deg: number) => { const i = Math.min(8, Math.floor(deg / 20)), u = deg / 20 - i; return r[i] + (r[i + 1] - r[i]) * (3 - 2 * u) * u * u; };
  const at = ([y, r]: typeof CUIRASS[number], deg: number): P3 => {
    const a = deg * Math.PI / 180, d = Math.abs(deg), ridge = y > .21 && y < .43 ? .007 * Math.max(0, 1 - d / 11) : 0;
    return [Math.sin(a) * (out(r, d) + ridge), y, Math.cos(a) * (out(r, d) + ridge)];
  };
  /** The plates meet under the arm and are cut away above for it to swing. */
  const front = (y: number) => y < .32 ? 90 : 90 - 32 * Math.min(1, (y - .32) / .105), back = (y: number) => y < .32 ? 90 : 90 + 34 * Math.min(1, (y - .32) / .105);
  const n = 12, finish = (r: number) => CUIRASS[r][2];
  const breast = CUIRASS.map(row => Array.from({ length: n + 1 }, (_, i) => at(row, (i / n * 2 - 1) * front(row[0]))));
  const spine = CUIRASS.map(row => Array.from({ length: n + 1 }, (_, i) => { const d = back(row[0]) + i / n * 2 * (180 - back(row[0])); return at(row, d > 180 ? d - 360 : d); }));
  skin(k, breast, finish); skin(k, spine, finish);
  // A rolled edge runs round both armholes.
  for (const plate of [breast, spine]) for (const i of [0, n]) sweep(k, plate.slice(10).map(row => row[i] as P3), [[.006, .006]], edge, 5);
  k.box(.052, .042, .012, { ...trim, at: [0, .189, .155] }, .005);
  k.box(.03, .022, .014, { ...strap, at: [0, .189, .157] }, .003);
  for (const s of [-1, 1]) {
    const lie = { r: [0, s * .62, 0] as P3 };
    k.box(.05, .02, .01, { ...strap, at: [s * .094, .392, .139], ...lie }, .003);
    for (const a of [34, 62]) for (const y of [.075, .145]) { const p = at([y, y < .1 ? CUIRASS[1][1] : CUIRASS[4][1], steel], s * a); k.ball(.008, { ...trim, at: [p[0] * .985, y, p[2] * .985] }, 0); }
  }
}

/** A toothed wheel on an axle along x. */
function cog(k: Kit, x: number, r: number, teeth: number, thick: number, metal: Finish, rim: number) {
  const n = teeth * 4, ring = (q: number, s: number) => Array.from({ length: n + 1 }, (_, i) => {
    const a = i / n * Math.PI * 2, d = q || (i % 4 === 1 || i % 4 === 2 ? r : r * .87);
    return [x + s * thick / 2, d * Math.cos(a), d * Math.sin(a)];
  });
  skin(k, [ring(rim, -1), ring(0, -1), ring(0, 1), ring(rim, 1), ring(rim, -1)], () => metal);
  for (let i = 0; i < 3; i++) k.box(thick * .7, rim * 2.06, r * .15, { ...metal, at: [x, 0, 0], r: [i * Math.PI / 3, 0, 0] }, .003);
  k.pole(r * .3, r * .3, thick * 1.9, 10, { ...dark, at: [x, 0, 0], r: [0, 0, across] });
}

/** Of the vanguard's axes: along the cutting edge from heel to toe. The blade leans outward, so the left axe and the right one are two shapes. */
const BIT: P3[] = [[.036, -.093, .042], [.052, -.122, .078], [.066, -.143, .115], [.078, -.153, .155], [.089, -.156, .195], [.096, -.150, .232], [.1, -.134, .273]];
const axeSteel = (side: number) => (k: Kit) => {
  const lean = new T.Vector3(1, .043, -.305).normalize(), at = BIT.map(p => new T.Vector3(...p));
  const lines = at.map((p, i) => {
    const along = at[Math.min(i + 1, 6)].clone().sub(at[Math.max(i - 1, 0)]).normalize(), out = new T.Vector3().crossVectors(along, lean).normalize();
    if (out.y > 0) out.negate();
    const flare = (i - 3) / 3, tip = p.clone().addScaledVector(out, .03).addScaledVector(along, .03 * flare * Math.abs(flare));
    const q = (deep: number, thick: number) => p.clone().addScaledVector(out, -deep).addScaledVector(lean, thick).toArray();
    return [q(.047, .013), q(.04, .0175), q(.012, .0165), tip.toArray(), q(.012, -.0165), q(.04, -.0175), q(.047, -.013)];
  }).map(row => row.map(([x, y, z]) => [x * side, y, z]));
  for (let j = 1; j < 7; j++) skin(k, [lines.map(row => row[j - 1]), lines.map(row => row[j])], () => j === 1 || j === 6 ? trim : j === 3 || j === 4 ? edge : steel, side < 0);
  // Its two ends are closed, and a collar holds the head to the haft.
  for (const [row, last] of [[lines[0], false], [lines[6], true]] as const) for (let j = 1; j < 6; j++) k.raw(last === side > 0 ? [row[0], row[j], row[j + 1]] : [row[0], row[j + 1], row[j]], steel);
};

export const fittings = {
  // ---- on the shield, beside the arms of the guard
  boss: make(k => {
    k.group(0, .078, 0, 0, () => shieldBoss(k));
    for (const [x, y, z] of [[.135, .205, .047], [.12, -.09, .05]]) for (const s of [-1, 1])
      turn(k, 8, [[z - .012, .03, dark], [z + .008, .03, dark], [z + .012, .024, trim], [z + .014, .02, dark], [z + .024, .018, steel], [z + .085, 0, edge]], s * x, y);
  }),
  // ---- on the trunk
  breastplate: make(cuirass),
  packFrame: make(k => {
    for (const x of [-.138, .138]) {
      k.bar([x, -.045, -.178], [x * .93, .61, -.178], .017, oak, 7);
      for (const y of [.03, .455]) k.pole(.025, .025, .04, 8, { ...rope, at: [x * (y > .1 ? .95 : 1), y, -.18] });
    }
    for (const y of [.03, .24, .455]) k.box(.33, .042, .022, { ...oak, ax: 0, at: [0, y, -.199] }, .006);
    k.box(.33, .026, .15, { ...oak, ax: 0, at: [0, -.03, -.25] }, .007);
    // Straps from the top rail over the shoulders and back under the arms.
    const over: P3[] = [[.112, .455, -.185], [.112, .575, -.158], [.113, .643, -.085], [.112, .662, -.01], [.108, .622, .058], [.106, .54, .102], [.106, .43, .13], [.115, .32, .148], [.145, .225, .135], [.182, .165, .06], [.186, .115, -.05], [.15, .06, -.165]];
    for (const s of [-1, 1]) {
      sweep(k, mirror(over, s), [[.024, .0065]], hide, 6, [1, 0, 0]);
      k.box(.058, .034, .014, { ...trim, at: [s * .106, .44, .137], r: [-.16, 0, 0] }, .005);
    }
    // What he can now carry besides: a sack on the shelf and his blanket rolled above it.
    const sack = { c: '#97805a', s: 'hide' } as const, wool = { c: '#8d4a35', s: 'wool' } as const;
    k.geo(new T.SphereGeometry(1, 12, 8).scale(.137, .185, .078), { ...sack, at: [0, .165, -.272] });
    k.pole(.066, .066, .37, 12, { ...wool, at: [0, .43, -.264], r: [0, 0, across] });
    for (const s of [-1, 1]) {
      for (const [r, x, c] of [[.05, .187, COL.rope], [.032, .19, '#5e3023'], [.016, .193, COL.rope]] as const) k.pole(r, r, .006, 10, { c, s: 'wool', at: [s * x, .43, -.264], r: [0, 0, across] });
      k.pole(.07, .07, .024, 12, { ...strap, at: [s * .1, .43, -.264], r: [0, 0, across] });
      sweep(k, [[s * .055, .345, -.215], [s * .055, .33, -.32], [s * .058, .17, -.349], [s * .055, .01, -.318], [s * .055, -.02, -.215]], [[.007, .007]], rope, 5, [1, 0, 0]);
    }
  }),
  toolRoll: make(k => {
    // The mason's chisels, points down in a roll behind the belt.
    k.box(.235, .125, .036, { ...hide, at: [0, .135, -.196], r: [.08, 0, 0] }, .014);
    k.box(.245, .032, .044, { ...strap, at: [0, .19, -.194], r: [.08, 0, 0] }, .01);
    k.box(.04, .038, .014, { ...trim, at: [0, .19, -.22] }, .004);
    for (const [x, h, wood] of [[-.088, .075, true], [-.045, .1, false], [0, .062, true], [.045, .09, false], [.088, .07, true]] as const) {
      k.pole(.012, .011, h, 7, { ...(wood ? oak : steel), at: [x, .2 + h / 2, -.194] });
      if (wood) k.pole(.0145, .0145, .012, 7, { ...trim, at: [x, .206 + h, -.194] }); else k.pole(.019, .015, .012, 7, { ...edge, at: [x, .204 + h, -.194] });
    }
  }),
  // ---- along the shaft of what is held
  hammerFaces: make(k => {
    // Shoes the square face, tips the pick and hoops the haft under the eye.
    k.box(.092, .046, .108, { ...dark, at: [.012, -.071, .377] }, .008);
    k.box(.086, .012, .102, { ...trim, at: [.012, -.098, .377] }, .003);
    k.box(.102, .026, .118, { ...edge, at: [.012, -.114, .377] }, .007);
    sweep(k, [[.003, .062, .372], [.003, .078, .364], [.002, .11, .341], [.001, .137, .317], [0, .16, .288]], [[.026, .026], [.027, .027], [.022, .022], [.013, .014], [.001, .001]], i => i ? edge : trim, 4, [1, 0, 0]);
    turn(k, 10, [[.2, .025, dark], [.204, .031, trim], [.219, .031, trim], [.223, .025, dark]]);
    turn(k, 10, [[.279, .026, dark], [.283, .034, trim], [.302, .034, trim], [.306, .026, dark]]);
    for (const s of [-1, 1]) k.box(.007, .022, .085, { ...steel, at: [s * .0275, 0, .251] }, .002);
  }),
  wingedPoint: make(k => {
    turn(k, 10, [[2.47, .021, dark], [2.475, .027, trim], [2.49, .027, trim], [2.495, .023, dark], [2.6, .031, steel], [2.605, .035, trim], [2.625, .035, trim], [2.63, .031, dark], [2.7, .026, steel]]);
    // A broad leaf with a raised rib, ground bright along both edges.
    const leaf = [[2.69, .036, .021], [2.735, .058, .023], [2.785, .073, .022], [2.85, .062, .019], [2.93, .036, .012], [3.01, .001, .001]];
    const rows = leaf.map(([z, w, t]) => [[w, 0], [w * .62, t * .5], [0, t], [-w * .62, t * .5], [-w, 0], [-w * .62, -t * .5], [0, -t], [w * .62, -t * .5], [w, 0]].map(([x, y]) => [x, y, z]));
    for (let j = 1; j < 9; j++) skin(k, rows.map(row => [row[j - 1], row[j]]), () => [1, 4, 5, 8].includes(j) ? edge : steel);
    // The wings turn forward to catch a shield or a blade.
    for (const s of [-1, 1]) sweep(k, mirror([[.015, 0, 2.572], [.06, 0, 2.578], [.108, 0, 2.6], [.143, 0, 2.645], [.157, 0, 2.71]], s), [[.016, .036], [.015, .03], [.013, .025], [.01, .017], [.001, .001]], i => i > 1 ? edge : steel, 6);
  }),
  greatsword: make(k => {
    // Hooks and a bound ricasso ahead of the guard, a gripped collar and a heavy pommel behind it.
    const flat = (z: number, y: number, x: number): [P3, [number, number]] => [[0, 0, z], [y, x]];
    const bound = [flat(.185, .0275, .0215), flat(.2, .029, .023), flat(.33, .0265, .0205), flat(.342, .0275, .0215)];
    sweep(k, bound.map(q => q[0]), bound.map(q => q[1]), hide, 8);
    for (const z of [.196, .24, .285, .33]) turn(k, 8, [[z - .005, .02, trim], [z - .003, .027, trim], [z + .003, .027, trim], [z + .005, .02, trim]].map(([a, b, c]) => [a, b, c] as [number, number, Finish]));
    for (const s of [-1, 1]) sweep(k, [[0, s * .012, .362], [0, s * .045, .37], [0, s * .068, .392], [0, s * .076, .43]], [[.021, .0135], [.016, .012], [.012, .009], [.001, .001]], i => i ? edge : steel, 6, [0, 0, 1]);
    turn(k, 10, [[-.29, .012, trim], [-.283, .024, trim], [-.262, .038, trim], [-.235, .041, trim], [-.212, .034, trim], [-.2, .022, dark]]);
  }),
  // ---- in the frame of the bow, bent with it by the same shader
  horn: make(k => {
    const pale = { c: '#e2d3a8', s: 'hide' } as const, tip = { c: '#3a2a20', s: 'hide' } as const, silk = { c: '#8c3a2b', s: 'rope' } as const;
    const limb: [number, number, number, Finish][] = [[.5, .044, .0185, silk], [.535, .064, .0195, silk], [.54, .067, .0165, pale], [.6, .102, .0205, pale], [.655, .137, .0215, pale], [.69, .154, .0185, pale], [.722, .158, .016, pale], [.75, .149, .0125, tip], [.772, .13, .009, tip], [.785, .106, .002, tip]];
    for (const s of [-1, 1]) {
      sweep(k, limb.map(([z, y]) => [-.008, y, s * z] as P3), limb.map(([, , r]) => [r, r]), i => limb[i][3], 7, [1, 0, 0]);
      sweep(k, [[-.008, .121, s * .628], [-.008, .129, s * .641]], [[.0245, .0245]], trim, 8, [1, 0, 0]);
    }
  }),
  // ---- on the axle of the windlass, turning with its cranks
  gears: make(k => {
    cog(k, .092, .084, 14, .017, trim, .056);
    cog(k, -.092, .062, 11, .015, steel, .038);
  }),
  // ---- on the back of the griffin
  saddle: make(k => k.group(-.035, 0, 0, 0, () => {
    const cloth = { c: '#1f5547', s: 'wool' } as const, gold = { c: COL.ochre, s: 'wool' } as const;
    // The cloth hangs over the back to the flanks and runs to a point behind.
    const over = [[0, .934], [.12, .915], [.215, .858], [.262, .755], [.288, .62], [.303, .49], [.309, .435], [.311, .405]];
    const line = [-.055, -.075, -.2, -.33, -.45, -.52, -.545];
    for (const s of [-1, 1]) {
      const rows = over.map(([x, y], i) => line.map((z, j) => { const back = Math.max(0, -z - .3); return [s * (x + back * .26 * Math.min(1, i / 3)), y - back * .3 - (i > 4 ? (i - 4) * back * .16 : 0), z - (i > 4 ? (i - 4) * back * .1 : 0)]; }));
      for (let r = 1; r < rows.length; r++) for (let j = 1; j < line.length; j++) skin(k, [rows[r - 1].slice(j - 1, j + 1), rows[r].slice(j - 1, j + 1)], () => r === rows.length - 2 || j === line.length - 1 || j === 1 ? gold : cloth, s < 0);
      // The girth, its buckle, and a stirrup leather.
      sweep(k, mirror([[0, .945, -.16], [.13, .925, -.16], [.225, .866, -.16], [.274, .76, -.16], [.302, .6, -.16], [.312, .44, -.16], [.288, .28, -.155], [.17, .175, -.15], [0, .16, -.15]], s), [[.026, .007]], hide, 6, [0, 0, 1]);
      k.box(.016, .06, .07, { ...trim, at: [s * .309, .55, -.16], r: [0, 0, s * .06] }, .006);
      k.box(.02, .034, .042, { ...strap, at: [s * .311, .55, -.16], r: [0, 0, s * .06] }, .004);
    }
    // A high back holds him in a turn. It is stuffed hide with a bronze rim.
    const arch: P3[] = [[-.205, .84, -.33], [-.2, .94, -.365], [-.15, 1.03, -.39], [-.075, 1.073, -.402], [0, 1.085, -.405], [.075, 1.073, -.402], [.15, 1.03, -.39], [.2, .94, -.365], [.205, .84, -.33]];
    for (const [d, flip] of [[.02, true], [-.03, false]] as const) skin(k, [arch.map(([x, , z]) => [x * .9, .84, z + d]), arch.map(([x, y, z]) => [x, y, z + d * .6])], () => hide, !flip);
    sweep(k, arch, [[.02, .027]], hide, 7, [0, 0, 1]);
    sweep(k, arch.map(([x, y, z]) => [x * 1.05, y + (y > 1 ? .017 : 0), z - .012] as P3), [[.0125, .0125]], trim, 6, [0, 0, 1]);
    k.pole(.024, .034, .13, 9, { ...hide, at: [0, .985, .165], r: [.2, 0, 0] });
    k.ball(.036, { ...trim, at: [0, 1.062, .181] }, 1);
  })),
  // ---- on the joints of the dwarves
  shards: make(k => {
    // Two iron bands beside the powder mark, between the cooper's own hoops, set with whatever scrap was to hand.
    for (const x of [-.138, .138]) {
      const s = Math.sign(x), hoop = [[-.026, .157], [-.024, .1655], [.024, .1625], [.026, .153]].map(([a, r]) => Array.from({ length: 25 }, (_, i) => { const q = -s * i / 24 * Math.PI * 2; return [x + s * a, r * Math.cos(q), r * Math.sin(q)]; }));
      skin(k, hoop, () => dark, s > 0);
      for (let i = 0; i < 11; i++) {
        const a = (i + (s > 0 ? .5 : 0)) / 11 * Math.PI * 2, long = .034 + .014 * (i * 7 % 3), wide = .02 + .004 * (i * 5 % 3), r = .161 + long / 2;
        k.geo(new T.CylinderGeometry(i % 3 ? .001 : .007, wide, long, i % 2 ? 4 : 3), { ...(i % 3 ? steel : edge), at: [x + .006 * (i % 3 - 1), r * Math.cos(a), r * Math.sin(a)], r: [a, 0, 0] });
      }
    }
  }),
  runes: make(k => {
    // A lodestone in a bronze claw stands on either shoulder, and the straps that bear them cross behind on a third.
    const stone = { c: '#2f8f86', s: 'rock' } as const, bright = { c: '#58c4b4', s: 'lamp' } as const;
    /** Its foot at a point, standing along a direction. */
    const set = (foot: P3, way: P3, r: number, high: number) => {
      const o = new T.Vector3(...foot), z = new T.Vector3(...way).normalize(), x = new T.Vector3(0, 0, 1).addScaledVector(z, -z.z).normalize(), y = new T.Vector3().crossVectors(z, x);
      if (Math.abs(z.z) > .9) { x.set(1, 0, 0); y.crossVectors(z, x); }
      const on = (h: number, out = 0, a = 0) => o.clone().addScaledVector(z, h).addScaledVector(x, out * Math.cos(a)).addScaledVector(y, out * Math.sin(a)).toArray() as P3;
      const lathe = (rings: [number, number, Finish][], sides: number) => sweep(k, rings.map(q => on(q[0])), rings.map(q => [q[1], q[1]]), i => rings[i + 1][2], sides, x.toArray() as P3);
      lathe([[-.034, r * 1.5, dark], [-.012, r * 1.55, trim], [.004, r * 1.4, trim], [.01, r * 1.12, dark], [.012, r * .8, dark]], 10);
      lathe([[-.012, r * .8, stone], [high * .42, r, stone], [high * .72, r * .8, stone], [high, .004, bright]], 6);
      for (let i = 0; i < 4; i++) { const a = (i + .5) * Math.PI / 2; sweep(k, [on(-.004, r * 1.36, a), on(high * .3, r * 1.3, a), on(high * .56, r, a)], [[.0095, .0095], [.008, .008], [.003, .003]], trim, 5, z.toArray() as P3); }
    };
    for (const s of [-1, 1]) {
      set([s * .262, .262, -.012], [s * .42, 1, .1], .05, .118);
      sweep(k, mirror([[.225, .262, .06], [.19, .215, .115], [.158, .12, .147], [.16, .02, .165], [.146, -.09, .205], [.122, -.2, .222]], s), [[.021, .008]], hide, 6, [1, 0, 0]);
      k.box(.05, .034, .014, { ...trim, at: [s * .16, .055, .17], r: [-.1, s * .5, 0] }, .005);
      sweep(k, mirror([[.225, .26, -.085], [.185, .2, -.15], [.13, .09, -.172], [.07, -.03, -.176], [.02, -.1, -.172], [-.05, -.2, -.168]], s), [[.021, .008]], hide, 6, [1, 0, 0]);
    }
    set([0, -.075, -.172], [0, 0, -1], .044, .05);
  }),
  axeL: make(axeSteel(1)),
  axeR: make(axeSteel(-1)),
};
