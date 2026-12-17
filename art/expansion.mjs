// Fitting table for the second set of reference exports. Positions are in the
// local space of each existing draw batch. Filters remove immobile copies of
// moving parts before simplification. All cuts use the original model UVs.
import { Vector3 as V } from 'three';
const half = Math.PI / 2;
const rot = (axis, r) => (points) => {
  for (const p of points) p.applyAxisAngle(new V(+(axis === 'x'), +(axis === 'y'), +(axis === 'z')), r);
};
const turn = rot('y', half),
  flat = rot('x', -half),
  upright = rot('z', half);
export async function expansion(part) {
  const place = (key, id, d, c, orient = null, faces = 750, tex = 384, keep = null, shape = null) =>
    part(key, id, d, c, orient, faces, tex, keep, shape);
  const stand = (key, id, [x, h, z], orient = null, faces = 3100, res = 512) =>
    place(key, id, [x, h, z], [0, h / 2, 0], orient, faces, res);

  // The tips, grip, and dynamically drawn string share the same curve.
  await place('person_bow', 'bow', [0.04, 0.04, 1.32], undefined, turn, 620, 384, null, (p) => {
    const t = p.z / 0.66;
    p.y += -0.07 + 0.2 * t * t;
  });
  await place('person_sheaf', 'sheaf', [0.34, 0.31, 0.81], [0, 0.015, 0.04], rot('x', half), 1940);
  await place('person_banner', 'standard', [0.62, 0.8, 0.036], [0.31, 0, 0], null, 500);
  await place(
    'person_bannerPole',
    'flagstaff',
    [0.046, 2.21, 0.046],
    [0, 1.19, -0.2],
    (ps) => {
      const q = new V(0.92, -0.39, 0.06).normalize();
      for (const p of ps) {
        const y = -p.dot(q);
        p.set(p.z + 0.06 * y, y, p.y - 0.39 * y);
      }
    },
    340,
  );
  await place('person_cape', 'cape', [0.54, 0.94, 0.13], [0, -0.47, -0.055], null, 1050);
  // Wrap the linen from the unrolled end around a limb in unit-radius space.
  await place(
    'person_band',
    'bandage',
    [1, 1, 0.065],
    undefined,
    null,
    550,
    256,
    (p) => p.x > 0.045,
    (p) => {
      const a = p.x * Math.PI * 2.08,
        r = 1 + p.z;
      p.set(Math.sin(a) * r, p.y, Math.cos(a) * r);
    },
  );

  // Keep a clear front edge for worker poses. The quarry crane and saw use
  // their own transforms, as do the suspended sacks and the workshop gears.
  await stand('town_lumber', 'lumber', [2.36, 2.26, 2.12], rot('y', -half));
  await stand('town_study', 'study', [2.4, 2.59, 2.16], null, 4200, 768);
  await stand('town_store', 'store', [2.53, 2.97, 2.14], null, 4200, 768);
  await stand('town_quarry', 'quarry', [2.37, 2.57, 2.31], null, 3600);
  await stand('town_farm', 'farm', [3.18, 0.37, 2.75], turn, 3300);
  await place('live_scaffold', 'scaffold', [1.22, 2.15, 2.11], [-1.04, 1.075, 0], turn, 1950);
  await place('live_pulley', 'pulley', [0.16, 0.42, 0.13], [0, -0.12, 0], upright, 400, 256);
  await stand('live_barrel', 'barrel', [0.42, 0.61, 0.42], null, 500, 256);
  await stand('live_crate', 'crate', [0.49, 0.42, 0.46], null, 500, 256);
  await stand('live_coil', 'rope', [0.41, 0.105, 0.42], null, 430, 256);

  // Strip out baked-in wheels, projectiles, banners, bow limbs and slings.
  // Preserve the stock, pivot, crew bars and independently damaged sections.
  await place('engine_stand', 'ballista', [1.01, 0.79, 1.12], [0, 0.395, 0], null, 1650, 512, (p) => p.y < -0.052);
  await place('engine_ramRoof', 'ram', [1.87, 0.81, 3.59], [0, 1.735, 0], turn, 2300, 512, (p) => p.y > 0.082);
  await place(
    'engine_towerFront',
    'tower',
    [2.17, 3.05, 0.11],
    [0, 2.06, 1.23],
    turn,
    1550,
    512,
    (p) => p.z < -0.278 && p.y > -0.31 && p.y < 0.22,
  );
  await place(
    'engine_trebuchet',
    'trebuchet',
    [2.19, 3.15, 3.66],
    [0, 1.575, 0],
    turn,
    3900,
    768,
    (p) => p.x < 0.15 && p.y < 0.072 && (p.y < -0.3 || Math.abs(p.z) > 0.03 || p.y < -0.067),
  );
  await place(
    'engine_mangonel',
    'mangonel',
    [1.16, 1.14, 1.65],
    [0, 0.57, 0],
    null,
    2700,
    512,
    (p) => p.y < 0.063 && (Math.abs(p.x) > 0.059 || p.y < -0.137),
  );
  await place(
    'engine_catapult',
    'catapult',
    [1.39, 1.24, 2.39],
    [0, 0.944, 0],
    turn,
    3300,
    768,
    (p) => Math.abs(p.z) < 0.184 && p.y > -0.152 && p.y < 0.122 && (p.y < -0.081 || Math.abs(p.z) > 0.056),
  );
  await place('part_weight', 'counterweight', [1.05, 0.89, 0.91], [0, -0.95, 0], null, 1350);
  await place(
    'body_link',
    'chain',
    [0.061, 0.119, 0.016],
    undefined,
    upright,
    160,
    256,
    (p) => p.x > -0.091 && p.x < 0.101,
  );
  await place('body_gateFrame', 'gate', [2.69, 4.79, 0.4], [0, 1.295, 0], null, 1900, 512, null, (p) => {
    if (p.y < 3.16) p.x = Math.sign(p.x) * (1.202 + (Math.abs(p.x) - 1.072) * 0.16);
  });
  await place('body_bridgeFrame', 'bridge', [3.06, 2.97, 0.39], [0, 1.395, -0.125], null, 1900, 512, null, (p) => {
    if (p.y < 2.51) p.x = Math.sign(p.x) * (1.374 + (Math.abs(p.x) - 1.03) * 0.29);
  });
  await place(
    'body_drum',
    'winch',
    [1.32, 0.37, 0.37],
    [0, 0, 0],
    null,
    1100,
    384,
    (p) => p.y > -0.136 && Math.abs(p.x + 0.083) < 0.213,
  );
  for (const [name, side] of [
    ['west', -1],
    ['east', 1],
  ]) {
    await place(
      'body_' + name,
      'frame',
      [0.42, 2.4, 0.48],
      undefined,
      null,
      1050,
      512,
      (p) => p.y < 0.19 && side * (p.x + 0.072) > 0.09,
    );
  }
  await place(
    'body_lintel',
    'frame',
    [0.65, 2.69, 1.02],
    [-0.13, 0, 0],
    rot('z', -half),
    2200,
    512,
    (p) => p.y >= 0.19 && p.x < 0.301,
  );
  await place('body_splinter', 'splinter', [1.95, 1.04, 1.95], [0, 0.24, 0], upright, 450, 256, (p) => p.x > 0.15);
  await place('body_broken', 'rubble', [0.23, 0.99, 0.99], [0.04, 0, 0], rot('z', -half), 360, 256);
  await place('body_rope', 'lash', [2.39, 0.18, 2.39], undefined, null, 460, 256);
  await place('body_strap', 'strap', [2.44, 0.101, 2.43], undefined, flat, 370, 256);
  await place('body_peg', 'tie', [0.075, 0.33, 0.08], [0, 0.112, 0], null, 180, 256);
  await place('body_caltrop', 'caltrops', [0.217, 0.164, 0.212], [0, 0.077, 0], null, 116, 192);
  await place('body_pitLid', 'pit', [1.19, 0.057, 1.17], [0, 0.041, 0], flat, 1100, 512);
  await place('body_pitHole', 'pithole', [1.22, 0.1, 1.22], [0, 0.034, 0], null, 1150, 512);
  await place('body_noose', 'snare', [0.83, 0.044, 0.81], [0.1, 0.042, 0.08], flat, 430, 256);
  await place('body_mount', 'wallrack', [1.84, 0.93, 1.02], [0, -0.244, -0.08], turn, 1250);
  await place('body_toggle', 'trip', [0.39, 0.18, 0.09], [0, 0.036, 0], null, 450, 256, (p) => p.y < -0.34);

  // Land and camp. A cloth's local x=0 edge follows the moving mast.
  await stand('land_camp', 'camp', [3.22, 2.22, 3.25]);
  await stand('land_rack', 'rack', [1.5, 2, 0.65], null, 1450);
  await stand('land_firepit', 'firepit', [1.1, 0.3, 1.1], null, 1100);
  await stand('land_brazier', 'brazier', [0.235, 1, 0.235], rot('z', -0.41), 610);
  await place('land_dais', 'dais', [2, 0.062, 2], [0, -0.008, 0], null, 1700);
  await place('land_rock', 'rock', [1, 1, 1], undefined, null, 140, 256);
  await stand('land_pine', 'pine', [2.83, 6.7, 2.83], null, 3690, 512);
  await stand('land_grass', 'grass', [0.38, 0.204, 0.4], null, 1600, 256);
  await place(
    'land_flag',
    'flag',
    [1, 0.68, 0.043],
    [0.5, 0, 0],
    rot('z', 0.29),
    590,
    384,
    (p) => p.x + 0.3 * p.y > -0.167,
  );
  await place(
    'land_raider',
    'raiderflag',
    [1, 0.7, 0.046],
    [0.5, 0, 0],
    rot('z', -0.77),
    700,
    384,
    (p) => p.x - p.y > 0.063,
  );
  for (const [key, id] of [
    ['crag', 'crag'],
    ['coast', 'sea-crag'],
  ]) {
    await place('land_' + key, id, [1, 1, 1], undefined, null, 1350, 512, null, (p) => {
      if (p.y > 0.297) p.y = 0.5;
    });
  }
  await place('body_ringStone', 'ring', [1, 1, 1], undefined, null, 185, 384, null, (p) => {
    const f = p.z + 0.5;
    p.x = Math.max(-0.5, Math.min(0.5, p.x * 1.13)) * (0.6 + 0.4 * f);
    p.y = Math.max(-0.5, Math.min(0.5, p.y * 1.075));
  });
  await place('body_crenel', 'stone-crenel', [1, 1, 1], undefined, null, 260, 384);
  await place('castle_house', 'village-town', [1, 1, 1], undefined, null, 2700, 512);
  await place('castle_spire', 'spire', [1, 1, 1], undefined, null, 3600, 768);
  await place('castle_roof', 'roof', [1, 1, 1], undefined, null, 1600, 512);
  await place('castle_step', 'steps', [1, 1, 1], undefined, null, 580, 384, (p) => p.y < -0.172);
  await place('castle_arch', 'gatehouse', [1, 1, 1], undefined, null, 1900, 512);
  // Only the roof travels with an abbey bay. Its walls are individual stones.
  await place('castle_abbey', 'abbey', [1, 1, 1], undefined, turn, 2100, 512, (p) => p.y > 0.006);
  await place(
    'castle_portal',
    'keep',
    [1, 1, 1],
    undefined,
    null,
    1250,
    768,
    (p) => Math.abs(p.x - 0.092) < 0.067 && p.y < -0.025 && p.z > 0.216,
  );
}
