// Twelve approved looks for every textured unit model: faces, builds, skin and
// hair, cloth, metal and trim. One model and one shader program serve all of
// them. The look index travels with each instance; nothing shared is rewritten.
// Ported from the approved muster prototype (LastBell-Company / LastBell-Muster).
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash } from '../../sim/math.ts';
import { S } from './material.ts';

export const LOOKS = 12;
export const ROLES = ['archer', 'crossbow', 'knight', 'mason', 'goodwife', 'villager', 'footman', 'shield', 'axeman', 'bowman', 'captain', 'crew', 'ladder', 'torch', 'zombie', 'orc', 'troll', 'warg', 'guard', 'orcUngar', 'orcKael'] as const;
export type Role = typeof ROLES[number];
const bit = (names: string) => names.split(' ').reduce((m, n) => m | (1 << ROLES.indexOf(n as Role)), 0);

// --- Who wears which look ---------------------------------------------------

let plain = false;
const pinned = new Map<string, number>();
/** Everyone in the original look, for before/after comparisons. */
export function plainLooks(on: boolean) { plain = on; }
/** Named characters and cinematic principals keep the look they were designed with (0), or one chosen for them. */
export function keepLook(id: string, look = 0) { pinned.set(id, look); return id; }

/** A stable look for one person: the same through wounds, death, saves and replays.
 * Ids end in a running number per kind. Stepping it by 5 (coprime with 12) gives any 12 in a row 12 different looks.
 * The map's seed shifts each role's sequence, so two maps do not field the same faces in the same order. */
export function lookOf(id: string, role: string, mapSeed = 0): number {
  if (plain) return 0;
  const pin = pinned.get(id); if (pin !== undefined) return pin;
  const r = Math.max(0, ROLES.indexOf(role as Role)), m = /(\d+)$/.exec(id);
  const shift = Math.floor(hash((mapSeed | 0) * 131 + r, 17) * LOOKS);
  if (m) return (Number(m[1]) * 5 + shift) % LOOKS;
  let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.floor(hash(h, 23) * LOOKS);
}

// --- The approved palettes ---------------------------------------------------

const pick = (s: string) => s.split(' ').map(h => new T.Color('#' + h));
const STEEL = 'a1a4a3 626778 8c856e 565352 a0acb0 8b693b 708388 414b56 82786c 74797c 565553 888d92';
const TRIM = 'd2b378 d3ab64 d9b876 cfa053 dfddd3 e8b255 d6bb85 c2bcb1 e1c478 c79f49 d5ac65 edc273';
const HAIR = '624232 87431e 281c19 b1a896 c28645 32221c 583320 221d1c 784629 9b4521 72635a c5b9a6';
const LINEN = 'd4bc93 a5906b bfc2b2 997550 d2b389 967655 b0b292 948471 bca278 b19165 989c92 cdb692';
const SKIN = {
  warg: '594032 261f20 dddcd2 994823 615c5b c99b63 999b9c 503326 bd6b39 424859 ead5ad 231f23',
  troll: '866856 666873 697045 99715b 736e65 4b5150 8d8c83 b58150 48454a b2a796 935444 38363a',
  orc: '8c7744 7a7837 67704a a55936 738373 788942 61644b b08b4b 4d6137 9a6641 8c933e 615637',
  zombie: '8a8162 686e52 879080 694738 95846c a1a399 5d5e38 89827b 756052 a29b87 71774e 685d61',
  folk: 'eac7a4 c88a5c 97583c e0a77e f3c699 80452e e8ae83 9f694b d69b6e dba27c 995536 edbe92',
};
const COAT = {
  plain: '724226 555b37 535d7a 955139 2f6562 a06d2f 576150 6d3443 445358 6c4836 716039 48636e',
  raid: '7e1b19 b44918 55202c 893a1c a7150f 4a292d 9b4430 551517 993d1c 561d18 7e322f 821930',
  home: '17443e 376e56 245674 28503f 4b8175 203e49 287068 394f48 426862 28566b 274451 235554',
};
const WIDTH = [1, 1.06, .93, 1.03, .955, 1.08, .96, 1.065, 1, .97, 1.04, 1.08];
const JAW = [1, .97, 1.09, .91, .94, 1.1, 1.05, 1.065, .96, 1.085, .92, 1.02];
const ENEMY = bit('footman shield axeman bowman captain crew ladder torch zombie orc orcUngar orcKael troll warg');
/** Any of the three bodies an orc can have. They share their twelve looks. */
const orcish = (role: Role) => role.startsWith('orc');

