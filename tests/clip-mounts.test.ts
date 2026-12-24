import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { HorseRig, WyvernRig, horseStride, wyvernStride, type Clipped } from '../src/game/view/clipRig.ts';
import { still, type State } from '../src/game/view/mountRig.ts';
import { ANIM } from '../src/sim/tune.ts';

const bones = (k: string) => { const f = readFileSync(`public/actors/${k}.glb`); return JSON.parse(f.toString('utf8', 20, 20 + f.readUInt32LE(12))).meshes[0].extras as Clipped; };
function posed(k: string, rig: HorseRig | WyvernRig, s: Partial<State>, code = 0, p = 0, time = 0) {
  rig.pose({ ...still(k), flap: 0, ...s }, code, p, time, .3, .92); rig.at.forEach((v, i) => assert.ok(Number.isFinite(v.x + v.y + v.z) && Math.abs(rig.q[i].length() - 1) < 1e-3, `${k} ${bone[k].joints[i]} ${JSON.stringify(s)} ${code} ${p}`));
  const now = rig.at.map(v => v.clone()); return (j: string) => now[bone[k].joints.indexOf(j)];
}
const bone: Record<string, Clipped> = { warhorse: bones('warhorse'), bayHorse: bones('bayHorse'), wyvern: bones('wyvern') };
for (const [k, hooves] of [['warhorse', ['hoof_FL', 'hoof_FR', 'hoof_HL', 'hoof_HR']], ['bayHorse', ['hoof_FL', 'hoof_FR', 'hoof_HL', 'hoof_HR']]] as const) test(`${k}: a hoof on the ground stays where it was put, at every gait`, () => {
  const rig = new HorseRig(bone[k]);
  for (const v of [.7, 1.6, 3.2, 5.5]) for (const h of hooves) {
    const L = horseStride(v, k === 'bayHorse'), n = 60, path = Array.from({ length: n + 1 }, (_, i) => { const q = posed(k, rig, { v, gait: i / n })(h); return { y: q.y, z: q.z + L * i / n }; }), low = Math.min(...path.map(q => q.y)); assert.ok(low > -.03, `${v} ${h} ${low}`);
    const slip = path.slice(1).map((q, i) => ({ y: Math.max(q.y, path[i].y), by: Math.abs(q.z - path[i].z) / (L / n) })).filter(q => q.y < low + .02).map(q => q.by).sort((a, b) => a - b); assert.ok(slip.length && slip[slip.length >> 1] < .2, `${v} ${h} slides at ${slip[slip.length >> 1]} of its speed`);
  }
  const dead = posed(k, rig, { dead: 4, laid: 3 }); assert.ok(dead('head').y < .8, `${dead('head').y}`);
});
test('a horse turning on the spot takes short steps, and at a gallop its hooves come down one after the other', () => {
  for (const k of ['warhorse', 'bayHorse']) {
    const rig = new HorseRig(bone[k]), sweep = (s: Partial<State>) => { const z = Array.from({ length: 40 }, (_, i) => posed(k, rig, { ...s, gait: i / 40 })('hoof_FL').z); return Math.max(...z) - Math.min(...z); }, on = sweep({ v: 3.2 }), round = sweep({ v: 3.2, turn: 2.2 }); assert.ok(round < .75 * on, `${k} reaches ${round.toFixed(2)} of ${on.toFixed(2)} m in a turn`);
    const lands = [0, 1, 2, 3].map(n => { let was = true; for (let i = 0; i < 400; i++) { posed(k, rig, { v: 5.5, gait: i / 200 }); const is = !!(rig.planted >> n & 1); if (is && !was && i > 20) return i % 200 / 200; was = is; } return -1; }).sort((a, b) => a - b); assert.ok(lands[0] >= 0); lands.forEach((a, i) => { const gap = i ? a - lands[i - 1] : a + 1 - lands[3]; assert.ok(gap > .07, `${k} two hooves ${gap.toFixed(3)} of a stride apart`); });
  }
});
test('the wyvern flies, lands, rears up to bite, walks and dies, and every joint is somewhere', () => {
  const rig = new WyvernRig(bone.wyvern), at = (s: Partial<State>, code = 0, p = 0, time = 0) => posed('wyvern', rig, s, code, p, time);
  for (let t = 0; t < 1; t += .1) { at({ air: 1, beat: t, flap: 1, up: t * 4 }); at({ air: 1, flare: t }); at({ air: 1 - t, foot: t }); at({ foot: t * 3 }, 0, 0, t * 9); at({}, ANIM.strike, t); at({}, ANIM.sweep, t); at({ v: t * 2, gait: t }); at({ dead: t, laid: t, air: 1 - t }); }
  const up = at({}, ANIM.strike, .33), bit = at({}, ANIM.strike, .55), calm = at({}); assert.ok(up('head').y > calm('head').y + .1, 'it rears'); assert.ok(bit('head').z > up('head').z + .5 && bit('head').y < up('head').y - .15, 'and comes down on them');
  for (const f of ['toe1L', 'toe1R']) { assert.ok(Math.abs(bit(f).z - calm(f).z) < .2 && bit(f).y > -.03, `${f} ${bit(f).z - calm(f).z}`); assert.ok(calm(f).y > -.02 && calm(f).y < .25, `${f} ${calm(f).y}`); }
  const v = .9, L = wyvernStride(v), foot = (g: number) => at({ v, gait: g })('footL').z + L * g; assert.ok(Math.abs(foot(.1) - foot(.5)) < .12, `${foot(.1) - foot(.5)}`);
  const dead = at({ dead: 3, laid: 2 }); for (const j of ['head', 'f1dL', 'f1dR', 'toe1L', 'toe1R', 'tail13']) assert.ok(Math.abs(dead(j).y) < .75, `${j} ${dead(j).y}`);
});
test('a horse in a tight turn bends its back round it and leans in, even on its hocks', () => {
  for (const k of ['warhorse', 'bayHorse']) for (const turn of [-2.2, 2.2]) {
    const rig = new HorseRig(bone[k]), way = (at: (j: string) => { x: number; z: number }, a: string, b: string) => Math.atan2(at(b).x - at(a).x, at(b).z - at(a).z), mean = (s: Partial<State>, of: (at: ReturnType<typeof posed>) => number) => Array.from({ length: 24 }, (_, i) => of(posed(k, rig, { ...s, gait: i / 24 }))).reduce((a, b) => a + b) / 24;
    const bow = (s: Partial<State>) => mean(s, at => way(at, 'chest', 'neck1') - way(at, 'hips', 'body')), straight = bow({ v: 3 }), round = bow({ v: 3, turn }); assert.ok((round - straight) * Math.sign(turn) > .25, `${k} bends its back ${(round - straight).toFixed(2)} at ${turn}`);
    const lean = mean({ v: .8, turn }, at => Math.atan2(at('body').x, at('body').y)); assert.ok(lean * Math.sign(turn) > .12, `${k} leans ${lean.toFixed(2)} turning on its hocks`);
  }
});
