import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ANIM } from '../src/sim/tune.ts';
import { J, GY, GZ, GP, GW, GR, GL, OZ, PR, PL } from '../src/game/view/people.ts';
import { special } from '../src/game/view/reinforcePoses.ts';

const at = (code: number, p: number, amp = 0) => { J.fill(0); special('pikeman', code, p, 0, amp, 1, .3); const s = -Math.sin(J[GP]), c = Math.cos(J[GP]); return { butt: J[GY] - .9 * s, point: J[GY] + 2.9 * s, ahead: J[OZ] + J[GZ] + 2.9 * c * Math.cos(J[GW]) }; };
test('he stands with the pike upright and its butt on the ground, and the front rank sets it there', () => {
  const stand = at(ANIM.move, 0); assert.ok(Math.abs(stand.butt) < .06 && stand.point > 3.4, JSON.stringify(stand));
  const set = at(ANIM.wall, .49); assert.ok(Math.abs(set.butt) < .06, `butt ${set.butt}`); assert.ok(set.point > 1 && set.point < 2 && set.ahead > 2.2, JSON.stringify(set));
});
test('the second rank holds it level at the shoulder, over the men in front, and the thrust is furthest out as the blow counts', () => {
  const hold = at(ANIM.roof, .49), hit = at(ANIM.roof, .775); assert.ok(hold.butt > 1.1 && hold.point > 1.1 && hold.ahead > 2.3, JSON.stringify(hold)); assert.ok(hit.ahead > hold.ahead + .4);
  for (const code of [ANIM.wall, ANIM.roof]) { let best = 0, when = 0; for (let p = .5; p < 1; p += .005) { const a = at(code, p).ahead; if (a > best) { best = a; when = p; } } assert.ok(Math.abs(when - .775) < .04, `${code}: ${when}`); }
});
test('both hands are on it all through, the right one behind', () => {
  for (const code of [ANIM.move, ANIM.wall, ANIM.roof, ANIM.strike]) for (let p = 0; p < 1; p += .05) for (const amp of [0, .3, 1]) { at(code, p, amp); assert.ok(J[GR] === 1 && J[GL] === 1 && J[PL] > J[PR] + .1 && J[PR] > -.9, `${code} ${p}`); }
});