/** The castle guard has its own twelve, with beards, plumes and shield devices.
 * coat, metal, trim, skin, beard, beard length, plume, crown, width, shoulders */
export const GUARDS: [string, string, string, string, string, number, number, number, number, number][] = [
  ['224e50', 'b0b7b6', 'ce9d4c', 'e9c0a3', '48291c', 0, 0, 1, 1, 1],
  ['356359', '67777d', 'c69046', 'd49c76', '9b4b27', 24, 0, .76, 1.11, 1.07],
  ['224958', 'a3a09a', 'd2ae6a', '956347', '221712', 7, 1, 1.05, .96, 1],
  ['284c42', '484e50', 'c5a061', 'efc29b', 'c7bcaa', 32, 0, .86, 1.01, 1.1],
  ['437875', '939c9c', 'e4d5b1', 'efc8af', 'b37d4a', 0, 0, .7, .94, .95],
  ['1e3a3e', '806445', 'f4c979', 'b57b53', '39241d', 17, 2, 1.07, 1.09, 1.06],
  ['1e555f', 'b3babc', 'b8985b', 'd79f7d', '78422d', 5, 0, 1.08, 1.02, 1.04],
  ['385d4e', '515e66', 'c1c5bd', '8a573d', '21191a', 22, 0, .73, 1.07, 1.08],
  ['255962', '879497', 'c89659', 'f0c5a3', '5d3c2b', 11, 0, .95, .98, .98],
  ['254336', '737879', 'd8b874', 'd5966a', 'b96a32', 34, 1, .88, 1.07, 1.05],
  ['274557', '585457', 'e2b465', 'a0694d', '847267', 14, 0, 1.09, .99, 1.03],
  ['194447', '838c92', 'efbd61', 'd9af8c', 'd4cbbb', 27, 2, .94, 1.03, 1.05],
];

/** Uniform values for one role. Each actor material gets its own set; the program is shared. */
export function palette(role: Role) {
  const g = role === 'guard', folk = role === 'goodwife' || role === 'villager' || role === 'mason';
  const col = (i: number) => (s: string) => g ? GUARDS.map(r => new T.Color('#' + r[i])) : pick(s);
  const skin = orcish(role) ? SKIN.orc : role === 'warg' || role === 'troll' || role === 'zombie' ? SKIN[role] : SKIN.folk;
  const coat = folk ? COAT.plain : ENEMY & (1 << ROLES.indexOf(role)) ? COAT.raid : COAT.home;
  return {
    uRole: { value: ROLES.indexOf(role) },
    uCoat: { value: col(0)(coat) }, uSteel: { value: col(1)(STEEL) }, uTrim: { value: col(2)(TRIM) },
    uSkinTone: { value: col(3)(skin) }, uHairTone: { value: col(4)(HAIR) }, uLinen: { value: pick(LINEN) },
    // width, jaw for most; width, shoulders, crown for the guard
    uShape: { value: Array.from({ length: LOOKS }, (_, i) => g ? new T.Vector3(GUARDS[i][8], GUARDS[i][9], GUARDS[i][7]) : new T.Vector3(WIDTH[i], JAW[i], 1)) },
  };
}

// --- Shaders -----------------------------------------------------------------

const VERT_UNI = 'uniform int uRole; uniform vec3 uShape[12];\n';
const FRAG_UNI = /* glsl */ `
uniform int uRole; uniform vec3 uCoat[12], uSteel[12], uTrim[12], uSkinTone[12], uHairTone[12], uLinen[12];
bool R(int m) { return ((1 << uRole) & m) != 0; }
flat varying float vLook; varying vec3 lbLoc;
`;

// Bind space, metres. Faces, jaws, crowns and builds move; feet, hands and sockets stay put.
const SHAPE = /* glsl */ `
float sq(float v) { return v * v; } // pow() is undefined for negative bases in GLSL
vec3 lbShape(vec3 p, int i) {
  if (i == 0) return p;
  vec3 s = uShape[i]; float x = p.x, y = p.y, z = p.z, a = abs(x);
  if (uRole == ${ROLES.indexOf('warg')}) {
    float front = smoothstep(.16, .3, z), mane = smoothstep(.29, .4, y);
    return vec3(x * (1. + (s.x - 1.) * (1. + front)), y + mane * (s.y - 1.) * .44, z + smoothstep(.29, .48, z) * (s.y - 1.) * .38);
  }
  if (uRole == ${ROLES.indexOf('guard')}) {
    float head = smoothstep(.814, .863, y), jaw = (1. - smoothstep(.854, .9, y)) * head;
    float sh = smoothstep(.065, .12, a) * (1. - smoothstep(.175, .245, a)) * smoothstep(.71, .795, y);
    float nose = .0035 * cos(float(i) * 3.7) * exp(-sq(x / .009) - sq((y - .878) / .011)) * smoothstep(.043, .064, z);
    return vec3(x * (1. + (s.x - 1.) * (head + jaw * .43) + (s.y - 1.) * sh), y + max(0., y - .921) * (s.z - 1.) + sh * (s.y - 1.) * .12, z + nose + z * (jaw * (s.x - 1.) * .93 + sh * (s.y - 1.) * 2.4));
  }
  float head = smoothstep(.8, .87, y), face = (1. - smoothstep(.86, .935, y)) * head;
  float bulk = (1. - smoothstep(.145, .24, a)) * smoothstep(.39, .65, y) * (1. - head), tip = max(0., y - .926);
  float nose = exp(-sq(x / .012) - sq((y - .887) / .014)) * smoothstep(.027, .064, z);
  return vec3(x * (1. + (s.x - 1.) * (head + bulk) + (s.y - 1.) * face), y + tip * (s.x - 1.) * 3.2 + bulk * smoothstep(.06, .13, a) * (s.y - 1.) * .12, z * (1. + (s.y - 1.) * (face + bulk)) + nose * (s.x - 1.) * .06);
}`;

/** Four programs (wargs, the guard, monsters, everyone else), each with only its own branch; role tests
 * inside one stay uniform branches. One program for all of them measured ~0.4 ms slower at 250 units, and
 * one per role would add a compile hitch each time a new kind first walks on. */
const family = (role: Role) => role === 'warg' || role === 'guard' ? role : role === 'zombie' || orcish(role) || role === 'troll' ? 'monster' : 'folk';
function paintFor(role: Role) {
  const R = (names: string) => `R(${bit(names)})`, is = (r: Role) => `uRole == ${ROLES.indexOf(r)}`;
  const WARG = /* glsl */ `
  float n = sin(y * 147. + sin(z * 134.) + sin(x * 183.) + idx) * .003 + sin(z * 63. + y * 132.) * .003;
  float saddle = smoothstep(.18, .32, y + n * 3. + .033 * sin(z * 17. + idx));
  float blaze = 1. - smoothstep(.008, .02, x - n * 1.6 + sin(z * 29.) * .006);
  float socks = 1. - smoothstep(.048, .093, y + n * 3.);
  float chest = 1. - smoothstep(.08, .15, x + abs(z - .21) * .5 + y * .21 + n * 4.);
  float fur = max(max(blaze * step(.27, z), chest), socks);
  vec3 base = skinTone * pow(max(l, .001) / .077, .77);
  if (idx == 2. || idx == 10.) base *= .73;
  base = mix(base, base * vec3(.48, .49, .54), saddle * (idx == 2. ? .35 : .88));
  if (k > .1) base = mix(base, (k == 1. ? vec3(.4, .33, .25) : vec3(.75, .64, .47)) * l * 6., fur * .84);
  if (idx == 4. || idx == 8. || idx == 11.) base *= .7 + .3 * smoothstep(-.35, .7, sin(z * 69. + y * 30. + n * 80.));
  bool mouth = z > .29 && ((red > green * 2.5 && red > .07) || l > .53 || l < .009);
  diffuseColor.rgb = mouth ? a : mix(a, base, .91); lbSkin = mouth ? .7 : .8 * smoothstep(.1, .4, vS.x); lbHair = 1.;`;

  const TROLL = is('troll'), ORC = is('orc'), KIN = R('orcUngar orcKael'), DEAD = is('zombie');
  const MONSTER = /* glsl */ `
  bool troll = ${TROLL}, orc = ${ORC}, kin = ${KIN}, dead = ${DEAD};
  bool edge = abs(x - .009) < .0025 || abs(x - .023) < .002;
  bool stripe = (k < .5 ? x < .011 : k < 1.5 ? abs(y - .902 - x * .65) < .01 : k < 2.5 ? edge : abs(y - .873 + x * .46) < .009);
  float n = dead ? sin(y * 147. + sin(z * 134.) + sin(x * 183.) + idx) * .003 + sin(z * 63. + y * 132.) * .003 : 0.;
  float head = smoothstep(troll ? .725 : .792, troll ? .84 : .87, y) * (1. - smoothstep(troll ? .082 : .052, troll ? .14 : .08, x));
  float arms = smoothstep(.104, .173, x);
  float mask = max(head, arms);
  if (orc) mask = max(head, smoothstep(.63, .9, green / (red + .001)) * smoothstep(.37, .55, y));
  if (kin) { // grey and brown of hide in dark leather: whatever is warm, and on the skull and the arms whatever is bright. Not the red scarf, nor the bones and furs on the left shoulder.
    float warm = red / (green + .001), skull = smoothstep(.845, .865, y) * (1. - smoothstep(.08, .1, x)), limb = smoothstep(.115, .14, x) * smoothstep(.33, .36, y) * (1. - smoothstep(.72, .76, loc.x < 0. ? y - .08 : y));
    mask = max(smoothstep(1.12, 1.4, warm) * smoothstep(.02, .06, l) * smoothstep(.53, .57, y), max(skull * smoothstep(.05, .12, l), limb * smoothstep(.05, .1, l)));
    mask *= (1. - smoothstep(1.9, 2.5, warm)) * (1. - smoothstep(.075, .1, loc.x) * smoothstep(.71, .74, y) * (1. - skull));
  }
  if (dead) mask = max(head, arms) * smoothstep(.28, .51, y);
  if (troll) mask = max(head, 1. - smoothstep(.68, .81, y)) * smoothstep(.39, .55, y);
  vec3 flesh = skinTone * l * (troll ? 3.65 : 2.85);
  if (dead) flesh *= .77 + .23 * sin(x * 107. + z * 152. + y * 31. + n * 245.);
  if (!dead && idx != 3. && idx != 7. && y > .833 && z > .03 && stripe && l > .033 && head > .49) flesh = mix(flesh, (idx < 5. ? vec3(.29, .042, .012) : idx < 9. ? vec3(.035, .034, .028) : vec3(.71, .635, .48)) * l * 2., .88);
  vec3 cloth = dead ? mix(steel, coat, .36) : troll ? mix(hairTone, steel * .6, .24) : mix(coat, steel, .12);
  vec3 other = mix(a, cloth * l * 4.3, .72 * smoothstep(.28, .45, y) * (kin ? 1. - .8 * smoothstep(.12, .24, l) : 1.));
  diffuseColor.rgb = mix(other, mix(a, flesh, .89), mask); lbSkin = mask;`;

  const FOLK = /* glsl */ `
  float n = sin(y * 147. + sin(z * 134.) + sin(x * 183.) + idx) * .003 + sin(z * 63. + y * 132.) * .003;
  vec3 paint = a;
  float warm = smoothstep(1.05, 1.42, red / (green + .003));
  float cool = smoothstep(1.05, 1.36, max(green, blue) / (red + .001));
  float clothRed = smoothstep(1.88, 2.94, red / (green + .003));
  float weight = smoothstep(.797, .858, y) * (1. - smoothstep(.046, .077, x));
  float hands = smoothstep(.17, .237, x) * (1. - smoothstep(.66, .79, y));
  float faceArea = weight * smoothstep(-.013, .02, z);
  float soft = 1. - smoothstep(.05, .12, abs(red - green) + abs(green - blue));
  float metal = smoothstep(.0, .7, soft) * smoothstep(.015, .085, l) * (${R('knight crossbow captain footman shield torch')} ? 1. : 0.);
  if (${R('crossbow footman shield torch')}) metal *= smoothstep(.72, .8, y);
  float wool = R(${ENEMY}) ? clothRed : cool;
  if (${R('footman axeman')}) wool *= 1. - smoothstep(.812, .84, y); // bare above the collar: a red nose or ear is skin
  if (${is('goodwife')}) wool = max(wool, smoothstep(.03, .18, (green - red) / max(l, .02)));
  if (${R('villager crossbow')}) wool = max(wool, warm * smoothstep(.32, .46, y) * (1. - smoothstep(.763, .83, y)) * (1. - hands));
  if (${is('archer')}) wool = max(wool, smoothstep(.003, .018, green - red) * smoothstep(.62, .78, y));
  if (${is('mason')}) wool = max(wool, smoothstep(1.36, 2., red / (green + .01)) * (1. - smoothstep(.753, .818, y)) * (1. - hands));
  if (${is('villager')}) paint = mix(paint, linen * l * 1.95, smoothstep(.912, .965, y));
  if (${R('goodwife archer crew mason ladder bowman villager')}) paint = mix(paint, a * linen * 2.15, smoothstep(.28, .54, l) * (1. - weight) * (1. - hands));
  if (${R('crew mason')}) paint = mix(paint, mix(hairTone, coat, .34) * l * 3.5, (1. - smoothstep(.17, .39, l)) * (1. - smoothstep(.11, .151, x)) * smoothstep(.28, .45, y) * (1. - smoothstep(.71, .796, y)) * .72);
  vec3 base = coat;
  if (lbLongbow && ${is('knight')}) { // the black knight: burnt steel, a dark red coat with nothing on it, a little brass
    float own = idx / 11.; steel = mix(vec3(.15, .16, .18), vec3(.27, .26, .25), own); trim = vec3(.42, .27, .1);
    base = mix(vec3(.34, .022, .026), vec3(.16, .02, .03), step(.5, fract(own * 5.5)));
    wool = max(wool, smoothstep(.3, .36, y) * (1. - smoothstep(.1, .13, x)) * (1. - smoothstep(.8, .83, y)) * step(.2, l) * (1. - metal)); l = mix(l, min(l, .055), smoothstep(.2, .3, l) * wool);
  } else if (lbLongbow) {
    base = mix(vec3(.038, .062, .14), vec3(.09, .14, .23), idx / 12.);
    trim = vec3(.77, .49, .16);
  }
  if (${is('crossbow')} && mod(idx, 2.) == 0.) base = linen * .72;
  if (${is('goodwife')}) base *= 1.46;
  if (${R('archer goodwife')}) wool = max(wool, smoothstep(.007, .048, green - red));
  if (${R('crew ladder torch bowman axeman footman')}) {
    float woolMask = smoothstep(.32, .56, y) * (1. - smoothstep(.8, .9, y)) * (1. - hands);
    vec3 second = mix(steel, linen, .48);
    if (${R('crew ladder torch bowman')}) paint = mix(paint, second * l * 2., woolMask * (1. - clothRed) * .84);
    if (${R('ladder crew bowman')}) base = mix(base, steel, .56 * step(.9, k) * smoothstep(.811, .862, y));
    if (${is('axeman')}) paint = mix(paint, mix(hairTone, linen, .18) * l * 2.7, woolMask * (1. - clothRed) * .82);
    if (${is('torch')}) paint = mix(paint, steel * l * 2.6, soft * smoothstep(.89, .93, y));
    if (${is('bowman')}) paint = mix(paint, mix(hairTone, steel, .27) * l * 3., woolMask * (1. - clothRed) * .64);
  }
  if (${R('archer goodwife')}) {
    float fabric = smoothstep(.31, .48, y) * (1. - smoothstep(.768, .837, y)) * (1. - hands);
    if (${is('goodwife')}) paint = mix(paint, coat * l * 2.94, fabric * .72);
    if (${is('archer')}) paint = mix(paint, mix(linen, coat, .51) * l * 2.35, fabric * .74);
  }
  float edgeBand = abs(y - .435 + n * .27);
  bool hem = (edgeBand < .005 && k > 0. || abs(edgeBand - .017) < .002 && k == 3.) && x < .139;
  if (${R('archer bowman')}) hem = hem || abs(y - .81 + x * .18) < .004;
  if (${R('crew mason ladder')}) hem = hem || abs(y - .947) < .005 && k > 1.;
  paint = mix(paint, (hem ? trim : base) * l * (hem ? 3. : (${R('villager crossbow')} ? 2.48 : 6.8)), wool * .94);
  float skinMask = max(faceArea, hands) * warm * (1. - smoothstep(2.1, 2.9, red / (green + .002))) * smoothstep(.012, .065, l);
  if (${R('torch shield knight')}) skinMask = 0.;
  lbSkin = skinMask;
  paint = mix(paint, a * mix(skinTone, vec3(.75, .45, .28), .23) / vec3(.75, .45, .28), skinMask);
  if (${R('axeman crew crossbow villager mason footman ladder captain bowman goodwife')}) {
    float beard = (1. - smoothstep(.076, .24, l)) * warm * weight * smoothstep(.80, .84, y) * (1. - smoothstep(.879, .918, y));
    if (${is('goodwife')}) beard = (1. - smoothstep(.082, .19, l)) * smoothstep(.021, .042, x) * smoothstep(.6, .82, y) * warm;
    paint = mix(paint, hairTone * l * 4.7, beard * .91); lbHair = beard; lbSkin *= 1. - beard;
  }
  if (${R('ladder crew mason footman crossbow axeman bowman villager')}) {
    float shadow = 1. - smoothstep(.835, .887 + n * .72, y + .36 * (.015 - x));
    float hairMask = shadow * faceArea * smoothstep(.796, .844, y) * (1. - smoothstep(.033, .042, x)) * (1. - metal);
    paint = mix(paint, hairTone * l * 3.1, hairMask * (k == 2. ? .87 : .4)); lbHair = max(lbHair, hairMask * .5);
  }
  bool band = (abs(y - (.919 + .009 * k)) < .004 && k != 1.) || (x < .004 && y > .9 && mod(idx, 2.) == 0.) || (x > .074 && abs(y - .813) < .006 && k > 1.);
  if (${R('knight captain')}) band = band || ((abs(y - .636) < .003 || abs(y - .666) < .003) && k == 2. && x > .09);
  paint = mix(paint, (band ? trim : steel) * l * 1.94, metal);
  diffuseColor.rgb = paint;`;

  // The guard's own paint, from LastBell-Muster.
  const GUARD = /* glsl */ `
  float lum = dot(a, vec3(.3, .57, .13));
  bool metal = (y > .807 || (x > .07 && y > .778 && x < .19 && lum > .18)) && (y > .91 || x > .026 || z < .037) && max(a.r, a.b) < a.g * 1.52 && lum > .045;
  if (metal) {
    bool band = (y > .919 && y < .925 && i % 3 != 1) || (x < .004 && z > .035 && y > .912 && i % 2 == 0) || (x > .067 && y < .822 && y > .815 && i % 3 != 2) || (y > .927 && y < .93 && i % 4 == 3);
    diffuseColor.rgb = (band ? trim : steel) * lum * 1.85;
  } else if (y > .823 && y < .91 && x < .042 && z > .024 && a.r > a.g * 1.18) {
    float beard = (1. - smoothstep(.863, .878, y)) * smoothstep(.005, .05, .068 - lum);
    diffuseColor.rgb = mix(a * skinTone / vec3(.77, .53, .36), hairTone * (.12 + lum * 3.3), beard); lbSkin = 1. - beard; lbHair = beard;
  } else if (y > .345 && y < .805 && a.b > a.r * 1.4 && a.g > a.r * 1.35) diffuseColor.rgb = coat * min(2., lum * 14.);
  else if (y > .52 && y < .79 && lum > .34 && x < .07 && (i == 3 || i == 5 || i == 9 || i == 11)) diffuseColor.rgb = a * trim;`;

  return /* glsl */ `
  bool lbLongbow = vLook >= 12.;
  { // the first look keeps its picture as it is, and only learns where its skin and hair are
    lbSkin = 0.;
    int i = int(mod(vLook, 12.) + .5); float idx = float(i);
    vec3 loc = lbLoc, a = diffuseColor.rgb; float l = dot(a, vec3(.3, .59, .11)); float x = abs(loc.x), y = loc.y, z = loc.z;
    float red = a.r, green = a.g, blue = a.b;
    float k = mod(idx, 4.);
    vec3 coat = uCoat[i], steel = uSteel[i], trim = uTrim[i], skinTone = uSkinTone[i], hairTone = uHairTone[i], linen = uLinen[i];
    ${{ warg: WARG, guard: GUARD, monster: MONSTER, folk: FOLK }[family(role)]}
    if (vLook < .5) diffuseColor.rgb = a;
  }`;
}

/** The look sits in a spare texel of each instance's pose row. */
// The compact and recorded gaits use different skeletons but share one shader.
const FETCH = 'texelFetch(uPoses, ivec2(textureSize(uPoses, 0).x - 4, lbRow()), 0).xy';

/** Patches an actor's surface or shadow after animate(). */
export function vary(mat: T.Material, role: Role, shadow: boolean) {
  const previous = mat.onBeforeCompile, values = palette(role);
  const own = mat.customProgramCacheKey().endsWith('-siege') ? '-siege' : ''; // finds its row in another way, see animate
  mat.customProgramCacheKey = () => (shadow ? 'lb-actor-var-depth' : 'lb-actor-var-' + family(role)) + own;
  mat.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    Object.assign(shader.uniforms, values);
    shader.vertexShader = shader.vertexShader
      .replace('uniform highp sampler2D uPoses;', 'uniform highp sampler2D uPoses;\n' + VERT_UNI + SHAPE + (shadow ? '' : '\nflat varying float vLook; varying vec3 lbLoc;'))
      .replace('vec3 transformed = (worldPose * vec4(position, 1.)).xyz;',
        `vec2 lbLook = ${FETCH};\n${shadow ? '' : 'vLook = lbLook.x + 12. * lbLook.y; lbLoc = position;\n'}vec3 transformed = (worldPose * vec4(lbShape(position, int(lbLook.x + .5)), 1.)).xyz;`);
    if (!shadow) shader.fragmentShader = FRAG_UNI + shader.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + paintFor(role));
  };
  mat.needsUpdate = true;
}

// --- Shields -----------------------------------------------------------------

/** The board each role carries and its paint. The instance colour carries 10 + look, which a dyed shield never reaches. */
export const SHIELDS: Record<string, Role> = { heater: 'guard', round: 'footman', pavise: 'shield' };
const DEVICE = [
  'false', 'p.x < 0.', 'p.x * p.y < 0.', 'abs(p.x + .63 * p.y) < .062', 'p.y > .16', 'abs(p.x) > .139', 'abs(p.y + .69 * abs(p.x) + .068) < .045',
  'abs(p.x - .59 * p.y) < .043 || abs(p.x + .59 * p.y) < .043', 'p.y < -.082', 'abs(p.x) < .10', 'p.x * p.y > 0.', 'abs(length(vec2(p.x, p.y - .058)) - .154) < .022',
];
const HEATER = /* glsl */ `
if (a.g > a.r * 1.08 && a.g > a.b * .79) {
  bool device = false; vec3 p = loc;
  ${DEVICE.map((d, i) => `if (i == ${i}) device = ${d};`).join(' ')}
  vec3 ink = i % 3 == 0 ? vec3(${new T.Color('#be8e44').toArray().join(',')}) : i % 3 == 1 ? vec3(${new T.Color('#809c86').toArray().join(',')}) : vec3(${new T.Color('#a48548').toArray().join(',')});
  diffuseColor.rgb = (device ? ink : coat) * min(1.7, a.g * 14.);
}`;
const BOARD = /* glsl */ `
if (red > green * 2.55 && red > blue * 2.25) {
  bool detail = k == 0. ? x < .048 : k == 1. ? abs(y - x) < .036 || abs(y + x) < .036 : k == 2. ? abs(length(loc.xy) - .186) < .024 : loc.x * y < 0.;
  diffuseColor.rgb = (detail ? (idx > 6. ? steel : trim) : coat) * l * (detail ? 2.9 : 4.7);
}`;
export function paintShield(mat: T.Material, role: Role) {
  const previous = mat.onBeforeCompile, values = palette(role);
  mat.customProgramCacheKey = () => 'lb-shield'; // whose it is comes with uRole
  mat.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    Object.assign(shader.uniforms, values);
    shader.vertexShader = 'flat varying float vLook; varying vec3 lbLoc;\n' + shader.vertexShader
      .replace('void main() {', 'void main() {\nvLook = iCol.x >= 9.5 ? iCol.x - 10. : 0.; lbLoc = position;');
    shader.fragmentShader = FRAG_UNI + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
if (vLook > .5) {
  int i = int(vLook + .5); float idx = float(i);
  vec3 loc = lbLoc, a = diffuseColor.rgb; float l = dot(a, vec3(.3, .59, .11)); float x = abs(loc.x), y = loc.y;
  float red = a.r, green = a.g, blue = a.b, k = mod(idx, 4.);
  vec3 coat = uCoat[i], steel = uSteel[i], trim = uTrim[i];
  if (uRole == ${ROLES.indexOf('guard')}) {${HEATER}} else {${BOARD}}
}`);
  };
  mat.needsUpdate = true;
}

// --- The guard's beards and plumes --------------------------------------------

/** Beard locks and plume strands in head bind space (the prototype worked in millimetres), for the guard's head
 * bone. One small indexed geometry per look, built on first use; looks 0 and 4 have neither. */
export function guardGear(i: number): T.BufferGeometry | null {
  const [, , trim, , hair, len, plume, crown, width] = GUARDS[i];
  if (!len && !plume) return null;
  let seed = i * 931 + 14;
  const rand = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
  const parts: T.BufferGeometry[] = [];
  const paint = (g: T.BufferGeometry, c: T.Color, metal: boolean) => {
    const n = g.attributes.position.count;
    g.deleteAttribute('uv');
    g.setAttribute('aCol', new T.BufferAttribute(new Float32Array(n * 3).map((_, j) => j % 3 ? (j % 3 === 1 ? c.g : c.b) : c.r), 3));
    g.setAttribute('aS', new T.BufferAttribute(new Float32Array(n * 4).map((_, j) => j % 4 ? 0 : metal ? S.bronze : 0), 4));
    g.setAttribute('aOff', new T.BufferAttribute(new Float32Array(n * 3), 3));
    parts.push(g);
  };
  // Fewer sides than the prototype's 6x10 tubes: at game distance they read the same.
  const lock = (pts: number[][], radii: [number, number], c: T.Color) => {
    const path = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(p[0], p[1], p[2]))), seg = 6, rad = 4;
    const g = new T.TubeGeometry(path, seg, 1, rad, false), p = g.attributes.position, v = new T.Vector3(), centre = new T.Vector3();
    for (let j = 0; j < p.count; j++) {
      const t = Math.floor(j / (rad + 1)) / seg, r = radii[0] * (1 - t) + radii[1] * t;
      path.getPointAt(t, centre);
      v.fromBufferAttribute(p, j).sub(centre).multiplyScalar(r).add(centre);
      p.setXYZ(j, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    paint(g, c, false);
  };
  const ball = (at: number[], sc: number[], c: T.Color) => paint(new T.SphereGeometry(1, 10, 6).scale(sc[0], sc[1], sc[2]).translate(at[0], at[1], at[2]), c, true);
  if (len) {
    const shades = Array.from({ length: 8 }, (_, k) => new T.Color('#' + hair).multiplyScalar(.095 + k * .036));
    const shade = () => shades[Math.floor(rand() * 8)], d = len / 34;
    for (let row = 0; row < 3; row++) for (let k = -15; k <= 15; k++) {
      const f = k / 15, u = Math.abs(f), x = f * 25 * width, top = 850 + u * 20 + row + rand() * 4, z = (60 - 14 * f * f) * (1 + (width - 1) * .86) + row * 1.6;
      const end = 832 - len * (1 - (i % 2 ? .57 : .33) * u) + u * 6 + rand() * 8 + row * 1.7;
      lock([[x, top, z - 12], [x * .98, top - 13, z + 1], [x * (.85 + d * .11) + rand() * 3 - 1.5, end + 7, z + 3 + d * 5], [x * (i % 3 === 0 ? .5 : .8) + rand() * 4 - 2, end, z + rand() * 4 + d * 5]], [2.15 + rand() * 1.35, .18], shade());
    }
    for (const side of [-1, 1]) for (let k = 0; k < 15; k++) {
      const y = 868 + rand() * 3;
      lock([[side, y, 64], [side * 9, y - 2, 66], [side * 16, y - 5, 61], [side * (17 + rand() * 6), y - 10 - rand() * 9, 55]], [1.75, .17], shade());
    }
  }
  if (plume) {
    const y = 921 + 79 * crown, gold = new T.Color('#' + trim);
    ball([1, y - 3, 3], [11, 7, 12], gold); ball([1, y + 3, 3], [6, 8, 6], gold);
    const hue = i === 9 ? 'a6482d' : i === 5 ? 'd4b678' : i === 11 ? 'e9dcbd' : '1d716d';
    const strand = Array.from({ length: 9 }, (_, j) => new T.Color('#' + hue).multiplyScalar(.47 + j * .131));
    for (let k = 0; k < 66; k++) {
      const off = (rand() - .5) * 34, x = (rand() - .5) * 10, h = plume === 2 ? 43 : 28;
      lock([[x, y + 6, 3], [x + off * .42, y + h * .82, -10], [x + off, y + h * (.7 + rand() * .41), -35], [x + off * 1.35, y + h * .6 - rand() * 16, -57], [x + off * 1.46, y - 14 - rand() * 51, -73 - rand() * 20]], [2.6, .2], strand[k % 9]);
    }
  }
  const out = mergeGeometries(parts);
  parts.forEach(g => g.dispose());
  out.scale(.001, .001, .001);
  out.addGroup(0, out.index!.count, 0);
  return out;
}
